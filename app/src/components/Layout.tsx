import monograma from '../assets/monograma.webp'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import {
  ChevronsLeft, ChevronsRight, Menu, Moon, Sun, LogOut, Home, Building2, Plus, LayoutGrid, RefreshCw,
  CloudOff, Cloud, AlertTriangle, X, Users2, Building, NotebookPen, ClipboardList,
  AlertOctagon, Camera, KanbanSquare,
} from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { menuVisivel } from '../lib/permissoes'
import { dataHora } from '../lib/format'
import { BuscaGlobal } from './BuscaGlobal'
import { SinoNotificacoes } from '../pages/notificacoes/Notificacoes'
import { useSyncExternalStore } from 'react'
import { aoMudarVersao, atualizarAgora, novaVersaoDisponivel, VERSAO_APP } from '../lib/atualizacao'

/** Faixa "Nova versão disponível · Atualizar agora". O que está na fila de envio continua salvo no aparelho. */
function AvisoNovaVersao() {
  const ha = useSyncExternalStore(aoMudarVersao, novaVersaoDisponivel)
  if (!ha) return null
  return (
    <div role="status" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
      <span>Há uma nova versão do aplicativo.</span>
      <button type="button" onClick={() => atualizarAgora()} className="min-h-9 rounded-lg bg-[var(--cor-primaria)] px-3 font-semibold text-[#1F1F1F]">Atualizar agora</button>
    </div>
  )
}
import { Modal, Botao } from './ui'

function useTema() {
  const [escuro, setEscuro] = useState(() => document.documentElement.classList.contains('dark'))
  useEffect(() => {
    document.documentElement.classList.toggle('dark', escuro)
    localStorage.setItem('tema', escuro ? 'escuro' : 'claro')
  }, [escuro])
  return { escuro, alternar: () => setEscuro((e) => !e) }
}

function MenuLateral({ recolhido, aoNavegar }: { recolhido: boolean; aoNavegar?: () => void }) {
  const { permissoes, logoUrl, empresa, membro } = useAuth()
  const visiveis = menuVisivel(permissoes)
  // quem tem dashboard também acessa o "Meu dia" (para quem não tem, ele é a tela inicial)
  const itens = visiveis[0]?.modulo === 'dashboard' && membro?.perfis?.tipo !== 'cliente'
    ? [visiveis[0], { modulo: 'meu_dia', rotulo: 'Meu dia', rota: '/meu-dia', icone: Sun }, ...visiveis.slice(1)]
    : visiveis
  return (
    <div className="flex h-full flex-col bg-[#1F1F1F] text-stone-200">
      <div className={clsx('flex items-center justify-center border-b border-white/10', recolhido ? 'h-16 px-2' : 'h-28 px-4')}>
        {recolhido
          ? <img src={monograma} alt="" className="size-10 rounded" />
          : <img src={logoUrl} alt={empresa?.nome_fantasia ?? empresa?.razao_social ?? 'Logo'} className="max-h-24 w-auto object-contain" />}
      </div>
      <nav className="flex-1 overflow-y-auto p-2" aria-label="Menu principal">
        {itens.map((m) => (
          <NavLink key={m.rota} to={m.rota} end={m.rota === '/'} onClick={aoNavegar} title={recolhido ? m.rotulo : undefined}
            className={({ isActive }) => clsx(
              'mb-0.5 flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition',
              isActive ? 'bg-[color-mix(in_oklab,var(--cor-primaria)_22%,transparent)] text-primaria' : 'text-stone-300 hover:bg-white/5 hover:text-white',
              recolhido && 'justify-center px-0',
            )}>
            <m.icone className="size-5 shrink-0" aria-hidden />
            {!recolhido && <span className="truncate">{m.rotulo}</span>}
          </NavLink>
        ))}
      </nav>
      {!recolhido && empresa?.demonstracao && (
        <p className="m-2 rounded-lg bg-amber-500/15 p-2 text-center text-xs text-amber-300">Empresa de demonstração — dados fictícios</p>
      )}
    </div>
  )
}

function IndicadorSync() {
  const { online, sincronizando, fila, ultimaSync, sincronizarAgora } = useAuth()
  const [aberto, setAberto] = useState(false)
  const problemas = fila.falhas + fila.conflitos
  let Icone = Cloud, cor = 'text-emerald-600 dark:text-emerald-400', texto = 'Sincronizado'
  if (!online) { Icone = CloudOff; cor = 'text-stone-500'; texto = 'Offline' }
  if (fila.pendentes) { cor = 'text-amber-600'; texto = `${fila.pendentes} pendente(s)` }
  if (sincronizando) { Icone = RefreshCw; cor = 'text-sky-600'; texto = 'Sincronizando' }
  if (problemas) { Icone = AlertTriangle; cor = 'text-rose-600'; texto = `${problemas} com problema` }
  return (
    <>
      <button onClick={() => setAberto(true)} className={clsx('flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-medium hover:bg-superficie-2', cor)}
        aria-label={`Status de sincronização: ${texto}`}>
        <Icone className={clsx('size-5', sincronizando && 'animate-spin')} aria-hidden />
        <span className="hidden sm:inline">{texto}</span>
      </button>
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo="Sincronização"
        rodape={<Botao onClick={() => sincronizarAgora()} disabled={!online} carregando={sincronizando} icone={<RefreshCw className="size-4" />}>Sincronizar agora</Botao>}>
        <dl className="grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-suave">Conexão</dt><dd>{online ? 'Online' : 'Sem conexão'}</dd>
          <dt className="text-suave">Aguardando envio</dt><dd>{fila.pendentes}</dd>
          <dt className="text-suave">Falhas</dt><dd>{fila.falhas}</dd>
          <dt className="text-suave">Conflitos</dt><dd>{fila.conflitos}</dd>
          <dt className="text-suave">Última sincronização</dt><dd>{dataHora(ultimaSync)}</dd>
        </dl>
        {problemas > 0 && <p className="mt-3 text-sm text-suave">Abra o registro marcado com falha ou conflito para decidir o que fazer. Nada é descartado sem a sua confirmação.</p>}
        <Link to="/envios" onClick={() => setAberto(false)} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-destaque underline-offset-2 hover:underline">Ver envios pendentes e armazenamento</Link>
        {!online && <p className="mt-3 text-sm text-suave">Você pode continuar trabalhando. Tudo fica salvo no dispositivo e é enviado quando a conexão voltar.</p>}
      </Modal>
    </>
  )
}

function MenuUsuario() {
  const { membro, membros, empresa, trocarEmpresa, sair, fila } = useAuth()
  const [aberto, setAberto] = useState(false)
  const nav = useNavigate()
  const iniciais = (membro?.nome ?? '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()
  const pendentes = fila.pendentes + fila.falhas + fila.conflitos
  return (
    <>
      <button onClick={() => setAberto(true)} className="flex min-h-11 items-center gap-2 rounded-lg px-1.5 hover:bg-superficie-2" aria-label="Conta do usuário">
        <span className="grid size-9 place-items-center rounded-full bg-primaria text-sm font-bold text-[#1F1F1F]">{iniciais}</span>
        <span className="hidden max-w-36 text-left leading-tight lg:block">
          <span className="block truncate text-sm font-semibold">{membro?.nome}</span>
          <span className="block truncate text-xs text-suave">{membro?.perfis?.nome}</span>
        </span>
      </button>
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo="Minha conta">
        <p className="font-semibold">{membro?.nome}</p>
        <p className="text-sm text-suave">{membro?.email}</p>
        <p className="mt-1 text-sm">Perfil: <strong>{membro?.perfis?.nome}</strong></p>
        <p className="text-sm">Empresa: <strong>{empresa?.nome_fantasia || empresa?.razao_social}</strong></p>
        <p className="mt-1 text-xs text-suave">Versão do aplicativo: {VERSAO_APP}</p>
        {membros.length > 1 && (
          <div className="mt-4">
            <p className="rotulo">Trocar de empresa</p>
            <div className="grid gap-1">
              {membros.map((m) => (
                <button key={m.id} onClick={() => { trocarEmpresa(m.empresa_id); setAberto(false); nav('/') }}
                  className={clsx('flex min-h-11 items-center gap-2 rounded-lg border px-3 text-left text-sm',
                    m.empresa_id === empresa?.id ? 'border-primaria bg-primaria-clara' : 'border-borda hover:bg-superficie-2')}>
                  <Building className="size-4" /> {m.empresas?.nome_fantasia || m.empresas?.razao_social}
                  {m.empresas?.demonstracao && <span className="ml-auto text-xs text-amber-600">demonstração</span>}
                </button>
              ))}
            </div>
          </div>
        )}
        {pendentes > 0 && (
          <p className="mt-4 rounded-lg bg-amber-50 p-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            Atenção: há {pendentes} alteração(ões) ainda não enviadas. Ao sair, elas serão perdidas. Conecte-se e sincronize antes.
          </p>
        )}
        <Botao variante="secundario" className="mt-4 w-full" icone={<LogOut className="size-4" />}
          onClick={async () => {
            if (pendentes > 0 && !window.confirm('Há alterações não enviadas que serão perdidas. Sair mesmo assim?')) return
            await sair(); nav('/entrar')
          }}>Sair</Botao>
      </Modal>
    </>
  )
}

function NavegacaoInferior({ abrirMenu }: { abrirMenu: () => void }) {
  const { pode, membro } = useAuth()
  const nav = useNavigate()
  const [acoes, setAcoes] = useState(false)
  const itemCls = ({ isActive }: { isActive: boolean }) => clsx('flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium',
    isActive ? 'text-destaque' : 'text-suave')
  const acoesRapidas = [
    pode('rdo', 'criar') && { rotulo: 'Novo RDO', icone: NotebookPen, rota: '/rdos/novo' },
    pode('os', 'criar') && membro?.perfis?.tipo === 'interno' && { rotulo: 'Nova OS', icone: ClipboardList, rota: '/os/nova' },
    pode('ocorrencias', 'criar') && membro?.perfis?.tipo !== 'cliente' && { rotulo: 'Registrar ocorrência', icone: AlertOctagon, rota: '/ocorrencias/nova' },
    pode('galeria', 'criar') && membro?.perfis?.tipo !== 'cliente' && { rotulo: 'Fotografar serviço', icone: Camera, rota: '/galeria' },
    pode('atividades', 'criar') && membro?.perfis?.tipo === 'interno' && { rotulo: 'Nova atividade', icone: KanbanSquare, rota: '/atividades/nova' },
    pode('obras', 'criar') && { rotulo: 'Nova obra', icone: Building2, rota: '/obras/nova' },
    pode('clientes', 'criar') && { rotulo: 'Novo cliente', icone: Users2, rota: '/clientes/novo' },
  ].filter(Boolean) as { rotulo: string; icone: typeof Building2; rota: string }[]
  return (
    <>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 flex border-t border-borda bg-superficie/95 backdrop-blur md:hidden" aria-label="Navegação rápida">
        <NavLink to="/" end className={itemCls}><Home className="size-6" />Início</NavLink>
        {pode('obras') && <NavLink to="/obras" className={itemCls}><Building2 className="size-6" />Obras</NavLink>}
        {acoesRapidas.length > 0 && (
          <button onClick={() => setAcoes(true)} className="flex flex-1 items-center justify-center" aria-label="Ações rápidas">
            <span className="grid size-14 -translate-y-3 place-items-center rounded-full bg-primaria text-[#1F1F1F] shadow-lg ring-4 ring-fundo"><Plus className="size-7" /></span>
          </button>
        )}
        {pode('rdo') && <NavLink to="/rdos" className={itemCls}><NotebookPen className="size-6" />RDO</NavLink>}
        <button onClick={abrirMenu} className="flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-suave"><LayoutGrid className="size-6" />Menu</button>
      </nav>
      <Modal aberto={acoes} aoFechar={() => setAcoes(false)} titulo="Ações rápidas">
        <div className="grid grid-cols-2 gap-3">
          {acoesRapidas.map((a) => (
            <button key={a.rota} onClick={() => { setAcoes(false); nav(a.rota) }}
              className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-borda bg-superficie-2 p-3 font-semibold hover:border-primaria">
              <a.icone className="size-7 text-destaque" />{a.rotulo}
            </button>
          ))}
        </div>
      </Modal>
    </>
  )
}

export function Layout() {
  const [recolhido, setRecolhido] = useState(() => localStorage.getItem('menuRecolhido') === '1')
  const [gaveta, setGaveta] = useState(false)
  const tema = useTema()
  const loc = useLocation()
  useEffect(() => { localStorage.setItem('menuRecolhido', recolhido ? '1' : '0') }, [recolhido])
  useEffect(() => { setGaveta(false) }, [loc.pathname])

  return (
    <div className="flex h-full">
      {/* menu lateral (computador/tablet) */}
      <aside className={clsx('relative hidden shrink-0 transition-[width] md:block', recolhido ? 'w-[72px]' : 'w-64')}>
        <div className="fixed inset-y-0 left-0 z-20" style={{ width: recolhido ? 72 : 256 }}>
          <MenuLateral recolhido={recolhido} />
          <button onClick={() => setRecolhido((r) => !r)} aria-label={recolhido ? 'Expandir menu' : 'Recolher menu'}
            className="absolute -right-3 top-20 grid size-6 place-items-center rounded-full border border-borda bg-superficie text-suave shadow hover:text-texto">
            {recolhido ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
          </button>
        </div>
      </aside>

      {/* gaveta (celular) */}
      {gaveta && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setGaveta(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85%] shadow-2xl">
            <MenuLateral recolhido={false} aoNavegar={() => setGaveta(false)} />
            <button onClick={() => setGaveta(false)} className="absolute right-2 top-2 rounded p-2 text-stone-300" aria-label="Fechar menu"><X className="size-5" /></button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-16 items-center gap-2 border-b border-borda bg-superficie/95 px-3 backdrop-blur md:px-5">
          <button className="rounded-lg p-2 md:hidden" onClick={() => setGaveta(true)} aria-label="Abrir menu"><Menu className="size-6" /></button>
          <BuscaGlobal />
          <div className="ml-auto flex items-center gap-1">
            <IndicadorSync />
            <SinoNotificacoes />
            <button onClick={tema.alternar} className="grid size-11 place-items-center rounded-lg hover:bg-superficie-2" aria-label={tema.escuro ? 'Usar modo claro' : 'Usar modo escuro'}>
              {tema.escuro ? <Sun className="size-5" /> : <Moon className="size-5" />}
            </button>
            <MenuUsuario />
          </div>
        </header>
        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 overflow-x-hidden p-3 pb-28 md:p-6 md:pb-10">
          <AvisoNovaVersao />
          <Outlet />
        </main>
      </div>
      <NavegacaoInferior abrirMenu={() => setGaveta(true)} />
    </div>
  )
}
