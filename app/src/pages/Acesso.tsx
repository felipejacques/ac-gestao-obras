import logoCompleto from '../assets/logo-completo.webp'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogIn, LogOut } from 'lucide-react'
import { entrar, GOOGLE_CLIENT_ID, MODO_LOCAL } from '../lib/api'
import { mensagemErro } from '../lib/erros'
import { useAuth } from '../auth/AuthProvider'
import { Alerta, Botao, Campo, Entrada } from '../components/ui'

function TelaAcesso({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: ReactNode }) {
  return (
    <div className="grid min-h-full md:grid-cols-2">
      <div className="hidden flex-col items-center justify-center bg-[#1F1F1F] p-10 md:flex">
        <img src={logoCompleto} alt="Araújo & Cézar Construções" className="w-full max-w-md" />
        <p className="mt-8 max-w-sm text-center text-sm text-stone-400">Diário de obras e gestão operacional: campo e escritório no mesmo lugar, inclusive sem internet.</p>
      </div>
      <div className="flex items-center justify-center p-5">
        <div className="w-full max-w-sm">
          <img src={logoCompleto} alt="" className="mx-auto mb-6 w-56 rounded-xl md:hidden" />
          <h1 className="text-2xl font-bold">{titulo}</h1>
          {subtitulo && <p className="mt-1 text-sm text-suave">{subtitulo}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  )
}

interface GoogleId {
  accounts: { id: {
    initialize(o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string; auto_select?: boolean; cancel_on_tap_outside?: boolean }): void
    renderButton(el: HTMLElement, o: Record<string, unknown>): void
    disableAutoSelect(): void
  } }
}
declare global { interface Window { google?: GoogleId } }

let carregandoGis: Promise<void> | null = null
function carregarGoogle(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  if (!carregandoGis) carregandoGis = new Promise((ok, falha) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => ok()
    s.onerror = () => { carregandoGis = null; falha(new Error('Failed to fetch')) }
    document.head.appendChild(s)
  })
  return carregandoGis
}

export function Entrar() {
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [semGoogle, setSemGoogle] = useState(false)
  const botao = useRef<HTMLDivElement>(null)
  const nav = useNavigate()
  const { recarregarSessao } = useAuth()

  async function concluir(idToken: string) {
    setErro(null); setCarregando(true)
    try { await entrar(idToken); await recarregarSessao(); nav('/') } catch (e) { setErro(mensagemErro(e)) } finally { setCarregando(false) }
  }

  useEffect(() => {
    if (MODO_LOCAL) return
    let vivo = true
    carregarGoogle().then(() => {
      if (!vivo || !botao.current || !window.google) return
      window.google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r) => concluir(r.credential), ux_mode: 'popup', cancel_on_tap_outside: true })
      window.google.accounts.id.renderButton(botao.current, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', locale: 'pt-BR', width: Math.min(360, botao.current.clientWidth || 320) })
    }).catch(() => vivo && setSemGoogle(true))
    return () => { vivo = false }
  }, []) // eslint-disable-line

  return (
    <TelaAcesso titulo="Entrar" subtitulo={MODO_LOCAL ? 'Versão de teste: entre com um e-mail qualquer, sem senha.' : 'Use a sua conta Google. O acesso é liberado pelo administrador.'}>
      <div className="grid gap-4">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        {MODO_LOCAL ? <EntrarTeste aoEntrar={concluir} carregando={carregando} /> : (
          <>
            {semGoogle && <Alerta tipo="aviso">Não foi possível carregar o login do Google. Confira a internet e recarregue a página.</Alerta>}
            <div ref={botao} className="flex min-h-11 justify-center" aria-busy={carregando} />
            {carregando && <p className="text-center text-sm text-suave">Conferindo seu acesso…</p>}
            <p className="text-xs text-suave">O aplicativo não guarda senha: quem confirma sua identidade é o Google. Se aparecer “sem acesso”, peça ao administrador para cadastrar o seu e-mail em Usuários.</p>
          </>
        )}
      </div>
    </TelaAcesso>
  )
}

function EntrarTeste({ aoEntrar, carregando }: { aoEntrar: (t: string) => void; carregando: boolean }) {
  const [email, setEmail] = useState('')
  const [nome, setNome] = useState('')
  function enviar(e: FormEvent) {
    e.preventDefault()
    aoEntrar(`teste:${email.trim().toLowerCase()}:${nome.trim().replace(/:/g, ' ')}`)
  }
  return (
    <form onSubmit={enviar} className="grid gap-4">
      <Alerta tipo="info">No aplicativo publicado este passo é o botão “Fazer login com o Google”. O primeiro e-mail usado aqui vira o administrador.</Alerta>
      <Campo rotulo="E-mail">{(id) => <Entrada id={id} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Campo>
      <Campo rotulo="Seu nome">{(id) => <Entrada id={id} autoComplete="name" value={nome} onChange={(e) => setNome(e.target.value)} />}</Campo>
      <Botao type="submit" carregando={carregando} icone={<LogIn className="size-4" />} className="w-full">Entrar</Botao>
    </form>
  )
}

/** Sessão válida mas sem empresa ativa (acesso retirado enquanto a tela estava aberta). */
export function PrimeiroAcesso() {
  const { session, recarregarSessao, sair } = useAuth()
  return (
    <TelaAcesso titulo="Sem acesso" subtitulo={`Conectado como ${session?.user.email}`}>
      <Alerta tipo="aviso">Seu e-mail não está liberado ou o acesso foi desativado. Peça ao administrador para conferir o seu cadastro em Usuários.</Alerta>
      <Botao variante="secundario" className="mt-3 w-full" onClick={() => recarregarSessao()}>Verificar novamente</Botao>
      <Botao variante="fantasma" className="mt-2 w-full" icone={<LogOut className="size-4" />} onClick={() => sair()}>Sair</Botao>
    </TelaAcesso>
  )
}

export function ConfiguracaoAusente() {
  return (
    <TelaAcesso titulo="Configuração necessária">
      <Alerta tipo="aviso">
        O aplicativo ainda não está ligado ao servidor. Informe <code>VITE_API_URL</code> (endereço /exec do Apps Script) e
        <code> VITE_GOOGLE_CLIENT_ID</code> no arquivo <code>.env.production</code>, conforme <strong>docs/INSTALACAO.md</strong>.
      </Alerta>
    </TelaAcesso>
  )
}
