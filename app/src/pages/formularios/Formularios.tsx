import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Copy, FileDown, FileSpreadsheet, ListChecks, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fData, dataHora, hojeISO } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { novoIdCampo, pendencias, problemasModelo, tabelaRespostas, textoResposta } from '../../lib/formularios'
import { CATEGORIAS_FORMULARIO, TIPOS_CAMPO, type CampoFormulario, type CategoriaFormulario, type FormularioModelo, type FormularioResposta, type Obra, type TipoCampo, type ValorResposta } from '../../lib/types'
import { Abas, Alerta, AreaTexto, Botao, Cabecalho, Campo, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { useContextoModulo } from '../atividades/Atividades'

const SIT = { rascunho: ['Rascunho', 'bg-stone-200 text-stone-800 dark:bg-stone-700 dark:text-stone-100'], enviado: ['Enviado', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'], cancelado: ['Cancelado', 'bg-stone-200 text-stone-600 line-through dark:bg-stone-700'] } as const

export function FormulariosPagina() {
  const { db, empresa } = useAuth()
  const ctx = useContextoModulo('formularios')
  const [params, setParams] = useSearchParams()
  const eid = empresa?.id ?? ''
  const dados = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [obras, modelos, respostas, pessoas] = await Promise.all([
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em).sortBy('nome'), db.formModelos.where('empresa_id').equals(eid).filter((m) => !m.arquivado_em).sortBy('nome'),
      db.formRespostas.where('empresa_id').equals(eid).filter((r) => !r.arquivado_em).toArray(), db.diretorio.where('empresa_id').equals(eid).toArray(),
    ])
    return { obras, modelos, respostas, pessoas }
  }, [db, eid])
  const interno = ctx.tipoPerfil === 'interno'
  const aba = (params.get('aba') === 'modelos' && interno ? 'modelos' : 'preenchidos') as 'modelos' | 'preenchidos'
  const obraId = params.get('obra') ?? ''
  const modeloId = params.get('modelo') ?? ''
  const set = (p: Record<string, string>) => setParams({ ...Object.fromEntries(params), ...p }, { replace: true })
  const [editarModelo, setEditarModelo] = useState<{ m: FormularioModelo; novo: boolean } | null>(null)
  const [preencher, setPreencher] = useState<{ r: FormularioResposta; novo: boolean } | null>(null)
  const [escolher, setEscolher] = useState(false)
  const [aberto, setAberto] = useState<string | null>(null)
  if (!dados || !empresa) return null
  const nomeObra = new Map(dados.obras.map((o) => [o.id, o.nome]))
  const ativos = dados.modelos.filter((m) => m.ativo)
  const lista = dados.respostas.filter((r) => (!obraId || r.obra_id === obraId) && (!modeloId || r.modelo_id === modeloId)).sort((a, b) => b.data.localeCompare(a.data) || (b.numero ?? 0) - (a.numero ?? 0))
  const novoModelo = (): FormularioModelo => ({ id: crypto.randomUUID(), empresa_id: eid, nome: '', descricao: null, categoria: 'checklist', campos: [], ativo: true, arquivado_em: null, motivo_arquivamento: null, versao: 0 } as FormularioModelo)
  const iniciar = (m: FormularioModelo) => { setEscolher(false); setPreencher({ r: { id: crypto.randomUUID(), empresa_id: eid, obra_id: obraId || dados.obras[0]?.id || '', modelo_id: m.id, modelo_nome: m.nome, modelo_versao: m.versao_modelo, campos: m.campos, respostas: {}, data: hojeISO(), status: 'rascunho', motivo_status: null, arquivado_em: null, motivo_arquivamento: null, versao: 0 } as FormularioResposta, novo: true }) }
  async function exportar() {
    const [{ gerarXlsx }, { baixarArquivo }] = await Promise.all([import('../../lib/planilhaXlsx'), import('../../lib/baixar')])
    const m = dados!.modelos.find((x) => x.id === modeloId)
    await baixarArquivo(gerarXlsx(m?.nome ?? 'Formulários', tabelaRespostas(lista, nomeObra)), `formularios-${(m?.nome ?? 'todos').replace(/[^\w-]+/g, '_')}.xlsx`)
  }
  const sel = aberto ? dados.respostas.find((r) => r.id === aberto) : null
  return (
    <div className="space-y-4">
      <Cabecalho titulo="Formulários" subtitulo="Checklists e formulários próprios da empresa, preenchidos por obra (também sem internet)."
        acoes={<>{aba === 'preenchidos' && ctx.podeCriar && ativos.length > 0 && <Botao icone={<Plus className="size-4" />} onClick={() => setEscolher(true)}>Preencher formulário</Botao>}
          {aba === 'modelos' && ctx.podeCriar && <Botao icone={<Plus className="size-4" />} onClick={() => setEditarModelo({ m: novoModelo(), novo: true })}>Novo modelo</Botao>}</>} />
      {interno && <Abas abas={[{ id: 'preenchidos', rotulo: `Preenchidos (${dados.respostas.length})` }, { id: 'modelos', rotulo: `Modelos (${dados.modelos.length})` }]} ativa={aba} aoMudar={(a) => set({ aba: a })} />}
      {aba === 'modelos' ? (dados.modelos.length === 0 ? <Vazio icone={<ListChecks className="size-8" />} titulo="Nenhum modelo" texto="Monte o formulário com os campos que a sua equipe preenche: texto, número, data, sim/não e listas de opções." /> :
        <ul className="space-y-2" aria-label="Modelos de formulário">{dados.modelos.map((m) => (
          <li key={m.id}><button className="w-full rounded-xl border border-borda bg-superficie p-3 text-left hover:border-primaria" onClick={() => ctx.podeEditar && setEditarModelo({ m, novo: false })}>
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{m.nome}</p><div className="flex gap-1">{!m.ativo && <Selo className={SIT.cancelado[1]}>Inativo</Selo>}<Selo className="bg-superficie-2">{CATEGORIAS_FORMULARIO[m.categoria]}</Selo><SeloSync estado={m._sync} compacto /></div></div>
            <p className="text-sm text-suave">{m.campos.filter((c) => c.tipo !== 'secao').length} campo(s) · versão {m.versao_modelo ?? 1} · {dados.respostas.filter((r) => r.modelo_id === m.id).length} preenchimento(s)</p>
          </button></li>))}</ul>) : <>
        <div className="flex flex-wrap gap-2">
          <Selecao aria-label="Obra" value={obraId} onChange={(e) => set({ obra: e.target.value })} className="max-w-56"><option value="">Todas as obras</option>{dados.obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>
          <Selecao aria-label="Modelo" value={modeloId} onChange={(e) => set({ modelo: e.target.value })} className="max-w-56"><option value="">Todos os modelos</option>{dados.modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</Selecao>
          {interno && lista.length > 0 && <Botao variante="secundario" icone={<FileSpreadsheet className="size-4" />} onClick={() => exportar()}>Excel</Botao>}
        </div>
        {!ativos.length && interno && <Alerta>Nenhum modelo ativo. Crie um na aba Modelos.</Alerta>}
        {lista.length === 0 ? <Vazio icone={<ListChecks className="size-8" />} titulo="Nenhum formulário preenchido" /> :
          <ul className="space-y-2" aria-label="Formulários preenchidos">{lista.map((r) => (
            <li key={r.id}><button className="w-full rounded-xl border border-borda bg-superficie p-3 text-left hover:border-primaria" onClick={() => setAberto(r.id)}>
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{r.modelo_nome ?? dados.modelos.find((m) => m.id === r.modelo_id)?.nome}{r.numero ? ` nº ${r.numero}` : ''}</p><div className="flex gap-1"><Selo className={SIT[r.status][1]}>{SIT[r.status][0]}</Selo><SeloSync estado={r._sync} compacto /></div></div>
              <p className="text-sm text-suave">{nomeObra.get(r.obra_id)} · {fData(r.data)}</p>
            </button></li>))}</ul>}
      </>}
      {escolher && <Modal aberto aoFechar={() => setEscolher(false)} titulo="Qual formulário?"><ul className="space-y-2">{ativos.map((m) => <li key={m.id}><Botao variante="secundario" className="w-full justify-start" onClick={() => iniciar(m)}>{m.nome}</Botao></li>)}</ul></Modal>}
      {editarModelo && <ModeloForm inicial={editarModelo.m} novo={editarModelo.novo} usado={dados.respostas.some((r) => r.modelo_id === editarModelo.m.id)} aoDuplicar={(m) => setEditarModelo({ m, novo: true })} aoFechar={() => setEditarModelo(null)} />}
      {preencher && <Preenchimento inicial={preencher.r} novo={preencher.novo} obras={dados.obras} aoFechar={() => setPreencher(null)} />}
      {sel && <RespostaDetalhe r={sel} autor={dados.pessoas.find((p) => p.user_id === sel.criado_por)?.nome ?? null} aoEditar={() => { setPreencher({ r: sel, novo: false }); setAberto(null) }} aoFechar={() => setAberto(null)} />}
    </div>
  )
}

// ------------------------------------------------------------------ construtor
function ModeloForm({ inicial, novo, usado, aoDuplicar, aoFechar }: { inicial: FormularioModelo; novo: boolean; usado: boolean; aoDuplicar: (m: FormularioModelo) => void; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const ctx = useContextoModulo('formularios')
  const [f, setF] = useState(inicial)
  const [opcoesTxt, setOpcoesTxt] = useState<Record<string, string>>(Object.fromEntries(inicial.campos.map((c) => [c.id, (c.opcoes ?? []).join('\n')])))
  const [erro, setErro] = useState<string | null>(null)
  const [arquivar, setArquivar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const setC = (k: number, p: Partial<CampoFormulario>) => setF({ ...f, campos: f.campos.map((c, j) => (j === k ? { ...c, ...p } : c)) })
  const mover = (k: number, d: number) => { const c = [...f.campos]; const [x] = c.splice(k, 1); c.splice(k + d, 0, x); setF({ ...f, campos: c }) }
  const novoCampo = (tipo: TipoCampo) => { const id = novoIdCampo(`${tipo}_${f.campos.length + 1}`, f.campos.map((c) => c.id)); setF({ ...f, campos: [...f.campos, { id, tipo, rotulo: '', obrigatorio: false, ...(tipo === 'escolha' || tipo === 'multipla' ? { opcoes: [] } : {}) }] }) }
  const montar = (extra: Partial<FormularioModelo> = {}) => ({ ...f, nome: f.nome.trim(), descricao: f.descricao?.trim() || null, ...extra,
    campos: f.campos.map((c) => { const base: CampoFormulario = { id: c.id, tipo: c.tipo, rotulo: c.rotulo.trim() }; if (c.obrigatorio && c.tipo !== 'secao') base.obrigatorio = true; if (c.tipo === 'escolha' || c.tipo === 'multipla') base.opcoes = [...new Set((opcoesTxt[c.id] ?? '').split('\n').map((o) => o.trim()).filter(Boolean))]; return base }) })
  async function salvar(extra: Partial<FormularioModelo> = {}) {
    setErro(null)
    const reg = montar(extra)
    if (reg.nome.length < 3) return setErro('Informe o nome do modelo.')
    const p = problemasModelo(reg.campos)
    if (p.length) return setErro(p.join('; '))
    try {
      if (novo) await motor!.criar('formModelos', reg as never); else await motor!.editar('formModelos', inicial as never, reg as never)
      if (online) void sincronizarAgora()
      aoFechar()
    } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal largo aberto aoFechar={aoFechar} titulo={novo ? 'Novo modelo de formulário' : `Editar modelo (versão ${inicial.versao_modelo ?? 1})`} rodape={<>
      {!novo && <Botao variante="secundario" icone={<Copy className="size-4" />} onClick={() => aoDuplicar({ ...montar(), id: crypto.randomUUID(), nome: `${f.nome} (cópia)`, versao: 0, versao_modelo: undefined, _sync: undefined } as FormularioModelo)}>Duplicar</Botao>}
      {!novo && <Botao variante="secundario" onClick={() => salvar({ ativo: !f.ativo })}>{f.ativo ? 'Desativar' : 'Reativar'}</Botao>}
      {!novo && ctx.podeArquivar && <Botao variante="secundario" onClick={() => setArquivar(true)}>Arquivar</Botao>}
      <Botao onClick={() => salvar()}>Salvar modelo</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        {usado && <Alerta>Este modelo já foi preenchido. Mudar os campos cria uma nova versão; os formulários já preenchidos guardam a versão que usaram.</Alerta>}
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="Nome do modelo" obrigatorio className="sm:col-span-2">{(i) => <Entrada id={i} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} maxLength={150} placeholder="Ex.: Checklist diário de betoneira" />}</Campo>
          <Campo rotulo="Categoria">{(i) => <Selecao id={i} value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value as CategoriaFormulario })}>{Object.entries(CATEGORIAS_FORMULARIO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>}</Campo>
        </div>
        <Campo rotulo="Instruções">{(i) => <AreaTexto id={i} rows={2} value={f.descricao ?? ''} onChange={(e) => setF({ ...f, descricao: e.target.value })} />}</Campo>
        <fieldset className="space-y-2"><legend className="rotulo">Campos ({f.campos.length})</legend>
          {f.campos.map((c, k) => (
            <div key={c.id} role="group" className="space-y-2 rounded-lg border border-borda p-2" aria-label={`Campo ${k + 1}`}>
              <div className="flex flex-wrap items-center gap-2">
                <Selecao aria-label={`Tipo do campo ${k + 1}`} value={c.tipo} className="max-w-44" onChange={(e) => setC(k, { tipo: e.target.value as TipoCampo })}>{Object.entries(TIPOS_CAMPO).map(([t, r]) => <option key={t} value={t}>{r}</option>)}</Selecao>
                <Entrada aria-label={`Rótulo do campo ${k + 1}`} className="min-w-40 flex-1" placeholder={c.tipo === 'secao' ? 'Título da seção' : 'Pergunta'} value={c.rotulo} onChange={(e) => setC(k, { rotulo: e.target.value })} maxLength={200} />
                {c.tipo !== 'secao' && <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={!!c.obrigatorio} onChange={(e) => setC(k, { obrigatorio: e.target.checked })} />Obrigatório</label>}
                <button type="button" aria-label={`Subir campo ${k + 1}`} disabled={k === 0} onClick={() => mover(k, -1)}><ArrowUp className="size-4" /></button>
                <button type="button" aria-label={`Descer campo ${k + 1}`} disabled={k === f.campos.length - 1} onClick={() => mover(k, 1)}><ArrowDown className="size-4" /></button>
                <button type="button" aria-label={`Remover campo ${k + 1}`} onClick={() => setF({ ...f, campos: f.campos.filter((_, j) => j !== k) })}><Trash2 className="size-4" /></button>
              </div>
              {(c.tipo === 'escolha' || c.tipo === 'multipla') && <AreaTexto aria-label={`Opções do campo ${k + 1} (uma por linha)`} rows={3} placeholder="Uma opção por linha" value={opcoesTxt[c.id] ?? ''} onChange={(e) => setOpcoesTxt({ ...opcoesTxt, [c.id]: e.target.value })} />}
            </div>))}
          <div className="flex flex-wrap gap-2">{(Object.keys(TIPOS_CAMPO) as TipoCampo[]).map((t) => <Botao key={t} type="button" variante="secundario" icone={<Plus className="size-4" />} onClick={() => novoCampo(t)}>{TIPOS_CAMPO[t]}</Botao>)}</div>
        </fieldset>
        {arquivar && <div className="space-y-2 rounded-lg border border-amber-300 p-3"><Campo rotulo="Motivo do arquivamento" obrigatorio>{(i) => <Entrada id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <Botao variante="perigo" disabled={motivo.trim().length < 5} onClick={() => salvar({ arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo.trim() })}>Confirmar arquivamento</Botao></div>}
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ preenchimento
function CampoResposta({ c, v, aoMudar }: { c: CampoFormulario; v: ValorResposta | undefined; aoMudar: (v: ValorResposta) => void }) {
  const rot = `${c.rotulo}${c.obrigatorio ? ' *' : ''}`
  if (c.tipo === 'secao') return <h3 className="border-b border-borda pt-2 font-semibold">{c.rotulo}</h3>
  if (c.tipo === 'sim_nao') return <fieldset><legend className="rotulo">{rot}</legend><div className="flex gap-4" role="radiogroup" aria-label={c.rotulo}>
    <label className="flex items-center gap-1"><input type="radio" checked={v === true} onChange={() => aoMudar(true)} />Sim</label><label className="flex items-center gap-1"><input type="radio" checked={v === false} onChange={() => aoMudar(false)} />Não</label></div></fieldset>
  if (c.tipo === 'escolha') return <Campo rotulo={rot}>{(i) => <Selecao id={i} value={(v as string) ?? ''} onChange={(e) => aoMudar(e.target.value || null)}><option value="">Escolha…</option>{(c.opcoes ?? []).map((o) => <option key={o}>{o}</option>)}</Selecao>}</Campo>
  if (c.tipo === 'multipla') { const arr = Array.isArray(v) ? v : []; return <fieldset><legend className="rotulo">{rot}</legend><div className="flex flex-wrap gap-3" aria-label={c.rotulo}>{(c.opcoes ?? []).map((o) => <label key={o} className="flex items-center gap-1"><input type="checkbox" checked={arr.includes(o)} onChange={(e) => aoMudar(e.target.checked ? [...arr, o] : arr.filter((x) => x !== o))} />{o}</label>)}</div></fieldset> }
  if (c.tipo === 'texto_longo') return <Campo rotulo={rot}>{(i) => <AreaTexto id={i} rows={3} value={(v as string) ?? ''} onChange={(e) => aoMudar(e.target.value)} maxLength={5000} />}</Campo>
  if (c.tipo === 'numero') return <Campo rotulo={rot}>{(i) => <Entrada id={i} type="number" step="any" value={v == null ? '' : String(v)} onChange={(e) => aoMudar(e.target.value === '' ? null : Number(e.target.value))} />}</Campo>
  if (c.tipo === 'data') return <Campo rotulo={rot}>{(i) => <Entrada id={i} type="date" value={(v as string) ?? ''} onChange={(e) => aoMudar(e.target.value || null)} />}</Campo>
  return <Campo rotulo={rot}>{(i) => <Entrada id={i} value={(v as string) ?? ''} onChange={(e) => aoMudar(e.target.value)} maxLength={5000} />}</Campo>
}

function Preenchimento({ inicial, novo, obras, aoFechar }: { inicial: FormularioResposta; novo: boolean; obras: { id: string; nome: string }[]; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [f, setF] = useState(inicial)
  const [erro, setErro] = useState<string | null>(null)
  async function salvar(enviar: boolean) {
    setErro(null)
    if (!f.obra_id) return setErro('Escolha a obra.')
    const respostas = Object.fromEntries(Object.entries(f.respostas).filter(([, v]) => v !== null && v !== '' && !(Array.isArray(v) && !v.length)).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]))
    if (enviar) { const p = pendencias(f.campos, respostas); if (p.length) return setErro(p.join('; ')); if (f.data > hojeISO()) return setErro('Data futura.') }
    const reg = { ...f, respostas, status: enviar ? 'enviado' : 'rascunho' } as FormularioResposta
    try {
      if (novo) await motor!.criar('formRespostas', reg as never); else await motor!.editar('formRespostas', inicial as never, reg as never, enviar ? { novoItem: true } : undefined)
      if (online) void sincronizarAgora()
      aoFechar()
    } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={f.modelo_nome ?? 'Formulário'} rodape={<><Botao variante="secundario" onClick={() => salvar(false)}>Salvar rascunho</Botao><Botao onClick={() => salvar(true)}>Enviar</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Obra">{(i) => <Selecao id={i} value={f.obra_id} disabled={!novo} onChange={(e) => setF({ ...f, obra_id: e.target.value })}>{obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>}</Campo>
          <Campo rotulo="Data">{(i) => <Entrada id={i} type="date" max={hojeISO()} value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} />}</Campo>
        </div>
        {f.campos.map((c) => <CampoResposta key={c.id} c={c} v={f.respostas[c.id]} aoMudar={(v) => setF({ ...f, respostas: { ...f.respostas, [c.id]: v } })} />)}
        <p className="text-xs text-suave">Enviado, o formulário não pode mais ser alterado. Funciona sem internet: envia quando a conexão voltar.</p>
      </div>
    </Modal>
  )
}

function RespostaDetalhe({ r, autor, aoEditar, aoFechar }: { r: FormularioResposta; autor: string | null; aoEditar: () => void; aoFechar: () => void }) {
  const { db, motor, online, sincronizarAgora, empresa, logoUrl, membro } = useAuth()
  const ctx = useContextoModulo('formularios')
  const [cancelar, setCancelar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const meu = r.criado_por === ctx.userId || !r.criado_por
  async function pdf() {
    const [{ gerarPdfFormulario }, { baixarArquivo }, obra] = await Promise.all([import('../../lib/pdfFormulario'), import('../../lib/baixar'), db!.obras.get(r.obra_id) as Promise<Obra | undefined>])
    await baixarArquivo(await gerarPdfFormulario({ r, obra, autor, empresa, logo: logoUrl, geradoPor: membro?.nome ?? '' }), `${(r.modelo_nome ?? 'formulario').replace(/[^\w-]+/g, '_')}-${r.numero ?? 'rascunho'}.pdf`)
  }
  async function cancelarOk() {
    try { await motor!.editar('formRespostas', r as never, { ...r, status: 'cancelado', motivo_status: motivo.trim() } as never, { novoItem: true }); if (online) void sincronizarAgora(); aoFechar() } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`${r.modelo_nome ?? 'Formulário'}${r.numero ? ` nº ${r.numero}` : ''}`} rodape={<>
      {r.status === 'rascunho' && (meu || ctx.podeEditar) && <><Botao variante="secundario" onClick={() => setCancelar(true)}>Cancelar</Botao><Botao onClick={aoEditar}>Continuar preenchimento</Botao></>}
      <Botao variante="secundario" icone={<FileDown className="size-4" />} onClick={() => pdf().catch((e) => setErro(mensagemErro(e)))}>PDF</Botao></>}>
      <div className="space-y-2 text-sm">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <p><Selo className={SIT[r.status][1]}>{SIT[r.status][0]}</Selo> {fData(r.data)} · {autor ?? '—'}{r.enviado_em ? ` · enviado em ${dataHora(r.enviado_em)}` : ''} · versão {r.modelo_versao ?? '—'} do modelo</p>
        {r.motivo_status && <Alerta tipo="erro">Motivo: {r.motivo_status}</Alerta>}
        <dl className="space-y-1" aria-label="Respostas">{r.campos.map((c) => c.tipo === 'secao' ? <h3 key={c.id} className="pt-2 font-semibold">{c.rotulo}</h3> : (
          <div key={c.id} className="grid grid-cols-2 gap-2 border-b border-borda py-1"><dt className="text-suave">{c.rotulo}</dt><dd>{textoResposta(c, r.respostas[c.id]) || '—'}</dd></div>))}</dl>
        {cancelar && <div className="space-y-2 rounded-lg border border-amber-300 p-3"><Campo rotulo="Motivo do cancelamento" obrigatorio>{(i) => <AreaTexto id={i} rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <Botao variante="perigo" disabled={motivo.trim().length < 5} onClick={cancelarOk}>Confirmar</Botao></div>}
      </div>
    </Modal>
  )
}
