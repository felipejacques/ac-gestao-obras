// Cálculos de medição e financeiro (o servidor confere e congela os valores no envio).
import type { ContratoItem, Lancamento, Medicao, MedicaoItem } from './types'

const r2 = (n: number) => Math.round(n * 100) / 100
const r3 = (n: number) => Math.round(n * 1000) / 1000
const CONTA = new Set(['enviada', 'aprovada', 'faturada', 'rascunho'])

export interface LinhaBoletim { item: ContratoItem; anterior: number; periodo: number; acumulado: number; saldo: number; valorPeriodo: number; valorAcumulado: number; percentual: number; medicaoItem?: MedicaoItem }
/** Boletim de uma medição: anterior = medições anteriores válidas (por número/período), acumulado = anterior + período. */
export function boletim(m: Medicao, itens: ContratoItem[], medicoes: Medicao[], medItens: MedicaoItem[]): LinhaBoletim[] {
  const anteriores = new Set(medicoes.filter((x) => x.id !== m.id && x.obra_id === m.obra_id && CONTA.has(x.status) && x.status !== 'rascunho' && x.periodo_fim < m.periodo_inicio).map((x) => x.id))
  return itens.filter((i) => i.obra_id === m.obra_id && !i.arquivado_em).sort(ordenarItens).map((item) => {
    const anterior = r3(medItens.filter((mi) => mi.contrato_item_id === item.id && anteriores.has(mi.medicao_id)).reduce((a, mi) => a + Number(mi.quantidade), 0))
    const mi = medItens.find((x) => x.medicao_id === m.id && x.contrato_item_id === item.id)
    const periodo = Number(mi?.quantidade ?? 0)
    const acumulado = r3(anterior + periodo)
    return { item, anterior, periodo, acumulado, saldo: r3(Number(item.quantidade) - acumulado), valorPeriodo: r2(periodo * Number(item.preco_unitario)), valorAcumulado: r2(acumulado * Number(item.preco_unitario)), percentual: Number(item.quantidade) ? Math.round((acumulado / Number(item.quantidade)) * 1000) / 10 : 0, medicaoItem: mi }
  })
}
export function ordenarItens(a: ContratoItem, b: ContratoItem) {
  const ka = (a.codigo ?? '').split('.').map((x) => x.padStart(6, '0')).join('.'), kb = (b.codigo ?? '').split('.').map((x) => x.padStart(6, '0')).join('.')
  return ka.localeCompare(kb) || Number(a.ordem) - Number(b.ordem) || a.descricao.localeCompare(b.descricao)
}
export function totaisMedicao(linhas: LinhaBoletim[], retencao: number) {
  const bruto = r2(linhas.reduce((a, l) => a + l.valorPeriodo, 0))
  const ret = r2((bruto * Number(retencao || 0)) / 100)
  return { bruto, retencao: ret, liquido: r2(bruto - ret), acumulado: r2(linhas.reduce((a, l) => a + l.valorAcumulado, 0)) }
}
export const valorContrato = (itens: ContratoItem[]) => r2(itens.filter((i) => !i.arquivado_em).reduce((a, i) => a + Number(i.quantidade) * Number(i.preco_unitario), 0))
/** Acumulado medido de um item em todas as medições válidas, exceto a indicada (mesma regra do servidor). */
export function medidoAcumulado(itemId: string, medicoes: Medicao[], medItens: MedicaoItem[], exceto?: string) {
  const validas = new Set(medicoes.filter((m) => !['reprovada', 'cancelada'].includes(m.status) && m.id !== exceto).map((m) => m.id))
  return r3(medItens.filter((mi) => mi.contrato_item_id === itemId && validas.has(mi.medicao_id)).reduce((a, mi) => a + Number(mi.quantidade), 0))
}

/** Lê linhas coladas do Excel: código, descrição, unidade, quantidade, preço unitário (tabulação ou ponto e vírgula). */
export function lerPlanilhaColada(texto: string): { ok: { codigo: string | null; descricao: string; unidade: string; quantidade: number; preco_unitario: number }[]; erros: string[] } {
  // Padrão brasileiro: vírgula decimal e ponto de milhar ("1.000" = mil). Sem vírgula, ponto só é decimal se não tiver cara de milhar.
  const num = (s: string) => { const t = s.trim().replace(/[R$\s]/g, ''); return Number(t.includes(',') || /^-?\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t) }
  const ok: ReturnType<typeof lerPlanilhaColada>['ok'] = [], erros: string[] = []
  texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((l, n) => {
    const c = l.split(/\t|;/).map((x) => x.trim())
    if (c.length < 5) { if (n > 0 || !/descri/i.test(l)) erros.push(`Linha ${n + 1}: esperava 5 colunas (código, descrição, unidade, quantidade, preço)`); return }
    const [codigo, descricao, unidade, q, p] = c
    if (n === 0 && /descri/i.test(descricao)) return // cabeçalho
    const quantidade = num(q), preco = num(p)
    if (!descricao || descricao.length < 2 || !unidade || !(quantidade > 0) || !(preco >= 0) || Number.isNaN(preco)) { erros.push(`Linha ${n + 1}: dados inválidos`); return }
    ok.push({ codigo: codigo || null, descricao, unidade: unidade.slice(0, 10), quantidade, preco_unitario: preco })
  })
  return { ok, erros }
}

// ------------------------------------------------------------------ Financeiro
export interface ResumoFinanceiro {
  orcamento: number | null; contratado: number | null; planilha: number; medido: number; aReceber: number; recebido: number; comprometido: number; pago: number; aPagar: number
  vencidosPagar: number; vencidosReceber: number; saldoCaixa: number; margemPrevista: number | null; consumoOrcamento: number | null
  porCategoria: { categoria: string; previsto: number; pago: number }[]
}
export function resumoFinanceiro(o: { orcamento?: number | null; contratado?: number | null; itens: ContratoItem[]; medicoes: Medicao[]; lancamentos: Lancamento[]; hoje: string }): ResumoFinanceiro {
  const ativos = o.lancamentos.filter((l) => l.situacao !== 'cancelado' && !l.arquivado_em)
  const soma = (f: (l: Lancamento) => boolean, v: (l: Lancamento) => number = (l) => Number(l.valor)) => r2(ativos.filter(f).reduce((a, l) => a + v(l), 0))
  const pagar = (l: Lancamento) => l.natureza === 'pagar', receber = (l: Lancamento) => l.natureza === 'receber'
  const liq = (l: Lancamento) => l.situacao === 'liquidado'
  const comprometido = soma(pagar), pago = soma((l) => pagar(l) && liq(l), (l) => Number(l.valor_liquidado ?? l.valor))
  const recebido = soma((l) => receber(l) && liq(l), (l) => Number(l.valor_liquidado ?? l.valor))
  const medido = r2(o.medicoes.filter((m) => m.status === 'aprovada' || m.status === 'faturada').reduce((a, m) => a + Number(m.valor_bruto ?? 0), 0))
  const cats = new Map<string, { previsto: number; pago: number }>()
  for (const l of ativos.filter(pagar)) { const c = cats.get(l.categoria) ?? { previsto: 0, pago: 0 }; c.previsto = r2(c.previsto + Number(l.valor)); if (liq(l)) c.pago = r2(c.pago + Number(l.valor_liquidado ?? l.valor)); cats.set(l.categoria, c) }
  const contratado = o.contratado != null ? Number(o.contratado) : null, orcamento = o.orcamento != null ? Number(o.orcamento) : null
  return {
    orcamento, contratado, planilha: valorContrato(o.itens), medido, aReceber: soma((l) => receber(l) && !liq(l)), recebido, comprometido, pago, aPagar: soma((l) => pagar(l) && !liq(l)),
    vencidosPagar: soma((l) => pagar(l) && !liq(l) && !!l.vencimento && l.vencimento < o.hoje), vencidosReceber: soma((l) => receber(l) && !liq(l) && !!l.vencimento && l.vencimento < o.hoje),
    saldoCaixa: r2(recebido - pago), margemPrevista: contratado != null && orcamento != null && contratado > 0 ? Math.round(((contratado - orcamento) / contratado) * 1000) / 10 : null,
    consumoOrcamento: orcamento ? Math.round((comprometido / orcamento) * 1000) / 10 : null,
    porCategoria: [...cats.entries()].map(([categoria, v]) => ({ categoria, ...v })).sort((a, b) => b.previsto - a.previsto),
  }
}
