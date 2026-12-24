import { useEffect, useRef, useState } from 'react'
import { Camera as IconeCamera, RefreshCw, Square, Video as IconeVideo, X } from 'lucide-react'
import { Alerta, Botao } from './ui'

/**
 * Câmera dentro do próprio app (getUserMedia). Não depende do app de câmera do aparelho,
 * que em alguns Android não abre a partir do navegador ou do app instalado.
 * Cada toque em "Capturar" entrega uma foto; dá para tirar várias seguidas.
 * Com `comVideo`, grava vídeo (MediaRecorder) em qualidade média, até DURACAO_MAX segundos,
 * para caber no limite de envio.
 */
export const DURACAO_MAX = 90
const TAXA_VIDEO = 1_400_000 // ~10,5 MB por minuto

function formatoVideo(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  return ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
}

export function CameraApp({ aberta, aoFechar, aoCapturar, varias = true, alternativa, comVideo }:
  { aberta: boolean; aoFechar: () => void; aoCapturar: (f: File) => void | Promise<void>; varias?: boolean; comVideo?: boolean
    /** abre o seletor do sistema (app de câmera ou arquivos) quando a câmera do app não funciona */
    alternativa?: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const fluxo = useRef<MediaStream | null>(null)
  const [frente, setFrente] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [pronta, setPronta] = useState(false)
  const [tiradas, setTiradas] = useState(0)
  const [flash, setFlash] = useState(false)
  const [modo, setModo] = useState<'foto' | 'video'>('foto')
  const [gravando, setGravando] = useState(false)
  const [segundos, setSegundos] = useState(0)
  const gravador = useRef<MediaRecorder | null>(null)
  const relogio = useRef<number | null>(null)

  useEffect(() => {
    if (!aberta) return
    let vivo = true
    setErro(null); setPronta(false)
    ;(async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setErro('Este navegador não permite usar a câmera dentro do app.'); return }
      try {
        const restr = modo === 'video'
          ? { facingMode: frente ? 'user' : { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: frente ? 'user' : { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }
        // no vídeo pede o microfone; se for negado, grava sem som
        const s = modo === 'video'
          ? await navigator.mediaDevices.getUserMedia({ video: restr, audio: true }).catch(() => navigator.mediaDevices.getUserMedia({ video: restr, audio: false }))
          : await navigator.mediaDevices.getUserMedia({ video: restr, audio: false })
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
    return () => { vivo = false; pararGravacao(); fluxo.current?.getTracks().forEach((t) => t.stop()); fluxo.current = null }
  }, [aberta, frente, modo])

  useEffect(() => { if (!aberta) { setTiradas(0); setModo('foto') } }, [aberta])

  function pararGravacao() {
    if (relogio.current) { clearInterval(relogio.current); relogio.current = null }
    if (gravador.current && gravador.current.state !== 'inactive') gravador.current.stop()
  }

  function gravar() {
    if (gravando) { pararGravacao(); return }
    const s = fluxo.current, tipo = formatoVideo()
    if (!s || !tipo) { setErro('Este aparelho não permite gravar vídeo dentro do app. Use a galeria.'); return }
    const partes: Blob[] = []
    const g = new MediaRecorder(s, { mimeType: tipo, videoBitsPerSecond: TAXA_VIDEO, audioBitsPerSecond: 64_000 })
    g.ondataavailable = (e) => { if (e.data.size) partes.push(e.data) }
    g.onstop = async () => {
      setGravando(false); setSegundos(0); gravador.current = null
      if (!partes.length) return
      const mime = tipo.split(';')[0], ext = mime === 'video/mp4' ? 'mp4' : 'webm'
      const blob = new Blob(partes, { type: mime })
      setTiradas((n) => n + 1)
      await aoCapturar(new File([blob], `video-${new Date().toISOString().replace(/[:.]/g, '-')}.${ext}`, { type: mime, lastModified: Date.now() }))
      if (!varias) aoFechar()
    }
    gravador.current = g
    g.start(1000)
    setGravando(true); setSegundos(0)
    const inicio = Date.now()
    relogio.current = window.setInterval(() => {
      const t = Math.floor((Date.now() - inicio) / 1000)
      setSegundos(t)
      if (t >= DURACAO_MAX) pararGravacao()
    }, 250)
  }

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
        <span className="text-sm" aria-live="polite">{gravando ? `● Gravando ${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')} (máx. ${DURACAO_MAX / 60 >= 1 ? `${Math.floor(DURACAO_MAX / 60)}:${String(DURACAO_MAX % 60).padStart(2, '0')}` : `${DURACAO_MAX}s`})`
          : tiradas > 0 ? `${tiradas} ${modo === 'video' ? 'arquivo(s)' : 'foto(s)'} registrado(s)` : 'Câmera'}</span>
        {comVideo && !gravando && <div className="flex rounded-full bg-white/10 p-1 text-sm" role="group" aria-label="Modo da câmera">
          <button type="button" aria-pressed={modo === 'foto'} onClick={() => setModo('foto')} className={`rounded-full px-3 py-1.5 ${modo === 'foto' ? 'bg-white text-black' : ''}`}>Foto</button>
          <button type="button" aria-pressed={modo === 'video'} onClick={() => setModo('video')} className={`rounded-full px-3 py-1.5 ${modo === 'video' ? 'bg-white text-black' : ''}`}>Vídeo</button>
        </div>}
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
        <button type="button" onClick={() => setFrente((f) => !f)} disabled={gravando} aria-label="Trocar câmera" className="rounded-full p-3 text-white hover:bg-white/10 disabled:opacity-40"><RefreshCw className="size-6" /></button>
        {modo === 'foto'
          ? <button type="button" onClick={capturar} disabled={!pronta} aria-label="Capturar foto"
            className="flex size-20 items-center justify-center rounded-full border-4 border-white bg-[#C9A44C] text-black disabled:opacity-40"><IconeCamera className="size-8" /></button>
          : <button type="button" onClick={gravar} disabled={!pronta} aria-label={gravando ? 'Parar gravação' : 'Gravar vídeo'}
            className="flex size-20 items-center justify-center rounded-full border-4 border-white bg-rose-600 text-white disabled:opacity-40">{gravando ? <Square className="size-7 fill-white" /> : <IconeVideo className="size-8" />}</button>}
        <button type="button" onClick={aoFechar} disabled={gravando} className="min-w-12 rounded-lg px-3 py-2 text-sm font-semibold text-white hover:bg-white/10">{tiradas > 0 ? 'Concluir' : 'Cancelar'}</button>
      </div>
    </div>
  )
}
