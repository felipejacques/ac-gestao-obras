import { deveAdiarMidia, limparCache } from '../offline/armazenamento'
import logoCompleto from '../assets/logo-completo.webp'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useLiveQuery } from 'dexie-react-hooks'
import { supabase, supabaseConfigurado } from '../lib/supabase'
import type { Empresa, Membro } from '../lib/types'
import { pode as podeFn, type Acao, type Permissoes } from '../lib/permissoes'
import { abrirBanco, apagarBancoAtual, type BancoLocal } from '../offline/db'
import { MotorSync } from '../offline/sync'
import type { TabelaLocal } from '../offline/db'
import { avisarNovas } from '../lib/notificacoes'
import { remotoSupabase } from '../offline/remoto'
import { ehErroDeRede } from '../lib/erros'

interface EstadoFila { pendentes: number; falhas: number; conflitos: number }

interface Ctx {
  carregando: boolean
  session: Session | null
  membros: Membro[]
  membro: Membro | null
  empresa: Empresa | null
  permissoes: Permissoes
  pode: (modulo: string, acao?: Acao) => boolean
  db: BancoLocal | null
  motor: MotorSync | null
  online: boolean
  sincronizando: boolean
  ultimaSync: string | null
  fila: EstadoFila
  logoUrl: string
  trocarEmpresa: (empresaId: string) => void
  recarregarSessao: () => Promise<void>
  sincronizarAgora: () => Promise<void>
  sair: () => Promise<void>
}

const AuthCtx = createContext<Ctx | null>(null)
const LOGO_PADRAO = logoCompleto

function aplicarCores(e: Empresa | null) {
  const r = document.documentElement.style
  r.setProperty('--cor-primaria', e?.cor_primaria ?? '#C9A44C')
  r.setProperty('--cor-secundaria', e?.cor_secundaria ?? '#1F1F1F')
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [membros, setMembros] = useState<Membro[]>([])
  const [empresaId, setEmpresaId] = useState<string | null>(null)
  const [permissoes, setPermissoes] = useState<Permissoes>(new Set())
  const [online, setOnline] = useState(navigator.onLine)
  const [sincronizando, setSincronizando] = useState(false)
  const [ultimaSync, setUltimaSync] = useState<string | null>(null)
  const [logoUrl, setLogoUrl] = useState(LOGO_PADRAO)
  const [db, setDb] = useState<BancoLocal | null>(null)
  const motorRef = useRef<MotorSync | null>(null)
  const completoEm = useRef(0)
  const [, forcar] = useState(0)

  const uid = session?.user.id ?? null
  const membro = membros.find((m) => m.empresa_id === empresaId) ?? null
  const empresa = membro?.empresas ?? null

  // sessão
  useEffect(() => {
    if (!supabaseConfigurado) { setCarregando(false); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); if (!data.session) setCarregando(false) })
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, s) => {
      setSession(s)
      if (!s) { setMembros([]); setPermissoes(new Set()); setCarregando(false) }
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  // conexão
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])

  // banco local por usuário
  useEffect(() => {
    if (!uid) { setDb(null); motorRef.current = null; return }
    const banco = abrirBanco(uid)
    setDb(banco)
    motorRef.current = new MotorSync(banco, remotoSupabase)
    motorRef.current.adiarMidia = deveAdiarMidia
    forcar((x) => x + 1)
  }, [uid])

  const carregarMembros = useCallback(async () => {
    if (!uid) return
    const chaveCache = `sessao-${uid}`
    try {
      await supabase.rpc('fn_aceitar_convites')
      const { data, error } = await supabase
        .from('membros').select('*, empresas(*), perfis(*)').eq('user_id', uid).eq('ativo', true)
      if (error) throw error
      const lista = (data ?? []) as Membro[]
      setMembros(lista)
      localStorage.setItem(chaveCache, JSON.stringify(lista))
      const salvo = localStorage.getItem(`empresa-${uid}`)
      const escolhida = lista.find((m) => m.empresa_id === salvo)?.empresa_id ?? lista[0]?.empresa_id ?? null
      setEmpresaId(escolhida)
    } catch (e) {
      // offline: usa a última sessão conhecida
      const cache = localStorage.getItem(chaveCache)
      if (cache && ehErroDeRede(e)) {
        const lista = JSON.parse(cache) as Membro[]
        setMembros(lista)
        setEmpresaId(localStorage.getItem(`empresa-${uid}`) ?? lista[0]?.empresa_id ?? null)
      } else {
        console.error(e)
      }
    } finally {
      setCarregando(false)
    }
  }, [uid])

  useEffect(() => { if (uid) { setCarregando(true); carregarMembros() } }, [uid, carregarMembros])

  // permissões efetivas (calculadas no servidor)
  useEffect(() => {
    if (!uid || !empresaId) { setPermissoes(new Set()); return }
    localStorage.setItem(`empresa-${uid}`, empresaId)
    const chave = `perm-${uid}-${empresaId}`
    supabase.rpc('fn_minhas_permissoes', { p_empresa: empresaId }).then(({ data, error }) => {
      if (error) {
        const cache = localStorage.getItem(chave)
        if (cache) setPermissoes(new Set(JSON.parse(cache)))
        return
      }
      const lista = (data as { modulo: string; acao: string }[]).map((p) => `${p.modulo}:${p.acao}`)
      localStorage.setItem(chave, JSON.stringify(lista))
      setPermissoes(new Set(lista))
    })
  }, [uid, empresaId])

  // cores e logo da empresa
  useEffect(() => {
    aplicarCores(empresa)
    if (!empresa?.logo_path) { setLogoUrl(LOGO_PADRAO); return }
    const chave = `logo-${empresa.id}-${empresa.logo_path}`
    const cache = localStorage.getItem(chave)
    if (cache) setLogoUrl(cache)
    supabase.storage.from('empresa').download(empresa.logo_path).then(({ data }) => {
      if (!data) return
      const leitor = new FileReader()
      leitor.onload = () => {
        const url = String(leitor.result)
        try { localStorage.setItem(chave, url) } catch { /* sem espaço */ }
        setLogoUrl(url)
      }
      leitor.readAsDataURL(data)
    })
  }, [empresa?.id, empresa?.logo_path, empresa?.cor_primaria, empresa?.cor_secundaria])

  const pode = useCallback((modulo: string, acao: Acao = 'ver') => podeFn(permissoes, modulo, acao), [permissoes])

  // envio da fila + atualização da cópia local
  const sincronizarAgora = useCallback(async () => {
    const motor = motorRef.current
    if (!motor || !empresaId || !db) return
    if (!navigator.onLine) return
    setSincronizando(true)
    try {
      const r = await motor.sincronizar()
      if (r.semConexao || r.ocupado) return
      // leitura completa ao entrar, ao voltar a conexão e a cada 30 min; no intervalo, só o que mudou
      const modo = Date.now() - completoEm.current > 30 * 60_000 ? 'completo' : 'incremental'
      const p = (t: TabelaLocal) => motor.puxar(t, empresaId, modo)
      const tarefas: Promise<unknown>[] = []
      if (podeFn(permissoes, 'notificacoes')) tarefas.push(p('notificacoes').then(() => avisarNovas(db, empresaId)))
      const interno = membro?.perfis?.tipo === 'interno'
      if (podeFn(permissoes, 'obras')) tarefas.push(p('obras'))
      if (podeFn(permissoes, 'clientes') || membro?.cliente_id) tarefas.push(p('clientes'))
      if (podeFn(permissoes, 'financeiro')) tarefas.push(p('financeiro'))
      if (podeFn(permissoes, 'rdo')) {
        tarefas.push(p('rdos'))
      }
      if (podeFn(permissoes, 'os')) tarefas.push(p('os'))
      if (podeFn(permissoes, 'rdo') || podeFn(permissoes, 'os')) tarefas.push(p('assinaturas'))
      if (podeFn(permissoes, 'atividades')) tarefas.push(p('atividades'))
      if (podeFn(permissoes, 'ocorrencias')) tarefas.push(p('ocorrencias'))
      if (podeFn(permissoes, 'documentos')) tarefas.push(p('documentos'))
      if (podeFn(permissoes, 'planejamento')) tarefas.push(p('cronograma'))
      if (podeFn(permissoes, 'equipes') || podeFn(permissoes, 'jornada') || podeFn(permissoes, 'seguranca', 'criar')) tarefas.push(p('colaboradores'))
      if (podeFn(permissoes, 'equipes')) tarefas.push(p('equipes'))
      if (podeFn(permissoes, 'jornada')) tarefas.push(p('jornadas'))
      if (podeFn(permissoes, 'calendario')) tarefas.push(p('eventos'))
      if (interno) {
        if (['fornecedores', 'compras', 'equipamentos'].some((m) => podeFn(permissoes, m))) tarefas.push(p('fornecedores'))
        if (podeFn(permissoes, 'equipamentos')) tarefas.push(p('equipamentos'), p('eventosEquipamento'))
        if (['estoque', 'compras', 'solicitacoes'].some((m) => podeFn(permissoes, m))) tarefas.push(p('materiais'))
        if (podeFn(permissoes, 'estoque') || podeFn(permissoes, 'compras')) tarefas.push(p('movimentos'))
        if (podeFn(permissoes, 'compras') || podeFn(permissoes, 'estoque')) tarefas.push(p('pedidos'))
      }
      if (podeFn(permissoes, 'solicitacoes') || podeFn(permissoes, 'compras')) tarefas.push(p('solicitacoes'))
      if (podeFn(permissoes, 'medicoes') && (interno || membro?.cliente_id)) tarefas.push(p('contratoItens'), p('medicoes'), p('medicaoItens'))
      if (interno && podeFn(permissoes, 'financeiro')) tarefas.push(p('lancamentos'))
      if (podeFn(permissoes, 'seguranca') && !membro?.cliente_id) tarefas.push(p('dds'), p('aprs'), p('pts'), p('epis'))
      if (podeFn(permissoes, 'qualidade') && !membro?.cliente_id) tarefas.push(p('inspecoes'))
      if (podeFn(permissoes, 'formularios') && !membro?.cliente_id) tarefas.push(p('formModelos'), p('formRespostas'))
      if (['rdo', 'os', 'galeria', 'atividades', 'ocorrencias', 'documentos'].some((m) => podeFn(permissoes, m))) tarefas.push(p('arquivos'))
      tarefas.push((async () => {
        const { data } = await supabase.from('categorias_obra').select('*').eq('empresa_id', empresaId).order('ordem')
        if (data) await db.transaction('rw', db.categorias, async () => {
          await db.categorias.where('empresa_id').equals(empresaId).delete(); await db.categorias.bulkPut(data)
        })
      })())
      tarefas.push((async () => {
        const { data } = await supabase.from('v_membros_diretorio').select('*').eq('empresa_id', empresaId)
        if (data) await db.transaction('rw', db.diretorio, async () => {
          await db.diretorio.where('empresa_id').equals(empresaId).delete(); await db.diretorio.bulkPut(data)
        })
      })())
      const resultados = await Promise.allSettled(tarefas)
      if (modo === 'completo' && resultados.every((x) => x.status === 'fulfilled')) completoEm.current = Date.now()
      await limparCache(db).catch(() => undefined)
      const agora = new Date().toISOString()
      setUltimaSync(agora)
      await db.meta.put({ chave: `ultimaSync-${empresaId}`, valor: agora })
    } catch (e) {
      if (!ehErroDeRede(e)) console.error(e)
    } finally {
      setSincronizando(false)
    }
  }, [empresaId, db, permissoes, membro?.cliente_id, membro?.perfis?.tipo])

  // sincroniza ao entrar, ao voltar a conexão e a cada 60 s
  useEffect(() => {
    if (!empresaId || permissoes.size === 0) return
    db?.meta.get(`ultimaSync-${empresaId}`).then((m) => m && setUltimaSync(String(m.valor)))
    completoEm.current = 0
    sincronizarAgora()
    const t = setInterval(sincronizarAgora, 60_000)
    const aoVoltar = () => { completoEm.current = 0; sincronizarAgora() }
    window.addEventListener('online', aoVoltar)
    // ao trocar de rede (ex.: chegou ao Wi-Fi), envia o que estava esperando
    const conexao = (navigator as Navigator & { connection?: EventTarget }).connection
    conexao?.addEventListener?.('change', sincronizarAgora)
    return () => { clearInterval(t); window.removeEventListener('online', aoVoltar); conexao?.removeEventListener?.('change', sincronizarAgora) }
  }, [empresaId, permissoes, sincronizarAgora, db])

  const itensFila = useLiveQuery(() => db?.fila.toArray() ?? [], [db]) ?? []
  const fila: EstadoFila = {
    pendentes: itensFila.filter((i) => i.estado === 'pendente').length,
    falhas: itensFila.filter((i) => i.estado === 'falha').length,
    conflitos: itensFila.filter((i) => i.estado === 'conflito').length,
  }

  const sair = useCallback(async () => {
    await supabase.auth.signOut()
    // remove a cópia local deste usuário do aparelho
    await apagarBancoAtual()
    if (uid) Object.keys(localStorage).filter((k) => k.includes(uid)).forEach((k) => localStorage.removeItem(k))
    setMembros([]); setEmpresaId(null); setPermissoes(new Set()); aplicarCores(null)
  }, [uid])

  const valor = useMemo<Ctx>(() => ({
    carregando, session, membros, membro, empresa, permissoes, pode, db, motor: motorRef.current, online,
    sincronizando, ultimaSync, fila, logoUrl,
    trocarEmpresa: (id) => setEmpresaId(id),
    recarregarSessao: carregarMembros,
    sincronizarAgora, sair,
  }), [carregando, session, membros, membro, empresa, permissoes, pode, db, online, sincronizando, ultimaSync,
    fila.pendentes, fila.falhas, fila.conflitos, logoUrl, carregarMembros, sincronizarAgora, sair]) // eslint-disable-line

  return <AuthCtx.Provider value={valor}>{children}</AuthCtx.Provider>
}

export function useAuth() {
  const c = useContext(AuthCtx)
  if (!c) throw new Error('useAuth fora do AuthProvider')
  return c
}
