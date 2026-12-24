import { useMemo, useState } from 'react'
import { data } from '../lib/format'
import { STATUS_RDO, type Rdo, type StatusRdo } from '../lib/types'

/**
 * Indicadores de RDO calculados só com os RDOs que estão no aparelho (nada é estimado).
 * Cor única (dourado da marca, em tom validado para contraste ≥ 3:1 no claro e no escuro);
 * os números ficam sempre escritos, a cor só reforça.
 */
const COR = 'fill-[#A47A1A] dark:fill-[#BE9636]'
const FUNDO_BARRA = 'bg-[#A47A1A] dark:bg-[#BE9636]'

function diasAtras(n: number): string[] {
  const hoje = new Date()
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - (n - 1 - i))
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
}

export function GraficosRdo({ rdos, dias = 30 }: { rdos: Rdo[]; dias?: number }) {
  const validos = useMemo(() => rdos.filter((r) => !r.substituido_por), [rdos])
  const porStatus = useMemo(() => (Object.keys(STATUS_RDO) as StatusRdo[])
    .map((s) => ({ s, n: validos.filter((r) => r.status === s).length })).filter((x) => x.n > 0), [validos])
  const porDia = useMemo(() => {
    const cont = new Map<string, number>()
    for (const r of validos) cont.set(r.data, (cont.get(r.data) ?? 0) + 1)
    return diasAtras(dias).map((d) => ({ d, n: cont.get(d) ?? 0 }))
  }, [validos, dias])
  const [foco, setFoco] = useState<number | null>(null)

  if (!validos.length) return <p className="text-sm text-suave">Os gráficos aparecem quando houver RDOs nesta obra.</p>
  const maxStatus = Math.max(...porStatus.map((x) => x.n))
  const maxDia = Math.max(1, ...porDia.map((x) => x.n))
  const noPeriodo = porDia.reduce((s, x) => s + x.n, 0)
  const comRdo = porDia.filter((x) => x.n > 0).length
  // colunas: 30 faixas num viewBox de 300; barra de até 8 (≤ 24 px na tela) e ponta arredondada
  const L = 300, A = 90, faixa = L / porDia.length, larg = Math.min(8, faixa - 2)
  const f = foco !== null ? porDia[foco] : null

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section aria-labelledby="g-status">
        <h3 id="g-status" className="mb-2 text-sm font-semibold">RDOs por situação <span className="font-normal text-suave">({validos.length} no total)</span></h3>
        <ul className="grid gap-2">
          {porStatus.map(({ s, n }) => (
            <li key={s} className="grid grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-x-2 text-sm" title={`${STATUS_RDO[s].rotulo}: ${n}`}>
              <span className="truncate">{STATUS_RDO[s].rotulo}</span>
              <span className="text-right font-semibold tabular-nums">{n}</span>
              <span className="col-span-2 mt-0.5 h-2 rounded-r bg-superficie-2">
                <span className={`block h-2 rounded-r ${FUNDO_BARRA}`} style={{ width: `${(100 * n) / maxStatus}%` }} />
              </span>
            </li>))}
        </ul>
      </section>

      <section aria-labelledby="g-dia">
        <h3 id="g-dia" className="mb-1 text-sm font-semibold">RDOs por dia <span className="font-normal text-suave">(últimos {dias} dias: {noPeriodo} RDO(s) em {comRdo} dia(s))</span></h3>
        <p className="mb-1 h-4 text-xs text-suave" aria-live="polite">{f ? `${data(f.d)}: ${f.n} RDO(s)` : 'Toque numa coluna para ver o dia.'}</p>
        <svg viewBox={`0 0 ${L} ${A + 14}`} className="w-full" role="img" aria-label={`RDOs por dia nos últimos ${dias} dias, máximo de ${maxDia} por dia`}
          onMouseLeave={() => setFoco(null)}>
          <line x1="0" x2={L} y1={A} y2={A} className="stroke-borda" strokeWidth="1" />
          <text x={L} y={8} textAnchor="end" className="fill-suave text-[7px]">máx. {maxDia}</text>
          {porDia.map((x, i) => {
            const h = x.n ? Math.max(3, (A - 12) * (x.n / maxDia)) : 0, cx = i * faixa + faixa / 2, y = A - h, r = Math.min(2, larg / 2, h)
            return (
              <g key={x.d} onMouseEnter={() => setFoco(i)} onClick={() => setFoco(i)} onFocus={() => setFoco(i)} tabIndex={0}
                aria-label={`${data(x.d)}: ${x.n} RDO(s)`} className="cursor-pointer outline-none">
                <rect x={i * faixa} y="0" width={faixa} height={A} fill="transparent" />
                {h > 0 && <path className={`${COR} ${foco === i ? 'opacity-100' : foco !== null ? 'opacity-60' : ''}`}
                  d={`M${cx - larg / 2},${A} V${y + r} Q${cx - larg / 2},${y} ${cx - larg / 2 + r},${y} H${cx + larg / 2 - r} Q${cx + larg / 2},${y} ${cx + larg / 2},${y + r} V${A} Z`} />}
                {foco === i && <rect x={i * faixa} y="0" width={faixa} height={A} className="fill-texto/5" />}
              </g>)
          })}
          <text x="0" y={A + 11} className="fill-suave text-[7px]">{data(porDia[0].d)}</text>
          <text x={L} y={A + 11} textAnchor="end" className="fill-suave text-[7px]">{data(porDia[porDia.length - 1].d)}</text>
        </svg>
      </section>

      <details className="text-sm md:col-span-2">
        <summary className="cursor-pointer text-suave">Ver em tabela</summary>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          <table className="w-full text-left"><thead><tr className="text-suave"><th className="font-normal">Situação</th><th className="text-right font-normal">RDOs</th></tr></thead>
            <tbody>{porStatus.map(({ s, n }) => <tr key={s}><td>{STATUS_RDO[s].rotulo}</td><td className="text-right tabular-nums">{n}</td></tr>)}</tbody></table>
          <table className="w-full text-left"><thead><tr className="text-suave"><th className="font-normal">Dia</th><th className="text-right font-normal">RDOs</th></tr></thead>
            <tbody>{porDia.filter((x) => x.n > 0).reverse().map((x) => <tr key={x.d}><td>{data(x.d)}</td><td className="text-right tabular-nums">{x.n}</td></tr>)}</tbody></table>
        </div>
      </details>
    </div>
  )
}
