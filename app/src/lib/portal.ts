// Portal do cliente: o que está pendente de decisão e o que é novidade, por obra (somente dados que o servidor liberou ao cliente).
import type { Arquivo, Documento, Medicao, Obra, Ocorrencia, Rdo } from './types'

export interface Pendencia { tipo: 'medicao' | 'rdo'; id: string; obra_id: string; titulo: string; desde: string | null; rota: string; valor?: number | null }
export function pendenciasCliente(medicoes: Medicao[], rdos: Rdo[]): Pendencia[] {
  return [
    ...medicoes.filter((m) => m.status === 'enviada').map((m): Pendencia => ({ tipo: 'medicao', id: m.id, obra_id: m.obra_id, titulo: `Medição ${m.numero ?? ''}`.trim(), desde: m.enviada_em ?? null, rota: `/medicoes?obra=${m.obra_id}`, valor: m.valor_liquido ?? null })),
    ...rdos.filter((r) => r.status === 'aguardando_aprovacao_cliente' && !r.arquivado_em).map((r): Pendencia => ({ tipo: 'rdo', id: r.id, obra_id: r.obra_id, titulo: `Diário ${r.numero ?? ''} de ${r.data.split('-').reverse().join('/')}`, desde: r.status_alterado_em ?? null, rota: `/rdos/${r.id}` })),
  ].sort((a, b) => (a.desde ?? '').localeCompare(b.desde ?? ''))
}

export function resumoObraCliente(o: Obra, d: { rdos: Rdo[]; medicoes: Medicao[]; ocorrencias: Ocorrencia[]; hoje: string }) {
  const rdos = d.rdos.filter((r) => r.obra_id === o.id && !r.arquivado_em && ['aprovado', 'finalizado', 'aguardando_aprovacao_cliente'].includes(r.status)).sort((a, b) => b.data.localeCompare(a.data))
  const meds = d.medicoes.filter((m) => m.obra_id === o.id && (m.status === 'aprovada' || m.status === 'faturada'))
  const diasRestantes = o.data_conclusao_prevista ? Math.round((new Date(o.data_conclusao_prevista + 'T12:00:00').getTime() - new Date(d.hoje + 'T12:00:00').getTime()) / 864e5) : null
  return {
    ultimoRdo: rdos[0] ?? null,
    medidoAprovado: Math.round(meds.reduce((a, m) => a + Number(m.valor_bruto ?? 0), 0) * 100) / 100,
    ocorrenciasAbertas: d.ocorrencias.filter((x) => x.obra_id === o.id && !['encerrada', 'cancelada', 'resolvida'].includes(x.status)).length,
    diasRestantes, atrasada: diasRestantes != null && diasRestantes < 0 && Number(o.percentual_conclusao) < 100,
  }
}

export const fotosRecentes = (arquivos: Arquivo[], n = 8) => arquivos.filter((a) => a.tipo === 'foto' && !a.arquivado_em).sort((a, b) => (b.criado_em ?? '').localeCompare(a.criado_em ?? '')).slice(0, n)
export const documentosRecentes = (docs: Documento[], n = 5) => docs.filter((d) => !d.arquivado_em).sort((a, b) => (b.atualizado_em ?? b.criado_em ?? '').localeCompare(a.atualizado_em ?? a.criado_em ?? '')).slice(0, n)
