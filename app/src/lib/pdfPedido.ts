// PDF do pedido de compra (para enviar ao fornecedor)
import type { Empresa, Fornecedor, Obra, PedidoCompra } from './types'
import { STATUS_PEDIDO } from './types'
import { data, dataHora } from './format'
import { formatarDocumento } from './documentos'
import { criarPdf } from './pdfBase'

const brl = (v: number | null | undefined) => (v == null ? '-' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const q = (v: number) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 })

export async function gerarPdfPedido(d: { p: PedidoCompra; obra: Obra | undefined; fornecedor: Fornecedor | undefined; empresa: Empresa | null; logo: string | null; aprovador: string | null; geradoPor: string }): Promise<Blob> {
  const { p, fornecedor: f } = d
  const doc = await criarPdf({ titulo: 'PEDIDO DE COMPRA', linhas: [`${p.codigo ?? 'Sem número'} - ${STATUS_PEDIDO[p.status].rotulo}`], empresa: d.empresa, logo: d.logo })
  doc.secao('Fornecedor')
  doc.pares([
    ['Razão social / nome', f?.nome ?? '-'], ['CNPJ / CPF', f?.documento ? formatarDocumento(f.documento) : '-'],
    ['Contato', [f?.contato, f?.telefone, f?.email].filter(Boolean).join(' - ')], ['Cidade', f?.cidade ? `${f.cidade}/${f.uf ?? ''}` : '-'],
  ])
  doc.secao('Entrega')
  doc.pares([
    ['Obra', `${d.obra?.nome ?? ''}${d.obra?.codigo ? ` (${d.obra.codigo})` : ''}`], ['Endereço', [d.obra?.endereco, d.obra?.cidade, d.obra?.estado].filter(Boolean).join(', ')],
    ['Previsão de entrega', data(p.previsao_entrega)], ['Condição de pagamento', p.condicao_pagamento ?? '-'],
  ])
  doc.secao('Itens')
  doc.tabela(['Item', 'Descrição', 'Qtd.', 'Un.', 'Valor unit.', 'Total'], [0.8, 6, 1.4, 1, 2, 2.2],
    p.itens.map((i, k) => [String(k + 1), i.descricao, q(i.quantidade), i.unidade ?? '', brl(i.valor_unitario), brl(Number(i.quantidade) * Number(i.valor_unitario))]))
  doc.pares([['Frete', brl(p.frete)], ['Valor total do pedido', brl(p.valor_total)]])
  if (p.observacoes) { doc.secao('Observações'); doc.texto(p.observacoes) }
  doc.secao('Aprovação')
  doc.texto(p.aprovado_em ? `Aprovado por ${d.aprovador ?? '-'} em ${dataHora(p.aprovado_em)}.` : 'Pedido ainda não aprovado: não tem validade como ordem de compra.')
  return doc.finalizar(`${p.codigo ?? 'Pedido'} - ${f?.nome ?? ''}`, d.geradoPor)
}
