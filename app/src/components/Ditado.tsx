import { useEffect, useRef, useState } from 'react'
import { Mic, Square } from 'lucide-react'
import clsx from 'clsx'
import { ditadoDisponivel, iniciarDitado } from '../lib/ditado'

/**
 * Botão de ditado por voz. O texto reconhecido é entregue já com pontuação e unidades padronizadas,
 * e entra no campo para revisão. Some quando o navegador não oferece reconhecimento de fala.
 */
export function BotaoDitado({ aoTexto, rotulo = 'Ditar' }: { aoTexto: (t: string) => void; rotulo?: string }) {
  const [ouvindo, setOuvindo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const parar = useRef<(() => void) | null>(null)
  const destino = useRef(aoTexto)
  destino.current = aoTexto
  useEffect(() => () => parar.current?.(), [])
  if (!ditadoDisponivel()) return null

  const alternar = () => {
    if (ouvindo) { parar.current?.(); return }
    setErro(null); setOuvindo(true)
    parar.current = iniciarDitado((t) => destino.current(t), setErro, () => { setOuvindo(false); parar.current = null })
  }
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      <button type="button" onClick={alternar} aria-pressed={ouvindo}
        className={clsx('inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium',
          ouvindo ? 'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-200' : 'border-borda hover:bg-superficie-2')}>
        {ouvindo ? <Square className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />}
        {ouvindo ? 'Parar ditado' : rotulo}
      </button>
      {ouvindo && <span className="text-xs text-suave" role="status">Ouvindo… fale “vírgula”, “ponto” ou “nova linha” para pontuar.</span>}
      {erro && <span className="text-xs font-medium text-rose-600" role="alert">{erro}</span>}
    </div>
  )
}
