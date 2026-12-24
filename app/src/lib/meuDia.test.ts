import { describe, it, expect } from 'vitest'
import { meusRdosEmAberto, minhasAtividades, minhasOcorrencias, minhasOs } from './meuDia'

const os = (p: Record<string, unknown>) => ({ id: String(p.id), arquivado_em: null, status: 'aberta', prioridade: 'media', responsavel_id: null, equipe: [], prazo: null, data_prevista: null, ...p }) as never

describe('Meu dia', () => {
  it('OS: só as minhas, em aberto; em execução primeiro, depois atrasadas e prioridade', () => {
    const lista = [
      os({ id: '1', responsavel_id: 'm1', prioridade: 'baixa' }),
      os({ id: '2', equipe: ['m1'], status: 'em_execucao' }),
      os({ id: '3', responsavel_id: 'm1', prioridade: 'urgente' }),
      os({ id: '4', responsavel_id: 'm1', prazo: '2026-12-01' }),
      os({ id: '5', responsavel_id: 'outro' }),
      os({ id: '6', responsavel_id: 'm1', status: 'finalizada' }),
      os({ id: '7', responsavel_id: 'm1', arquivado_em: '2026-12-02' }),
    ]
    expect(minhasOs(lista, 'm1', '2026-12-24').map((o: { id: string }) => o.id)).toEqual(['2', '4', '3', '1'])
    expect(minhasOs(lista, null, '2026-12-24')).toEqual([])
  })
  it('atividades: concluídas e canceladas ficam de fora', () => {
    const lista = [
      { id: 'a', status: 'a_fazer', responsavel_id: 'm1', equipe: [], prioridade: 'media', data_fim: null, arquivado_em: null },
      { id: 'b', status: 'concluida', responsavel_id: 'm1', equipe: [], prioridade: 'media', data_fim: null, arquivado_em: null },
      { id: 'c', status: 'em_andamento', responsavel_id: null, equipe: ['m1'], prioridade: 'baixa', data_fim: null, arquivado_em: null },
    ] as never[]
    expect(minhasAtividades(lista, 'm1', '2026-12-24').map((a: { id: string }) => a.id)).toEqual(['c', 'a'])
  })
  it('ocorrências: registradas por mim ou sob minha responsabilidade, mais graves primeiro', () => {
    const lista = [
      { id: '1', status: 'aberta', criado_por: 'u1', responsavel_id: null, gravidade: 'baixa', ocorrida_em: '2026-12-20T10:00:00Z', arquivado_em: null },
      { id: '2', status: 'em_tratativa', criado_por: 'u2', responsavel_id: 'm1', gravidade: 'critica', ocorrida_em: '2026-12-19T10:00:00Z', arquivado_em: null },
      { id: '3', status: 'encerrada', criado_por: 'u1', responsavel_id: null, gravidade: 'alta', ocorrida_em: '2026-12-19T10:00:00Z', arquivado_em: null },
      { id: '4', status: 'aberta', criado_por: 'u3', responsavel_id: null, gravidade: 'alta', ocorrida_em: '2026-12-19T10:00:00Z', arquivado_em: null },
    ] as never[]
    expect(minhasOcorrencias(lista, 'u1', 'm1').map((o: { id: string }) => o.id)).toEqual(['2', '1'])
  })
  it('RDO: devolvidos primeiro; aprovados e de outras pessoas ficam de fora', () => {
    const lista = [
      { id: '1', criado_por: 'u1', status: 'em_preenchimento', data: '2026-12-23', arquivado_em: null },
      { id: '2', criado_por: 'u1', status: 'devolvido', data: '2026-12-20', arquivado_em: null },
      { id: '3', criado_por: 'u1', status: 'aprovado', data: '2026-12-22', arquivado_em: null },
      { id: '4', criado_por: 'u2', status: 'rascunho', data: '2026-12-22', arquivado_em: null },
    ] as never[]
    expect(meusRdosEmAberto(lista, 'u1').map((r: { id: string }) => r.id)).toEqual(['2', '1'])
  })
})

import { indicadoresCampo } from './indicadoresCampo'
describe('indicadores de campo do dashboard', () => {
  it('conta pendências e ignora arquivados e revisões substituídas', () => {
    const r = (p: Record<string, unknown>) => ({ arquivado_em: null, substituido_por: null, data: '2026-12-24', obra_id: 'o1', status: 'em_preenchimento', ...p })
    const ind = indicadoresCampo({
      rdos: [r({ status: 'aguardando_revisao' }), r({ status: 'devolvido', obra_id: 'o2', data: '2026-12-20' }), r({ status: 'aguardando_revisao', substituido_por: 'x' }), r({ status: 'aguardando_assinatura', arquivado_em: '2026-12-01' })] as never[],
      os: [{ status: 'aberta', prazo: '2026-12-01', arquivado_em: null }, { status: 'finalizada', prazo: '2026-12-01', arquivado_em: null }, { status: 'em_execucao', prazo: null, arquivado_em: null }] as never[],
      ocorrencias: [{ status: 'aberta', gravidade: 'critica', arquivado_em: null }, { status: 'em_tratativa', gravidade: 'baixa', arquivado_em: null }, { status: 'encerrada', gravidade: 'alta', arquivado_em: null }] as never[],
      atividades: [{ status: 'a_fazer', data_fim: '2026-12-10', arquivado_em: null }, { status: 'concluida', data_fim: '2026-12-10', arquivado_em: null }] as never[],
      obrasAtivas: ['o1', 'o2', 'o3'],
    }, '2026-12-24')
    expect(ind).toEqual({ rdoRevisao: 1, rdoAssinatura: 0, rdoCorrecao: 1, rdoSemDiario: 2, osAtivas: 2, osAtrasadas: 1, ocorrenciasAbertas: 2, ocorrenciasGraves: 1, atividadesAtrasadas: 1 })
  })
})
