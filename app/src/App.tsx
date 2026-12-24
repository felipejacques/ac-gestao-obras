import { EnviosPagina } from './pages/Envios'
import { PlanejamentoPagina } from './pages/planejamento/Cronograma'
import { EquipesPagina } from './pages/equipes/Equipes'
import { JornadaPagina } from './pages/jornada/Jornada'
import { CalendarioPagina } from './pages/calendario/Calendario'
import { FornecedoresPagina } from './pages/suprimentos/Fornecedores'
import { EquipamentosPagina } from './pages/suprimentos/Equipamentos'
import { EstoquePagina } from './pages/suprimentos/Estoque'
import { SolicitacoesPagina } from './pages/suprimentos/Solicitacoes'
import { ComprasPagina } from './pages/suprimentos/Compras'
import { MedicoesPagina } from './pages/medicoes/Medicoes'
import { FinanceiroPagina } from './pages/financeiro/Financeiro'
import { SegurancaPagina } from './pages/seguranca/Seguranca'
import { QualidadePagina } from './pages/qualidade/Qualidade'
import { FormulariosPagina } from './pages/formularios/Formularios'
import { NotificacoesPagina } from './pages/notificacoes/Notificacoes'
import { AssistentePagina } from './pages/assistente/Assistente'
import { MeuDia } from './pages/MeuDia'
import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, HashRouter, MemoryRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { MODO_LOCAL, supabaseConfigurado } from './lib/supabase'
import { Layout } from './components/Layout'
import { Carregando, Vazio } from './components/ui'
import { Cadastro, ConfiguracaoAusente, Entrar, PrimeiroAcesso, RecuperarSenha, RedefinirSenha } from './pages/Acesso'
import { Inicio } from './pages/Inicio'
import { ObrasLista } from './pages/obras/ObrasLista'
import { ObraForm } from './pages/obras/ObraForm'
import { ObraDetalhe } from './pages/obras/ObraDetalhe'
import { RdoLista } from './pages/rdo/RdoLista'
import { RdoForm } from './pages/rdo/RdoForm'
import { RdoDetalhe } from './pages/rdo/RdoDetalhe'
import { OsLista } from './pages/os/OsLista'
import { OsForm } from './pages/os/OsForm'
import { OsDetalhe } from './pages/os/OsDetalhe'
import { ClienteDetalhe, ClienteForm, ClientesLista } from './pages/clientes/Clientes'
import { AtividadesPagina } from './pages/atividades/Atividades'
import { AtividadeForm } from './pages/atividades/AtividadeForm'
import { AtividadeDetalhe } from './pages/atividades/AtividadeDetalhe'
import { OcorrenciaDetalhe, OcorrenciaForm, OcorrenciasPagina } from './pages/ocorrencias/Ocorrencias'
import { GaleriaPagina } from './pages/galeria/Galeria'
import { DocumentosPagina } from './pages/documentos/Documentos'
// telas pesadas carregadas sob demanda (o service worker deixa todas disponíveis offline)
const Dashboard = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })))
const Usuarios = lazy(() => import('./pages/usuarios/Usuarios').then((m) => ({ default: m.Usuarios })))
const Configuracoes = lazy(() => import('./pages/Configuracoes').then((m) => ({ default: m.Configuracoes })))
const Auditoria = lazy(() => import('./pages/Auditoria').then((m) => ({ default: m.Auditoria })))

function Protegido({ children }: { children: ReactNode }) {
  const { session, carregando, membros } = useAuth()
  const loc = useLocation()
  if (carregando) return <Carregando />
  if (!session) return <Navigate to="/entrar" state={{ de: loc.pathname }} replace />
  if (membros.length === 0) return <PrimeiroAcesso />
  return <>{children}</>
}

function Modulo({ modulo, children }: { modulo: string; children: ReactNode }) {
  const { pode, permissoes } = useAuth()
  if (permissoes.size === 0) return <Carregando />
  return pode(modulo) ? <>{children}</> : <Vazio titulo="Acesso não permitido" texto="Seu perfil não tem acesso a este módulo. Fale com o administrador." />
}

function Home() {
  const { pode, permissoes, membro } = useAuth()
  if (permissoes.size === 0) return <Carregando />
  if (pode('dashboard')) return <Dashboard />
  return membro?.perfis?.tipo === 'cliente' ? <Inicio /> : <MeuDia />
}

function Rotas() {
  const { session } = useAuth()
  if (!supabaseConfigurado) return <ConfiguracaoAusente />
  return (
    <Routes>
      <Route path="/entrar" element={session ? <Navigate to="/" replace /> : <Entrar />} />
      <Route path="/cadastro" element={session ? <Navigate to="/" replace /> : <Cadastro />} />
      <Route path="/recuperar-senha" element={<RecuperarSenha />} />
      <Route path="/redefinir-senha" element={<RedefinirSenha />} />
      <Route element={<Protegido><Layout /></Protegido>}>
        <Route index element={<Home />} />
        <Route path="obras" element={<Modulo modulo="obras"><ObrasLista /></Modulo>} />
        <Route path="obras/nova" element={<Modulo modulo="obras"><ObraForm /></Modulo>} />
        <Route path="obras/:id" element={<Modulo modulo="obras"><ObraDetalhe /></Modulo>} />
        <Route path="obras/:id/editar" element={<Modulo modulo="obras"><ObraForm /></Modulo>} />
        <Route path="rdos" element={<Modulo modulo="rdo"><RdoLista /></Modulo>} />
        <Route path="rdos/novo" element={<Modulo modulo="rdo"><RdoForm /></Modulo>} />
        <Route path="rdos/:id" element={<Modulo modulo="rdo"><RdoDetalhe /></Modulo>} />
        <Route path="rdos/:id/editar" element={<Modulo modulo="rdo"><RdoForm /></Modulo>} />
        <Route path="os" element={<Modulo modulo="os"><OsLista /></Modulo>} />
        <Route path="os/nova" element={<Modulo modulo="os"><OsForm /></Modulo>} />
        <Route path="os/:id" element={<Modulo modulo="os"><OsDetalhe /></Modulo>} />
        <Route path="os/:id/editar" element={<Modulo modulo="os"><OsForm /></Modulo>} />
        <Route path="atividades" element={<Modulo modulo="atividades"><AtividadesPagina /></Modulo>} />
        <Route path="atividades/nova" element={<Modulo modulo="atividades"><AtividadeForm /></Modulo>} />
        <Route path="atividades/:id" element={<Modulo modulo="atividades"><AtividadeDetalhe /></Modulo>} />
        <Route path="atividades/:id/editar" element={<Modulo modulo="atividades"><AtividadeForm /></Modulo>} />
        <Route path="ocorrencias" element={<Modulo modulo="ocorrencias"><OcorrenciasPagina /></Modulo>} />
        <Route path="ocorrencias/nova" element={<Modulo modulo="ocorrencias"><OcorrenciaForm /></Modulo>} />
        <Route path="ocorrencias/:id" element={<Modulo modulo="ocorrencias"><OcorrenciaDetalhe /></Modulo>} />
        <Route path="ocorrencias/:id/editar" element={<Modulo modulo="ocorrencias"><OcorrenciaForm /></Modulo>} />
        <Route path="galeria" element={<Modulo modulo="galeria"><GaleriaPagina /></Modulo>} />
        <Route path="documentos" element={<Modulo modulo="documentos"><DocumentosPagina /></Modulo>} />
        <Route path="planejamento" element={<Modulo modulo="planejamento"><PlanejamentoPagina /></Modulo>} />
        <Route path="equipes" element={<Modulo modulo="equipes"><EquipesPagina /></Modulo>} />
        <Route path="jornada" element={<Modulo modulo="jornada"><JornadaPagina /></Modulo>} />
        <Route path="calendario" element={<Modulo modulo="calendario"><CalendarioPagina /></Modulo>} />
        <Route path="fornecedores" element={<Modulo modulo="fornecedores"><FornecedoresPagina /></Modulo>} />
        <Route path="equipamentos" element={<Modulo modulo="equipamentos"><EquipamentosPagina /></Modulo>} />
        <Route path="estoque" element={<Modulo modulo="estoque"><EstoquePagina /></Modulo>} />
        <Route path="solicitacoes" element={<Modulo modulo="solicitacoes"><SolicitacoesPagina /></Modulo>} />
        <Route path="compras" element={<Modulo modulo="compras"><ComprasPagina /></Modulo>} />
        <Route path="medicoes" element={<Modulo modulo="medicoes"><MedicoesPagina /></Modulo>} />
        <Route path="financeiro" element={<Modulo modulo="financeiro"><FinanceiroPagina /></Modulo>} />
        <Route path="seguranca" element={<Modulo modulo="seguranca"><SegurancaPagina /></Modulo>} />
        <Route path="qualidade" element={<Modulo modulo="qualidade"><QualidadePagina /></Modulo>} />
        <Route path="formularios" element={<Modulo modulo="formularios"><FormulariosPagina /></Modulo>} />
        <Route path="assistente" element={<Modulo modulo="relatorios"><AssistentePagina /></Modulo>} />
        <Route path="notificacoes" element={<Modulo modulo="notificacoes"><NotificacoesPagina /></Modulo>} />
        <Route path="envios" element={<EnviosPagina />} />
        <Route path="meu-dia" element={<MeuDia />} />
        <Route path="clientes" element={<Modulo modulo="clientes"><ClientesLista /></Modulo>} />
        <Route path="clientes/novo" element={<Modulo modulo="clientes"><ClienteForm /></Modulo>} />
        <Route path="clientes/:id" element={<ClienteDetalhe />} />
        <Route path="clientes/:id/editar" element={<Modulo modulo="clientes"><ClienteForm /></Modulo>} />
        <Route path="usuarios" element={<Modulo modulo="usuarios"><Usuarios /></Modulo>} />
        <Route path="auditoria" element={<Modulo modulo="auditoria"><Auditoria /></Modulo>} />
        <Route path="configuracoes" element={<Modulo modulo="configuracoes"><Configuracoes /></Modulo>} />
        <Route path="*" element={<Vazio titulo="Página não encontrada" />} />
      </Route>
    </Routes>
  )
}

// no HTML de teste aberto direto do computador as rotas usam "#/";
// dentro de um quadro (página hospedada) a navegação fica só na memória
const emQuadro = (() => { try { return window.self !== window.top } catch { return true } })()
const BASE_ROTAS = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'
const Roteador = MODO_LOCAL ? (emQuadro ? MemoryRouter : HashRouter) : BrowserRouter
const AvisoModoLocal = MODO_LOCAL ? lazy(() => import('modo-local:aviso')) : null

export default function App() {
  return (
    <Roteador basename={MODO_LOCAL ? undefined : BASE_ROTAS}>
      <AuthProvider>
        <Suspense fallback={<Carregando />}>
          <Rotas />
        </Suspense>
      </AuthProvider>
      {AvisoModoLocal && <Suspense fallback={null}><AvisoModoLocal /></Suspense>}
    </Roteador>
  )
}
