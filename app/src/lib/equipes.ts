// Regras de tela de equipes, jornada e calendário (o servidor confere as mesmas regras).
import type { Colaborador, Qualificacao } from './types'
import { paraDia, deDia } from './cronograma'

/** Horas trabalhadas como o servidor calcula: saída − entrada (com virada da meia-noite) − intervalo; extras acima de 8 h. */
export function calcularHoras(entrada: string | null, saida: string | null, intervaloMin: number): { horas: number; extras: number } | null {
  if (!entrada || !saida) return null
  const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
  let total = min(saida) - min(entrada)
  if (total <= 0) total += 1440
  total -= intervaloMin || 0
  if (total <= 0 || total > 16 * 60) return null
  return { horas: Math.round((total / 60) * 100) / 100, extras: Math.max(0, Math.round(((total - 480) / 60) * 100) / 100) }
}

export function cpfValido(cpf: string): boolean {
  const d = cpf.replace(/\D/g, '')
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const dv = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r }
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10])
}
export const formatarCpf = (c: string | null) => (c && c.length === 11 ? `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}` : c ?? '')

export type SituacaoQualificacao = 'vencida' | 'vencendo' | 'valida' | 'sem_validade'
/** Vencendo = até 30 dias */
export function situacaoQualificacao(q: Qualificacao, hoje: string): { situacao: SituacaoQualificacao; dias: number | null } {
  if (!q.validade) return { situacao: 'sem_validade', dias: null }
  const dias = paraDia(q.validade) - paraDia(hoje)
  return { situacao: dias < 0 ? 'vencida' : dias <= 30 ? 'vencendo' : 'valida', dias }
}
export function pendenciasQualificacao(c: Colaborador, hoje: string) {
  return c.qualificacoes.map((q) => ({ q, ...situacaoQualificacao(q, hoje) })).filter((x) => x.situacao === 'vencida' || x.situacao === 'vencendo')
}

// ------------------------------------------------------------------ Feriados nacionais
/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher) */
export function pascoa(ano: number): string {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}
/** Feriados nacionais (Lei 662/1949, 6.802/1980, 14.759/2023) e pontos facultativos móveis mais usados na construção */
export function feriadosNacionais(ano: number): { data: string; nome: string; facultativo?: boolean }[] {
  const p = paraDia(pascoa(ano)), f = (n: number) => deDia(p + n)
  return [
    { data: `${ano}-01-01`, nome: 'Confraternização Universal' },
    { data: f(-48), nome: 'Carnaval (segunda)', facultativo: true },
    { data: f(-47), nome: 'Carnaval (terça)', facultativo: true },
    { data: f(-2), nome: 'Sexta-feira Santa' },
    { data: `${ano}-04-21`, nome: 'Tiradentes' },
    { data: `${ano}-05-01`, nome: 'Dia do Trabalho' },
    { data: f(60), nome: 'Corpus Christi', facultativo: true },
    { data: `${ano}-09-07`, nome: 'Independência do Brasil' },
    { data: `${ano}-10-12`, nome: 'Nossa Senhora Aparecida' },
    { data: `${ano}-11-02`, nome: 'Finados' },
    { data: `${ano}-11-15`, nome: 'Proclamação da República' },
    { data: `${ano}-11-20`, nome: 'Dia Nacional de Zumbi e da Consciência Negra' },
    { data: `${ano}-12-25`, nome: 'Natal' },
  ].sort((a, b) => a.data.localeCompare(b.data))
}
