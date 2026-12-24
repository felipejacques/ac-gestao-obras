import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Plus, Save, Users2, Pencil, Archive, ArchiveRestore, Mail, Phone } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import type { Cliente } from '../../lib/types'
import { cnpjValido, cpfValido, formatarDocumento, somenteDigitos, UFS } from '../../lib/documentos'
import { data, telefone } from '../../lib/format'
import { Abas, Alerta, AreaTexto, Botao, Cabecalho, Campo, Carregando, Cartao, Entrada, Modal, Selecao, SeloSync, Vazio } from '../../components/ui'
import { StatusObraSelo } from '../obras/ObrasLista'
import { HistoricoAuditoria } from '../Auditoria'

const norm = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function ClientesLista() {
  const { db, empresa, pode } = useAuth()
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const q = params.get('q') ?? ''
  const arquivados = params.get('arquivados') === '1'
  const clientes = useLiveQuery(() => (db && empresa ? db.clientes.where("empresa_id").equals(empresa.id).toArray() : undefined) as Promise<Cliente[] | undefined>, [db, empresa?.id])
  const obrasPorCliente = useLiveQuery(async () => {
    const m = new Map<string, number>()
    if (!db || !empresa) return m
    ;(await db.obras.where('empresa_id').equals(empresa.id).toArray()).filter((o) => !o.arquivado_em).forEach((o) => m.set(o.cliente_id, (m.get(o.cliente_id) ?? 0) + 1))
    return m
  }, [db, empresa?.id]) ?? new Map()

  const lista = useMemo(() => {
    const t = norm(q), dig = somenteDigitos(q)
    return (clientes ?? []).filter((c) => (arquivados ? !!c.arquivado_em : !c.arquivado_em))
      .filter((c) => !t || [c.nome, c.nome_fantasia, c.codigo, c.cidade, c.contato].some((x) => norm(x).includes(t)) || (dig.length >= 3 && (c.documento ?? '').includes(dig)))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  }, [clientes, q, arquivados])
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }) }

  if (!clientes) return <Carregando />
  return (
    <div>
      <Cabecalho titulo="Clientes" subtitulo={`${lista.length} cliente(s)`}
        acoes={pode('clientes', 'criar') && <Botao icone={<Plus className="size-4" />} onClick={() => nav('/clientes/novo')}>Novo cliente</Botao>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Entrada className="max-w-md" type="search" placeholder="Buscar por nome, CPF/CNPJ, código, cidade…" value={q} onChange={(e) => set('q', e.target.value)} aria-label="Buscar clientes" />
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" className="size-4 accent-[var(--cor-primaria)]" checked={arquivados} onChange={(e) => set('arquivados', e.target.checked ? '1' : '')} />Arquivados</label>
      </div>
      {lista.length === 0 ? (
        <Vazio icone={<Users2 className="size-8" />} titulo={clientes.length ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado'}
          acao={!clientes.length && pode('clientes', 'criar') && <Botao onClick={() => nav('/clientes/novo')}>Cadastrar cliente</Botao>} />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {lista.map((c) => (
            <li key={c.id}>
              <Link to={`/clientes/${c.id}`} className="block h-full rounded-xl border border-borda bg-superficie p-3 shadow-sm hover:border-primaria">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-suave">{c.codigo ?? 'Código após sincronizar'} · {c.tipo_pessoa === 'PJ' ? 'Pessoa jurídica' : 'Pessoa física'}</p>
                    <p className="font-semibold leading-snug">{c.nome}</p>
                    <p className="text-sm text-suave">{c.documento ? formatarDocumento(c.documento) : 'Sem CPF/CNPJ'}{c.cidade ? ` · ${c.cidade}/${c.estado ?? ''}` : ''}</p>
                  </div>
                  <SeloSync estado={c._sync} compacto />
                </div>
                <p className="mt-2 text-xs text-suave">{obrasPorCliente.get(c.id) ?? 0} obra(s) ativa(s)</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const NOVO = (empresaId: string): Cliente => ({
  id: crypto.randomUUID(), empresa_id: empresaId, versao: 0, codigo: null, tipo_pessoa: 'PJ', nome: '', nome_fantasia: null, documento: null,
  email: null, telefone: null, contato: null, endereco: null, cidade: null, estado: null, observacoes: null, arquivado_em: null, motivo_arquivamento: null,
})

export function ClienteForm() {
  const { id } = useParams()
  const { db, empresa, motor, pode, sincronizarAgora } = useAuth()
  const nav = useNavigate()
  const [c, setC] = useState<Cliente | null | undefined>(undefined)
  const [original, setOriginal] = useState<Cliente | null>(null)
  const [doc, setDoc] = useState('')
  const [erros, setErros] = useState<Record<string, string>>({})
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!db || !empresa) return
    if (!id) { setC(NOVO(empresa.id)); return }
    db.clientes.get(id).then((x) => { setC(x ?? null); setOriginal(x ?? null); setDoc(formatarDocumento(x?.documento)) })
  }, [db, empresa, id])

  if (c === undefined) return <Carregando />
  if (c === null) return <Vazio titulo="Cliente não encontrado" />
  if (!pode('clientes', id ? 'editar' : 'criar')) return <Vazio titulo="Sem permissão" />
  const set = <K extends keyof Cliente>(k: K, v: Cliente[K]) => setC((x) => (x ? { ...x, [k]: v } : x))
  const txt = (k: keyof Cliente) => ({ value: (c[k] as string | null) ?? '', onChange: (e: { target: { value: string } }) => set(k, (e.target.value.trim() === '' ? null : e.target.value) as never) })

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!c || !motor || !db || !empresa) return
    const v: Record<string, string> = {}
    const d = somenteDigitos(doc)
    if (c.nome.trim().length < 2) v.nome = 'Informe o nome.'
    if (d) {
      if (c.tipo_pessoa === 'PF' && !cpfValido(d)) v.documento = 'CPF inválido.'
      if (c.tipo_pessoa === 'PJ' && !cnpjValido(d)) v.documento = 'CNPJ inválido.'
      const dup = await db.clientes.where('empresa_id').equals(empresa.id).filter((x) => x.documento === d && x.id !== c.id).first()
      if (dup) v.documento = `Já cadastrado: ${dup.nome}.`
    }
    if (c.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email)) v.email = 'E-mail inválido.'
    setErros(v)
    if (Object.keys(v).length) { setErroGeral('Corrija os campos destacados.'); return }
    setSalvando(true)
    const novo = { ...c, documento: d || null, telefone: c.telefone ? somenteDigitos(c.telefone) : null }
    if (original) await motor.editar('clientes', original as never, novo as never)
    else await motor.criar('clientes', novo as never)
    setSalvando(false)
    sincronizarAgora()
    nav(`/clientes/${c.id}`, { replace: true })
  }

  return (
    <form onSubmit={salvar} noValidate>
      <Cabecalho titulo={original ? `Editar cliente ${c.codigo ?? ''}` : 'Novo cliente'}
        voltar={<Link to={original ? `/clientes/${c.id}` : '/clientes'} className="mb-1 inline-flex items-center gap-1 text-sm text-suave hover:text-texto"><ArrowLeft className="size-4" />Voltar</Link>}
        acoes={<Botao type="submit" carregando={salvando} icone={<Save className="size-4" />}>Salvar</Botao>} />
      {erroGeral && <div className="mb-4"><Alerta tipo="erro">{erroGeral}</Alerta></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Identificação">
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Tipo de pessoa">{(i) => (
              <Selecao id={i} value={c.tipo_pessoa} onChange={(e) => set('tipo_pessoa', e.target.value as 'PF' | 'PJ')}>
                <option value="PJ">Pessoa jurídica</option><option value="PF">Pessoa física</option>
              </Selecao>)}</Campo>
            <Campo rotulo={c.tipo_pessoa === 'PJ' ? 'CNPJ' : 'CPF'} erro={erros.documento}>{(i) => (
              <Entrada id={i} inputMode="numeric" value={doc} onChange={(e) => setDoc(e.target.value)} onBlur={() => setDoc(formatarDocumento(doc))}
                placeholder={c.tipo_pessoa === 'PJ' ? '00.000.000/0000-00' : '000.000.000-00'} />)}</Campo>
            <Campo rotulo={c.tipo_pessoa === 'PJ' ? 'Razão social' : 'Nome completo'} obrigatorio erro={erros.nome} className="sm:col-span-2">{(i) => <Entrada id={i} required {...txt('nome')} />}</Campo>
            {c.tipo_pessoa === 'PJ' && <Campo rotulo="Nome fantasia" className="sm:col-span-2">{(i) => <Entrada id={i} {...txt('nome_fantasia')} />}</Campo>}
          </div>
        </Cartao>
        <Cartao titulo="Contato">
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Pessoa de contato" className="sm:col-span-2">{(i) => <Entrada id={i} {...txt('contato')} />}</Campo>
            <Campo rotulo="E-mail" erro={erros.email}>{(i) => <Entrada id={i} type="email" {...txt('email')} />}</Campo>
            <Campo rotulo="Telefone">{(i) => <Entrada id={i} type="tel" {...txt('telefone')} />}</Campo>
          </div>
        </Cartao>
        <Cartao titulo="Endereço">
          <div className="grid gap-3 sm:grid-cols-4">
            <Campo rotulo="Endereço" className="sm:col-span-4">{(i) => <Entrada id={i} {...txt('endereco')} />}</Campo>
            <Campo rotulo="Cidade" className="sm:col-span-3">{(i) => <Entrada id={i} {...txt('cidade')} />}</Campo>
            <Campo rotulo="UF">{(i) => <Selecao id={i} value={c.estado ?? ''} onChange={(e) => set('estado', e.target.value || null)}><option value="">—</option>{UFS.map((u) => <option key={u}>{u}</option>)}</Selecao>}</Campo>
          </div>
        </Cartao>
        <Cartao titulo="Observações"><AreaTexto aria-label="Observações" {...txt('observacoes')} /></Cartao>
      </div>
    </form>
  )
}

export function ClienteDetalhe() {
  const { id } = useParams()
  const { db, pode, motor, sincronizarAgora } = useAuth()
  const nav = useNavigate()
  const [aba, setAba] = useState<'dados' | 'obras' | 'historico'>('dados')
  const [arquivar, setArquivar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const c = useLiveQuery(() => (db && id ? db.clientes.get(id).then((x) => x ?? null) : undefined) as Promise<any>, [db, id])
  const obras = useLiveQuery(() => (db && id ? db.obras.where('cliente_id').equals(id).toArray() : []), [db, id]) ?? []

  if (c === undefined) return <Carregando />
  if (c === null) return <Vazio titulo="Cliente não encontrado" acao={<Link to="/clientes" className="text-destaque underline">Voltar</Link>} />

  async function confirmar() {
    if (!motor || !c) return
    if (!c.arquivado_em && motivo.trim().length < 5) return setErro('Informe a justificativa (mínimo 5 caracteres).')
    const novo = c.arquivado_em ? { ...c, arquivado_em: null, motivo_arquivamento: null } : { ...c, arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo.trim() }
    await motor.editar('clientes', c as never, novo as never)
    setArquivar(false); setMotivo(''); setErro(null); sincronizarAgora()
  }

  return (
    <div>
      <Cabecalho voltar={<Link to="/clientes" className="mb-1 inline-flex items-center gap-1 text-sm text-suave hover:text-texto"><ArrowLeft className="size-4" />Clientes</Link>}
        titulo={c.nome}
        subtitulo={<span className="flex flex-wrap items-center gap-2"><span className="font-mono">{c.codigo ?? '—'}</span>{c.documento && <> · {formatarDocumento(c.documento)}</>}<SeloSync estado={c._sync} /></span>}
        acoes={<>
          {pode('clientes', 'arquivar') && <Botao variante="secundario" icone={c.arquivado_em ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />} onClick={() => setArquivar(true)}>{c.arquivado_em ? 'Desarquivar' : 'Arquivar'}</Botao>}
          {pode('clientes', 'editar') && !c.arquivado_em && <Botao icone={<Pencil className="size-4" />} onClick={() => nav(`/clientes/${c.id}/editar`)}>Editar</Botao>}
        </>} />
      {c._sync === 'falha' && <div className="mb-4"><Alerta tipo="erro">Não foi possível sincronizar: {c._erro}
        <div className="mt-2 flex gap-2"><Botao variante="secundario" onClick={() => motor?.descartar('clientes', c.id)}>Descartar alterações locais</Botao></div></Alerta></div>}
      {c._sync === 'conflito' && <div className="mb-4"><Alerta tipo="aviso">Este cliente foi alterado por outra pessoa.
        <div className="mt-2 flex gap-2"><Botao variante="secundario" onClick={async () => { await motor?.resolverConflito('clientes', c.id, 'minha'); sincronizarAgora() }}>Manter minhas alterações</Botao>
          <Botao variante="secundario" onClick={() => motor?.resolverConflito('clientes', c.id, 'servidor')}>Usar a versão do servidor</Botao></div></Alerta></div>}
      {c.arquivado_em && <div className="mb-4"><Alerta tipo="info">Arquivado em {data(c.arquivado_em)}. Motivo: {c.motivo_arquivamento}</Alerta></div>}
      <Abas abas={[{ id: 'dados', rotulo: 'Dados' }, { id: 'obras', rotulo: `Obras (${obras.length})` }, ...(pode('auditoria') ? [{ id: 'historico' as const, rotulo: 'Histórico' }] : [])]} ativa={aba} aoMudar={setAba} />
      <div className="mt-4">
        {aba === 'dados' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Cartao titulo="Contato">
              <p className="text-sm">{c.contato ?? '—'}</p>
              {c.email && <a href={`mailto:${c.email}`} className="mt-1 flex items-center gap-1 text-sm text-destaque hover:underline"><Mail className="size-4" />{c.email}</a>}
              {c.telefone && <a href={`tel:${c.telefone}`} className="mt-1 flex items-center gap-1 text-sm text-destaque hover:underline"><Phone className="size-4" />{telefone(c.telefone)}</a>}
            </Cartao>
            <Cartao titulo="Endereço"><p className="text-sm">{[c.endereco, c.cidade && `${c.cidade}/${c.estado ?? ''}`].filter(Boolean).join(' — ') || '—'}</p></Cartao>
            {c.nome_fantasia && <Cartao titulo="Nome fantasia"><p className="text-sm">{c.nome_fantasia}</p></Cartao>}
            {c.observacoes && <Cartao titulo="Observações"><p className="whitespace-pre-wrap text-sm">{c.observacoes}</p></Cartao>}
          </div>
        )}
        {aba === 'obras' && (obras.length === 0 ? <Vazio titulo="Nenhuma obra deste cliente" acao={pode('obras', 'criar') && <Botao onClick={() => nav('/obras/nova')}>Nova obra</Botao>} /> : (
          <ul className="divide-y divide-borda rounded-xl border border-borda bg-superficie">
            {obras.map((o) => (
              <li key={o.id}><Link to={`/obras/${o.id}`} className="flex min-h-12 flex-wrap items-center justify-between gap-2 px-3 py-2 hover:bg-superficie-2">
                <span><span className="font-mono text-xs text-suave">{o.codigo}</span> <span className="font-medium">{o.nome}</span></span><StatusObraSelo o={o} />
              </Link></li>
            ))}
          </ul>
        ))}
        {aba === 'historico' && <HistoricoAuditoria tabela={['clientes']} registro={c.id} />}
      </div>
      <Modal aberto={arquivar} aoFechar={() => setArquivar(false)} titulo={c.arquivado_em ? 'Desarquivar cliente' : 'Arquivar cliente'}
        rodape={<><Botao variante="secundario" onClick={() => setArquivar(false)}>Cancelar</Botao><Botao onClick={confirmar}>{c.arquivado_em ? 'Desarquivar' : 'Arquivar'}</Botao></>}>
        {c.arquivado_em ? <p className="text-sm">O cliente voltará a aparecer nas listas.</p> : <>
          {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
          <Campo rotulo="Justificativa" obrigatorio>{(i) => <AreaTexto id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
        </>}
      </Modal>
    </div>
  )
}
