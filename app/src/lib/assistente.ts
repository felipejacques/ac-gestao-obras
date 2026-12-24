// Assistente da obra: análises determinísticas sobre os registros existentes.
// Nada aqui inventa informação: cada ponto de atenção cita o dado que o originou,
// e o resumo semanal só soma, conta e lista o que foi registrado.
import type { ContratoItem, CronogramaTarefa, Documento, EntregaEpi, Lancamento, Medicao, Obra, Ocorrencia, OrdemServico, PermissaoTrabalho, Rdo } from './types'
import { totaisMaoObra } from './rdo'
import { valorContrato } from './medicoes'
import { situacaoEpi, situacaoPt } from './seguranca'

export type Gravidade = 'alta' | 'media' | 'baixa'
export interface PontoAtencao { id: string; gravidade: Gravidade; area: string; titulo: string; detalhe: string; rota: string }

export interface DadosObra {
  obra: Obra
  rdos: Rdo[]
  ocorrencias: Ocorrencia[]
  os: OrdemServico[]
  cronograma: CronogramaTarefa[]
  documentos: Documento[]
  epis: EntregaEpi[]
  pts: PermissaoTrabalho[]
  medicoes: Medicao[]
  itens: ContratoItem[]
  lancamentos: Lancamento[]
}

const br = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
const diasEntre = (a: string, b: string) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86_400_000)
const somarDias = (iso: string, n: number) => { const d = new Date(iso.slice(0, 10) + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const diaSemana = (iso: string) => new Date(iso.slice(0, 10) + 'T12:00:00Z').getUTCDay()
const pct = (x: number) => `${x.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
const vigentes = <T extends { arquivado_em?: string | null }>(l: T[]) => l.filter((x) => !x.arquivado_em)
const rdosValidos = (l: Rdo[]) => vigentes(l).filter((r) => !r.substituido_por)

/** Dias úteis (segunda a sexta) sem diário, entre o início e ontem, limitado aos últimos `janela` dias. */
export function diasSemRdo(obra: Pick<Obra, 'data_inicio_real' | 'data_inicio_prevista' | 'status'>, rdos: Rdo[], hoje: string, janela = 30) {
  if (obra.status !== 'em_andamento') return []
  const inicioObra = obra.data_inicio_real ?? obra.data_inicio_prevista
  if (!inicioObra) return []
  const limite = somarDias(hoje, -janela)
  const inicio = inicioObra > limite ? inicioObra : limite
  const comRdo = new Set(rdosValidos(rdos).map((r) => r.data))
  const faltam: string[] = []
  for (let d = inicio; d < hoje; d = somarDias(d, 1)) {
    const s = diaSemana(d)
    if (s !== 0 && s !== 6 && !comRdo.has(d)) faltam.push(d)
  }
  return faltam
}

const impraticavelODia = (r: Rdo) => {
  const ps = [r.clima?.manha, r.clima?.tarde].filter(Boolean)
  return ps.length > 0 && ps.every((p) => p?.condicao === 'impraticavel')
}

/** Cruza os registros da obra e devolve o que merece atenção, do mais grave ao mais leve. */
export function pontosDeAtencao(d: DadosObra, hoje: string): PontoAtencao[] {
  const p: PontoAtencao[] = []
  const add = (x: PontoAtencao) => p.push(x)
  const rdos = rdosValidos(d.rdos)

  // Diário de obra
  const faltam = diasSemRdo(d.obra, rdos, hoje)
  if (faltam.length) add({ id: 'rdo-faltante', gravidade: faltam.length >= 3 ? 'alta' : 'media', area: 'Diário de obra',
    titulo: `${faltam.length} dia(s) útil(eis) sem diário nos últimos 30 dias`,
    detalhe: `${faltam.length > 8 ? 'Mais recentes: ' : 'Datas: '}${faltam.slice(-8).map(br).join(', ')}${faltam.length > 8 ? ` (e mais ${faltam.length - 8} anterior(es))` : ''}. Sem o diário, o dia fica sem registro de efetivo, clima e serviços.`, rota: '/rdos/novo' })
  for (const r of rdos) {
    const t = totaisMaoObra(r)
    const rotulo = `RDO nº ${r.numero ?? '—'} (${br(r.data)})`
    const servicos = (r.atividades ?? []).filter((a) => a.situacao === 'em_andamento' || a.situacao === 'concluida' || a.situacao === 'iniciada')
    if (t.efetivo === 0 && servicos.length > 0) add({ id: `rdo-sem-efetivo-${r.id}`, gravidade: 'media', area: 'Diário de obra',
      titulo: `${rotulo}: serviços executados sem efetivo registrado`, detalhe: `${servicos.length} serviço(s) em andamento ou concluído(s) e nenhuma pessoa presente na mão de obra.`, rota: `/rdos/${r.id}` })
    const longa = (r.mao_obra ?? []).find((l) => Number(l.horas) > 12)
    if (longa) add({ id: `rdo-horas-${r.id}`, gravidade: 'media', area: 'Diário de obra',
      titulo: `${rotulo}: jornada acima de 12 h`, detalhe: `${longa.funcao}: ${String(longa.horas).replace('.', ',')} h informadas. Confira se não houve erro de digitação (limite legal com horas extras: 10 h).`, rota: `/rdos/${r.id}` })
    if (impraticavelODia(r) && !d.ocorrencias.some((o) => o.tipo === 'clima' && o.ocorrida_em?.slice(0, 10) === r.data) && !(r.ocorrencias ?? []).some((o) => o.tipo === 'clima'))
      add({ id: `rdo-clima-${r.id}`, gravidade: 'baixa', area: 'Diário de obra', titulo: `${rotulo}: dia impraticável sem ocorrência de clima`,
        detalhe: 'Manhã e tarde marcadas como impraticáveis. Registrar a ocorrência ajuda a justificar prorrogação de prazo.', rota: `/rdos/${r.id}` })
  }

  // Cronograma × prazo
  const folhas = vigentes(d.cronograma).filter((t) => t.tipo !== 'grupo' && !d.cronograma.some((f) => f.parent_id === t.id))
  const atrasadas = folhas.filter((t) => t.fim && t.fim < hoje && Number(t.percentual) < 100)
  if (atrasadas.length) add({ id: 'cron-atraso', gravidade: atrasadas.length >= 5 ? 'alta' : 'media', area: 'Planejamento',
    titulo: `${atrasadas.length} tarefa(s) do cronograma com término vencido`,
    detalhe: atrasadas.slice(0, 5).map((t) => `${t.nome} (fim ${br(t.fim!)}, ${pct(Number(t.percentual))})`).join('; ') + (atrasadas.length > 5 ? '; …' : ''), rota: '/planejamento' })
  if (d.obra.data_conclusao_prevista && d.obra.data_conclusao_prevista < hoje && d.obra.status === 'em_andamento')
    add({ id: 'obra-prazo', gravidade: 'alta', area: 'Planejamento', titulo: `Prazo da obra vencido em ${br(d.obra.data_conclusao_prevista)}`,
      detalhe: `Avanço físico registrado: ${pct(Number(d.obra.percentual_conclusao ?? 0))}. Atualize a data prevista ou registre o aditivo.`, rota: `/obras/${d.obra.id}` })

  // Medição × avanço físico
  const contrato = valorContrato(d.itens)
  const medido = vigentes(d.medicoes).filter((m) => ['enviada', 'aprovada', 'faturada'].includes(m.status)).reduce((a, m) => a + Number(m.valor_bruto ?? 0), 0)
  if (contrato > 0 && medido > 0) {
    const fin = (medido / contrato) * 100, fis = Number(d.obra.percentual_conclusao ?? 0)
    if (fin - fis > 10) add({ id: 'med-adiantada', gravidade: 'alta', area: 'Medições',
      titulo: `Medição financeira à frente do avanço físico (${pct(fin)} × ${pct(fis)})`,
      detalhe: 'O valor medido supera em mais de 10 pontos o avanço físico do cronograma. Confira se o cronograma está atualizado ou se houve medição antecipada.', rota: '/medicoes' })
  }
  for (const m of vigentes(d.medicoes)) {
    if (m.status === 'enviada' && m.enviada_em && diasEntre(m.enviada_em, hoje) > 7) add({ id: `med-aprov-${m.id}`, gravidade: 'media', area: 'Medições',
      titulo: `Medição nº ${m.numero} aguardando aprovação há ${diasEntre(m.enviada_em, hoje)} dias`, detalhe: `Enviada em ${br(m.enviada_em)}.`, rota: '/medicoes' })
    if (m.status === 'rascunho' && diasEntre(m.periodo_fim, hoje) > 10) add({ id: `med-rasc-${m.id}`, gravidade: 'baixa', area: 'Medições',
      titulo: `Medição nº ${m.numero} em rascunho com período encerrado em ${br(m.periodo_fim)}`, detalhe: 'Enquanto não for enviada, o valor não entra no faturamento.', rota: '/medicoes' })
  }

  // Ocorrências e OS
  for (const o of vigentes(d.ocorrencias).filter((x) => ['aberta', 'em_tratativa'].includes(x.status))) {
    if (o.prazo_tratativa && o.prazo_tratativa < hoje) add({ id: `oc-prazo-${o.id}`, gravidade: o.gravidade === 'alta' || o.gravidade === 'critica' ? 'alta' : 'media', area: 'Ocorrências',
      titulo: `Ocorrência nº ${o.numero} com tratativa vencida`, detalhe: `${o.titulo}. Prazo: ${br(o.prazo_tratativa)}.`, rota: `/ocorrencias/${o.id}` })
    else if ((o.gravidade === 'alta' || o.gravidade === 'critica') && !o.responsavel_id) add({ id: `oc-resp-${o.id}`, gravidade: 'alta', area: 'Ocorrências',
      titulo: `Ocorrência nº ${o.numero} de gravidade ${o.gravidade} sem responsável`, detalhe: o.titulo, rota: `/ocorrencias/${o.id}` })
  }
  for (const o of vigentes(d.os).filter((x) => x.status === 'finalizada' && x.finalizado_em && diasEntre(x.finalizado_em!, hoje) > 3))
    add({ id: `os-aprov-${o.id}`, gravidade: 'baixa', area: 'Ordens de serviço', titulo: `OS nº ${o.numero} finalizada há ${diasEntre(o.finalizado_em!, hoje)} dias sem aprovação`, detalhe: o.titulo, rota: `/os/${o.id}` })

  // Documentos, segurança e financeiro
  for (const doc of vigentes(d.documentos).filter((x) => !x.substituido_por && x.validade)) {
    if (doc.validade! < hoje) add({ id: `doc-venc-${doc.id}`, gravidade: 'alta', area: 'Documentos', titulo: `Documento vencido: ${doc.titulo}`, detalhe: `Validade: ${br(doc.validade!)}.`, rota: `/documentos?obra=${doc.obra_id}` })
    else if (diasEntre(hoje, doc.validade!) <= 15) add({ id: `doc-vence-${doc.id}`, gravidade: 'media', area: 'Documentos', titulo: `Documento vence em ${diasEntre(hoje, doc.validade!)} dia(s): ${doc.titulo}`, detalhe: `Validade: ${br(doc.validade!)}.`, rota: `/documentos?obra=${doc.obra_id}` })
  }
  const trocar = d.epis.filter((e) => situacaoEpi(e, hoje) === 'trocar')
  if (trocar.length) add({ id: 'epi-troca', gravidade: 'media', area: 'Segurança', titulo: `${trocar.length} EPI(s) com troca vencida`,
    detalhe: [...new Set(trocar.map((e) => e.epi))].slice(0, 6).join(', '), rota: '/seguranca?aba=epi' })
  const agora = new Date(hoje + 'T23:59:00')
  for (const pt of d.pts.filter((x) => situacaoPt(x, agora) === 'vencida' && new Date(x.fim) < new Date(hoje + 'T00:00:00')))
    add({ id: `pt-${pt.id}`, gravidade: 'media', area: 'Segurança', titulo: `PT nº ${pt.numero} liberada e não encerrada após o fim da janela`, detalhe: `${pt.atividade}. Fim: ${br(pt.fim)}.`, rota: '/seguranca?aba=pt' })
  const vencidos = vigentes(d.lancamentos).filter((l) => l.natureza === 'pagar' && l.situacao !== 'liquidado' && l.situacao !== 'cancelado' && l.vencimento && l.vencimento < hoje)
  if (vencidos.length) add({ id: 'fin-vencidos', gravidade: 'alta', area: 'Financeiro', titulo: `${vencidos.length} conta(s) a pagar vencida(s) em aberto`,
    detalhe: `Total: ${vencidos.reduce((a, l) => a + Number(l.valor), 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`, rota: '/financeiro' })

  const ordem: Record<Gravidade, number> = { alta: 0, media: 1, baixa: 2 }
  return p.sort((a, b) => ordem[a.gravidade] - ordem[b.gravidade])
}

export interface ResumoSemana {
  inicio: string; fim: string; diarios: number; diasImpraticaveis: number; efetivoMedio: number; efetivoMaximo: number; hh: number
  servicosConcluidos: string[]; servicosEmAndamento: string[]; materiais: string[]
  ocorrenciasAbertas: number; ocorrenciasResolvidas: number; ocorrenciasNoPeriodo: string[]; avancoFisico: number
  texto: string
}

/** Segunda-feira da semana de `dia`. */
export function inicioDaSemana(dia: string) {
  const s = diaSemana(dia)
  return somarDias(dia, s === 0 ? -6 : 1 - s)
}

/** Consolida os diários e ocorrências de uma semana. Só conta o que foi registrado. */
export function resumoSemana(obra: Pick<Obra, 'nome' | 'percentual_conclusao'>, rdos: Rdo[], ocorrencias: Ocorrencia[], inicio: string): ResumoSemana {
  const fim = somarDias(inicio, 6)
  const da = rdosValidos(rdos).filter((r) => r.data >= inicio && r.data <= fim).sort((a, b) => a.data.localeCompare(b.data))
  const totais = da.map(totaisMaoObra)
  const efetivos = totais.map((t) => t.efetivo)
  const hh = Math.round(totais.reduce((a, t) => a + t.hh, 0) * 10) / 10
  const efetivoMedio = efetivos.length ? Math.round((efetivos.reduce((a, b) => a + b, 0) / efetivos.length) * 10) / 10 : 0
  const unicos = (l: string[]) => [...new Set(l.map((x) => x.trim()).filter(Boolean))]
  const concluidos = unicos(da.flatMap((r) => (r.atividades ?? []).filter((a) => a.situacao === 'concluida').map((a) => a.descricao + (a.local ? ` (${a.local})` : ''))))
  const andamento = unicos(da.flatMap((r) => (r.atividades ?? []).filter((a) => a.situacao !== 'concluida').map((a) => a.descricao + (a.local ? ` (${a.local})` : ''))))
    .filter((x) => !concluidos.includes(x))
  const materiais = unicos(da.flatMap((r) => (r.materiais ?? []).map((m) => `${m.descricao}: ${String(m.quantidade).replace('.', ',')} ${m.unidade}`)))
  const ocs = vigentes(ocorrencias)
  const noPeriodo = ocs.filter((o) => (o.ocorrida_em ?? o.criado_em ?? '').slice(0, 10) >= inicio && (o.ocorrida_em ?? o.criado_em ?? '').slice(0, 10) <= fim)
  const resolvidas = ocs.filter((o) => o.resolvida_em && o.resolvida_em.slice(0, 10) >= inicio && o.resolvida_em.slice(0, 10) <= fim).length
  const abertas = ocs.filter((o) => ['aberta', 'em_tratativa'].includes(o.status)).length
  const imprat = da.filter(impraticavelODia).length
  const avanco = Number(obra.percentual_conclusao ?? 0)

  const n = (x: number) => x.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  const linhas: string[] = []
  linhas.push(`Resumo da semana de ${br(inicio)} a ${br(fim)} — ${obra.nome}`)
  if (!da.length) linhas.push('Nenhum diário de obra registrado no período.')
  else {
    linhas.push(`${da.length} diário(s) registrado(s)${imprat ? `, ${imprat} dia(s) impraticável(eis) por clima` : ''}. Efetivo médio de ${n(efetivoMedio)} pessoa(s) por dia (máximo ${Math.max(...efetivos)}), total de ${n(hh)} homem-hora.`)
    if (concluidos.length) linhas.push(`Serviços concluídos: ${concluidos.join('; ')}.`)
    if (andamento.length) linhas.push(`Serviços em andamento: ${andamento.join('; ')}.`)
    if (materiais.length) linhas.push(`Materiais recebidos: ${materiais.join('; ')}.`)
  }
  linhas.push(noPeriodo.length ? `Ocorrências registradas na semana: ${noPeriodo.map((o) => `nº ${o.numero} ${o.titulo}`).join('; ')}.` : 'Nenhuma ocorrência registrada na semana.')
  linhas.push(`${resolvidas} ocorrência(s) resolvida(s) na semana; ${abertas} em aberto na obra. Avanço físico acumulado: ${pct(avanco)}.`)
  return {
    inicio, fim, diarios: da.length, diasImpraticaveis: imprat, efetivoMedio, efetivoMaximo: efetivos.length ? Math.max(...efetivos) : 0, hh,
    servicosConcluidos: concluidos, servicosEmAndamento: andamento, materiais, ocorrenciasAbertas: abertas, ocorrenciasResolvidas: resolvidas,
    ocorrenciasNoPeriodo: noPeriodo.map((o) => `nº ${o.numero} ${o.titulo}`), avancoFisico: avanco, texto: linhas.join('\n\n'),
  }
}
