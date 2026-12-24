// Fotos e vídeos de campo: gravação no aparelho, marcação sobre a foto e exibição.
import { useEffect, useRef, useState } from 'react'
import { Eraser, Undo2 } from 'lucide-react'
import { posicaoAtual, prepararFoto, sha256Hex } from '../lib/imagem'
import { caminhoArquivo } from '../lib/rdo'
import type { Arquivo } from '../lib/types'
import type { BancoLocal } from '../offline/db'
import type { MotorSync } from '../offline/sync'
import { pedirPersistencia } from '../offline/armazenamento'
import { Botao } from './ui'

export const LIMITE_VIDEO = 20 * 1024 * 1024
export type EntidadeMidia = Arquivo['entidade']
export interface Destino { empresa_id: string; obra_id: string; entidade: EntidadeMidia; entidade_id: string }

const extensao = (nome: string, mime: string) => {
  const e = /\.([a-z0-9]{2,5})$/i.exec(nome)?.[1]?.toLowerCase()
  if (e) return e
  return mime.split('/')[1]?.replace('quicktime', 'mov').replace('jpeg', 'jpg') ?? 'bin'
}

/**
 * Grava uma foto (reduzida) ou um vídeo (até 20 MB, sem conversão) no aparelho e
 * enfileira o registro. O conteúdo vai ao servidor antes do registro, na sincronização.
 */
export async function gravarMidia(db: BancoLocal, motor: MotorSync, d: Destino, f: File | Blob,
  extra: Partial<Arquivo> & { nome?: string } = {}, pos?: GeolocationPosition | null): Promise<Arquivo> {
  const { nome: nomeExtra, ...resto } = extra
  const nome = nomeExtra ?? (f instanceof File ? f.name : 'foto.jpg')
  const ehVideo = f.type.startsWith('video/')
  const id = crypto.randomUUID()
  let blob: Blob, largura: number | null = null, altura: number | null = null, sha: string, mime: string
  if (ehVideo) {
    if (f.size > LIMITE_VIDEO) throw new Error('Vídeo acima de 20 MB. Grave um trecho menor (cerca de 1 minuto em qualidade média).')
    blob = f; sha = await sha256Hex(f); mime = f.type
  } else {
    const p = await prepararFoto(f as File)
    blob = p.blob; largura = p.largura; altura = p.altura; sha = p.sha256; mime = 'image/jpeg'
  }
  const caminho = caminhoArquivo(d.empresa_id, d.obra_id, d.entidade, d.entidade_id, id, ehVideo ? extensao(nome, mime) : 'jpg')
  await db.blobs.put({ id, caminho, blob, enviado: false, criado_em: new Date().toISOString() })
  void pedirPersistencia()
  const p = pos === undefined ? await posicaoAtual() : pos
  const reg: Arquivo = {
    id, empresa_id: d.empresa_id, obra_id: d.obra_id, entidade: d.entidade, entidade_id: d.entidade_id, tipo: ehVideo ? 'video' : 'foto', caminho,
    nome: nome.slice(0, 200), mime, tamanho: blob.size, sha256: sha, legenda: null,
    latitude: p ? Number(p.coords.latitude.toFixed(6)) : null, longitude: p ? Number(p.coords.longitude.toFixed(6)) : null,
    capturado_em: new Date((f instanceof File && f.lastModified) || Date.now()).toISOString(), largura, altura,
    arquivado_em: null, motivo_arquivamento: null, versao: 0, etapa: null, album: null, marcado: false,
    ...resto,
  }
  await motor.criar('arquivos', reg as never)
  return reg
}

/** Exibe foto ou vídeo a partir de uma URL local */
export function VerMidia({ a, url, className }: { a: Pick<Arquivo, 'tipo' | 'legenda'>; url: string; className?: string }) {
  return a.tipo === 'video'
    ? <video src={url} controls playsInline preload="metadata" className={className} aria-label={a.legenda ?? 'Vídeo'} />
    : <img src={url} alt={a.legenda ?? 'Foto'} className={className} />
}

const CORES = [{ nome: 'Vermelho', cor: '#e11d48' }, { nome: 'Amarelo', cor: '#facc15' }, { nome: 'Branco', cor: '#ffffff' }]

/**
 * Marcação sobre a foto (setas, círculos, rabiscos à mão livre). Gera uma NOVA foto:
 * a original continua intacta como evidência.
 */
export function Marcador({ url, aoConcluir, aoCancelar }: { url: string; aoConcluir: (b: Blob) => void; aoCancelar: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const img = useRef<HTMLImageElement | null>(null)
  const tracos = useRef<{ cor: string; pontos: { x: number; y: number }[] }[]>([])
  const atual = useRef<{ cor: string; pontos: { x: number; y: number }[] } | null>(null)
  const [cor, setCor] = useState(CORES[0].cor)
  const [n, setN] = useState(0)

  const desenhar = () => {
    const c = ref.current, i = img.current
    if (!c || !i) return
    const ctx = c.getContext('2d')!
    ctx.drawImage(i, 0, 0, c.width, c.height)
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, c.width / 200)
    for (const t of [...tracos.current, ...(atual.current ? [atual.current] : [])]) {
      ctx.strokeStyle = t.cor; ctx.beginPath()
      t.pontos.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
      ctx.stroke()
    }
  }
  useEffect(() => {
    const i = new Image()
    i.onload = () => { img.current = i; const c = ref.current!; c.width = i.naturalWidth; c.height = i.naturalHeight; desenhar() }
    i.src = url
  }, [url]) // eslint-disable-line

  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * ref.current!.width, y: ((e.clientY - r.top) / r.height) * ref.current!.height }
  }
  return (
    <div className="grid gap-2">
      <canvas ref={ref} aria-label="Área de marcação sobre a foto" className="max-h-[55vh] w-full touch-none rounded-lg bg-black object-contain"
        onPointerDown={(e) => { e.preventDefault(); ref.current!.setPointerCapture(e.pointerId); atual.current = { cor, pontos: [pos(e)] } }}
        onPointerMove={(e) => { if (atual.current) { atual.current.pontos.push(pos(e)); desenhar() } }}
        onPointerUp={() => { if (atual.current) { tracos.current.push(atual.current); atual.current = null; setN(tracos.current.length); desenhar() } }} />
      <div className="flex flex-wrap items-center gap-2">
        {CORES.map((c) => (
          <button key={c.cor} type="button" aria-label={`Cor ${c.nome}`} aria-pressed={cor === c.cor} onClick={() => setCor(c.cor)}
            className={`size-9 rounded-full border-2 ${cor === c.cor ? 'border-primaria ring-2 ring-primaria' : 'border-borda'}`} style={{ background: c.cor }} />
        ))}
        <Botao variante="fantasma" icone={<Undo2 className="size-4" />} disabled={!n} onClick={() => { tracos.current.pop(); setN(tracos.current.length); desenhar() }}>Desfazer</Botao>
        <Botao variante="fantasma" icone={<Eraser className="size-4" />} disabled={!n} onClick={() => { tracos.current = []; setN(0); desenhar() }}>Limpar</Botao>
      </div>
      <div className="flex justify-end gap-2">
        <Botao variante="secundario" onClick={aoCancelar}>Cancelar</Botao>
        <Botao disabled={!n} onClick={() => ref.current!.toBlob((b) => b && aoConcluir(b), 'image/jpeg', 0.85)}>Salvar como nova foto</Botao>
      </div>
    </div>
  )
}
