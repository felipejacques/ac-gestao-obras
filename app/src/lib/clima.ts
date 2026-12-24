// Clima do dia a partir da Open-Meteo (dados abertos, sem chave de acesso).
// O tempo de cada período vem dos códigos WMO horários; a condição de trabalho
// (praticável/impraticável) é sempre decidida por quem preenche o RDO.

import type { ClimaRdo, PeriodoClima, Tempo } from './types'

export interface HorarioOpenMeteo {
  time: string[]
  weather_code: (number | null)[]
  temperature_2m: (number | null)[]
  precipitation: (number | null)[]
}

/** Código WMO → categoria do RDO */
export function tempoDoCodigo(c: number): Tempo {
  if (c >= 95) return 'tempestade'
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || (c >= 71 && c <= 77) || c === 85 || c === 86) return 'chuvoso'
  if (c === 45 || c === 48) return 'neblina'
  if (c === 3) return 'nublado'
  if (c === 2) return 'parcialmente_nublado'
  return 'ensolarado'
}

const GRAVIDADE: Tempo[] = ['ensolarado', 'parcialmente_nublado', 'nublado', 'neblina', 'chuvoso', 'tempestade']

/** Resume as horas do dia em manhã (6–12h), tarde (12–18h) e noite (18–24h), pelo pior tempo de cada período. */
export function resumirDia(h: HorarioOpenMeteo, dia: string): Omit<ClimaRdo, 'fonte' | 'obtido_em'> | null {
  const periodos: Record<'manha' | 'tarde' | 'noite', Tempo | null> = { manha: null, tarde: null, noite: null }
  const temps: number[] = []
  let chuva = 0
  let horas = 0
  h.time.forEach((t, i) => {
    if (!t.startsWith(dia)) return
    const hora = Number(t.slice(11, 13))
    const cod = h.weather_code[i]
    const temp = h.temperature_2m[i]
    const prec = h.precipitation[i]
    if (temp !== null && temp !== undefined) temps.push(temp)
    if (prec !== null && prec !== undefined) chuva += prec
    if (cod === null || cod === undefined) return
    horas++
    const p = hora >= 6 && hora < 12 ? 'manha' : hora >= 12 && hora < 18 ? 'tarde' : hora >= 18 ? 'noite' : null
    if (!p) return
    const tempo = tempoDoCodigo(cod)
    const atual = periodos[p]
    if (!atual || GRAVIDADE.indexOf(tempo) > GRAVIDADE.indexOf(atual)) periodos[p] = tempo
  })
  if (horas === 0) return null
  const per = (t: Tempo | null): PeriodoClima => ({ tempo: t, condicao: null })
  return {
    manha: per(periodos.manha), tarde: per(periodos.tarde), noite: per(periodos.noite),
    temp_min: temps.length ? Math.round(Math.min(...temps) * 10) / 10 : null,
    temp_max: temps.length ? Math.round(Math.max(...temps) * 10) / 10 : null,
    precipitacao_mm: Math.round(chuva * 10) / 10,
  }
}

/**
 * Busca o clima da data na localização da obra. Datas até ~90 dias atrás ou até 14 dias à frente
 * usam a previsão; datas mais antigas, o histórico. Retorna null quando não há dado para a data.
 */
export async function buscarClima(lat: number, lon: number, dia: string, sinal?: AbortSignal): Promise<ClimaRdo | null> {
  const diffDias = Math.round((Date.parse(dia) - Date.now()) / 86_400_000)
  if (diffDias > 15) return null
  const base = diffDias < -85 ? 'https://archive-api.open-meteo.com/v1/archive' : 'https://api.open-meteo.com/v1/forecast'
  const q = new URLSearchParams({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    hourly: 'weather_code,temperature_2m,precipitation',
    timezone: 'America/Sao_Paulo', start_date: dia, end_date: dia,
  })
  const r = await fetch(`${base}?${q}`, { signal: sinal })
  if (!r.ok) throw new Error(`Serviço de clima indisponível (${r.status})`)
  const j = await r.json() as { hourly?: HorarioOpenMeteo }
  if (!j.hourly) return null
  const resumo = resumirDia(j.hourly, dia)
  if (!resumo) return null
  return { ...resumo, fonte: 'open-meteo', obtido_em: new Date().toISOString() }
}
