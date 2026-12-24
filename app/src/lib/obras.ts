import type { Obra } from './types'
import { diasEntre, hojeISO } from './format'

/** Mesma regra da view v_obras: ativa e com conclusão prevista no passado. */
export function obraAtrasada(o: Pick<Obra, 'arquivado_em' | 'status' | 'data_conclusao_prevista'>): boolean {
  return !o.arquivado_em && ['prevista', 'em_andamento', 'paralisada'].includes(o.status)
    && !!o.data_conclusao_prevista && o.data_conclusao_prevista < hojeISO()
}

/** Prazo: dias decorridos, prazo contratual e dias restantes (base para o RDO). */
export function prazoObra(o: Obra) {
  const inicio = o.data_inicio_real ?? o.data_inicio_prevista
  const fim = o.data_conclusao_prevista
  const hoje = hojeISO()
  const prazo = inicio && fim ? diasEntre(inicio, fim) : null
  const decorridos = inicio ? Math.max(0, diasEntre(inicio, o.data_conclusao_real ?? hoje)) : null
  const restantes = fim && !o.data_conclusao_real ? diasEntre(hoje, fim) : null
  const previsto = prazo && decorridos !== null ? Math.min(100, Math.max(0, (100 * decorridos) / prazo)) : null
  return { prazo, decorridos, restantes, previsto }
}

export function validarObra(o: Partial<Obra>): Record<string, string> {
  const e: Record<string, string> = {}
  if (!o.nome || o.nome.trim().length < 2) e.nome = 'Informe o nome da obra.'
  if (!o.cliente_id) e.cliente_id = 'Selecione o cliente.'
  if (o.data_inicio_prevista && o.data_conclusao_prevista && o.data_conclusao_prevista < o.data_inicio_prevista)
    e.data_conclusao_prevista = 'A conclusão prevista deve ser posterior ao início previsto.'
  if (o.data_inicio_real && o.data_conclusao_real && o.data_conclusao_real < o.data_inicio_real)
    e.data_conclusao_real = 'A conclusão real deve ser posterior ao início real.'
  if (o.status === 'concluida' && !o.data_conclusao_real) e.data_conclusao_real = 'Obra concluída exige a data real de conclusão.'
  if (o.status === 'em_andamento' && !o.data_inicio_real) e.data_inicio_real = 'Obra em andamento exige a data real de início.'
  const p = Number(o.percentual_conclusao ?? 0)
  if (!Number.isFinite(p) || p < 0 || p > 100) e.percentual_conclusao = 'O percentual deve estar entre 0 e 100.'
  if (o.latitude !== null && o.latitude !== undefined && (o.latitude < -90 || o.latitude > 90)) e.latitude = 'Latitude inválida.'
  if (o.longitude !== null && o.longitude !== undefined && (o.longitude < -180 || o.longitude > 180)) e.longitude = 'Longitude inválida.'
  return e
}
