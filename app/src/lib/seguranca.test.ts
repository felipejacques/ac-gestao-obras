import { describe, it, expect } from 'vitest'
import { fichaEpi, indicadoresSeguranca, nivelRisco, pendenciasApr, pendenciasInspecao, pendenciasPt, resumoInspecoes, situacaoEpi, situacaoPt } from './seguranca'
import type { Dds, EntregaEpi, Inspecao, PermissaoTrabalho } from './types'

const agora = new Date('2026-12-24T12:00:00-03:00')
const pt = (status: PermissaoTrabalho['status'], ini: string, fim: string) => ({ status, inicio: ini, fim, checklist: [{ item: 'Linha de vida', ok: true }], executantes: [{ nome: 'A' }] }) as unknown as PermissaoTrabalho

describe('segurança', () => {
  it('matriz de risco 3×3', () => {
    expect(nivelRisco({ probabilidade: 1, severidade: 2 }).nivel).toBe('baixo')
    expect(nivelRisco({ probabilidade: 3, severidade: 1 }).nivel).toBe('medio')
    expect(nivelRisco({ probabilidade: 2, severidade: 3 })).toEqual({ nivel: 'alto', rotulo: 'Alto', valor: 6 })
  })
  it('pendências da APR', () => {
    expect(pendenciasApr({ riscos: [] })).toEqual(['Inclua ao menos um risco'])
    expect(pendenciasApr({ riscos: [{ id: '1', etapa: '', perigo: 'Queda', risco: '', probabilidade: 2, severidade: 3, medidas: '' }] })).toEqual(['Risco 1: informe a medida de controle'])
  })
  it('situação da PT: liberada, agendada, vencida', () => {
    expect(situacaoPt(pt('liberada', '2026-12-24T07:00:00-03:00', '2026-12-24T17:00:00-03:00'), agora)).toBe('liberada')
    expect(situacaoPt(pt('liberada', '2026-12-24T13:00:00-03:00', '2026-12-24T17:00:00-03:00'), agora)).toBe('agendada')
    expect(situacaoPt(pt('liberada', '2026-12-24T07:00:00-03:00', '2026-12-24T11:00:00-03:00'), agora)).toBe('vencida')
    expect(pendenciasPt({ ...pt('solicitada', '2026-12-24T07:00:00-03:00', '2026-12-25T08:00:00-03:00'), checklist: [{ item: 'NR-35', ok: false }] }, agora)).toEqual(['Não conferido: NR-35', 'Janela maior que 24 h'])
  })
  it('EPI: troca vencida e ficha por colaborador', () => {
    const e = (id: string, col: string, data: string, troca: string | null, dev: string | null = null) => ({ id, colaborador_id: col, data_entrega: data, troca_prevista: troca, devolvido_em: dev }) as EntregaEpi
    expect(situacaoEpi(e('1', 'c', '2026-01-01', '2026-12-01'), '2026-12-24')).toBe('trocar')
    expect(situacaoEpi(e('1', 'c', '2026-01-01', '2026-12-01', '2026-06-01'), '2026-12-24')).toBe('devolvido')
    const f = fichaEpi([e('1', 'c', '2026-01-01', '2026-12-01'), e('2', 'c', '2026-12-01', null), e('3', 'x', '2026-12-01', null)], 'c', '2026-12-24')
    expect(f.entregas.map((x) => x.id)).toEqual(['2', '1'])
    expect(f.trocar.map((x) => x.id)).toEqual(['1'])
  })
  it('indicadores do mês', () => {
    const d = (data: string, n: number, status: Dds['status'] = 'realizado') => ({ data, status, participantes: Array.from({ length: n }, (_, k) => ({ nome: `P${k}` })) }) as Dds
    const r = indicadoresSeguranca({ dds: [d('2026-12-02', 5), d('2026-12-20', 3), d('2026-11-30', 9), d('2026-12-21', 4, 'rascunho')], pts: [pt('liberada', '2026-12-24T07:00:00-03:00', '2026-12-24T11:00:00-03:00'), pt('solicitada', '2026-12-24T07:00:00-03:00', '2026-12-24T18:00:00-03:00')], epis: [], aprs: [], hoje: '2026-12-24', agora })
    expect(r).toMatchObject({ ddsMes: 2, participacoesMes: 8, ptsVencidas: 1, ptsAguardando: 1, ptsAbertas: 0 })
  })
})

describe('qualidade', () => {
  it('índice de conformidade ignora "não se aplica" e inspeções em andamento', () => {
    const i = (status: Inspecao['status'], resultado: Inspecao['resultado'], itens: Inspecao['itens']) => ({ status, resultado, itens }) as Inspecao
    const r = resumoInspecoes([
      i('concluida', 'reprovada', [{ id: '1', criterio: 'a', resultado: 'conforme' }, { id: '2', criterio: 'b', resultado: 'nao_conforme' }, { id: '3', criterio: 'c', resultado: 'na' }]),
      i('concluida', 'aprovada', [{ id: '1', criterio: 'a', resultado: 'conforme' }, { id: '2', criterio: 'b', resultado: 'conforme' }]),
      i('em_andamento', null, [{ id: '1', criterio: 'a', resultado: 'nao_conforme' }]),
    ])
    expect(r).toEqual({ concluidas: 2, aprovadas: 1, reprovadas: 1, emAndamento: 1, indiceConformidade: 75 })
    expect(pendenciasInspecao({ itens: [{ id: '1', criterio: 'Prumo', resultado: null }] })).toEqual(['Sem avaliação: Prumo'])
  })
})
