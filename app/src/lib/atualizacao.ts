// Aviso de nova versão (como no app da Betel): o novo código fica baixado e a pessoa escolhe quando atualizar.
import { registerSW } from 'virtual:pwa-register'

let atualizar: ((recarregar?: boolean) => Promise<void>) | null = null
let disponivel = false
const ouvintes = new Set<() => void>()
export const novaVersaoDisponivel = () => disponivel
export function aoMudarVersao(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f) } }
export function atualizarAgora() { return atualizar?.(true) }
export const VERSAO_APP: string = __VERSAO_APP__

export function iniciarAtualizacao() {
  atualizar = registerSW({
    immediate: true,
    onNeedRefresh() { disponivel = true; ouvintes.forEach((f) => f()) },
    onRegisteredSW(_url, reg) {
      // procura versão nova a cada hora e quando o app volta a ficar visível
      if (!reg) return
      setInterval(() => { if (navigator.onLine) reg.update().catch(() => undefined) }, 60 * 60_000)
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && navigator.onLine) reg.update().catch(() => undefined) })
    },
  })
}
