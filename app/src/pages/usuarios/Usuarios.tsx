import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Save, UserPlus } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { api, MODO_LOCAL } from '../../lib/api'
import { mensagemErro } from '../../lib/erros'
import type { Membro, Perfil } from '../../lib/types'
import { Alerta, Botao, Cabecalho, Campo, Carregando, Cartao, Entrada, Modal, Selecao, Selo, SemConexao, Vazio } from '../../components/ui'

/** O que cada perfil fixo pode fazer (texto; as regras valem no servidor). */
const RESUMO: Record<string, string> = {
  administrador: 'Tudo: obras, clientes, RDO, fotos, documentos, valores, usuários e configurações.',
  socio: 'Opera todas as obras: cadastra e edita obras e clientes, preenche, revisa, assina e aprova RDO, registra ocorrências, fotos e documentos, vê os valores. Não altera usuários nem configurações.',
  cliente: 'Só as obras do próprio cliente: acompanha andamento, fotos e documentos liberados, e aprova ou devolve o RDO com assinatura. Não altera nada além disso.',
}

interface Form { id?: string; versao?: number; email: string; nome: string; perfil_id: string; cliente_id: string; cargo: string; telefone: string; ativo: boolean }
const VAZIO: Form = { email: '', nome: '', perfil_id: 'socio', cliente_id: '', cargo: '', telefone: '', ativo: true }

export function Usuarios() {
  const { empresa, pode, online, session, db } = useAuth()
  const [dados, setDados] = useState<{ perfis: Perfil[]; membros: Membro[] } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [erroForm, setErroForm] = useState<string | null>(null)
  const clientes = useLiveQuery(() => (db && empresa ? db.clientes.where('empresa_id').equals(empresa.id).filter((c) => !c.arquivado_em).sortBy('nome') : []), [db, empresa?.id]) ?? []
  const podeCriar = pode('usuarios', 'criar')
  const podeEditar = pode('usuarios', 'editar')

  const carregar = useCallback(async () => {
    if (!empresa) return
    try { setDados(await api('usuarios.listar', { empresa_id: empresa.id })); setErro(null) } catch (e) { setErro(mensagemErro(e)) }
  }, [empresa])
  useEffect(() => { if (online) carregar() }, [online, carregar])

  if (!online) return <><Cabecalho titulo="Usuários e acessos" /><SemConexao texto="O controle de usuários precisa de internet." /></>

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!form || !empresa) return
    setErroForm(null); setSalvando(true)
    try {
      await api('usuarios.salvar', {
        empresa_id: empresa.id, id: form.id, versao: form.versao, email: form.email, nome: form.nome, perfil_id: form.perfil_id,
        cliente_id: form.perfil_id === 'cliente' ? form.cliente_id || null : null, cargo: form.cargo || null, telefone: form.telefone || null, ativo: form.ativo,
      })
      setForm(null); await carregar()
    } catch (err) { setErroForm(mensagemErro(err)) } finally { setSalvando(false) }
  }

  const nomePerfil = (id: string) => dados?.perfis.find((p) => p.id === id)?.nome ?? id
  const nomeCliente = (id: string | null) => clientes.find((c) => c.id === id)?.nome ?? null
  const ehEu = form?.id && dados?.membros.find((m) => m.id === form.id)?.user_id === session?.user.id

  return (
    <div>
      <Cabecalho titulo="Usuários e acessos"
        subtitulo="Libere o acesso pelo e-mail da conta Google de cada pessoa. Vale assim que você salva."
        acoes={podeCriar ? <Botao icone={<UserPlus className="size-4" />} onClick={() => { setErroForm(null); setForm({ ...VAZIO }) }}>Novo usuário</Botao> : undefined} />
      {MODO_LOCAL && <div className="mb-3"><Alerta tipo="info">Na versão de teste, para entrar como a pessoa cadastrada, saia e entre com o e-mail dela.</Alerta></div>}
      {!podeCriar && <div className="mb-3"><Alerta tipo="info">Somente o administrador cadastra e altera usuários.</Alerta></div>}
      {erro && <Alerta tipo="erro">{erro}</Alerta>}
      {!dados && !erro && <Carregando />}
      {dados && (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          {dados.membros.length === 0 ? <Vazio titulo="Nenhum usuário" /> : (
            <ul className="divide-y divide-borda rounded-xl border border-borda bg-superficie">
              {dados.membros.map((m) => (
                <li key={m.id} className="flex min-h-14 flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium">{m.nome} {m.user_id === session?.user.id && <span className="text-xs text-suave">(você)</span>}</p>
                    <p className="truncate text-xs text-suave">{m.email}{m.cliente_id ? ` · ${nomeCliente(m.cliente_id) ?? 'cliente'}` : ''}{m.cargo ? ` · ${m.cargo}` : ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Selo className={m.perfil_id === 'administrador' ? 'bg-amber-100 text-amber-900' : m.perfil_id === 'cliente' ? 'bg-sky-100 text-sky-900' : 'bg-stone-200 text-stone-800'}>{nomePerfil(m.perfil_id)}</Selo>
                    {!m.ativo && <Selo className="bg-rose-100 text-rose-800">Desativado</Selo>}
                    {podeEditar && <button type="button" className="rounded p-2 text-suave hover:bg-superficie-2" aria-label={`Editar ${m.nome}`}
                      onClick={() => { setErroForm(null); setForm({ id: m.id, versao: m.versao, email: m.email, nome: m.nome, perfil_id: m.perfil_id, cliente_id: m.cliente_id ?? '', cargo: m.cargo ?? '', telefone: m.telefone ?? '', ativo: m.ativo }) }}>
                      <Pencil className="size-4" /></button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Cartao titulo="Perfis">
            <ul className="grid gap-3 text-sm">
              {dados.perfis.map((p) => <li key={p.id}><p className="font-semibold">{p.nome}</p><p className="text-suave">{RESUMO[p.id] ?? p.descricao}</p></li>)}
            </ul>
            <p className="mt-3 text-xs text-suave">Ninguém é apagado: para retirar o acesso, desative o usuário. O histórico continua na auditoria.</p>
          </Cartao>
        </div>
      )}

      <Modal aberto={!!form} aoFechar={() => setForm(null)} titulo={form?.id ? 'Editar usuário' : 'Novo usuário'}
        rodape={<><Botao variante="secundario" onClick={() => setForm(null)}>Cancelar</Botao><Botao type="submit" form="form-usuario" carregando={salvando} icone={<Save className="size-4" />}>Salvar</Botao></>}>
        {form && (
          <form id="form-usuario" onSubmit={salvar} className="grid gap-3">
            {erroForm && <Alerta tipo="erro">{erroForm}</Alerta>}
            <Campo rotulo="E-mail da conta Google" obrigatorio ajuda={form.id ? 'O e-mail não muda. Para outro e-mail, cadastre um novo usuário.' : 'Precisa ser o mesmo e-mail que a pessoa usa para entrar no Google.'}>
              {(i) => <Entrada id={i} type="email" required disabled={!!form.id} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />}</Campo>
            <Campo rotulo="Nome" obrigatorio>{(i) => <Entrada id={i} required minLength={2} value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />}</Campo>
            <Campo rotulo="Perfil" obrigatorio ajuda={RESUMO[form.perfil_id]}>
              {(i) => <Selecao id={i} value={form.perfil_id} disabled={!!ehEu} onChange={(e) => setForm({ ...form, perfil_id: e.target.value })}>
                {dados?.perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </Selecao>}</Campo>
            {form.perfil_id === 'cliente' && (
              <Campo rotulo="Cliente" obrigatorio ajuda="A pessoa verá somente as obras deste cliente.">
                {(i) => <Selecao id={i} required value={form.cliente_id} onChange={(e) => setForm({ ...form, cliente_id: e.target.value })}>
                  <option value="">Selecione…</option>
                  {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </Selecao>}</Campo>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Cargo">{(i) => <Entrada id={i} value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })} />}</Campo>
              <Campo rotulo="Telefone">{(i) => <Entrada id={i} value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} />}</Campo>
            </div>
            {form.id && !ehEu && (
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--cor-primaria)]" checked={form.ativo} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} />
                Acesso ativo (desmarque para bloquear a entrada desta pessoa)</label>
            )}
            {ehEu && <p className="text-xs text-suave">Você não pode mudar o próprio perfil nem se desativar.</p>}
          </form>
        )}
      </Modal>
    </div>
  )
}
