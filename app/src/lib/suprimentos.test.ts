import { describe, it, expect } from 'vitest'
import { calcularSaldos, estornavel, melhorCotacao, previsaoManutencao, recebimentoPedido, saldoDe, totalPedido } from './suprimentos'
import type { Equipamento, MovimentoEstoque, PedidoCompra } from './types'

const mov = (id: string, tipo: MovimentoEstoque['tipo'], q: number, extra: Partial<MovimentoEstoque> = {}) =>
  ({ id, empresa_id: 'e', obra_id: 'o1', material_id: 'm1', tipo, quantidade: q, data: '2026-12-20', valor_unitario: null, obra_destino_id: null, pedido_id: null, pedido_item: null,
     solicitacao_id: null, os_id: null, rdo_id: null, origem_id: null, documento: null, aplicacao: null, justificativa: null, ...extra }) as MovimentoEstoque

describe('estoque', () => {
  it('saldo com entradas, saídas, estorno e custo médio', () => {
    const movs = [mov('a', 'entrada', 100, { valor_unitario: 38 }), mov('b', 'entrada', 50, { valor_unitario: 41 }), mov('c', 'saida', 30), mov('d', 'transferencia_saida', 20),
      mov('e', 'estorno', 20, { origem_id: 'd' }), mov('f', 'ajuste_saida', 2.5)]
    const s = calcularSaldos(movs)
    expect(saldoDe(s, 'o1', 'm1')).toBe(117.5)
    expect(s.get('o1|m1')!.custoMedio).toBe(39)
    expect(estornavel(movs[3], movs)).toBe(false)
    expect(estornavel(movs[2], movs)).toBe(true)
    expect(estornavel(movs[4], movs)).toBe(false)
  })
  it('usa o sinal do servidor quando presente', () => {
    expect(saldoDe(calcularSaldos([mov('x', 'estorno', 5, { sinal: 1 })]), 'o1', 'm1')).toBe(5)
  })
})

describe('compras', () => {
  const p = { id: 'p', obra_id: 'o1', frete: 120, itens: [{ id: 'i1', descricao: 'Cimento', quantidade: 40, valor_unitario: 39.9 }, { id: 'i2', descricao: 'Areia', quantidade: 6, valor_unitario: 150 }] } as unknown as PedidoCompra
  it('total com frete', () => expect(totalPedido(p.itens, p.frete)).toBe(2616))
  it('recebimento parcial por item', () => {
    const r = recebimentoPedido(p, [mov('r1', 'entrada', 25, { pedido_id: 'p', pedido_item: 'i1' }), mov('r2', 'entrada', 6, { pedido_id: 'p', pedido_item: 'i2' })])
    expect(r.map((x) => x.pendente)).toEqual([15, 0])
  })
  it('melhor cotação', () => {
    expect(melhorCotacao([{ valor_total: 1810, prazo_dias: 2 }, { valor_total: 1716, prazo_dias: 5 }, { valor_total: 1716, prazo_dias: 3 }, { valor_total: 0 }])).toEqual({ valor_total: 1716, prazo_dias: 3 })
  })
})

describe('manutenção', () => {
  it('vence pelo que chegar primeiro: data ou horímetro', () => {
    const e = { leitura_atual: 1700, plano_manutencao: [
      { descricao: 'Óleo', intervalo_leitura: 250, ultima_leitura: 1465 },
      { descricao: 'Revisão', intervalo_dias: 180, ultima_data: '2026-06-01' },
      { descricao: 'Filtro', intervalo_leitura: 500, ultima_leitura: 1465, intervalo_dias: 365, ultima_data: '2026-12-01' },
      { descricao: 'Pneus', intervalo_dias: 90 },
    ] } as unknown as Equipamento
    const p = previsaoManutencao(e, '2026-12-24')
    expect(p.map((x) => x.situacao)).toEqual(['proxima', 'vencida', 'em_dia', 'sem_registro'])
    expect(p[0].leituraRestante).toBe(15)
    expect(p[1].proximaData).toBe('2026-11-28')
  })
})

describe('integração com OS/RDO', () => {
  it('casa só nome e unidade iguais (sem adivinhar)', async () => {
    const { casarComCatalogo } = await import('./suprimentos')
    const cat = [{ id: 'm1', nome: 'Cimento CP II 50 kg', unidade: 'sc', ativo: true, arquivado_em: null }, { id: 'm2', nome: 'Areia média', unidade: 'm³', ativo: true, arquivado_em: null }] as never
    const r = casarComCatalogo([{ descricao: 'cimento cp ii  50 KG', quantidade: 10, unidade: 'sc' }, { descricao: 'Areia media', quantidade: 2, unidade: 'kg' }, { descricao: 'Brita 1', quantidade: 3 }], cat)
    expect(r.map((x) => x.material?.id ?? null)).toEqual(['m1', null, null])
  })
})
