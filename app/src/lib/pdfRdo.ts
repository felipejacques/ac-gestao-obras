// PDF do RDO

import type { Assinatura, Empresa, Obra, Rdo } from './types'
import { ROTULO_SITUACAO, STATUS_RDO, TEMPOS } from './types'
import { data, numero } from './format'
import { horasDaLinha, horasEmHHMM, horasJornada, rotuloRdo, totaisMaoObra } from './rdo'
import { criarPdf, type FotoPdf } from './pdfBase'

export interface DadosPdfRdo {
  rdo: Rdo
  obra: Obra | undefined
  empresa: Empresa | null
  logo: string | null
  fotos: FotoPdf[]
  /** foto escolhida como capa (ou a primeira) */
  capa?: FotoPdf | null
  assinaturas: Assinatura[]
  geradoPor: string
}

const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']
const dias = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000)
/** Prazos contados até a data do RDO (não até hoje), só com as datas cadastradas na obra */
function prazosNaData(o: Obra | undefined, dia: string): [string, string][] {
  const inicio = o?.data_inicio_real ?? o?.data_inicio_prevista, fim = o?.data_conclusao_prevista
  const out: [string, string][] = [['Dia da semana', DIAS[new Date(`${dia}T12:00:00Z`).getUTCDay()]]]
  if (inicio && fim) out.push(['Prazo contratual', `${dias(inicio, fim)} dias`])
  if (inicio) out.push(['Prazo decorrido', `${Math.max(0, dias(inicio, dia))} dias`])
  if (fim) { const v = dias(dia, fim); out.push(['Prazo a vencer', v >= 0 ? `${v} dias` : `vencido há ${-v} dias`]) }
  return out
}

export async function gerarPdfRdo(d: DadosPdfRdo): Promise<Blob> {
  const r = d.rdo
  const p = await criarPdf({ titulo: 'RELATÓRIO DIÁRIO DE OBRA', linhas: [`${rotuloRdo(r)} - ${data(r.data)}`], empresa: d.empresa, logo: d.logo })

  await p.capa(d.capa)

  p.secao('Identificação')
  const jornada = horasJornada(r.hora_inicio, r.hora_fim, r.intervalo_min)
  p.pares([
    ['Obra', `${d.obra?.nome ?? ''}${d.obra?.codigo ? ` (${d.obra.codigo})` : ''}`],
    ['Cliente', d.obra?.cliente_nome ?? ''],
    ['Endereço', [d.obra?.endereco, d.obra?.cidade && `${d.obra.cidade}/${d.obra?.estado ?? ''}`].filter(Boolean).join(' - ')],
    ['Responsável técnico', [d.obra?.responsavel_tecnico, d.obra?.crea].filter(Boolean).join(' - ')],
    ['Data', data(r.data)],
    ['Status', STATUS_RDO[r.status].rotulo + (r.revisao > 0 ? ` (revisão ${r.revisao}: ${r.motivo_revisao ?? ''})` : '')],
    ['Expediente', r.hora_inicio && r.hora_fim ? `${r.hora_inicio.slice(0, 5)} às ${r.hora_fim.slice(0, 5)}, intervalo ${r.intervalo_min ?? 0} min` : ''],
    ['Horas da jornada', jornada !== null ? `${numero(jornada)} h` : ''],
    ...prazosNaData(d.obra, r.data),
  ])

  p.secao('Clima')
  const per = (x?: { tempo: string | null; condicao: string | null }) => x?.tempo || x?.condicao
    ? `${x.tempo ? TEMPOS[x.tempo as keyof typeof TEMPOS] : 'Não informado'}${x.condicao ? ` - ${x.condicao === 'praticavel' ? 'Praticável' : 'Impraticável'}` : ''}` : 'Não informado'
  p.tabela(['Período', 'Tempo e condição de trabalho'], [1, 4], [['Manhã', per(r.clima.manha)], ['Tarde', per(r.clima.tarde)], ['Noite', per(r.clima.noite)]])
  const extras = [
    r.clima.temp_min != null || r.clima.temp_max != null ? `Temperatura: ${numero(r.clima.temp_min)} °C a ${numero(r.clima.temp_max)} °C` : null,
    r.clima.precipitacao_mm != null ? `Precipitação: ${numero(r.clima.precipitacao_mm)} mm` : null,
    r.clima.fonte === 'open-meteo' ? 'Fonte dos dados de clima: Open-Meteo (open-meteo.com)' : r.clima.fonte === 'manual' ? 'Clima informado manualmente' : null,
  ].filter(Boolean).join('   ·   ')
  if (extras) { p.espaco(6); p.doc.setFontSize(8); p.doc.text(extras, p.M, p.y); p.y += 6 }

  const t = totaisMaoObra(r)
  p.secao(`Mão de obra - ${t.efetivo} pessoas, ${numero(t.hh)} homem-hora`)
  if (r.mao_obra.length) p.tabela(['Nome / função', 'Presença', 'Entrada', 'Saída', 'Interv.', 'Hs. trab.', 'Qtd.', 'Vínculo'], [4, 1.8, 1.1, 1.1, 1.1, 1.2, 0.8, 2.4],
    r.mao_obra.map((l) => [l.nome ? `${l.nome} (${l.funcao})` : l.funcao, ROTULO_SITUACAO[l.situacao] ?? l.situacao, l.entrada?.slice(0, 5) ?? '-', l.saida?.slice(0, 5) ?? '-',
      l.intervalo?.slice(0, 5) ?? '-', horasEmHHMM(horasDaLinha(l)), String(l.quantidade), l.tipo === 'terceirizada' ? `Terceirizada${l.empresa ? ` - ${l.empresa}` : ''}` : 'Própria']))
  else p.vazio()

  p.secao('Equipamentos')
  if (r.equipamentos.length) p.tabela(['Equipamento', 'Qtd.', 'Horas', 'Situação'], [5, 1, 1, 2],
    r.equipamentos.map((l) => [l.descricao, String(l.quantidade), l.horas != null ? numero(l.horas) : '-', ({ operando: 'Operando', parado: 'Parado', manutencao: 'Em manutenção' })[l.situacao]]))
  else p.vazio()

  p.secao('Atividades executadas')
  if (r.atividades.length) p.tabela(['Atividade', 'Local', '%', 'Situação'], [6, 3, 1, 2],
    r.atividades.map((l) => [l.descricao, l.local ?? '-', l.percentual != null ? `${numero(l.percentual)}%` : '-', ({ iniciada: 'Iniciada', em_andamento: 'Em andamento', concluida: 'Concluída', paralisada: 'Paralisada' })[l.situacao]]))
  else p.vazio()

  const recebidos = r.materiais.filter((l) => (l.movimento ?? 'recebido') === 'recebido'), utilizados = r.materiais.filter((l) => l.movimento === 'utilizado')
  p.secao(`Materiais recebidos (${recebidos.length})`)
  if (recebidos.length) p.tabela(['Material', 'Qtd.', 'Un.', 'Fornecedor', 'NF'], [5, 1, 1, 3, 2],
    recebidos.map((l) => [l.descricao, numero(l.quantidade), l.unidade, l.fornecedor ?? '-', l.nota_fiscal ?? '-']))
  else p.vazio()
  p.secao(`Materiais utilizados (${utilizados.length})`)
  if (utilizados.length) p.tabela(['Material', 'Qtd.', 'Un.'], [8, 1, 1], utilizados.map((l) => [l.descricao, numero(l.quantidade), l.unidade]))
  else p.vazio()

  p.secao('Ocorrências')
  const TIPO = { seguranca: 'Segurança', qualidade: 'Qualidade', clima: 'Clima', atraso: 'Atraso', acidente: 'Acidente', outro: 'Outro' }
  const GRAV = { baixa: 'Baixa', media: 'Média', alta: 'Alta' }
  if (r.ocorrencias.length) p.tabela(['Tipo', 'Gravidade', 'Descrição'], [2, 1.5, 7], r.ocorrencias.map((l) => [TIPO[l.tipo], GRAV[l.gravidade], l.etiquetas?.length ? `${l.descricao} [${l.etiquetas.join(', ')}]` : l.descricao]))
  else p.vazio()

  if (r.observacoes) { p.secao('Observações'); p.texto(r.observacoes) }
  const nomeAtiv = new Map(r.atividades.map((a) => [`atividade:${a.id}`, a.descricao]))
  await p.fotos(d.fotos.filter((f) => f.arquivo.tipo !== 'video').map((f) => (f.arquivo.album && nomeAtiv.has(f.arquivo.album)
    ? { ...f, arquivo: { ...f.arquivo, legenda: `${nomeAtiv.get(f.arquivo.album)!.slice(0, 60)}${f.arquivo.legenda ? ` - ${f.arquivo.legenda}` : ''}` } } : f)))
  const videos = d.fotos.filter((f) => f.arquivo.tipo === 'video')
  if (videos.length) {
    p.secao(`Vídeos (${videos.length})`)
    p.texto(`${videos.length === 1 ? 'Há 1 vídeo anexado' : `Há ${videos.length} vídeos anexados`} a este RDO. Vídeos não cabem no PDF: assista no app, na tela do RDO.\n` +
      videos.map((v) => `• ${data(v.arquivo.capturado_em)}${v.arquivo.legenda ? ` - ${v.arquivo.legenda}` : ''}`).join('\n'))
  }
  await p.assinaturas(d.assinaturas, 'do RDO')
  return p.finalizar(`${rotuloRdo(r)} - ${d.obra?.nome ?? ''} - ${data(r.data)}`, d.geradoPor)
}
