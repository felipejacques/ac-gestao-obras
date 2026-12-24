// Regras de atividades (Kanban) e ocorrências no aparelho.
// Espelham tg_atividades_regras e tg_ocorrencias_regras: as do banco são as que valem.

import type { Atividade, Ocorrencia, StatusAtividade, StatusOcorrencia } from './types'

export type TipoPerfil = 'interno' | 'colaborador' | 'cliente' | null

export interface ContextoModulo {
  podeVer: boolean
  podeCriar: boolean
  podeEditar: boolean
  podeAprovar: boolean
  podeCancelar: boolean
  podeArquivar: boolean
  tipoPerfil: TipoPerfil
  membroId: string | null
  userId: string | null
}

const executor = (a: Pick<Atividade, 'responsavel_id' | 'equipe'>, c: ContextoModulo) =>
  !!c.membroId && (a.responsavel_id === c.membroId || (a.equipe ?? []).includes(c.membroId))

// ------------------------------------------------------------------ Atividades
export const COLUNAS: StatusAtividade[] = ['a_fazer', 'em_andamento', 'em_revisao', 'concluida']

export const podeMoverAtividade = (a: Atividade, c: ContextoModulo) =>
  !a.arquivado_em && c.podeEditar && (c.tipoPerfil === 'interno' || (c.tipoPerfil === 'colaborador' && executor(a, c)))

export const podePlanejarAtividade = (a: Atividade, c: ContextoModulo) =>
  !a.arquivado_em && c.podeEditar && c.tipoPerfil === 'interno' && !['concluida', 'cancelada'].includes(a.status)

export interface Transicao<S> { para: S; rotulo: string; exigeMotivo?: boolean; perigo?: boolean; principal?: boolean }

export function transicoesAtividade(a: Atividade, c: ContextoModulo): Transicao<StatusAtividade>[] {
  if (a.arquivado_em) return []
  const t: Transicao<StatusAtividade>[] = []
  const mover = podeMoverAtividade(a, c)
  const gerir = c.podeEditar && c.tipoPerfil === 'interno'
  const aprovar = c.podeAprovar && c.tipoPerfil === 'interno'
  const cancelar = c.podeCancelar && c.tipoPerfil === 'interno'
  switch (a.status) {
    case 'a_fazer':
      if (mover) t.push({ para: 'em_andamento', rotulo: 'Iniciar', principal: true })
      break
    case 'em_andamento':
      if (gerir) t.push({ para: 'concluida', rotulo: 'Concluir', principal: true })
      if (mover) t.push({ para: 'em_revisao', rotulo: 'Enviar para revisão', principal: !gerir })
      if (mover) t.push({ para: 'a_fazer', rotulo: 'Voltar para "A fazer"' })
      break
    case 'em_revisao':
      if (gerir) t.push({ para: 'concluida', rotulo: 'Aprovar e concluir', principal: true })
      if (gerir) t.push({ para: 'em_andamento', rotulo: 'Devolver para ajuste', exigeMotivo: true })
      break
    case 'concluida':
      if (aprovar) t.push({ para: 'em_andamento', rotulo: 'Reabrir', exigeMotivo: true, perigo: true })
      break
    case 'cancelada':
      if (cancelar) t.push({ para: 'a_fazer', rotulo: 'Retomar atividade', exigeMotivo: true })
      break
  }
  if (cancelar && ['a_fazer', 'em_andamento', 'em_revisao'].includes(a.status)) t.push({ para: 'cancelada', rotulo: 'Cancelar', exigeMotivo: true, perigo: true })
  return t
}

/** Pendências que impedem concluir (mesma checagem do banco) */
export function errosConclusao(a: Atividade): string[] {
  const n = a.checklist.filter((i) => !i.feito).length
  return n > 0 ? [`Há ${n} item(ns) do checklist sem conclusão.`] : []
}

export const atrasadaAtividade = (a: Atividade, hoje: string) =>
  !!a.data_fim && a.data_fim < hoje && !['concluida', 'cancelada'].includes(a.status)

export const rotuloAtividade = (a: Pick<Atividade, 'numero'>) => (a.numero ? `AT-${String(a.numero).padStart(3, '0')}` : 'AT (nova)')

/** Posição ao soltar um cartão entre dois outros */
export function ordemEntre(antes: number | null, depois: number | null): number {
  if (antes == null && depois == null) return 1000
  if (antes == null) return (depois as number) - 1000
  if (depois == null) return antes + 1000
  return (antes + depois) / 2
}

// ------------------------------------------------------------------ Ocorrências
export const rotuloOcorrencia = (o: Pick<Ocorrencia, 'numero'>) => (o.numero ? `OC-${String(o.numero).padStart(3, '0')}` : 'OC (nova)')

/** Gerencia a tratativa (responsável, causa, ação corretiva, visibilidade ao cliente) */
/** Autor do registro. Sem criado_por, o registro foi criado neste aparelho e ainda não chegou ao servidor. */
export const ehAutor = (r: { criado_por?: string | null }, userId: string | null) => !!userId && (!r.criado_por || r.criado_por === userId)

export const podeTratarOcorrencia = (c: ContextoModulo) => c.podeEditar && c.tipoPerfil !== 'cliente'

export const podeEditarOcorrencia = (o: Ocorrencia, c: ContextoModulo) =>
  !o.arquivado_em && !['encerrada', 'cancelada'].includes(o.status) && c.tipoPerfil !== 'cliente'
  && (c.podeEditar || (o.status === 'aberta' && ehAutor(o, c.userId)))

export function transicoesOcorrencia(o: Ocorrencia, c: ContextoModulo): Transicao<StatusOcorrencia>[] {
  if (o.arquivado_em || c.tipoPerfil === 'cliente') return []
  const t: Transicao<StatusOcorrencia>[] = []
  const editar = c.podeEditar, aprovar = c.podeAprovar, cancelar = c.podeCancelar
  switch (o.status) {
    case 'aberta':
      if (editar) t.push({ para: 'em_tratativa', rotulo: 'Iniciar tratativa', principal: true })
      if (editar) t.push({ para: 'resolvida', rotulo: 'Marcar como resolvida' })
      if (cancelar) t.push({ para: 'cancelada', rotulo: 'Cancelar', exigeMotivo: true, perigo: true })
      break
    case 'em_tratativa':
      if (editar) t.push({ para: 'resolvida', rotulo: 'Marcar como resolvida', principal: true })
      if (cancelar) t.push({ para: 'cancelada', rotulo: 'Cancelar', exigeMotivo: true, perigo: true })
      break
    case 'resolvida':
      if (aprovar) t.push({ para: 'encerrada', rotulo: 'Encerrar', principal: true })
      if (aprovar) t.push({ para: 'em_tratativa', rotulo: 'Reabrir tratativa', exigeMotivo: true })
      break
    case 'encerrada':
      if (aprovar) t.push({ para: 'em_tratativa', rotulo: 'Reabrir', exigeMotivo: true, perigo: true })
      break
  }
  return t
}

export function errosResolucao(o: Ocorrencia): string[] {
  return (o.acao_corretiva ?? '').trim().length < 5 ? ['Para resolver, descreva a ação corretiva.'] : []
}

export const atrasadaOcorrencia = (o: Ocorrencia, hoje: string) =>
  !!o.prazo_tratativa && o.prazo_tratativa < hoje && ['aberta', 'em_tratativa'].includes(o.status)
