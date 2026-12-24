import { describe, expect, it } from 'vitest'
import { acoesOs, atividadesDeOs, errosFinalizacao, formatarDuracao, minutosTrabalhados, podePlanejar, podeRegistrarExecucao, type ContextoOs } from './os'
import type { OrdemServico } from './types'

const base: OrdemServico = {
  id: 'o1', empresa_id: 'e', obra_id: 'ob', versao: 1, numero: 3, titulo: 'Instalar quadro', descricao: null, tipo: 'instalacao', prioridade: 'alta',
  responsavel_id: 'm-colab', equipe: ['m-apoio'], data_prevista: null, prazo: null, local: 'Bloco B', status: 'aberta', motivo_status: null,
  checklist: [{ id: 'c1', item: 'Fixar', feito: true }, { id: 'c2', item: 'Testar', feito: false }], materiais: [], relato_execucao: null, pendencias: null,
  execucao: [], tempo_execucao_min: 0, iniciado_em: null, finalizado_em: null, arquivado_em: null, motivo_arquivamento: null,
}
const gestor: ContextoOs = { podeCriar: true, podeEditar: true, podeAprovar: true, podeAssinar: true, podeCancelar: true, tipoPerfil: 'interno', membroId: 'm-gestor' }
const colab: ContextoOs = { podeCriar: false, podeEditar: true, podeAprovar: false, podeAssinar: false, podeCancelar: false, tipoPerfil: 'colaborador', membroId: 'm-colab' }
const outroColab: ContextoOs = { ...colab, membroId: 'm-outro' }
const cliente: ContextoOs = { podeCriar: false, podeEditar: false, podeAprovar: false, podeAssinar: true, podeCancelar: false, tipoPerfil: 'cliente', membroId: 'm-cli' }

describe('ordens de serviço', () => {
  it('execução por papel', () => {
    expect(acoesOs(base, colab, 0).map((a) => a.evento)).toEqual(['iniciar'])
    expect(acoesOs(base, outroColab, 0)).toEqual([])
    expect(acoesOs(base, gestor, 0).map((a) => a.evento)).toEqual(['iniciar', 'cancelar'])
    expect(acoesOs({ ...base, status: 'em_execucao' }, colab, 0).map((a) => a.evento)).toEqual(['finalizar', 'pausar'])
    expect(acoesOs({ ...base, status: 'pausada' }, colab, 0).map((a) => a.evento)).toEqual(['retomar'])
    expect(acoesOs({ ...base, status: 'finalizada' }, gestor, 0).map((a) => a.evento)).toEqual(['reabrir'])
    expect(acoesOs({ ...base, status: 'finalizada' }, gestor, 1).map((a) => a.evento)).toEqual(['aprovar', 'reabrir'])
    expect(acoesOs({ ...base, status: 'finalizada' }, cliente, 1)).toEqual([])
  })
  it('planejamento só interno; registro só em execução', () => {
    expect(podePlanejar(base, gestor)).toBe(true)
    expect(podePlanejar(base, colab)).toBe(false)
    expect(podeRegistrarExecucao(base, colab)).toBe(false)
    expect(podeRegistrarExecucao({ ...base, status: 'em_execucao' }, colab)).toBe(true)
    expect(podeRegistrarExecucao({ ...base, status: 'em_execucao' }, outroColab)).toBe(false)
  })
  it('finalização exige relato e pendências com checklist incompleto', () => {
    expect(errosFinalizacao(base)).toHaveLength(2)
    expect(errosFinalizacao({ ...base, relato_execucao: 'Quadro instalado', pendencias: 'Testar amanhã' })).toEqual([])
    expect(errosFinalizacao({ ...base, relato_execucao: 'Quadro instalado', checklist: [{ id: 'c1', item: 'x', feito: true }] })).toEqual([])
  })
  it('tempo trabalhado inclui o trecho em andamento', () => {
    const ini = Date.parse('2026-12-19T10:00:00Z')
    const o = { ...base, status: 'em_execucao' as const, tempo_execucao_min: 30, execucao: [{ evento: 'retomar' as const, em: new Date(ini).toISOString() }] }
    expect(minutosTrabalhados(o, ini + 45 * 60000)).toBe(75)
    expect(formatarDuracao(75)).toBe('1 h 15 min')
    expect(formatarDuracao(45)).toBe('45 min')
  })
  it('OS finalizadas no dia viram atividades do RDO, sem duplicar', () => {
    const fin = { ...base, status: 'finalizada' as const, relato_execucao: 'Quadro instalado', pendencias: 'Testar', finalizado_em: '2026-12-19T20:30:00Z' }
    const rdo = { obra_id: 'ob', data: '2026-12-19', atividades: [] }
    const a = atividadesDeOs([fin, { ...fin, id: 'o2', finalizado_em: '2026-12-20T13:00:00Z' }], rdo)
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({ descricao: 'OS nº 003 — Instalar quadro: Quadro instalado', percentual: 50, situacao: 'em_andamento', local: 'Bloco B' })
    expect(atividadesDeOs([fin], { ...rdo, atividades: a })).toHaveLength(0)
    // 23h30 em São Paulo ainda é o mesmo dia
    expect(atividadesDeOs([{ ...fin, finalizado_em: '2026-12-20T02:30:00Z' }], rdo)).toHaveLength(1)
  })
})
