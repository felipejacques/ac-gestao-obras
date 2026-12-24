// Seleção do "Meu dia": o que cabe à pessoa fazer, na ordem em que precisa ser feito.
import type { Atividade, Ocorrencia, OrdemServico, Rdo } from './types'
import { STATUS_RDO_EDITAVEIS } from './types'

const PESO_PRIORIDADE: Record<string, number> = { urgente: 0, alta: 1, media: 2, baixa: 3 }
const PESO_GRAVIDADE: Record<string, number> = { critica: 0, alta: 1, media: 2, baixa: 3 }
const ehMeu = (r: { responsavel_id: string | null; equipe: string[] | null }, membroId: string) =>
  r.responsavel_id === membroId || (r.equipe ?? []).includes(membroId)

/** OS em que a pessoa é responsável ou está na equipe e que ainda precisam de execução */
export function minhasOs(lista: OrdemServico[], membroId: string | null, hoje: string): OrdemServico[] {
  if (!membroId) return []
  const ordemStatus: Record<string, number> = { em_execucao: 0, pausada: 1, aberta: 2 }
  return lista
    .filter((o) => !o.arquivado_em && o.status in ordemStatus && ehMeu(o, membroId))
    .sort((a, b) =>
      ordemStatus[a.status] - ordemStatus[b.status]
      || Number(!!b.prazo && b.prazo < hoje) - Number(!!a.prazo && a.prazo < hoje)
      || PESO_PRIORIDADE[a.prioridade] - PESO_PRIORIDADE[b.prioridade]
      || (a.data_prevista ?? '9999').localeCompare(b.data_prevista ?? '9999'))
}

/** Atividades abertas atribuídas à pessoa */
export function minhasAtividades(lista: Atividade[], membroId: string | null, hoje: string): Atividade[] {
  if (!membroId) return []
  const ordemStatus: Record<string, number> = { em_andamento: 0, a_fazer: 1, em_revisao: 2 }
  return lista
    .filter((a) => !a.arquivado_em && a.status in ordemStatus && ehMeu(a, membroId))
    .sort((a, b) =>
      ordemStatus[a.status] - ordemStatus[b.status]
      || Number(!!b.data_fim && b.data_fim < hoje) - Number(!!a.data_fim && a.data_fim < hoje)
      || PESO_PRIORIDADE[a.prioridade] - PESO_PRIORIDADE[b.prioridade]
      || (a.data_fim ?? '9999').localeCompare(b.data_fim ?? '9999'))
}

/** Ocorrências abertas que a pessoa registrou ou pelas quais responde */
export function minhasOcorrencias(lista: Ocorrencia[], userId: string | null, membroId: string | null): Ocorrencia[] {
  return lista
    .filter((o) => !o.arquivado_em && (o.status === 'aberta' || o.status === 'em_tratativa')
      && ((!!userId && o.criado_por === userId) || (!!membroId && o.responsavel_id === membroId)))
    .sort((a, b) => PESO_GRAVIDADE[a.gravidade] - PESO_GRAVIDADE[b.gravidade] || b.ocorrida_em.localeCompare(a.ocorrida_em))
}

/** Diários criados pela pessoa que ainda estão com ela (rascunho, preenchimento, devolvido ou reprovado) */
export function meusRdosEmAberto(lista: Rdo[], userId: string | null): Rdo[] {
  if (!userId) return []
  const peso = (r: Rdo) => (r.status === 'devolvido' || r.status === 'reprovado' ? 0 : 1)
  return lista
    .filter((r) => !r.arquivado_em && r.criado_por === userId && STATUS_RDO_EDITAVEIS.includes(r.status))
    .sort((a, b) => peso(a) - peso(b) || b.data.localeCompare(a.data))
}
