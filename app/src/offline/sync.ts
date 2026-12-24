// Motor de sincronização offline-first.
//
// * Todo registro é gravado primeiro no dispositivo (IndexedDB) e uma operação
//   entra na fila. A fila é enviada em ordem quando há conexão.
// * IDs são gerados no dispositivo: reenviar um insert não duplica.
// * Edições levam a versão conhecida (base_versao). Se o servidor tiver outra
//   versão, nada é sobrescrito e o registro fica em "conflito" para o usuário decidir.

import type { BancoLocal, ItemFila, TabelaLocal } from './db'
import type { EstadoSync } from '../lib/types'
import { ehErroDeRede, mensagemErro } from '../lib/erros'

export interface RespostaRemota<T> { data: T | null; error: { code?: string; message: string } | null }

/** Acesso ao servidor (implementado com Supabase; substituível em testes) */
export interface Remoto {
  inserir(tabela: TabelaLocal, dados: Record<string, unknown>): Promise<RespostaRemota<Record<string, unknown>>>
  atualizar(tabela: TabelaLocal, id: string, baseVersao: number, patch: Record<string, unknown>): Promise<RespostaRemota<Record<string, unknown>[]>>
  buscar(tabela: TabelaLocal, id: string): Promise<RespostaRemota<Record<string, unknown>>>
  /** Lista os registros visíveis; com `desde`, só os alterados a partir daquele instante (campo de data do servidor). */
  listar(tabela: TabelaLocal, empresaId: string, desde?: { campo: string; valor: string }): Promise<RespostaRemota<Record<string, unknown>[]>>
  /** Envia o conteúdo de um arquivo ao Storage (repetir o envio não duplica) */
  enviarArquivo?(caminho: string, blob: Blob): Promise<RespostaRemota<null>>
}

/** Campos que existem só na view ou só no dispositivo e não são enviados */
/** Tabelas só de inclusão usam a data de criação como cursor. */
const CAMPO_CURSOR: Partial<Record<TabelaLocal, string>> = { assinaturas: 'criado_em', eventosEquipamento: 'criado_em', movimentos: 'criado_em' }
/** Visões com campos calculados (avanço, custos) e cadastros pequenos: sempre leitura completa. */
const SEMPRE_COMPLETO = new Set<TabelaLocal>(['obras', 'financeiro', 'clientes'])
const FOLGA_MS = 120_000

const SOMENTE_LEITURA = new Set(['cliente_nome', 'categoria_nome', 'atrasada', 'codigo', 'criado_em', 'criado_por',
  'atualizado_em', 'atualizado_por', 'versao', 'arquivado_por',
  // definidos pelo servidor (RDO, arquivos e assinaturas)
  'numero', 'revisao', 'rdo_origem_id', 'substituido_por', 'motivo_revisao', 'status_alterado_em', 'status_alterado_por',
  'aprovado_em', 'aprovado_por', 'hash_conteudo', 'ip', 'user_agent', 'user_id', 'registrado_em',
  // definidos pelo servidor (OS)
  'execucao', 'tempo_execucao_min', 'iniciado_em', 'finalizado_em',
  // definidos pelo servidor (atividades, ocorrências, documentos)
  'historico', 'concluida_em', 'concluida_por', 'resolvida_em', 'encerrada_em', 'encerrada_por', 'versao_doc', 'substituido_por',
  // definidos pelo servidor (cronograma)
  'historico_avanco', 'linha_base_inicio', 'linha_base_fim', 'linha_base_peso',
  // definidos pelo servidor (jornada)
  'horas', 'horas_extras', 'aprovada_por', 'aprovada_em',
  // definidos pelo servidor (suprimentos)
  'sinal', 'saldo_negativo', 'valor_total',
  // definidos pelo servidor (medições)
  'valor_bruto', 'valor_retencao', 'valor_liquido', 'enviada_em',
  // definidos pelo servidor (segurança e qualidade)
  'aprovada_por', 'aprovada_em', 'liberada_por', 'liberada_em', 'encerrada_em', 'concluida_por', 'concluida_em', 'resultado',
  // definidos pelo servidor (formulários)
  'versao_modelo', 'modelo_versao', 'modelo_nome'])

export function paraServidor(tabela: TabelaLocal, registro: Record<string, unknown>, op: 'insert' | 'update') {
  const saida: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(registro)) {
    if (k.startsWith('_')) continue
    if (SOMENTE_LEITURA.has(k) && !(k === 'codigo' && tabela === 'contratoItens')) continue // código do item da planilha é digitado
    if (tabela === 'financeiro' && k === 'id') continue
    if (op === 'update' && (k === 'id' || k === 'empresa_id' || k === 'obra_id')) continue
    saida[k] = v === undefined ? null : v
  }
  return saida
}

/** Diferença entre dois registros (somente campos enviáveis) */
export function diferenca(tabela: TabelaLocal, original: Record<string, unknown>, novo: Record<string, unknown>) {
  const a = paraServidor(tabela, original, 'update')
  const b = paraServidor(tabela, novo, 'update')
  const patch: Record<string, unknown> = {}
  for (const k of Object.keys(b)) {
    if (JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)) patch[k] = b[k]
  }
  return patch
}

type Tab = BancoLocal['obras'] | BancoLocal['clientes'] | BancoLocal['financeiro'] | BancoLocal['rdos'] | BancoLocal['arquivos'] | BancoLocal['assinaturas'] | BancoLocal['os'] | BancoLocal['atividades'] | BancoLocal['ocorrencias'] | BancoLocal['documentos'] | BancoLocal['cronograma'] | BancoLocal['colaboradores'] | BancoLocal['equipes'] | BancoLocal['jornadas'] | BancoLocal['eventos'] | BancoLocal['fornecedores'] | BancoLocal['equipamentos'] | BancoLocal['eventosEquipamento'] | BancoLocal['materiais'] | BancoLocal['movimentos'] | BancoLocal['solicitacoes'] | BancoLocal['pedidos'] | BancoLocal['contratoItens'] | BancoLocal['medicoes'] | BancoLocal['medicaoItens'] | BancoLocal['lancamentos'] | BancoLocal['dds'] | BancoLocal['aprs'] | BancoLocal['pts'] | BancoLocal['epis'] | BancoLocal['inspecoes'] | BancoLocal['formModelos'] | BancoLocal['formRespostas'] | BancoLocal['notificacoes']

/** Uma única sincronização por banco local, mesmo com várias instâncias do motor. */
const emAndamento = new Set<string>()

/**
 * O servidor já contém exatamente as alterações enviadas? Acontece quando a resposta
 * de uma gravação bem-sucedida se perde (queda de conexão) e o envio é repetido.
 */
export function jaAplicado(patch: Record<string, unknown>, servidor: Record<string, unknown>): boolean {
  return Object.entries(patch).every(([k, v]) => {
    const s = servidor[k]
    if (k === 'arquivado_em') return (v === null) === (s === null || s === undefined) // horário definido pelo servidor
    if (v === null || v === undefined) return s === null || s === undefined
    if (typeof v === 'number' || (typeof s === 'string' && s !== '' && !Number.isNaN(Number(s)) && typeof v !== 'string'))
      return Number(v) === Number(s)
    if (typeof v === 'number' || typeof s === 'number') return Number(v) === Number(s)
    return String(v) === String(s)
  })
}

export class MotorSync {
  private rodando = false
  private db: BancoLocal
  private remoto: Remoto
  private aoMudar?: () => void
  /** Quando verdadeiro, fotos e vídeos ainda não enviados esperam (ex.: "somente no Wi-Fi" em rede móvel). */
  adiarMidia: () => boolean = () => false
  constructor(db: BancoLocal, remoto: Remoto, aoMudar?: () => void) {
    this.db = db; this.remoto = remoto; this.aoMudar = aoMudar
  }

  private tabela(t: TabelaLocal): Tab {
    return this.db[t] as Tab
  }

  private async marcar(t: TabelaLocal, id: string, estado: EstadoSync, extra: Record<string, unknown> = {}) {
    await (this.tabela(t) as any).update(id, { _sync: estado, ...extra })
  }

  /** Grava um registro novo no dispositivo e enfileira o envio. */
  async criar<T extends Record<string, unknown>>(t: TabelaLocal, registro: T) {
    const id = String(registro.id)
    await this.db.transaction('rw', this.tabela(t), this.db.fila, async () => {
      await (this.tabela(t) as any).put({ ...registro, versao: 0, _sync: 'pendente', _erro: null })
      await this.db.fila.add({
        tabela: t, registro_id: id, op: 'insert', dados: paraServidor(t, registro, 'insert'),
        base_versao: null, criado_em: new Date().toISOString(), tentativas: 0, estado: 'pendente',
      })
    })
    this.aoMudar?.()
  }

  /** Grava uma edição no dispositivo e enfileira apenas os campos alterados. */
  /**
   * opcoes.separado: se a criação ainda não foi enviada, esta alteração vai em seguida, separada.
   * opcoes.novoItem: sempre um envio próprio, na ordem (ex.: iniciar → pausar → retomar feitos sem internet).
   */
  async editar<T extends Record<string, unknown>>(t: TabelaLocal, original: T, novo: T, opcoes: { separado?: boolean; novoItem?: boolean } = {}) {
    const id = String(novo.id)
    const patch = diferenca(t, original, novo)
    if (Object.keys(patch).length === 0) return false
    await this.db.transaction('rw', this.tabela(t), this.db.fila, async () => {
      // a tela pode ter uma cópia anterior à última sincronização deste próprio aparelho:
      // a versão base é a mais recente conhecida aqui
      const salvo = await (this.tabela(t) as any).get(id)
      const versaoBase = Math.max(Number(original.versao ?? 0), Number(salvo?.versao ?? 0))
      await (this.tabela(t) as any).put({ ...novo, versao: versaoBase || novo.versao, _sync: 'pendente', _erro: null })
      const pendentes = await this.db.fila.where('registro_id').equals(id).filter((f) => f.tabela === t).toArray()
      const insert = pendentes.find((f) => f.op === 'insert')
      const update = pendentes.filter((f) => f.op === 'update').at(-1)
      if (opcoes.novoItem && pendentes.length > 0) {
        await this.db.fila.add({
          tabela: t, registro_id: id, op: 'update', dados: patch, base_versao: null, criado_em: new Date().toISOString(), tentativas: 0,
          estado: pendentes.some((f) => f.estado === 'conflito') ? 'conflito' : 'pendente',
        })
      } else if (insert && opcoes.separado && !update) {
        // ex.: mudança de status de um registro ainda não enviado — vai depois da criação
        await this.db.fila.add({
          tabela: t, registro_id: id, op: 'update', dados: patch,
          base_versao: null, criado_em: new Date().toISOString(), tentativas: 0, estado: 'pendente',
        })
      } else if (insert && !update) {
        await this.db.fila.update(insert.seq!, { dados: { ...insert.dados, ...patch }, estado: 'pendente', erro: null })
      } else if (update) {
        await this.db.fila.update(update.seq!, { dados: { ...update.dados, ...patch }, estado: update.estado === 'conflito' ? 'conflito' : 'pendente', erro: null })
        if (update.estado === 'conflito') await this.marcar(t, id, 'conflito')
      } else {
        await this.db.fila.add({
          tabela: t, registro_id: id, op: 'update', dados: patch,
          base_versao: versaoBase, criado_em: new Date().toISOString(), tentativas: 0, estado: 'pendente',
        })
      }
    })
    this.aoMudar?.()
    return true
  }

  /** Envia a fila. Interrompe ao perder a conexão; registros com erro não bloqueiam os demais. */
  async sincronizar(): Promise<{ enviados: number; falhas: number; conflitos: number; adiados: number; semConexao: boolean; ocupado?: boolean }> {
    const r = { enviados: 0, falhas: 0, conflitos: 0, adiados: 0, semConexao: false }
    // outra sincronização já está em curso: ela mesma atualiza a cópia local ao terminar
    if (this.rodando || emAndamento.has(this.db.name)) return { ...r, ocupado: true }
    this.rodando = true
    emAndamento.add(this.db.name)
    try {
      // várias passadas: alterações feitas durante o envio entram na fila e vão na sequência
      const tentados = new Map<number, string>()
      const bloqueados = new Set<string>()
      const assinatura = (i: ItemFila) => `${i.op}:${i.base_versao}:${JSON.stringify(i.dados)}`
      for (let passada = 0; passada < 5 && !r.semConexao; passada++) {
        const itens = (await this.db.fila.orderBy('seq').toArray()).filter((i) => tentados.get(i.seq!) !== assinatura(i))
        if (itens.length === 0) break
        for (const lido of itens) {
          // um envio anterior desta passada pode ter atualizado a versão base deste item;
          // o conteúdo enviado é o lido no início (o que foi somado depois segue em seguida)
          const atual = await this.db.fila.get(lido.seq!)
          if (!atual) continue
          const item: ItemFila = { ...lido, base_versao: atual.base_versao ?? lido.base_versao, estado: atual.estado }
          tentados.set(item.seq!, assinatura(item))
          const k = `${item.tabela}:${item.registro_id}`
          if (item.estado === 'conflito' || bloqueados.has(k)) { bloqueados.add(k); continue }
          if (item.tabela === 'arquivos' && item.op === 'insert' && item.dados.tipo !== 'documento' && this.adiarMidia()) {
            const b = await this.db.blobs.get(item.registro_id)
            // o conteúdo ainda não subiu: o registro e as edições seguintes da foto esperam juntos
            if (b && !b.enviado) { bloqueados.add(k); r.adiados++; continue }
          }
          await this.marcar(item.tabela, item.registro_id, 'sincronizando')
          this.aoMudar?.()
          try {
            const res = await this.enviar(item)
            if (res === 'ok') {
              r.enviados++
            } else if (res === 'conflito') {
              r.conflitos++; bloqueados.add(k)
            } else {
              r.falhas++; bloqueados.add(k)
            }
          } catch (e) {
            if (ehErroDeRede(e)) {
              await this.marcar(item.tabela, item.registro_id, 'pendente')
              r.semConexao = true
              break
            }
            await this.falhar(item, mensagemErro(e)); r.falhas++; bloqueados.add(k)
          }
        }
      }
    } finally {
      this.rodando = false
      emAndamento.delete(this.db.name)
      this.aoMudar?.()
    }
    return r
  }

  private async falhar(item: ItemFila, msg: string) {
    await this.db.fila.update(item.seq!, { estado: 'falha', erro: msg, tentativas: item.tentativas + 1 })
    await this.marcar(item.tabela, item.registro_id, 'falha', { _erro: msg })
  }

  private async aplicarDoServidor(t: TabelaLocal, linha: Record<string, unknown>) {
    const reg = t === 'financeiro' ? { ...linha, id: linha.obra_id } : linha
    const pendentes = await this.db.fila.where('registro_id').equals(String(reg.id)).filter((f) => f.tabela === t).sortBy('seq')
    // alterações ainda na fila continuam visíveis por cima da versão do servidor
    const local = pendentes.reduce<Record<string, unknown>>((acc, f) => (f.op === 'update' ? { ...acc, ...f.dados } : acc), {})
    await (this.tabela(t) as any).put({ ...reg, ...local, _sync: pendentes.length ? 'pendente' : 'sincronizado', _erro: null, _servidor: null })
  }

  /**
   * Conclui um item enviado. Se o usuário alterou o mesmo registro enquanto o envio estava em curso,
   * as alterações novas foram somadas a este item: elas permanecem na fila como atualização.
   */
  private async concluirItem(item: ItemFila, enviado: Record<string, unknown>, novaVersao: number | null) {
    const atual = await this.db.fila.get(item.seq!)
    if (!atual) return
    const restante: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(atual.dados)) if (JSON.stringify(v) !== JSON.stringify(enviado[k])) restante[k] = v
    if (Object.keys(restante).length === 0) { await this.db.fila.delete(item.seq!); return }
    if (item.op === 'insert') for (const k of ['id', 'empresa_id', 'obra_id']) delete restante[k]
    if (Object.keys(restante).length === 0) { await this.db.fila.delete(item.seq!); return }
    await this.db.fila.update(item.seq!, { op: 'update', dados: restante, base_versao: novaVersao, estado: 'pendente', erro: null, tentativas: 0 })
  }

  private async enviar(item: ItemFila): Promise<'ok' | 'falha' | 'conflito'> {
    const { tabela: t, registro_id: id } = item
    if (item.op === 'insert') {
      if (t === 'arquivos') {
        // primeiro o conteúdo (foto/arquivo), depois o registro
        const local = await this.db.blobs.get(id)
        if (local && !local.enviado) {
          if (!this.remoto.enviarArquivo) throw new Error('Envio de arquivos indisponível')
          const up = await this.remoto.enviarArquivo(local.caminho, local.blob)
          if (up.error) {
            if (ehErroDeRede(up.error)) throw up.error
            await this.falhar(item, mensagemErro(up.error)); return 'falha'
          }
          await this.db.blobs.update(id, { enviado: true })
        }
      }
      const { error } = await this.remoto.inserir(t, item.dados)
      if (error) {
        const duplicadoPk = error.code === '23505' && /pkey/.test(error.message)
        if (!duplicadoPk) {
          if (ehErroDeRede(error)) throw error
          await this.falhar(item, mensagemErro(error)); return 'falha'
        }
        // já havia sido gravado numa tentativa anterior: segue como sucesso
      }
      const { data } = await this.remoto.buscar(t, id)
      if (data?.versao != null) await (this.tabela(t) as any).update(id, { versao: Number(data.versao) })
      await this.concluirItem(item, item.dados, data?.versao != null ? Number(data.versao) : null)
      if (data) await this.aplicarDoServidor(t, data)
      else await this.marcar(t, id, 'sincronizado')
      return 'ok'
    }

    // update com controle de versão (sem versão base: registro criado offline e enviado agora há pouco)
    if (item.base_versao === null) {
      const local = await (this.tabela(t) as any).get(id)
      item = { ...item, base_versao: Number(local?.versao ?? 1) }
      await this.db.fila.update(item.seq!, { base_versao: item.base_versao })
    }
    const { data, error } = await this.remoto.atualizar(t, id, item.base_versao ?? 0, item.dados)
    if (error) {
      if (ehErroDeRede(error)) throw error
      await this.falhar(item, mensagemErro(error)); return 'falha'
    }
    if (data && data.length > 0) {
      const nova = Number(data[0].versao)
      await (this.tabela(t) as any).update(id, { versao: nova })
      await this.concluirItem(item, item.dados, nova)
      // edições posteriores enfileiradas passam a partir da nova versão
      const seguintes = await this.db.fila.where('registro_id').equals(id).filter((f) => f.tabela === t && f.op === 'update').toArray()
      for (const s of seguintes) await this.db.fila.update(s.seq!, { base_versao: nova })
      const atual = await this.remoto.buscar(t, id)
      await this.aplicarDoServidor(t, atual.data ?? data[0])
      return 'ok'
    }
    // nenhuma linha alterada: versão diferente (conflito) ou sem acesso
    const srv = await this.remoto.buscar(t, id)
    if (srv.data && Number(srv.data.versao) === (item.base_versao ?? 0) + 1 && jaAplicado(item.dados, srv.data)) {
      // a gravação já havia sido aplicada (resposta perdida): não é conflito
      await this.db.fila.delete(item.seq!)
      await this.aplicarDoServidor(t, srv.data)
      return 'ok'
    }
    if (srv.data && Number(srv.data.versao) !== item.base_versao) {
      await this.db.fila.update(item.seq!, { estado: 'conflito', erro: 'O registro foi alterado por outra pessoa.' })
      await this.marcar(t, id, 'conflito', { _servidor: srv.data, _erro: 'O registro foi alterado por outra pessoa.' })
      return 'conflito'
    }
    await this.falhar(item, 'Sem permissão para alterar este registro, ou ele não está mais acessível.')
    return 'falha'
  }

  /** Conflito: 'minha' reaplica minhas alterações sobre a versão atual; 'servidor' descarta as minhas. */
  async resolverConflito(t: TabelaLocal, id: string, escolha: 'minha' | 'servidor') {
    const local = await (this.tabela(t) as any).get(id)
    const itens = await this.db.fila.where('registro_id').equals(id).filter((f) => f.tabela === t).toArray()
    const srv = local?._servidor as Record<string, unknown> | undefined
    if (!srv) return
    if (escolha === 'servidor') {
      await this.db.fila.bulkDelete(itens.map((i) => i.seq!))
      await this.aplicarDoServidor(t, srv)
    } else {
      for (const i of itens) await this.db.fila.update(i.seq!, { estado: 'pendente', erro: null, base_versao: Number(srv.versao) })
      await this.marcar(t, id, 'pendente', { _servidor: null, _erro: null, versao: Number(srv.versao) })
    }
    this.aoMudar?.()
  }

  /** Volta para a fila os envios de um registro que falharam (ex.: depois de ajustar uma permissão). */
  async reenviar(t: TabelaLocal, id: string) {
    const itens = await this.db.fila.where('registro_id').equals(id).filter((f) => f.tabela === t && f.estado === 'falha').toArray()
    for (const i of itens) await this.db.fila.update(i.seq!, { estado: 'pendente', erro: null })
    if (itens.length) await this.marcar(t, id, 'pendente', { _erro: null })
    this.aoMudar?.()
  }

  /** Descarta alterações locais que falharam (ex.: sem permissão). */
  async descartar(t: TabelaLocal, id: string) {
    const itens = await this.db.fila.where('registro_id').equals(id).filter((f) => f.tabela === t).toArray()
    const eraInsert = itens.some((i) => i.op === 'insert')
    await this.db.fila.bulkDelete(itens.map((i) => i.seq!))
    if (eraInsert) {
      await (this.tabela(t) as any).delete(id)
      if (t === 'arquivos') await this.db.blobs.delete(id)
    } else {
      const srv = await this.remoto.buscar(t, id)
      if (srv.data) await this.aplicarDoServidor(t, srv.data)
      else await (this.tabela(t) as any).delete(id)
    }
    this.aoMudar?.()
  }

  /** Atualiza a cópia local com os dados do servidor, sem sobrescrever o que ainda não foi enviado. */
  /**
   * Atualiza a cópia local de uma tabela.
   * - completo: baixa tudo o que o usuário pode ver e remove o que deixou de ser visível;
   * - incremental: baixa só o que mudou desde a última leitura (com folga de 2 min para
   *   transações longas) e não remove nada. A leitura completa periódica corrige o resto.
   */
  async puxar(t: TabelaLocal, empresaId: string, modo: 'completo' | 'incremental' = 'completo') {
    const campo = CAMPO_CURSOR[t] ?? 'atualizado_em'
    const chaveCursor = `cursor-${empresaId}-${t}`
    const cursor = modo === 'incremental' && !SEMPRE_COMPLETO.has(t) ? (await this.db.meta.get(chaveCursor))?.valor : undefined
    const desde = typeof cursor === 'string' ? { campo, valor: new Date(Date.parse(cursor) - FOLGA_MS).toISOString() } : undefined
    const { data, error } = await this.remoto.listar(t, empresaId, desde)
    if (error) throw error
    const linhas = (data ?? []).map((l) => (t === 'financeiro' ? { ...l, id: l.obra_id } : l)) as Record<string, unknown>[]
    const pendentes = new Set((await this.db.fila.where('tabela').equals(t).toArray()).map((f) => f.registro_id))
    const ids = new Set(linhas.map((l) => String(l.id)))
    await this.db.transaction('rw', this.tabela(t), async () => {
      const tab = this.tabela(t) as any
      if (!desde) {
        const locais: { id: string; empresa_id: string }[] = await tab.where('empresa_id').equals(empresaId).toArray()
        // remove o que deixou de ser visível no servidor (ex.: acesso retirado)
        const remover = locais.filter((l) => !ids.has(l.id) && !pendentes.has(l.id)).map((l) => l.id)
        if (remover.length) await tab.bulkDelete(remover)
      }
      await tab.bulkPut(linhas.filter((l) => !pendentes.has(String(l.id))).map((l) => ({ ...l, _sync: 'sincronizado', _erro: null, _servidor: null })))
    })
    // o cursor vem do relógio do servidor (maior data recebida), nunca do aparelho
    const maior = linhas.reduce<number>((m, l) => Math.max(m, Date.parse(String(l[campo] ?? '')) || 0), 0)
    const anterior = typeof cursor === 'string' ? Date.parse(cursor) : 0
    if (maior > anterior) await this.db.meta.put({ chave: chaveCursor, valor: new Date(maior).toISOString() })
    else if (!desde && !linhas.length) await this.db.meta.delete(chaveCursor)
    if (!desde || linhas.length) this.aoMudar?.()
    return { recebidos: linhas.length, incremental: !!desde }
  }

}
