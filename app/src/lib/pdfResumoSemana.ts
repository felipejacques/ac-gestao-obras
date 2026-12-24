// PDF do resumo semanal da obra (consolidado a partir dos diários)
import type { Empresa, Obra } from './types'
import { criarPdf } from './pdfBase'
import type { ResumoSemana } from './assistente'

const br = (iso: string) => iso.split('-').reverse().join('/')
const n = (x: number) => x.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

export async function gerarPdfResumoSemana(d: { obra: Obra; s: ResumoSemana; empresa: Empresa | null; logo: string | null; geradoPor: string }) {
  const { s, obra } = d
  const doc = await criarPdf({ titulo: 'RESUMO SEMANAL DA OBRA', linhas: [`${obra.nome}${obra.codigo ? ` (${obra.codigo})` : ''}`, `Semana de ${br(s.inicio)} a ${br(s.fim)}`], empresa: d.empresa, logo: d.logo })
  doc.pares([
    ['Diários registrados', String(s.diarios)], ['Dias impraticáveis', String(s.diasImpraticaveis)],
    ['Efetivo médio por dia', n(s.efetivoMedio)], ['Efetivo máximo', String(s.efetivoMaximo)],
    ['Homem-hora', n(s.hh)], ['Avanço físico acumulado', `${n(s.avancoFisico)}%`],
    ['Ocorrências resolvidas na semana', String(s.ocorrenciasResolvidas)], ['Ocorrências em aberto', String(s.ocorrenciasAbertas)],
  ])
  const lista = (titulo: string, itens: string[]) => { doc.secao(titulo); doc.texto(itens.length ? itens.map((x) => `• ${x}`).join('\n') : 'Nenhum registro.') }
  lista('Serviços concluídos', s.servicosConcluidos)
  lista('Serviços em andamento', s.servicosEmAndamento)
  lista('Materiais recebidos', s.materiais)
  lista('Ocorrências registradas na semana', s.ocorrenciasNoPeriodo)
  doc.texto('Consolidado automaticamente a partir dos diários de obra e ocorrências registrados no sistema. Nenhuma informação foi estimada.')
  return doc.finalizar(`Resumo semanal ${br(s.inicio)}`, d.geradoPor)
}
