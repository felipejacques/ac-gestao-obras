// Regras de tela de equipamentos, estoque e compras (o servidor confere as mesmas regras).
import type { Equipamento, ItemPedido, Material, MovimentoEstoque, PedidoCompra } from './types'
import { paraDia, deDia } from './cronograma'

const POSITIVOS = new Set(['entrada', 'transferencia_entrada', 'ajuste_entrada'])
/** Sinal do movimento; usa o do servidor quando já sincronizado. */
export function sinalDe(m: MovimentoEstoque, porId: Map<string, MovimentoEstoque>): number {
  if (m.sinal === 1 || m.sinal === -1) return m.sinal
  if (m.tipo === 'estorno') { const o = m.origem_id ? porId.get(m.origem_id) : undefined; return o ? -sinalDe(o, porId) : 0 }
  return POSITIVOS.has(m.tipo) ? 1 : -1
}

export interface Saldo { obraId: string; materialId: string; saldo: number; entradas: number; saidas: number; valorEntradas: number; custoMedio: number | null }
/** Saldo por obra e material (inclui o que ainda não foi enviado). */
export function calcularSaldos(movs: MovimentoEstoque[]): Map<string, Saldo> {
  const porId = new Map(movs.map((m) => [m.id, m]))
  const out = new Map<string, Saldo>()
  for (const m of movs) {
    const k = `${m.obra_id}|${m.material_id}`
    const s = out.get(k) ?? { obraId: m.obra_id, materialId: m.material_id, saldo: 0, entradas: 0, saidas: 0, valorEntradas: 0, custoMedio: null }
    const q = Number(m.quantidade) * sinalDe(m, porId)
    s.saldo = arred(s.saldo + q)
    if (q > 0) { s.entradas = arred(s.entradas + q); if (m.valor_unitario != null) s.valorEntradas += q * Number(m.valor_unitario) }
    else s.saidas = arred(s.saidas - q)
    out.set(k, s)
  }
  for (const s of out.values()) {
    const comValor = movs.filter((m) => m.obra_id === s.obraId && m.material_id === s.materialId && m.valor_unitario != null && sinalDe(m, porId) > 0 && m.tipo !== 'estorno')
    const q = comValor.reduce((a, m) => a + Number(m.quantidade), 0)
    s.custoMedio = q > 0 ? Math.round((comValor.reduce((a, m) => a + Number(m.quantidade) * Number(m.valor_unitario), 0) / q) * 100) / 100 : null
  }
  return out
}
const arred = (n: number) => Math.round(n * 1000) / 1000
export const saldoDe = (saldos: Map<string, Saldo>, obraId: string, materialId: string) => saldos.get(`${obraId}|${materialId}`)?.saldo ?? 0
export const abaixoDoMinimo = (saldo: number, m: Material) => Number(m.estoque_minimo) > 0 && saldo < Number(m.estoque_minimo)
/** Movimentos que ainda podem ser estornados */
export const estornavel = (m: MovimentoEstoque, movs: MovimentoEstoque[]) => m.tipo !== 'estorno' && m.tipo !== 'transferencia_entrada' && !movs.some((x) => x.tipo === 'estorno' && x.origem_id === m.id)

// ------------------------------------------------------------------ Manutenção
export type SituacaoManutencao = 'vencida' | 'proxima' | 'em_dia' | 'sem_registro'
export interface Previsao { descricao: string; situacao: SituacaoManutencao; proximaData: string | null; proximaLeitura: number | null; diasRestantes: number | null; leituraRestante: number | null }
/** Próxima manutenção de cada item do plano: o que vencer primeiro (data ou leitura). Próxima = até 7 dias ou 10% do intervalo de leitura. */
export function previsaoManutencao(e: Equipamento, hoje: string): Previsao[] {
  return (e.plano_manutencao ?? []).map((p) => {
    const proximaData = p.intervalo_dias && p.ultima_data ? deDia(paraDia(p.ultima_data) + Number(p.intervalo_dias)) : null
    const proximaLeitura = p.intervalo_leitura && p.ultima_leitura != null ? Number(p.ultima_leitura) + Number(p.intervalo_leitura) : null
    const diasRestantes = proximaData ? paraDia(proximaData) - paraDia(hoje) : null
    const leituraRestante = proximaLeitura != null ? Math.round((proximaLeitura - Number(e.leitura_atual)) * 10) / 10 : null
    let situacao: SituacaoManutencao = 'em_dia'
    if (proximaData == null && proximaLeitura == null) situacao = 'sem_registro'
    else if ((diasRestantes != null && diasRestantes < 0) || (leituraRestante != null && leituraRestante < 0)) situacao = 'vencida'
    else if ((diasRestantes != null && diasRestantes <= 7) || (leituraRestante != null && p.intervalo_leitura && leituraRestante <= Number(p.intervalo_leitura) * 0.1)) situacao = 'proxima'
    return { descricao: p.descricao, situacao, proximaData, proximaLeitura, diasRestantes, leituraRestante }
  })
}

// ------------------------------------------------------------------ Compras
export const totalPedido = (itens: ItemPedido[], frete: number) => Math.round((itens.reduce((a, i) => a + Number(i.quantidade) * Number(i.valor_unitario), 0) + Number(frete || 0)) * 100) / 100
export interface SituacaoItem { item: ItemPedido; recebido: number; pendente: number }
export function recebimentoPedido(p: PedidoCompra, movs: MovimentoEstoque[]): SituacaoItem[] {
  const porId = new Map(movs.map((m) => [m.id, m]))
  return p.itens.map((item) => {
    const recebido = arred(movs.filter((m) => m.pedido_id === p.id && m.pedido_item === item.id).reduce((a, m) => a + Number(m.quantidade) * sinalDe(m, porId), 0))
    return { item, recebido, pendente: Math.max(0, arred(Number(item.quantidade) - recebido)) }
  })
}
/** Cotação de menor valor (empate: menor prazo) */
export function melhorCotacao<T extends { valor_total: number; prazo_dias?: number | null }>(c: T[]): T | null {
  return [...c].filter((x) => Number(x.valor_total) > 0).sort((a, b) => Number(a.valor_total) - Number(b.valor_total) || (a.prazo_dias ?? 999) - (b.prazo_dias ?? 999))[0] ?? null
}

/** Casa linhas de material de OS/RDO (texto livre) com o catálogo: mesmo nome sem acento/maiúsculas e mesma unidade. Nada é adivinhado além disso. */
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
export function casarComCatalogo(linhas: { descricao: string; quantidade: number; unidade?: string | null }[], catalogo: Material[]) {
  const ativos = catalogo.filter((m) => !m.arquivado_em && m.ativo)
  return linhas.map((l) => {
    const m = ativos.find((c) => norm(c.nome) === norm(l.descricao) && (!l.unidade || norm(c.unidade) === norm(l.unidade))) ?? null
    return { linha: l, material: m }
  })
}
