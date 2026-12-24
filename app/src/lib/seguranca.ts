// Regras de apoio de segurança do trabalho e qualidade (o servidor é quem valida).
import type { Apr, Dds, EntregaEpi, Inspecao, PermissaoTrabalho, RiscoApr, TipoPt } from './types'

export const TIPOS_PT: Record<TipoPt, { rotulo: string; norma: string }> = {
  altura: { rotulo: 'Trabalho em altura', norma: 'NR-35' },
  quente: { rotulo: 'Trabalho a quente (solda, corte)', norma: 'NR-18 / NR-34' },
  confinado: { rotulo: 'Espaço confinado', norma: 'NR-33' },
  eletricidade: { rotulo: 'Serviço em eletricidade', norma: 'NR-10' },
  escavacao: { rotulo: 'Escavação', norma: 'NR-18' },
  icamento: { rotulo: 'Içamento de carga', norma: 'NR-11 / NR-18' },
  outro: { rotulo: 'Outro', norma: '' },
}

/** Checklist inicial por tipo de PT. É ponto de partida editável: a empresa ajusta ao seu procedimento. */
export const CHECKLIST_PT: Record<TipoPt, string[]> = {
  altura: ['Executantes com treinamento NR-35 válido', 'ASO com aptidão para trabalho em altura', 'Ancoragem / linha de vida inspecionada', 'Cinto paraquedista e talabarte inspecionados', 'Área abaixo isolada e sinalizada', 'Condição climática adequada (sem chuva ou vento forte)', 'Plano de resgate definido'],
  quente: ['Área livre de materiais inflamáveis num raio seguro', 'Extintor adequado no local', 'Observador de incêndio designado', 'EPIs de solda (máscara, avental, luvas, perneira)', 'Cilindros fixados e com válvula corta-chama'],
  confinado: ['Executantes e vigia com treinamento NR-33', 'Medição de atmosfera (O₂, inflamáveis, tóxicos) registrada', 'Ventilação instalada', 'Vigia posicionado na entrada', 'Equipamento de resgate disponível', 'Bloqueio de energias e fluidos'],
  eletricidade: ['Executantes com NR-10 válida e autorização', 'Circuito desenergizado, bloqueado e etiquetado', 'Ausência de tensão testada', 'Aterramento temporário instalado', 'Ferramentas isoladas e EPIs adequados'],
  escavacao: ['Interferências subterrâneas verificadas', 'Escoramento ou talude conforme projeto', 'Material escavado afastado da borda', 'Acesso seguro (escada) e sinalização da vala'],
  icamento: ['Plano de rigging para a carga', 'Equipamento e acessórios inspecionados', 'Operador habilitado', 'Área de giro isolada', 'Sinaleiro designado', 'Condição de vento adequada'],
  outro: ['Riscos da atividade avaliados', 'EPIs adequados à atividade', 'Área sinalizada'],
}

export const PROBABILIDADE = { 1: 'Improvável', 2: 'Possível', 3: 'Provável' } as const
export const SEVERIDADE = { 1: 'Leve', 2: 'Moderada', 3: 'Grave' } as const
/** Matriz 3×3 simples: produto 1-2 baixo, 3-4 médio, 6-9 alto. */
export function nivelRisco(r: Pick<RiscoApr, 'probabilidade' | 'severidade'>): { nivel: 'baixo' | 'medio' | 'alto'; rotulo: string; valor: number } {
  const v = Number(r.probabilidade || 1) * Number(r.severidade || 1)
  return v >= 6 ? { nivel: 'alto', rotulo: 'Alto', valor: v } : v >= 3 ? { nivel: 'medio', rotulo: 'Médio', valor: v } : { nivel: 'baixo', rotulo: 'Baixo', valor: v }
}
export const pendenciasApr = (a: Pick<Apr, 'riscos'>) =>
  a.riscos.length === 0 ? ['Inclua ao menos um risco'] : a.riscos.flatMap((r, k) => [...(r.perigo.trim().length < 2 ? [`Risco ${k + 1}: informe o perigo`] : []), ...(r.medidas.trim().length < 3 ? [`Risco ${k + 1}: informe a medida de controle`] : [])])

export type SituacaoPt = 'solicitada' | 'liberada' | 'vencida' | 'encerrada' | 'cancelada' | 'agendada'
export function situacaoPt(pt: Pick<PermissaoTrabalho, 'status' | 'inicio' | 'fim'>, agora = new Date()): SituacaoPt {
  if (pt.status === 'liberada') return new Date(pt.fim) <= agora ? 'vencida' : new Date(pt.inicio) > agora ? 'agendada' : 'liberada'
  return pt.status
}
export const pendenciasPt = (pt: Pick<PermissaoTrabalho, 'checklist' | 'executantes' | 'fim' | 'inicio'>, agora = new Date()) => [
  ...(pt.checklist.length === 0 ? ['Checklist vazio'] : pt.checklist.filter((c) => !c.ok).map((c) => `Não conferido: ${c.item}`)),
  ...(pt.executantes.length === 0 ? ['Informe os executantes'] : []),
  ...(new Date(pt.fim) <= agora ? ['A janela da PT já terminou'] : []),
  ...(new Date(pt.fim).getTime() - new Date(pt.inicio).getTime() > 24 * 3600e3 ? ['Janela maior que 24 h'] : []),
]

export type SituacaoEpi = 'em_uso' | 'trocar' | 'devolvido'
export function situacaoEpi(e: Pick<EntregaEpi, 'devolvido_em' | 'troca_prevista'>, hoje: string): SituacaoEpi {
  if (e.devolvido_em) return 'devolvido'
  return e.troca_prevista && e.troca_prevista <= hoje ? 'trocar' : 'em_uso'
}
/** Ficha de EPI por colaborador (NR-6): entregas ordenadas e o que precisa de troca. */
export function fichaEpi(entregas: EntregaEpi[], colaboradorId: string, hoje: string) {
  const minhas = entregas.filter((e) => e.colaborador_id === colaboradorId).sort((a, b) => b.data_entrega.localeCompare(a.data_entrega))
  return { entregas: minhas, emUso: minhas.filter((e) => situacaoEpi(e, hoje) !== 'devolvido'), trocar: minhas.filter((e) => situacaoEpi(e, hoje) === 'trocar') }
}

export function indicadoresSeguranca(o: { dds: Dds[]; pts: PermissaoTrabalho[]; epis: EntregaEpi[]; aprs: Apr[]; hoje: string; agora?: Date }) {
  const mes = o.hoje.slice(0, 7)
  const ddsMes = o.dds.filter((d) => d.status === 'realizado' && d.data.startsWith(mes))
  return {
    ddsMes: ddsMes.length,
    participacoesMes: ddsMes.reduce((a, d) => a + d.participantes.length, 0),
    ptsAbertas: o.pts.filter((p) => situacaoPt(p, o.agora) === 'liberada').length,
    ptsVencidas: o.pts.filter((p) => situacaoPt(p, o.agora) === 'vencida').length,
    ptsAguardando: o.pts.filter((p) => p.status === 'solicitada').length,
    aprsAguardando: o.aprs.filter((a) => a.status === 'rascunho' && !a.arquivado_em).length,
    episTrocar: o.epis.filter((e) => situacaoEpi(e, o.hoje) === 'trocar').length,
  }
}

// ------------------------------------------------------------------ Qualidade
/** Modelos de FVS (ficha de verificação de serviço) como ponto de partida editável. */
export const MODELOS_FVS: Record<string, string[]> = {
  'Alvenaria de vedação': ['Locação conforme projeto (eixos e vãos)', 'Prumo dentro da tolerância', 'Nível e alinhamento das fiadas', 'Juntas preenchidas e com espessura uniforme', 'Amarração com pilares (tela ou ferro-cabelo)', 'Vergas e contravergas executadas', 'Encunhamento após o prazo definido'],
  'Concretagem': ['Fôrmas estanques, travadas e no nível', 'Armadura conforme projeto e com cobrimento (espaçadores)', 'Nota fiscal e slump do concreto conferidos', 'Corpos de prova moldados e identificados', 'Adensamento adequado', 'Cura iniciada no prazo'],
  'Revestimento argamassado (reboco)': ['Base limpa e chapiscada', 'Mestras e taliscas no prumo', 'Espessura dentro do especificado', 'Planeza com régua de 2 m', 'Sem fissuras ou som cavo'],
  'Contrapiso': ['Base limpa e umedecida', 'Níveis e caimentos conforme projeto', 'Espessura dentro do especificado', 'Superfície sem fissuras e desagregação'],
  'Revestimento cerâmico': ['Base regularizada e curada', 'Argamassa colante do tipo especificado', 'Dupla colagem quando exigido', 'Juntas alinhadas e com espaçamento uniforme', 'Caimento para ralos', 'Sem peças com som cavo'],
  'Pintura': ['Superfície limpa, lixada e seca', 'Selador / fundo aplicado', 'Número de demãos conforme especificação', 'Cobertura uniforme, sem manchas ou escorrimentos', 'Arremates e recortes limpos'],
  'Instalações hidráulicas': ['Traçado conforme projeto', 'Fixação das tubulações', 'Teste de estanqueidade realizado', 'Registros e pontos nas alturas de projeto'],
  'Instalações elétricas': ['Eletrodutos conforme projeto e fixados', 'Caixas no nível e alturas de projeto', 'Bitolas e cores dos condutores conforme projeto', 'Quadro identificado', 'Teste de continuidade e isolamento'],
}
export function resumoInspecoes(lista: Inspecao[]) {
  const concl = lista.filter((i) => i.status === 'concluida')
  const itens = concl.flatMap((i) => i.itens.filter((x) => x.resultado && x.resultado !== 'na'))
  const conformes = itens.filter((x) => x.resultado === 'conforme').length
  return {
    concluidas: concl.length, aprovadas: concl.filter((i) => i.resultado === 'aprovada').length, reprovadas: concl.filter((i) => i.resultado === 'reprovada').length,
    emAndamento: lista.filter((i) => i.status === 'em_andamento').length,
    indiceConformidade: itens.length ? Math.round((conformes / itens.length) * 1000) / 10 : null,
  }
}
export const pendenciasInspecao = (i: Pick<Inspecao, 'itens'>) => (i.itens.length === 0 ? ['Inclua ao menos um item'] : i.itens.filter((x) => !x.resultado).map((x) => `Sem avaliação: ${x.criterio}`))
