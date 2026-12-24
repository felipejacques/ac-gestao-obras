import { useEffect, useRef, useState } from 'react'
import { Eraser } from 'lucide-react'

/** Área para assinar com o dedo, caneta ou mouse. Devolve PNG (data URL) ou null se vazia. */
export function AssinaturaPad({ aoMudar }: { aoMudar: (png: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const desenhando = useRef(false)
  const ultimo = useRef<{ x: number; y: number } | null>(null)
  const tracos = useRef(0)
  const [vazio, setVazio] = useState(true)

  useEffect(() => {
    const c = ref.current!
    const ajustar = () => {
      const r = c.getBoundingClientRect()
      c.width = 600; c.height = Math.round(600 * (r.height / Math.max(1, r.width)))
      const ctx = c.getContext('2d')!
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 2.6; ctx.strokeStyle = '#111'
      tracos.current = 0; setVazio(true); aoMudar(null)
    }
    ajustar()
    const ro = new ResizeObserver(() => { if (tracos.current === 0) ajustar() })
    ro.observe(c)
    return () => ro.disconnect()
  }, []) // eslint-disable-line

  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * ref.current!.width, y: ((e.clientY - r.top) / r.height) * ref.current!.height }
  }
  const inicio = (e: React.PointerEvent) => {
    e.preventDefault()
    ref.current!.setPointerCapture(e.pointerId)
    desenhando.current = true
    ultimo.current = pos(e)
    const ctx = ref.current!.getContext('2d')!
    ctx.beginPath(); ctx.arc(ultimo.current.x, ultimo.current.y, 1.2, 0, Math.PI * 2); ctx.fillStyle = '#111'; ctx.fill()
  }
  const mover = (e: React.PointerEvent) => {
    if (!desenhando.current || !ultimo.current) return
    const p = pos(e)
    const ctx = ref.current!.getContext('2d')!
    ctx.beginPath(); ctx.moveTo(ultimo.current.x, ultimo.current.y); ctx.lineTo(p.x, p.y); ctx.stroke()
    ultimo.current = p
  }
  const fim = () => {
    if (!desenhando.current) return
    desenhando.current = false
    tracos.current++
    setVazio(false)
    aoMudar(ref.current!.toDataURL('image/png'))
  }
  const limpar = () => {
    const c = ref.current!
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
    tracos.current = 0; setVazio(true); aoMudar(null)
  }

  return (
    <div>
      <div className="relative">
        <canvas ref={ref} aria-label="Área de assinatura" role="img"
          className="h-40 w-full touch-none rounded-lg border-2 border-dashed border-borda bg-white"
          onPointerDown={inicio} onPointerMove={mover} onPointerUp={fim} onPointerCancel={fim} onPointerLeave={fim} />
        {vazio && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-stone-400">Assine aqui</span>}
        <span className="pointer-events-none absolute inset-x-6 bottom-8 border-b border-stone-300" />
      </div>
      <button type="button" onClick={limpar} className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm text-suave hover:text-texto"><Eraser className="size-4" />Limpar</button>
    </div>
  )
}
