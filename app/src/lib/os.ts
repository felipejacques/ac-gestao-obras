// Regras das ordens de serviço no aparelho. Espelham tg_os_regras (as do banco são as que valem).

import type { EventoOs, OrdemServico, Rdo, LinhaAtividade, StatusOs } from './types'

export interface ContextoOs {
  podeCriar: boolean
  podeEditar: boolean
  podeAprovar: boolean
  podeAssinar: boolean
  podeCancelar: boolean
  tipoPerfil: 'interno' | 'colaborador' | 'cliente' | null
  membroId: string | null
}

export const ehExecutor = (o: Pick<OrdemServico, 'responsavel_id' | 'equipe'>, c: ContextoOs) =>
  !!c.membroId && (o.responsavel_id === c.membroId || (o.equipe ?? []).includes(c.membroId))

/** Registra a execução: quem gerencia (interno com "editar") ou o responsável/equipe com "editar" */
export const podeExecutar = (o: OrdemServico, c: ContextoOs) =>
  c.tipoPerfil !== 'cliente' && c.podeEditar && (c.tipoPerfil === 'interno' || ehExecutor(o, c))

export const podePlanejar = (o: OrdemServico, c: ContextoOs) =>
  c.tipoPerfil === 'interno' && c.podeEditar && !o.arquivado_em && ['aberta', 'em_execucao', 'pausada'].includes(o.status)

export const podeRegistrarExecucao = (o: OrdemServico, c: ContextoOs) =>
  !o.arquivado_em && podeExecutar(o, c) && (o.status === 'em_execucao' || o.status === 'pausada')

export interface AcaoOs { para: StatusOs; evento: EventoOs['evento']; rotulo: string; exigeMotivo?: boolean; principal?: boolean; perigo?: boolean }

export function acoesOs(o: OrdemServico, c: ContextoOs, assinaturas: number): AcaoOs[] {
  if (o.arquivado_em) return []
  const a: AcaoOs[] = []
  const exec = podeExecutar(o, c)
  const aprovar = c.podeAprovar && c.tipoPerfil !== 'cliente'
  const cancelar = c.podeCancelar && c.tipoPerfil !== 'cliente'
  switch (o.status) {
    case 'aberta':
      if (exec) a.push({ para: 'em_execucao', evento: 'iniciar', rotulo: 'Iniciar execução', principal: true })
      if (cancelar) a.push({ para: 'cancelada', evento: 'cancelar', rotulo: 'Cancelar OS', exigeMotivo: true, perigo: true })
      break
    case 'em_execucao':
      if (exec) {
        a.push({ para: 'finalizada', evento: 'finalizar', rotulo: 'Finalizar', principal: true })
        a.push({ para: 'pausada', evento: 'pausar', rotulo: 'Pausar', exigeMotivo: true })
      }
      break
    case 'pausada':
      if (exec) a.push({ para: 'em_execucao', evento: 'retomar', rotulo: 'Retomar execução', principal: true })
      if (cancelar) a.push({ para: 'cancelada', evento: 'cancelar', rotulo: 'Cancelar OS', exigeMotivo: true, perigo: true })
      break
    case 'finalizada':
      if (aprovar && assinaturas > 0) a.push({ para: 'aprovada', evento: 'aprovar', rotulo: 'Aprovar', principal: true })
      if (aprovar) a.push({ para: 'em_execucao', evento: 'reabrir', rotulo: 'Reabrir para correção', exigeMotivo: true, perigo: true })
      break
  }
  return a
}

/** Checagens antes de finalizar (mesmas do banco) */
export function errosFinalizacao(o: OrdemServico): string[] {
  const e: string[] = []
  if ((o.relato_execucao ?? '').trim().length < 5) e.push('Descreva o que foi executado (relato da execução).')
  const pendentes = o.checklist.filter((i) => !i.feito).length
  if (pendentes > 0 && (o.pendencias ?? '').trim().length < 5)
    e.push(`Há ${pendentes} ${pendentes === 1 ? 'item' : 'itens'} do checklist sem conclusão: registre as pendências.`)
  return e
}

/** Tempo trabalhado: o registrado pelo servidor e, se está em execução agora, o trecho em andamento */
export function minutosTrabalhados(o: Pick<OrdemServico, 'tempo_execucao_min' | 'execucao' | 'status'>, agora = Date.now()): number {
  let t = o.tempo_execucao_min ?? 0
  if (o.status === 'em_execucao') {
    const ult = [...(o.execucao ?? [])].reverse().find((e) => ['iniciar', 'retomar', 'reabrir'].includes(e.evento))
    if (ult) t += Math.max(0, Math.floor((agora - Date.parse(ult.em)) / 60000))
  }
  return t
}

export function formatarDuracao(min: number): string {
  if (!min) return '0 min'
  const h = Math.floor(min / 60), m = min % 60
  return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')} min` : ''}` : `${m} min`
}

export const rotuloOs = (o: Pick<OrdemServico, 'numero'>) => (o.numero ? `OS nº ${String(o.numero).padStart(3, '0')}` : 'OS (número gerado ao sincronizar)')

export const atrasadaOs = (o: Pick<OrdemServico, 'prazo' | 'status'>, hoje: string) =>
  !!o.prazo && o.prazo < hoje && ['aberta', 'em_execucao', 'pausada'].includes(o.status)

/** Data (São Paulo) de um instante ISO */
export const diaSP = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso))

/** OS finalizadas/aprovadas da obra no dia do RDO, ainda não importadas, como atividades do RDO */
export function atividadesDeOs(ordens: OrdemServico[], rdo: Pick<Rdo, 'obra_id' | 'data' | 'atividades'>): LinhaAtividade[] {
  const ja = new Set(rdo.atividades.map((a) => a.descricao))
  return ordens
    .filter((o) => o.obra_id === rdo.obra_id && !o.arquivado_em && o.finalizado_em && diaSP(o.finalizado_em) === rdo.data
      && ['finalizada', 'aprovada'].includes(o.status))
    .sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0))
    .map((o) => ({
      id: crypto.randomUUID(),
      descricao: `${rotuloOs(o)} — ${o.titulo}${o.relato_execucao ? `: ${o.relato_execucao.trim()}` : ''}`.slice(0, 2000),
      local: o.local, percentual: o.checklist.length ? Math.round((100 * o.checklist.filter((i) => i.feito).length) / o.checklist.length) : null,
      situacao: (o.pendencias?.trim() ? 'em_andamento' : 'concluida') as LinhaAtividade['situacao'],
    }))
    .filter((a) => !ja.has(a.descricao))
}
