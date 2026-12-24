// Formulários personalizados: validação espelhada do servidor, exportação e resumo.
import type { CampoFormulario, FormularioResposta, ValorResposta } from './types'

export const vazio = (v: ValorResposta | undefined) => v == null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0)

/** Mesmas regras do servidor (fn_pendencia_respostas): devolve as pendências para o envio. */
export function pendencias(campos: CampoFormulario[], r: Record<string, ValorResposta>): string[] {
  const out: string[] = []
  for (const c of campos) {
    if (c.tipo === 'secao') continue
    const v = r[c.id]
    if (vazio(v)) { if (c.obrigatorio) out.push(`Campo obrigatório: ${c.rotulo}`); continue }
    if (c.tipo === 'numero' && (typeof v !== 'number' || !Number.isFinite(v))) out.push(`Número inválido: ${c.rotulo}`)
    if (c.tipo === 'sim_nao' && typeof v !== 'boolean') out.push(`Resposta inválida: ${c.rotulo}`)
    if (c.tipo === 'data' && (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v))) out.push(`Data inválida: ${c.rotulo}`)
    if (c.tipo === 'escolha' && !(c.opcoes ?? []).includes(v as string)) out.push(`Opção inválida: ${c.rotulo}`)
    if (c.tipo === 'multipla' && (!Array.isArray(v) || v.some((x) => !(c.opcoes ?? []).includes(x)))) out.push(`Opção inválida: ${c.rotulo}`)
  }
  return out
}

/** Problemas na estrutura de um modelo (mesmas regras do servidor). */
export function problemasModelo(campos: CampoFormulario[]): string[] {
  const out: string[] = []
  if (!campos.length) out.push('Inclua ao menos um campo')
  const ids = new Set<string>()
  campos.forEach((c, k) => {
    if (ids.has(c.id)) out.push(`Campo ${k + 1}: identificador repetido`)
    ids.add(c.id)
    if (c.rotulo.trim().length < 2) out.push(`Campo ${k + 1}: informe o rótulo`)
    if ((c.tipo === 'escolha' || c.tipo === 'multipla') && (c.opcoes ?? []).filter((o) => o.trim()).length < 2) out.push(`Campo ${k + 1}: informe ao menos 2 opções`)
  })
  return out
}

export function textoResposta(c: CampoFormulario, v: ValorResposta | undefined): string {
  if (vazio(v)) return ''
  if (c.tipo === 'sim_nao') return v ? 'Sim' : 'Não'
  if (c.tipo === 'numero') return Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 6 })
  if (c.tipo === 'data') { const [a, m, d] = String(v).split('-'); return `${d}/${m}/${a}` }
  if (Array.isArray(v)) return v.join('; ')
  return String(v)
}

/** Tabela (cabeçalho + linhas) com uma coluna por campo, para Excel/CSV. Campos de versões antigas entram pelo rótulo. */
export function tabelaRespostas(lista: FormularioResposta[], obras: Map<string, string>): (string | number | null)[][] {
  const colunas: { id: string; rotulo: string; tipo: CampoFormulario['tipo'] }[] = []
  for (const r of lista) for (const c of r.campos) if (c.tipo !== 'secao' && !colunas.some((x) => x.id === c.id)) colunas.push({ id: c.id, rotulo: c.rotulo, tipo: c.tipo })
  const cab = ['Nº', 'Obra', 'Data', 'Situação', 'Versão do modelo', ...colunas.map((c) => c.rotulo)]
  const linhas = lista.map((r) => [r.numero ?? null, obras.get(r.obra_id) ?? '', r.data.split('-').reverse().join('/'), r.status, r.modelo_versao ?? null,
    ...colunas.map((col) => { const c = r.campos.find((x) => x.id === col.id); const v = r.respostas[col.id]; return !c ? '' : c.tipo === 'numero' && typeof v === 'number' ? v : textoResposta(c, v) })])
  return [cab, ...linhas]
}

export const novoIdCampo = (rotulo: string, existentes: string[]) => {
  const base = rotulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'campo'
  let id = base, k = 2
  while (existentes.includes(id)) id = `${base}_${k++}`
  return id
}
