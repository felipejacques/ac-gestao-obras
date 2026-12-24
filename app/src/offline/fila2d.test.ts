import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach } from 'vitest'
import { BancoLocal } from './db'
import { MotorSync, type Remoto } from './sync'
import { limparCache, resumoBlobs } from './armazenamento'

function servidor() {
  const linhas = new Map<string, Record<string, unknown>>()
  const enviados: string[] = []
  const remoto: Remoto = {
    async inserir(_t, d) { linhas.set(String(d.id), { ...d, versao: 1 }); return { data: null, error: null } },
    async atualizar(_t, id, base, patch) {
      const l = linhas.get(id); if (!l || l.versao !== base) return { data: [], error: null }
      const nova = { ...l, ...patch, versao: Number(l.versao) + 1 }; linhas.set(id, nova); return { data: [nova], error: null }
    },
    async buscar(_t, id) { return { data: linhas.get(id) ?? null, error: null } },
    async listar() { return { data: [], error: null } },
    async enviarArquivo(caminho) { enviados.push(caminho); return { data: null, error: null } },
  }
  return { linhas, enviados, remoto }
}

let n = 0
const blob = (kb: number) => new Blob([new Uint8Array(kb * 1024)])

describe('fila de fotos (2D)', () => {
  let db: BancoLocal, srv: ReturnType<typeof servidor>, motor: MotorSync
  beforeEach(() => { db = new BancoLocal(`fila2d-${++n}`); srv = servidor(); motor = new MotorSync(db, srv.remoto) })

  async function foto(id: string, tipo = 'foto') {
    await db.blobs.put({ id, caminho: `e/${id}.jpg`, blob: blob(10), enviado: false, criado_em: new Date().toISOString() })
    await motor.criar('arquivos', { id, empresa_id: 'e', obra_id: 'o', entidade: 'rdo', entidade_id: 'r1', tipo, caminho: `e/${id}.jpg`, legenda: null })
  }

  it('"somente Wi-Fi" em rede móvel: registros seguem, fotos esperam e saem depois, na ordem', async () => {
    await motor.criar('ocorrencias', { id: 'oc1', empresa_id: 'e', obra_id: 'o', titulo: 'Escora' })
    await foto('f1')
    await motor.editar('arquivos', { id: 'f1', legenda: null }, { id: 'f1', legenda: 'Antes' }, { novoItem: true })
    await motor.criar('ocorrencias', { id: 'oc2', empresa_id: 'e', obra_id: 'o', titulo: 'Material' })

    motor.adiarMidia = () => true
    const r1 = await motor.sincronizar()
    expect(r1.adiados).toBe(1)
    expect(srv.linhas.has('oc1') && srv.linhas.has('oc2')).toBe(true)
    expect(srv.linhas.has('f1')).toBe(false)
    expect(srv.enviados).toHaveLength(0)
    expect(await db.fila.where('registro_id').equals('f1').count()).toBe(2) // a legenda espera junto com a foto

    motor.adiarMidia = () => false
    await motor.sincronizar()
    expect(srv.enviados).toEqual(['e/f1.jpg'])
    expect(srv.linhas.get('f1')?.legenda).toBe('Antes')
    expect(await db.fila.count()).toBe(0)
  })

  it('arquivos de documento não esperam o Wi-Fi', async () => {
    await foto('d1', 'documento')
    motor.adiarMidia = () => true
    const r = await motor.sincronizar()
    expect(r.adiados).toBe(0)
    expect(srv.linhas.has('d1')).toBe(true)
  })

  it('descartar uma foto que falhou remove também o conteúdo guardado', async () => {
    await foto('f2')
    srv.remoto.enviarArquivo = async () => ({ data: null, error: { code: '403', message: 'new row violates row-level security policy' } })
    await motor.sincronizar()
    expect((await db.fila.toArray())[0].estado).toBe('falha')
    await motor.descartar('arquivos', 'f2')
    expect(await db.blobs.get('f2')).toBeUndefined()
    expect(await db.arquivos.get('f2')).toBeUndefined()
  })

  it('tentar novamente devolve à fila e envia', async () => {
    await foto('f3')
    const original = srv.remoto.enviarArquivo!
    srv.remoto.enviarArquivo = async () => ({ data: null, error: { code: '403', message: 'sem permissão' } })
    await motor.sincronizar()
    srv.remoto.enviarArquivo = original
    await motor.reenviar('arquivos', 'f3')
    expect((await db.fila.toArray())[0].estado).toBe('pendente')
    await motor.sincronizar()
    expect(srv.linhas.has('f3')).toBe(true)
    expect((await db.blobs.get('f3'))?.enviado).toBe(true)
  })

  it('limpeza do cache remove só cópias já enviadas, das mais antigas', async () => {
    // o IndexedDB simulado do teste não preserva Blob: usa objetos com o mesmo campo size
    const blob = (kb: number) => ({ size: kb * 1024 }) as Blob
    await db.blobs.bulkPut([
      { id: 'a', caminho: 'a', blob: blob(100), enviado: true, criado_em: '2026-12-01T00:00:00Z' },
      { id: 'b', caminho: 'b', blob: blob(100), enviado: true, criado_em: '2026-12-10T00:00:00Z' },
      { id: 'c', caminho: 'c', blob: blob(100), enviado: false, criado_em: '2026-11-01T00:00:00Z' },
    ])
    const r = await limparCache(db, 150 * 1024)
    expect(r.removidos).toBe(1)
    expect(await db.blobs.get('a')).toBeUndefined()
    expect(await db.blobs.get('b')).toBeDefined()
    expect(await db.blobs.get('c')).toBeDefined() // nunca remove o que não foi enviado
    await limparCache(db, 0)
    const resumo = await resumoBlobs(db)
    expect(resumo).toMatchObject({ aguardando: 1, enviados: 0 })
  })
})
