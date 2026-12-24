import { describe, expect, it } from 'vitest'
import { errosConclusao, errosResolucao, ordemEntre, transicoesAtividade, transicoesOcorrencia, type ContextoModulo } from './campo'
import type { Atividade, Ocorrencia } from './types'

const base: ContextoModulo = { podeVer: true, podeCriar: true, podeEditar: true, podeAprovar: true, podeCancelar: true, podeArquivar: true, tipoPerfil: 'interno', membroId: 'm1', userId: 'u1' }
const at = (p: Partial<Atividade> = {}): Atividade => ({ id: 'a', empresa_id: 'e', obra_id: 'o', numero: 1, titulo: 'X', descricao: null, status: 'a_fazer', ordem: 0,
  prioridade: 'media', responsavel_id: 'm2', equipe: [], data_inicio: null, data_fim: null, percentual: 0, checklist: [], etiquetas: [], motivo_status: null,
  historico: [], arquivado_em: null, motivo_arquivamento: null, versao: 1, ...p })

describe('atividades', () => {
  it('colaborador fora da atividade não move', () => {
    expect(transicoesAtividade(at(), { ...base, tipoPerfil: 'colaborador' })).toEqual([])
  })
  it('colaborador executor envia para revisão, mas não conclui', () => {
    const t = transicoesAtividade(at({ status: 'em_andamento' }), { ...base, tipoPerfil: 'colaborador', membroId: 'm2', podeAprovar: false, podeCancelar: false })
    expect(t.map((x) => x.para)).toEqual(['em_revisao', 'a_fazer'])
  })
  it('devolver e reabrir exigem motivo', () => {
    expect(transicoesAtividade(at({ status: 'em_revisao' }), base).find((x) => x.para === 'em_andamento')?.exigeMotivo).toBe(true)
    expect(transicoesAtividade(at({ status: 'concluida' }), base)[0]).toMatchObject({ para: 'em_andamento', exigeMotivo: true })
  })
  it('checklist incompleto impede concluir', () => {
    expect(errosConclusao(at({ checklist: [{ id: '1', item: 'a', feito: true }, { id: '2', item: 'b', feito: false }] }))).toHaveLength(1)
  })
  it('ordem entre cartões', () => {
    expect(ordemEntre(null, null)).toBe(1000)
    expect(ordemEntre(1000, 2000)).toBe(1500)
    expect(ordemEntre(null, 1000)).toBe(0)
    expect(ordemEntre(3000, null)).toBe(4000)
  })
})

const oc = (p: Partial<Ocorrencia> = {}): Ocorrencia => ({ id: 'o', empresa_id: 'e', obra_id: 'o', numero: 1, titulo: 'X', descricao: 'Desc', tipo: 'outro', gravidade: 'media',
  ocorrida_em: '2026-12-01T10:00:00Z', local: null, rdo_id: null, os_id: null, atividade_id: null, responsavel_id: null, acao_imediata: null, causa: null,
  acao_corretiva: null, prazo_tratativa: null, visivel_cliente: false, status: 'aberta', motivo_status: null, historico: [], latitude: null, longitude: null,
  arquivado_em: null, motivo_arquivamento: null, versao: 1, ...p })

describe('ocorrências', () => {
  it('cliente não age', () => { expect(transicoesOcorrencia(oc(), { ...base, tipoPerfil: 'cliente' })).toEqual([]) })
  it('quem só registra não trata', () => {
    expect(transicoesOcorrencia(oc(), { ...base, podeEditar: false, podeAprovar: false, podeCancelar: false })).toEqual([])
  })
  it('resolver exige ação corretiva', () => {
    expect(errosResolucao(oc())).toHaveLength(1)
    expect(errosResolucao(oc({ acao_corretiva: 'Trocado o escoramento' }))).toHaveLength(0)
  })
  it('encerrada só reabre com aprovar', () => {
    expect(transicoesOcorrencia(oc({ status: 'encerrada' }), base).map((x) => x.para)).toEqual(['em_tratativa'])
    expect(transicoesOcorrencia(oc({ status: 'encerrada' }), { ...base, podeAprovar: false })).toEqual([])
  })
})
