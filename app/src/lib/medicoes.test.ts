import { describe, it, expect } from 'vitest'
import { unzipSync, strFromU8 } from 'fflate'
import { boletim, lerPlanilhaColada, medidoAcumulado, resumoFinanceiro, totaisMedicao } from './medicoes'
import { gerarXlsx } from './planilhaXlsx'
import type { ContratoItem, Lancamento, Medicao, MedicaoItem } from './types'

const item = (id: string, codigo: string, q: number, p: number) => ({ id, obra_id: 'o', codigo, descricao: id, unidade: 'm²', quantidade: q, preco_unitario: p, ordem: 0, arquivado_em: null }) as unknown as ContratoItem
const med = (id: string, status: Medicao['status'], ini: string, fim: string, bruto = 0) => ({ id, obra_id: 'o', status, periodo_inicio: ini, periodo_fim: fim, retencao_percentual: 5, valor_bruto: bruto }) as unknown as Medicao
const mi = (m: string, i: string, q: number) => ({ id: m + i, medicao_id: m, contrato_item_id: i, quantidade: q }) as unknown as MedicaoItem

describe('medições', () => {
  const itens = [item('b', '1.10', 500, 42), item('a', '1.2', 1000, 85.5)]
  const meds = [med('m1', 'faturada', '2026-11-01', '2026-11-30'), med('m2', 'rascunho', '2026-12-01', '2026-12-31'), med('mx', 'reprovada', '2026-10-01', '2026-10-31')]
  const mis = [mi('m1', 'a', 400), mi('m1', 'b', 100), mi('m2', 'a', 600), mi('mx', 'a', 999)]
  it('boletim com anterior, período, acumulado e saldo (ignora reprovada)', () => {
    const b = boletim(meds[1], itens, meds, mis)
    expect(b.map((l) => l.item.codigo)).toEqual(['1.2', '1.10'])
    expect(b[0]).toMatchObject({ anterior: 400, periodo: 600, acumulado: 1000, saldo: 0, valorPeriodo: 51300, percentual: 100 })
    expect(totaisMedicao(b, 5)).toEqual({ bruto: 51300, retencao: 2565, liquido: 48735, acumulado: 89700 })
    expect(medidoAcumulado('a', meds, mis, 'm2')).toBe(400)
  })
  it('lê planilha colada do Excel (tabulação, vírgula decimal e cabeçalho)', () => {
    const r = lerPlanilhaColada('Código\tDescrição\tUn\tQtd\tPreço\n1.1\tAlvenaria\tm²\t1.000,50\t85,50\n1.2;Contrapiso;m²;500;42\n1.3\tPintura\tm²\t1.000\t12.5\nlixo')
    expect(r.ok).toEqual([{ codigo: '1.1', descricao: 'Alvenaria', unidade: 'm²', quantidade: 1000.5, preco_unitario: 85.5 }, { codigo: '1.2', descricao: 'Contrapiso', unidade: 'm²', quantidade: 500, preco_unitario: 42 }, { codigo: '1.3', descricao: 'Pintura', unidade: 'm²', quantidade: 1000, preco_unitario: 12.5 }])
    expect(r.erros).toHaveLength(1)
  })
  it('gera xlsx válido com números e textos', () => {
    const b = gerarXlsx('Boletim 1', [['Item', 'Qtd'], ['Alvenaria & reboco <A>', 1000.5]])
    expect(b.type).toContain('spreadsheetml')
  })
  it('xlsx: conteúdo da aba', async () => {
    const b = gerarXlsx('Boletim', [['Item', 'Qtd'], ['A & B', 2]])
    const z = unzipSync(new Uint8Array(await b.arrayBuffer()))
    const s = strFromU8(z['xl/worksheets/sheet1.xml'])
    expect(s).toContain('A &amp; B')
    expect(s).toContain('<v>2</v>')
  })
})

describe('financeiro', () => {
  it('resumo: comprometido, pago, recebido, vencidos e margem', () => {
    const l = (natureza: Lancamento['natureza'], valor: number, situacao: Lancamento['situacao'], venc: string, categoria = 'material') => ({ natureza, valor, situacao, vencimento: venc, categoria, valor_liquidado: situacao === 'liquidado' ? valor : null, arquivado_em: null }) as unknown as Lancamento
    const r = resumoFinanceiro({ orcamento: 800000, contratado: 1000000, itens: [], medicoes: [med('m', 'faturada', '2026-11-01', '2026-11-30', 38400)], hoje: '2026-12-24',
      lancamentos: [l('pagar', 12000, 'liquidado', '2026-12-10', 'mao_de_obra'), l('pagar', 3200, 'aberto', '2026-12-01'), l('pagar', 999, 'cancelado', '2026-12-01'), l('receber', 36480, 'aberto', '2026-12-20'), l('receber', 1000, 'liquidado', '2026-12-01', 'medicao')] })
    expect(r).toMatchObject({ comprometido: 15200, pago: 12000, aPagar: 3200, vencidosPagar: 3200, recebido: 1000, aReceber: 36480, vencidosReceber: 36480, medido: 38400, saldoCaixa: -11000, margemPrevista: 20, consumoOrcamento: 1.9 })
    expect(r.porCategoria[0]).toEqual({ categoria: 'mao_de_obra', previsto: 12000, pago: 12000 })
  })
})
