import { describe, expect, it } from 'vitest'
import { grupoDoDia, maisRecente, naoLidas, novasParaAvisar, ordenarNotificacoes } from './notificacoes'
import type { Notificacao } from './types'

const n = (id: string, criado: string, lida: string | null = null) => ({ id, titulo: id, criado_em: criado, lida_em: lida }) as Notificacao

describe('notificações', () => {
  const lista = [n('a', '2026-12-20T10:00:00Z', '2026-12-20T11:00:00Z'), n('b', '2026-12-21T10:00:00Z'), n('c', '2026-12-22T10:00:00Z')]
  it('conta e ordena com as não lidas primeiro', () => {
    expect(naoLidas(lista)).toBe(2)
    expect(ordenarNotificacoes(lista).map((x) => x.id)).toEqual(['c', 'b', 'a'])
  })
  it('avisa só o que chegou depois do último aviso e não foi lido', () => {
    expect(novasParaAvisar(lista, '2026-12-21T10:00:00Z').map((x) => x.id)).toEqual(['c'])
    expect(novasParaAvisar(lista, null).map((x) => x.id)).toEqual(['c', 'b'])
    expect(maisRecente(lista)).toBe('2026-12-22T10:00:00.000Z')
    expect(maisRecente([])).toBeNull()
  })
  it('agrupa por dia', () => {
    const agora = new Date(2026, 11, 24, 15)
    expect(grupoDoDia(new Date(2026, 11, 24, 8).toISOString(), agora)).toBe('Hoje')
    expect(grupoDoDia(new Date(2026, 11, 23, 23).toISOString(), agora)).toBe('Ontem')
    expect(grupoDoDia(new Date(2026, 11, 1, 9).toISOString(), agora)).toBe('01/12/2026')
  })
})
