// Formatação pt-BR: datas DD/MM/AAAA, moeda R$, números com vírgula.

const fmtMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const fmtNumero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const fmtMoedaCurta = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 })

export function moeda(v: number | string | null | undefined): string {
  if (v === null || v === undefined || v === '') return '—'
  const n = typeof v === 'string' ? Number(v) : v
  return Number.isFinite(n) ? fmtMoeda.format(n) : '—'
}

export function moedaCurta(v: number | null | undefined): string {
  if (v === null || v === undefined) return '—'
  return fmtMoedaCurta.format(v)
}

export function numero(v: number | string | null | undefined, casas?: number): string {
  if (v === null || v === undefined || v === '') return '—'
  const n = typeof v === 'string' ? Number(v) : v
  if (!Number.isFinite(n)) return '—'
  return casas === undefined ? fmtNumero.format(n) : n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
}

export function percentual(v: number | string | null | undefined): string {
  if (v === null || v === undefined || v === '') return '—'
  return `${numero(v, 1)}%`
}

/** Aceita 'AAAA-MM-DD' (data pura, sem fuso) ou ISO com hora. */
export function data(v: string | null | undefined): string {
  if (!v) return '—'
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}

export function dataHora(v: string | null | undefined): string {
  if (!v) return '—'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** Data de hoje em São Paulo no formato AAAA-MM-DD. */
export function hojeISO(): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  return p
}

/** Converte valor digitado em pt-BR ("1.234,56" ou "1234.56") para número. */
export function parseNumeroBR(s: string): number | null {
  const t = s.trim().replace(/\s|R\$/g, '')
  if (!t) return null
  const normal = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t
  const n = Number(normal)
  return Number.isFinite(n) ? n : null
}

export function diasEntre(inicio: string, fim: string): number {
  const a = Date.UTC(+inicio.slice(0, 4), +inicio.slice(5, 7) - 1, +inicio.slice(8, 10))
  const b = Date.UTC(+fim.slice(0, 4), +fim.slice(5, 7) - 1, +fim.slice(8, 10))
  return Math.round((b - a) / 86400000)
}

export function telefone(v: string | null | undefined): string {
  if (!v) return '—'
  const d = v.replace(/\D/g, '')
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return v
}
