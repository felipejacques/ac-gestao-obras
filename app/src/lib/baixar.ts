// Entrega de arquivo gerado (ex.: PDF do RDO). Dentro do visualizador de artefatos do Claude
// o download comum é bloqueado; lá usamos a função de salvar oferecida pelo visualizador.

type Downloads = { save(r: { filename: string; data: Blob }): Promise<{ status: string }> }
type ClaudeJanela = { use?: (n: string) => Promise<unknown> }

const emQuadro = (() => { try { return window.self !== window.top } catch { return true } })()

export async function baixarArquivo(blob: Blob, nome: string): Promise<void> {
  const claude = (window as unknown as { claude?: ClaudeJanela }).claude
  if (emQuadro && claude?.use) {
    const d = (await Promise.race([claude.use('downloads'), new Promise((ok) => setTimeout(() => ok(null), 5000))])) as Downloads | null
    if (d) {
      try { await d.save({ filename: nome, data: blob }); return } catch (e) {
        const c = (e as { code?: string }).code
        if (c === 'declined') return
        throw new Error(c === 'host_unavailable' ? 'Este aplicativo não salva arquivos; abra no navegador ou no computador.' : `Não foi possível salvar o arquivo (${c ?? 'erro'}).`)
      }
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = nome
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
