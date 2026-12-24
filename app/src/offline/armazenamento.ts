// Espaço no aparelho: fotos e arquivos guardados para envio e cópias já enviadas.
import type { BancoLocal } from './db'

/** Cópias já enviadas ao servidor são mantidas como cache até este total */
export const LIMITE_CACHE_PADRAO = 150 * 1024 * 1024

const CHAVE_WIFI = 'envio-midia-somente-wifi'

export function preferenciaSomenteWifi(): boolean {
  try { return localStorage.getItem(CHAVE_WIFI) === '1' } catch { return false }
}
export function definirSomenteWifi(v: boolean) {
  try { localStorage.setItem(CHAVE_WIFI, v ? '1' : '0') } catch { /* sem espaço */ }
}

interface InfoConexao { type?: string; saveData?: boolean; effectiveType?: string }
/** Tipo de rede informado pelo navegador. Só Chrome/Android informa; nos demais o valor é desconhecido. */
export function tipoConexao(): 'wifi' | 'movel' | 'desconhecido' {
  const c = (navigator as Navigator & { connection?: InfoConexao }).connection
  if (!c?.type) return 'desconhecido'
  if (c.type === 'cellular') return 'movel'
  if (c.type === 'wifi' || c.type === 'ethernet') return 'wifi'
  return 'desconhecido'
}

/** Com "somente Wi-Fi" ligado, fotos e vídeos esperam enquanto o aparelho informar rede móvel. */
export function deveAdiarMidia(): boolean {
  return preferenciaSomenteWifi() && tipoConexao() === 'movel'
}

/** Pede ao navegador que não apague os dados do app quando faltar espaço. */
export async function pedirPersistencia(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch { return false }
}

export async function situacaoArmazenamento() {
  let usado: number | null = null, cota: number | null = null, persistente: boolean | null = null
  try {
    const e = await navigator.storage?.estimate?.()
    if (e) { usado = e.usage ?? null; cota = e.quota ?? null }
    persistente = (await navigator.storage?.persisted?.()) ?? null
  } catch { /* navegador sem suporte */ }
  return { usado, cota, persistente }
}

export interface ResumoBlobs { aguardando: number; bytesAguardando: number; enviados: number; bytesEnviados: number }

export async function resumoBlobs(db: BancoLocal): Promise<ResumoBlobs> {
  const r: ResumoBlobs = { aguardando: 0, bytesAguardando: 0, enviados: 0, bytesEnviados: 0 }
  await db.blobs.each((b) => {
    const t = b.blob?.size ?? 0
    if (b.enviado) { r.enviados++; r.bytesEnviados += t }
    else { r.aguardando++; r.bytesAguardando += t }
  })
  return r
}

/**
 * Remove cópias locais já enviadas, das mais antigas para as mais novas, até o total caber no limite.
 * Nunca remove o que ainda não foi enviado. As fotos removidas voltam a ser baixadas quando abertas com internet.
 */
export async function limparCache(db: BancoLocal, limite = LIMITE_CACHE_PADRAO): Promise<{ removidos: number; bytes: number }> {
  // valores booleanos não são chaves de índice no IndexedDB: varredura simples
  const lista = (await db.blobs.toArray()).filter((b) => b.enviado)
  lista.sort((a, b) => a.criado_em.localeCompare(b.criado_em))
  const tam = (b: { blob: Blob }) => b.blob?.size ?? 0
  let total = lista.reduce((s, b) => s + tam(b), 0)
  const remover: string[] = []
  let bytes = 0
  for (const b of lista) {
    if (total <= limite) break
    remover.push(b.id); total -= tam(b); bytes += tam(b)
  }
  if (remover.length) await db.blobs.bulkDelete(remover)
  return { removidos: remover.length, bytes }
}

export function tamanhoLegivel(bytes: number | null | undefined): string {
  if (bytes == null) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
  return `${(bytes / 1024 / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB`
}
