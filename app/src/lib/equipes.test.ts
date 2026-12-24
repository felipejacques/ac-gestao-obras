import { describe, it, expect } from 'vitest'
import { calcularHoras, cpfValido, feriadosNacionais, pascoa, situacaoQualificacao } from './equipes'

describe('equipes e jornada', () => {
  it('horas como o servidor: intervalo, extras e virada da meia-noite', () => {
    expect(calcularHoras('07:00', '17:48', 60)).toEqual({ horas: 9.8, extras: 1.8 })
    expect(calcularHoras('22:00', '05:00', 30)).toEqual({ horas: 6.5, extras: 0 })
    expect(calcularHoras('06:00', '23:30', 0)).toBeNull()
    expect(calcularHoras(null, '17:00', 0)).toBeNull()
  })
  it('CPF', () => {
    expect(cpfValido('529.982.247-25')).toBe(true)
    expect(cpfValido('52998224724')).toBe(false)
    expect(cpfValido('11111111111')).toBe(false)
  })
  it('qualificação vencida, vencendo em 30 dias e válida', () => {
    expect(situacaoQualificacao({ nome: 'NR-35', validade: '2026-12-01' }, '2026-12-24').situacao).toBe('vencida')
    expect(situacaoQualificacao({ nome: 'NR-35', validade: '2027-01-20' }, '2026-12-24')).toEqual({ situacao: 'vencendo', dias: 27 })
    expect(situacaoQualificacao({ nome: 'NR-10', validade: '2027-06-30' }, '2026-12-24').situacao).toBe('valida')
    expect(situacaoQualificacao({ nome: 'Integração' }, '2026-12-24').situacao).toBe('sem_validade')
  })
  it('feriados móveis a partir da Páscoa', () => {
    expect(pascoa(2027)).toBe('2027-03-28')
    const f = feriadosNacionais(2027)
    expect(f.find((x) => x.nome === 'Sexta-feira Santa')!.data).toBe('2027-03-26')
    expect(f.find((x) => x.nome === 'Corpus Christi')!.data).toBe('2027-05-27')
    expect(f.find((x) => x.nome === 'Carnaval (terça)')!.data).toBe('2027-02-09')
    expect(f).toHaveLength(13)
  })
})
