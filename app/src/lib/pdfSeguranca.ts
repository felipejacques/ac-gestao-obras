// PDFs de segurança e qualidade: lista de presença do DDS, APR, PT (para afixar na frente de serviço), ficha de EPI e FVS.
import type { Apr, Colaborador, Dds, Empresa, EntregaEpi, Inspecao, Obra, PermissaoTrabalho } from './types'
import { data, dataHora } from './format'
import { criarPdf } from './pdfBase'
import { nivelRisco, PROBABILIDADE, SEVERIDADE, TIPOS_PT } from './seguranca'

interface Base { obra: Obra | undefined; empresa: Empresa | null; logo: string | null; geradoPor: string }
const obraTxt = (o: Obra | undefined) => `${o?.nome ?? ''}${o?.codigo ? ` (${o.codigo})` : ''}`

export async function gerarPdfDds(d: Base & { r: Dds }) {
  const doc = await criarPdf({ titulo: 'DIÁLOGO DIÁRIO DE SEGURANÇA (DDS)', linhas: [`DDS ${d.r.numero ?? '-'} - ${data(d.r.data)}`], empresa: d.empresa, logo: d.logo })
  doc.pares([['Obra', obraTxt(d.obra)], ['Tema', d.r.tema], ['Ministrante', d.r.ministrante], ['Duração', d.r.duracao_min ? `${d.r.duracao_min} min` : '-']])
  if (d.r.conteudo) { doc.secao('Assuntos abordados'); doc.texto(d.r.conteudo) }
  doc.secao(`Lista de presença (${d.r.participantes.length})`)
  doc.tabela(['Nº', 'Nome', 'Assinatura'], [0.6, 5, 4], d.r.participantes.map((p, k) => [String(k + 1), p.nome, '']))
  doc.texto(d.r.status === 'realizado' ? 'DDS registrado como realizado no sistema.' : 'RASCUNHO: DDS ainda não registrado como realizado.')
  return doc.finalizar(`DDS ${d.r.numero ?? ''} - ${d.r.tema}`, d.geradoPor)
}

export async function gerarPdfApr(d: Base & { r: Apr; aprovador: string | null }) {
  const doc = await criarPdf({ titulo: 'ANÁLISE PRELIMINAR DE RISCO (APR)', linhas: [`APR ${d.r.numero ?? '-'} - ${d.r.status.toUpperCase()}`], empresa: d.empresa, logo: d.logo })
  doc.pares([['Obra', obraTxt(d.obra)], ['Atividade', d.r.atividade], ['Local', d.r.local ?? '-'], ['Data', data(d.r.data)], ['Validade', data(d.r.validade_ate)]])
  doc.secao('Riscos e medidas de controle')
  doc.tabela(['Etapa', 'Perigo', 'Risco / dano', 'P', 'S', 'Nível', 'Medidas de controle'], [2, 2.2, 2.2, 1.2, 1.2, 1, 4],
    d.r.riscos.map((r) => [r.etapa, r.perigo, r.risco, PROBABILIDADE[r.probabilidade] ?? '-', SEVERIDADE[r.severidade] ?? '-', nivelRisco(r).rotulo, r.medidas]))
  if (d.r.epis.length) doc.pares([['EPIs obrigatórios', d.r.epis.join(', ')]])
  if (d.r.equipe) doc.pares([['Equipe', d.r.equipe]])
  doc.secao('Aprovação')
  doc.texto(d.r.aprovada_em ? `Aprovada por ${d.aprovador ?? '-'} em ${dataHora(d.r.aprovada_em)}.` : 'APR não aprovada: não autoriza o início da atividade.')
  return doc.finalizar(`APR ${d.r.numero ?? ''} - ${d.r.atividade}`, d.geradoPor)
}

export async function gerarPdfPt(d: Base & { r: PermissaoTrabalho; liberador: string | null; apr: Apr | undefined }) {
  const t = TIPOS_PT[d.r.tipo]
  const doc = await criarPdf({ titulo: 'PERMISSÃO DE TRABALHO (PT)', linhas: [`PT ${d.r.numero ?? '-'} - ${t.rotulo}${t.norma ? ` (${t.norma})` : ''}`, `Situação: ${d.r.status.toUpperCase()}`], empresa: d.empresa, logo: d.logo })
  doc.pares([['Obra', obraTxt(d.obra)], ['Atividade', d.r.atividade], ['Local', d.r.local], ['Válida de', dataHora(d.r.inicio)], ['Válida até', dataHora(d.r.fim)], ['APR', d.apr ? `APR ${d.apr.numero ?? ''} - ${d.apr.atividade}` : '-']])
  doc.secao('Executantes')
  doc.tabela(['Nº', 'Nome', 'Assinatura'], [0.6, 5, 4], d.r.executantes.map((p, k) => [String(k + 1), p.nome, '']))
  doc.secao('Verificações')
  doc.tabela(['Item', 'Conferido'], [8, 1.5], d.r.checklist.map((c) => [c.item, c.ok ? 'Sim' : 'NÃO']))
  doc.secao('Liberação')
  doc.texto(d.r.liberada_em ? `Liberada por ${d.liberador ?? '-'} em ${dataHora(d.r.liberada_em)}.${d.r.encerrada_em ? ` Encerrada em ${dataHora(d.r.encerrada_em)}.` : ''}` : 'PT NÃO LIBERADA: o trabalho não pode começar.')
  if (d.r.observacoes) doc.texto(`Observações: ${d.r.observacoes}`)
  return doc.finalizar(`PT ${d.r.numero ?? ''} - ${d.r.atividade}`, d.geradoPor)
}

export async function gerarPdfFichaEpi(d: Omit<Base, 'obra'> & { colaborador: Colaborador; entregas: EntregaEpi[] }) {
  const doc = await criarPdf({ titulo: 'FICHA DE ENTREGA DE EPI', linhas: ['Registro conforme NR-6'], empresa: d.empresa, logo: d.logo })
  doc.pares([['Colaborador', d.colaborador.nome], ['Função', d.colaborador.funcao ?? '-'], ['Vínculo', d.colaborador.empresa_terceira ? `${d.colaborador.vinculo} - ${d.colaborador.empresa_terceira}` : d.colaborador.vinculo]])
  doc.tabela(['Data', 'EPI', 'CA', 'Qtd.', 'Motivo', 'Troca prevista', 'Devolução', 'Assinatura'], [1.5, 3.2, 1, 0.8, 1.2, 1.5, 1.5, 2.6],
    d.entregas.map((e) => [data(e.data_entrega), e.epi, e.ca ?? '-', String(e.quantidade), e.motivo, data(e.troca_prevista), data(e.devolvido_em), '']))
  doc.texto('Declaro ter recebido os EPIs acima, gratuitamente, e o treinamento sobre seu uso, guarda e conservação, comprometendo-me a usá-los apenas para a finalidade a que se destinam.')
  return doc.finalizar(`Ficha de EPI - ${d.colaborador.nome}`, d.geradoPor)
}

export async function gerarPdfInspecao(d: Base & { r: Inspecao; inspetor: string | null }) {
  const doc = await criarPdf({ titulo: 'FICHA DE VERIFICAÇÃO DE SERVIÇO (FVS)', linhas: [`FVS ${d.r.numero ?? '-'} - ${d.r.status === 'concluida' ? (d.r.resultado === 'aprovada' ? 'APROVADA' : 'REPROVADA') : d.r.status.toUpperCase()}`], empresa: d.empresa, logo: d.logo })
  doc.pares([['Obra', obraTxt(d.obra)], ['Serviço', d.r.servico], ['Local', d.r.local ?? '-'], ['Data', data(d.r.data)]])
  const rot = { conforme: 'Conforme', nao_conforme: 'NÃO CONFORME', na: 'Não se aplica' } as Record<string, string>
  doc.tabela(['Critério', 'Resultado', 'Observação'], [5, 2, 4], d.r.itens.map((i) => [i.criterio, i.resultado ? rot[i.resultado] : '-', i.observacao ?? '']))
  if (d.r.observacoes) { doc.secao('Observações'); doc.texto(d.r.observacoes) }
  doc.texto(d.r.concluida_em ? `Concluída por ${d.inspetor ?? '-'} em ${dataHora(d.r.concluida_em)}. Itens não conformes abrem ocorrência de não conformidade.` : 'Inspeção em andamento.')
  return doc.finalizar(`FVS ${d.r.numero ?? ''} - ${d.r.servico}`, d.geradoPor)
}
