// PDF de um formulário preenchido
import type { Empresa, FormularioResposta, Obra } from './types'
import { data, dataHora } from './format'
import { criarPdf } from './pdfBase'
import { textoResposta } from './formularios'

export async function gerarPdfFormulario(d: { r: FormularioResposta; obra: Obra | undefined; autor: string | null; empresa: Empresa | null; logo: string | null; geradoPor: string }) {
  const { r } = d
  const doc = await criarPdf({ titulo: (r.modelo_nome ?? 'FORMULÁRIO').toUpperCase(), linhas: [`Nº ${r.numero ?? '-'} - ${data(r.data)} - versão ${r.modelo_versao ?? '-'} do modelo`], empresa: d.empresa, logo: d.logo })
  doc.pares([['Obra', `${d.obra?.nome ?? ''}${d.obra?.codigo ? ` (${d.obra.codigo})` : ''}`], ['Preenchido por', d.autor ?? '-'], ['Situação', r.status === 'enviado' ? `Enviado em ${dataHora(r.enviado_em ?? null)}` : r.status === 'cancelado' ? 'Cancelado' : 'Rascunho']])
  let pares: [string, string][] = []
  const descarregar = () => { if (pares.length) doc.pares(pares); pares = [] }
  for (const c of r.campos) {
    if (c.tipo === 'secao') { descarregar(); doc.secao(c.rotulo); continue }
    pares.push([c.rotulo, textoResposta(c, r.respostas[c.id]) || '-'])
  }
  descarregar()
  if (r.motivo_status) doc.texto(`Motivo do cancelamento: ${r.motivo_status}`)
  return doc.finalizar(`${r.modelo_nome ?? 'Formulário'} ${r.numero ?? ''}`, d.geradoPor)
}
