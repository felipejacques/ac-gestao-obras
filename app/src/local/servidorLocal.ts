/**
 * MODO DE TESTE LOCAL (somente no arquivo HTML de teste).
 *
 * Substitui o servidor Supabase por um PostgreSQL que roda dentro do navegador
 * (PGlite/WebAssembly), executando AS MESMAS migrações do projeto — tabelas,
 * gatilhos, auditoria e políticas de segurança (RLS) são as reais.
 * Este módulo responde às chamadas HTTP que o cliente Supabase faria
 * (/auth/v1, /rest/v1, /storage/v1). Os dados ficam apenas neste navegador.
 *
 * Não é usado na versão publicada do sistema.
 */
import { PGlite, type Transaction } from '@electric-sql/pglite'
import shim from '../../supabase/tests/shim_supabase.sql?raw'
import m1 from '../../supabase/migrations/20261219000100_fase1_fundacao.sql?raw'
import m2 from '../../supabase/migrations/20261219000200_fase1_storage.sql?raw'
import m3 from '../../supabase/migrations/20261219000300_fase1_demonstracao.sql?raw'
import m4 from '../../supabase/migrations/20261220000100_fase2a_rdo.sql?raw'
import m5 from '../../supabase/migrations/20261221000100_fase2b_os.sql?raw'
import m6 from '../../supabase/migrations/20261222000100_fase2c_atividades_ocorrencias_galeria_documentos.sql?raw'
import m7 from '../../supabase/migrations/20261224000100_fase3a_cronograma.sql?raw'
import m12 from '../../supabase/migrations/20261226000100_fase4c_formularios.sql?raw'
import m13 from '../../supabase/migrations/20261227000100_fase5a_notificacoes.sql?raw'
import m11 from '../../supabase/migrations/20261225000200_fase4b_seguranca_qualidade.sql?raw'
import m10 from '../../supabase/migrations/20261225000100_fase4a_medicoes_financeiro.sql?raw'
import m9 from '../../supabase/migrations/20261224000300_fase3c_suprimentos.sql?raw'
import m8 from '../../supabase/migrations/20261224000200_fase3b_equipes_jornada_calendario.sql?raw'
import { carregarAtivos } from './ativos'

export const NOME_BANCO_LOCAL = 'ac-gestao-obras-teste'
/**
 * Migrações por versão: quem já tem dados de teste de uma versão anterior recebe só as que faltam,
 * sem perder o que cadastrou.
 */
const MIGRACOES: { versao: number; sql: () => string[] }[] = [
  { versao: 1, sql: () => [shim, SHIM_LOCAL, m1.replace(/create extension if not exists pgcrypto;/i, ''), m2, m3] },
  { versao: 2, sql: () => [m4] },
  { versao: 3, sql: () => [m5] },
  { versao: 4, sql: () => [m6] },
  { versao: 5, sql: () => [m7] },
  { versao: 6, sql: () => [m8] },
  { versao: 7, sql: () => [m9] },
  { versao: 8, sql: () => [m10] },
  { versao: 9, sql: () => [m11] },
  { versao: 10, sql: () => [m12] },
  { versao: 11, sql: () => [m13] },
]

const SHIM_LOCAL = `
create schema if not exists local_auth;
create table if not exists local_auth.senhas (user_id uuid primary key references auth.users(id), sal text not null, hash text not null);
create table if not exists local_auth.sessoes (acesso text primary key, renovacao text unique not null, user_id uuid not null references auth.users(id), expira timestamptz not null);
alter table auth.users add column if not exists criado_em timestamptz not null default now();
create schema if not exists storage;
create table if not exists storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text not null,
  owner uuid default auth.uid(), mime text, conteudo text, criado_em timestamptz default now(), unique (bucket_id, name));
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema storage to authenticated;
grant select, insert, update on storage.objects to authenticated;
grant execute on function storage.foldername(text) to authenticated;
create table if not exists public.__local_meta (chave text primary key, valor text);
revoke all on public.__local_meta from anon, authenticated;
`

type Estado = 'iniciando' | 'pronto' | 'erro'
/** true quando o navegador não permite guardar o banco: os dados somem ao fechar a página. */
export let semPersistencia = false
let estado: Estado = 'iniciando'
let erroInicio = ''
const ouvintes = new Set<() => void>()
export function estadoBanco() { return { estado, erro: erroInicio } }
export function aoMudarEstado(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f) } }
function mudar(e: Estado, msg = '') { estado = e; erroInicio = msg; ouvintes.forEach((f) => f()) }

let bancoP: Promise<PGlite> | null = null
export function iniciarBanco(): Promise<PGlite> {
  if (!bancoP) bancoP = (async () => {
    try {
      // um único banco por navegador: duas abas abertas ao mesmo tempo corromperiam os dados
      let travas: LockManager | undefined
      try { travas = navigator.locks } catch { travas = undefined }
      if (travas) {
        const obtido = await new Promise<boolean>((ok) => {
          travas.request(`${NOME_BANCO_LOCAL}-aba`, { ifAvailable: true }, (trava) => {
            ok(Boolean(trava))
            return trava ? new Promise(() => { /* mantém até fechar a aba */ }) : undefined
          }).catch(() => ok(true))
        })
        if (!obtido) throw new Error('O sistema de teste já está aberto em outra aba ou janela deste navegador. Feche a outra aba e recarregue esta página.')
      }
      const ativos = await carregarAtivos()
      let db: PGlite
      try {
        db = await PGlite.create({ dataDir: `idb://${NOME_BANCO_LOCAL}`, ...ativos })
      } catch {
        // sem IndexedDB (ex.: página aberta dentro de um quadro restrito): banco só na memória
        semPersistencia = true
        db = await PGlite.create({ ...ativos })
      }
      const existe = await db.query<{ v: string | null }>(`select to_regclass('public.__local_meta')::text as v`)
      let versao: string | null = null
      if (existe.rows[0].v) {
        const r = await db.query<{ valor: string }>(`select valor from public.__local_meta where chave = 'versao'`)
        versao = r.rows[0]?.valor ?? null
      }
      const atual = Number(versao ?? 0)
      for (const mg of MIGRACOES.filter((x) => x.versao > atual)) {
        await db.transaction(async (tx) => {
          for (const sql of mg.sql()) await tx.exec(sql)
          await tx.query(`insert into public.__local_meta values ('versao', $1) on conflict (chave) do update set valor = excluded.valor`, [String(mg.versao)])
        })
        if (!semPersistencia) await db.syncToFs()
      }
      mudar('pronto')
      return db
    } catch (e) {
      mudar('erro', String((e as Error)?.message ?? e))
      throw e
    }
  })()
  return bancoP
}

/* ---------------------------------------------------------------- utilidades */

/** Transação + gravação imediata no IndexedDB (o PGlite não grava sozinho ao fim de transaction()). */
async function transacao<T>(db: PGlite, f: (tx: Transaction) => Promise<T>): Promise<T> {
  try { return await db.transaction(f) } finally { if (!semPersistencia) await db.syncToFs() }
}

function resposta(corpo: unknown, status = 200, cabecalhos: Record<string, string> = {}) {
  const texto = corpo === undefined || corpo === null ? '' : JSON.stringify(corpo)
  return new Response(status === 204 ? null : texto, { status, headers: { 'content-type': 'application/json', ...cabecalhos } })
}
const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
function aleatorio(n = 32) {
  const a = crypto.getRandomValues(new Uint8Array(n))
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('')
}
async function hashSenha(senha: string, sal: string) {
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(sal), iterations: 150000 }, chave, 256)
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('')
}
const ident = (s: string) => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw erroApi(400, 'PGRST100', `Nome inválido: ${s}`)
  return `"${s}"`
}
class ErroApi extends Error {
  status: number; corpo: Record<string, unknown>
  constructor(status: number, corpo: Record<string, unknown>) { super(String(corpo.message ?? corpo.msg)); this.status = status; this.corpo = corpo }
}
const erroApi = (status: number, code: string, message: string) => new ErroApi(status, { code, message, details: null, hint: null })

/* ---------------------------------------------------------------- autenticação */

const DURACAO = 3600
interface Usuario { id: string; email: string; email_confirmed_at: string | null; raw_user_meta_data: Record<string, unknown>; criado_em: string }
function usuarioApi(u: Usuario) {
  return {
    id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email,
    email_confirmed_at: u.email_confirmed_at, confirmed_at: u.email_confirmed_at,
    user_metadata: u.raw_user_meta_data ?? {}, app_metadata: { provider: 'email', providers: ['email'] },
    identities: [], created_at: u.criado_em, updated_at: u.criado_em, is_anonymous: false,
  }
}
async function criarSessao(db: PGlite, u: Usuario) {
  const exp = Math.floor(Date.now() / 1000) + DURACAO
  const acesso = `${b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64url(JSON.stringify({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp, iat: exp - DURACAO, session_id: aleatorio(8) }))}.${aleatorio(16)}`
  const renovacao = aleatorio(24)
  await db.query(`insert into local_auth.sessoes values ($1, $2, $3, to_timestamp($4))`, [acesso, renovacao, u.id, exp])
  return { access_token: acesso, token_type: 'bearer', expires_in: DURACAO, expires_at: exp, refresh_token: renovacao, user: usuarioApi(u) }
}
const erroAuth = (status: number, code: string, msg: string) => resposta({ code: status, error_code: code, msg }, status)
async function buscarUsuario(db: PGlite, onde: string, valor: string) {
  const r = await db.query<Usuario>(`select id, email, email_confirmed_at, raw_user_meta_data, criado_em from auth.users where ${onde} = $1`, [valor])
  return r.rows[0] ?? null
}
async function usuarioDoToken(db: PGlite, cab: Headers): Promise<Usuario | null> {
  const token = (cab.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token || token.split('.').length !== 3) return null
  const r = await db.query<{ user_id: string }>(`select user_id from local_auth.sessoes where acesso = $1 and expira > now()`, [token])
  if (!r.rows[0]) return null
  return buscarUsuario(db, 'id', r.rows[0].user_id)
}

async function tratarAuth(db: PGlite, caminho: string, url: URL, metodo: string, cab: Headers, corpo: Record<string, unknown>) {
  if (caminho === 'signup' && metodo === 'POST') {
    const email = String(corpo.email ?? '').trim().toLowerCase()
    const senha = String(corpo.password ?? '')
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erroAuth(400, 'validation_failed', 'Unable to validate email address: invalid format')
    if (senha.length < 8) return erroAuth(422, 'weak_password', 'Password should be at least 8 characters.')
    if (await buscarUsuario(db, 'lower(email)', email)) return erroAuth(422, 'user_already_exists', 'User already registered')
    const sal = aleatorio(16)
    const hash = await hashSenha(senha, sal)
    const u = await transacao(db, async (tx) => {
      // no modo local não há envio de e-mail: a conta já nasce confirmada
      const r = await tx.query<Usuario>(`insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values ($1, now(), $2::jsonb)
        returning id, email, email_confirmed_at, raw_user_meta_data, criado_em`, [email, JSON.stringify(corpo.data ?? {})])
      await tx.query(`insert into local_auth.senhas values ($1, $2, $3)`, [r.rows[0].id, sal, hash])
      return r.rows[0]
    })
    return resposta(await criarSessao(db, u))
  }
  if (caminho === 'token' && metodo === 'POST') {
    const tipo = url.searchParams.get('grant_type')
    if (tipo === 'password') {
      const u = await buscarUsuario(db, 'lower(email)', String(corpo.email ?? '').trim().toLowerCase())
      const s = u && (await db.query<{ sal: string; hash: string }>(`select sal, hash from local_auth.senhas where user_id = $1`, [u.id])).rows[0]
      if (!u || !s || (await hashSenha(String(corpo.password ?? ''), s.sal)) !== s.hash) return erroAuth(400, 'invalid_credentials', 'Invalid login credentials')
      return resposta(await criarSessao(db, u))
    }
    if (tipo === 'refresh_token') {
      const r = await db.query<{ user_id: string }>(`delete from local_auth.sessoes where renovacao = $1 returning user_id`, [String(corpo.refresh_token ?? '')])
      const u = r.rows[0] && await buscarUsuario(db, 'id', r.rows[0].user_id)
      if (!u) return erroAuth(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found')
      return resposta(await criarSessao(db, u))
    }
    return erroAuth(400, 'unsupported_grant_type', 'Unsupported grant type')
  }
  if (caminho === 'user') {
    const u = await usuarioDoToken(db, cab)
    if (!u) return erroAuth(401, 'no_authorization', 'JWT expired')
    if (metodo === 'GET') return resposta(usuarioApi(u))
    if (metodo === 'PUT') {
      if (corpo.password !== undefined) {
        const senha = String(corpo.password)
        if (senha.length < 8) return erroAuth(422, 'weak_password', 'Password should be at least 8 characters.')
        const sal = aleatorio(16)
        await db.query(`update local_auth.senhas set sal = $2, hash = $3 where user_id = $1`, [u.id, sal, await hashSenha(senha, sal)])
      }
      if (corpo.data) await db.query(`update auth.users set raw_user_meta_data = raw_user_meta_data || $2::jsonb where id = $1`, [u.id, JSON.stringify(corpo.data)])
      return resposta(usuarioApi((await buscarUsuario(db, 'id', u.id))!))
    }
  }
  if (caminho === 'logout') {
    const token = (cab.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
    await db.query(`delete from local_auth.sessoes where acesso = $1`, [token])
    return resposta(null, 204)
  }
  if (caminho === 'recover' || caminho === 'otp' || caminho === 'magiclink') {
    return erroAuth(400, 'email_provider_disabled', 'No modo de teste local não há envio de e-mail. Crie uma nova conta para testar ou apague os dados de teste.')
  }
  return erroAuth(404, 'not_found', 'Rota de autenticação não suportada no modo local.')
}

/* ---------------------------------------------------------------- REST (equivalente ao PostgREST) */

function dividir(s: string, sep = ',') {
  const partes: string[] = []; let nivel = 0; let atual = ''; let aspas = false
  for (const c of s) {
    if (c === '"') aspas = !aspas
    if (!aspas && c === '(') nivel++
    if (!aspas && c === ')') nivel--
    if (!aspas && nivel === 0 && c === sep) { partes.push(atual); atual = '' } else atual += c
  }
  if (atual) partes.push(atual)
  return partes
}
const tirarAspas = (v: string) => (v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1) : v)

const OPS: Record<string, string> = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' }
function condicao(col: string, expr: string, params: unknown[]): string {
  let neg = false
  if (expr.startsWith('not.')) { neg = true; expr = expr.slice(4) }
  const p = expr.indexOf('.')
  const op = expr.slice(0, p); const val = expr.slice(p + 1)
  const c = `_t.${ident(col)}`
  let sql: string
  if (op === 'is') {
    const v = val.toLowerCase()
    if (!['null', 'true', 'false', 'unknown'].includes(v)) throw erroApi(400, 'PGRST100', `Valor inválido para is: ${val}`)
    sql = `${c} is ${v}`
  } else if (op === 'in') {
    const itens = dividir(val.replace(/^\(|\)$/g, '')).map(tirarAspas)
    params.push(itens); sql = `${c}::text = any($${params.length}::text[])`
  } else if (OPS[op]) {
    const v = op === 'like' || op === 'ilike' ? tirarAspas(val).replace(/\*/g, '%') : tirarAspas(val)
    params.push(v); sql = `${c} ${OPS[op]} $${params.length}`
  } else throw erroApi(400, 'PGRST100', `Operador não suportado: ${op}`)
  return neg ? `not (${sql})` : sql
}
function filtros(url: URL, params: unknown[]): string {
  const conds: string[] = []
  for (const [k, v] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue
    if (k === 'or' || k === 'and') {
      const partes = dividir(v.replace(/^\(|\)$/g, '')).map((x) => {
        const i = x.indexOf('.'); return condicao(x.slice(0, i), x.slice(i + 1), params)
      })
      conds.push(`(${partes.join(k === 'or' ? ' or ' : ' and ')})`)
    } else conds.push(condicao(k, v, params))
  }
  return conds.length ? ` where ${conds.join(' and ')}` : ''
}

const cacheFk = new Map<string, { tipo: 'um' | 'muitos'; col: string; rcol: string } | null>()
async function relacao(tx: Transaction, tabela: string, rel: string) {
  const k = `${tabela}>${rel}`
  if (!cacheFk.has(k)) {
    const sql = `select a.attname as col, ra.attname as rcol from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = c.confkey[1]
      where c.contype = 'f' and c.conrelid = $1::regclass and c.confrelid = $2::regclass limit 1`
    const um = await tx.query<{ col: string; rcol: string }>(sql, [`public.${tabela}`, `public.${rel}`])
    if (um.rows[0]) cacheFk.set(k, { tipo: 'um', ...um.rows[0] })
    else {
      const muitos = await tx.query<{ col: string; rcol: string }>(sql, [`public.${rel}`, `public.${tabela}`])
      cacheFk.set(k, muitos.rows[0] ? { tipo: 'muitos', col: muitos.rows[0].rcol, rcol: muitos.rows[0].col } : null)
    }
  }
  return cacheFk.get(k)!
}
async function colunasSelect(tx: Transaction, tabela: string, select: string): Promise<string> {
  const itens = dividir((select || '*').replace(/\s+/g, ''))
  const out: string[] = []
  for (const it of itens) {
    const emb = /^(\w+)(?:!\w+)?\((.*)\)$/.exec(it)
    if (emb) {
      const [, rel] = emb
      const fk = await relacao(tx, tabela, rel)
      if (!fk) throw erroApi(400, 'PGRST200', `Sem relação entre ${tabela} e ${rel}`)
      out.push(fk.tipo === 'um'
        ? `(select to_jsonb(_e) from public.${ident(rel)} _e where _e.${ident(fk.rcol)} = _t.${ident(fk.col)}) as ${ident(rel)}`
        : `coalesce((select jsonb_agg(to_jsonb(_e)) from public.${ident(rel)} _e where _e.${ident(fk.rcol)} = _t.${ident(fk.col)}), '[]'::jsonb) as ${ident(rel)}`)
    } else if (it === '*') out.push('_t.*')
    else {
      const [alias, col] = it.includes(':') ? it.split(':') : [it, it]
      out.push(`_t.${ident(col)} as ${ident(alias)}`)
    }
  }
  return out.join(', ')
}
function ordem(url: URL) {
  const o = url.searchParams.get('order')
  if (!o) return ''
  return ' order by ' + o.split(',').map((p) => {
    const [c, ...mods] = p.split('.')
    return `_t.${ident(c)}` + mods.map((m) => ({ asc: ' asc', desc: ' desc', nullsfirst: ' nulls first', nullslast: ' nulls last' } as Record<string, string>)[m] ?? '').join('')
  }).join(', ')
}
function paginacao(url: URL) {
  const l = url.searchParams.get('limit'); const o = url.searchParams.get('offset')
  return (l && /^\d+$/.test(l) ? ` limit ${l}` : '') + (o && /^\d+$/.test(o) ? ` offset ${o}` : '')
}
const agregar = (sub: string) => `select coalesce(jsonb_agg(to_jsonb(_q)), '[]'::jsonb) as r from (${sub}) _q`

const cachePk = new Map<string, string[]>()
async function chavePrimaria(tx: Transaction, tabela: string) {
  if (!cachePk.has(tabela)) {
    const r = await tx.query<{ a: string }>(`select a.attname as a from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
      where i.indrelid = $1::regclass and i.indisprimary`, [`public.${tabela}`])
    cachePk.set(tabela, r.rows.map((x) => x.a))
  }
  return cachePk.get(tabela)!
}

function erroPg(e: unknown, autenticado: boolean): Response {
  if (e instanceof ErroApi) return resposta(e.corpo, e.status)
  const er = e as { code?: string; message?: string; detail?: string; hint?: string }
  const code = er.code ?? 'XX000'
  const status = code === '42501' ? (autenticado ? 403 : 401)
    : code === '23505' || code === '23503' ? 409
    : code === 'P0002' ? 404 : 400
  return resposta({ code, message: er.message ?? String(e), details: er.detail ?? null, hint: er.hint ?? null }, status)
}

async function tratarRest(db: PGlite, caminho: string, url: URL, metodo: string, cab: Headers, corpoTexto: string) {
  const u = await usuarioDoToken(db, cab)
  const prefer = cab.get('prefer') ?? ''
  const representacao = /return=representation/.test(prefer)
  const objeto = (cab.get('accept') ?? '').includes('application/vnd.pgrst.object+json')
  try {
    const dados = await transacao(db, async (tx) => {
      await tx.exec(`set local role ${u ? 'authenticated' : 'anon'}`)
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [u?.id ?? ''])
      const params: unknown[] = []

      if (caminho.startsWith('rpc/')) {
        const fn = caminho.slice(4)
        const info = await tx.query<{ proretset: boolean; typname: string }>(`select p.proretset, t.typname from pg_proc p join pg_type t on t.oid = p.prorettype
          where p.proname = $1 and p.pronamespace = 'public'::regnamespace limit 1`, [fn])
        if (!info.rows[0]) throw erroApi(404, 'PGRST202', `Função não encontrada: ${fn}`)
        const args = corpoTexto ? JSON.parse(corpoTexto) as Record<string, unknown> : {}
        const lista = Object.entries(args).map(([k, v]) => {
          params.push(v === null || v === undefined ? null : typeof v === 'object' ? JSON.stringify(v) : String(v))
          return `${ident(k)} => $${params.length}`
        }).join(', ')
        const chamada = `public.${ident(fn)}(${lista})`
        if (info.rows[0].proretset) return (await tx.query<{ r: unknown }>(`select coalesce(jsonb_agg(to_jsonb(_f)), '[]'::jsonb) as r from ${chamada} _f`, params)).rows[0].r
        if (info.rows[0].typname === 'void') { await tx.query(`select ${chamada}`, params); return null }
        return (await tx.query<{ r: unknown }>(`select to_jsonb(${chamada}) as r`, params)).rows[0].r
      }

      const tabela = caminho
      ident(tabela)
      const alvo = `public.${ident(tabela)}`
      if (metodo === 'GET' || metodo === 'HEAD') {
        const cols = await colunasSelect(tx, tabela, url.searchParams.get('select') ?? '*')
        const where = filtros(url, params)
        return (await tx.query<{ r: unknown }>(agregar(`select ${cols} from ${alvo} _t${where}${ordem(url)}${paginacao(url)}`), params)).rows[0].r
      }
      if (metodo === 'POST') {
        const corpo = JSON.parse(corpoTexto || '[]')
        const linhas: Record<string, unknown>[] = Array.isArray(corpo) ? corpo : [corpo]
        const upsert = /resolution=(merge|ignore)-duplicates/.exec(prefer)?.[1]
        const conflito = url.searchParams.get('on_conflict')?.split(',') ?? (upsert ? await chavePrimaria(tx, tabela) : [])
        const resultado: unknown[] = []
        for (const linha of linhas) {
          const chaves = Object.keys(linha)
          const cols = chaves.map(ident).join(', ')
          params.length = 0; params.push(JSON.stringify(linha))
          let sql = `insert into ${alvo} as _t (${cols}) select ${cols} from jsonb_populate_record(null::${alvo}, $1::jsonb)`
          if (upsert) {
            const atualizar = chaves.filter((c) => !conflito.includes(c))
            sql += ` on conflict (${conflito.map(ident).join(', ')}) do ` +
              (upsert === 'ignore' || !atualizar.length ? 'nothing' : `update set ${atualizar.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(', ')}`)
          }
          if (representacao) {
            const cols2 = await colunasSelect(tx, tabela, url.searchParams.get('select') ?? '*')
            const r = await tx.query<{ r: unknown[] }>(`with _t as (${sql} returning _t.*) select coalesce(jsonb_agg(to_jsonb(_q)), '[]'::jsonb) as r from (select ${cols2} from _t) _q`, params)
            resultado.push(...r.rows[0].r)
          } else await tx.query(sql, params)
        }
        return representacao ? resultado : undefined
      }
      if (metodo === 'PATCH') {
        const patch = JSON.parse(corpoTexto || '{}') as Record<string, unknown>
        params.push(JSON.stringify(patch))
        const sets = Object.keys(patch).map((c) => `${ident(c)} = _r.${ident(c)}`).join(', ')
        const where = filtros(url, params)
        const sql = `update ${alvo} _t set ${sets} from jsonb_populate_record(null::${alvo}, $1::jsonb) _r${where ? where : ''}`
        if (representacao) return (await tx.query<{ r: unknown }>(`with _u as (${sql} returning _t.*) select coalesce(jsonb_agg(to_jsonb(_u)), '[]'::jsonb) as r from _u`, params)).rows[0].r
        const r = await tx.query(sql, params)
        return { __contagem: r.affectedRows ?? 0 }
      }
      if (metodo === 'DELETE') {
        const where = filtros(url, params)
        const r = await tx.query<{ r: unknown[] }>(`with _d as (delete from ${alvo} _t${where} returning _t.*) select coalesce(jsonb_agg(to_jsonb(_d)), '[]'::jsonb) as r from _d`, params)
        return { __linhas: r.rows[0].r }
      }
      throw erroApi(405, 'PGRST000', 'Método não suportado')
    })

    if (dados && typeof dados === 'object' && '__linhas' in dados) {
      const linhas = (dados as { __linhas: unknown[] }).__linhas
      return resposta(representacao ? linhas : null, representacao ? 200 : 204, { 'content-range': `*/${linhas.length}` })
    }
    if (dados && typeof dados === 'object' && '__contagem' in dados) return resposta(null, 204, { 'content-range': `*/${(dados as { __contagem: number }).__contagem}` })
    if (dados === undefined) return resposta(null, metodo === 'POST' ? 201 : 204)
    if (objeto && Array.isArray(dados)) {
      if (dados.length !== 1) return resposta({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${dados.length} rows`, hint: null }, 406)
      return resposta(dados[0])
    }
    const n = Array.isArray(dados) ? dados.length : 0
    return resposta(dados, metodo === 'POST' && !caminho.startsWith('rpc/') ? 201 : 200, Array.isArray(dados) ? { 'content-range': n ? `0-${n - 1}/*` : '*/0' } : {})
  } catch (e) {
    return erroPg(e, Boolean(u))
  }
}

/* ---------------------------------------------------------------- arquivos (equivalente ao Storage) */

async function tratarStorage(db: PGlite, caminho: string, metodo: string, cab: Headers, corpo: BodyInit | null | undefined) {
  const u = await usuarioDoToken(db, cab)
  const m = /^object\/(?:authenticated\/|public\/)?([^/]+)\/(.+)$/.exec(caminho)
  if (!m) return resposta({ statusCode: '404', error: 'not_found', message: 'Rota de arquivos não suportada no modo local.' }, 404)
  const [, balde, nome] = m.map(decodeURIComponent)
  const emTx = <T,>(f: (tx: Transaction) => Promise<T>) => transacao(db, async (tx) => {
    await tx.exec(`set local role ${u ? 'authenticated' : 'anon'}`)
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [u?.id ?? ''])
    return f(tx)
  })
  try {
    if (metodo === 'POST' || metodo === 'PUT') {
      let arq: Blob | null = null
      if (corpo instanceof FormData) corpo.forEach((v) => { if (v instanceof Blob) arq = v })
      else if (corpo instanceof Blob) arq = corpo
      if (!arq) return resposta({ statusCode: '400', error: 'invalid', message: 'Arquivo ausente' }, 400)
      const blob = arq as Blob
      const info = (await db.query<{ file_size_limit: number; allowed_mime_types: string[] }>(`select file_size_limit, allowed_mime_types from storage.buckets where id = $1`, [balde])).rows[0]
      if (!info) return resposta({ statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' }, 404)
      if (blob.size > Number(info.file_size_limit)) return resposta({ statusCode: '413', error: 'Payload too large', message: 'O arquivo excede o tamanho máximo permitido.' }, 413)
      if (info.allowed_mime_types && !info.allowed_mime_types.includes(blob.type)) return resposta({ statusCode: '415', error: 'invalid_mime_type', message: `Tipo de arquivo não permitido: ${blob.type}` }, 415)
      const b = new Uint8Array(await blob.arrayBuffer()); let bin = ''
      for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000))
      await emTx((tx) => tx.query(`insert into storage.objects (bucket_id, name, mime, conteudo) values ($1, $2, $3, $4)`, [balde, nome, blob.type, btoa(bin)]))
      return resposta({ Key: `${balde}/${nome}`, Id: nome })
    }
    if (metodo === 'GET') {
      const r = await emTx((tx) => tx.query<{ mime: string; conteudo: string }>(`select mime, conteudo from storage.objects where bucket_id = $1 and name = $2`, [balde, nome]))
      if (!r.rows[0]) return resposta({ statusCode: '404', error: 'not_found', message: 'Object not found' }, 400)
      const bin = atob(r.rows[0].conteudo); const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      return new Response(new Blob([bytes], { type: r.rows[0].mime }), { status: 200, headers: { 'content-type': r.rows[0].mime } })
    }
    return resposta({ statusCode: '405', error: 'method', message: 'Método não suportado' }, 405)
  } catch (e) {
    const er = e as { code?: string; message?: string }
    if (er.code === '23505') return resposta({ statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }, 409)
    if (er.code === '42501') return resposta({ statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' }, 403)
    return resposta({ statusCode: '400', error: 'error', message: er.message ?? String(e) }, 400)
  }
}

/* ---------------------------------------------------------------- ponto de entrada */

function lerDepuracao() { try { return Boolean(localStorage.getItem('depurar-local')) } catch { return false } }

/** Substitui o fetch do cliente Supabase no modo de teste local. */
export async function fetchLocal(entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  // permite testar o funcionamento sem internet: com o navegador "offline", o servidor some
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new TypeError('Failed to fetch')
  const req = entrada instanceof Request ? entrada : null
  const url = new URL(req ? req.url : String(entrada))
  const metodo = (init?.method ?? req?.method ?? 'GET').toUpperCase()
  const cab = new Headers(init?.headers ?? req?.headers)
  const corpo = init?.body ?? null
  const db = await iniciarBanco()
  const p = url.pathname.replace(/^\/+/, '')
  const r = await rotear(db, p, url, metodo, cab, corpo)
  // diagnóstico opcional: localStorage.setItem('depurar-local', '1')
  if (lerDepuracao()) console.info('[local]', metodo, p + url.search, r.status, typeof corpo === 'string' ? corpo.slice(0, 200) : '', '=>', (await r.clone().text()).slice(0, 300))
  return r
}

async function rotear(db: PGlite, p: string, url: URL, metodo: string, cab: Headers, corpo: BodyInit | null): Promise<Response> {
  try {
    if (p.startsWith('auth/v1/')) {
      const json = typeof corpo === 'string' && corpo ? JSON.parse(corpo) : {}
      return await tratarAuth(db, p.slice(8), url, metodo, cab, json)
    }
    if (p.startsWith('rest/v1/')) return await tratarRest(db, p.slice(8), url, metodo, cab, typeof corpo === 'string' ? corpo : '')
    if (p.startsWith('storage/v1/')) return await tratarStorage(db, p.slice(11), metodo, cab, corpo)
    return resposta({ message: 'Rota não suportada no modo local' }, 404)
  } catch (e) {
    return resposta({ code: 'XX000', message: String((e as Error)?.message ?? e) }, 500)
  }
}

/** Apaga todos os dados de teste deste navegador. */
export async function apagarDadosDeTeste() {
  try { const db = await bancoP; await db?.close() } catch { /* ignora */ }
  try { localStorage.clear(); sessionStorage.clear() } catch { /* indisponível */ }
  const bancos = (await indexedDB.databases?.().catch(() => [])) ?? []
  await Promise.all(bancos.map((b) => b.name && new Promise((ok) => { const r = indexedDB.deleteDatabase(b.name!); r.onsuccess = r.onerror = r.onblocked = () => ok(null) })))
}
