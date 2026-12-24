import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ClipboardCheck, Plus, ShoppingCart, Trash2 } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fData, dataHora, hojeISO } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { PRIORIDADES_SOLICITACAO, STATUS_SOLICITACAO, type ItemSolicitacao, type Material, type Solicitacao, type StatusSolicitacao } from '../../lib/types'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { useContextoModulo } from '../atividades/Atividades'
import { qtd } from './comum'

export function StatusSolicitacaoSelo({ s }: { s: StatusSolicitacao }) { return <Selo className={STATUS_SOLICITACAO[s].cor}>{STATUS_SOLICITACAO[s].rotulo}</Selo> }

export function SolicitacoesPagina() {
  const { db, empresa, pode, session } = useAuth()
  const ctx = useContextoModulo('solicitacoes')
  const [params, setParams] = useSearchParams()
  const eid = empresa?.id ?? ''
  const obraFiltro = params.get('obra') ?? ''
  const statusFiltro = params.get('status') ?? 'pendentes'
  const [form, setForm] = useState<{ s: Solicitacao; novo: boolean } | null>(null)
  const [aberta, setAberta] = useState<string | null>(null)
  const dados = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [obras, solicitacoes, materiais] = await Promise.all([
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em).sortBy('nome'), db.solicitacoes.where('empresa_id').equals(eid).toArray(), db.materiais.where('empresa_id').equals(eid).sortBy('nome'),
    ])
    return { obras, solicitacoes, materiais }
  }, [db, eid])
  const lista = useMemo(() => (dados?.solicitacoes ?? []).filter((s) => !s.arquivado_em && (!obraFiltro || s.obra_id === obraFiltro)
    && (statusFiltro === 'todas' || (statusFiltro === 'pendentes' ? ['aberta', 'aprovada', 'em_compra'].includes(s.status) : s.status === statusFiltro)))
    .sort((a, b) => (b.criado_em ?? '9').localeCompare(a.criado_em ?? '9')), [dados, obraFiltro, statusFiltro])
  if (!dados || !empresa) return null
  const nomeObra = new Map(dados.obras.map((o) => [o.id, o.nome]))
  const nova = (): Solicitacao => ({ id: crypto.randomUUID(), empresa_id: eid, obra_id: obraFiltro || dados.obras[0]?.id || '', tipo: 'material', titulo: '', itens: [{ descricao: '', quantidade: 1, unidade: 'un' }], necessidade_em: null, prioridade: 'normal', justificativa: null, status: 'aberta', motivo_status: null, arquivado_em: null, motivo_arquivamento: null, versao: 0 })
  const sel = aberta ? dados.solicitacoes.find((s) => s.id === aberta) : null
  return (
    <div className="space-y-4">
      <Cabecalho titulo="Solicitações" subtitulo="Pedidos da obra ao escritório: materiais, serviços e equipamentos. Aprovadas viram compra ou saída do estoque."
        acoes={ctx.podeCriar && dados.obras.length > 0 && <Botao icone={<Plus className="size-4" />} onClick={() => setForm({ s: nova(), novo: true })}>Nova solicitação</Botao>} />
      <div className="flex flex-wrap gap-2">
        <Selecao aria-label="Obra" value={obraFiltro} onChange={(e) => setParams({ obra: e.target.value, status: statusFiltro }, { replace: true })} className="max-w-56"><option value="">Todas as obras</option>{dados.obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>
        <Selecao aria-label="Situação" value={statusFiltro} onChange={(e) => setParams({ obra: obraFiltro, status: e.target.value }, { replace: true })} className="max-w-48">
          <option value="pendentes">Em andamento</option><option value="todas">Todas</option>{Object.entries(STATUS_SOLICITACAO).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}</Selecao>
      </div>
      {lista.length === 0 ? <Vazio icone={<ClipboardCheck className="size-8" />} titulo="Nenhuma solicitação" texto="O campo pede o que precisa por aqui, inclusive sem internet." /> : (
        <ul className="space-y-2" aria-label="Solicitações">{lista.map((s) => (
          <li key={s.id}><button className="w-full rounded-xl border border-borda bg-superficie p-3 text-left hover:border-primaria" onClick={() => setAberta(s.id)}>
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{s.numero ? `SOL ${s.numero} · ` : ''}{s.titulo}</p>
              <div className="flex gap-1"><StatusSolicitacaoSelo s={s.status} />{s.prioridade !== 'normal' && <Selo className={s.prioridade === 'urgente' || s.prioridade === 'alta' ? 'bg-rose-100 text-rose-800' : 'bg-superficie-2'}>{PRIORIDADES_SOLICITACAO[s.prioridade]}</Selo>}<SeloSync estado={s._sync} compacto /></div></div>
            <p className="text-sm text-suave">{nomeObra.get(s.obra_id)} · {s.itens.length} item(ns){s.necessidade_em ? ` · para ${fData(s.necessidade_em)}` : ''}</p>
          </button></li>))}</ul>)}
      {sel && <SolicitacaoDetalhe s={sel} obra={nomeObra.get(sel.obra_id) ?? ''} meu={sel.criado_por === session?.user.id || !sel.criado_por} podeAprovar={ctx.podeAprovar && ctx.tipoPerfil === 'interno'} podeComprar={pode('compras', 'criar') && ctx.tipoPerfil === 'interno'}
        aoEditar={() => { setForm({ s: sel, novo: false }); setAberta(null) }} aoFechar={() => setAberta(null)} />}
      {form && <SolicitacaoForm inicial={form.s} novo={form.novo} obras={dados.obras} materiais={dados.materiais} aoFechar={() => setForm(null)} />}
    </div>
  )
}

function SolicitacaoDetalhe({ s, obra, meu, podeAprovar, podeComprar, aoEditar, aoFechar }: { s: Solicitacao; obra: string; meu: boolean; podeAprovar: boolean; podeComprar: boolean; aoEditar: () => void; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const navegar = useNavigate()
  const [acao, setAcao] = useState<{ para: StatusSolicitacao; motivo: boolean } | null>(null)
  const [motivo, setMotivo] = useState('')
  async function mudar(para: StatusSolicitacao, m?: string) {
    await motor!.editar('solicitacoes', s as never, { ...s, status: para, motivo_status: m ?? s.motivo_status } as never, { novoItem: true })
    if (online) void sincronizarAgora()
    setAcao(null); setMotivo('')
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`${s.numero ? `SOL ${s.numero} · ` : ''}${s.titulo}`}
      rodape={<>
        {s.status === 'aberta' && meu && <Botao variante="secundario" onClick={aoEditar}>Editar</Botao>}
        {(s.status === 'aberta' || s.status === 'aprovada') && meu && <Botao variante="secundario" onClick={() => setAcao({ para: 'cancelada', motivo: true })}>Cancelar solicitação</Botao>}
        {s.status === 'reprovada' && meu && <Botao variante="secundario" onClick={() => mudar('aberta')}>Reabrir</Botao>}
        {s.status === 'aberta' && podeAprovar && <><Botao variante="secundario" onClick={() => setAcao({ para: 'reprovada', motivo: true })}>Reprovar</Botao><Botao onClick={() => mudar('aprovada')}>Aprovar</Botao></>}
        {s.status === 'aprovada' && podeComprar && s._sync !== 'pendente' && <Botao icone={<ShoppingCart className="size-4" />} onClick={() => navegar(`/compras?solicitacao=${s.id}`)}>Gerar pedido de compra</Botao>}
        {s.status === 'aprovada' && podeAprovar && <Botao variante="secundario" onClick={() => mudar('atendida')}>Marcar como atendida</Botao>}
      </>}>
      <div className="space-y-3 text-sm">
        <p><StatusSolicitacaoSelo s={s.status} /> {obra} · prioridade {PRIORIDADES_SOLICITACAO[s.prioridade].toLowerCase()}{s.necessidade_em ? ` · necessário em ${fData(s.necessidade_em)}` : ''}</p>
        {s.motivo_status && <Alerta tipo={s.status === 'reprovada' || s.status === 'cancelada' ? 'erro' : 'info'}>Motivo: {s.motivo_status}</Alerta>}
        <table className="w-full" aria-label="Itens da solicitação"><thead><tr className="text-left text-suave"><th>Item</th><th className="text-right">Qtd</th></tr></thead>
          <tbody>{s.itens.map((i, k) => <tr key={k} className="border-t border-borda"><td className="py-1">{i.descricao}</td><td className="py-1 text-right">{qtd(i.quantidade)} {i.unidade}</td></tr>)}</tbody></table>
        {s.justificativa && <p><span className="text-suave">Justificativa:</span> {s.justificativa}</p>}
        {(s.historico ?? []).length > 0 && <ol className="space-y-0.5 text-xs text-suave">{s.historico!.map((h, k) => <li key={k}>{dataHora(h.em)}: {h.de ? `${STATUS_SOLICITACAO[h.de as StatusSolicitacao]?.rotulo ?? h.de} → ` : ''}{STATUS_SOLICITACAO[h.para as StatusSolicitacao]?.rotulo ?? h.para}{h.motivo ? ` (${h.motivo})` : ''}</li>)}</ol>}
        {s.status === 'aprovada' && <p className="text-xs text-suave">Atender pelo estoque: lance a saída em Materiais e estoque. Comprar: gere o pedido de compra.</p>}
        {acao && <div className="space-y-2 rounded-lg border border-amber-300 p-3">
          <Campo rotulo="Motivo" obrigatorio>{(i) => <AreaTexto id={i} rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <Botao variante="perigo" disabled={motivo.trim().length < 5} onClick={() => mudar(acao.para, motivo.trim())}>Confirmar</Botao></div>}
      </div>
    </Modal>
  )
}

function SolicitacaoForm({ inicial, novo, obras, materiais, aoFechar }: { inicial: Solicitacao; novo: boolean; obras: { id: string; nome: string }[]; materiais: Material[]; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [f, setF] = useState(inicial)
  const [erro, setErro] = useState<string | null>(null)
  const set = (p: Partial<Solicitacao>) => setF((x) => ({ ...x, ...p }))
  const setI = (k: number, p: Partial<ItemSolicitacao>) => set({ itens: f.itens.map((x, j) => (j === k ? { ...x, ...p } : x)) })
  const ativos = materiais.filter((m) => !m.arquivado_em && m.ativo)
  async function salvar() {
    setErro(null)
    if (!f.obra_id) return setErro('Escolha a obra.')
    if (f.titulo.trim().length < 3) return setErro('Descreva a solicitação no título.')
    const itens = f.itens.filter((i) => i.descricao.trim()).map((i) => ({ ...i, descricao: i.descricao.trim(), quantidade: Number(i.quantidade) }))
    if (itens.some((i) => !(i.quantidade > 0))) return setErro('Todos os itens precisam de quantidade maior que zero.')
    if (f.tipo === 'material' && itens.length === 0) return setErro('Inclua ao menos um item.')
    const reg = { ...f, titulo: f.titulo.trim(), itens, justificativa: f.justificativa?.trim() || null }
    try {
      if (novo) await motor!.criar('solicitacoes', reg as never); else await motor!.editar('solicitacoes', inicial as never, reg as never)
      if (online) void sincronizarAgora()
      aoFechar()
    } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={novo ? 'Nova solicitação' : 'Editar solicitação'} rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={salvar}>{novo ? 'Enviar' : 'Salvar'}</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Obra">{(i) => <Selecao id={i} value={f.obra_id} disabled={!novo} onChange={(e) => set({ obra_id: e.target.value })}>{obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>}</Campo>
          <Campo rotulo="Tipo">{(i) => <Selecao id={i} value={f.tipo} onChange={(e) => set({ tipo: e.target.value as Solicitacao['tipo'] })}><option value="material">Material</option><option value="servico">Serviço</option><option value="equipamento">Equipamento</option></Selecao>}</Campo>
        </div>
        <Campo rotulo="Título" obrigatorio>{(i) => <Entrada id={i} value={f.titulo} onChange={(e) => set({ titulo: e.target.value })} placeholder="Ex.: Material para alvenaria do 2º pavimento" maxLength={150} />}</Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Necessário até">{(i) => <Entrada id={i} type="date" min={hojeISO()} value={f.necessidade_em ?? ''} onChange={(e) => set({ necessidade_em: e.target.value || null })} />}</Campo>
          <Campo rotulo="Prioridade">{(i) => <Selecao id={i} value={f.prioridade} onChange={(e) => set({ prioridade: e.target.value as Solicitacao['prioridade'] })}>{Object.entries(PRIORIDADES_SOLICITACAO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>}</Campo>
        </div>
        <fieldset className="space-y-2"><legend className="rotulo">Itens</legend>
          {ativos.length > 0 && <datalist id="catalogo-materiais">{ativos.map((m) => <option key={m.id} value={m.nome} />)}</datalist>}
          {f.itens.map((it, k) => (
            <div key={k} className="grid grid-cols-[1fr_5rem_4.5rem_auto] items-end gap-2">
              <Campo rotulo={`Item ${k + 1}`}>{(i) => <Entrada id={i} list="catalogo-materiais" value={it.descricao} onChange={(e) => { const m = ativos.find((x) => x.nome === e.target.value); setI(k, { descricao: e.target.value, material_id: m?.id ?? null, ...(m ? { unidade: m.unidade } : {}) }) }} />}</Campo>
              <Campo rotulo="Qtd">{(i) => <Entrada id={i} type="number" min={0} step="0.001" value={it.quantidade} onChange={(e) => setI(k, { quantidade: e.target.value as never })} />}</Campo>
              <Campo rotulo="Unid.">{(i) => <Entrada id={i} value={it.unidade ?? ''} onChange={(e) => setI(k, { unidade: e.target.value })} maxLength={10} />}</Campo>
              <button type="button" className="mb-1 rounded p-2 hover:bg-superficie-2" aria-label={`Remover item ${k + 1}`} onClick={() => set({ itens: f.itens.filter((_, j) => j !== k) })}><Trash2 className="size-4" /></button>
            </div>))}
          <Botao variante="secundario" icone={<Plus className="size-4" />} onClick={() => set({ itens: [...f.itens, { descricao: '', quantidade: 1, unidade: 'un' }] })}>Adicionar item</Botao>
        </fieldset>
        <Campo rotulo="Justificativa / observação">{(i) => <AreaTexto id={i} rows={2} value={f.justificativa ?? ''} onChange={(e) => set({ justificativa: e.target.value })} maxLength={2000} />}</Campo>
      </div>
    </Modal>
  )
}
