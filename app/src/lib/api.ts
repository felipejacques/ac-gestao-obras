// Comunicação com o servidor (Google Apps Script). Requisição POST com texto simples, como no app da Betel,
// para o navegador não exigir a verificação prévia de CORS. No HTML de teste, o mesmo núcleo roda no navegador.

/** true no HTML de teste: o "servidor" é o núcleo rodando dentro do navegador, com dados só neste aparelho. */
export const MODO_LOCAL = import.meta.env.MODE === 'teste'
const API_URL: string = import.meta.env.VITE_API_URL ?? ''
export const GOOGLE_CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''
export const servidorConfigurado = MODO_LOCAL || /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(API_URL)

export interface UsuarioSessao { id: string; email: string; nome: string | null }
export interface Sessao { token: string; expira_em: string; user: UsuarioSessao }

export class ErroServidor extends Error {
  code: string
  constructor(code: string, message: string) { super(message); this.code = code }
}

const CHAVE = MODO_LOCAL ? 'ac-sessao-teste' : 'ac-sessao'
let atual: Sessao | null = (() => {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Sessao | null
    return s && Date.parse(s.expira_em) > Date.now() ? s : null
  } catch { return null }
})()
const ouvintes = new Set<(s: Sessao | null) => void>()

export const sessaoAtual = () => atual
export function aoMudarSessao(f: (s: Sessao | null) => void) { ouvintes.add(f); return () => { ouvintes.delete(f) } }
function definirSessao(s: Sessao | null) {
  atual = s
  if (s) localStorage.setItem(CHAVE, JSON.stringify(s)); else localStorage.removeItem(CHAVE)
  ouvintes.forEach((f) => f(s))
}

interface Resposta<T> { ok: boolean; dados?: T; erro?: { code: string; message: string } }

async function enviar<T>(acao: string, dados: unknown, token: string | null): Promise<T> {
  const corpo = { acao, dados, token, userAgent: navigator.userAgent.slice(0, 400) }
  let r: Resposta<T>
  if (MODO_LOCAL) {
    const { chamarLocal } = await import('modo-local:servidor')
    r = (await chamarLocal(corpo)) as Resposta<T>
  } else {
    if (!servidorConfigurado) throw new ErroServidor('CONFIG', 'Endereço do servidor não configurado')
    const resp = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corpo), redirect: 'follow' })
    if (!resp.ok) throw new Error(`Failed to fetch (servidor respondeu ${resp.status})`)
    r = await resp.json() as Resposta<T>
  }
  if (!r.ok) {
    const e = r.erro ?? { code: 'XX000', message: 'Erro desconhecido do servidor' }
    if (e.code === 'PGRST301' && token) definirSessao(null)
    throw new ErroServidor(e.code, e.message)
  }
  return r.dados as T
}

// Leituras pedidas juntas (ex.: a sincronização puxa várias tabelas) viram uma chamada só ao servidor.
// Cada chamada ao Apps Script custa 1 a 3 s, então isso corta a espera da sincronização para o tempo de uma.
const LOTEAVEIS = new Set(['listar', 'buscar', 'categorias', 'diretorio', 'dashboard', 'sessao'])
const JANELA_LOTE_MS = 20
type Pendente = { acao: string; dados: unknown; ok: (v: unknown) => void; falha: (e: unknown) => void }
let fila: Pendente[] = []
let timer: ReturnType<typeof setTimeout> | null = null

async function despacharLote() {
  const itens = fila.splice(0, 40); timer = null
  if (fila.length) timer = setTimeout(despacharLote, 0)
  if (itens.length === 1) { const i = itens[0]; enviar(i.acao, i.dados, atual?.token ?? null).then(i.ok, i.falha); return }
  try {
    const rs = await enviar<Resposta<unknown>[]>('lote', { chamadas: itens.map((i) => ({ acao: i.acao, dados: i.dados })) }, atual?.token ?? null)
    itens.forEach((i, n) => {
      const r = rs[n]
      if (r?.ok) i.ok(r.dados)
      else {
        const e = r?.erro ?? { code: 'XX000', message: 'Resposta incompleta do servidor' }
        if (e.code === 'PGRST301') definirSessao(null)
        i.falha(new ErroServidor(e.code, e.message))
      }
    })
  } catch (e) { itens.forEach((i) => i.falha(e)) }
}

/** Chama uma ação do servidor com a sessão atual. Lança ErroServidor (com code) ou erro de rede. */
export function api<T = unknown>(acao: string, dados: Record<string, unknown> = {}): Promise<T> {
  if (!LOTEAVEIS.has(acao) || !atual) return enviar<T>(acao, dados, atual?.token ?? null)
  return new Promise<T>((ok, falha) => {
    fila.push({ acao, dados, ok: ok as (v: unknown) => void, falha })
    if (!timer) timer = setTimeout(despacharLote, JANELA_LOTE_MS)
  })
}

/** Versão que devolve { data, error } (mesmo formato usado pela fila de sincronização). */
export async function apiResultado<T = unknown>(acao: string, dados: Record<string, unknown> = {}): Promise<{ data: T | null; error: { code?: string; message: string } | null }> {
  try { return { data: await api<T>(acao, dados), error: null } } catch (e) {
    return { data: null, error: e instanceof ErroServidor ? { code: e.code, message: e.message } : { message: String((e as Error)?.message ?? e) } }
  }
}

export interface RespostaLogin { token: string; expira_em: string; usuario: UsuarioSessao; membros: unknown[] }

/** Troca o token do Google (ou do simulador) por uma sessão do aplicativo. */
export async function entrar(idToken: string) {
  const r = await enviar<RespostaLogin>('login', { idToken }, null)
  definirSessao({ token: r.token, expira_em: r.expira_em, user: r.usuario })
  return r
}

export async function sair() {
  const t = atual?.token ?? null
  definirSessao(null)
  if (t) await enviar('sair', {}, t).catch(() => undefined)
}

// --- arquivos -------------------------------------------------------------------
function blobParaBase64(b: Blob): Promise<string> {
  return new Promise((ok, falha) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result).split(',')[1] ?? '')
    r.onerror = () => falha(r.error)
    r.readAsDataURL(b)
  })
}
function base64ParaBlob(b64: string, mime: string): Blob {
  const bin = atob(b64); const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return new Blob([out], { type: mime })
}

export async function enviarArquivo(caminho: string, blob: Blob) {
  return apiResultado('enviarArquivo', { caminho, base64: await blobParaBase64(blob), mime: blob.type || 'application/octet-stream' })
}

/** Baixa o conteúdo de um arquivo (foto, documento, logo). */
export async function baixarConteudo(caminho: string): Promise<{ data: Blob | null; error: { code?: string; message: string } | null }> {
  const r = await apiResultado<{ base64: string; mime: string }>('baixarArquivo', { caminho })
  return r.data ? { data: base64ParaBlob(r.data.base64, r.data.mime), error: null } : { data: null, error: r.error }
}
