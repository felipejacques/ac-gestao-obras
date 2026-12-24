import logoCompleto from '../assets/logo-completo.webp'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Building2, Mail, LogOut } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { mensagemErro } from '../lib/erros'
import { cnpjValido } from '../lib/documentos'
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

export function Entrar() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)
  const nav = useNavigate()
  async function enviar(e: FormEvent) {
    e.preventDefault(); setErro(null); setCarregando(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha })
    setCarregando(false)
    if (error) setErro(mensagemErro(error)); else nav('/')
  }
  return (
    <TelaAcesso titulo="Entrar" subtitulo="Acesse com seu e-mail e senha.">
      <form onSubmit={enviar} className="grid gap-4">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <Campo rotulo="E-mail">{(id) => <Entrada id={id} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Campo>
        <Campo rotulo="Senha">{(id) => <Entrada id={id} type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />}</Campo>
        <Botao type="submit" carregando={carregando} className="w-full">Entrar</Botao>
        <div className="flex justify-between text-sm">
          <Link to="/recuperar-senha" className="text-destaque hover:underline">Esqueci minha senha</Link>
          <Link to="/cadastro" className="text-destaque hover:underline">Criar conta</Link>
        </div>
      </form>
    </TelaAcesso>
  )
}

export function Cadastro() {
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [senha2, setSenha2] = useState('')
  const [aceite, setAceite] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const nav = useNavigate()
  async function enviar(e: FormEvent) {
    e.preventDefault(); setErro(null)
    if (senha.length < 8) return setErro('A senha deve ter pelo menos 8 caracteres.')
    if (senha !== senha2) return setErro('As senhas não conferem.')
    if (!aceite) return setErro('É necessário concordar com o tratamento dos dados para criar a conta.')
    setCarregando(true)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(), password: senha,
      options: { data: { nome: nome.trim(), consentimento_lgpd: new Date().toISOString() }, emailRedirectTo: `${location.origin}${import.meta.env.BASE_URL}` },
    })
    setCarregando(false)
    if (error) return setErro(mensagemErro(error))
    if (data.session) nav('/'); else setOk(true)
  }
  if (ok) return (
    <TelaAcesso titulo="Confirme seu e-mail">
      <Alerta tipo="sucesso">Enviamos um link de confirmação para <strong>{email}</strong>. Depois de confirmar, volte e entre com sua senha.</Alerta>
      <Link to="/entrar" className="mt-4 inline-block text-sm text-destaque hover:underline">Ir para o login</Link>
    </TelaAcesso>
  )
  return (
    <TelaAcesso titulo="Criar conta" subtitulo="Se você recebeu um convite, use o mesmo e-mail do convite.">
      <form onSubmit={enviar} className="grid gap-4">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <Campo rotulo="Nome completo" obrigatorio>{(id) => <Entrada id={id} required autoComplete="name" value={nome} onChange={(e) => setNome(e.target.value)} />}</Campo>
        <Campo rotulo="E-mail" obrigatorio>{(id) => <Entrada id={id} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}</Campo>
        <Campo rotulo="Senha" obrigatorio ajuda="Mínimo de 8 caracteres.">{(id) => <Entrada id={id} type="password" required autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} />}</Campo>
        <Campo rotulo="Confirme a senha" obrigatorio>{(id) => <Entrada id={id} type="password" required autoComplete="new-password" value={senha2} onChange={(e) => setSenha2(e.target.value)} />}</Campo>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1 size-4 accent-[var(--cor-primaria)]" checked={aceite} onChange={(e) => setAceite(e.target.checked)} />
          <span>Concordo com o tratamento dos meus dados pessoais (nome, e-mail) para acesso ao sistema, conforme a LGPD.</span>
        </label>
        <Botao type="submit" carregando={carregando} className="w-full">Criar conta</Botao>
        <p className="text-center text-sm">Já tem conta? <Link to="/entrar" className="text-destaque hover:underline">Entrar</Link></p>
      </form>
    </TelaAcesso>
  )
}

export function RecuperarSenha() {
  const [email, setEmail] = useState('')
  const [ok, setOk] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)
  async function enviar(e: FormEvent) {
    e.preventDefault(); setErro(null); setCarregando(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}${import.meta.env.BASE_URL}redefinir-senha` })
    setCarregando(false)
    if (error) setErro(mensagemErro(error)); else setOk(true)
  }
  return (
    <TelaAcesso titulo="Recuperar senha" subtitulo="Enviaremos um link para você criar uma nova senha.">
      {ok ? <Alerta tipo="sucesso">Se houver uma conta com este e-mail, o link foi enviado. Verifique sua caixa de entrada.</Alerta> : (
        <form onSubmit={enviar} className="grid gap-4">
          {erro && <Alerta tipo="erro">{erro}</Alerta>}
          <Campo rotulo="E-mail">{(id) => <Entrada id={id} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Campo>
          <Botao type="submit" carregando={carregando} className="w-full" icone={<Mail className="size-4" />}>Enviar link</Botao>
        </form>
      )}
      <Link to="/entrar" className="mt-4 inline-block text-sm text-destaque hover:underline">Voltar ao login</Link>
    </TelaAcesso>
  )
}

export function RedefinirSenha() {
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)
  const nav = useNavigate()
  async function enviar(e: FormEvent) {
    e.preventDefault(); setErro(null)
    if (senha.length < 8) return setErro('A senha deve ter pelo menos 8 caracteres.')
    setCarregando(true)
    const { error } = await supabase.auth.updateUser({ password: senha })
    setCarregando(false)
    if (error) setErro(mensagemErro(error)); else nav('/')
  }
  return (
    <TelaAcesso titulo="Nova senha">
      <form onSubmit={enviar} className="grid gap-4">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <Campo rotulo="Nova senha" ajuda="Mínimo de 8 caracteres.">{(id) => <Entrada id={id} type="password" required autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} />}</Campo>
        <Botao type="submit" carregando={carregando} className="w-full">Salvar nova senha</Botao>
      </form>
    </TelaAcesso>
  )
}

/** Usuário autenticado sem empresa: cria a empresa ou aguarda convite. */
export function PrimeiroAcesso() {
  const { session, recarregarSessao, sair } = useAuth()
  const [razao, setRazao] = useState('')
  const [fantasia, setFantasia] = useState('')
  const [cnpj, setCnpj] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)
  async function criar(e: FormEvent) {
    e.preventDefault(); setErro(null)
    if (cnpj && !cnpjValido(cnpj)) return setErro('CNPJ inválido.')
    setCarregando(true)
    const { error } = await supabase.rpc('fn_criar_empresa', {
      p_razao_social: razao.trim(), p_nome_fantasia: fantasia.trim() || null, p_cnpj: cnpj || null,
      p_nome_usuario: (session?.user.user_metadata?.nome as string) ?? null, p_demonstracao: false,
    })
    if (error) { setCarregando(false); return setErro(mensagemErro(error)) }
    await recarregarSessao()
    setCarregando(false)
  }
  return (
    <TelaAcesso titulo="Primeiro acesso" subtitulo={`Conectado como ${session?.user.email}`}>
      <Alerta tipo="info">Se você foi convidado por uma empresa, peça ao administrador para conferir o e-mail do convite e clique em <strong>Verificar convites</strong>.</Alerta>
      <Botao variante="secundario" className="mt-3 w-full" onClick={() => recarregarSessao()}>Verificar convites</Botao>
      <div className="my-6 flex items-center gap-3 text-xs text-suave"><span className="h-px flex-1 bg-borda" />ou cadastre sua empresa<span className="h-px flex-1 bg-borda" /></div>
      <form onSubmit={criar} className="grid gap-4">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <Campo rotulo="Razão social" obrigatorio>{(id) => <Entrada id={id} required minLength={2} value={razao} onChange={(e) => setRazao(e.target.value)} />}</Campo>
        <Campo rotulo="Nome fantasia">{(id) => <Entrada id={id} value={fantasia} onChange={(e) => setFantasia(e.target.value)} />}</Campo>
        <Campo rotulo="CNPJ">{(id) => <Entrada id={id} inputMode="numeric" value={cnpj} onChange={(e) => setCnpj(e.target.value)} placeholder="00.000.000/0000-00" />}</Campo>
        <Botao type="submit" carregando={carregando} icone={<Building2 className="size-4" />}>Criar empresa</Botao>
        <p className="text-xs text-suave">Você será o Administrador geral. Os 12 perfis padrão e as categorias de obra são criados automaticamente.</p>
      </form>
      <Botao variante="fantasma" className="mt-4 w-full" icone={<LogOut className="size-4" />} onClick={() => sair()}>Sair</Botao>
    </TelaAcesso>
  )
}

export function ConfiguracaoAusente() {
  return (
    <TelaAcesso titulo="Configuração necessária">
      <Alerta tipo="aviso">
        O aplicativo ainda não está conectado a um banco de dados. Crie o arquivo <code>.env.local</code> com
        <code> VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code>, conforme <strong>docs/INSTALACAO.md</strong>.
      </Alerta>
    </TelaAcesso>
  )
}
