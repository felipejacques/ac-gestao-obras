// Regras de cada aba: quem vê, quem grava e o que é validado.
// Porte fiel das políticas (RLS) e gatilhos do banco original (migrações fase1, fase2a, fase2c).
import { ehCliente, hojeBrasilia, membroDe, podeVerObra, podeVerObraId, tem, tipoPerfil, uid, type Ctx } from './contexto'
import { canonico, diferente } from './esquema'
import { sha256Hex } from './sha256'
import { duplicado, invalido, negar, referencia, type Linha } from './tipos'

export interface Regra {
  ver(ctx: Ctx, l: Linha): boolean
  leitura?(ctx: Ctx, l: Linha): Linha
  inserir(ctx: Ctx, n: Linha): void
  /** Condição para a linha poder ser alterada (sem ela, a gravação "não encontra" o registro). */
  podeAtualizar?(ctx: Ctx, a: Linha): boolean
  atualizar(ctx: Ctx, a: Linha, n: Linha): void
  /** Efeitos depois de gravar a inclusão (na mesma transação). */
  depoisInserir?(ctx: Ctx, n: Linha): void
}

/** Limite por arquivo na V1 (o Apps Script recebe o conteúdo dentro da requisição). */
export const LIMITE_ARQUIVO = 25 * 1024 * 1024
const RDO_EDITAVEIS = ['rascunho', 'em_preenchimento', 'devolvido', 'reprovado']
const RDO_STATUS = ['rascunho', 'em_preenchimento', 'aguardando_revisao', 'devolvido', 'aguardando_assinatura',
  'aguardando_aprovacao_cliente', 'aprovado', 'reprovado', 'finalizado']
const RDO_VISIVEL_CLIENTE = ['aguardando_aprovacao_cliente', 'aprovado', 'reprovado', 'finalizado']

const tam = (v: unknown) => (v === null || v === undefined ? 0 : String(v).trim().length)
const ehData = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
const ehHora = (v: unknown) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v)
const ehDataHora = (v: unknown) => typeof v === 'string' && !Number.isNaN(Date.parse(v))
const um = (v: unknown, lista: string[], msg: string) => { if (!lista.includes(String(v))) invalido(msg) }
const max = (v: unknown, n: number, campo: string) => { if (v !== null && v !== undefined && String(v).length > n) invalido(`${campo}: máximo de ${n} caracteres`) }
const entre = (v: unknown, a: number, b: number, msg: string) => { if (v !== null && v !== undefined && !(Number(v) >= a && Number(v) <= b)) invalido(msg) }
const dataOpc = (v: unknown, campo: string) => { if (v !== null && v !== undefined && !ehData(v)) invalido(`${campo}: data inválida`) }
const coordenadas = (n: Linha) => {
  entre(n.latitude, -90, 90, 'Latitude inválida')
  entre(n.longitude, -180, 180, 'Longitude inválida')
}

/** Arquivamento com justificativa (tg_arquivamento). */
export function arquivamento(ctx: Ctx, a: Linha, n: Linha, modulo: string, extraPermite = false) {
  if ((a.arquivado_em ?? null) === (n.arquivado_em ?? null)) return
  if (!tem(ctx, n.empresa_id, modulo, 'arquivar') && !extraPermite) negar('Sem permissão para arquivar/desarquivar')
  if (n.arquivado_em) {
    if (tam(n.motivo_arquivamento) < 5) invalido('Informe a justificativa do arquivamento (mínimo 5 caracteres)')
    n.arquivado_em = ctx.agora
    n.arquivado_por = uid(ctx)
  } else {
    n.arquivado_por = null
  }
}

function sequencia(ctx: Ctx, empresa: unknown, tipo: string, ano: number): number {
  const id = `${empresa}|${tipo}|${ano}`
  const s = ctx.banco.achar('sequencias', id)
  if (s) { s.ultimo = Number(s.ultimo) + 1; ctx.banco.atualizar('sequencias', s); return Number(s.ultimo) }
  ctx.banco.inserir('sequencias', { id, empresa_id: empresa, tipo, ano, ultimo: 1 })
  return 1
}
/** Número sequencial dentro da obra (RDO nº 1, 2, 3…). */
export const proximoNumeroObra = (ctx: Ctx, empresa: unknown, obra: unknown, tipo: string) => sequencia(ctx, empresa, `${tipo}:${obra}`, 0)
/** Código PREFIXO-ANO-0001 por empresa e ano (tg_codigo). */
function codigo(ctx: Ctx, n: Linha, tipo: 'obra' | 'cliente', a?: Linha) {
  if (a) { if (diferente(a.codigo, n.codigo)) negar('O código não pode ser alterado'); return }
  if (tam(n.codigo) > 0) return
  const emp = ctx.banco.achar('empresas', n.empresa_id)
  const prefixo = String((tipo === 'obra' ? emp?.prefixo_obra : emp?.prefixo_cliente) ?? (tipo === 'obra' ? 'OB' : 'CL'))
  const ano = Number(hojeBrasilia(ctx.agora).slice(0, 4))
  n.codigo = `${prefixo}-${ano}-${String(sequencia(ctx, n.empresa_id, tipo, ano)).padStart(4, '0')}`
}
const membroDaEmpresa = (ctx: Ctx, id: unknown, empresa: unknown) => {
  const m = ctx.banco.achar('membros', id)
  return !!m && m.empresa_id === empresa
}

// ---------------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------------
function validarCliente(ctx: Ctx, n: Linha) {
  if (tam(n.nome) < 2) invalido('Informe o nome do cliente')
  n.tipo_pessoa = n.tipo_pessoa ?? 'PJ'
  um(n.tipo_pessoa, ['PF', 'PJ'], 'Tipo de pessoa inválido')
  if (n.documento !== null && n.documento !== undefined) {
    n.documento = String(n.documento).replace(/\D/g, '') || null
    if (n.documento && !(String(n.documento).length === (n.tipo_pessoa === 'PF' ? 11 : 14))) invalido('CPF/CNPJ inválido para o tipo de pessoa (documento)')
    if (n.documento && ctx.banco.onde('clientes', (c) => c.empresa_id === n.empresa_id && c.documento === n.documento && c.id !== n.id).length)
      duplicado('duplicate key value violates unique constraint "clientes_documento_unico"')
  }
  max(n.estado, 2, 'UF')
}
const clientes: Regra = {
  ver: (ctx, l) => tem(ctx, l.empresa_id, 'clientes', 'ver') || membroDe(ctx, l.empresa_id)?.cliente_id === l.id,
  inserir(ctx, n) {
    if (!tem(ctx, n.empresa_id, 'clientes', 'criar')) negar('Sem permissão para cadastrar clientes')
    codigo(ctx, n, 'cliente')
    validarCliente(ctx, n)
  },
  podeAtualizar: (ctx, a) => tem(ctx, a.empresa_id, 'clientes', 'editar') || tem(ctx, a.empresa_id, 'clientes', 'arquivar'),
  atualizar(ctx, a, n) {
    codigo(ctx, n, 'cliente', a)
    arquivamento(ctx, a, n, 'clientes')
    validarCliente(ctx, n)
  },
}

// ---------------------------------------------------------------------------
// Categorias de obra (Configurações)
// ---------------------------------------------------------------------------
const categorias_obra: Regra = {
  ver: (ctx, l) => !!membroDe(ctx, l.empresa_id),
  inserir(ctx, n) {
    if (!tem(ctx, n.empresa_id, 'configuracoes', 'editar')) negar('Sem permissão para alterar as configurações')
    if (tam(n.nome) < 2) invalido('Informe o nome da categoria')
    n.ativo = n.ativo ?? true; n.ordem = n.ordem ?? 0
    if (ctx.banco.onde('categorias_obra', (c) => c.empresa_id === n.empresa_id && String(c.nome).trim().toLowerCase() === String(n.nome).trim().toLowerCase()).length)
      duplicado('Já existe um registro com este nome')
  },
  podeAtualizar: (ctx, a) => tem(ctx, a.empresa_id, 'configuracoes', 'editar'),
  atualizar(ctx, _a, n) {
    if (tam(n.nome) < 2) invalido('Informe o nome da categoria')
    if (ctx.banco.onde('categorias_obra', (c) => c.empresa_id === n.empresa_id && c.id !== n.id && String(c.nome).trim().toLowerCase() === String(n.nome).trim().toLowerCase()).length)
      duplicado('Já existe um registro com este nome')
  },
}

// ---------------------------------------------------------------------------
// Obras (+ dados da visão v_obras na leitura)
// ---------------------------------------------------------------------------
const STATUS_OBRA = ['prevista', 'em_andamento', 'paralisada', 'concluida', 'cancelada']
function validarObra(ctx: Ctx, n: Linha) {
  if (tam(n.nome) < 2) invalido('Informe o nome da obra')
  n.status = n.status ?? 'prevista'
  um(n.status, STATUS_OBRA, 'Status da obra inválido')
  n.percentual_conclusao = n.percentual_conclusao ?? 0
  entre(n.percentual_conclusao, 0, 100, 'O percentual de conclusão deve estar entre 0 e 100')
  for (const c of ['data_inicio_prevista', 'data_inicio_real', 'data_conclusao_prevista', 'data_conclusao_real']) dataOpc(n[c], c)
  if (n.data_conclusao_prevista && n.data_inicio_prevista && String(n.data_conclusao_prevista) < String(n.data_inicio_prevista)) invalido('violates check data_conclusao_prevista')
  if (n.data_conclusao_real && n.data_inicio_real && String(n.data_conclusao_real) < String(n.data_inicio_real)) invalido('A conclusão real deve ser posterior ao início real.')
  if (n.status === 'concluida' && !n.data_conclusao_real) invalido('violates check data_conclusao_real')
  if (n.status === 'em_andamento' && !n.data_inicio_real) invalido('violates check data_inicio_real')
  coordenadas(n)
  max(n.estado, 2, 'UF')
  // foto de capa do card: arquivo enviado na pasta "capa" desta obra
  if (n.capa_caminho && !new RegExp(`^${n.empresa_id}/obras/${n.id}/capa/[A-Za-z0-9._-]{1,120}$`).test(String(n.capa_caminho))) invalido('Foto de capa inválida')
  const cli = ctx.banco.achar('clientes', n.cliente_id)
  if (!cli || cli.empresa_id !== n.empresa_id) referencia('Cliente não pertence à empresa')
  if (n.categoria_id) { const c = ctx.banco.achar('categorias_obra', n.categoria_id); if (!c || c.empresa_id !== n.empresa_id) referencia('Categoria não pertence à empresa') }
  if (n.gestor_id && !membroDaEmpresa(ctx, n.gestor_id, n.empresa_id)) referencia('Gestor não pertence à empresa')
  if (n.supervisor_id && !membroDaEmpresa(ctx, n.supervisor_id, n.empresa_id)) referencia('Supervisor não pertence à empresa')
}
const obras: Regra = {
  ver: (ctx, l) => podeVerObra(ctx, l),
  leitura(ctx, l) {
    const cli = ctx.banco.achar('clientes', l.cliente_id)
    const cat = ctx.banco.achar('categorias_obra', l.categoria_id)
    const atrasada = !l.arquivado_em && ['prevista', 'em_andamento', 'paralisada'].includes(String(l.status))
      && !!l.data_conclusao_prevista && String(l.data_conclusao_prevista) < hojeBrasilia(ctx.agora)
    return { ...l, cliente_nome: cli?.nome ?? null, categoria_nome: cat?.nome ?? null, atrasada }
  },
  inserir(ctx, n) {
    if (!tem(ctx, n.empresa_id, 'obras', 'criar')) negar('Sem permissão para cadastrar obras')
    codigo(ctx, n, 'obra')
    validarObra(ctx, n)
  },
  podeAtualizar: (ctx, a) => podeVerObra(ctx, a) && (tem(ctx, a.empresa_id, 'obras', 'editar') || tem(ctx, a.empresa_id, 'obras', 'arquivar')),
  atualizar(ctx, a, n) {
    codigo(ctx, n, 'obra', a)
    arquivamento(ctx, a, n, 'obras')
    validarObra(ctx, n)
  },
}

// ---------------------------------------------------------------------------
// Valores da obra (módulo financeiro)
// ---------------------------------------------------------------------------
const podeFin = (ctx: Ctx, l: Linha) => tem(ctx, l.empresa_id, 'financeiro', 'editar') && podeVerObraId(ctx, l.obra_id)
function validarFin(ctx: Ctx, n: Linha) {
  const o = ctx.banco.achar('obras', n.obra_id)
  if (!o || o.empresa_id !== n.empresa_id) referencia('Obra não pertence à empresa')
  for (const c of ['valor_contratado', 'orcamento_previsto']) if (n[c] !== null && n[c] !== undefined && Number(n[c]) < 0) invalido('Valores não podem ser negativos')
}
const obra_financeiro: Regra = {
  ver: (ctx, l) => tem(ctx, l.empresa_id, 'financeiro', 'ver') && podeVerObraId(ctx, l.obra_id),
  inserir(ctx, n) { if (!podeFin(ctx, n)) negar('Sem permissão para alterar valores da obra'); validarFin(ctx, n) },
  podeAtualizar: podeFin,
  atualizar(ctx, _a, n) { validarFin(ctx, n) },
}

// ---------------------------------------------------------------------------
// RDO (tg_rdos_regras, fn_rdo_validar, fn_pode_ver_rdo)
// ---------------------------------------------------------------------------
export function conteudoRdo(r: Linha) {
  return {
    id: r.id, obra_id: r.obra_id, numero: r.numero, revisao: r.revisao, data: r.data,
    hora_inicio: r.hora_inicio ?? null, hora_fim: r.hora_fim ?? null, intervalo_min: r.intervalo_min ?? null,
    clima: r.clima ?? {}, mao_obra: r.mao_obra ?? [], equipamentos: r.equipamentos ?? [], atividades: r.atividades ?? [],
    materiais: r.materiais ?? [], ocorrencias: r.ocorrencias ?? [], observacoes: r.observacoes ?? null,
  }
}
export const hashRdo = (r: Linha) => sha256Hex(canonico(conteudoRdo(r)))

function validarCapa(ctx: Ctx, n: Linha) {
  // a foto pode ainda estar na fila do aparelho (offline): aceita um id ainda desconhecido e a tela usa a 1ª foto até ela chegar
  const f = ctx.banco.achar('arquivos', n.capa_id)
  if (f && (f.entidade !== 'rdo' || f.entidade_id !== n.id || f.arquivado_em || f.tipo !== 'foto')) referencia('A foto de capa precisa ser uma foto deste RDO')
}
const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))
function validarRdo(n: Linha) {
  n.clima = n.clima ?? {}
  for (const c of ['mao_obra', 'equipamentos', 'atividades', 'materiais', 'ocorrencias']) n[c] = n[c] ?? []
  if (typeof n.clima !== 'object' || Array.isArray(n.clima)) invalido('Clima inválido')
  for (const c of ['mao_obra', 'equipamentos', 'atividades', 'materiais', 'ocorrencias']) {
    if (!Array.isArray(n[c])) invalido(`Lista ${c} inválida`)
    if ((n[c] as unknown[]).length > 200) invalido(`Lista ${c}: máximo de 200 linhas`)
  }
  if (!ehData(n.data) || String(n.data) < '2000-01-01' || String(n.data) > '2100-12-31') invalido('Data do RDO inválida')
  for (const c of ['hora_inicio', 'hora_fim']) if (n[c] !== null && n[c] !== undefined && !ehHora(n[c])) invalido('Horário inválido')
  if (n.hora_inicio && n.hora_fim && String(n.hora_fim) <= String(n.hora_inicio)) invalido('O horário de término deve ser depois do início')
  entre(n.intervalo_min, 0, 600, 'Intervalo deve estar entre 0 e 600 minutos')
  max(n.observacoes, 20000, 'Observações')
  const obj = (it: unknown) => typeof it === 'object' && it !== null && !Array.isArray(it)
  const t = (it: Record<string, unknown>, k: string) => String(it[k] ?? '').trim() !== ''
  for (const it of n.mao_obra as Record<string, unknown>[]) {
    if (!obj(it) || !t(it, 'funcao')) invalido('Mão de obra: informe a função em todas as linhas')
    const q = num(it.quantidade); if (q === null || !(q >= 0 && q <= 10000)) invalido('Mão de obra: quantidade inválida')
    const h = num(it.horas); if (h !== null && !(h >= 0 && h <= 24)) invalido('Mão de obra: horas devem estar entre 0 e 24')
    for (const c of ['entrada', 'saida', 'intervalo']) if (it[c] !== null && it[c] !== undefined && it[c] !== '' && !ehHora(it[c])) invalido('Mão de obra: horário inválido')
    if (it.entrada && it.saida && String(it.saida) <= String(it.entrada)) invalido('Mão de obra: a saída deve ser depois da entrada')
    max(it.nome, 120, 'Nome na mão de obra')
  }
  for (const it of n.equipamentos as Record<string, unknown>[]) {
    if (!obj(it) || !t(it, 'descricao')) invalido('Equipamentos: informe a descrição em todas as linhas')
    const q = num(it.quantidade); if (q === null || !(q >= 0 && q <= 10000)) invalido('Equipamentos: quantidade inválida')
    const h = num(it.horas); if (h !== null && !(h >= 0 && h <= 24)) invalido('Equipamentos: horas devem estar entre 0 e 24')
  }
  for (const it of n.atividades as Record<string, unknown>[]) {
    if (!obj(it) || !t(it, 'descricao')) invalido('Atividades: informe a descrição em todas as linhas')
    const p = num(it.percentual); if (p !== null && !(p >= 0 && p <= 100)) invalido('Atividades: percentual deve estar entre 0 e 100')
  }
  for (const it of n.materiais as Record<string, unknown>[]) {
    if (!obj(it) || !t(it, 'descricao')) invalido('Materiais: informe a descrição em todas as linhas')
    const q = num(it.quantidade); if (q === null || !(q >= 0)) invalido('Materiais: quantidade inválida')
    if (it.movimento !== undefined && it.movimento !== null) um(it.movimento, ['recebido', 'utilizado'], 'Materiais: movimento inválido')
  }
  for (const it of n.ocorrencias as Record<string, unknown>[]) {
    if (!obj(it) || !t(it, 'descricao')) invalido('Ocorrências: informe a descrição em todas as linhas')
    const et = it.etiquetas
    if (et !== undefined && et !== null && (!Array.isArray(et) || et.length > 12 || et.some((e) => typeof e !== 'string' || e.length > 60))) invalido('Ocorrências: etiquetas inválidas')
  }
}
function unicoPorData(ctx: Ctx, n: Linha) {
  if (n.substituido_por || n.arquivado_em) return
  if (ctx.banco.onde('rdos', (r) => r.obra_id === n.obra_id && r.data === n.data && r.id !== n.id && !r.substituido_por && !r.arquivado_em).length)
    duplicado('duplicate key value violates unique constraint "rdos_obra_data_vigente"')
}
const editorRdo = (ctx: Ctx, n: Linha, a: Linha) => !ehCliente(ctx, n.empresa_id) &&
  (tem(ctx, n.empresa_id, 'rdo', 'editar') || (tem(ctx, n.empresa_id, 'rdo', 'criar') && a.criado_por === uid(ctx)))
export const podeVerRdo = (ctx: Ctx, l: Linha) => tem(ctx, l.empresa_id, 'rdo', 'ver') && podeVerObraId(ctx, l.obra_id)
  && (!ehCliente(ctx, l.empresa_id) || RDO_VISIVEL_CLIENTE.includes(String(l.status)))

const rdos: Regra = {
  ver: podeVerRdo,
  inserir(ctx, n) {
    if (!tem(ctx, n.empresa_id, 'rdo', 'criar') || !podeVerObraId(ctx, n.obra_id) || ehCliente(ctx, n.empresa_id)) negar('Sem permissão para registrar RDO nesta obra')
    validarRdo(n)
    const o = ctx.banco.achar('obras', n.obra_id)
    if (!o || o.empresa_id !== n.empresa_id) referencia('Obra não pertence à empresa')
    if (o!.arquivado_em) invalido('Não é possível registrar RDO em obra arquivada')
    n.status = n.status ?? 'rascunho'
    if (!['rascunho', 'em_preenchimento'].includes(String(n.status))) invalido('Um RDO novo começa como rascunho ou em preenchimento')
    n.numero = proximoNumeroObra(ctx, n.empresa_id, n.obra_id, 'rdo')
    Object.assign(n, { revisao: 0, rdo_origem_id: null, substituido_por: null, motivo_revisao: null, motivo_status: null,
      aprovado_em: null, aprovado_por: null, status_alterado_em: ctx.agora, status_alterado_por: uid(ctx), arquivado_em: null, arquivado_por: null })
    unicoPorData(ctx, n)
  },
  podeAtualizar: podeVerRdo,
  atualizar(ctx, a, n) {
    validarRdo(n)
    for (const c of ['obra_id', 'numero', 'revisao', 'rdo_origem_id', 'substituido_por', 'motivo_revisao', 'aprovado_em', 'aprovado_por'])
      if (diferente(a[c], n[c])) negar('Campos de controle do RDO não podem ser alterados')
    if (a.substituido_por) negar('Esta revisão do RDO foi substituída por uma nova e não pode ser alterada')
    const editor = editorRdo(ctx, n, a)
    const cliente = ehCliente(ctx, n.empresa_id)
    const aprovar = tem(ctx, n.empresa_id, 'rdo', 'aprovar')
    const assinar = tem(ctx, n.empresa_id, 'rdo', 'assinar')
    if (diferente(conteudoRdo(a), conteudoRdo(n))) {
      if (!RDO_EDITAVEIS.includes(String(a.status)) && !(a.status === 'aguardando_revisao' && tem(ctx, a.empresa_id, 'rdo', 'editar')))
        negar('RDO bloqueado para edição neste status. Para corrigir, gere uma nova revisão.')
      if (!editor) negar('Sem permissão para editar este RDO')
    }
    if ((a.arquivado_em ?? null) !== (n.arquivado_em ?? null) && !RDO_EDITAVEIS.includes(String(a.status))) negar('Somente RDO em elaboração pode ser arquivado')
    if (diferente(a.capa_id, n.capa_id)) {
      if (!RDO_EDITAVEIS.includes(String(a.status)) && !(a.status === 'aguardando_revisao' && tem(ctx, a.empresa_id, 'rdo', 'editar')))
        negar('A foto de capa só pode ser trocada com o RDO em elaboração ou em revisão')
      if (!editor) negar('Sem permissão para editar este RDO')
      if (n.capa_id) validarCapa(ctx, n)
    }
    if (n.status !== a.status) {
      const de = String(a.status), para = String(n.status)
      um(para, RDO_STATUS, 'Status inválido')
      let ok: boolean | null = null
      if (RDO_EDITAVEIS.includes(de) && ['rascunho', 'em_preenchimento', 'aguardando_revisao'].includes(para)) ok = editor
      else if (de === 'aguardando_revisao' && para === 'em_preenchimento') ok = editor
      else if (de === 'aguardando_revisao' && ['devolvido', 'aguardando_assinatura'].includes(para)) ok = aprovar && !cliente
      else if (de === 'aguardando_assinatura' && para === 'devolvido') ok = aprovar && !cliente
      else if (de === 'aguardando_assinatura' && para === 'aguardando_aprovacao_cliente') ok = (aprovar || assinar) && !cliente
      else if (de === 'aguardando_assinatura' && para === 'aprovado') ok = aprovar && !cliente
      else if (de === 'aguardando_aprovacao_cliente' && ['aprovado', 'reprovado'].includes(para)) ok = aprovar
      else if (de === 'aprovado' && para === 'finalizado') ok = aprovar && !cliente
      if (ok === null) invalido(`Mudança de status não permitida: ${de} → ${para}`)
      if (!ok) negar(`Sem permissão para mudar o RDO de ${de} para ${para}`)
      const ass = ctx.banco.onde('assinaturas', (s) => s.entidade === 'rdo' && s.entidade_id === a.id).length
      if (de === 'aguardando_assinatura' && ['aguardando_aprovacao_cliente', 'aprovado'].includes(para) && ass === 0)
        invalido('O RDO precisa de pelo menos uma assinatura antes de seguir')
      if (['devolvido', 'reprovado'].includes(para)) {
        if (tam(n.motivo_status) < 5) invalido('Informe o motivo (mínimo 5 caracteres)')
      } else if (!diferente(n.motivo_status, a.motivo_status)) n.motivo_status = null
      if (para === 'aprovado') { n.aprovado_em = ctx.agora; n.aprovado_por = uid(ctx) }
      n.status_alterado_em = ctx.agora; n.status_alterado_por = uid(ctx)
    } else if (diferente(n.motivo_status, a.motivo_status)) invalido('O motivo só pode ser informado junto com a mudança de status')
    arquivamento(ctx, a, n, 'rdo')
    if (!podeVerObraId(ctx, n.obra_id)) negar('Sem acesso a esta obra')
    unicoPorData(ctx, n)
  },
}

// ---------------------------------------------------------------------------
// Ocorrências (tg_ocorrencias_regras)
// ---------------------------------------------------------------------------
const TIPOS_OC = ['seguranca', 'acidente', 'quase_acidente', 'qualidade', 'nao_conformidade', 'ambiental', 'atraso', 'clima',
  'material', 'equipamento', 'projeto', 'cliente', 'outro']
export const podeVerOcorrencia = (ctx: Ctx, l: Linha) => tem(ctx, l.empresa_id, 'ocorrencias', 'ver') && podeVerObraId(ctx, l.obra_id)
  && (!ehCliente(ctx, l.empresa_id) || (l.visivel_cliente === true && l.status !== 'cancelada'))
function validarOcorrencia(ctx: Ctx, n: Linha) {
  if (tam(n.titulo) < 3 || tam(n.titulo) > 200) invalido('O título deve ter entre 3 e 200 caracteres')
  if (tam(n.descricao) < 5 || tam(n.descricao) > 10000) invalido('A descrição deve ter entre 5 e 10.000 caracteres')
  n.tipo = n.tipo ?? 'outro'; um(n.tipo, TIPOS_OC, 'Tipo de ocorrência inválido')
  n.gravidade = n.gravidade ?? 'media'; um(n.gravidade, ['baixa', 'media', 'alta', 'critica'], 'Gravidade inválida')
  n.visivel_cliente = n.visivel_cliente ?? false
  n.ocorrida_em = n.ocorrida_em ?? ctx.agora
  if (!ehDataHora(n.ocorrida_em)) invalido('Data da ocorrência inválida')
  if (Date.parse(String(n.ocorrida_em)) > Date.parse(ctx.agora) + 5 * 60_000) invalido('A data da ocorrência não pode estar no futuro')
  dataOpc(n.prazo_tratativa, 'Prazo')
  max(n.local, 200, 'Local')
  for (const c of ['acao_imediata', 'causa', 'acao_corretiva']) max(n[c], 5000, c)
  coordenadas(n)
  if (n.os_id || n.atividade_id || n.inspecao_id) invalido('Vínculo com OS, atividade ou inspeção ainda não está disponível nesta versão')
  if (n.responsavel_id && !membroDaEmpresa(ctx, n.responsavel_id, n.empresa_id)) referencia('Responsável não pertence à empresa')
  if (n.rdo_id) { const r = ctx.banco.achar('rdos', n.rdo_id); if (!r || r.obra_id !== n.obra_id) referencia('RDO vinculado não pertence a esta obra') }
}
const evento = (ctx: Ctx, n: Linha, de: string | null, para: string, motivo?: string | null) => {
  const e: Record<string, unknown> = { de, para, em: ctx.agora, por: uid(ctx), membro: membroDe(ctx, n.empresa_id)?.id ?? null }
  if (motivo) e.motivo = motivo
  return Object.fromEntries(Object.entries(e).filter(([k, v]) => v !== null || k === 'de'))
}
const ocorrencias: Regra = {
  ver: podeVerOcorrencia,
  inserir(ctx, n) {
    if (!tem(ctx, n.empresa_id, 'ocorrencias', 'criar') || !podeVerObraId(ctx, n.obra_id)) negar('Sem permissão para registrar ocorrências nesta obra')
    if (ehCliente(ctx, n.empresa_id)) negar('Usuários do tipo cliente não registram ocorrências')
    validarOcorrencia(ctx, n)
    const o = ctx.banco.achar('obras', n.obra_id)
    if (!o || o.empresa_id !== n.empresa_id || o.arquivado_em) referencia('Obra não encontrada ou arquivada')
    n.status = n.status ?? 'aberta'
    if (n.status !== 'aberta') invalido('Uma ocorrência nova começa como aberta')
    if (!tem(ctx, n.empresa_id, 'ocorrencias', 'editar')) Object.assign(n, { responsavel_id: null, causa: null, acao_corretiva: null, prazo_tratativa: null, visivel_cliente: false })
    n.numero = proximoNumeroObra(ctx, n.empresa_id, n.obra_id, 'ocorrencia')
    n.historico = [{ de: null, para: 'aberta', em: ctx.agora, por: uid(ctx), membro: membroDe(ctx, n.empresa_id)?.id ?? null }]
    Object.assign(n, { resolvida_em: null, encerrada_em: null, encerrada_por: null, motivo_status: null, arquivado_em: null, arquivado_por: null })
  },
  podeAtualizar: podeVerOcorrencia,
  atualizar(ctx, a, n) {
    const cliente = ehCliente(ctx, n.empresa_id)
    const editar = tem(ctx, n.empresa_id, 'ocorrencias', 'editar') && !cliente
    const aprovar = tem(ctx, n.empresa_id, 'ocorrencias', 'aprovar') && !cliente
    const cancelar = tem(ctx, n.empresa_id, 'ocorrencias', 'cancelar') && !cliente
    const autor = a.criado_por === uid(ctx)
    validarOcorrencia(ctx, n)
    for (const c of ['obra_id', 'numero', 'historico', 'resolvida_em', 'encerrada_em', 'encerrada_por'])
      if (diferente(a[c], n[c])) negar('Campos de controle da ocorrência não podem ser alterados')
    const conteudo = ['titulo', 'descricao', 'tipo', 'gravidade', 'ocorrida_em', 'local', 'rdo_id', 'os_id', 'atividade_id', 'acao_imediata', 'latitude', 'longitude']
    const tratativa = ['responsavel_id', 'causa', 'acao_corretiva', 'prazo_tratativa', 'visivel_cliente']
    const mudou = (cs: string[]) => cs.some((c) => diferente(c === 'ocorrida_em' ? Date.parse(String(a[c])) : a[c], c === 'ocorrida_em' ? Date.parse(String(n[c])) : n[c]))
    const conteudoMudou = mudou(conteudo), tratMudou = mudou(tratativa)
    if (conteudoMudou && !(editar || (autor && a.status === 'aberta'))) negar('Sem permissão para alterar esta ocorrência')
    if (tratMudou && !editar) negar('Somente quem gerencia ocorrências registra a tratativa')
    if ((conteudoMudou || tratMudou) && ['encerrada', 'cancelada'].includes(String(a.status))) negar('Ocorrência encerrada ou cancelada não pode ser alterada')
    if (n.status !== a.status) {
      const de = String(a.status), para = String(n.status)
      let ok: boolean | null = null
      if (de === 'aberta' && para === 'em_tratativa') ok = editar
      else if (['aberta', 'em_tratativa'].includes(de) && para === 'resolvida') ok = editar
      else if (de === 'resolvida' && para === 'encerrada') ok = aprovar
      else if (de === 'resolvida' && para === 'em_tratativa') ok = aprovar
      else if (de === 'encerrada' && para === 'em_tratativa') ok = aprovar
      else if (['aberta', 'em_tratativa'].includes(de) && para === 'cancelada') ok = cancelar
      if (ok === null) invalido(`Mudança de status não permitida: ${de} → ${para}`)
      if (!ok) negar(`Sem permissão para mudar a ocorrência de ${de} para ${para}`)
      const motivoNovo = diferente(n.motivo_status, a.motivo_status) ? String(n.motivo_status ?? '').trim() || null : null
      if (para === 'cancelada' || (para === 'em_tratativa' && ['resolvida', 'encerrada'].includes(de))) {
        if (tam(n.motivo_status) < 5) invalido('Informe o motivo (mínimo 5 caracteres)')
      } else if (!diferente(n.motivo_status, a.motivo_status)) n.motivo_status = null
      if (para === 'resolvida') {
        if (tam(n.acao_corretiva) < 5) invalido('Para resolver, descreva a ação corretiva')
        n.resolvida_em = ctx.agora
      }
      if (para === 'encerrada') { n.encerrada_em = ctx.agora; n.encerrada_por = uid(ctx) }
      if (para === 'em_tratativa') { n.resolvida_em = null; n.encerrada_em = null; n.encerrada_por = null }
      n.historico = [...((a.historico as unknown[]) ?? []), evento(ctx, n, de, para, motivoNovo)]
    } else if (diferente(n.motivo_status, a.motivo_status)) invalido('O motivo só pode ser informado junto com a mudança de status')
    if ((a.arquivado_em ?? null) !== (n.arquivado_em ?? null) && !['encerrada', 'cancelada'].includes(String(a.status)))
      negar('Somente ocorrência encerrada ou cancelada pode ser arquivada')
    arquivamento(ctx, a, n, 'ocorrencias')
  },
}

// ---------------------------------------------------------------------------
// Documentos com versões (tg_documentos_regras)
// ---------------------------------------------------------------------------
const CAT_DOC = ['projeto', 'contrato', 'aditivo', 'art_rrt', 'alvara_licenca', 'memorial', 'orcamento', 'cronograma', 'laudo', 'manual',
  'seguranca', 'nota_fiscal', 'outro']
export const podeVerDocumento = (ctx: Ctx, l: Linha) => tem(ctx, l.empresa_id, 'documentos', 'ver') && podeVerObraId(ctx, l.obra_id)
  && (!ehCliente(ctx, l.empresa_id) || l.visivel_cliente === true)
function validarDocumento(n: Linha) {
  if (tam(n.titulo) < 3 || tam(n.titulo) > 200) invalido('O título deve ter entre 3 e 200 caracteres')
  n.categoria = n.categoria ?? 'outro'; um(n.categoria, CAT_DOC, 'Categoria de documento inválida')
  max(n.descricao, 5000, 'Descrição'); max(n.revisao, 20, 'Revisão')
  dataOpc(n.validade, 'Validade')
  n.visivel_cliente = n.visivel_cliente ?? false
  if (!n.arquivo_id) invalido('Selecione o arquivo do documento')
}
const documentos: Regra = {
  ver: podeVerDocumento,
  inserir(ctx, n) {
    if (ehCliente(ctx, n.empresa_id)) negar('Usuários do tipo cliente não alteram documentos')
    if (!tem(ctx, n.empresa_id, 'documentos', 'criar') || !podeVerObraId(ctx, n.obra_id)) negar('Sem permissão para enviar documentos')
    validarDocumento(n)
    const o = ctx.banco.achar('obras', n.obra_id)
    if (!o || o.empresa_id !== n.empresa_id || o.arquivado_em) referencia('Obra não encontrada ou arquivada')
    n.substituido_por = null; n.arquivado_em = null; n.arquivado_por = null
    if (!n.documento_origem_id) { n.versao_doc = 1; return }
    const ant = ctx.banco.onde('documentos', (d) => (d.documento_origem_id ?? d.id) === n.documento_origem_id && !d.substituido_por)[0]
    if (!ant || ant.obra_id !== n.obra_id) referencia('Documento original não encontrado nesta obra')
    if (!tem(ctx, n.empresa_id, 'documentos', 'editar')) negar('Sem permissão para enviar nova versão')
    n.documento_origem_id = ant!.documento_origem_id ?? ant!.id
    n.versao_doc = Number(ant!.versao_doc) + 1
  },
  depoisInserir(ctx, n) {
    if (!n.documento_origem_id) return
    const ant = ctx.banco.onde('documentos', (d) => (d.documento_origem_id ?? d.id) === n.documento_origem_id && !d.substituido_por && d.id !== n.id)[0]
    if (ant) atualizarInterno(ctx, 'documentos', ant, { substituido_por: n.id })
  },
  podeAtualizar: podeVerDocumento,
  atualizar(ctx, a, n) {
    if (ehCliente(ctx, n.empresa_id)) negar('Usuários do tipo cliente não alteram documentos')
    for (const c of ['obra_id', 'arquivo_id', 'versao_doc', 'documento_origem_id', 'substituido_por'])
      if (diferente(a[c], n[c])) negar('O arquivo do documento não pode ser trocado: envie uma nova versão')
    validarDocumento(n)
    if (['titulo', 'categoria', 'descricao', 'revisao', 'validade', 'visivel_cliente'].some((c) => diferente(a[c], n[c]))) {
      if (!tem(ctx, n.empresa_id, 'documentos', 'editar')) negar('Sem permissão para alterar documentos')
      if (a.substituido_por) negar('Versão substituída não pode ser alterada')
    }
    arquivamento(ctx, a, n, 'documentos')
  },
}

// ---------------------------------------------------------------------------
// Arquivos: fotos, vídeos e anexos (tg_arquivos_regras, tg_arquivos_arquivamento)
// ---------------------------------------------------------------------------
function arquivoVisivel(ctx: Ctx, l: Linha): boolean {
  if (!podeVerObraId(ctx, l.obra_id)) return false
  switch (l.entidade) {
    case 'rdo': { const r = ctx.banco.achar('rdos', l.entidade_id); return !!r && podeVerRdo(ctx, r) }
    case 'ocorrencia': { const o = ctx.banco.achar('ocorrencias', l.entidade_id); return !!o && podeVerOcorrencia(ctx, o) }
    case 'documento':
      return ctx.banco.onde('documentos', (d) => d.arquivo_id === l.id).some((d) => podeVerDocumento(ctx, d))
        || (l.criado_por === uid(ctx) && tem(ctx, l.empresa_id, 'documentos', 'criar'))
    case 'obra': return tem(ctx, l.empresa_id, 'galeria', 'ver')
    default: return false
  }
}
function regrasArquivo(ctx: Ctx, n: Linha, a: Linha | null) {
  const o = ctx.banco.achar('obras', n.obra_id)
  if (!o || o.empresa_id !== n.empresa_id) referencia('Obra não pertence à empresa')
  if (ehCliente(ctx, n.empresa_id)) negar('Usuários do tipo cliente não enviam arquivos')
  um(n.entidade, ['rdo', 'obra', 'ocorrencia', 'documento', 'os', 'atividade'], 'Origem do arquivo inválida')
  if (['os', 'atividade'].includes(String(n.entidade))) invalido('Fotos de OS e atividades ficam para a próxima versão')
  um(n.tipo, ['foto', 'video', 'documento'], 'Tipo de arquivo inválido')
  if (!(Number(n.tamanho) >= 1 && Number(n.tamanho) <= LIMITE_ARQUIVO)) invalido('Arquivo acima de 25 MB')
  if (n.sha256 !== null && n.sha256 !== undefined && !/^[0-9a-f]{64}$/.test(String(n.sha256))) invalido('Resumo SHA-256 inválido')
  if (tam(n.mime) === 0) invalido('Tipo do arquivo (mime) ausente')
  max(n.legenda, 500, 'Legenda'); max(n.album, 80, 'Álbum'); max(n.nome, 255, 'Nome')
  if (n.etapa !== null && n.etapa !== undefined) um(n.etapa, ['antes', 'durante', 'depois'], 'Etapa inválida')
  n.marcado = n.marcado ?? false
  coordenadas(n)
  if (!a) {
    if (!String(n.caminho ?? '').startsWith(`${n.empresa_id}/obras/${n.obra_id}/`)) invalido('Caminho do arquivo inválido')
  } else if (['caminho', 'entidade', 'entidade_id', 'obra_id', 'sha256', 'tamanho', 'marcado'].some((c) => diferente(a[c], n[c]))) {
    negar('O arquivo não pode ser trocado; envie um novo')
  }
  const op = a ? 'editar' : 'criar'
  if (n.entidade === 'rdo') {
    const r = ctx.banco.achar('rdos', n.entidade_id)
    if (!r || r.obra_id !== n.obra_id) referencia('RDO do arquivo não encontrado nesta obra')
    // na revisão, quem revisa (rdo:editar) ainda pode completar as fotos; da assinatura em diante, só por nova revisão
    const emRevisao = r!.status === 'aguardando_revisao' && tem(ctx, n.empresa_id, 'rdo', 'editar')
    if (r!.substituido_por || !(RDO_EDITAVEIS.includes(String(r!.status)) || emRevisao)) negar('RDO bloqueado: fotos só podem ser alteradas com o RDO em elaboração ou em revisão. Depois disso, gere uma nova revisão.')
    if (!(tem(ctx, n.empresa_id, 'rdo', 'editar') || (tem(ctx, n.empresa_id, 'rdo', 'criar') && r!.criado_por === uid(ctx)))) negar('Sem permissão para anexar arquivos a este RDO')
  } else if (n.entidade === 'ocorrencia') {
    const oc = ctx.banco.achar('ocorrencias', n.entidade_id)
    if (!oc || oc.obra_id !== n.obra_id) referencia('Ocorrência do arquivo não encontrada nesta obra')
    if (['encerrada', 'cancelada'].includes(String(oc!.status))) negar('Ocorrência encerrada: fotos não podem ser alteradas')
    if (!(tem(ctx, n.empresa_id, 'ocorrencias', 'editar') || (tem(ctx, n.empresa_id, 'ocorrencias', 'criar') && oc!.criado_por === uid(ctx)))) negar('Sem permissão para anexar fotos a esta ocorrência')
  } else if (n.entidade === 'documento') {
    if (n.tipo !== 'documento') invalido('Arquivo de documento deve ser do tipo documento')
    if (!tem(ctx, n.empresa_id, 'documentos', op)) negar(a ? 'Sem permissão para alterar documentos' : 'Sem permissão para enviar documentos')
  } else if (!tem(ctx, n.empresa_id, 'galeria', op) && !(a && a.criado_por === uid(ctx))) {
    negar('Sem permissão para enviar fotos à galeria')
  }
  if (!a && ctx.banco.onde('arquivos', (x) => x.entidade_id === n.entidade_id && x.caminho === n.caminho).length)
    duplicado('duplicate key value violates unique constraint "arquivos_entidade_id_caminho_key"')
}
const arquivos: Regra = {
  ver: arquivoVisivel,
  inserir(ctx, n) {
    if (!podeVerObraId(ctx, n.obra_id)) negar('Sem acesso a esta obra')
    regrasArquivo(ctx, n, null)
  },
  podeAtualizar: (ctx, a) => podeVerObraId(ctx, a.obra_id) && arquivoVisivel(ctx, a),
  atualizar(ctx, a, n) {
    regrasArquivo(ctx, n, a)
    if ((a.arquivado_em ?? null) === (n.arquivado_em ?? null)) return
    const modulo = ({ rdo: 'rdo', ocorrencia: 'ocorrencias', documento: 'documentos' } as Record<string, string>)[String(n.entidade)] ?? 'galeria'
    const pode = tem(ctx, n.empresa_id, modulo, 'arquivar')
      || (['rdo', 'ocorrencia'].includes(String(n.entidade)) && tem(ctx, n.empresa_id, modulo, 'editar'))
      || a.criado_por === uid(ctx)
    if (!pode) negar('Sem permissão para retirar este arquivo')
    if (n.arquivado_em) {
      if (tam(n.motivo_arquivamento) < 5) invalido('Informe a justificativa (mínimo 5 caracteres)')
      n.arquivado_em = ctx.agora; n.arquivado_por = uid(ctx)
    } else { n.arquivado_por = null; n.motivo_arquivamento = null }
  },
}

// ---------------------------------------------------------------------------
// Assinaturas (somente inclusão; tg_assinaturas_regras)
// ---------------------------------------------------------------------------
const assinaturas: Regra = {
  ver(ctx, l) {
    if (l.entidade !== 'rdo') return false
    const r = ctx.banco.achar('rdos', l.entidade_id)
    return !!r && podeVerRdo(ctx, r)
  },
  inserir(ctx, n) {
    if (!podeVerObraId(ctx, n.obra_id)) negar('Sem acesso a esta obra')
    um(n.entidade, ['rdo', 'os'], 'Documento a assinar inválido')
    if (n.entidade !== 'rdo') invalido('Assinatura de OS fica para a próxima versão')
    if (!tem(ctx, n.empresa_id, 'rdo', 'assinar')) negar('Sem permissão para assinar')
    if (tam(n.papel) < 2 || tam(n.papel) > 60) invalido('Informe o papel de quem assina')
    if (tam(n.nome) < 3 || tam(n.nome) > 120) invalido('Informe o nome de quem assina')
    max(n.documento, 30, 'Documento')
    const img = String(n.imagem ?? '')
    if (!img.startsWith('data:image/png;base64,') || img.length < 200 || img.length > 400000) invalido('Assinatura inválida: desenhe novamente')
    if (n.declaracao_aceita !== true) invalido('É preciso aceitar a declaração para assinar')
    coordenadas(n)
    const r = ctx.banco.achar('rdos', n.entidade_id)
    if (!r || r.empresa_id !== n.empresa_id || r.obra_id !== n.obra_id) referencia('RDO não encontrado')
    if (!podeVerObraId(ctx, r!.obra_id)) negar('Sem acesso a esta obra')
    if (r!.substituido_por || !['aguardando_assinatura', 'aguardando_aprovacao_cliente'].includes(String(r!.status))) invalido('Este RDO não está aguardando assinaturas')
    const ja = ctx.banco.onde('assinaturas', (s) => s.entidade === 'rdo' && s.entidade_id === r!.id)
    if (ja.length >= 6) invalido('O RDO já possui o máximo de 6 assinaturas')
    if (ja.some((s) => s.user_id === uid(ctx))) duplicado('duplicate key value violates unique constraint "assinaturas_entidade_entidade_id_user_id_key"')
    n.hash_conteudo = hashRdo(r!)
    n.ip = null
    n.user_agent = ctx.userAgent ? ctx.userAgent.slice(0, 400) : null
    n.user_id = uid(ctx)
    n.registrado_em = ctx.agora
    n.criado_em = ctx.agora
    n.criado_por = uid(ctx)
    if (n.assinado_no_dispositivo_em !== null && n.assinado_no_dispositivo_em !== undefined && !ehDataHora(n.assinado_no_dispositivo_em)) n.assinado_no_dispositivo_em = null
  },
  podeAtualizar: () => true,
  atualizar() { negar('Assinaturas não podem ser alteradas nem excluídas') },
}

export const REGRAS: Record<string, Regra> = {
  clientes, categorias_obra, obras, obra_financeiro, rdos, ocorrencias, documentos, arquivos, assinaturas,
}

/** Tabelas que o aplicativo lê e grava pela sincronização. */
export const TABELAS_SYNC = new Set(['obras', 'clientes', 'obra_financeiro', 'rdos', 'arquivos', 'assinaturas', 'ocorrencias', 'documentos'])

// ---------------------------------------------------------------------------
// Gravação interna (carimbo + auditoria), usada pelo núcleo e por efeitos das regras
// ---------------------------------------------------------------------------
const SEM_CARIMBO = new Set(['assinaturas', 'sequencias', 'auditoria', 'sessoes', 'usuarios'])

export function carimboInsercao(ctx: Ctx, t: string, n: Linha) {
  if (SEM_CARIMBO.has(t)) return
  n.criado_em = ctx.agora; n.criado_por = uid(ctx)
  n.atualizado_em = ctx.agora; n.atualizado_por = uid(ctx); n.versao = 1
}
export function carimboAlteracao(ctx: Ctx, t: string, a: Linha, n: Linha) {
  if (SEM_CARIMBO.has(t)) return
  if (diferente(a.empresa_id, n.empresa_id)) negar('A empresa de um registro não pode ser alterada')
  n.criado_em = a.criado_em; n.criado_por = a.criado_por
  n.atualizado_em = ctx.agora; n.atualizado_por = uid(ctx); n.versao = Number(a.versao ?? 0) + 1
}

const IGNORAR_AUDITORIA = new Set(['atualizado_em', 'atualizado_por', 'versao'])
const resumir = (t: string, l: Linha | null) => {
  if (!l) return null
  const r = { ...l }
  if (t === 'assinaturas' && r.imagem) r.imagem = '[imagem da assinatura]'
  return r
}
/** Registro imutável de quem alterou o quê (tg_auditoria). Em alterações guarda só os campos alterados. */
export function auditar(ctx: Ctx, t: string, a: Linha | null, n: Linha) {
  let acao = a ? 'UPDATE' : 'INSERT'
  let campos: string[] | null = null
  let antes = resumir(t, a), depois = resumir(t, n)
  if (a) {
    campos = Object.keys(n).filter((k) => !IGNORAR_AUDITORIA.has(k) && diferente(a[k], n[k]))
    if (!campos.length) return
    if (campos.includes('arquivado_em')) acao = n.arquivado_em ? 'ARQUIVAR' : 'DESARQUIVAR'
    const so = (l: Linha | null) => l && Object.fromEntries([...campos!, 'id', 'nome', 'titulo'].filter((k) => k in l).map((k) => [k, l[k]]))
    antes = so(antes); depois = so(depois)
  }
  const id = String(n.id ?? n.obra_id ?? '')
  const empresa = t === 'empresas' ? n.id : n.empresa_id
  ctx.banco.anexar('auditoria', {
    id: ctx.amb.uuid(), empresa_id: empresa ?? null, tabela: t, registro_id: id, acao, usuario_id: uid(ctx),
    dados_anteriores: antes, dados_novos: depois, campos_alterados: campos, criado_em: ctx.agora,
  })
}

/** Alteração feita pelo próprio servidor (sem as regras de permissão do usuário). */
export function atualizarInterno(ctx: Ctx, t: string, a: Linha, patch: Linha) {
  const n = { ...a, ...patch }
  carimboAlteracao(ctx, t, a, n)
  ctx.banco.atualizar(t, n)
  auditar(ctx, t, a, n)
  return n
}
export function inserirInterno(ctx: Ctx, t: string, n: Linha) {
  carimboInsercao(ctx, t, n)
  ctx.banco.inserir(t, n)
  auditar(ctx, t, null, n)
  return n
}

export { tipoPerfil }
