import { describe, it, expect } from 'vitest'
import { novoIdCampo, pendencias, problemasModelo, tabelaRespostas, textoResposta } from './formularios'
import type { CampoFormulario, FormularioResposta } from './types'

const campos: CampoFormulario[] = [
  { id: 's', tipo: 'secao', rotulo: 'Inspeção' }, { id: 'prot', tipo: 'sim_nao', rotulo: 'Proteção', obrigatorio: true }, { id: 'h', tipo: 'numero', rotulo: 'Horímetro' },
  { id: 'e', tipo: 'escolha', rotulo: 'Estado', opcoes: ['Bom', 'Ruim'], obrigatorio: true }, { id: 'm', tipo: 'multipla', rotulo: 'Itens', opcoes: ['A', 'B'] }, { id: 'd', tipo: 'data', rotulo: 'Data' },
]
describe('formulários', () => {
  it('pendências espelham o servidor', () => {
    expect(pendencias(campos, {})).toEqual(['Campo obrigatório: Proteção', 'Campo obrigatório: Estado'])
    expect(pendencias(campos, { prot: false, e: 'Ótimo', h: 'x' as never, m: ['C'], d: '24/12/2026' })).toEqual(['Número inválido: Horímetro', 'Opção inválida: Estado', 'Opção inválida: Itens', 'Data inválida: Data'])
    expect(pendencias(campos, { prot: true, e: 'Bom', h: 10.5, m: ['A'], d: '2026-12-24' })).toEqual([])
  })
  it('problemas do modelo', () => {
    expect(problemasModelo([{ id: 'a', tipo: 'escolha', rotulo: 'X', opcoes: ['1'] }, { id: 'a', tipo: 'texto', rotulo: 'Yy' }])).toEqual(['Campo 1: informe o rótulo', 'Campo 1: informe ao menos 2 opções', 'Campo 2: identificador repetido'])
  })
  it('texto e tabela de respostas (colunas de versões diferentes)', () => {
    expect(textoResposta(campos[1], true)).toBe('Sim')
    expect(textoResposta(campos[5], '2026-12-24')).toBe('24/12/2026')
    const r = (n: number, cs: CampoFormulario[], resp: FormularioResposta['respostas']) => ({ numero: n, obra_id: 'o', data: '2026-12-24', status: 'enviado', modelo_versao: cs.length, campos: cs, respostas: resp }) as FormularioResposta
    const t = tabelaRespostas([r(1, campos.slice(0, 3), { prot: true, h: 1520.5 }), r(2, [...campos.slice(0, 3), { id: 'novo', tipo: 'texto', rotulo: 'Responsável' }], { prot: false, novo: 'Ana' })], new Map([['o', 'Obra']]))
    expect(t[0]).toEqual(['Nº', 'Obra', 'Data', 'Situação', 'Versão do modelo', 'Proteção', 'Horímetro', 'Responsável'])
    expect(t[1]).toEqual([1, 'Obra', '24/12/2026', 'enviado', 3, 'Sim', 1520.5, ''])
    expect(t[2].slice(5)).toEqual(['Não', '', 'Ana'])
  })
  it('identificador do campo a partir do rótulo', () => {
    expect(novoIdCampo('Proteção das partes móveis', [])).toBe('protecao_das_partes_moveis')
    expect(novoIdCampo('Estado', ['estado'])).toBe('estado_2')
  })
})
