// Transação simples sobre o armazém: lê as abas sob demanda, aplica as mudanças em memória
// e só grava no fim, se nenhuma regra recusou a operação (tudo ou nada).
import { chaveDe, codificar, decodificar } from './esquema'
import type { Armazem, Linha } from './tipos'

export class Banco {
  private cache = new Map<string, Linha[]>()
  private indice = new Map<string, Map<string, number>>()
  private novas = new Map<string, Set<string>>()
  private alteradas = new Map<string, Set<string>>()
  private anexos = new Map<string, Linha[]>()
  readonly armazem: Armazem
  constructor(armazem: Armazem) { this.armazem = armazem }

  todas(t: string): Linha[] {
    let l = this.cache.get(t)
    if (!l) {
      l = this.armazem.ler(t).map((x) => decodificar(t, x))
      this.cache.set(t, l)
      const ch = chaveDe(t)
      this.indice.set(t, new Map(l.map((x, i) => [String(x[ch]), i])))
    }
    return l
  }

  achar(t: string, id: unknown): Linha | null {
    if (id === null || id === undefined || id === '') return null
    this.todas(t)
    const i = this.indice.get(t)!.get(String(id))
    return i === undefined ? null : { ...this.cache.get(t)![i] }
  }

  onde(t: string, f: (l: Linha) => boolean): Linha[] {
    return this.todas(t).filter(f).map((l) => ({ ...l }))
  }

  inserir(t: string, linha: Linha) {
    const l = this.todas(t)
    const id = String(linha[chaveDe(t)])
    if (this.indice.get(t)!.has(id)) throw new Error(`chave duplicada em ${t}`)
    this.indice.get(t)!.set(id, l.length)
    l.push({ ...linha })
    this.marcar(this.novas, t, id)
  }

  /** Acrescenta sem ler a aba (registros só de inclusão, como a auditoria). */
  anexar(t: string, linha: Linha) {
    if (!this.anexos.has(t)) this.anexos.set(t, [])
    this.anexos.get(t)!.push({ ...linha })
    if (this.cache.has(t)) { this.indice.get(t)!.set(String(linha[chaveDe(t)]), this.cache.get(t)!.length); this.cache.get(t)!.push({ ...linha }) }
  }

  atualizar(t: string, linha: Linha) {
    const l = this.todas(t)
    const id = String(linha[chaveDe(t)])
    const i = this.indice.get(t)!.get(id)
    if (i === undefined) throw new Error(`registro inexistente em ${t}`)
    l[i] = { ...linha }
    if (!this.novas.get(t)?.has(id)) this.marcar(this.alteradas, t, id)
  }

  private marcar(m: Map<string, Set<string>>, t: string, id: string) {
    if (!m.has(t)) m.set(t, new Set())
    m.get(t)!.add(id)
  }

  /** Grava tudo o que mudou nesta operação. */
  confirmar() {
    const tabelas = new Set([...this.novas.keys(), ...this.alteradas.keys(), ...this.anexos.keys()])
    for (const t of tabelas) {
      const ch = chaveDe(t)
      const pega = (ids: Set<string> | undefined) => [...(ids ?? [])].map((id) => codificar(t, this.achar(t, id)!))
      const novas = [...pega(this.novas.get(t)), ...(this.anexos.get(t) ?? []).map((l) => codificar(t, l))]
      this.armazem.gravar(t, ch, novas, pega(this.alteradas.get(t)))
    }
    this.novas.clear(); this.alteradas.clear(); this.anexos.clear()
  }

  descartar() {
    this.cache.clear(); this.indice.clear(); this.novas.clear(); this.alteradas.clear(); this.anexos.clear()
  }
}
