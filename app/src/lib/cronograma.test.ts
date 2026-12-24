import { describe, it, expect } from 'vitest'
import { arvoreEap, calcularCpm, consolidarGrupos, curvaS, duracao, indicadoresCronograma, previstoNaData, reprogramar } from './cronograma'
import type { CronogramaTarefa } from './types'

let n = 0
const t = (p: Partial<CronogramaTarefa>): CronogramaTarefa => ({
  id: p.id ?? `t${++n}`, empresa_id: 'e', obra_id: 'o', parent_id: null, ordem: 1, tipo: 'tarefa', nome: p.id ?? 'x', descricao: null,
  inicio: null, fim: null, peso: 1, percentual: 0, responsavel_id: null, predecessoras: [], arquivado_em: null, motivo_arquivamento: null, versao: 1, ...p,
})
const ti = (id: string, defasagem = 0) => ({ id, tipo: 'TI' as const, defasagem })

describe('cronograma', () => {
  it('EAP numerada na ordem da árvore e arquivados de fora', () => {
    const l = arvoreEap([
      t({ id: 'g2', tipo: 'grupo', ordem: 2 }), t({ id: 'g1', tipo: 'grupo', ordem: 1 }),
      t({ id: 'a', parent_id: 'g1', ordem: 2 }), t({ id: 'b', parent_id: 'g1', ordem: 1 }), t({ id: 'c', parent_id: 'g2' }),
      t({ id: 'z', parent_id: 'g1', ordem: 3, arquivado_em: '2026-12-01' }),
    ])
    expect(l.map((x) => `${x.codigo}:${x.item.id}`)).toEqual(['1:g1', '1.1:b', '1.2:a', '2:g2', '2.1:c'])
    expect(l[0].filhos).toBe(2)
  })

  it('grupo consolida datas, peso e avanço ponderado (inclusive subgrupos)', () => {
    const c = consolidarGrupos([
      t({ id: 'g', tipo: 'grupo' }), t({ id: 'sg', tipo: 'grupo', parent_id: 'g' }),
      t({ id: 'a', parent_id: 'g', inicio: '2027-01-04', fim: '2027-01-08', peso: 1, percentual: 100 }),
      t({ id: 'b', parent_id: 'sg', inicio: '2027-01-11', fim: '2027-01-20', peso: 3, percentual: 20 }),
    ])
    expect(c.get('g')).toEqual({ inicio: '2027-01-04', fim: '2027-01-20', peso: 4, percentual: 40 })
  })

  it('caminho crítico: término→início, início→início com defasagem, folga do ramo paralelo', () => {
    const itens = [
      t({ id: 'esc', inicio: '2027-01-04', fim: '2027-01-08' }),                              // 5 dias
      t({ id: 'sap', inicio: '2027-01-01', fim: '2027-01-10', predecessoras: [ti('esc')] }),  // 10 dias, depois da escavação
      t({ id: 'rede', inicio: '2027-01-04', fim: '2027-01-06', predecessoras: [{ id: 'esc', tipo: 'II', defasagem: 2 }] }), // 3 dias
      t({ id: 'fim', tipo: 'marco', inicio: '2027-01-30', fim: '2027-01-30', predecessoras: [ti('sap'), ti('rede')] }),
    ]
    const c = calcularCpm(itens)
    expect(c.get('sap')).toMatchObject({ inicio: '2027-01-09', fim: '2027-01-18', critica: true })
    expect(c.get('rede')).toMatchObject({ inicio: '2027-01-06', fim: '2027-01-08', critica: false, folga: 10 })
    expect(c.get('fim')).toMatchObject({ inicio: '2027-01-19', critica: true })
    expect(c.get('esc')!.critica).toBe(true)
    expect(reprogramar(itens).map((r) => r.id).sort()).toEqual(['fim', 'rede', 'sap'])
  })

  it('duração em dias corridos e avanço previsto linear', () => {
    expect(duracao({ tipo: 'tarefa', inicio: '2027-01-01', fim: '2027-01-10' })).toBe(10)
    expect(duracao({ tipo: 'marco', inicio: '2027-01-01', fim: '2027-01-01' })).toBe(0)
    expect(previstoNaData('2027-01-01', '2027-01-10', 'tarefa', '2027-01-05')).toBe(50)
    expect(previstoNaData('2027-01-01', '2027-01-10', 'tarefa', '2026-12-31')).toBe(0)
    expect(previstoNaData('2027-01-01', '2027-01-01', 'marco', '2027-01-01')).toBe(100)
  })

  it('curva S: previsto, linha de base e realizado pelo histórico', () => {
    const itens = [
      t({ id: 'a', inicio: '2027-01-01', fim: '2027-01-10', peso: 1, percentual: 60, linha_base_inicio: '2027-01-01', linha_base_fim: '2027-01-10', linha_base_peso: 1,
        historico_avanco: [{ data: '2027-01-03', pct: 20 }, { data: '2027-01-08', pct: 60 }] }),
      t({ id: 'b', inicio: '2027-01-11', fim: '2027-01-20', peso: 1, percentual: 0, linha_base_inicio: '2027-01-06', linha_base_fim: '2027-01-15', linha_base_peso: 1 }),
    ]
    const c = curvaS(itens, '2027-01-08')
    expect(c[0]).toEqual({ data: '2027-01-01', previsto: 5, linhaBase: 5, realizado: 0 })
    const hoje = c.find((p) => p.data === '2027-01-08')!
    expect(hoje).toMatchObject({ previsto: 40, realizado: 30, linhaBase: 55 })
    const ultimo = c[c.length - 1]
    expect(ultimo).toMatchObject({ data: '2027-01-20', previsto: 100, realizado: null })
  })

  it('indicadores: desvio, atrasadas e término', () => {
    const i = indicadoresCronograma([
      t({ id: 'a', inicio: '2027-01-01', fim: '2027-01-10', percentual: 50 }),
      t({ id: 'b', inicio: '2027-01-11', fim: '2027-01-20', percentual: 0, linha_base_fim: '2027-01-18' }),
      t({ id: 'c' }),
    ], '2027-01-15')
    expect(i).toMatchObject({ previstoHoje: 75, realizado: 25, desvio: -50, atrasadas: 1, termino: '2027-01-20', terminoBase: '2027-01-18', semDatas: 1 })
  })
})

import { criaCiclo, descendentes } from './cronograma'
describe('cronograma: validações da tela', () => {
  it('detecta dependência circular indireta', () => {
    const itens = [t({ id: 'a' }), t({ id: 'b', predecessoras: [ti('a')] }), t({ id: 'c', predecessoras: [ti('b')] })]
    expect(criaCiclo(itens, 'a', [{ id: 'c' }])).toBe(true)
    expect(criaCiclo(itens, 'c', [{ id: 'a' }])).toBe(false)
  })
  it('descendentes de um grupo', () => {
    const itens = [t({ id: 'g', tipo: 'grupo' }), t({ id: 'sg', tipo: 'grupo', parent_id: 'g' }), t({ id: 'x', parent_id: 'sg' }), t({ id: 'y' })]
    expect([...descendentes(itens, 'g')].sort()).toEqual(['g', 'sg', 'x'])
  })
})
