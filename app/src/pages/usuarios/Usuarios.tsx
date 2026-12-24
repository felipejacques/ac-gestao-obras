import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Copy, Plus, Save, ShieldCheck, Trash2, UserPlus, Ban } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { MODO_LOCAL, supabase } from '../../lib/supabase'
import { mensagemErro } from '../../lib/erros'
import { ACOES, type Acao } from '../../lib/permissoes'
import { data } from '../../lib/format'
import type { Convite, Membro, Perfil } from '../../lib/types'
import { Abas, Alerta, Botao, Cabecalho, Campo, Carregando, Entrada, Modal, Selecao, Selo, SemConexao, Vazio } from '../../components/ui'

interface Modulo { codigo: string; nome: string; ordem: number; fase: number }
type Matriz = Set<string>
const k = (m: string, a: string) => `${m}:${a}`

function useModulos() {
  const [mods, setMods] = useState<Modulo[]>([])
  useEffect(() => { supabase.from('modulos').select('*').order('ordem').then(({ data: d }) => setMods((d ?? []) as Modulo[])) }, [])
  return mods
}

function TabelaMatriz({ modulos, valor, aoAlternar, bloqueado, excecoes }: {
  modulos: Modulo[]; valor: (m: string, a: Acao) => boolean | null; aoAlternar?: (m: string, a: Acao) => void; bloqueado?: boolean; excecoes?: boolean
}) {
  return (
    <div className="max-h-[60vh] overflow-auto rounded-lg border border-borda">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-superficie-2">
          <tr><th className="p-2 text-left font-medium">Módulo</th>{ACOES.map((a) => <th key={a.codigo} className="p-2 font-medium" title={a.nome}>{a.nome}</th>)}</tr>
        </thead>
        <tbody>
          {modulos.map((m) => (
            <tr key={m.codigo} className="border-t border-borda">
              <td className="p-2">{m.nome}{m.fase > 1 && <span className="ml-1 text-[10px] text-suave">(fase {m.fase})</span>}</td>
              {ACOES.map((a) => {
                const v = valor(m.codigo, a.codigo)
                return (
                  <td key={a.codigo} className="p-1 text-center">
                    {excecoes ? (
                      <button type="button" disabled={bloqueado} onClick={() => aoAlternar?.(m.codigo, a.codigo)}
                        className={`h-7 w-9 rounded text-[11px] font-semibold ${v === true ? 'bg-emerald-600 text-white' : v === false ? 'bg-rose-600 text-white' : 'bg-superficie-2 text-suave'}`}
                        aria-label={`${m.nome} — ${a.nome}: ${v === true ? 'concedido' : v === false ? 'negado' : 'conforme perfil'}`}>
                        {v === true ? 'Sim' : v === false ? 'Não' : 'Perfil'}
                      </button>
                    ) : (
                      <input type="checkbox" className="size-4 accent-[var(--cor-primaria)]" disabled={bloqueado} checked={!!v} onChange={() => aoAlternar?.(m.codigo, a.codigo)}
                        aria-label={`${m.nome} — ${a.nome}`} />
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function AbaUsuarios({ perfis, modulos }: { perfis: Perfil[]; modulos: Modulo[] }) {
  const { empresa, pode, session, db } = useAuth()
  const [membros, setMembros] = useState<Membro[] | null>(null)
  const [editar, setEditar] = useState<Membro | null>(null)
  const [excecoes, setExcecoes] = useState<Map<string, boolean>>(new Map())
  const [excOrig, setExcOrig] = useState<Map<string, boolean>>(new Map())
  const [perfilPerms, setPerfilPerms] = useState<Matriz>(new Set())
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const clientes = useLiveQuery(() => (db && empresa ? db.clientes.where('empresa_id').equals(empresa.id).sortBy('nome') : []), [db, empresa?.id]) ?? []

  const carregar = useCallback(async () => {
    if (!empresa) return
    const { data: d, error } = await supabase.from('membros').select('*, perfis(*)').eq('empresa_id', empresa.id).order('nome')
    if (error) setErro(mensagemErro(error)); else setMembros(d as Membro[])
  }, [empresa])
  useEffect(() => { carregar() }, [carregar])

  async function abrir(m: Membro) {
    setErro(null); setEditar({ ...m })
    const [{ data: ex }, { data: pp }] = await Promise.all([
      supabase.from('membro_permissoes').select('*').eq('membro_id', m.id),
      supabase.from('perfil_permissoes').select('modulo, acao').eq('perfil_id', m.perfil_id),
    ])
    const mapa = new Map((ex ?? []).map((e) => [k(e.modulo, e.acao), e.permitido as boolean]))
    setExcecoes(mapa); setExcOrig(new Map(mapa))
    setPerfilPerms(new Set((pp ?? []).map((p) => k(p.modulo, p.acao))))
  }

  async function salvar() {
    if (!editar || !empresa) return
    setSalvando(true); setErro(null)
    const perfil = perfis.find((p) => p.id === editar.perfil_id)
    const { error } = await supabase.from('membros').update({
      perfil_id: editar.perfil_id, cargo: editar.cargo, telefone: editar.telefone, nome: editar.nome, ativo: editar.ativo,
      cliente_id: perfil?.tipo === 'cliente' ? editar.cliente_id : null,
    }).eq('id', editar.id).eq('versao', editar.versao)
    if (error) { setSalvando(false); return setErro(mensagemErro(error)) }
    // exceções individuais
    const remover = [...excOrig.keys()].filter((x) => !excecoes.has(x))
    const gravar = [...excecoes.entries()].filter(([x, v]) => excOrig.get(x) !== v)
    for (const x of remover) {
      const [modulo, acao] = x.split(':')
      const { error: e } = await supabase.from('membro_permissoes').delete().eq('membro_id', editar.id).eq('modulo', modulo).eq('acao', acao)
      if (e) { setSalvando(false); return setErro(mensagemErro(e)) }
    }
    if (gravar.length) {
      const { error: e } = await supabase.from('membro_permissoes').upsert(gravar.map(([x, v]) => {
        const [modulo, acao] = x.split(':'); return { membro_id: editar.id, empresa_id: empresa.id, modulo, acao, permitido: v }
      }))
      if (e) { setSalvando(false); return setErro(mensagemErro(e)) }
    }
    setSalvando(false); setEditar(null); carregar()
  }

  if (!membros) return erro ? <Alerta tipo="erro">{erro}</Alerta> : <Carregando />
  const perfilEdit = perfis.find((p) => p.id === editar?.perfil_id)
  const ehEu = editar?.user_id === session?.user.id
  return (
    <>
      {erro && !editar && <Alerta tipo="erro">{erro}</Alerta>}
      <div className="overflow-x-auto rounded-xl border border-borda bg-superficie">
        <table className="w-full text-sm">
          <thead className="bg-superficie-2 text-left text-xs uppercase text-suave"><tr><th className="p-2.5">Nome</th><th className="p-2.5">E-mail</th><th className="p-2.5">Perfil</th><th className="p-2.5">Situação</th></tr></thead>
          <tbody>
            {membros.map((m) => (
              <tr key={m.id} className={`border-t border-borda ${pode('usuarios', 'editar') ? 'cursor-pointer hover:bg-superficie-2' : ''}`} onClick={() => pode('usuarios', 'editar') && abrir(m)}>
                <td className="p-2.5 font-medium">{m.nome}<span className="block text-xs font-normal text-suave">{m.cargo}</span></td>
                <td className="p-2.5">{m.email}</td>
                <td className="p-2.5">{m.perfis?.nome}</td>
                <td className="p-2.5">{m.ativo ? <Selo className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">Ativo</Selo> : <Selo className="bg-stone-200 text-stone-700">Inativo</Selo>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal aberto={!!editar} aoFechar={() => setEditar(null)} titulo={`Usuário: ${editar?.nome ?? ''}`}
        rodape={<><Botao variante="secundario" onClick={() => setEditar(null)}>Cancelar</Botao><Botao carregando={salvando} onClick={salvar} icone={<Save className="size-4" />}>Salvar</Botao></>}>
        {editar && (
          <div className="grid gap-3">
            {erro && <Alerta tipo="erro">{erro}</Alerta>}
            {ehEu && <Alerta tipo="info">Por segurança, você não pode alterar o próprio perfil, a própria situação nem as próprias permissões.</Alerta>}
            <Campo rotulo="Nome">{(i) => <Entrada id={i} value={editar.nome} onChange={(e) => setEditar({ ...editar, nome: e.target.value })} />}</Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Cargo">{(i) => <Entrada id={i} value={editar.cargo ?? ''} onChange={(e) => setEditar({ ...editar, cargo: e.target.value || null })} />}</Campo>
              <Campo rotulo="Telefone">{(i) => <Entrada id={i} value={editar.telefone ?? ''} onChange={(e) => setEditar({ ...editar, telefone: e.target.value || null })} />}</Campo>
              <Campo rotulo="Perfil">{(i) => (
                <Selecao id={i} disabled={ehEu} value={editar.perfil_id} onChange={(e) => setEditar({ ...editar, perfil_id: e.target.value })}>
                  {perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </Selecao>)}</Campo>
              <Campo rotulo="Situação">{(i) => (
                <Selecao id={i} disabled={ehEu} value={editar.ativo ? '1' : '0'} onChange={(e) => setEditar({ ...editar, ativo: e.target.value === '1' })}>
                  <option value="1">Ativo</option><option value="0">Inativo (sem acesso)</option>
                </Selecao>)}</Campo>
              {perfilEdit?.tipo === 'cliente' && <Campo rotulo="Cliente vinculado" className="sm:col-span-2">{(i) => (
                <Selecao id={i} value={editar.cliente_id ?? ''} onChange={(e) => setEditar({ ...editar, cliente_id: e.target.value || null })}>
                  <option value="">Selecione…</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </Selecao>)}</Campo>}
            </div>
            {!perfilEdit?.administrador && editar.perfil_id === membros.find((m) => m.id === editar.id)?.perfil_id && (
              <>
                <p className="mt-2 text-sm font-semibold">Permissões individuais</p>
                <p className="text-xs text-suave">Clique para alternar: <strong>Perfil</strong> (segue o perfil) → <strong>Sim</strong> (concede) → <strong>Não</strong> (nega). Exceções valem só para esta pessoa.</p>
                <TabelaMatriz modulos={modulos} excecoes bloqueado={ehEu}
                  valor={(m, a) => (excecoes.has(k(m, a)) ? excecoes.get(k(m, a))! : null)}
                  aoAlternar={(m, a) => {
                    const n = new Map(excecoes); const atual = n.get(k(m, a))
                    if (atual === undefined) n.set(k(m, a), !perfilPerms.has(k(m, a))); else if (atual === !perfilPerms.has(k(m, a))) n.set(k(m, a), !atual); else n.delete(k(m, a))
                    setExcecoes(n)
                  }} />
              </>
            )}
          </div>
        )}
      </Modal>
    </>
  )
}

function AbaConvites({ perfis }: { perfis: Perfil[] }) {
  const { empresa, pode, db } = useAuth()
  const [lista, setLista] = useState<Convite[] | null>(null)
  const [novo, setNovo] = useState(false)
  const [form, setForm] = useState({ nome: '', email: '', cargo: '', perfil_id: '', cliente_id: '' })
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const clientes = useLiveQuery(() => (db && empresa ? db.clientes.where('empresa_id').equals(empresa.id).sortBy('nome') : []), [db, empresa?.id]) ?? []
  const carregar = useCallback(async () => {
    if (!empresa) return
    const { data: d, error } = await supabase.from('convites').select('*').eq('empresa_id', empresa.id).order('criado_em', { ascending: false })
    if (error) setErro(mensagemErro(error)); else setLista(d as Convite[])
  }, [empresa])
  useEffect(() => { carregar() }, [carregar])
  const perfilSel = perfis.find((p) => p.id === form.perfil_id)
  const link = MODO_LOCAL ? 'a tela "Criar conta" deste arquivo de teste' : `${location.origin}${import.meta.env.BASE_URL}cadastro`

  async function enviar(e: FormEvent) {
    e.preventDefault(); setErro(null)
    if (perfilSel?.tipo === 'cliente' && !form.cliente_id) return setErro('Selecione o cliente deste usuário.')
    const { error } = await supabase.from('convites').insert({
      empresa_id: empresa!.id, nome: form.nome.trim(), email: form.email.trim().toLowerCase(), cargo: form.cargo || null,
      perfil_id: form.perfil_id, cliente_id: perfilSel?.tipo === 'cliente' ? form.cliente_id : null,
    })
    if (error) return setErro(mensagemErro(error))
    setOk(`Convite registrado. Envie este link para ${form.email}: ${link} — a pessoa deve criar a conta com esse mesmo e-mail.`)
    setNovo(false); setForm({ nome: '', email: '', cargo: '', perfil_id: '', cliente_id: '' }); carregar()
  }
  async function revogar(c: Convite) {
    if (!confirm(`Revogar o convite de ${c.email}?`)) return
    const { error } = await supabase.from('convites').update({ revogado_em: new Date().toISOString() }).eq('id', c.id)
    if (error) setErro(mensagemErro(error)); else carregar()
  }
  const situacao = (c: Convite) => c.aceito_em ? 'Aceito' : c.revogado_em ? 'Revogado' : new Date(c.expira_em) < new Date() ? 'Expirado' : 'Pendente'
  if (!lista) return <Carregando />
  return (
    <div className="grid gap-3">
      {ok && <Alerta tipo="sucesso">{ok} <button className="ml-1 inline-flex items-center gap-1 font-semibold underline" onClick={() => navigator.clipboard?.writeText(link)}><Copy className="size-3" />copiar link</button></Alerta>}
      {erro && !novo && <Alerta tipo="erro">{erro}</Alerta>}
      {pode('usuarios', 'criar') && <div><Botao icone={<UserPlus className="size-4" />} onClick={() => { setNovo(true); setErro(null) }}>Convidar usuário</Botao></div>}
      {lista.length === 0 ? <Vazio titulo="Nenhum convite enviado" /> : (
        <ul className="divide-y divide-borda rounded-xl border border-borda bg-superficie">
          {lista.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
              <span><strong>{c.nome}</strong> · {c.email}<span className="block text-xs text-suave">{perfis.find((p) => p.id === c.perfil_id)?.nome} · enviado em {data(c.criado_em)} · válido até {data(c.expira_em)}</span></span>
              <span className="flex items-center gap-2"><Selo className="bg-superficie-2">{situacao(c)}</Selo>
                {situacao(c) === 'Pendente' && pode('usuarios', 'editar') && <Botao variante="fantasma" icone={<Ban className="size-4" />} onClick={() => revogar(c)}>Revogar</Botao>}</span>
            </li>
          ))}
        </ul>
      )}
      <Modal aberto={novo} aoFechar={() => setNovo(false)} titulo="Convidar usuário">
        <form onSubmit={enviar} className="grid gap-3">
          {erro && <Alerta tipo="erro">{erro}</Alerta>}
          <Campo rotulo="Nome" obrigatorio>{(i) => <Entrada id={i} required value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />}</Campo>
          <Campo rotulo="E-mail" obrigatorio>{(i) => <Entrada id={i} type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />}</Campo>
          <Campo rotulo="Cargo">{(i) => <Entrada id={i} value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })} />}</Campo>
          <Campo rotulo="Perfil" obrigatorio>{(i) => (
            <Selecao id={i} required value={form.perfil_id} onChange={(e) => setForm({ ...form, perfil_id: e.target.value })}>
              <option value="">Selecione…</option>{perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </Selecao>)}</Campo>
          {perfilSel?.tipo === 'cliente' && <Campo rotulo="Cliente" obrigatorio>{(i) => (
            <Selecao id={i} value={form.cliente_id} onChange={(e) => setForm({ ...form, cliente_id: e.target.value })}>
              <option value="">Selecione…</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </Selecao>)}</Campo>}
          {perfilSel && <p className="text-xs text-suave">{perfilSel.descricao}{!perfilSel.todas_obras && perfilSel.tipo !== 'cliente' && ' Depois do aceite, vincule a pessoa às obras na aba Equipe de cada obra.'}</p>}
          <div className="flex justify-end gap-2"><Botao type="button" variante="secundario" onClick={() => setNovo(false)}>Cancelar</Botao><Botao type="submit">Registrar convite</Botao></div>
        </form>
      </Modal>
    </div>
  )
}

function AbaPerfis({ perfis, modulos, recarregar }: { perfis: Perfil[]; modulos: Modulo[]; recarregar: () => void }) {
  const { empresa, pode } = useAuth()
  const [sel, setSel] = useState<string>('')
  const [matriz, setMatriz] = useState<Matriz>(new Set())
  const [orig, setOrig] = useState<Matriz>(new Set())
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [novo, setNovo] = useState(false)
  const [todasObras, setTodasObras] = useState(false)
  const [fNovo, setFNovo] = useState({ nome: '', descricao: '', tipo: 'interno', todas_obras: false, copiar: '' })
  const perfil = perfis.find((p) => p.id === sel)
  const podeEditar = pode('usuarios', 'editar') && !perfil?.administrador

  useEffect(() => { if (!sel && perfis[1]) setSel(perfis[1].id) }, [perfis, sel])
  useEffect(() => {
    if (!sel) return
    setOk(false)
    setTodasObras(perfis.find((p) => p.id === sel)?.todas_obras ?? false)
    supabase.from('perfil_permissoes').select('modulo, acao').eq('perfil_id', sel).then(({ data: d }) => {
      const s = new Set((d ?? []).map((p) => k(p.modulo, p.acao))); setMatriz(s); setOrig(new Set(s))
    })
  }, [sel]) // eslint-disable-line

  async function salvar() {
    if (!perfil || !empresa) return
    setSalvando(true); setErro(null)
    const add = [...matriz].filter((x) => !orig.has(x)).map((x) => { const [modulo, acao] = x.split(':'); return { perfil_id: perfil.id, empresa_id: empresa.id, modulo, acao } })
    const rem = [...orig].filter((x) => !matriz.has(x))
    if (add.length) { const { error } = await supabase.from('perfil_permissoes').insert(add); if (error) { setSalvando(false); return setErro(mensagemErro(error)) } }
    for (const x of rem) {
      const [modulo, acao] = x.split(':')
      const { error } = await supabase.from('perfil_permissoes').delete().eq('perfil_id', perfil.id).eq('modulo', modulo).eq('acao', acao)
      if (error) { setSalvando(false); return setErro(mensagemErro(error)) }
    }
    const { error } = await supabase.from('perfis').update({ todas_obras: todasObras }).eq('id', perfil.id)
    if (error) setErro(mensagemErro(error))
    setOrig(new Set(matriz)); setSalvando(false); setOk(true); recarregar()
  }

  async function criar(e: FormEvent) {
    e.preventDefault(); setErro(null)
    const { data: p, error } = await supabase.from('perfis').insert({
      empresa_id: empresa!.id, nome: fNovo.nome.trim(), descricao: fNovo.descricao || null, tipo: fNovo.tipo, todas_obras: fNovo.tipo === 'interno' && fNovo.todas_obras,
    }).select().single()
    if (error) return setErro(mensagemErro(error))
    if (fNovo.copiar) {
      const { data: base } = await supabase.from('perfil_permissoes').select('modulo, acao').eq('perfil_id', fNovo.copiar)
      if (base?.length) await supabase.from('perfil_permissoes').insert(base.map((b) => ({ ...b, perfil_id: p.id, empresa_id: empresa!.id })))
    }
    setNovo(false); recarregar(); setSel(p.id)
  }

  async function excluir() {
    if (!perfil || perfil.sistema) return
    if (!confirm(`Excluir o perfil "${perfil.nome}"? Só é possível se nenhum usuário o utilizar.`)) return
    const { error, count } = await supabase.from('perfis').delete({ count: 'exact' }).eq('id', perfil.id)
    if (error) return setErro(mensagemErro(error))
    if (!count) return setErro('O perfil está em uso e não pode ser excluído.')
    setSel(''); recarregar()
  }

  const alterado = useMemo(() => todasObras !== perfil?.todas_obras || matriz.size !== orig.size || [...matriz].some((x) => !orig.has(x)), [matriz, orig, todasObras, perfil])
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end gap-2">
        <Campo rotulo="Perfil" className="min-w-64">{(i) => (
          <Selecao id={i} value={sel} onChange={(e) => setSel(e.target.value)}>
            {perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}{!p.sistema ? ' (personalizado)' : ''}</option>)}
          </Selecao>)}</Campo>
        {pode('usuarios', 'criar') && <Botao variante="secundario" icone={<Plus className="size-4" />} onClick={() => setNovo(true)}>Novo perfil</Botao>}
        {perfil && !perfil.sistema && pode('usuarios', 'editar') && <Botao variante="fantasma" icone={<Trash2 className="size-4" />} onClick={excluir}>Excluir</Botao>}
      </div>
      {perfil && (
        <>
          <p className="text-sm text-suave">{perfil.descricao} · Tipo: {perfil.tipo === 'interno' ? 'interno' : perfil.tipo === 'cliente' ? 'cliente (vê só as obras do próprio cliente)' : 'colaborador'}</p>
          {perfil.administrador ? <Alerta tipo="info">O Administrador geral tem todas as permissões e não pode ser alterado.</Alerta> : (
            <>
              {perfil.tipo === 'interno' && (
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--cor-primaria)]" disabled={!podeEditar} checked={todasObras}
                  onChange={(e) => { setTodasObras(e.target.checked); setOk(false) }} />
                  Acessa todas as obras da empresa (sem marcar: somente obras em que está na equipe)</label>
              )}
              {erro && <Alerta tipo="erro">{erro}</Alerta>}
              {ok && <Alerta tipo="sucesso">Permissões salvas. Elas valem imediatamente no servidor.</Alerta>}
              <TabelaMatriz modulos={modulos} bloqueado={!podeEditar} valor={(m, a) => matriz.has(k(m, a))}
                aoAlternar={(m, a) => { const n = new Set(matriz); if (n.has(k(m, a))) n.delete(k(m, a)); else n.add(k(m, a)); setMatriz(n); setOk(false) }} />
              {podeEditar && <div className="flex justify-end"><Botao disabled={!alterado} carregando={salvando} onClick={salvar} icone={<Save className="size-4" />}>Salvar permissões</Botao></div>}
            </>
          )}
        </>
      )}
      <Modal aberto={novo} aoFechar={() => setNovo(false)} titulo="Novo perfil">
        <form onSubmit={criar} className="grid gap-3">
          {erro && <Alerta tipo="erro">{erro}</Alerta>}
          <Campo rotulo="Nome" obrigatorio>{(i) => <Entrada id={i} required value={fNovo.nome} onChange={(e) => setFNovo({ ...fNovo, nome: e.target.value })} />}</Campo>
          <Campo rotulo="Descrição">{(i) => <Entrada id={i} value={fNovo.descricao} onChange={(e) => setFNovo({ ...fNovo, descricao: e.target.value })} />}</Campo>
          <Campo rotulo="Tipo">{(i) => (
            <Selecao id={i} value={fNovo.tipo} onChange={(e) => setFNovo({ ...fNovo, tipo: e.target.value })}>
              <option value="interno">Interno</option><option value="colaborador">Colaborador (portal do colaborador)</option><option value="cliente">Cliente (portal do cliente)</option>
            </Selecao>)}</Campo>
          {fNovo.tipo === 'interno' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={fNovo.todas_obras} onChange={(e) => setFNovo({ ...fNovo, todas_obras: e.target.checked })} />Acessa todas as obras</label>}
          <Campo rotulo="Copiar permissões de">{(i) => (
            <Selecao id={i} value={fNovo.copiar} onChange={(e) => setFNovo({ ...fNovo, copiar: e.target.value })}>
              <option value="">Começar sem permissões</option>{perfis.filter((p) => !p.administrador).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </Selecao>)}</Campo>
          <div className="flex justify-end gap-2"><Botao type="button" variante="secundario" onClick={() => setNovo(false)}>Cancelar</Botao><Botao type="submit">Criar perfil</Botao></div>
        </form>
      </Modal>
    </div>
  )
}

export function Usuarios() {
  const { online, empresa } = useAuth()
  const [aba, setAba] = useState<'usuarios' | 'convites' | 'perfis'>('usuarios')
  const [perfis, setPerfis] = useState<Perfil[]>([])
  const modulos = useModulos()
  const carregarPerfis = useCallback(() => {
    if (!empresa) return
    supabase.from('perfis').select('*').eq('empresa_id', empresa.id).then(({ data: d }) => {
      const ordem = ['Administrador geral', 'Diretor', 'Gestor operacional', 'Engenheiro', 'Supervisor', 'Encarregado', 'Técnico de segurança', 'Almoxarife', 'Financeiro', 'Colaborador', 'Fiscal', 'Cliente']
      setPerfis(((d ?? []) as Perfil[]).sort((a, b) => (ordem.indexOf(a.nome) + 1 || 99) - (ordem.indexOf(b.nome) + 1 || 99) || a.nome.localeCompare(b.nome)))
    })
  }, [empresa])
  useEffect(() => { carregarPerfis() }, [carregarPerfis])

  if (!online) return <><Cabecalho titulo="Usuários e permissões" /><SemConexao /></>
  return (
    <div>
      <Cabecalho titulo="Usuários e permissões" subtitulo={<span className="flex items-center gap-1"><ShieldCheck className="size-4" />As permissões são aplicadas no servidor, não apenas na tela.</span>} />
      <Abas abas={[{ id: 'usuarios', rotulo: 'Usuários' }, { id: 'convites', rotulo: 'Convites' }, { id: 'perfis', rotulo: 'Perfis e permissões' }]} ativa={aba} aoMudar={setAba} />
      <div className="mt-4">
        {aba === 'usuarios' && <AbaUsuarios perfis={perfis} modulos={modulos} />}
        {aba === 'convites' && <AbaConvites perfis={perfis} />}
        {aba === 'perfis' && <AbaPerfis perfis={perfis} modulos={modulos} recarregar={carregarPerfis} />}
      </div>
    </div>
  )
}
