// Colunas de cada aba e conversão entre valores do aplicativo e texto da planilha.
import type { Linha, LinhaTexto } from './tipos'

export type TipoCampo = 'texto' | 'int' | 'num' | 'bool' | 'json'

const C = (texto: string, tipos: Record<string, TipoCampo> = {}) => {
  const r: Record<string, TipoCampo> = {}
  for (const c of texto.split(/\s+/).filter(Boolean)) r[c] = tipos[c] ?? 'texto'
  return r
}
const CARIMBO = 'criado_em criado_por atualizado_em atualizado_por versao'
const ARQ = 'arquivado_em arquivado_por motivo_arquivamento'
const N = (s: string, t: TipoCampo) => Object.fromEntries(s.split(' ').map((k) => [k, t])) as Record<string, TipoCampo>

export const ESQUEMA: Record<string, Record<string, TipoCampo>> = {
  usuarios: C('id email nome criado_em'),
  sessoes: C('id usuario_id email criado_em expira_em'),
  empresas: C(`id razao_social nome_fantasia cnpj email telefone endereco cidade estado logo_path cor_primaria cor_secundaria
    prefixo_obra prefixo_cliente demonstracao ${CARIMBO}`, { demonstracao: 'bool', versao: 'int' }),
  membros: C(`id empresa_id user_id perfil_id cliente_id nome email telefone cargo ativo ${CARIMBO}`, { ativo: 'bool', versao: 'int' }),
  clientes: C(`id empresa_id codigo tipo_pessoa nome nome_fantasia documento email telefone contato endereco cidade estado observacoes
    ${ARQ} ${CARIMBO}`, { versao: 'int' }),
  categorias_obra: C(`id empresa_id nome ativo ordem ${CARIMBO}`, { ativo: 'bool', ordem: 'int', versao: 'int' }),
  obras: C(`id empresa_id codigo nome cliente_id categoria_id numero_contrato numero_pedido numero_proposta endereco cidade estado
    latitude longitude responsavel_tecnico crea art_rrt gestor_id supervisor_id data_inicio_prevista data_inicio_real
    data_conclusao_prevista data_conclusao_real escopo observacoes status percentual_conclusao capa_caminho ${ARQ} ${CARIMBO}`,
  { ...N('latitude longitude percentual_conclusao', 'num'), versao: 'int' }),
  obra_financeiro: C(`obra_id empresa_id valor_contratado orcamento_previsto ${CARIMBO}`,
    { valor_contratado: 'num', orcamento_previsto: 'num', versao: 'int' }),
  rdos: C(`id empresa_id obra_id numero revisao rdo_origem_id substituido_por motivo_revisao data status motivo_status
    status_alterado_em status_alterado_por aprovado_em aprovado_por hora_inicio hora_fim intervalo_min clima mao_obra equipamentos
    atividades materiais ocorrencias observacoes capa_id ${ARQ} ${CARIMBO}`,
  { ...N('numero revisao intervalo_min versao', 'int'), ...N('clima mao_obra equipamentos atividades materiais ocorrencias', 'json') }),
  arquivos: C(`id empresa_id obra_id entidade entidade_id tipo caminho nome mime tamanho sha256 legenda latitude longitude capturado_em
    largura altura etapa album marcado ${ARQ} ${CARIMBO}`,
  { ...N('tamanho largura altura versao', 'int'), ...N('latitude longitude', 'num'), marcado: 'bool' }),
  assinaturas: C(`id empresa_id obra_id entidade entidade_id papel nome documento user_id imagem declaracao_aceita hash_conteudo ip
    user_agent latitude longitude precisao_m assinado_no_dispositivo_em registrado_em criado_em criado_por`,
  { ...N('latitude longitude precisao_m', 'num'), declaracao_aceita: 'bool' }),
  ocorrencias: C(`id empresa_id obra_id numero titulo descricao tipo gravidade ocorrida_em local rdo_id os_id atividade_id inspecao_id
    responsavel_id acao_imediata causa acao_corretiva prazo_tratativa visivel_cliente status motivo_status historico resolvida_em
    encerrada_em encerrada_por latitude longitude ${ARQ} ${CARIMBO}`,
  { ...N('numero versao', 'int'), ...N('latitude longitude', 'num'), visivel_cliente: 'bool', historico: 'json' }),
  documentos: C(`id empresa_id obra_id titulo categoria descricao revisao versao_doc documento_origem_id substituido_por validade
    visivel_cliente arquivo_id ${ARQ} ${CARIMBO}`, { versao_doc: 'int', versao: 'int', visivel_cliente: 'bool' }),
  auditoria: C('id empresa_id tabela registro_id acao usuario_id dados_anteriores dados_novos campos_alterados criado_em',
    N('dados_anteriores dados_novos campos_alterados', 'json')),
  sequencias: C('id empresa_id tipo ano ultimo', { ano: 'int', ultimo: 'int' }),
}

/** Chave de cada aba (padrão: id). */
export const CHAVE: Record<string, string> = { obra_financeiro: 'obra_id' }
export const chaveDe = (t: string) => CHAVE[t] ?? 'id'

/** Valor do aplicativo → texto da célula. */
export function codificar(tabela: string, l: Linha): LinhaTexto {
  const esq = ESQUEMA[tabela]
  const r: LinhaTexto = {}
  for (const c of Object.keys(esq)) {
    const v = l[c]
    if (v === null || v === undefined) { r[c] = ''; continue }
    const t = esq[c]
    if (t === 'json') r[c] = JSON.stringify(v)
    else if (t === 'bool') r[c] = v ? 'true' : 'false'
    else r[c] = String(v)
  }
  return r
}

/** Texto da célula → valor do aplicativo. */
export function decodificar(tabela: string, l: LinhaTexto): Linha {
  const esq = ESQUEMA[tabela]
  const r: Linha = {}
  for (const c of Object.keys(esq)) {
    const s = l[c]
    if (s === undefined || s === null || s === '') { r[c] = null; continue }
    const t = esq[c]
    if (t === 'json') { try { r[c] = JSON.parse(s) } catch { r[c] = null } }
    else if (t === 'bool') r[c] = s === 'true' || s === 'TRUE' || s === '1'
    else if (t === 'int' || t === 'num') { const n = Number(s); r[c] = Number.isFinite(n) ? n : null }
    else r[c] = String(s)
  }
  return r
}

/**
 * Converte o que veio do aplicativo para o tipo da coluna (ignora colunas desconhecidas).
 * Lança erro com o nome do campo quando o valor não tem o tipo certo.
 */
export function normalizarEntrada(tabela: string, dados: Linha): Linha {
  const esq = ESQUEMA[tabela]
  const r: Linha = {}
  for (const [c, v] of Object.entries(dados ?? {})) {
    const t = esq[c]
    if (!t) continue
    if (v === null || v === undefined || v === '') { r[c] = null; continue }
    if (t === 'int' || t === 'num') {
      const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'))
      if (!Number.isFinite(n)) throw new ErroCampo(c)
      r[c] = t === 'int' ? Math.trunc(n) : n
    } else if (t === 'bool') {
      r[c] = v === true || v === 'true' || v === 1
    } else if (t === 'json') {
      if (typeof v !== 'object') throw new ErroCampo(c)
      r[c] = v
    } else {
      if (typeof v === 'object') throw new ErroCampo(c)
      r[c] = String(v)
    }
  }
  return r
}

export class ErroCampo extends Error {
  campo: string
  constructor(campo: string) { super(`Valor inválido no campo ${campo}`); this.campo = campo }
}

/** Comparação "is distinct from" com JSON em ordem canônica. */
export function canonico(v: unknown): string {
  if (v === undefined) return 'null'
  if (v === null || typeof v !== 'object') return JSON.stringify(v)
  if (Array.isArray(v)) return `[${v.map(canonico).join(',')}]`
  const o = v as Record<string, unknown>
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonico(o[k])}`).join(',')}}`
}
export const diferente = (a: unknown, b: unknown) => canonico(a ?? null) !== canonico(b ?? null)
