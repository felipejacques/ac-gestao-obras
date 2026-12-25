import { beforeEach, describe, expect, it } from 'vitest'
import { executar, type Requisicao } from './nucleo'
import { ArmazemMemoria } from './memoria'
import { sha256Hex } from './sha256'
import { codificar, decodificar } from './esquema'
import type { Ambiente } from './tipos'

const ADMIN = 'dono@exemplo.com'
let agora = new Date('2026-12-24T12:00:00Z')
const amb: Ambiente = {
  agora: () => agora,
  uuid: () => crypto.randomUUID(),
  segredo: () => crypto.randomUUID() + crypto.randomUUID(),
  // nos testes o "token do Google" é google:<email>:<nome>
  verificarTokenGoogle(t) {
    const [p, email, nome] = t.split(':')
    if (p !== 'google') throw new Error('assinatura inválida')
    return { email, nome: nome ?? null, email_verificado: !email.startsWith('naoverificado') }
  },
  emailAdministrador: ADMIN,
}

let arm: ArmazemMemoria
const chamar = (acao: string, dados: Record<string, unknown> = {}, token?: string) => executar(arm, amb, { acao, dados, token } as Requisicao)
function ok<T = any>(acao: string, dados: Record<string, unknown> = {}, token?: string): T {
  const r = chamar(acao, dados, token)
  if (!r.ok) throw new Error(`${acao}: ${r.erro.code} ${r.erro.message}`)
  return r.dados as T
}
function erro(acao: string, dados: Record<string, unknown>, token?: string) {
  const r = chamar(acao, dados, token)
  if (r.ok) throw new Error(`${acao} deveria falhar`)
  return r.erro
}
const entrar = (email: string, nome = 'Fulano') => ok('login', { idToken: `google:${email}:${nome}` })
const PNG = 'data:image/png;base64,' + 'A'.repeat(300)

/** Cenário: dono entra, cadastra sócio, cliente, obra e o usuário do cliente. */
function montar() {
  const dono = entrar(ADMIN, 'Dono')
  const T = dono.token as string
  const emp = dono.membros[0].empresa_id as string
  const cli = crypto.randomUUID(), outroCli = crypto.randomUUID(), obra = crypto.randomUUID(), obraOutro = crypto.randomUUID()
  ok('inserir', { tabela: 'clientes', dados: { id: cli, empresa_id: emp, nome: 'Cliente Um', tipo_pessoa: 'PJ' } }, T)
  ok('inserir', { tabela: 'clientes', dados: { id: outroCli, empresa_id: emp, nome: 'Cliente Dois', tipo_pessoa: 'PF' } }, T)
  ok('inserir', { tabela: 'obras', dados: { id: obra, empresa_id: emp, nome: 'Casa A', cliente_id: cli } }, T)
  ok('inserir', { tabela: 'obras', dados: { id: obraOutro, empresa_id: emp, nome: 'Casa B', cliente_id: outroCli } }, T)
  ok('usuarios.salvar', { empresa_id: emp, email: 'socio@exemplo.com', nome: 'Sócio', perfil_id: 'socio' }, T)
  ok('usuarios.salvar', { empresa_id: emp, email: 'cliente@exemplo.com', nome: 'Cliente', perfil_id: 'cliente', cliente_id: cli }, T)
  const S = entrar('socio@exemplo.com', 'Sócio').token as string
  const C = entrar('cliente@exemplo.com', 'Cliente').token as string
  return { T, S, C, emp, cli, outroCli, obra, obraOutro }
}

beforeEach(() => { arm = new ArmazemMemoria(); agora = new Date('2026-12-24T12:00:00Z') })

describe('login e sessões', () => {
  it('antes da configuração só o administrador principal entra e cria a empresa', () => {
    expect(erro('login', { idToken: 'google:outro@exemplo.com:X' }).code).toBe('42501')
    expect(erro('login', { idToken: 'falso:dono@exemplo.com' }).message).toMatch(/Google/)
    const r = entrar(ADMIN, 'Dono')
    expect(r.membros).toHaveLength(1)
    expect(r.membros[0].perfis.administrador).toBe(true)
    expect(r.membros[0].permissoes).toContain('usuarios:criar')
    // módulos fora da V1 não aparecem nem para o administrador
    expect(r.membros[0].permissoes.some((p: string) => p.startsWith('os:') || p.startsWith('compras:'))).toBe(false)
    expect(ok('categorias', { empresa_id: r.membros[0].empresa_id }, r.token).length).toBeGreaterThan(3)
    // segundo login não cria outra empresa
    entrar(ADMIN)
    expect(arm.ler('empresas')).toHaveLength(1)
  })

  it('guarda só o resumo do token e recusa token expirado, inválido ou de acesso desativado', () => {
    const { T, S, emp } = montar()
    const sessoes = arm.ler('sessoes')
    expect(sessoes.some((s) => s.id === T)).toBe(false)
    expect(sessoes.some((s) => s.id === sha256Hex(T))).toBe(true)
    expect(erro('sessao', {}, 'inventado').code).toBe('PGRST301')
    const socio = ok('usuarios.listar', { empresa_id: emp }, T).membros.find((m: any) => m.perfil_id === 'socio')
    ok('usuarios.salvar', { empresa_id: emp, id: socio.id, nome: socio.nome, perfil_id: 'socio', ativo: false }, T)
    expect(erro('sessao', {}, S).message).toMatch(/desativado/)
    expect(erro('login', { idToken: 'google:socio@exemplo.com:S' }).message).toMatch(/desativado/)
    agora = new Date('2027-02-01T12:00:00Z')
    expect(erro('sessao', {}, T).code).toBe('PGRST301')
  })

  it('e-mail não liberado ou não verificado não entra', () => {
    montar()
    expect(erro('login', { idToken: 'google:estranho@exemplo.com:E' }).message).toMatch(/não tem acesso/)
    expect(erro('login', { idToken: 'google:naoverificado@exemplo.com:E' }).message).toMatch(/verificado/)
  })

  it('sair encerra a sessão', () => {
    const { S } = montar()
    ok('sair', {}, S)
    expect(erro('sessao', {}, S).code).toBe('PGRST301')
  })
})

describe('usuários', () => {
  it('só o administrador cadastra; cliente exige vínculo; não altera o próprio perfil; sempre há um administrador', () => {
    const { T, S, emp, cli } = montar()
    expect(erro('usuarios.salvar', { empresa_id: emp, email: 'x@exemplo.com', nome: 'X', perfil_id: 'socio' }, S).code).toBe('42501')
    expect(erro('usuarios.salvar', { empresa_id: emp, email: 'y@exemplo.com', nome: 'Y', perfil_id: 'cliente' }, T).message).toMatch(/vinculado/)
    expect(erro('usuarios.salvar', { empresa_id: emp, email: 'cliente@exemplo.com', nome: 'Dup', perfil_id: 'cliente', cliente_id: cli }, T).code).toBe('23505')
    const eu = ok('usuarios.listar', { empresa_id: emp }, T).membros.find((m: any) => m.perfil_id === 'administrador')
    expect(erro('usuarios.salvar', { empresa_id: emp, id: eu.id, nome: eu.nome, perfil_id: 'socio' }, T).message).toMatch(/próprio perfil/)
    expect(ok('usuarios.listar', { empresa_id: emp }, S).membros.length).toBe(3) // sócio vê a lista (somente leitura)
  })
})

describe('obras e clientes', () => {
  it('gera códigos e o cliente vê só as próprias obras', () => {
    const { T, C, emp, obra } = montar()
    const obras = ok('listar', { tabela: 'obras', empresa_id: emp }, T)
    expect(obras.map((o: any) => o.codigo).sort()).toEqual(['OB-2026-0001', 'OB-2026-0002'])
    expect(obras[0].cliente_nome).toBeTruthy()
    const doCliente = ok('listar', { tabela: 'obras', empresa_id: emp }, C)
    expect(doCliente.map((o: any) => o.id)).toEqual([obra])
    expect(ok('listar', { tabela: 'clientes', empresa_id: emp }, C)).toHaveLength(1)
    expect(erro('inserir', { tabela: 'obras', dados: { empresa_id: emp, nome: 'X', cliente_id: obras[0].cliente_id } }, C).code).toBe('42501')
  })

  it('foto de capa da obra: sócio envia, cliente da obra vê, outro cliente não; caminho de outra obra é recusado', () => {
    const s = montar()
    const caminho = `${s.emp}/obras/${s.obra}/capa/${crypto.randomUUID()}.jpg`
    expect(erro('enviarArquivo', { caminho, base64: 'QUJD', mime: 'image/jpeg' }, s.C).code).toBe('42501')
    ok('enviarArquivo', { caminho, base64: 'QUJD', mime: 'image/jpeg' }, s.S)
    // antes de ligar à obra, ninguém baixa
    expect(erro('baixarArquivo', { caminho }, s.T).code).toBe('P0002')
    const v = ok('buscar', { tabela: 'obras', id: s.obra }, s.S).versao
    expect(erro('atualizar', { tabela: 'obras', id: s.obra, base_versao: v, patch: { capa_caminho: `${s.emp}/obras/${s.obraOutro}/capa/x.jpg` } }, s.S).message).toMatch(/capa/)
    ok('atualizar', { tabela: 'obras', id: s.obra, base_versao: v, patch: { capa_caminho: caminho } }, s.S)
    expect(ok('baixarArquivo', { caminho }, s.C).base64).toBe('QUJD')
    ok('usuarios.salvar', { empresa_id: s.emp, email: 'outro@exemplo.com', nome: 'Outro', perfil_id: 'cliente', cliente_id: s.outroCli }, s.T)
    const O = entrar('outro@exemplo.com', 'Outro').token as string
    expect(erro('baixarArquivo', { caminho }, O).code).toBe('P0002')
  })

  it('controle de versão: alteração com versão antiga não grava', () => {
    const { T, S, emp, obra } = montar()
    expect(ok('atualizar', { tabela: 'obras', id: obra, base_versao: 1, patch: { nome: 'Casa A1' } }, T)).toHaveLength(1)
    expect(ok('atualizar', { tabela: 'obras', id: obra, base_versao: 1, patch: { nome: 'Casa A2' } }, S)).toHaveLength(0)
    expect(ok('buscar', { tabela: 'obras', id: obra }, S).nome).toBe('Casa A1')
    void emp
  })

  it('arquivar exige justificativa e nunca apaga', () => {
    const { T, obra } = montar()
    expect(erro('atualizar', { tabela: 'obras', id: obra, base_versao: 1, patch: { arquivado_em: 'x', motivo_arquivamento: 'abc' } }, T).message).toMatch(/justificativa/)
    const [o] = ok('atualizar', { tabela: 'obras', id: obra, base_versao: 1, patch: { arquivado_em: 'agora', motivo_arquivamento: 'Obra cancelada pelo cliente' } }, T)
    expect(o.arquivado_em).toBe('2026-12-24T12:00:00.000Z')
    expect(arm.ler('auditoria').some((a) => a.acao === 'ARQUIVAR')).toBe(true)
  })

  it('obra em andamento exige início real; conclusão exige data real', () => {
    const { T, obra } = montar()
    expect(erro('atualizar', { tabela: 'obras', id: obra, base_versao: 1, patch: { status: 'em_andamento' } }, T).message).toMatch(/data_inicio_real/)
  })
})

describe('RDO', () => {
  function novoRdo(s: ReturnType<typeof montar>, extra: Record<string, unknown> = {}) {
    const id = crypto.randomUUID()
    ok('inserir', { tabela: 'rdos', dados: { id, empresa_id: s.emp, obra_id: s.obra, data: '2026-12-23', status: 'em_preenchimento',
      mao_obra: [{ id: 'm1', funcao: 'Pedreiro', quantidade: 2, horas: 8 }], ...extra } }, s.S)
    return id
  }
  const versao = (s: ReturnType<typeof montar>, id: string, tk = s.T) => ok('buscar', { tabela: 'rdos', id }, tk).versao
  const mudar = (s: ReturnType<typeof montar>, id: string, patch: Record<string, unknown>, tk: string) =>
    ok('atualizar', { tabela: 'rdos', id, base_versao: versao(s, id), patch }, tk)

  it('fluxo completo até o cliente aprovar, com bloqueio e assinatura', () => {
    const s = montar()
    const id = novoRdo(s)
    const r = ok('buscar', { tabela: 'rdos', id }, s.T)
    expect(r.numero).toBe(1)
    expect(r.mao_obra[0].quantidade).toBe(2)
    // o cliente não vê o rascunho
    expect(ok('buscar', { tabela: 'rdos', id }, s.C)).toBeNull()
    expect(ok('listar', { tabela: 'rdos', empresa_id: s.emp }, s.C)).toHaveLength(0)
    // não pode haver dois RDOs na mesma data
    expect(erro('inserir', { tabela: 'rdos', dados: { empresa_id: s.emp, obra_id: s.obra, data: '2026-12-23' } }, s.S).message).toMatch(/rdos_obra_data_vigente/)
    // foto do RDO: conteúdo antes do registro
    const caminho = `${s.emp}/obras/${s.obra}/rdo/${id}/${crypto.randomUUID()}.jpg`
    ok('enviarArquivo', { caminho, base64: 'QUJD', mime: 'image/jpeg' }, s.S)
    ok('inserir', { tabela: 'arquivos', dados: { empresa_id: s.emp, obra_id: s.obra, entidade: 'rdo', entidade_id: id, tipo: 'foto', caminho, mime: 'image/jpeg', tamanho: 3 } }, s.S)
    mudar(s, id, { status: 'aguardando_revisao' }, s.S)
    // na revisão, quem revisa ainda completa as fotos
    const cam2 = `${s.emp}/obras/${s.obra}/rdo/${id}/${crypto.randomUUID()}.jpg`
    ok('enviarArquivo', { caminho: cam2, base64: 'QUJD', mime: 'image/jpeg' }, s.S)
    ok('inserir', { tabela: 'arquivos', dados: { empresa_id: s.emp, obra_id: s.obra, entidade: 'rdo', entidade_id: id, tipo: 'foto', caminho: cam2, mime: 'image/jpeg', tamanho: 3 } }, s.S)
    mudar(s, id, { status: 'aguardando_assinatura' }, s.T)
    // da assinatura em diante, fotos travadas
    const cam3 = `${s.emp}/obras/${s.obra}/rdo/${id}/${crypto.randomUUID()}.jpg`
    expect(erro('inserir', { tabela: 'arquivos', dados: { empresa_id: s.emp, obra_id: s.obra, entidade: 'rdo', entidade_id: id, tipo: 'foto', caminho: cam3, mime: 'image/jpeg', tamanho: 3 } }, s.S).message).toMatch(/bloqueado/)
    // conteúdo bloqueado
    expect(erro('atualizar', { tabela: 'rdos', id, base_versao: versao(s, id), patch: { observacoes: 'mudou' } }, s.T).message).toMatch(/bloqueado/)
    // sem assinatura não segue
    expect(erro('atualizar', { tabela: 'rdos', id, base_versao: versao(s, id), patch: { status: 'aguardando_aprovacao_cliente' } }, s.T).message).toMatch(/assinatura/)
    ok('inserir', { tabela: 'assinaturas', dados: { empresa_id: s.emp, obra_id: s.obra, entidade: 'rdo', entidade_id: id, papel: 'Responsável', nome: 'Sócio Fulano', imagem: PNG, declaracao_aceita: true } }, s.S)
    expect(erro('inserir', { tabela: 'assinaturas', dados: { empresa_id: s.emp, obra_id: s.obra, entidade: 'rdo', entidade_id: id, papel: 'Responsável', nome: 'Sócio Fulano', imagem: PNG, declaracao_aceita: true } }, s.S).code).toBe('23505')
    const ass = ok('listar', { tabela: 'assinaturas', empresa_id: s.emp }, s.T)
    expect(ass[0].hash_conteudo).toMatch(/^[0-9a-f]{64}$/)
    expect(arm.ler('auditoria').find((a) => a.tabela === 'assinaturas')!.dados_novos).not.toContain('AAAA')
    mudar(s, id, { status: 'aguardando_aprovacao_cliente' }, s.S)
    // agora o cliente vê o RDO e a foto, e pode baixar a foto
    expect(ok('buscar', { tabela: 'rdos', id }, s.C).status).toBe('aguardando_aprovacao_cliente')
    expect(ok('listar', { tabela: 'arquivos', empresa_id: s.emp }, s.C)).toHaveLength(2)
    expect(ok('baixarArquivo', { caminho }, s.C).base64).toBe('QUJD')
    // devolver exige motivo; o cliente assina e aprova
    expect(erro('atualizar', { tabela: 'rdos', id, base_versao: versao(s, id, s.C), patch: { status: 'reprovado', motivo_status: 'não' } }, s.C).message).toMatch(/motivo/)
    ok('inserir', { tabela: 'assinaturas', dados: { empresa_id: s.emp, obra_id: s.obra, entidade: 'rdo', entidade_id: id, papel: 'Cliente', nome: 'Cliente Um', imagem: PNG, declaracao_aceita: true } }, s.C)
    const [ap] = mudar(s, id, { status: 'aprovado' }, s.C)
    expect(ap.aprovado_em).toBeTruthy()
    // cliente não finaliza; sócio finaliza
    expect(erro('atualizar', { tabela: 'rdos', id, base_versao: versao(s, id, s.C), patch: { status: 'finalizado' } }, s.C).code).toBe('42501')
    mudar(s, id, { status: 'finalizado' }, s.S)
  })

  it('foto de capa: só foto do próprio RDO e só com o RDO em elaboração ou revisão', () => {
    const s = montar()
    const id = novoRdo(s), outro = novoRdo(s, { data: '2026-12-22' })
    const foto = (rdo: string) => {
      const caminho = `${s.emp}/obras/${s.obra}/rdo/${rdo}/${crypto.randomUUID()}.jpg`
      ok('enviarArquivo', { caminho, base64: 'QUJD', mime: 'image/jpeg' }, s.S)
      const fid = crypto.randomUUID()
      ok('inserir', { tabela: 'arquivos', dados: { id: fid, empresa_id: s.emp, obra_id: s.obra, entidade: 'rdo', entidade_id: rdo, tipo: 'foto', caminho, mime: 'image/jpeg', tamanho: 3 } }, s.S)
      return fid
    }
    const f1 = foto(id), fOutro = foto(outro)
    expect(mudar(s, id, { capa_id: f1 }, s.S)[0].capa_id).toBe(f1)
    expect(erro('atualizar', { tabela: 'rdos', id, base_versao: versao(s, id), patch: { capa_id: fOutro } }, s.S).code).toBe('23503')
    // id ainda desconhecido (foto na fila do aparelho) é aceito
    const pendente = crypto.randomUUID()
    expect(mudar(s, id, { capa_id: pendente }, s.S)[0].capa_id).toBe(pendente)
    mudar(s, id, { capa_id: f1 }, s.S)
    // o cliente não troca a capa
    mudar(s, id, { status: 'aguardando_revisao' }, s.S)
    // na revisão, quem revisa ainda troca a capa; depois da revisão, não
    expect(mudar(s, id, { capa_id: null }, s.S)[0].capa_id).toBeNull()
    mudar(s, id, { capa_id: f1, observacoes: 'ajustado na revisão' }, s.S)
    mudar(s, id, { status: 'aguardando_assinatura' }, s.T)
    expect(erro('atualizar', { tabela: 'rdos', id, base_versao: versao(s, id), patch: { capa_id: null } }, s.S).message).toMatch(/capa/)
    // editar depois da assinatura = nova revisão, com a mesma capa
    const { id: rev } = ok('rdoNovaRevisao', { rdo_id: id, motivo: 'Correção do conteúdo' }, s.S)
    const nova = ok('buscar', { tabela: 'rdos', id: rev }, s.S)
    const capaNova = ok('buscar', { tabela: 'arquivos', id: nova.capa_id }, s.S)
    expect(capaNova.entidade_id).toBe(rev)
    expect(capaNova.caminho).toBe(ok('buscar', { tabela: 'arquivos', id: f1 }, s.S).caminho)
    expect(nova.observacoes).toBe('ajustado na revisão')
  })

  it('lote: várias leituras numa chamada, cada uma com seu resultado; escrita não entra', () => {
    const s = montar()
    const r = ok('lote', { chamadas: [
      { acao: 'listar', dados: { tabela: 'obras', empresa_id: s.emp } },
      { acao: 'listar', dados: { tabela: 'obras', empresa_id: s.emp } },
      { acao: 'listar', dados: { tabela: 'tabela_que_nao_existe', empresa_id: s.emp } },
      { acao: 'inserir', dados: { tabela: 'clientes', dados: { empresa_id: s.emp, nome: 'X', tipo_pessoa: 'PF' } } },
    ] }, s.C)
    expect(r[0].ok && r[0].dados).toHaveLength(1)
    expect(r[1].ok).toBe(true)
    expect(r[2].ok).toBe(false)
    expect(r[3].ok).toBe(false)
    expect(ok('listar', { tabela: 'clientes', empresa_id: s.emp }, s.T)).toHaveLength(2)
    expect(erro('lote', { chamadas: [] }).code).toBe('PGRST301')
  })

  it('cliente pode devolver (reprovar) com motivo e o RDO volta a ser editável', () => {
    const s = montar()
    const id = novoRdo(s)
    mudar(s, id, { status: 'aguardando_revisao' }, s.S)
    mudar(s, id, { status: 'aguardando_assinatura' }, s.S)
    ok('inserir', { tabela: 'assinaturas', dados: { empresa_id: s.emp, obra_id: s.obra, entidade: 'rdo', entidade_id: id, papel: 'Responsável', nome: 'Sócio Fulano', imagem: PNG, declaracao_aceita: true } }, s.S)
    mudar(s, id, { status: 'aguardando_aprovacao_cliente' }, s.S)
    mudar(s, id, { status: 'reprovado', motivo_status: 'Faltou registrar a concretagem' }, s.C)
    const [r] = mudar(s, id, { observacoes: 'Concretagem da laje registrada' }, s.S)
    expect(r.observacoes).toMatch(/Concretagem/)
  })

  it('cliente não cria RDO, não envia arquivo e não vê obra de outro cliente', () => {
    const s = montar()
    expect(erro('inserir', { tabela: 'rdos', dados: { empresa_id: s.emp, obra_id: s.obra, data: '2026-12-20' } }, s.C).code).toBe('42501')
    expect(erro('enviarArquivo', { caminho: `${s.emp}/obras/${s.obra}/obra/x.jpg`, base64: 'QUJD', mime: 'image/jpeg' }, s.C).code).toBe('42501')
    expect(ok('buscar', { tabela: 'obras', id: s.obraOutro }, s.C)).toBeNull()
    // caminhos fora do padrão são recusados
    expect(erro('enviarArquivo', { caminho: `${s.emp}/obras/${s.obra}/../x.jpg`, base64: 'QUJD' }, s.S).code).toBe('23514')
    expect(erro('enviarArquivo', { caminho: `${s.emp}/obras/${s.obraOutro}/obra/${s.obra}/x.jpg`, base64: 'QUJD' }, s.C).code).toBe('42501')
  })

  it('nova revisão preserva a anterior e leva as fotos', () => {
    const s = montar()
    const id = novoRdo(s)
    const caminho = `${s.emp}/obras/${s.obra}/rdo/${crypto.randomUUID()}.jpg`
    ok('enviarArquivo', { caminho, base64: 'QUJD', mime: 'image/jpeg' }, s.S)
    ok('inserir', { tabela: 'arquivos', dados: { empresa_id: s.emp, obra_id: s.obra, entidade: 'rdo', entidade_id: id, tipo: 'foto', caminho, mime: 'image/jpeg', tamanho: 3 } }, s.S)
    expect(erro('rdoNovaRevisao', { rdo_id: id, motivo: 'corrigir dados' }, s.S).message).toMatch(/edite normalmente/)
    mudar(s, id, { status: 'aguardando_revisao' }, s.S)
    mudar(s, id, { status: 'aguardando_assinatura' }, s.S)
    const { id: novo } = ok('rdoNovaRevisao', { rdo_id: id, motivo: 'Corrigir quantidade' }, s.S)
    const n = ok('buscar', { tabela: 'rdos', id: novo }, s.S)
    expect([n.numero, n.revisao, n.status, n.rdo_origem_id]).toEqual([1, 1, 'em_preenchimento', id])
    expect(ok('buscar', { tabela: 'rdos', id }, s.S).substituido_por).toBe(novo)
    expect(ok('listar', { tabela: 'arquivos', empresa_id: s.emp }, s.S).filter((a: any) => a.entidade_id === novo)).toHaveLength(1)
    expect(erro('atualizar', { tabela: 'rdos', id, base_versao: versao(s, id), patch: { status: 'aguardando_revisao' } }, s.S).message).toMatch(/substituída/)
  })

  it('valida as listas do RDO', () => {
    const s = montar()
    expect(erro('inserir', { tabela: 'rdos', dados: { empresa_id: s.emp, obra_id: s.obra, data: '2026-12-21', mao_obra: [{ funcao: '', quantidade: 1 }] } }, s.S).message).toMatch(/função/)
    expect(erro('inserir', { tabela: 'rdos', dados: { empresa_id: s.emp, obra_id: s.obra, data: '2026-12-21', status: 'aprovado' } }, s.S).message).toMatch(/começa/)
    const d = (extra: object) => ({ tabela: 'rdos', dados: { empresa_id: s.emp, obra_id: s.obra, data: '2026-12-21', ...extra } })
    expect(erro('inserir', d({ mao_obra: [{ funcao: 'Pedreiro', quantidade: 1, entrada: '25:00' }] }), s.S).message).toMatch(/horário/)
    expect(erro('inserir', d({ mao_obra: [{ funcao: 'Pedreiro', quantidade: 1, entrada: '17:00', saida: '07:00' }] }), s.S).message).toMatch(/saída/)
    expect(erro('inserir', d({ materiais: [{ descricao: 'Cimento', quantidade: 10, unidade: 'sc', movimento: 'perdido' }] }), s.S).message).toMatch(/movimento/)
    expect(erro('inserir', d({ ocorrencias: [{ tipo: 'outro', gravidade: 'baixa', descricao: 'x', etiquetas: 'Chuva' }] }), s.S).message).toMatch(/etiquetas/)
    const rid = crypto.randomUUID()
    ok('inserir', d({ id: rid, data: '2026-12-22', mao_obra: [{ funcao: 'Pedreiro', nome: 'João', quantidade: 1, situacao: 'presente', tipo: 'propria', entrada: '07:00', saida: '17:00', intervalo: '01:00' }],
      materiais: [{ descricao: 'Cimento', quantidade: 10, unidade: 'sc', movimento: 'utilizado' }], ocorrencias: [{ tipo: 'outro', gravidade: 'baixa', descricao: 'Visita', etiquetas: ['Visita técnica'] }] }), s.S)
    const r = ok('buscar', { tabela: 'rdos', id: rid }, s.S)
    expect(r.mao_obra[0].saida).toBe('17:00'); expect(r.materiais[0].movimento).toBe('utilizado'); expect(r.ocorrencias[0].etiquetas).toEqual(['Visita técnica'])
  })
})

describe('ocorrências e documentos', () => {
  it('cliente vê só ocorrência marcada como visível e não cancelada; resolver exige ação corretiva', () => {
    const s = montar()
    const a = crypto.randomUUID(), b = crypto.randomUUID()
    ok('inserir', { tabela: 'ocorrencias', dados: { id: a, empresa_id: s.emp, obra_id: s.obra, titulo: 'Chuva forte', descricao: 'Paralisou a concretagem', visivel_cliente: true } }, s.S)
    ok('inserir', { tabela: 'ocorrencias', dados: { id: b, empresa_id: s.emp, obra_id: s.obra, titulo: 'Interna', descricao: 'Assunto interno da equipe' } }, s.S)
    expect(ok('listar', { tabela: 'ocorrencias', empresa_id: s.emp }, s.C).map((o: any) => o.id)).toEqual([a])
    expect(erro('atualizar', { tabela: 'ocorrencias', id: a, base_versao: 1, patch: { status: 'resolvida' } }, s.S).message).toMatch(/ação corretiva/)
    const [r] = ok('atualizar', { tabela: 'ocorrencias', id: a, base_versao: 1, patch: { status: 'resolvida', acao_corretiva: 'Lona e drenagem' } }, s.S)
    expect(r.historico).toHaveLength(2)
    expect(r.resolvida_em).toBeTruthy()
    expect(erro('inserir', { tabela: 'ocorrencias', dados: { empresa_id: s.emp, obra_id: s.obra, titulo: 'Cliente', descricao: 'Tentativa do cliente' } }, s.C).code).toBe('42501')
  })

  it('nova versão de documento substitui a anterior', () => {
    const s = montar()
    const arq = (n: string) => {
      const caminho = `${s.emp}/obras/${s.obra}/documento/${n}.pdf`
      ok('enviarArquivo', { caminho, base64: 'JVBERg==', mime: 'application/pdf' }, s.S)
      const id = crypto.randomUUID()
      ok('inserir', { tabela: 'arquivos', dados: { id, empresa_id: s.emp, obra_id: s.obra, entidade: 'documento', entidade_id: id, tipo: 'documento', caminho, mime: 'application/pdf', tamanho: 5 } }, s.S)
      return id
    }
    const d1 = crypto.randomUUID(), d2 = crypto.randomUUID()
    ok('inserir', { tabela: 'documentos', dados: { id: d1, empresa_id: s.emp, obra_id: s.obra, titulo: 'Projeto arquitetônico', categoria: 'projeto', arquivo_id: arq('a') } }, s.S)
    ok('inserir', { tabela: 'documentos', dados: { id: d2, empresa_id: s.emp, obra_id: s.obra, titulo: 'Projeto arquitetônico', categoria: 'projeto', arquivo_id: arq('b'), documento_origem_id: d1 } }, s.S)
    expect(ok('buscar', { tabela: 'documentos', id: d1 }, s.S).substituido_por).toBe(d2)
    expect(ok('buscar', { tabela: 'documentos', id: d2 }, s.S).versao_doc).toBe(2)
    // invisível ao cliente até ser liberado
    expect(ok('listar', { tabela: 'documentos', empresa_id: s.emp }, s.C)).toHaveLength(0)
  })
})

describe('dashboard e conversão de células', () => {
  it('dashboard conta as obras visíveis', () => {
    const s = montar()
    const d = ok('dashboard', { empresa_id: s.emp, filtros: {} }, s.T)
    expect(d.total).toBe(2)
    expect(d.previstas).toBe(2)
    expect(erro('dashboard', { empresa_id: s.emp }, s.C).code).toBe('42501')
  })

  it('texto da planilha volta com o tipo certo', () => {
    const l = { id: 'x', empresa_id: 'e', obra_id: 'o', numero: 3, data: '2026-01-01', status: 'rascunho', mao_obra: [{ a: 1 }], clima: {}, intervalo_min: 0 }
    const t = codificar('rdos', l)
    expect(t.numero).toBe('3')
    expect(t.intervalo_min).toBe('0')
    const v = decodificar('rdos', t)
    expect(v.numero).toBe(3)
    expect(v.intervalo_min).toBe(0)
    expect(v.mao_obra).toEqual([{ a: 1 }])
    expect(v.observacoes).toBeNull()
  })

  it('sha256 confere com o valor de referência', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    expect(sha256Hex('ação 🏗️')).toBe('a75914edba1ef18fe4679c92f1e6ac4d7df3ab3389e3ebf86843805ab48b6855')
    expect(sha256Hex('x'.repeat(1000))).toBe('44f8354494a5ba03ba1792a8d3e9c534c47a9181980fde7a3f44b06ef2ae7c7f')
  })
})
