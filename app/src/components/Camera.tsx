import { useEffect, useRef, useState } from 'react'
import { Camera as IconeCamera, RefreshCw, X } from 'lucide-react'
import { Alerta, Botao } from './ui'

/**
 * Câmera dentro do próprio app (getUserMedia). Não depende do app de câmera do aparelho,
 * que em alguns Android não abre a partir do navegador ou do app instalado.
 * Cada toque em "Capturar" entrega uma foto; dá para tirar várias seguidas.
 */
export function CameraApp({ aberta, aoFechar, aoCapturar, varias = true, alternativa }:
  { aberta: boolean; aoFechar: () => void; aoCapturar: (f: File) => void | Promise<void>; varias?: boolean
    /** abre o seletor do sistema (app de câmera ou arquivos) quando a câmera do app não funciona */
    alternativa?: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const fluxo = useRef<MediaStream | null>(null)
  const [frente, setFrente] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [pronta, setPronta] = useState(false)
  const [tiradas, setTiradas] = useState(0)
  const [flash, setFlash] = useState(false)

  useEffect(() => {
    if (!aberta) return
    let vivo = true
    setErro(null); setPronta(false)
    ;(async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setErro('Este navegador não permite usar a câmera dentro do app.'); return }
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: frente ? 'user' : { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false,
        })
        if (!vivo) { s.getTracks().forEach((t) => t.stop()); return }
        fluxo.current = s
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => undefined) }
        setPronta(true)
      } catch (e) {
        const nome = (e as DOMException)?.name
        setErro(nome === 'NotAllowedError' || nome === 'SecurityError'
          ? 'A câmera está bloqueada para o app. Libere em Configurações do Android > Apps > Chrome (ou A&C Gestão de Obras) > Permissões > Câmera, ou toque no cadeado da barra de endereço.'
          : nome === 'NotFoundError' ? 'Nenhuma câmera encontrada neste aparelho.' : 'Não foi possível abrir a câmera.')
      }
    })()
    return () => { vivo = false; fluxo.current?.getTracks().forEach((t) => t.stop()); fluxo.current = null }
  }, [aberta, frente])

  useEffect(() => { if (!aberta) setTiradas(0) }, [aberta])

  async function capturar() {
    const v = video.current
    if (!v || !v.videoWidth) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth; c.height = v.videoHeight
    c.getContext('2d')!.drawImage(v, 0, 0)
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.92))
    if (!blob) return
    setFlash(true); setTimeout(() => setFlash(false), 150)
    setTiradas((n) => n + 1)
    await aoCapturar(new File([blob], `foto-${new Date().toISOString().replace(/[:.]/g, '-')}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }))
    if (!varias) aoFechar()
  }

  if (!aberta) return null
  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-black" role="dialog" aria-modal="true" aria-label="Câmera">
      <div className="flex items-center justify-between p-3 text-white">
        <span className="text-sm">{tiradas > 0 ? `${tiradas} foto(s) tirada(s)` : 'Câmera'}</span>
        <button type="button" onClick={aoFechar} aria-label="Fechar câmera" className="rounded-full p-3 hover:bg-white/10"><X className="size-6" /></button>
      </div>
      <div className="relative flex-1 overflow-hidden">
        <video ref={video} playsInline muted className="size-full object-contain" />
        {flash && <div className="absolute inset-0 bg-white/70" />}
        {erro && <div className="absolute inset-x-3 top-3 grid gap-2">
          <Alerta tipo="erro">{erro}</Alerta>
          {alternativa && <Botao variante="secundario" onClick={() => { aoFechar(); alternativa() }}>Usar o app de câmera do aparelho</Botao>}
        </div>}
      </div>
      <div className="flex items-center justify-around p-5 pb-8">
        <button type="button" onClick={() => setFrente((f) => !f)} aria-label="Trocar câmera" className="rounded-full p-3 text-white hover:bg-white/10"><RefreshCw className="size-6" /></button>
        <button type="button" onClick={capturar} disabled={!pronta} aria-label="Capturar foto"
          className="flex size-20 items-center justify-center rounded-full border-4 border-white bg-[#C9A44C] text-black disabled:opacity-40"><IconeCamera className="size-8" /></button>
        <button type="button" onClick={aoFechar} className="min-w-12 rounded-lg px-3 py-2 text-sm font-semibold text-white hover:bg-white/10">{tiradas > 0 ? 'Concluir' : 'Cancelar'}</button>
      </div>
    </div>
  )
}
