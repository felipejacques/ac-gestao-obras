/**
 * MODO DE TESTE LOCAL (somente no arquivo HTML de teste).
 *
 * O mesmo núcleo do servidor do Apps Script (src/servidor) roda dentro do navegador, com as mesmas
 * regras de permissão, fluxo do RDO e auditoria. Os dados ficam só neste navegador (IndexedDB).
 * O login com Google é substituído por "entrar com um e-mail de teste", sem senha.
 * Não é usado na versão publicada do sistema.
 */
import Dexie, { type Table } from 'dexie'
import { executar, type Requisicao } from '../servidor/nucleo'
import { ArmazemMemoria } from '../servidor/memoria'
import type { Ambiente } from '../servidor/tipos'

export const NOME_BANCO_TESTE = 'ac-gestao-obras-simulador'
class BancoTeste extends Dexie {
  estado!: Table<{ chave: string; valor: unknown }, string>
  constructor() { super(NOME_BANCO_TESTE); this.version(1).stores({ estado: 'chave' }) }
}
const bd = new BancoTeste()
const armazem = new ArmazemMemoria()
let pronto: Promise<void> | null = null
export let semPersistencia = false

function iniciar() {
  if (!pronto) pronto = (async () => {
    try {
      const s = await bd.estado.get('dados')
      if (s) armazem.importar(s.valor as never)
    } catch { semPersistencia = true }
  })()
  return pronto
}

const amb: Ambiente = {
  agora: () => new Date(),
  uuid: () => crypto.randomUUID(),
  segredo: () => crypto.randomUUID() + crypto.randomUUID(),
  // token de teste: "teste:<email>:<nome>" (sem Google, sem senha)
  verificarTokenGoogle(t) {
    const [p, email, nome] = t.split(':')
    if (p !== 'teste' || !email) throw new Error('token de teste inválido')
    return { email, nome: nome || null, email_verificado: true }
  },
  // no teste, quem entra primeiro vira o administrador principal
  get emailAdministrador() { return primeiroEmail },
}
let primeiroEmail = ''

export async function chamarLocal(req: Requisicao & { dados?: Record<string, unknown> }) {
  await iniciar()
  if (req.acao === 'login' && armazem.ler('membros').length === 0) {
    primeiroEmail = String(req.dados?.idToken ?? '').split(':')[1] ?? ''
  }
  const r = executar(armazem, amb, req)
  if (r.ok && !['sessao', 'listar', 'buscar', 'baixarArquivo', 'dashboard', 'categorias', 'diretorio', 'usuarios.listar', 'auditoria.listar'].includes(req.acao)) {
    try { await bd.estado.put({ chave: 'dados', valor: armazem.exportar() }) } catch { semPersistencia = true }
  }
  // cópia, como se tivesse passado pela rede
  return JSON.parse(JSON.stringify(r))
}

export async function apagarDadosDeTeste() {
  await bd.delete()
  const bancos = await indexedDB.databases?.() ?? []
  await Promise.all(bancos.filter((b) => b.name?.startsWith('ac-')).map((b) => new Promise((ok) => { const r = indexedDB.deleteDatabase(b.name!); r.onsuccess = r.onerror = r.onblocked = () => ok(null) })))
  Object.keys(localStorage).forEach((k) => localStorage.removeItem(k))
}
