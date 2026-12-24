// Agenda consolidada: junta o que já tem data nos módulos (nada é inventado aqui).
import type { Atividade, Colaborador, CronogramaTarefa, Documento, EventoCalendario, OrdemServico } from './types'
import { feriadosNacionais, situacaoQualificacao } from './equipes'

export type OrigemAgenda = 'evento' | 'feriado' | 'os' | 'atividade' | 'marco' | 'tarefa' | 'documento' | 'qualificacao'
export interface ItemAgenda { id: string; data: string; fim?: string | null; hora?: string | null; titulo: string; origem: OrigemAgenda; obraId: string | null; rota: string | null; alerta?: boolean; detalhe?: string }

export const ORIGENS: Record<OrigemAgenda, { rotulo: string; cor: string }> = {
  evento: { rotulo: 'Evento', cor: 'bg-primaria-clara text-texto border-primaria' },
  feriado: { rotulo: 'Feriado', cor: 'bg-stone-200 text-stone-800 border-stone-400 dark:bg-stone-700 dark:text-stone-100' },
  os: { rotulo: 'OS', cor: 'bg-sky-100 text-sky-900 border-sky-400 dark:bg-sky-900/40 dark:text-sky-100' },
  atividade: { rotulo: 'Atividade', cor: 'bg-violet-100 text-violet-900 border-violet-400 dark:bg-violet-900/40 dark:text-violet-100' },
  marco: { rotulo: 'Marco', cor: 'bg-amber-100 text-amber-900 border-amber-500 dark:bg-amber-900/40 dark:text-amber-100' },
  tarefa: { rotulo: 'Fim de tarefa', cor: 'bg-emerald-100 text-emerald-900 border-emerald-500 dark:bg-emerald-900/40 dark:text-emerald-100' },
  documento: { rotulo: 'Validade de documento', cor: 'bg-rose-100 text-rose-900 border-rose-400 dark:bg-rose-900/40 dark:text-rose-100' },
  qualificacao: { rotulo: 'Validade de qualificação', cor: 'bg-rose-100 text-rose-900 border-rose-400 dark:bg-rose-900/40 dark:text-rose-100' },
}

const diaLocal = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const horaLocal = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }

export interface FontesAgenda {
  eventos?: EventoCalendario[]; os?: OrdemServico[]; atividades?: Atividade[]; cronograma?: CronogramaTarefa[]; documentos?: Documento[]; colaboradores?: Colaborador[]
}

/** Monta a agenda do intervalo [de, ate] (datas AAAA-MM-DD). */
export function montarAgenda(f: FontesAgenda, de: string, ate: string, hoje: string): ItemAgenda[] {
  const out: ItemAgenda[] = []
  const dentro = (d: string | null | undefined, fim?: string | null) => !!d && d <= ate && (fim ?? d) >= de
  for (const e of f.eventos ?? []) {
    if (e.arquivado_em) continue
    const d = diaLocal(e.inicio), fim = e.fim ? diaLocal(e.fim) : null
    if (dentro(d, fim)) out.push({ id: `ev-${e.id}`, data: d, fim, hora: e.dia_inteiro ? null : horaLocal(e.inicio), titulo: e.titulo, origem: e.tipo === 'feriado' ? 'feriado' : 'evento', obraId: e.obra_id, rota: null, detalhe: e.local ?? undefined })
  }
  const anos = new Set<number>(); for (let a = Number(de.slice(0, 4)); a <= Number(ate.slice(0, 4)); a++) anos.add(a)
  for (const a of anos) for (const h of feriadosNacionais(a)) if (dentro(h.data)) out.push({ id: `fer-${h.data}`, data: h.data, titulo: h.nome + (h.facultativo ? ' (ponto facultativo)' : ''), origem: 'feriado', obraId: null, rota: null })
  for (const o of f.os ?? []) {
    if (o.arquivado_em || o.status === 'cancelada' || o.status === 'aprovada') continue
    const d = o.prazo ?? o.data_prevista
    if (dentro(d)) out.push({ id: `os-${o.id}`, data: d!, titulo: `${o.numero ? `OS ${o.numero} · ` : ''}${o.titulo}`, origem: 'os', obraId: o.obra_id, rota: `/os/${o.id}`, alerta: d! < hoje && o.status !== 'finalizada', detalhe: o.prazo ? 'Prazo' : 'Data prevista' })
  }
  for (const a of f.atividades ?? []) {
    if (a.arquivado_em || a.status === 'concluida' || a.status === 'cancelada') continue
    if (dentro(a.data_fim)) out.push({ id: `at-${a.id}`, data: a.data_fim!, titulo: a.titulo, origem: 'atividade', obraId: a.obra_id, rota: `/atividades?obra=${a.obra_id}`, alerta: a.data_fim! < hoje, detalhe: 'Data de término' })
  }
  for (const t of f.cronograma ?? []) {
    if (t.arquivado_em || t.tipo === 'grupo' || !t.fim) continue
    if (t.tipo === 'marco' ? dentro(t.inicio) : dentro(t.fim)) out.push({ id: `cr-${t.id}`, data: t.tipo === 'marco' ? t.inicio! : t.fim, titulo: t.nome, origem: t.tipo === 'marco' ? 'marco' : 'tarefa', obraId: t.obra_id, rota: `/planejamento?obra=${t.obra_id}`, alerta: t.fim < hoje && Number(t.percentual) < 100 })
  }
  for (const d of f.documentos ?? []) {
    if (d.arquivado_em || !d.validade) continue
    if (dentro(d.validade)) out.push({ id: `doc-${d.id}`, data: d.validade, titulo: `Vence: ${d.titulo}`, origem: 'documento', obraId: d.obra_id, rota: `/documentos?obra=${d.obra_id}`, alerta: d.validade < hoje })
  }
  for (const c of f.colaboradores ?? []) {
    if (c.arquivado_em || !c.ativo) continue
    for (const q of c.qualificacoes ?? []) if (q.validade && dentro(q.validade)) {
      out.push({ id: `q-${c.id}-${q.nome}`, data: q.validade, titulo: `Vence ${q.nome}: ${c.nome}`, origem: 'qualificacao', obraId: null, rota: '/equipes', alerta: situacaoQualificacao(q, hoje).situacao === 'vencida' })
    }
  }
  return out.sort((a, b) => a.data.localeCompare(b.data) || (a.hora ?? '').localeCompare(b.hora ?? '') || a.titulo.localeCompare(b.titulo))
}

/** Semanas (domingo a sábado) que cobrem o mês. */
export function gradeMes(ano: number, mes: number): string[][] {
  const pad = (n: number) => String(n).padStart(2, '0')
  const primeiro = new Date(Date.UTC(ano, mes - 1, 1)), inicio = new Date(primeiro); inicio.setUTCDate(1 - primeiro.getUTCDay())
  const semanas: string[][] = []
  const cur = new Date(inicio)
  do {
    const s: string[] = []
    for (let i = 0; i < 7; i++) { s.push(`${cur.getUTCFullYear()}-${pad(cur.getUTCMonth() + 1)}-${pad(cur.getUTCDate())}`); cur.setUTCDate(cur.getUTCDate() + 1) }
    semanas.push(s)
  } while (cur.getUTCMonth() === mes - 1)
  return semanas
}
export const itensDoDia = (itens: ItemAgenda[], dia: string) => itens.filter((i) => i.data === dia || (i.fim && i.data <= dia && i.fim >= dia))
