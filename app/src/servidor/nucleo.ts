// Núcleo do servidor: recebe uma ação do aplicativo e devolve a resposta.
// O mesmo código roda no Google Apps Script (planilha + Drive) e no simulador/testes (memória).
import { Banco } from './banco'
import { hojeBrasilia, membroDe, podeVerObra, podeVerObraId, tem, type Ctx, type Usuario } from './contexto'
import { chaveDe, ErroCampo, normalizarEntrada } from './esquema'
import { PERFIS, perfilPorId, perfilPublico, permissoesDoPerfil } from './perfis'
import {
  atualizarInterno, auditar, carimboAlteracao, carimboInsercao, inserirInterno, LIMITE_ARQUIVO, REGRAS, TABELAS_SYNC, tipoPerfil,
} from './regras'
import { sha256Hex } from './sha256'
import { ErroApi, invalido, naoEncontrado, negar, type Ambiente, type Armazem, type Linha } from './tipos'

export const VERSAO_SERVIDOR = '1.0.6'
const DIAS_SESSAO = 30
const CATEGORIAS_PADRAO = ['Construção civil', 'Reforma', 'Ampliação', 'Acabamento', 'Instalação elétrica', 'Instalação hidráulica',
  'Fundação e estrutura', 'Cobertura', 'Pintura', 'Manutenção predial', 'Serviços de engenharia', 'Outros']

export interface Requisicao { acao: string; token?: string | null; dados?: Record<string, unknown>; userAgent?: string | null }
export type Resposta = { ok: true; dados: unknown } | { ok: false; erro: { code: string; message: string } }

/** Ações que só leem (no Apps Script rodam sem a trava de gravação). */
export const SOMENTE_LEITURA = new Set(['sessao', 'listar', 'buscar', 'baixarArquivo', 'dashboard', 'categorias', 'diretorio',
  'usuarios.listar', 'auditoria.listar', 'ping', 'lote'])
const LIMITE_LOTE = 40

export function executar(armazem: Armazem, amb: Ambiente, req: Requisicao): Resposta {
  const banco = new Banco(armazem)
  const ctx: Ctx = { banco, amb, usuario: null, agora: amb.agora().toISOString(), userAgent: req.userAgent ?? null }
  try {
    const dados = (req.dados ?? {}) as Record<string, any>
    let r: unknown
    if (req.acao === 'ping') r = { versao: VERSAO_SERVIDOR, agora: ctx.agora }
    else if (req.acao === 'login') r = login(ctx, String(dados.idToken ?? ''))
    else {
      ctx.usuario = autenticar(ctx, req.token)
      if (req.acao === 'sair') { sair(ctx, String(req.token)); banco.confirmar(); return { ok: true, dados: null } }
      // várias leituras numa chamada só: uma sessão conferida e as abas lidas uma vez (cada chamada ao Apps Script custa ~1-2 s)
      if (req.acao === 'lote') return { ok: true, dados: lote(ctx, dados.chamadas) }
      const f = ACOES[req.acao]
      if (!f) invalido('Ação desconhecida')
      r = f(ctx, dados)
    }
    banco.confirmar()
    return { ok: true, dados: r ?? null }
  } catch (e) {
    banco.descartar()
    if (e instanceof ErroApi) return { ok: false, erro: { code: e.code, message: e.message } }
    if (e instanceof ErroCampo) return { ok: false, erro: { code: '23514', message: e.message } }
    return { ok: false, erro: { code: 'XX000', message: `Erro interno do servidor: ${(e as Error)?.message ?? e}` } }
  }
}

function lote(ctx: Ctx, chamadas: unknown): Resposta[] {
  if (!Array.isArray(chamadas) || chamadas.length > LIMITE_LOTE) invalido(`Lote inválido (até ${LIMITE_LOTE} leituras)`)
  return (chamadas as { acao?: string; dados?: Record<string, unknown> }[]).map((c) => {
    try {
      const acao = String(c?.acao ?? '')
      if (!SOMENTE_LEITURA.has(acao) || acao === 'lote' || acao === 'ping') invalido('Só leituras podem ir em lote')
      return { ok: true, dados: ACOES[acao](ctx, (c.dados ?? {}) as Record<string, any>) ?? null }
    } catch (e) {
      if (e instanceof ErroApi) return { ok: false, erro: { code: e.code, message: e.message } }
      if (e instanceof ErroCampo) return { ok: false, erro: { code: '23514', message: e.message } }
      return { ok: false, erro: { code: 'XX000', message: `Erro interno do servidor: ${(e as Error)?.message ?? e}` } }
    }
  })
}

// ---------------------------------------------------------------------------
// Login com Google e sessões (o servidor guarda só o resumo SHA-256 do token)
// ---------------------------------------------------------------------------
function login(ctx: Ctx, idToken: string) {
  if (!idToken) invalido('Token do Google ausente')
  let g
  try { g = ctx.amb.verificarTokenGoogle(idToken) } catch (e) { negar(`Não foi possível confirmar o login com o Google: ${(e as Error).message}`) }
  if (!g!.email_verificado) negar('O e-mail desta conta Google não está verificado')
  const email = g!.email.trim().toLowerCase()
  let usuario = ctx.banco.onde('usuarios', (u) => u.email === email)[0] ?? null
  const temMembros = ctx.banco.todas('membros').length > 0
  if (!temMembros) {
    // primeiro acesso: só o administrador principal cria a empresa
    if (email !== ctx.amb.emailAdministrador.trim().toLowerCase()) negar('Este aplicativo ainda não foi configurado pelo administrador.')
    usuario = usuario ?? criarUsuario(ctx, email, g!.nome)
    ctx.usuario = usuario as unknown as Usuario
    criarEmpresaInicial(ctx, usuario, g!.nome)
  }
  if (!usuario) negar('Seu e-mail não tem acesso. Peça ao administrador para liberar.')
  if (!ctx.banco.onde('membros', (m) => m.user_id === usuario!.id && m.ativo === true).length) negar('Seu acesso está desativado. Fale com o administrador.')
  if (g!.nome && !usuario!.nome) { usuario!.nome = g!.nome; ctx.banco.atualizar('usuarios', usuario!) }
  const token = ctx.amb.segredo()
  const expira = new Date(Date.parse(ctx.agora) + DIAS_SESSAO * 86400_000).toISOString()
  ctx.banco.inserir('sessoes', { id: sha256Hex(token), usuario_id: usuario!.id, email, criado_em: ctx.agora, expira_em: expira })
  ctx.usuario = { id: String(usuario!.id), email, nome: (usuario!.nome as string) ?? null }
  return { token, expira_em: expira, ...sessao(ctx) }
}

function criarUsuario(ctx: Ctx, email: string, nome: string | null) {
  const u = { id: ctx.amb.uuid(), email, nome: nome ?? null, criado_em: ctx.agora }
  ctx.banco.inserir('usuarios', u)
  return u as Linha
}

function criarEmpresaInicial(ctx: Ctx, usuario: Linha, nome: string | null) {
  const empresa = {
    id: ctx.amb.uuid(), razao_social: 'Araújo & Cézar Construções', nome_fantasia: 'A&C Construções', cnpj: null, email: null, telefone: null,
    endereco: null, cidade: null, estado: null, logo_path: null, cor_primaria: '#C9A44C', cor_secundaria: '#1F1F1F',
    prefixo_obra: 'OB', prefixo_cliente: 'CL', demonstracao: false,
  }
  inserirInterno(ctx, 'empresas', empresa)
  CATEGORIAS_PADRAO.forEach((n, i) => inserirInterno(ctx, 'categorias_obra', { id: ctx.amb.uuid(), empresa_id: empresa.id, nome: n, ativo: true, ordem: i + 1 }))
  inserirInterno(ctx, 'membros', {
    id: ctx.amb.uuid(), empresa_id: empresa.id, user_id: usuario.id, perfil_id: 'administrador', cliente_id: null,
    nome: nome || String(usuario.email).split('@')[0], email: usuario.email, telefone: null, cargo: 'Administrador', ativo: true,
  })
}

function autenticar(ctx: Ctx, token: string | null | undefined): Usuario {
  if (!token) throw new ErroApi('PGRST301', 'Sua sessão expirou. Entre novamente.')
  const s = ctx.banco.achar('sessoes', sha256Hex(token))
  if (!s || Date.parse(String(s.expira_em)) <= Date.parse(ctx.agora)) throw new ErroApi('PGRST301', 'Sua sessão expirou. Entre novamente.')
  const u = ctx.banco.achar('usuarios', s.usuario_id)
  if (!u) throw new ErroApi('PGRST301', 'Sua sessão expirou. Entre novamente.')
  // acesso desativado pelo administrador vale na hora, mesmo com sessão aberta
  if (!ctx.banco.onde('membros', (m) => m.user_id === u.id && m.ativo === true).length) throw new ErroApi('PGRST301', 'Seu acesso está desativado. Fale com o administrador.')
  return { id: String(u.id), email: String(u.email), nome: (u.nome as string) ?? null }
}

function sessao(ctx: Ctx) {
  const u = ctx.usuario!
  const membros = ctx.banco.onde('membros', (m) => m.user_id === u.id && m.ativo === true).map((m) => {
    const p = perfilPorId(m.perfil_id)
    const e = ctx.banco.achar('empresas', m.empresa_id)
    return { ...m, empresas: e, perfis: p ? perfilPublico(p, String(m.empresa_id)) : null, permissoes: [...permissoesDoPerfil(m.perfil_id)] }
  })
  return { usuario: u, membros }
}

function sair(ctx: Ctx, token: string) {
  const s = ctx.banco.achar('sessoes', sha256Hex(token))
  if (s) { s.expira_em = ctx.agora; ctx.banco.atualizar('sessoes', s) }
  return null
}

// ---------------------------------------------------------------------------
// Leitura e gravação das tabelas sincronizadas
// ---------------------------------------------------------------------------
function regra(t: string) {
  const r = REGRAS[t]
  if (!r) invalido('Tabela não disponível nesta versão')
  return r
}
const exigirMembro = (ctx: Ctx, empresa: unknown) => { if (!membroDe(ctx, empresa)) negar('Você não tem acesso a esta empresa') }
const leitura = (ctx: Ctx, t: string, l: Linha) => REGRAS[t].leitura?.(ctx, l) ?? l

function listar(ctx: Ctx, d: Record<string, any>) {
  const t = String(d.tabela)
  if (!TABELAS_SYNC.has(t) && t !== 'categorias_obra') invalido('Tabela não disponível nesta versão')
  const r = regra(t)
  exigirMembro(ctx, d.empresa_id)
  const campo = d.desde?.campo ? String(d.desde.campo) : null
  const desde = d.desde?.valor ? Date.parse(String(d.desde.valor)) : null
  return ctx.banco.todas(t)
    .filter((l) => l.empresa_id === d.empresa_id && r.ver(ctx, l))
    .filter((l) => !campo || desde === null || Date.parse(String(l[campo] ?? '')) >= desde)
    .map((l) => leitura(ctx, t, { ...l }))
}

function buscar(ctx: Ctx, d: Record<string, any>) {
  const t = String(d.tabela)
  const r = regra(t)
  const l = ctx.banco.achar(t, d.id)
  if (!l || !membroDe(ctx, l.empresa_id) || !r.ver(ctx, l)) return null
  return leitura(ctx, t, l)
}

function inserir(ctx: Ctx, d: Record<string, any>) {
  const t = String(d.tabela)
  if (!TABELAS_SYNC.has(t) && t !== 'categorias_obra') invalido('Tabela não disponível nesta versão')
  const r = regra(t)
  const n = normalizarEntrada(t, d.dados ?? {})
  exigirMembro(ctx, n.empresa_id)
  const ch = chaveDe(t)
  if (ch === 'id' && !n.id) n.id = ctx.amb.uuid()
  if (!/^[0-9a-f-]{36}$/i.test(String(n[ch] ?? ''))) invalido('Identificador inválido')
  if (ctx.banco.achar(t, n[ch])) throw new ErroApi('23505', `duplicate key value violates unique constraint "${t}_pkey"`)
  carimboInsercao(ctx, t, n)
  r.inserir(ctx, n)
  ctx.banco.inserir(t, n)
  auditar(ctx, t, null, n)
  r.depoisInserir?.(ctx, n)
  return { id: n[ch] }
}

function atualizar(ctx: Ctx, d: Record<string, any>) {
  const t = String(d.tabela)
  if (!TABELAS_SYNC.has(t) && t !== 'categorias_obra') invalido('Tabela não disponível nesta versão')
  const r = regra(t)
  const a = ctx.banco.achar(t, d.id)
  // sem acesso ou versão diferente: nenhuma linha alterada (o aplicativo trata como conflito/sem permissão)
  if (!a || !membroDe(ctx, a.empresa_id) || !r.ver(ctx, a)) return []
  if (r.podeAtualizar && !r.podeAtualizar(ctx, a)) return []
  if (d.base_versao !== undefined && d.base_versao !== null && Number(a.versao) !== Number(d.base_versao)) return []
  const patch = normalizarEntrada(t, d.patch ?? {})
  delete patch[chaveDe(t)]
  if ('empresa_id' in patch && patch.empresa_id !== a.empresa_id) negar('A empresa de um registro não pode ser alterada')
  const n = { ...a, ...patch }
  carimboAlteracao(ctx, t, a, n)
  r.atualizar(ctx, a, n)
  ctx.banco.atualizar(t, n)
  auditar(ctx, t, a, n)
  return [leitura(ctx, t, n)]
}

// ---------------------------------------------------------------------------
// Conteúdo dos arquivos (fotos, vídeos, documentos e logo)
// ---------------------------------------------------------------------------
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const RE_OBRA = new RegExp(`^(${UUID})/obras/(${UUID})/[a-z]+(?:/[A-Za-z0-9._-]{1,120}){1,3}$`, 'i')
const RE_LOGO = new RegExp(`^(${UUID})/logo/[A-Za-z0-9._-]{1,120}$`, 'i')

const ehCapaObra = (caminho: string) => /^[^/]+\/obras\/[^/]+\/capa\/[^/]+$/.test(caminho)

function enviarArquivo(ctx: Ctx, d: Record<string, any>) {
  const caminho = String(d.caminho ?? '')
  const base64 = String(d.base64 ?? '')
  const mime = String(d.mime ?? 'application/octet-stream').slice(0, 120)
  if (caminho.includes('..')) invalido('Caminho do arquivo inválido')
  const mo = RE_OBRA.exec(caminho), ml = RE_LOGO.exec(caminho)
  if (mo) {
    const [, empresa, obra] = mo
    exigirMembro(ctx, empresa)
    if (tipoPerfil(ctx, empresa) === 'cliente') negar('Usuários do tipo cliente não enviam arquivos')
    const o = ctx.banco.achar('obras', obra)
    if (!o || o.empresa_id !== empresa || !podeVerObra(ctx, o)) negar('Sem acesso a esta obra')
    if (ehCapaObra(caminho)) {
      if (!tem(ctx, empresa, 'obras', 'editar') && !tem(ctx, empresa, 'obras', 'criar')) negar('Sem permissão para trocar a foto da obra')
    } else {
      const algum = ['rdo:criar', 'rdo:editar', 'galeria:criar', 'ocorrencias:criar', 'ocorrencias:editar', 'documentos:criar']
        .some((p) => { const [m, a] = p.split(':'); return tem(ctx, empresa, m, a) })
      if (!algum) negar('Sem permissão para enviar arquivos')
    }
  } else if (ml) {
    if (!tem(ctx, ml[1], 'configuracoes', 'editar')) negar('Sem permissão para alterar a logo')
  } else invalido('Caminho do arquivo inválido')
  if (!/^[A-Za-z0-9+/=]*$/.test(base64) || base64.length === 0) invalido('Conteúdo do arquivo inválido')
  if (Math.floor(base64.length * 3 / 4) > LIMITE_ARQUIVO) invalido('Arquivo acima de 25 MB')
  // já enviado numa tentativa anterior: segue como sucesso (o conteúdo nunca é trocado)
  if (ctx.banco.armazem.existeArquivo(caminho)) return { caminho, existente: true }
  ctx.banco.armazem.salvarArquivo(caminho, base64, mime)
  return { caminho }
}

function baixarArquivo(ctx: Ctx, d: Record<string, any>) {
  const caminho = String(d.caminho ?? '')
  const mo = RE_OBRA.exec(caminho), ml = RE_LOGO.exec(caminho)
  if (ml) {
    exigirMembro(ctx, ml[1])
  } else if (mo) {
    exigirMembro(ctx, mo[1])
    // só baixa quem pode ver um registro de arquivo com este caminho (ou a obra, no caso da foto de capa dela)
    const o = ehCapaObra(caminho) ? ctx.banco.achar('obras', mo[2]) : null
    const visivel = o ? (o.capa_caminho === caminho && podeVerObra(ctx, o))
      : ctx.banco.onde('arquivos', (a) => a.caminho === caminho).some((a) => REGRAS.arquivos.ver(ctx, a))
    if (!visivel) naoEncontrado('Arquivo não encontrado ou sem permissão de acesso')
  } else invalido('Caminho do arquivo inválido')
  const f = ctx.banco.armazem.lerArquivo(caminho)
  if (!f) naoEncontrado('Arquivo não encontrado')
  return f
}


// ---------------------------------------------------------------------------
// Nova revisão de RDO (fn_rdo_nova_revisao)
// ---------------------------------------------------------------------------
function rdoNovaRevisao(ctx: Ctx, d: Record<string, any>) {
  const v = ctx.banco.achar('rdos', d.rdo_id)
  if (!v || !podeVerObraId(ctx, v.obra_id) || !tem(ctx, v.empresa_id, 'rdo', 'ver')) naoEncontrado('RDO não encontrado')
  if (tipoPerfil(ctx, v!.empresa_id) === 'cliente' || !(tem(ctx, v!.empresa_id, 'rdo', 'editar') || tem(ctx, v!.empresa_id, 'rdo', 'aprovar')))
    negar('Sem permissão para gerar revisão do RDO')
  if (v!.substituido_por) invalido('Este RDO já possui uma revisão mais recente')
  if (!['aprovado', 'finalizado', 'aguardando_aprovacao_cliente', 'aguardando_assinatura'].includes(String(v!.status)))
    invalido('Revisão só é necessária depois que o RDO foi enviado para assinatura; antes disso edite normalmente')
  const motivo = String(d.motivo ?? '').trim()
  if (motivo.length < 5) invalido('Informe o motivo da revisão (mínimo 5 caracteres)')
  const novo = ctx.amb.uuid()
  atualizarInterno(ctx, 'rdos', v!, { substituido_por: novo })
  const copia: Linha = {
    id: novo, empresa_id: v!.empresa_id, obra_id: v!.obra_id, numero: v!.numero, revisao: Number(v!.revisao) + 1, rdo_origem_id: v!.id,
    substituido_por: null, motivo_revisao: motivo, data: v!.data, status: 'em_preenchimento', motivo_status: null,
    status_alterado_em: ctx.agora, status_alterado_por: ctx.usuario!.id, aprovado_em: null, aprovado_por: null,
    hora_inicio: v!.hora_inicio, hora_fim: v!.hora_fim, intervalo_min: v!.intervalo_min, clima: v!.clima, mao_obra: v!.mao_obra,
    equipamentos: v!.equipamentos, atividades: v!.atividades, materiais: v!.materiais, ocorrencias: v!.ocorrencias, observacoes: v!.observacoes,
    arquivado_em: null, arquivado_por: null, motivo_arquivamento: null,
  }
  inserirInterno(ctx, 'rdos', copia)
  // as fotos acompanham a nova revisão (o conteúdo no Drive é o mesmo)
  let capa: string | null = null
  for (const a of ctx.banco.onde('arquivos', (x) => x.entidade === 'rdo' && x.entidade_id === v!.id && !x.arquivado_em)) {
    const nid = ctx.amb.uuid()
    if (a.id === v!.capa_id) capa = nid
    inserirInterno(ctx, 'arquivos', { ...a, id: nid, entidade_id: novo, arquivado_em: null, arquivado_por: null, motivo_arquivamento: null })
  }
  // a capa escolhida continua a mesma na nova revisão
  if (capa) atualizarInterno(ctx, 'rdos', ctx.banco.achar('rdos', novo)!, { capa_id: capa })
  return { id: novo }
}

// ---------------------------------------------------------------------------
// Dashboard (fn_dashboard)
// ---------------------------------------------------------------------------
function dashboard(ctx: Ctx, d: Record<string, any>) {
  exigirMembro(ctx, d.empresa_id)
  if (!tem(ctx, d.empresa_id, 'dashboard', 'ver')) negar('Sem permissão para ver o dashboard')
  const f = d.filtros ?? {}
  const hoje = hojeBrasilia(ctx.agora)
  const base = ctx.banco.todas('obras')
    .filter((o) => o.empresa_id === d.empresa_id && !o.arquivado_em && podeVerObra(ctx, o))
    .map((o) => REGRAS.obras.leitura!(ctx, { ...o }))
    .filter((o) => (!f.cliente || o.cliente_id === f.cliente) && (!f.categoria || o.categoria_id === f.categoria) && (!f.status || o.status === f.status)
      && (!f.gestor || o.gestor_id === f.gestor || o.supervisor_id === f.gestor)
      && (!f.inicio || String(o.data_conclusao_real ?? o.data_conclusao_prevista ?? '9999-12-31') >= f.inicio)
      && (!f.fim || String(o.data_inicio_real ?? o.data_inicio_prevista ?? '0000-01-01') <= f.fim))
  const ids = new Set(base.map((o) => o.id))
  const finVisivel = tem(ctx, d.empresa_id, 'financeiro', 'ver')
  const fin = finVisivel ? ctx.banco.todas('obra_financeiro').filter((x) => ids.has(x.obra_id)) : []
  const conta = (s: string) => base.filter((o) => o.status === s).length
  const naoCanc = base.filter((o) => o.status !== 'cancelada')
  const ativos = ['prevista', 'em_andamento', 'paralisada']
  const agrupa = <K extends string>(chave: (o: Linha) => K) => {
    const m = new Map<K, Linha[]>(); base.forEach((o) => { const k = chave(o); m.set(k, [...(m.get(k) ?? []), o]) }); return m
  }
  const diasEntre = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400_000
  const porCat = [...agrupa((o) => String(o.categoria_id ?? '')).entries()]
    .map(([k, l]) => ({ categoria_id: k || null, categoria: (l[0].categoria_nome as string) ?? 'Sem categoria', qtd: l.length }))
    .sort((a, b) => b.qtd - a.qtd)
  const obraPorId = new Map(base.map((o) => [o.id, o]))
  return {
    total: base.length, em_andamento: conta('em_andamento'), concluidas: conta('concluida'), paralisadas: conta('paralisada'),
    previstas: conta('prevista'), canceladas: conta('cancelada'), atrasadas: base.filter((o) => o.atrasada).length,
    percentual_medio: naoCanc.length ? Math.round(10 * naoCanc.reduce((s, o) => s + Number(o.percentual_conclusao ?? 0), 0) / naoCanc.length) / 10 : 0,
    clientes_ativos: new Set(base.filter((o) => ativos.includes(String(o.status))).map((o) => o.cliente_id)).size,
    financeiro_visivel: finVisivel,
    valor_contratado: fin.reduce((s, x) => s + Number(x.valor_contratado ?? 0), 0),
    orcamento_previsto: fin.reduce((s, x) => s + Number(x.orcamento_previsto ?? 0), 0),
    por_status: [...agrupa((o) => String(o.status)).entries()].map(([status, l]) => ({ status, qtd: l.length })),
    por_categoria: porCat,
    execucao: base.filter((o) => ativos.includes(String(o.status))).slice(0, 15).map((o) => ({
      id: o.id, codigo: o.codigo, nome: o.nome, percentual: o.percentual_conclusao,
      previsto: !o.data_inicio_prevista || !o.data_conclusao_prevista ? null
        : String(o.data_conclusao_prevista) <= String(o.data_inicio_prevista) ? 100
          : Math.min(100, Math.max(0, Math.round(1000 * diasEntre(String(o.data_inicio_prevista), hoje) / diasEntre(String(o.data_inicio_prevista), String(o.data_conclusao_prevista))) / 10)),
      atrasada: o.atrasada,
    })).sort((a, b) => Number(b.percentual ?? 0) - Number(a.percentual ?? 0)),
    valor_por_obra: fin.filter((x) => x.valor_contratado !== null || x.orcamento_previsto !== null).map((x) => {
      const o = obraPorId.get(x.obra_id)!
      return { id: o.id, codigo: o.codigo, nome: o.nome, valor_contratado: x.valor_contratado, orcamento_previsto: x.orcamento_previsto }
    }).sort((a, b) => Number(b.valor_contratado ?? -1) - Number(a.valor_contratado ?? -1)),
    proximas_entregas: base.filter((o) => ativos.includes(String(o.status)) && o.data_conclusao_prevista)
      .sort((a, b) => String(a.data_conclusao_prevista).localeCompare(String(b.data_conclusao_prevista))).slice(0, 8)
      .map((o) => ({ id: o.id, codigo: o.codigo, nome: o.nome, data: o.data_conclusao_prevista, atrasada: o.atrasada })),
  }
}

// ---------------------------------------------------------------------------
// Categorias, diretório, usuários, empresa e auditoria
// ---------------------------------------------------------------------------
function categorias(ctx: Ctx, d: Record<string, any>) {
  exigirMembro(ctx, d.empresa_id)
  return ctx.banco.onde('categorias_obra', (c) => c.empresa_id === d.empresa_id).sort((a, b) => Number(a.ordem) - Number(b.ordem))
}

function diretorio(ctx: Ctx, d: Record<string, any>) {
  exigirMembro(ctx, d.empresa_id)
  return ctx.banco.onde('membros', (m) => m.empresa_id === d.empresa_id)
    .map((m) => ({ id: m.id, empresa_id: m.empresa_id, nome: m.nome, cargo: m.cargo, ativo: m.ativo, user_id: m.user_id }))
}

function usuariosListar(ctx: Ctx, d: Record<string, any>) {
  if (!tem(ctx, d.empresa_id, 'usuarios', 'ver')) negar('Sem permissão para ver os usuários')
  return {
    perfis: PERFIS.map((p) => perfilPublico(p, String(d.empresa_id))),
    membros: ctx.banco.onde('membros', (m) => m.empresa_id === d.empresa_id).map((m) => ({ ...m, perfis: perfilPublico(perfilPorId(m.perfil_id) ?? PERFIS[2], String(d.empresa_id)) }))
      .sort((a, b) => String((a as Linha).nome).localeCompare(String((b as Linha).nome), 'pt-BR')),
  }
}

/** Cadastra ou altera um usuário (equivale a convites + tg_membros_regras). O acesso vale assim que é salvo. */
function usuariosSalvar(ctx: Ctx, d: Record<string, any>) {
  const empresa = d.empresa_id
  if (!tem(ctx, empresa, 'usuarios', d.id ? 'editar' : 'criar')) negar('Sem permissão para cadastrar ou alterar usuários')
  const email = String(d.email ?? '').trim().toLowerCase()
  const nome = String(d.nome ?? '').trim()
  const perfil = perfilPorId(d.perfil_id)
  if (!perfil) invalido('Perfil inválido')
  const clienteId = perfil!.tipo === 'cliente' ? (d.cliente_id || null) : null
  if (perfil!.tipo === 'cliente' && !clienteId) invalido('Usuário do tipo cliente deve estar vinculado a um cliente')
  if (clienteId) { const c = ctx.banco.achar('clientes', clienteId); if (!c || c.empresa_id !== empresa) invalido('Cliente não pertence à empresa') }
  if (nome.length < 2) invalido('Informe o nome')
  const campos = { nome, perfil_id: perfil!.id, cliente_id: clienteId, cargo: d.cargo ? String(d.cargo).slice(0, 80) : null,
    telefone: d.telefone ? String(d.telefone).slice(0, 30) : null, ativo: d.ativo !== false }
  if (d.id) {
    if (!tem(ctx, empresa, 'usuarios', 'editar')) negar('Sem permissão para alterar usuários')
    const a = ctx.banco.achar('membros', d.id)
    if (!a || a.empresa_id !== empresa) naoEncontrado('Usuário não encontrado')
    if (d.versao !== undefined && Number(d.versao) !== Number(a!.versao)) throw new ErroApi('40001', 'O usuário foi alterado por outra pessoa. Recarregue a lista.')
    if (a!.user_id === ctx.usuario!.id && (campos.perfil_id !== a!.perfil_id || campos.ativo !== a!.ativo))
      negar('Você não pode alterar o próprio perfil ou desativar a si mesmo')
    const outrosAdmins = ctx.banco.onde('membros', (m) => m.empresa_id === empresa && m.ativo === true && m.id !== a!.id && !!perfilPorId(m.perfil_id)?.administrador).length
    if (outrosAdmins === 0 && !(campos.ativo && perfil!.administrador)) invalido('A empresa precisa de ao menos um administrador ativo')
    return atualizarInterno(ctx, 'membros', a!, campos)
  }
  if (!tem(ctx, empresa, 'usuarios', 'criar')) negar('Sem permissão para cadastrar usuários')
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) invalido('E-mail inválido')
  let u = ctx.banco.onde('usuarios', (x) => x.email === email)[0]
  if (u && ctx.banco.onde('membros', (m) => m.empresa_id === empresa && m.user_id === u!.id).length)
    throw new ErroApi('23505', 'Este e-mail já está cadastrado. Edite o usuário existente.')
  if (!u) u = criarUsuario(ctx, email, null)
  return inserirInterno(ctx, 'membros', { id: ctx.amb.uuid(), empresa_id: empresa, user_id: u.id, email, ...campos })
}

const CAMPOS_EMPRESA = ['razao_social', 'nome_fantasia', 'cnpj', 'email', 'telefone', 'endereco', 'cidade', 'estado', 'logo_path',
  'cor_primaria', 'cor_secundaria', 'prefixo_obra', 'prefixo_cliente']
function empresaAtualizar(ctx: Ctx, d: Record<string, any>) {
  if (!tem(ctx, d.empresa_id, 'configuracoes', 'editar')) negar('Sem permissão para alterar as configurações')
  const a = ctx.banco.achar('empresas', d.empresa_id)
  if (!a) naoEncontrado('Empresa não encontrada')
  if (d.base_versao !== undefined && Number(d.base_versao) !== Number(a!.versao)) return []
  const p = normalizarEntrada('empresas', Object.fromEntries(Object.entries(d.patch ?? {}).filter(([k]) => CAMPOS_EMPRESA.includes(k))))
  const n = { ...a!, ...p }
  if (String(n.razao_social ?? '').trim().length < 2) invalido('Informe a razão social')
  if (n.cnpj) { n.cnpj = String(n.cnpj).replace(/\D/g, ''); if (String(n.cnpj).length !== 14) invalido('CNPJ deve ter 14 dígitos') }
  for (const c of ['cor_primaria', 'cor_secundaria']) if (!/^#[0-9A-Fa-f]{6}$/.test(String(n[c]))) invalido('Cor inválida (use o formato #RRGGBB)')
  for (const c of ['prefixo_obra', 'prefixo_cliente']) if (!/^[A-Z0-9]{1,6}$/.test(String(n[c]))) invalido('Prefixo inválido (até 6 letras maiúsculas ou números)')
  carimboAlteracao(ctx, 'empresas', a!, n)
  ctx.banco.atualizar('empresas', n)
  auditar(ctx, 'empresas', a!, n)
  return [n]
}

function auditoriaListar(ctx: Ctx, d: Record<string, any>) {
  if (!tem(ctx, d.empresa_id, 'auditoria', 'ver')) negar('Sem permissão para ver a auditoria')
  const tabelas: string[] | null = Array.isArray(d.tabelas) && d.tabelas.length ? d.tabelas.map(String) : null
  const registro = d.registro ? String(d.registro) : null
  const de = d.de ? Date.parse(String(d.de)) : null
  const ate = d.ate ? Date.parse(String(d.ate)) : null
  const por = Math.min(200, Math.max(1, Number(d.por ?? 50)))
  const pagina = Math.max(0, Number(d.pagina ?? 0))
  return ctx.banco.todas('auditoria')
    .filter((a) => a.empresa_id === d.empresa_id && (!tabelas || tabelas.includes(String(a.tabela)))
      && (!registro || a.registro_id === registro || String(a.registro_id).startsWith(`${registro}:`))
      && (de === null || Date.parse(String(a.criado_em)) >= de) && (ate === null || Date.parse(String(a.criado_em)) <= ate))
    .sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)))
    .slice(pagina * por, pagina * por + por)
}

const ACOES: Record<string, (ctx: Ctx, d: Record<string, any>) => unknown> = {
  sessao: (ctx) => sessao(ctx),
  listar, buscar, inserir, atualizar, enviarArquivo, baixarArquivo, rdoNovaRevisao, dashboard, categorias, diretorio,
  'usuarios.listar': usuariosListar, 'usuarios.salvar': usuariosSalvar,
  'empresa.atualizar': empresaAtualizar, 'auditoria.listar': auditoriaListar,
}
