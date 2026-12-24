import { describe, expect, it } from 'vitest'
import { resumirDia, tempoDoCodigo } from './clima'
import { dimensoesReduzidas } from './imagem'
import { acoesDeStatus, caminhoArquivo, horasDaLinha, horasEmHHMM, horasJornada, podeAssinarAgora, podeEditarConteudo, podeNovaRevisao, totaisMaoObra, validarRdo, type ContextoRdo } from './rdo'
import type { Rdo } from './types'

const base: Rdo = {
  id: 'r1', empresa_id: 'e', obra_id: 'o', versao: 1, numero: 1, revisao: 0, rdo_origem_id: null, substituido_por: null,
  motivo_revisao: null, data: '2026-12-19', status: 'em_preenchimento', motivo_status: null, hora_inicio: '07:00', hora_fim: '17:00',
  intervalo_min: 60, clima: {}, mao_obra: [], equipamentos: [], atividades: [], materiais: [], ocorrencias: [], observacoes: null,
  arquivado_em: null, motivo_arquivamento: null, criado_por: 'u1',
}
const autor: ContextoRdo = { podeCriar: true, podeEditar: false, podeAprovar: false, podeAssinar: false, ehCliente: false, userId: 'u1' }
const engenheiro: ContextoRdo = { podeCriar: true, podeEditar: true, podeAprovar: true, podeAssinar: true, ehCliente: false, userId: 'u2' }
const cliente: ContextoRdo = { podeCriar: false, podeEditar: false, podeAprovar: true, podeAssinar: true, ehCliente: true, userId: 'u3' }

describe('clima', () => {
  it('mapeia códigos WMO', () => {
    expect(tempoDoCodigo(0)).toBe('ensolarado')
    expect(tempoDoCodigo(2)).toBe('parcialmente_nublado')
    expect(tempoDoCodigo(3)).toBe('nublado')
    expect(tempoDoCodigo(45)).toBe('neblina')
    expect(tempoDoCodigo(61)).toBe('chuvoso')
    expect(tempoDoCodigo(81)).toBe('chuvoso')
    expect(tempoDoCodigo(95)).toBe('tempestade')
  })
  it('resume o dia pelo pior tempo de cada período', () => {
    const time = Array.from({ length: 24 }, (_, h) => `2026-12-19T${String(h).padStart(2, '0')}:00`)
    const weather_code = time.map((_, h) => (h === 9 ? 61 : h === 15 ? 3 : h === 20 ? 95 : 0))
    const r = resumirDia({ time, weather_code, temperature_2m: time.map((_, h) => 18 + h / 2), precipitation: time.map((_, h) => (h === 9 ? 2.5 : 0)) }, '2026-12-19')!
    expect(r.manha?.tempo).toBe('chuvoso')
    expect(r.tarde?.tempo).toBe('nublado')
    expect(r.noite?.tempo).toBe('tempestade')
    expect(r.manha?.condicao).toBeNull() // condição de trabalho nunca é presumida
    expect(r.temp_min).toBe(18); expect(r.temp_max).toBe(29.5); expect(r.precipitacao_mm).toBe(2.5)
  })
  it('sem dados para a data retorna null (não inventa)', () => {
    expect(resumirDia({ time: ['2026-12-18T10:00'], weather_code: [0], temperature_2m: [20], precipitation: [0] }, '2026-12-19')).toBeNull()
  })
})

describe('RDO', () => {
  it('totaliza efetivo e homem-hora só de quem trabalhou', () => {
    const t = totaisMaoObra({ mao_obra: [
      { id: '1', funcao: 'Pedreiro', quantidade: 4, horas: 8, tipo: 'propria', situacao: 'presente' },
      { id: '2', funcao: 'Servente', quantidade: 2, horas: 8, tipo: 'propria', situacao: 'falta' },
      { id: '3', funcao: 'Eletricista', quantidade: 1, horas: 4.5, tipo: 'terceirizada', situacao: 'presente' },
    ] })
    expect(t).toEqual({ efetivo: 5, hh: 36.5, ausentes: 2 })
  })
  it('calcula a jornada', () => {
    expect(horasJornada('07:00', '17:00', 60)).toBe(9)
    expect(horasJornada('07:00', null, 60)).toBeNull()
  })
  it('calcula as horas de cada pessoa pela entrada, saída e intervalo', () => {
    expect(horasDaLinha({ entrada: '07:00', saida: '17:00', intervalo: '01:00', horas: 3 })).toBe(9)
    expect(horasDaLinha({ entrada: '07:30', saida: '12:00', intervalo: null, horas: null })).toBe(4.5)
    expect(horasDaLinha({ entrada: null, saida: null, intervalo: null, horas: 6 })).toBe(6)
    expect(horasEmHHMM(8.5)).toBe('08:30')
  })
  it('valida como o banco', () => {
    expect(validarRdo(base)).toEqual([])
    const e = validarRdo({ ...base, hora_fim: '06:00', mao_obra: [{ id: '1', funcao: ' ', quantidade: 1, horas: 25, tipo: 'propria', situacao: 'presente' }] })
    expect(e.join(' ')).toMatch(/fim do expediente/)
    expect(e.join(' ')).toMatch(/informe a função/)
    expect(e.join(' ')).toMatch(/horas entre 0 e 24/)
  })
  it('edição: autor com "criar" edita o próprio; cliente nunca; bloqueado após revisão', () => {
    expect(podeEditarConteudo(base, autor)).toBe(true)
    expect(podeEditarConteudo({ ...base, criado_por: 'outro' }, autor)).toBe(false)
    expect(podeEditarConteudo(base, cliente)).toBe(false)
    expect(podeEditarConteudo({ ...base, status: 'aguardando_assinatura' }, engenheiro)).toBe(false)
    expect(podeEditarConteudo({ ...base, substituido_por: 'r2' }, engenheiro)).toBe(false)
  })
  it('fluxo de status por papel', () => {
    expect(acoesDeStatus(base, autor, 0).map((a) => a.para)).toEqual(['aguardando_revisao'])
    expect(acoesDeStatus({ ...base, status: 'aguardando_revisao' }, autor, 0).map((a) => a.para)).toEqual(['em_preenchimento'])
    expect(acoesDeStatus({ ...base, status: 'aguardando_revisao' }, engenheiro, 0).map((a) => a.para)).toContain('aguardando_assinatura')
    // sem assinatura não segue
    expect(acoesDeStatus({ ...base, status: 'aguardando_assinatura' }, engenheiro, 0).map((a) => a.para)).toEqual(['devolvido'])
    expect(acoesDeStatus({ ...base, status: 'aguardando_assinatura' }, engenheiro, 1).map((a) => a.para)).toEqual(['aguardando_aprovacao_cliente', 'aprovado', 'devolvido'])
    expect(acoesDeStatus({ ...base, status: 'aguardando_aprovacao_cliente' }, cliente, 1).map((a) => a.para)).toEqual(['aprovado', 'reprovado'])
    expect(acoesDeStatus({ ...base, status: 'aprovado' }, cliente, 1)).toEqual([])
    expect(acoesDeStatus({ ...base, status: 'devolvido' }, engenheiro, 0).find((a) => a.para === 'aguardando_revisao')).toBeTruthy()
  })
  it('assinatura e revisão', () => {
    expect(podeAssinarAgora({ ...base, status: 'aguardando_assinatura' }, engenheiro, false)).toBe(true)
    expect(podeAssinarAgora({ ...base, status: 'aguardando_assinatura' }, engenheiro, true)).toBe(false)
    expect(podeAssinarAgora(base, engenheiro, false)).toBe(false)
    expect(podeNovaRevisao({ ...base, status: 'aprovado' }, engenheiro)).toBe(true)
    expect(podeNovaRevisao({ ...base, status: 'aprovado' }, cliente)).toBe(false)
    expect(podeNovaRevisao(base, engenheiro)).toBe(false)
  })
  it('caminho de arquivo dentro da pasta da obra (regra do Storage)', () => {
    expect(caminhoArquivo('E', 'O', 'rdo', 'R', 'A')).toBe('E/obras/O/rdo/R/A.jpg')
  })
})

describe('fotos', () => {
  it('reduz mantendo a proporção sem ampliar', () => {
    expect(dimensoesReduzidas(4000, 3000)).toEqual({ largura: 1600, altura: 1200 })
    expect(dimensoesReduzidas(3000, 4000)).toEqual({ largura: 1200, altura: 1600 })
    expect(dimensoesReduzidas(800, 600)).toEqual({ largura: 800, altura: 600 })
  })
})
