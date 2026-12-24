import { describe, expect, it } from 'vitest'
import { diasSemRdo, inicioDaSemana, pontosDeAtencao, resumoSemana, type DadosObra } from './assistente'
import { juntarTexto, padronizarDitado } from './ditado'
import type { Obra, Rdo } from './types'

const obra = { id: 'o1', nome: 'Residencial Aurora', status: 'em_andamento', data_inicio_real: '2026-12-14', data_inicio_prevista: null, data_conclusao_prevista: '2027-06-30', percentual_conclusao: 20 } as unknown as Obra
const rdo = (id: string, data: string, extra: Partial<Rdo> = {}) => ({ id, numero: 1, data, status: 'aprovado', substituido_por: null, arquivado_em: null, clima: {}, mao_obra: [], atividades: [], materiais: [], ocorrencias: [], ...extra }) as unknown as Rdo
const vazio = (o: Partial<DadosObra> = {}): DadosObra => ({ obra, rdos: [], ocorrencias: [], os: [], cronograma: [], documentos: [], epis: [], pts: [], medicoes: [], itens: [], lancamentos: [], ...o })

describe('assistente da obra', () => {
  it('aponta dias úteis sem diário (ignora fim de semana e hoje)', () => {
    // 14/12/2026 é segunda; hoje 21/12 (segunda): faltam ter a sex sem o dia 15
    const f = diasSemRdo(obra, [rdo('r1', '2026-12-14'), rdo('r2', '2026-12-15')], '2026-12-21')
    expect(f).toEqual(['2026-12-16', '2026-12-17', '2026-12-18'])
    expect(diasSemRdo({ ...obra, status: 'paralisada' }, [], '2026-12-21')).toEqual([])
  })

  it('cruza registros: serviço sem efetivo, jornada longa, medição à frente do físico, conta vencida', () => {
    const r = rdo('r1', '2026-12-14', { mao_obra: [{ id: 'm', funcao: 'Pedreiro', quantidade: 2, horas: 14, tipo: 'propria', situacao: 'falta' }], atividades: [{ id: 'a', descricao: 'Alvenaria', situacao: 'em_andamento' }] } as Partial<Rdo>)
    const p = pontosDeAtencao(vazio({
      rdos: [r],
      itens: [{ id: 'i', quantidade: 100, preco_unitario: 100, arquivado_em: null }] as never,
      medicoes: [{ id: 'm1', numero: 1, status: 'aprovada', valor_bruto: 4000, arquivado_em: null, periodo_fim: '2026-12-10' }] as never,
      lancamentos: [{ id: 'l', natureza: 'pagar', situacao: 'aberto', vencimento: '2026-12-01', valor: 1500, arquivado_em: null }] as never,
    }), '2026-12-15')
    const ids = p.map((x) => x.id)
    expect(ids).toContain('rdo-sem-efetivo-r1')
    expect(ids).toContain('rdo-horas-r1')
    expect(p.find((x) => x.id === 'med-adiantada')?.titulo).toContain('40% × 20%')
    expect(p.find((x) => x.id === 'fin-vencidos')?.detalhe).toMatch(/1\.500,00/)
    expect(p[0].gravidade).toBe('alta')
  })

  it('sem registros problemáticos, não inventa pontos', () => {
    const r = rdo('r1', '2026-12-14', { mao_obra: [{ id: 'm', funcao: 'Pedreiro', quantidade: 3, horas: 8, tipo: 'propria', situacao: 'presente' }] } as Partial<Rdo>)
    expect(pontosDeAtencao(vazio({ rdos: [r], obra: { ...obra, data_inicio_real: '2026-12-14' } }), '2026-12-15')).toEqual([])
  })

  it('resumo semanal soma só o registrado', () => {
    expect(inicioDaSemana('2026-12-20')).toBe('2026-12-14')
    const rs = [
      rdo('r1', '2026-12-14', { mao_obra: [{ id: 'm', funcao: 'Pedreiro', quantidade: 4, horas: 8, tipo: 'propria', situacao: 'presente' }], atividades: [{ id: 'a', descricao: 'Alvenaria', local: 'Bloco A', situacao: 'em_andamento' }] } as Partial<Rdo>),
      rdo('r2', '2026-12-15', { mao_obra: [{ id: 'm', funcao: 'Pedreiro', quantidade: 6, horas: 8, tipo: 'propria', situacao: 'presente' }], atividades: [{ id: 'a', descricao: 'Alvenaria', local: 'Bloco A', situacao: 'concluida' }], materiais: [{ id: 'x', descricao: 'Cimento CP II', quantidade: 40, unidade: 'sc' }] } as Partial<Rdo>),
      rdo('r3', '2026-12-22'),
    ]
    const s = resumoSemana(obra, rs, [], '2026-12-14')
    expect(s.diarios).toBe(2)
    expect(s.efetivoMedio).toBe(5)
    expect(s.hh).toBe(80)
    expect(s.servicosConcluidos).toEqual(['Alvenaria (Bloco A)'])
    expect(s.servicosEmAndamento).toEqual([])
    expect(s.texto).toContain('Materiais recebidos: Cimento CP II: 40 sc.')
    expect(resumoSemana(obra, [], [], '2026-12-14').texto).toContain('Nenhum diário de obra registrado no período.')
  })

  it('ditado: pontuação falada e unidades', () => {
    expect(padronizarDitado('executado reboco de 35 metros quadrados vírgula faltou cimento ponto final amanhã concretagem de 12 metros cúbicos'))
      .toBe('Executado reboco de 35 m², faltou cimento. Amanhã concretagem de 12 m³')
    expect(padronizarDitado('avanço de 40 por cento nova linha chuva forte')).toBe('Avanço de 40%\nChuva forte')
    expect(juntarTexto('Início.', 'Fim')).toBe('Início. Fim')
    expect(juntarTexto('', 'Fim')).toBe('Fim')
  })
})
