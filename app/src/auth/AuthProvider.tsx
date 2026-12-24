import { deveAdiarMidia, limparCache } from '../offline/armazenamento'
import logoCompleto from '../assets/logo-completo.webp'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { api, aoMudarSessao, baixarConteudo, sair as sairDoServidor, servidorConfigurado, sessaoAtual, type Sessao } from '../lib/api'
import type { Categoria, Empresa, Membro } from '../lib/types'
import { pode as podeFn, type Acao, type Permissoes } from '../lib/permissoes'
import { abrirBanco, apagarBancoAtual, type BancoLocal } from '../offline/db'
import { MotorSync } from '../offline/sync'
import type { Diretorio, TabelaLocal } from '../offline/db'
import { avisarNovas } from '../lib/notificacoes'
import { remotoAppsScript } from '../offline/remoto'
import { ehErroDeRede } from '../lib/erros'

interface EstadoFila { pendentes: number; falhas: number; conflitos: number }

interface Ctx {
  carregando: boolean
  session: Sessao | null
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

const TABELAS_V1 = new Set<TabelaLocal>(['obras', 'clientes', 'financeiro', 'rdos', 'arquivos', 'assinaturas', 'ocorrencias', 'documentos'])

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Sessao | null>(sessaoAtual())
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
    if (!servidorConfigurado || !sessaoAtual()) setCarregando(false)
    return aoMudarSessao((s) => {
      setSession(s)
      if (!s) { setMembros([]); setPermissoes(new Set()); setCarregando(false) }
    })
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
    motorRef.current = new MotorSync(banco, remotoAppsScript)
    motorRef.current.adiarMidia = deveAdiarMidia
    forcar((x) => x + 1)
  }, [uid])

  const carregarMembros = useCallback(async () => {
    if (!uid) return
    const chaveCache = `sessao-${uid}`
    try {
      const { membros: lista } = await api<{ membros: Membro[] }>('sessao')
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
    // as permissões vêm calculadas pelo servidor junto com a sessão
    const lista = membros.find((m) => m.empresa_id === empresaId)?.permissoes
    if (lista) { localStorage.setItem(chave, JSON.stringify(lista)); setPermissoes(new Set(lista)); return }
    const cache = localStorage.getItem(chave)
    if (cache) setPermissoes(new Set(JSON.parse(cache)))
  }, [uid, empresaId, membros])

  // cores e logo da empresa
  useEffect(() => {
    aplicarCores(empresa)
    if (!empresa?.logo_path) { setLogoUrl(LOGO_PADRAO); return }
    const chave = `logo-${empresa.id}-${empresa.logo_path}`
    const cache = localStorage.getItem(chave)
    if (cache) setLogoUrl(cache)
    baixarConteudo(empresa.logo_path).then(({ data }) => {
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
      // só as tabelas que o servidor da V1 tem; os módulos adiados entram quando o servidor ganhar as regras deles
      const p = (t: TabelaLocal) => (TABELAS_V1.has(t) ? motor.puxar(t, empresaId, modo) : Promise.resolve())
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
        const data = await api<Categoria[]>('categorias', { empresa_id: empresaId })
        if (data) await db.transaction('rw', db.categorias, async () => {
          await db.categorias.where('empresa_id').equals(empresaId).delete(); await db.categorias.bulkPut(data)
        })
      })())
      tarefas.push((async () => {
        const data = await api<Diretorio[]>('diretorio', { empresa_id: empresaId })
        if (data) await db.transaction('rw', db.diretorio, async () => {
          await db.diretorio.where('empresa_id').equals(empresaId).delete(); await db.diretorio.bulkPut(data)
        })
      })())
      const resultados = await Promise.allSettled(tarefas)
      resultados.forEach((x) => { if (x.status === 'rejected' && !ehErroDeRede(x.reason)) console.warn('Falha ao atualizar dados do servidor:', x.reason?.message ?? x.reason) })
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
    await sairDoServidor()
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
