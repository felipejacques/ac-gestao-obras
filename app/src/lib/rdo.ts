// Regras do RDO no aparelho. Espelham as regras do banco (tg_rdos_regras), que são as que valem:
// aqui servem para mostrar só as ações possíveis e avisar antes do envio.

import { STATUS_RDO_EDITAVEIS, type LinhaMaoObra, type Rdo, type StatusRdo } from './types'

export interface ContextoRdo {
  podeCriar: boolean
  podeEditar: boolean
  podeAprovar: boolean
  podeAssinar: boolean
  ehCliente: boolean
  userId: string | null
}

export const editavel = (s: StatusRdo) => STATUS_RDO_EDITAVEIS.includes(s)

/** Pode alterar o conteúdo (permissão "editar", ou "criar" sendo o autor; nunca o cliente). */
export function ehEditor(r: Pick<Rdo, 'criado_por'>, c: ContextoRdo): boolean {
  if (c.ehCliente) return false
  return c.podeEditar || (c.podeCriar && (!r.criado_por || r.criado_por === c.userId))
}

/** Em revisão, quem revisa (permissão "editar") ainda ajusta o conteúdo; o servidor aplica a mesma regra. */
export function podeEditarConteudo(r: Rdo, c: ContextoRdo): boolean {
  return !r.substituido_por && !r.arquivado_em && ehEditor(r, c) && (editavel(r.status) || (r.status === 'aguardando_revisao' && c.podeEditar))
}

/** Já foi para assinatura ou aprovação: editar gera uma nova revisão (a versão anterior fica preservada). */
export function editarGeraRevisao(r: Rdo, c: ContextoRdo): boolean {
  return podeNovaRevisao(r, c)
}

export interface AcaoStatus { para: StatusRdo; rotulo: string; exigeMotivo?: boolean; principal?: boolean; perigo?: boolean }

export function acoesDeStatus(r: Rdo, c: ContextoRdo, assinaturas: number): AcaoStatus[] {
  if (r.substituido_por || r.arquivado_em) return []
  const a: AcaoStatus[] = []
  const editor = ehEditor(r, c)
  switch (r.status) {
    case 'rascunho': case 'em_preenchimento': case 'devolvido': case 'reprovado':
      if (editor) a.push({ para: 'aguardando_revisao', rotulo: 'Enviar para revisão', principal: true })
      break
    case 'aguardando_revisao':
      if (c.podeAprovar && !c.ehCliente) {
        a.push({ para: 'aguardando_assinatura', rotulo: 'Revisado: liberar para assinatura', principal: true })
        a.push({ para: 'devolvido', rotulo: 'Devolver para correção', exigeMotivo: true, perigo: true })
      }
      if (editor) a.push({ para: 'em_preenchimento', rotulo: 'Reabrir para edição' })
      break
    case 'aguardando_assinatura':
      if (assinaturas > 0 && (c.podeAprovar || c.podeAssinar)) a.push({ para: 'aguardando_aprovacao_cliente', rotulo: 'Enviar para aprovação do cliente', principal: true })
      if (assinaturas > 0 && c.podeAprovar) a.push({ para: 'aprovado', rotulo: 'Aprovar sem etapa do cliente' })
      if (c.podeAprovar) a.push({ para: 'devolvido', rotulo: 'Devolver para correção', exigeMotivo: true, perigo: true })
      break
    case 'aguardando_aprovacao_cliente':
      if (c.podeAprovar) {
        a.push({ para: 'aprovado', rotulo: 'Aprovar', principal: true })
        a.push({ para: 'reprovado', rotulo: 'Reprovar', exigeMotivo: true, perigo: true })
      }
      break
    case 'aprovado':
      if (c.podeAprovar && !c.ehCliente) a.push({ para: 'finalizado', rotulo: 'Finalizar', principal: true })
      break
  }
  return a
}

export function podeNovaRevisao(r: Rdo, c: ContextoRdo): boolean {
  return !r.substituido_por && !r.arquivado_em && !c.ehCliente && (c.podeEditar || c.podeAprovar)
    && ['aprovado', 'finalizado', 'aguardando_aprovacao_cliente', 'aguardando_assinatura'].includes(r.status)
}

export function podeAssinarAgora(r: Rdo, c: ContextoRdo, jaAssinou: boolean): boolean {
  return c.podeAssinar && !jaAssinou && !r.substituido_por && !r.arquivado_em
    && (r.status === 'aguardando_assinatura' || r.status === 'aguardando_aprovacao_cliente')
}

/** Efetivo (pessoas presentes) e homem-hora do dia */
export function totaisMaoObra(r: Pick<Rdo, 'mao_obra'>) {
  let efetivo = 0, hh = 0, ausentes = 0
  for (const l of r.mao_obra ?? []) {
    const q = Number(l.quantidade) || 0
    if (l.situacao === 'presente' || l.situacao === 'treinamento' || l.situacao === 'deslocamento') {
      efetivo += q
      hh += q * (horasDaLinha(l) ?? 0)
    } else ausentes += q
  }
  return { efetivo, hh: Math.round(hh * 10) / 10, ausentes }
}

const minutos = (h?: string | null) => { const m = /^(\d{2}):(\d{2})/.exec(h ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null }
/** Horas da linha de mão de obra: calculadas por entrada, saída e intervalo (hh:mm) quando informados; senão, as horas digitadas. */
export function horasDaLinha(l: Pick<LinhaMaoObra, 'horas' | 'entrada' | 'saida' | 'intervalo'>): number | null {
  const e = minutos(l.entrada), s = minutos(l.saida)
  if (e !== null && s !== null && s > e) return Math.max(0, Math.round(((s - e - (minutos(l.intervalo) ?? 0)) / 60) * 100) / 100)
  return l.horas === null || l.horas === undefined ? null : Number(l.horas)
}
/** 8,5 → "08:30" */
export const horasEmHHMM = (h: number | null) => (h === null ? '—' : `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`)

/** Horas trabalhadas na jornada informada (fim − início − intervalo) */
export function horasJornada(inicio: string | null, fim: string | null, intervaloMin: number | null): number | null {
  if (!inicio || !fim) return null
  const m = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
  const t = m(fim) - m(inicio) - (intervaloMin ?? 0)
  return t > 0 ? Math.round((t / 60) * 100) / 100 : null
}

/** Mesmas validações do banco (fn_rdo_validar e restrições da tabela) */
export function validarRdo(r: Rdo): string[] {
  const e: string[] = []
  if (!r.data) e.push('Informe a data do RDO.')
  if (r.hora_inicio && r.hora_fim && r.hora_fim <= r.hora_inicio) e.push('O fim do expediente deve ser depois do início.')
  if (r.intervalo_min !== null && (r.intervalo_min < 0 || r.intervalo_min > 600)) e.push('Intervalo deve estar entre 0 e 600 minutos.')
  const h = (v: number | null | undefined) => v !== null && v !== undefined && (v < 0 || v > 24)
  r.mao_obra.forEach((l, i) => {
    if (!l.funcao?.trim()) e.push(`Mão de obra, linha ${i + 1}: informe a função.`)
    if (!(l.quantidade >= 0 && l.quantidade <= 10000)) e.push(`Mão de obra, linha ${i + 1}: quantidade inválida.`)
    if (h(l.horas)) e.push(`Mão de obra, linha ${i + 1}: horas entre 0 e 24.`)
    if (l.entrada && l.saida && l.saida <= l.entrada) e.push(`Mão de obra, linha ${i + 1}: a saída deve ser depois da entrada.`)
  })
  r.equipamentos.forEach((l, i) => {
    if (!l.descricao?.trim()) e.push(`Equipamentos, linha ${i + 1}: informe a descrição.`)
    if (!(l.quantidade >= 0 && l.quantidade <= 10000)) e.push(`Equipamentos, linha ${i + 1}: quantidade inválida.`)
    if (h(l.horas)) e.push(`Equipamentos, linha ${i + 1}: horas entre 0 e 24.`)
  })
  r.atividades.forEach((l, i) => {
    if (!l.descricao?.trim()) e.push(`Atividades, linha ${i + 1}: informe a descrição.`)
    if (l.percentual !== null && l.percentual !== undefined && (l.percentual < 0 || l.percentual > 100)) e.push(`Atividades, linha ${i + 1}: percentual entre 0 e 100.`)
  })
  r.materiais.forEach((l, i) => {
    if (!l.descricao?.trim()) e.push(`Materiais, linha ${i + 1}: informe a descrição.`)
    if (!(l.quantidade >= 0)) e.push(`Materiais, linha ${i + 1}: quantidade inválida.`)
  })
  r.ocorrencias.forEach((l, i) => { if (!l.descricao?.trim()) e.push(`Ocorrências, linha ${i + 1}: informe a descrição.`) })
  for (const [k, n] of [['mao_obra', 'Mão de obra'], ['equipamentos', 'Equipamentos'], ['atividades', 'Atividades'], ['materiais', 'Materiais'], ['ocorrencias', 'Ocorrências']] as const)
    if (r[k].length > 200) e.push(`${n}: máximo de 200 linhas.`)
  return e
}

export function caminhoArquivo(empresaId: string, obraId: string, entidade: string, entidadeId: string, arquivoId: string, ext = 'jpg') {
  return `${empresaId}/obras/${obraId}/${entidade}/${entidadeId}/${arquivoId}.${ext}`
}

export function rotuloRdo(r: Pick<Rdo, 'numero' | 'revisao'>): string {
  const n = r.numero ? `RDO nº ${String(r.numero).padStart(3, '0')}` : 'RDO (número gerado ao sincronizar)'
  return r.revisao > 0 ? `${n} — revisão ${r.revisao}` : n
}

export const novoIdLinha = () => crypto.randomUUID()

/** Foto de capa do RDO: a escolhida, se ainda estiver ativa; senão a primeira foto (ordem de captura). */
export function escolherCapa<T extends { id: string; tipo: string; arquivado_em: string | null; capturado_em: string | null }>(capaId: string | null | undefined, arquivos: T[]): T | null {
  const fotos = arquivos.filter((a) => a.tipo === 'foto' && !a.arquivado_em).sort((a, b) => (a.capturado_em ?? '').localeCompare(b.capturado_em ?? ''))
  return fotos.find((a) => a.id === capaId) ?? fotos[0] ?? null
}
