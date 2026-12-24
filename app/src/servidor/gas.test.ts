/// <reference types="node" />
// Roda o Servidor.gs + Nucleo.gs de verdade, com imitações dos serviços do Google (Planilhas, Drive, etc.).
// Confere a camada da planilha: cabeçalho que cresce, textos longos divididos, alterações pela chave e fórmulas neutralizadas.
import { beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import path from 'node:path'
import { build } from 'rolldown'

const DIR = path.resolve(process.cwd(), '../apps-script') + '/'

class Faixa {
  private aba: AbaFalsa; private l: number; private c: number; private nl: number; private nc: number
  constructor(aba: AbaFalsa, l: number, c: number, nl: number, nc: number) { this.aba = aba; this.l = l; this.c = c; this.nl = nl; this.nc = nc }
  getValues() {
    const r: unknown[][] = []
    for (let i = 0; i < this.nl; i++) { const row: unknown[] = []; for (let j = 0; j < this.nc; j++) row.push(this.aba.g[this.l - 1 + i]?.[this.c - 1 + j] ?? ''); r.push(row) }
    return r
  }
  setValues(v: unknown[][]) {
    if (v.length !== this.nl || v.some((x) => x.length !== this.nc)) throw new Error('dimensões diferentes da faixa')
    v.forEach((row, i) => row.forEach((x, j) => {
      if (String(x).length > 50000) throw new Error('Célula acima de 50.000 caracteres')
      if (this.l + i > this.aba.maxL || this.c + j > this.aba.maxC) throw new Error('fora da grade')
      const s = String(x)
      // o Planilhas transformaria em fórmula: a marca invisível deve impedir
      if (s.startsWith('=')) throw new Error('fórmula gravada: ' + s.slice(0, 20))
      ;(this.aba.g[this.l - 1 + i] ??= [])[this.c - 1 + j] = x
    }))
    return this
  }
  setNumberFormat() { return this }
  setFontWeight() { return this }
}
class AbaFalsa {
  g: unknown[][] = []
  maxL = 1000; maxC = 26
  nome: string
  constructor(nome: string) { this.nome = nome }
  getRange(l: number, c: number, nl = 1, nc = 1) { return new Faixa(this, l, c, nl, nc) }
  getLastRow() { let n = 0; this.g.forEach((r, i) => { if (r?.some((x) => x !== '' && x !== undefined)) n = i + 1 }); return n }
  getLastColumn() { let n = 0; this.g.forEach((r) => r?.forEach((x, j) => { if (x !== '' && x !== undefined) n = Math.max(n, j + 1) })); return n }
  getMaxRows() { return this.maxL }
  getMaxColumns() { return this.maxC }
  insertColumnsAfter(_c: number, n: number) { this.maxC += n }
  insertRowsAfter(_l: number, n: number) { this.maxL += n }
  setFrozenRows() {}
}

function ambienteGoogle() {
  const abas = new Map<string, AbaFalsa>()
  const arquivos = new Map<string, { bytes: number[]; tipo: string; desc?: string }>()
  const props = new Map<string, string>()
  let n = 0
  const ss = { getId: () => 'planilha1', getSheetByName: (t: string) => abas.get(t) ?? null, insertSheet: (t: string) => { const a = new AbaFalsa(t); abas.set(t, a); return a } }
  const g = {
    SpreadsheetApp: { create: () => ss, openById: () => ss },
    DriveApp: {
      createFolder: () => ({ getId: () => 'pasta1' }),
      getFolderById: () => ({ createFile: (b: { bytes: number[]; tipo: string }) => { const id = `f${++n}`; arquivos.set(id, b); return { getId: () => id, setDescription: (d: string) => { arquivos.get(id)!.desc = d } } } }),
      getFileById: (id: string) => ({ getBlob: () => ({ getBytes: () => arquivos.get(id)!.bytes, getContentType: () => arquivos.get(id)!.tipo }) }),
    },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      base64Decode: (s: string) => [...Buffer.from(s, 'base64')],
      base64Encode: (b: number[]) => Buffer.from(b).toString('base64'),
      newBlob: (bytes: number[], tipo: string) => ({ bytes, tipo, getBytes: () => bytes }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props.get(k) ?? null, setProperty: (k: string, v: string) => props.set(k, v) }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'dono@exemplo.com' }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s: string) => ({ setMimeType: () => ({ texto: s }) }) },
    UrlFetchApp: {
      fetch: (url: string) => {
        const t = decodeURIComponent(url.split('id_token=')[1])
        const [email, nome] = t.split('|')
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ aud: '103591012509-4206sv5qd3m0ddugk9huj2bab9rtscjd.apps.googleusercontent.com',
          iss: 'https://accounts.google.com', exp: String(Math.floor(Date.now() / 1000) + 3600), email, name: nome, email_verified: 'true' }) }
      },
    },
    Logger: { log: () => {} },
    console,
  }
  return { g, abas, arquivos }
}

let nucleo = ''
beforeAll(async () => {
  const r = await build({ cwd: process.cwd(), input: path.resolve(process.cwd(), 'src/servidor/gas.ts'), platform: 'neutral', transform: { target: 'es2019' }, output: { format: 'iife', name: 'Nucleo' }, write: false })
  nucleo = r.output[0].code
})

function carregar() {
  const { g, abas, arquivos } = ambienteGoogle()
  const ctx = vm.createContext({ ...g })
  vm.runInContext(nucleo, ctx)
  vm.runInContext(readFileSync(DIR + 'Servidor.gs', 'utf8'), ctx)
  ;(ctx as any).configurar()
  const post = (acao: string, dados: unknown = {}, token?: string) => {
    const r = (ctx as any).doPost({ postData: { contents: JSON.stringify({ acao, dados, token, userAgent: 'teste' }) } })
    return JSON.parse(r.texto)
  }
  return { post, abas, arquivos }
}

describe('Apps Script com planilha imitada', () => {
  it('login do dono, cadastro e leitura de volta com os tipos certos', () => {
    const { post, abas } = carregar()
    const l = post('login', { idToken: 'dono@exemplo.com|Dono' })
    expect(l.ok).toBe(true)
    const T = l.dados.token, emp = l.dados.membros[0].empresa_id
    const cli = crypto.randomUUID(), obra = crypto.randomUUID(), rdo = crypto.randomUUID()
    expect(post('inserir', { tabela: 'clientes', dados: { id: cli, empresa_id: emp, nome: '=HYPERLINK("x")', tipo_pessoa: 'PJ' } }, T).ok).toBe(true)
    expect(post('inserir', { tabela: 'obras', dados: { id: obra, empresa_id: emp, nome: 'Casa', cliente_id: cli, percentual_conclusao: 12.5 } }, T).ok).toBe(true)
    // RDO com texto enorme (vai para colunas de continuação)
    const longo = 'x'.repeat(19000)
    const atividades = Array.from({ length: 6 }, (_, i) => ({ id: `a${i}`, descricao: `${i}-${longo}` }))
    const ins = post('inserir', { tabela: 'rdos', dados: { id: rdo, empresa_id: emp, obra_id: obra, data: '2026-12-23', atividades, observacoes: '-começa com sinal' } }, T)
    expect(ins.ok).toBe(true)
    const cab = abas.get('rdos')!.g[0] as string[]
    expect(cab.some((c) => c.startsWith('atividades#'))).toBe(true)
    const r = post('buscar', { tabela: 'rdos', id: rdo }, T).dados
    expect(r.atividades).toHaveLength(6)
    expect(r.atividades[5].descricao.length).toBe(19002)
    expect(r.observacoes).toBe('-começa com sinal')
    expect(r.numero).toBe(1)
    const o = post('buscar', { tabela: 'obras', id: obra }, T).dados
    expect(o.percentual_conclusao).toBe(12.5)
    expect(o.cliente_nome).toBe('=HYPERLINK("x")')
    // alteração regrava a linha certa e aumenta a versão
    const up = post('atualizar', { tabela: 'obras', id: obra, base_versao: 1, patch: { nome: 'Casa 2' } }, T)
    expect(up.dados[0].versao).toBe(2)
    expect(post('listar', { tabela: 'obras', empresa_id: emp }, T).dados.map((x: any) => x.nome)).toEqual(['Casa 2'])
    // arquivo vai para o Drive e volta igual
    const caminho = `${emp}/obras/${obra}/rdo/${crypto.randomUUID()}.jpg`
    expect(post('enviarArquivo', { caminho, base64: Buffer.from('conteúdo da foto').toString('base64'), mime: 'image/jpeg' }, T).ok).toBe(true)
    expect(post('inserir', { tabela: 'arquivos', dados: { empresa_id: emp, obra_id: obra, entidade: 'rdo', entidade_id: rdo, tipo: 'foto', caminho, mime: 'image/jpeg', tamanho: 17 } }, T).ok).toBe(true)
    const b = post('baixarArquivo', { caminho }, T).dados
    expect(Buffer.from(b.base64, 'base64').toString()).toBe('conteúdo da foto')
    // erro de regra chega ao aplicativo com código e mensagem
    const e = post('inserir', { tabela: 'rdos', dados: { empresa_id: emp, obra_id: obra, data: '2026-12-23' } }, T)
    expect(e.ok).toBe(false)
    expect(e.erro.code).toBe('23505')
    // a auditoria registrou sem ler a aba inteira a cada gravação
    expect(abas.get('auditoria')!.getLastRow()).toBeGreaterThan(5)
  })

  it('quem não foi liberado não entra', () => {
    const { post } = carregar()
    expect(post('login', { idToken: 'estranho@exemplo.com|E' }).ok).toBe(false)
  })
})
