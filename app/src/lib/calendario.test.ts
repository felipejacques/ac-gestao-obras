import { describe, it, expect } from 'vitest'
import { gradeMes, itensDoDia, montarAgenda } from './calendario'
import type { Colaborador, CronogramaTarefa, Documento, EventoCalendario, OrdemServico } from './types'

const base = { arquivado_em: null, motivo_arquivamento: null, versao: 1, empresa_id: 'e' }
describe('calendário', () => {
  it('grade do mês cobre semanas completas de domingo a sábado', () => {
    const g = gradeMes(2027, 2)
    expect(g[0][0]).toBe('2027-01-31')
    expect(g.at(-1)![6]).toBe('2027-03-06')
    expect(g.every((s) => s.length === 7)).toBe(true)
  })
  it('junta eventos, feriados, prazos e vencimentos sem inventar itens', () => {
    const ev = { ...base, id: 'ev1', obra_id: 'o1', titulo: 'Reunião', tipo: 'reuniao', inicio: '2027-02-10T12:00:00.000Z', fim: null, dia_inteiro: false, local: null, descricao: null, visivel_cliente: false } as EventoCalendario
    const os = { ...base, id: 'os1', obra_id: 'o1', numero: 7, titulo: 'Concretar laje', data_prevista: '2027-02-03', prazo: '2027-02-05', status: 'aberta' } as unknown as OrdemServico
    const osCancel = { ...os, id: 'os2', status: 'cancelada' } as OrdemServico
    const marco = { ...base, id: 't1', obra_id: 'o1', tipo: 'marco', nome: 'Laje pronta', inicio: '2027-02-20', fim: '2027-02-20', percentual: 0 } as unknown as CronogramaTarefa
    const doc = { ...base, id: 'd1', obra_id: 'o1', titulo: 'Alvará', validade: '2027-02-01' } as unknown as Documento
    const col = { ...base, id: 'c1', nome: 'Carlos', ativo: true, qualificacoes: [{ nome: 'NR-35', validade: '2027-02-15' }, { nome: 'ASO' }] } as unknown as Colaborador
    const a = montarAgenda({ eventos: [ev], os: [os, osCancel], cronograma: [marco], documentos: [doc], colaboradores: [col] }, '2027-01-31', '2027-03-06', '2027-02-03')
    const ids = a.map((i) => i.id)
    expect(ids).toContain('ev-ev1')
    expect(ids).toContain('os-os1')
    expect(ids).not.toContain('os-os2')
    expect(a.find((i) => i.id === 'os-os1')!.data).toBe('2027-02-05')
    expect(a.find((i) => i.id === 'doc-d1')!.alerta).toBe(true)
    expect(a.find((i) => i.origem === 'qualificacao')!.titulo).toBe('Vence NR-35: Carlos')
    expect(a.filter((i) => i.origem === 'qualificacao')).toHaveLength(1)
    expect(ids).toContain('fer-2027-02-09') // carnaval
    expect(a.map((i) => i.data)).toEqual([...a.map((i) => i.data)].sort())
    expect(itensDoDia(a, '2027-02-20').map((i) => i.id)).toEqual(['cr-t1'])
  })
})
