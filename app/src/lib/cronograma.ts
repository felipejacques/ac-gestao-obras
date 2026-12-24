// Cálculos do cronograma: árvore da EAP, consolidação de grupos, caminho crítico (CPM),
// reprogramação pelas dependências e curva S. Datas em ISO (AAAA-MM-DD), dias corridos.
import type { CronogramaTarefa } from './types'

const DIA = 86_400_000
export const paraDia = (iso: string) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DIA)
export const deDia = (n: number) => new Date(n * DIA).toISOString().slice(0, 10)
export const somarDias = (iso: string, n: number) => deDia(paraDia(iso) + n)
/** Duração em dias corridos, contando início e término (marco = 0) */
export const duracao = (t: Pick<CronogramaTarefa, 'tipo' | 'inicio' | 'fim'>) =>
  t.tipo === 'marco' ? 0 : t.inicio && t.fim ? paraDia(t.fim) - paraDia(t.inicio) + 1 : 0

const ativo = (t: CronogramaTarefa) => !t.arquivado_em
const folha = (t: CronogramaTarefa) => t.tipo !== 'grupo'
const comDatas = (t: CronogramaTarefa) => !!t.inicio && !!t.fim

export interface LinhaEap { item: CronogramaTarefa; nivel: number; codigo: string; filhos: number }

/** Lista na ordem da árvore, com o código da EAP (1, 1.1, 1.2, 2…). Itens de pais arquivados ou ausentes vão para a raiz. */
export function arvoreEap(itens: CronogramaTarefa[], incluirArquivados = false): LinhaEap[] {
  const lista = itens.filter((t) => incluirArquivados || ativo(t))
  const ids = new Set(lista.map((t) => t.id))
  const filhos = new Map<string | null, CronogramaTarefa[]>()
  for (const t of lista) {
    const pai = t.parent_id && ids.has(t.parent_id) ? t.parent_id : null
    filhos.set(pai, [...(filhos.get(pai) ?? []), t])
  }
  for (const l of filhos.values()) l.sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'))
  const saida: LinhaEap[] = []
  const visitar = (pai: string | null, nivel: number, prefixo: string) => {
    ;(filhos.get(pai) ?? []).forEach((t, i) => {
      const codigo = prefixo ? `${prefixo}.${i + 1}` : String(i + 1)
      saida.push({ item: t, nivel, codigo, filhos: (filhos.get(t.id) ?? []).length })
      if (nivel < 20) visitar(t.id, nivel + 1, codigo)
    })
  }
  visitar(null, 0, '')
  return saida
}

export interface Consolidado { inicio: string | null; fim: string | null; peso: number; percentual: number }

/** Datas, peso e avanço de cada grupo calculados a partir dos itens (tarefas e marcos ativos). */
export function consolidarGrupos(itens: CronogramaTarefa[]): Map<string, Consolidado> {
  const ativos = itens.filter(ativo)
  const porPai = new Map<string, CronogramaTarefa[]>()
  for (const t of ativos) if (t.parent_id) porPai.set(t.parent_id, [...(porPai.get(t.parent_id) ?? []), t])
  const memo = new Map<string, Consolidado>()
  const calc = (g: CronogramaTarefa, prof = 0): Consolidado => {
    const ja = memo.get(g.id); if (ja) return ja
    let inicio: string | null = null, fim: string | null = null, peso = 0, soma = 0
    for (const f of prof > 20 ? [] : porPai.get(g.id) ?? []) {
      const c = f.tipo === 'grupo' ? calc(f, prof + 1) : { inicio: f.inicio, fim: f.fim, peso: Number(f.peso), percentual: Number(f.percentual) }
      if (c.inicio && (!inicio || c.inicio < inicio)) inicio = c.inicio
      if (c.fim && (!fim || c.fim > fim)) fim = c.fim
      peso += c.peso; soma += c.peso * c.percentual
    }
    const r = { inicio, fim, peso, percentual: peso ? Math.round((soma / peso) * 100) / 100 : 0 }
    memo.set(g.id, r); return r
  }
  for (const t of ativos) if (t.tipo === 'grupo') calc(t)
  return memo
}

export interface DatasCpm { es: number; ef: number; ls: number; lf: number; folga: number; critica: boolean; inicio: string; fim: string }

/**
 * Caminho crítico (método do caminho crítico, dias corridos).
 * Sem predecessoras, a tarefa começa na data informada; com predecessoras, o mais cedo que elas permitem.
 */
export function calcularCpm(itens: CronogramaTarefa[]): Map<string, DatasCpm> {
  const tarefas = itens.filter((t) => ativo(t) && folha(t) && comDatas(t))
  const porId = new Map(tarefas.map((t) => [t.id, t]))
  const preds = new Map(tarefas.map((t) => [t.id, (t.predecessoras ?? []).filter((p) => porId.has(p.id))]))
  const sucs = new Map<string, { id: string; tipo: 'TI' | 'II'; defasagem: number }[]>()
  for (const t of tarefas) for (const p of preds.get(t.id)!) sucs.set(p.id, [...(sucs.get(p.id) ?? []), { id: t.id, tipo: p.tipo, defasagem: p.defasagem }])
  // ordem topológica (Kahn); itens num ciclo, se existirem, ficam de fora
  const grau = new Map(tarefas.map((t) => [t.id, preds.get(t.id)!.length]))
  const fila = tarefas.filter((t) => grau.get(t.id) === 0).map((t) => t.id)
  const ordem: string[] = []
  while (fila.length) {
    const id = fila.shift()!; ordem.push(id)
    for (const s of sucs.get(id) ?? []) { grau.set(s.id, grau.get(s.id)! - 1); if (grau.get(s.id) === 0) fila.push(s.id) }
  }
  const d = (id: string) => duracao(porId.get(id)!)
  const es = new Map<string, number>(), ef = new Map<string, number>()
  for (const id of ordem) {
    const ps = preds.get(id)!
    let inicio = ps.length ? -Infinity : paraDia(porId.get(id)!.inicio!)
    for (const p of ps) inicio = Math.max(inicio, (p.tipo === 'TI' ? ef.get(p.id)! : es.get(p.id)!) + (Number(p.defasagem) || 0))
    es.set(id, inicio); ef.set(id, inicio + d(id))
  }
  const fimProjeto = Math.max(...ordem.map((id) => ef.get(id)!))
  const ls = new Map<string, number>(), lf = new Map<string, number>()
  for (const id of [...ordem].reverse()) {
    let limite = fimProjeto
    for (const s of sucs.get(id) ?? []) {
      if (!ls.has(s.id)) continue
      limite = Math.min(limite, s.tipo === 'TI' ? ls.get(s.id)! - s.defasagem : ls.get(s.id)! - s.defasagem + d(id))
    }
    lf.set(id, limite); ls.set(id, limite - d(id))
  }
  const r = new Map<string, DatasCpm>()
  for (const id of ordem) {
    const t = porId.get(id)!, folga = ls.get(id)! - es.get(id)!
    r.set(id, { es: es.get(id)!, ef: ef.get(id)!, ls: ls.get(id)!, lf: lf.get(id)!, folga, critica: folga <= 0,
      inicio: deDia(es.get(id)!), fim: deDia(t.tipo === 'marco' ? es.get(id)! : ef.get(id)! - 1) })
  }
  return r
}

/** Tarefas cujas datas mudam ao aplicar as dependências (mantendo a duração). */
export function reprogramar(itens: CronogramaTarefa[]): { id: string; inicio: string; fim: string }[] {
  const cpm = calcularCpm(itens)
  return itens.filter((t) => cpm.has(t.id) && (cpm.get(t.id)!.inicio !== t.inicio || cpm.get(t.id)!.fim !== t.fim))
    .map((t) => ({ id: t.id, inicio: cpm.get(t.id)!.inicio, fim: cpm.get(t.id)!.fim }))
}

/** Avanço previsto (%) de uma tarefa numa data, distribuído por igual nos dias da tarefa. */
export function previstoNaData(inicio: string | null | undefined, fim: string | null | undefined, tipo: CronogramaTarefa['tipo'], data: string): number {
  if (!inicio || !fim) return 0
  if (tipo === 'marco') return data >= inicio ? 100 : 0
  if (data < inicio) return 0
  if (data >= fim) return 100
  return ((paraDia(data) - paraDia(inicio) + 1) / (paraDia(fim) - paraDia(inicio) + 1)) * 100
}

/** Avanço registrado até a data (último ponto do histórico); hoje usa o valor atual. */
export function realizadoNaData(t: CronogramaTarefa, data: string, hoje: string): number {
  if (data >= hoje) return Number(t.percentual)
  let pct = 0
  for (const p of t.historico_avanco ?? []) if (p.data <= data) pct = Number(p.pct)
  return pct
}

export interface PontoCurvaS { data: string; previsto: number; linhaBase: number | null; realizado: number | null }

const arred = (v: number) => Math.round(v * 10) / 10

/** Curva S acumulada (% da obra), semanal, do início ao término (ou até hoje, se a obra estiver atrasada). */
export function curvaS(itens: CronogramaTarefa[], hoje: string): PontoCurvaS[] {
  const tarefas = itens.filter((t) => ativo(t) && folha(t) && comDatas(t))
  if (tarefas.length === 0) return []
  const temBase = tarefas.some((t) => t.linha_base_inicio && t.linha_base_fim)
  const inicio = tarefas.reduce((m, t) => (t.inicio! < m ? t.inicio! : m), tarefas[0].inicio!)
  let fim = tarefas.reduce((m, t) => (t.fim! > m ? t.fim! : m), tarefas[0].fim!)
  if (temBase) for (const t of tarefas) if (t.linha_base_fim && t.linha_base_fim > fim) fim = t.linha_base_fim
  if (hoje > fim && tarefas.some((t) => Number(t.percentual) < 100)) fim = hoje
  const pesoTotal = tarefas.reduce((s, t) => s + Number(t.peso), 0)
  const pesoBase = tarefas.reduce((s, t) => s + Number(t.linha_base_peso ?? 0), 0)
  const datas: string[] = []
  for (let d = paraDia(inicio); d <= paraDia(fim); d += 7) datas.push(deDia(d))
  if (datas[datas.length - 1] !== fim) datas.push(fim)
  if (hoje > inicio && hoje < fim && !datas.includes(hoje)) { datas.push(hoje); datas.sort() }
  return datas.map((data) => ({
    data,
    previsto: arred(tarefas.reduce((s, t) => s + Number(t.peso) * previstoNaData(t.inicio, t.fim, t.tipo, data), 0) / pesoTotal),
    linhaBase: temBase && pesoBase ? arred(tarefas.reduce((s, t) => s + Number(t.linha_base_peso ?? 0) * previstoNaData(t.linha_base_inicio, t.linha_base_fim, t.tipo, data), 0) / pesoBase) : null,
    realizado: data <= hoje ? arred(tarefas.reduce((s, t) => s + Number(t.peso) * realizadoNaData(t, data, hoje), 0) / pesoTotal) : null,
  }))
}

export interface IndicadoresCronograma {
  previstoHoje: number; realizado: number; desvio: number; atrasadas: number; criticas: number
  inicio: string | null; termino: string | null; terminoBase: string | null; semDatas: number
}

export function indicadoresCronograma(itens: CronogramaTarefa[], hoje: string): IndicadoresCronograma {
  const tarefas = itens.filter((t) => ativo(t) && folha(t))
  const datadas = tarefas.filter(comDatas)
  const peso = datadas.reduce((s, t) => s + Number(t.peso), 0)
  const previstoHoje = peso ? arred(datadas.reduce((s, t) => s + Number(t.peso) * previstoNaData(t.inicio, t.fim, t.tipo, hoje), 0) / peso) : 0
  const realizado = peso ? arred(datadas.reduce((s, t) => s + Number(t.peso) * Number(t.percentual), 0) / peso) : 0
  const cpm = calcularCpm(itens)
  const max = (v: (string | null | undefined)[]) => v.filter(Boolean).sort().pop() ?? null
  return {
    previstoHoje, realizado, desvio: arred(realizado - previstoHoje),
    atrasadas: datadas.filter((t) => t.fim! < hoje && Number(t.percentual) < 100).length,
    criticas: [...cpm.values()].filter((c) => c.critica).length,
    inicio: datadas.map((t) => t.inicio).sort()[0] ?? null,
    termino: max(datadas.map((t) => t.fim)),
    terminoBase: max(datadas.map((t) => t.linha_base_fim)),
    semDatas: tarefas.length - datadas.length,
  }
}

/** Ordem para inserir entre dois irmãos (ou no fim) */
export const proximaOrdem = (irmaos: CronogramaTarefa[]) => (irmaos.length ? Math.max(...irmaos.map((t) => Number(t.ordem))) + 1 : 1)

/** A tarefa `id`, com estas predecessoras, criaria uma dependência circular? */
export function criaCiclo(itens: CronogramaTarefa[], id: string, predecessoras: { id: string }[]): boolean {
  const preds = new Map(itens.map((t) => [t.id, (t.predecessoras ?? []).map((p) => p.id)]))
  preds.set(id, predecessoras.map((p) => p.id))
  const visto = new Set<string>()
  const pilha = [...preds.get(id)!]
  while (pilha.length) {
    const atual = pilha.pop()!
    if (atual === id) return true
    if (visto.has(atual)) continue
    visto.add(atual)
    pilha.push(...(preds.get(atual) ?? []))
  }
  return false
}

/** Ids do item e de todos os itens abaixo dele (para não mover um grupo para dentro de si) */
export function descendentes(itens: CronogramaTarefa[], id: string): Set<string> {
  const r = new Set([id])
  let mudou = true
  while (mudou) { mudou = false; for (const t of itens) if (t.parent_id && r.has(t.parent_id) && !r.has(t.id)) { r.add(t.id); mudou = true } }
  return r
}
