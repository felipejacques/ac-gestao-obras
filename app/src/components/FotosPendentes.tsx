import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, Images, Video, X } from 'lucide-react'
import { CameraApp } from './Camera'
import { LIMITE_VIDEO } from './Midia'
import { Alerta, Botao, Cartao } from './ui'

/**
 * Fotos e vídeos escolhidos antes de o registro existir (ex.: RDO novo).
 * Ficam só na memória da tela; quem usa grava cada arquivo depois de salvar o registro.
 */
export function FotosPendentes({ itens, aoMudar, titulo = 'Fotos e vídeos' }: { itens: File[]; aoMudar: (f: File[]) => void; titulo?: string }) {
  const galeria = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const [cameraAberta, setCameraAberta] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const urls = useMemo(() => itens.map((f) => URL.createObjectURL(f)), [itens])
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls])
  const atual = useRef(itens); atual.current = itens

  function somar(lista: FileList | File[] | null) {
    if (!lista?.length) return
    setErro(null)
    const ok: File[] = []
    for (const f of [...lista]) {
      if (!f.type.startsWith('image/') && !f.type.startsWith('video/')) { setErro(`${f.name}: envie só fotos ou vídeos.`); continue }
      if (f.type.startsWith('video/') && f.size > LIMITE_VIDEO) { setErro(`${f.name}: vídeo acima de 20 MB. Grave um trecho menor.`); continue }
      ok.push(f)
    }
    aoMudar([...atual.current, ...ok])
    if (galeria.current) galeria.current.value = ''
    if (camera.current) camera.current.value = ''
  }

  return (
    <Cartao titulo={`${titulo} (${itens.length})`} acoes={<>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => somar(e.target.files)} aria-label="Tirar foto com a câmera" />
      <input ref={galeria} type="file" accept="image/*,video/*" multiple className="hidden" onChange={(e) => somar(e.target.files)} aria-label="Escolher fotos da galeria" />
      <Botao variante="secundario" icone={<Camera className="size-4" />} onClick={() => setCameraAberta(true)}>Câmera (foto/vídeo)</Botao>
      <CameraApp comVideo aberta={cameraAberta} aoFechar={() => setCameraAberta(false)} aoCapturar={(f) => somar([f])} alternativa={() => camera.current?.click()} />
      <Botao variante="secundario" icone={<Images className="size-4" />} onClick={() => galeria.current?.click()}>Galeria (fotos/vídeos)</Botao>
    </>}>
      {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
      {itens.length === 0
        ? <p className="text-sm text-suave">Nenhuma foto ainda. As fotos entram no relatório (PDF) do RDO. Elas são gravadas no aparelho ao salvar e enviadas quando houver conexão.</p>
        : <>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {itens.map((f, i) => (
              <div key={`${f.name}-${i}`} className="relative aspect-square overflow-hidden rounded-lg bg-superficie-2 ring-1 ring-borda">
                {f.type.startsWith('video/')
                  ? <span className="relative flex size-full items-center justify-center bg-black"><video src={urls[i]} muted preload="metadata" className="size-full object-cover" /><Video className="absolute size-7 text-white drop-shadow" /></span>
                  : <img src={urls[i]} alt={`Foto ${i + 1} a enviar`} className="size-full object-cover" />}
                <button type="button" aria-label={`Remover foto ${i + 1}`} onClick={() => aoMudar(itens.filter((_, j) => j !== i))}
                  className="absolute right-1 top-1 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"><X className="size-4" /></button>
              </div>))}
          </div>
          <p className="mt-2 text-xs text-suave">Serão gravadas junto com o RDO ao tocar em Salvar. Depois dá para pôr legenda, ligar a uma atividade e escolher a capa na tela do RDO.</p>
        </>}
    </Cartao>
  )
}
