import { describe, it, expect } from 'vitest'
import { cnpjValido, cpfValido, formatarDocumento } from './documentos'
import { data, moeda, parseNumeroBR, percentual, diasEntre } from './format'
import { menuVisivel, pode } from './permissoes'
import { mensagemErro } from './erros'

describe('CPF/CNPJ', () => {
  it('valida dígitos verificadores', () => {
    expect(cpfValido('529.982.247-25')).toBe(true)
    expect(cpfValido('529.982.247-24')).toBe(false)
    expect(cpfValido('111.111.111-11')).toBe(false)
    expect(cnpjValido('11.444.777/0001-61')).toBe(true)
    expect(cnpjValido('11.444.777/0001-62')).toBe(false)
    expect(cnpjValido('00000000000000')).toBe(false)
  })
  it('formata', () => {
    expect(formatarDocumento('52998224725')).toBe('529.982.247-25')
    expect(formatarDocumento('11444777000161')).toBe('11.444.777/0001-61')
  })
})

describe('formatação pt-BR', () => {
  it('datas DD/MM/AAAA sem erro de fuso', () => {
    expect(data('2026-01-01')).toBe('01/01/2026')
    expect(data(null)).toBe('—')
  })
  it('moeda em reais', () => {
    expect(moeda(1234.5).replace(/\s/g, ' ')).toBe('R$ 1.234,50')
  })
  it('percentual', () => {
    expect(percentual(58)).toBe('58,0%')
  })
  it('interpreta números digitados', () => {
    expect(parseNumeroBR('1.234,56')).toBe(1234.56)
    expect(parseNumeroBR('R$ 10,5')).toBe(10.5)
    expect(parseNumeroBR('1234.56')).toBe(1234.56)
    expect(parseNumeroBR('')).toBeNull()
  })
  it('dias entre datas', () => {
    expect(diasEntre('2026-01-01', '2026-03-01')).toBe(59)
  })
})

describe('permissões na interface', () => {
  it('menu mostra somente módulos permitidos', () => {
    const p = new Set(['obras:ver', 'clientes:ver'])
    expect(menuVisivel(p).map((m) => m.modulo)).toEqual(['obras', 'clientes'])
    expect(pode(p, 'financeiro', 'ver')).toBe(false)
  })
})

describe('mensagens de erro', () => {
  it('traduz códigos do PostgreSQL', () => {
    expect(mensagemErro({ code: '23505', message: 'clientes_documento_unico' })).toBe('Já existe um cliente com este CPF/CNPJ.')
    expect(mensagemErro({ code: '42501', message: 'new row violates row-level security policy' })).toBe('Você não tem permissão para esta ação.')
    expect(mensagemErro({ message: 'Invalid login credentials' })).toBe('E-mail ou senha incorretos.')
  })
})
