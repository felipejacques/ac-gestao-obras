// Armazém em memória: usado nos testes e no simulador do HTML de teste.
// Guarda as linhas como texto, igual à planilha, para exercitar a mesma conversão.
import type { Armazem, LinhaTexto } from './tipos'

export class ArmazemMemoria implements Armazem {
  abas = new Map<string, LinhaTexto[]>()
  arquivos = new Map<string, { base64: string; mime: string }>()

  ler(t: string) { return (this.abas.get(t) ?? []).map((l) => ({ ...l })) }
  gravar(t: string, chave: string, novas: LinhaTexto[], alteradas: LinhaTexto[]) {
    const aba = this.abas.get(t) ?? []
    for (const l of alteradas) {
      const i = aba.findIndex((x) => x[chave] === l[chave])
      if (i < 0) throw new Error(`linha ${l[chave]} não encontrada em ${t}`)
      aba[i] = { ...l }
    }
    for (const l of novas) aba.push({ ...l })
    this.abas.set(t, aba)
  }
  salvarArquivo(c: string, base64: string, mime: string) { this.arquivos.set(c, { base64, mime }) }
  lerArquivo(c: string) { return this.arquivos.get(c) ?? null }
  existeArquivo(c: string) { return this.arquivos.has(c) }

  /** Fotografia de todo o conteúdo (para guardar no navegador, no simulador). */
  exportar() { return { abas: Object.fromEntries(this.abas), arquivos: Object.fromEntries(this.arquivos) } }
  importar(d: { abas?: Record<string, LinhaTexto[]>; arquivos?: Record<string, { base64: string; mime: string }> }) {
    this.abas = new Map(Object.entries(d.abas ?? {}))
    this.arquivos = new Map(Object.entries(d.arquivos ?? {}))
  }
}
