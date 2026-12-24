import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach } from 'vitest'
import { BancoLocal } from './db'
import { MotorSync, diferenca, type Remoto } from './sync'

/** Servidor falso em memória com controle de versão e simulação de queda de rede */
function servidorFalso() {
  const linhas = new Map<string, Record<string, unknown>>()
  const estado = { online: true, insercoes: 0, negarEdicao: false, consultas: [] as ({ campo: string; valor: string } | null)[] }
  const redeCaiu = () => { throw new TypeError('Failed to fetch') }
  const remoto: Remoto = {
    async inserir(_t, dados) {
      if (!estado.online) redeCaiu()
      estado.insercoes++
      const id = String(dados.id)
      if (linhas.has(id)) return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "obras_pkey"' } }
      linhas.set(id, { ...dados, versao: 1, codigo: 'OB-2026-0001' })
      return { data: null, error: null }
    },
    async atualizar(_t, id, base, patch) {
      if (!estado.online) redeCaiu()
      const l = linhas.get(id)
      if (!l || estado.negarEdicao || l.versao !== base) return { data: [], error: null }
      const nova = { ...l, ...patch, versao: Number(l.versao) + 1 }
      linhas.set(id, nova)
      return { data: [nova], error: null }
    },
    async buscar(_t, id) {
      if (!estado.online) redeCaiu()
      return { data: linhas.get(id) ?? null, error: null }
    },
    async listar(_t, emp, desde) {
      estado.consultas.push(desde ?? null)
      return { data: [...linhas.values()].filter((l) => l.empresa_id === emp && (!desde || String(l[desde.campo]) >= desde.valor)), error: null }
    },
  }
  return { linhas, estado, remoto }
}

const EMP = 'emp-1'
let n = 0

describe('motor de sincronização offline', () => {
  let db: BancoLocal
  let srv: ReturnType<typeof servidorFalso>
  let motor: MotorSync

  beforeEach(async () => {
    db = new BancoLocal(`teste-${++n}`)
    srv = servidorFalso()
    motor = new MotorSync(db, srv.remoto)
  })

  it('cria offline, mantém "pendente" e sincroniza ao reconectar sem duplicar', async () => {
    srv.estado.online = false
    await motor.criar('obras', { id: 'o1', empresa_id: EMP, nome: 'Obra A', status: 'prevista', cliente_id: 'c1' })
    expect((await db.obras.get('o1'))?._sync).toBe('pendente')

    const r1 = await motor.sincronizar()
    expect(r1.semConexao).toBe(true)
    expect((await db.obras.get('o1'))?._sync).toBe('pendente')
    expect(await db.fila.count()).toBe(1)

    srv.estado.online = true
    const r2 = await motor.sincronizar()
    expect(r2.enviados).toBe(1)
    const local = await db.obras.get('o1')
    expect(local?._sync).toBe('sincronizado')
    expect(local?.codigo).toBe('OB-2026-0001') // código gerado pelo servidor
    expect(srv.linhas.size).toBe(1)
    expect(await db.fila.count()).toBe(0)
  })

  it('reenvio de um insert já gravado não duplica (chave primária)', async () => {
    await motor.criar('obras', { id: 'o2', empresa_id: EMP, nome: 'Obra B', status: 'prevista', cliente_id: 'c1' })
    srv.linhas.set('o2', { id: 'o2', empresa_id: EMP, nome: 'Obra B', versao: 1 }) // servidor já recebeu antes
    const r = await motor.sincronizar()
    expect(r.enviados).toBe(1)
    expect(srv.linhas.size).toBe(1)
    expect((await db.obras.get('o2'))?._sync).toBe('sincronizado')
  })

  it('edições antes do envio são fundidas no insert pendente', async () => {
    srv.estado.online = false
    const reg = { id: 'o3', empresa_id: EMP, nome: 'Obra C', status: 'prevista', cliente_id: 'c1', versao: 0 }
    await motor.criar('obras', reg)
    await motor.editar('obras', reg, { ...reg, nome: 'Obra C editada' })
    expect(await db.fila.count()).toBe(1)
    srv.estado.online = true
    await motor.sincronizar()
    expect(srv.linhas.get('o3')?.nome).toBe('Obra C editada')
  })

  it('envia somente os campos alterados e incrementa a versão', async () => {
    srv.linhas.set('o4', { id: 'o4', empresa_id: EMP, nome: 'Obra D', percentual_conclusao: 10, versao: 3 })
    await motor.puxar('obras', EMP)
    const orig = (await db.obras.get('o4'))! as unknown as Record<string, unknown>
    await motor.editar('obras', orig, { ...orig, percentual_conclusao: 25 })
    const fila = await db.fila.toArray()
    expect(fila[0].dados).toEqual({ percentual_conclusao: 25 })
    expect(fila[0].base_versao).toBe(3)
    await motor.sincronizar()
    expect(srv.linhas.get('o4')?.versao).toBe(4)
    expect((await db.obras.get('o4'))?._sync).toBe('sincronizado')
  })

  it('edição feita a partir de uma cópia da tela anterior à própria sincronização não vira conflito', async () => {
    srv.linhas.set('o9', { id: 'o9', empresa_id: EMP, nome: 'Obra Z', status: 'a', versao: 1 })
    await motor.puxar('obras', EMP)
    const tela = (await db.obras.get('o9'))! as unknown as Record<string, unknown>
    await motor.editar('obras', tela, { ...tela, status: 'b' })
    await motor.sincronizar()
    expect(srv.linhas.get('o9')?.versao).toBe(2)
    // a tela ainda mostra a cópia com versão 1 (antes de atualizar) e o usuário age de novo
    await motor.editar('obras', { ...tela, status: 'b' }, { ...tela, status: 'c' })
    expect((await db.fila.toArray())[0].base_versao).toBe(2)
    await motor.sincronizar()
    expect(srv.linhas.get('o9')?.status).toBe('c')
    expect((await db.obras.get('o9'))?._sync).toBe('sincronizado')
  })

  it('detecta conflito quando outra pessoa alterou o registro e não sobrescreve', async () => {
    srv.linhas.set('o5', { id: 'o5', empresa_id: EMP, nome: 'Original', versao: 1 })
    await motor.puxar('obras', EMP)
    const orig = (await db.obras.get('o5'))! as unknown as Record<string, unknown>
    // outra pessoa altera no servidor
    srv.linhas.set('o5', { id: 'o5', empresa_id: EMP, nome: 'Alterado por outro', versao: 2 })
    await motor.editar('obras', orig, { ...orig, nome: 'Minha alteração' })
    const r = await motor.sincronizar()
    expect(r.conflitos).toBe(1)
    expect(srv.linhas.get('o5')?.nome).toBe('Alterado por outro')
    const local = await db.obras.get('o5')
    expect(local?._sync).toBe('conflito')
    expect((local?._servidor as Record<string, unknown>).nome).toBe('Alterado por outro')

    // usuário decide manter a sua versão
    await motor.resolverConflito('obras', 'o5', 'minha')
    await motor.sincronizar()
    expect(srv.linhas.get('o5')?.nome).toBe('Minha alteração')
    expect(srv.linhas.get('o5')?.versao).toBe(3)
  })

  it('conflito resolvido com a versão do servidor descarta a alteração local', async () => {
    srv.linhas.set('o6', { id: 'o6', empresa_id: EMP, nome: 'A', versao: 1 })
    await motor.puxar('obras', EMP)
    const orig = (await db.obras.get('o6'))! as unknown as Record<string, unknown>
    srv.linhas.set('o6', { id: 'o6', empresa_id: EMP, nome: 'B', versao: 2 })
    await motor.editar('obras', orig, { ...orig, nome: 'C' })
    await motor.sincronizar()
    await motor.resolverConflito('obras', 'o6', 'servidor')
    expect((await db.obras.get('o6'))?.nome).toBe('B')
    expect(await db.fila.count()).toBe(0)
  })

  it('sem permissão gera "falha" e não bloqueia outros registros', async () => {
    srv.linhas.set('o7', { id: 'o7', empresa_id: EMP, nome: 'X', versao: 1 })
    await motor.puxar('obras', EMP)
    const orig = (await db.obras.get('o7'))! as unknown as Record<string, unknown>
    srv.estado.negarEdicao = true
    srv.linhas.delete('o7') // simula registro inacessível
    await motor.editar('obras', orig, { ...orig, nome: 'Y' })
    await motor.criar('clientes', { id: 'c9', empresa_id: EMP, nome: 'Cliente', tipo_pessoa: 'PJ' })
    const r = await motor.sincronizar()
    expect(r.falhas).toBe(1)
    expect(r.enviados).toBe(1)
    expect((await db.obras.get('o7'))?._sync).toBe('falha')
    expect((await db.clientes.get('c9'))?._sync).toBe('sincronizado')
  })

  it('puxar não sobrescreve alterações locais pendentes', async () => {
    srv.linhas.set('o8', { id: 'o8', empresa_id: EMP, nome: 'Servidor', versao: 1 })
    await motor.puxar('obras', EMP)
    const orig = (await db.obras.get('o8'))! as unknown as Record<string, unknown>
    srv.estado.online = false
    await motor.editar('obras', orig, { ...orig, nome: 'Local' })
    await motor.puxar('obras', EMP)
    expect((await db.obras.get('o8'))?.nome).toBe('Local')
  })

  it('diferenca ignora campos locais e somente leitura', () => {
    const a = { id: '1', nome: 'a', _sync: 'pendente', cliente_nome: 'x', versao: 1 }
    const b = { id: '1', nome: 'b', _sync: 'sincronizado', cliente_nome: 'y', versao: 2 }
    expect(diferenca('obras', a, b)).toEqual({ nome: 'b' })
  })
})

describe('gravação já aplicada (resposta perdida)', () => {
  it('não gera conflito quando o servidor já tem exatamente a alteração enviada', async () => {
    const db = new BancoLocal(`teste-perdida-${Date.now()}`)
    const linhas = new Map<string, Record<string, unknown>>([['x', { id: 'x', empresa_id: 'e', nome: 'A', versao: 1, arquivado_em: null }]])
    let chamadas = 0
    const remoto: Remoto = {
      async inserir() { return { data: null, error: null } },
      async atualizar(_t, id, base, patch) {
        chamadas++
        const l = linhas.get(id)!
        if (l.versao !== base) return { data: [], error: null }
        linhas.set(id, { ...l, ...patch, arquivado_em: patch.arquivado_em ? '2026-12-19T12:00:00.123+00:00' : null, versao: 2 })
        // 1ª chamada: grava, mas a resposta "se perde" (volta vazia)
        return { data: chamadas === 1 ? [] : [linhas.get(id)!], error: null }
      },
      async buscar(_t, id) { return { data: linhas.get(id) ?? null, error: null } },
      async listar() { return { data: [...linhas.values()], error: null } },
    }
    const motor = new MotorSync(db, remoto)
    await motor.puxar('obras', 'e')
    const orig = (await db.obras.get('x'))! as unknown as Record<string, unknown>
    await motor.editar('obras', orig, { ...orig, arquivado_em: new Date().toISOString(), motivo_arquivamento: 'motivo de teste' })
    const r = await motor.sincronizar()
    expect(r.conflitos).toBe(0)
    expect(r.enviados).toBe(1)
    expect((await db.obras.get('x'))?._sync).toBe('sincronizado')
  })

  it('alteração feita enquanto o envio está em curso não se perde', async () => {
    const db = new BancoLocal(`teste-corrida-${++n}`)
    const srv = servidorFalso()
    const motor = new MotorSync(db, srv.remoto)
    await motor.criar('obras', { id: 'o9', empresa_id: EMP, nome: 'Obra', status: 'prevista', cliente_id: 'c1' })
    await motor.sincronizar()
    const v1 = (await db.obras.get('o9'))!
    await motor.editar('obras', v1 as never, { ...v1, status: 'em_andamento' } as never)
    // o servidor demora a responder; nesse meio tempo o usuário faz outra alteração
    const original = srv.remoto.atualizar
    let liberar!: () => void
    const espera = new Promise<void>((ok) => { liberar = ok })
    srv.remoto.atualizar = async (...a) => { await espera; return original(...a) }
    const envio = motor.sincronizar()
    await new Promise((ok) => setTimeout(ok, 20))
    const v2 = (await db.obras.get('o9'))!
    await motor.editar('obras', v2 as never, { ...v2, nome: 'Obra renomeada' } as never)
    liberar()
    await envio
    srv.remoto.atualizar = original
    expect(srv.linhas.get('o9')).toMatchObject({ status: 'em_andamento', nome: 'Obra renomeada', versao: 3 })
    expect(await db.fila.count()).toBe(0)
    expect((await db.obras.get('o9'))?._sync).toBe('sincronizado')
  })

  it('duas mudanças de status feitas durante um envio em curso seguem sem conflito falso', async () => {
    const db = new BancoLocal(`teste-rapido-${++n}`)
    const srv = servidorFalso()
    const motor = new MotorSync(db, srv.remoto)
    await motor.criar('obras', { id: 'o7', empresa_id: EMP, nome: 'Ocorrência', status: 'aberta', cliente_id: 'c1' })
    await motor.sincronizar()
    const v1 = (await db.obras.get('o7'))!
    await motor.editar('obras', v1 as never, { ...v1, nome: 'Ocorrência tratada' } as never)
    const original = srv.remoto.atualizar
    let liberar!: () => void
    const espera = new Promise<void>((ok) => { liberar = ok })
    let primeira = true
    srv.remoto.atualizar = async (...a) => { if (primeira) { primeira = false; await espera } return original(...a) }
    const envio = motor.sincronizar()
    await new Promise((ok) => setTimeout(ok, 20))
    // a tela ainda mostra a cópia de antes do envio
    await motor.editar('obras', { ...v1, nome: 'Ocorrência tratada' } as never, { ...v1, nome: 'Ocorrência tratada', status: 'resolvida' } as never, { novoItem: true })
    await motor.editar('obras', { ...v1, nome: 'Ocorrência tratada', status: 'resolvida' } as never, { ...v1, nome: 'Ocorrência tratada', status: 'encerrada' } as never, { novoItem: true })
    liberar()
    await envio
    await motor.sincronizar()
    srv.remoto.atualizar = original
    expect(srv.linhas.get('o7')).toMatchObject({ status: 'encerrada', versao: 4 })
    expect(await db.fila.count()).toBe(0)
    expect((await db.obras.get('o7'))?._sync).toBe('sincronizado')
  })

  it('sequência de status feita sem internet é enviada passo a passo, na ordem', async () => {
    const db = new BancoLocal(`teste-seq-${++n}`)
    const srv = servidorFalso()
    const motor = new MotorSync(db, srv.remoto)
    const transicoes: string[] = []
    const original = srv.remoto.atualizar
    srv.remoto.atualizar = async (t, id, base, patch) => { if (patch.status) transicoes.push(String(patch.status)); return original(t, id, base, patch) }
    await motor.criar('obras', { id: 'o5', empresa_id: EMP, nome: 'OS', status: 'aberta', cliente_id: 'c1' })
    await motor.sincronizar()
    srv.estado.online = false
    let atual = (await db.obras.get('o5'))!
    for (const st of ['em_execucao', 'pausada', 'em_execucao', 'finalizada']) {
      const novo = { ...atual, status: st }
      await motor.editar('obras', atual as never, novo as never, { novoItem: true })
      atual = (await db.obras.get('o5'))!
    }
    await motor.editar('obras', atual as never, { ...atual, nome: 'OS com relato' } as never)
    expect(await db.fila.count()).toBe(4)
    srv.estado.online = true
    await motor.sincronizar()
    expect(transicoes).toEqual(['em_execucao', 'pausada', 'em_execucao', 'finalizada'])
    expect(srv.linhas.get('o5')).toMatchObject({ status: 'finalizada', nome: 'OS com relato', versao: 5 })
    expect(await db.fila.count()).toBe(0)
  })
})

describe('leitura incremental', () => {
  let db: BancoLocal
  let srv: ReturnType<typeof servidorFalso>
  let motor: MotorSync
  beforeEach(() => { db = new BancoLocal(`inc-${++n}`); srv = servidorFalso(); motor = new MotorSync(db, srv.remoto) })

  it('leitura incremental baixa só o que mudou, usa o relógio do servidor e não remove nada', async () => {
    srv.linhas.set('a1', { id: 'a1', empresa_id: EMP, titulo: 'A', atualizado_em: '2026-12-20T10:00:00.000Z' })
    srv.linhas.set('a2', { id: 'a2', empresa_id: EMP, titulo: 'B', atualizado_em: '2026-12-21T10:00:00.000Z' })
    // sem cursor, a primeira leitura é completa
    expect((await motor.puxar('atividades', EMP, 'incremental')).incremental).toBe(false)
    expect((await db.meta.get(`cursor-${EMP}-atividades`))?.valor).toBe('2026-12-21T10:00:00.000Z')

    srv.linhas.delete('a1')
    srv.linhas.set('a2', { id: 'a2', empresa_id: EMP, titulo: 'B2', atualizado_em: '2026-12-22T10:00:00.000Z' })
    const r = await motor.puxar('atividades', EMP, 'incremental')
    expect(r).toEqual({ recebidos: 1, incremental: true })
    expect(srv.estado.consultas.at(-1)).toEqual({ campo: 'atualizado_em', valor: '2026-12-21T09:58:00.000Z' }) // folga de 2 min
    expect((await db.atividades.get('a2'))?.titulo).toBe('B2')
    expect(await db.atividades.get('a1')).toBeTruthy() // só a leitura completa remove

    await motor.puxar('atividades', EMP, 'completo')
    expect(await db.atividades.get('a1')).toBeUndefined()
  })

  it('obras sempre usam leitura completa (campos calculados no servidor)', async () => {
    await db.meta.put({ chave: `cursor-${EMP}-obras`, valor: '2026-12-21T10:00:00.000Z' })
    expect((await motor.puxar('obras', EMP, 'incremental')).incremental).toBe(false)
  })
})
