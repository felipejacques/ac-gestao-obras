// PDF da ordem de serviço

import type { Assinatura, Empresa, Obra, OrdemServico } from './types'
import { PRIORIDADES_OS, STATUS_OS, TIPOS_OS } from './types'
import { data, dataHora, numero } from './format'
import { formatarDuracao, rotuloOs } from './os'
import { criarPdf, type FotoPdf } from './pdfBase'

const EVENTO: Record<string, string> = {
  iniciar: 'Início', pausar: 'Pausa', retomar: 'Retomada', finalizar: 'Finalização', reabrir: 'Reabertura', aprovar: 'Aprovação', cancelar: 'Cancelamento',
}

export async function gerarPdfOs(d: { os: OrdemServico; obra: Obra | undefined; empresa: Empresa | null; logo: string | null; fotos: FotoPdf[]; assinaturas: Assinatura[]; nomes: Map<string, string>; geradoPor: string }): Promise<Blob> {
  const o = d.os
  const p = await criarPdf({ titulo: 'ORDEM DE SERVIÇO', linhas: [`${rotuloOs(o)} - ${STATUS_OS[o.status].rotulo}`], empresa: d.empresa, logo: d.logo })
  const nome = (id: string | null | undefined) => (id ? d.nomes.get(id) ?? '-' : '-')

  p.secao('Identificação')
  p.pares([
    ['Obra', `${d.obra?.nome ?? ''}${d.obra?.codigo ? ` (${d.obra.codigo})` : ''}`],
    ['Cliente', d.obra?.cliente_nome ?? ''],
    ['Serviço', o.titulo],
    ['Tipo / prioridade', `${TIPOS_OS[o.tipo] ?? o.tipo} - ${PRIORIDADES_OS[o.prioridade]?.rotulo ?? o.prioridade}`],
    ['Local', o.local ?? ''],
    ['Responsável', nome(o.responsavel_id)],
    ['Equipe', o.equipe.map(nome).join(', ')],
    ['Previsão / prazo', `${data(o.data_prevista)} / ${data(o.prazo)}`],
    ['Início da execução', dataHora(o.iniciado_em)],
    ['Finalização', dataHora(o.finalizado_em)],
    ['Tempo trabalhado', formatarDuracao(o.tempo_execucao_min)],
    ['Status', STATUS_OS[o.status].rotulo + (o.motivo_status ? ` (${o.motivo_status})` : '')],
  ])
  if (o.descricao) { p.secao('Descrição do serviço'); p.texto(o.descricao) }

  p.secao('Checklist')
  if (o.checklist.length) p.tabela(['Item', 'Concluído'], [8, 2], o.checklist.map((i) => [i.item, i.feito ? 'Sim' : 'Não']))
  else p.vazio()

  p.secao('Materiais utilizados')
  if (o.materiais.length) p.tabela(['Material', 'Qtd.', 'Un.'], [7, 1.5, 1.5], o.materiais.map((m) => [m.descricao, numero(m.quantidade), m.unidade]))
  else p.vazio()

  p.secao('Relato da execução')
  p.texto(o.relato_execucao || 'Não informado.')
  if (o.pendencias) { p.secao('Pendências'); p.texto(o.pendencias) }

  p.secao('Histórico da execução')
  if (o.execucao.length) p.tabela(['Evento', 'Quando (aparelho)', 'Registrado no servidor', 'Por', 'Observação'], [2, 2.5, 2.5, 2.5, 4],
    o.execucao.map((e) => [EVENTO[e.evento] ?? e.evento, dataHora(e.em), dataHora(e.registrado_em), e.membro ? d.nomes.get(e.membro) ?? '-' : '-',
      [e.motivo, e.latitude != null ? `${e.latitude}, ${e.longitude}` : ''].filter(Boolean).join(' - ')]))
  else p.vazio()

  await p.fotos(d.fotos)
  await p.assinaturas(d.assinaturas, 'da OS')
  return p.finalizar(`${rotuloOs(o)} - ${o.titulo} - ${d.obra?.nome ?? ''}`, d.geradoPor)
}
