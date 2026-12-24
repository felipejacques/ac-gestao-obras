// PDF do boletim de medição (para o cliente/fiscal aprovar)
import type { Empresa, Medicao, Obra } from './types'
import { STATUS_MEDICAO } from './types'
import { data, dataHora } from './format'
import { criarPdf } from './pdfBase'
import type { LinhaBoletim } from './medicoes'
import { totaisMedicao } from './medicoes'

const brl = (v: number | null | undefined) => (v == null ? '-' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const q = (v: number) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 })

export async function gerarPdfMedicao(d: { m: Medicao; linhas: LinhaBoletim[]; obra: Obra | undefined; cliente: string | null; empresa: Empresa | null; logo: string | null; aprovador: string | null; geradoPor: string }): Promise<Blob> {
  const { m } = d
  const t = totaisMedicao(d.linhas, m.retencao_percentual)
  const doc = await criarPdf({ titulo: 'BOLETIM DE MEDIÇÃO', linhas: [`Medição ${m.numero ?? '(sem número)'} - ${STATUS_MEDICAO[m.status].rotulo}`, `Período ${data(m.periodo_inicio)} a ${data(m.periodo_fim)}`], empresa: d.empresa, logo: d.logo })
  doc.secao('Obra')
  doc.pares([['Obra', `${d.obra?.nome ?? ''}${d.obra?.codigo ? ` (${d.obra.codigo})` : ''}`], ['Cliente', d.cliente ?? '-'], ['Endereço', [d.obra?.endereco, d.obra?.cidade, d.obra?.estado].filter(Boolean).join(', ') || '-']])
  doc.secao('Itens medidos')
  doc.tabela(['Item', 'Descrição', 'Un.', 'Contratado', 'Anterior', 'Período', 'Acumulado', '%', 'Valor período'], [1, 5, 0.9, 1.6, 1.5, 1.5, 1.6, 0.9, 2.1],
    d.linhas.map((l) => [l.item.codigo ?? '', l.item.descricao + (l.item.aditivo ? ' (aditivo)' : ''), l.item.unidade, q(l.item.quantidade), q(l.anterior), q(l.periodo), q(l.acumulado), `${l.percentual.toLocaleString('pt-BR')}%`, brl(l.valorPeriodo)]))
  const usarCongelado = m.status !== 'rascunho' && m.valor_bruto != null
  doc.pares([
    ['Valor bruto do período', brl(usarCongelado ? m.valor_bruto : t.bruto)],
    [`Retenção contratual (${Number(m.retencao_percentual).toLocaleString('pt-BR')}%)`, brl(usarCongelado ? m.valor_retencao : t.retencao)],
    ['Valor líquido a faturar', brl(usarCongelado ? m.valor_liquido : t.liquido)],
    ['Acumulado medido até esta medição', brl(t.acumulado)],
  ])
  if (m.observacoes) { doc.secao('Observações'); doc.texto(m.observacoes) }
  doc.secao('Aprovação')
  doc.texto(m.status === 'rascunho' ? 'RASCUNHO: valores ainda não enviados ao cliente, sem validade para faturamento.'
    : m.aprovada_em ? `${m.status === 'reprovada' ? 'Reprovada' : 'Aprovada'} por ${d.aprovador ?? '-'} em ${dataHora(m.aprovada_em)}${m.motivo_status ? `. Motivo: ${m.motivo_status}` : ''}.`
      : `Enviada em ${dataHora(m.enviada_em ?? null)}; aguardando aprovação.`)
  return doc.finalizar(`Medição ${m.numero ?? ''} - ${d.obra?.nome ?? ''}`, d.geradoPor)
}
