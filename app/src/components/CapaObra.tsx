import { useRef, useState } from 'react'
import { Building2, Camera, Images } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { enviarArquivo } from '../lib/api'
import { mensagemErro } from '../lib/erros'
import { prepararFoto } from '../lib/imagem'
import type { Obra } from '../lib/types'
import { useUrlArquivo } from './Anexos'
import { CameraApp } from './Camera'
import { Alerta, Botao } from './ui'

/** Foto de capa da obra (card da lista e topo da obra). Sem foto, mostra um fundo neutro com ícone. */
export function ImagemCapaObra({ obra, className = '' }: { obra: Pick<Obra, 'id' | 'nome' | 'capa_caminho'>; className?: string }) {
  const { db, online } = useAuth()
  const { url } = useUrlArquivo(db, obra.capa_caminho ? { id: obra.capa_caminho, caminho: obra.capa_caminho } : null, online)
  return (
    <span className={`flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#2F2F2F] to-[#1F1F1F] ${className}`}>
      {url ? <img src={url} alt={`Foto da obra ${obra.nome}`} className="size-full object-cover" loading="lazy" />
        : <Building2 className="size-1/3 max-h-12 max-w-12 text-[#C9A44C]/60" aria-hidden />}
    </span>
  )
}

/** Troca da foto de capa: câmera ou galeria. Precisa de internet (a foto vai direto para o servidor). */
export function TrocarCapaObra({ obra }: { obra: Obra }) {
  const { db, motor, online, sincronizarAgora } = useAuth()
  const camera = useRef<HTMLInputElement>(null)
  const galeria = useRef<HTMLInputElement>(null)
  const [enviando, setEnviando] = useState(false)
  const [cameraAberta, setCameraAberta] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function escolher(lista: FileList | File[] | null) {
    const f = lista?.[0]
    if (camera.current) camera.current.value = ''
    if (galeria.current) galeria.current.value = ''
    if (!f || !db || !motor) return
    if (!online) { setErro('Sem internet. A foto de capa é enviada na hora; tente quando houver conexão.'); return }
    setEnviando(true); setErro(null)
    try {
      const p = await prepararFoto(f)
      const caminho = `${obra.empresa_id}/obras/${obra.id}/capa/${crypto.randomUUID()}.jpg`
      const r = await enviarArquivo(caminho, p.blob)
      if (r.error) throw new Error(r.error.message)
      await db.blobs.put({ id: caminho, caminho, blob: p.blob, enviado: true, criado_em: new Date().toISOString() })
      await motor.editar('obras', obra as never, { ...obra, capa_caminho: caminho } as never)
      sincronizarAgora()
    } catch (e) { setErro(mensagemErro(e)) } finally { setEnviando(false) }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => escolher(e.target.files)} aria-label="Tirar foto de capa da obra" />
      <input ref={galeria} type="file" accept="image/*" className="hidden" onChange={(e) => escolher(e.target.files)} aria-label="Escolher foto de capa da obra" />
      <Botao variante="secundario" icone={<Camera className="size-4" />} carregando={enviando} onClick={() => setCameraAberta(true)}>Tirar foto</Botao>
      <CameraApp aberta={cameraAberta} varias={false} aoFechar={() => setCameraAberta(false)} aoCapturar={(f) => escolher([f])} alternativa={() => camera.current?.click()} />
      <Botao variante="secundario" icone={<Images className="size-4" />} disabled={enviando} onClick={() => galeria.current?.click()}>Da galeria</Botao>
      {erro && <div className="w-full"><Alerta tipo="erro">{erro}</Alerta></div>}
    </div>
  )
}
