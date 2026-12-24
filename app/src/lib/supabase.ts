import { createClient } from '@supabase/supabase-js'

/** true no HTML de teste: o "servidor" é um banco PostgreSQL rodando dentro do navegador. */
export const MODO_LOCAL = import.meta.env.MODE === 'teste'

const url = MODO_LOCAL ? 'https://modo-teste-local.invalid' : import.meta.env.VITE_SUPABASE_URL
const chave = MODO_LOCAL ? 'modo-teste-local' : import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabaseConfigurado = MODO_LOCAL || Boolean(url && chave && !url.includes('SEU-PROJETO'))

export const supabase = createClient(url || 'http://localhost:54321', chave || 'chave-ausente', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: !MODO_LOCAL },
  global: MODO_LOCAL
    ? { fetch: (e: RequestInfo | URL, i?: RequestInit) => import('modo-local:servidor').then((m) => m.fetchLocal(e, i)) }
    : {},
})
