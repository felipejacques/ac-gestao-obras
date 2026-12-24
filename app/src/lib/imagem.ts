// Fotos de campo: redução no próprio aparelho (economiza dados móveis) e hash de integridade.

export const LADO_MAXIMO = 1600
export const QUALIDADE_JPEG = 0.8

/** Novas dimensões mantendo a proporção, sem ampliar. */
export function dimensoesReduzidas(l: number, a: number, max = LADO_MAXIMO): { largura: number; altura: number } {
  const maior = Math.max(l, a)
  if (maior <= max) return { largura: l, altura: a }
  const f = max / maior
  return { largura: Math.round(l * f), altura: Math.round(a * f) }
}

export async function sha256Hex(blob: Blob): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export interface FotoPreparada { blob: Blob; largura: number; altura: number; sha256: string }

/** Reduz para no máximo 1600 px no maior lado, em JPEG. Imagens que o navegador não abre são recusadas. */
export async function prepararFoto(arquivo: File): Promise<FotoPreparada> {
  if (!arquivo.type.startsWith('image/')) throw new Error('O arquivo não é uma imagem.')
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(arquivo, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('Não foi possível abrir esta imagem neste aparelho (formato não suportado).')
  }
  const { largura, altura } = dimensoesReduzidas(bmp.width, bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = largura; canvas.height = altura
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Não foi possível processar a imagem.')
  ctx.drawImage(bmp, 0, 0, largura, altura)
  bmp.close()
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', QUALIDADE_JPEG))
  if (!blob) throw new Error('Não foi possível comprimir a imagem.')
  return { blob, largura, altura, sha256: await sha256Hex(blob) }
}

/** Posição atual do aparelho, se o usuário permitir (sem bloquear o fluxo). */
export function posicaoAtual(timeoutMs = 8000): Promise<GeolocationPosition | null> {
  if (!('geolocation' in navigator)) return Promise.resolve(null)
  return new Promise((ok) => {
    // o timeout do navegador não conta o tempo em que o pedido de permissão fica aberto na tela: este conta
    const limite = setTimeout(() => ok(null), timeoutMs + 500)
    const fim = (p: GeolocationPosition | null) => { clearTimeout(limite); ok(p) }
    navigator.geolocation.getCurrentPosition(fim, () => fim(null), { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 })
  })
}
