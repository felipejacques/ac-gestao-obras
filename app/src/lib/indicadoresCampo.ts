// Indicadores de operação de campo calculados sobre a cópia local (a mesma que a pessoa pode ver no servidor).
import type { Atividade, Ocorrencia, OrdemServico, Rdo } from './types'
import { atrasadaOs } from './os'
import { atrasadaAtividade } from './campo'

export interface IndicadoresCampo {
  rdoRevisao: number; rdoAssinatura: number; rdoCorrecao: number; rdoSemDiario: number
  osAtivas: number; osAtrasadas: number
  ocorrenciasAbertas: number; ocorrenciasGraves: number
  atividadesAtrasadas: number
}

/** obrasAtivas: obras em andamento; o "sem diário" conta as que não têm RDO na data de referência */
export function indicadoresCampo(d: { rdos: Rdo[]; os: OrdemServico[]; ocorrencias: Ocorrencia[]; atividades: Atividade[]; obrasAtivas: string[] }, hoje: string): IndicadoresCampo {
  const rdos = d.rdos.filter((r) => !r.arquivado_em && !r.substituido_por)
  const comDiario = new Set(rdos.filter((r) => r.data === hoje).map((r) => r.obra_id))
  const os = d.os.filter((o) => !o.arquivado_em)
  const oc = d.ocorrencias.filter((o) => !o.arquivado_em && (o.status === 'aberta' || o.status === 'em_tratativa'))
  return {
    rdoRevisao: rdos.filter((r) => r.status === 'aguardando_revisao').length,
    rdoAssinatura: rdos.filter((r) => r.status === 'aguardando_assinatura').length,
    rdoCorrecao: rdos.filter((r) => r.status === 'devolvido' || r.status === 'reprovado').length,
    rdoSemDiario: d.obrasAtivas.filter((id) => !comDiario.has(id)).length,
    osAtivas: os.filter((o) => ['aberta', 'em_execucao', 'pausada'].includes(o.status)).length,
    osAtrasadas: os.filter((o) => atrasadaOs(o, hoje)).length,
    ocorrenciasAbertas: oc.length,
    ocorrenciasGraves: oc.filter((o) => o.gravidade === 'alta' || o.gravidade === 'critica').length,
    atividadesAtrasadas: d.atividades.filter((a) => !a.arquivado_em && atrasadaAtividade(a, hoje)).length,
  }
}
