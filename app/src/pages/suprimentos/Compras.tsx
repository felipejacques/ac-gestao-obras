import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { CheckCircle2, FileDown, PackageCheck, Plus, Send, ShoppingCart, Trash2, Trophy } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fData, dataHora, hojeISO } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { melhorCotacao, recebimentoPedido, totalPedido } from '../../lib/suprimentos'
import { STATUS_PEDIDO, type Cotacao, type Fornecedor, type ItemPedido, type Material, type MovimentoEstoque, type PedidoCompra, type Solicitacao, type StatusPedido } from '../../lib/types'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { useContextoModulo } from '../atividades/Atividades'
import { moeda, qtd } from './comum'

export function StatusPedidoSelo({ s }: { s: StatusPedido }) { return <Selo className={STATUS_PEDIDO[s].cor}>{STATUS_PEDIDO[s].rotulo}</Selo> }

export function ComprasPagina() {
  const { db, empresa, session } = useAuth()
  const ctx = useContextoModulo('compras')
  const [params, setParams] = useSearchParams()
  const eid = empresa?.id ?? ''
  const obraFiltro = params.get('obra') ?? ''
  const [form, setForm] = useState<{ p: PedidoCompra; novo: boolean } | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  const dados = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [obras, pedidos, fornecedores, materiais, solicitacoes, movimentos, pessoas] = await Promise.all([
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em).sortBy('nome'), db.pedidos.where('empresa_id').equals(eid).toArray(),
      db.fornecedores.where('empresa_id').equals(eid).sortBy('nome'), db.materiais.where('empresa_id').equals(eid).sortBy('nome'),
      db.solicitacoes.where('empresa_id').equals(eid).toArray(), db.movimentos.where('empresa_id').equals(eid).toArray(), db.diretorio.where('empresa_id').equals(eid).toArray(),
    ])
    return { obras, pedidos, fornecedores, materiais, solicitacoes, movimentos, pessoas }
  }, [db, eid])
  const novo = (sol?: Solicitacao): PedidoCompra => ({
    id: crypto.randomUUID(), empresa_id: eid, obra_id: sol?.obra_id ?? (obraFiltro || dados?.obras[0]?.id || ''), fornecedor_id: null, solicitacao_id: sol?.id ?? null,
    itens: (sol?.itens ?? []).map((i) => ({ id: crypto.randomUUID().slice(0, 8), material_id: i.material_id ?? null, descricao: i.descricao, quantidade: Number(i.quantidade), unidade: i.unidade ?? null, valor_unitario: 0 })),
    cotacoes: [], frete: 0, condicao_pagamento: null, previsao_entrega: sol?.necessidade_em ?? null, observacoes: sol ? `Solicitação ${sol.numero ? `SOL ${sol.numero}` : ''}: ${sol.titulo}` : null,
    status: 'rascunho', motivo_status: null, arquivado_em: null, motivo_arquivamento: null, versao: 0,
  })
  // vindo de uma solicitação aprovada
  const solId = params.get('solicitacao')
  useEffect(() => {
    if (!solId || !dados || form) return
    const s = dados.solicitacoes.find((x) => x.id === solId)
    if (s) setForm({ p: novo(s), novo: true })
    setParams(obraFiltro ? { obra: obraFiltro } : {}, { replace: true })
  }, [solId, dados]) // eslint-disable-line react-hooks/exhaustive-deps
  const lista = useMemo(() => (dados?.pedidos ?? []).filter((p) => !p.arquivado_em && (!obraFiltro || p.obra_id === obraFiltro)).sort((a, b) => (b.criado_em ?? '9').localeCompare(a.criado_em ?? '9')), [dados, obraFiltro])
  if (!dados || !empresa) return null
  const nomeObra = new Map(dados.obras.map((o) => [o.id, o.nome]))
  const nomeForn = new Map(dados.fornecedores.map((f) => [f.id, f.nome]))
  const aguardando = lista.filter((p) => p.status === 'aguardando_aprovacao')
  const sel = aberto ? dados.pedidos.find((p) => p.id === aberto) : null
  return (
    <div className="space-y-4">
      <Cabecalho titulo="Compras" subtitulo="Pedidos de compra com cotação, aprovação e recebimento no estoque."
        acoes={ctx.podeCriar && ctx.tipoPerfil === 'interno' && <Botao icone={<Plus className="size-4" />} onClick={() => setForm({ p: novo(), novo: true })}>Novo pedido</Botao>} />
      <Selecao aria-label="Obra" value={obraFiltro} onChange={(e) => setParams(e.target.value ? { obra: e.target.value } : {}, { replace: true })} className="max-w-56"><option value="">Todas as obras</option>{dados.obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>
      {ctx.podeAprovar && aguardando.length > 0 && <Alerta tipo="aviso">{aguardando.length} pedido(s) aguardando aprovação, total {moeda(aguardando.reduce((a, p) => a + Number(p.valor_total ?? totalPedido(p.itens, p.frete)), 0))}.</Alerta>}
      {lista.length === 0 ? <Vazio icone={<ShoppingCart className="size-8" />} titulo="Nenhum pedido de compra" texto="Crie um pedido a partir de uma solicitação aprovada ou diretamente aqui." /> : (
        <ul className="space-y-2" aria-label="Pedidos de compra">{lista.map((p) => (
          <li key={p.id}><button className="w-full rounded-xl border border-borda bg-superficie p-3 text-left hover:border-primaria" onClick={() => setAberto(p.id)}>
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{p.codigo ?? 'Pedido (número ao sincronizar)'} · {p.fornecedor_id ? nomeForn.get(p.fornecedor_id) : 'Fornecedor a definir'}</p>
              <div className="flex gap-1"><StatusPedidoSelo s={p.status} /><SeloSync estado={p._sync} compacto /></div></div>
            <p className="text-sm text-suave">{nomeObra.get(p.obra_id)} · {p.itens.length} item(ns) · <strong className="text-texto">{moeda(p.valor_total ?? totalPedido(p.itens, p.frete))}</strong>{p.previsao_entrega ? ` · entrega ${fData(p.previsao_entrega)}` : ''}</p>
          </button></li>))}</ul>)}
      {sel && <PedidoDetalhe p={sel} dados={dados} meu={sel.criado_por === session?.user.id || !sel.criado_por} aoEditar={() => { setForm({ p: sel, novo: false }); setAberto(null) }} aoFechar={() => setAberto(null)} />}
      {form && <PedidoForm inicial={form.p} novo={form.novo} obras={dados.obras} fornecedores={dados.fornecedores.filter((f) => !f.arquivado_em && f.ativo)} materiais={dados.materiais.filter((m) => !m.arquivado_em && m.ativo)} aoFechar={() => setForm(null)} />}
    </div>
  )
}

interface DadosCompras { obras: { id: string; nome: string }[]; fornecedores: Fornecedor[]; materiais: Material[]; movimentos: MovimentoEstoque[]; pessoas: { id: string; nome: string; user_id?: string | null }[] }
function PedidoDetalhe({ p, dados, meu, aoEditar, aoFechar }: { p: PedidoCompra; dados: DadosCompras; meu: boolean; aoEditar: () => void; aoFechar: () => void }) {
  const { db, motor, online, sincronizarAgora, pode, empresa, logoUrl, membro } = useAuth()
  const ctx = useContextoModulo('compras')
  const [acao, setAcao] = useState<StatusPedido | null>(null)
  const [motivo, setMotivo] = useState('')
  const [receber, setReceber] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const rec = recebimentoPedido(p, dados.movimentos)
  const forn = dados.fornecedores.find((f) => f.id === p.fornecedor_id)
  async function mudar(para: StatusPedido, m?: string) {
    setErro(null)
    await motor!.editar('pedidos', p as never, { ...p, status: para, motivo_status: m ?? null } as never, { novoItem: true })
    if (online) void sincronizarAgora()
    setAcao(null); setMotivo('')
  }
  async function pdf() {
    if (!db) return
    const [{ gerarPdfPedido }, { baixarArquivo }] = await Promise.all([import('../../lib/pdfPedido'), import('../../lib/baixar')])
    const obra = await db.obras.get(p.obra_id)
    const blob = await gerarPdfPedido({ p, obra, fornecedor: forn, empresa, logo: logoUrl, aprovador: dados.pessoas.find((x) => x.user_id === p.aprovado_por)?.nome ?? null, geradoPor: membro?.nome ?? '' })
    await baixarArquivo(blob, `${p.codigo ?? 'pedido'}.pdf`)
  }
  const podeAprovar = ctx.podeAprovar && ctx.tipoPerfil === 'interno'
  const sincronizado = p._sync !== 'pendente'
  return (<>
    <Modal aberto aoFechar={aoFechar} titulo={p.codigo ?? 'Pedido de compra'}
      rodape={<>
        {p.status === 'rascunho' && meu && <Botao variante="secundario" onClick={aoEditar}>Editar</Botao>}
        {p.status === 'rascunho' && <Botao icone={<Send className="size-4" />} onClick={() => (!p.fornecedor_id || p.itens.length === 0 ? setErro('Informe fornecedor e itens antes de enviar.') : mudar('aguardando_aprovacao'))}>Enviar para aprovação</Botao>}
        {(p.status === 'aguardando_aprovacao' || p.status === 'reprovado') && meu && <Botao variante="secundario" onClick={() => mudar('rascunho')}>Voltar para rascunho</Botao>}
        {p.status === 'aguardando_aprovacao' && podeAprovar && <><Botao variante="secundario" onClick={() => setAcao('reprovado')}>Reprovar</Botao><Botao icone={<CheckCircle2 className="size-4" />} onClick={() => mudar('aprovado')}>Aprovar</Botao></>}
        {['rascunho', 'aguardando_aprovacao', 'aprovado'].includes(p.status) && !rec.some((r) => r.recebido > 0) && (meu || ctx.podeCancelar || podeAprovar) && <Botao variante="secundario" onClick={() => setAcao('cancelado')}>Cancelar pedido</Botao>}
        {['aprovado', 'recebido_parcial'].includes(p.status) && pode('estoque', 'criar') && sincronizado && <Botao icone={<PackageCheck className="size-4" />} onClick={() => setReceber(true)}>Receber</Botao>}
        {pode('compras', 'ver') ? <Botao variante="secundario" icone={<FileDown className="size-4" />} onClick={() => pdf().catch((e) => setErro(mensagemErro(e)))}>PDF</Botao> : null}
      </>}>
      <div className="space-y-3 text-sm">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <p><StatusPedidoSelo s={p.status} /> {dados.obras.find((o) => o.id === p.obra_id)?.nome} · {forn?.nome ?? 'Fornecedor a definir'}</p>
        {p.motivo_status && <Alerta tipo={p.status === 'reprovado' || p.status === 'cancelado' ? 'erro' : 'info'}>Motivo: {p.motivo_status}</Alerta>}
        {p.aprovado_em && <p className="text-suave">Aprovado por {dados.pessoas.find((x) => x.user_id === p.aprovado_por)?.nome ?? '—'} em {dataHora(p.aprovado_em)}</p>}
        <div className="overflow-x-auto"><table className="w-full" aria-label="Itens do pedido"><thead><tr className="text-left text-suave"><th>Item</th><th className="text-right">Qtd</th><th className="text-right">Unit.</th><th className="text-right">Total</th><th className="text-right">Recebido</th></tr></thead>
          <tbody>{rec.map(({ item, recebido }) => <tr key={item.id} className="border-t border-borda"><td className="py-1">{item.descricao}</td><td className="text-right">{qtd(item.quantidade)} {item.unidade}</td><td className="text-right">{moeda(item.valor_unitario)}</td><td className="text-right">{moeda(item.quantidade * item.valor_unitario)}</td><td className="text-right">{qtd(recebido)}</td></tr>)}</tbody>
          <tfoot><tr className="border-t border-borda"><td colSpan={3} className="py-1 text-right text-suave">Frete</td><td className="text-right">{moeda(p.frete)}</td><td /></tr>
            <tr><td colSpan={3} className="text-right font-semibold">Total</td><td className="text-right font-semibold">{moeda(p.valor_total ?? totalPedido(p.itens, p.frete))}</td><td /></tr></tfoot></table></div>
        {p.cotacoes.length > 0 && <section aria-label="Cotações"><h3 className="font-semibold">Cotações ({p.cotacoes.length})</h3>
          <ul>{p.cotacoes.map((c, k) => <li key={k} className="flex justify-between border-b border-borda py-0.5"><span>{c.escolhida && <Trophy className="mr-1 inline size-3 text-primaria" aria-label="Escolhida" />}{c.fornecedor_id ? dados.fornecedores.find((f) => f.id === c.fornecedor_id)?.nome : c.fornecedor}{c.prazo_dias ? ` · ${c.prazo_dias} dia(s)` : ''}</span><span>{moeda(c.valor_total)}</span></li>)}</ul>
          {(() => { const m = melhorCotacao(p.cotacoes); const e = p.cotacoes.find((c) => c.escolhida); return m && e && m !== e && Number(e.valor_total) > Number(m.valor_total) ? <p className="mt-1 text-xs text-amber-800 dark:text-amber-200">A cotação escolhida não é a de menor valor: registre o motivo nas observações.</p> : null })()}</section>}
        {p.condicao_pagamento && <p><span className="text-suave">Pagamento:</span> {p.condicao_pagamento}</p>}
        {p.observacoes && <p><span className="text-suave">Observações:</span> {p.observacoes}</p>}
        {acao && <div className="space-y-2 rounded-lg border border-amber-300 p-3"><Campo rotulo={`Motivo (${acao === 'reprovado' ? 'reprovação' : 'cancelamento'})`} obrigatorio>{(i) => <AreaTexto id={i} rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <Botao variante="perigo" disabled={motivo.trim().length < 5} onClick={() => mudar(acao, motivo.trim())}>Confirmar</Botao></div>}
        {p.status === 'aguardando_aprovacao' && meu && !podeAprovar && <p className="text-xs text-suave">Quem criou o pedido não o aprova (exceto o administrador).</p>}
      </div>
    </Modal>
    {receber && <RecebimentoModal p={p} rec={rec} materiais={dados.materiais} aoFechar={() => setReceber(false)} />}
  </>)
}

function RecebimentoModal({ p, rec, materiais, aoFechar }: { p: PedidoCompra; rec: ReturnType<typeof recebimentoPedido>; materiais: Material[]; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [q, setQ] = useState<Record<string, string>>(Object.fromEntries(rec.map((r) => [r.item.id, r.pendente ? String(r.pendente) : ''])))
  const [nf, setNf] = useState('')
  const [just, setJust] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const acima = rec.filter((r) => Number(q[r.item.id] || 0) > r.pendente)
  const semMaterial = rec.filter((r) => !r.item.material_id && Number(q[r.item.id] || 0) > 0)
  async function ok() {
    setErro(null)
    if (semMaterial.length) return setErro(`Itens sem material do catálogo não entram no estoque: ${semMaterial.map((r) => r.item.descricao).join(', ')}. Deixe a quantidade em branco.`)
    if (acima.length && just.trim().length < 10) return setErro('Quantidade acima do pedido: justifique (mínimo 10 caracteres).')
    const linhas = rec.filter((r) => Number(q[r.item.id] || 0) > 0)
    if (!linhas.length) return setErro('Informe ao menos uma quantidade recebida.')
    for (const r of linhas) {
      await motor!.criar('movimentos', { id: crypto.randomUUID(), empresa_id: p.empresa_id, obra_id: p.obra_id, material_id: r.item.material_id, tipo: 'entrada', quantidade: Number(q[r.item.id]), data: hojeISO(),
        valor_unitario: r.item.valor_unitario, obra_destino_id: null, pedido_id: p.id, pedido_item: r.item.id, solicitacao_id: p.solicitacao_id, os_id: null, rdo_id: null, origem_id: null,
        documento: nf.trim() || null, aplicacao: null, justificativa: just.trim() || null } as never)
    }
    if (online) void sincronizarAgora()
    aoFechar()
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Receber ${p.codigo ?? 'pedido'}`} rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={() => ok().catch((e) => setErro(mensagemErro(e)))}>Lançar entrada</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <Campo rotulo="Nota fiscal">{(i) => <Entrada id={i} value={nf} onChange={(e) => setNf(e.target.value)} maxLength={60} />}</Campo>
        {rec.map((r) => (
          <Campo key={r.item.id} rotulo={`${r.item.descricao} (pendente ${qtd(r.pendente)} ${r.item.unidade ?? materiais.find((m) => m.id === r.item.material_id)?.unidade ?? ''})`}>
            {(i) => <Entrada id={i} type="number" min={0} step="0.001" value={q[r.item.id] ?? ''} onChange={(e) => setQ({ ...q, [r.item.id]: e.target.value })} />}</Campo>))}
        {acima.length > 0 && <Campo rotulo="Justificativa (acima do pedido)" obrigatorio>{(i) => <Entrada id={i} value={just} onChange={(e) => setJust(e.target.value)} />}</Campo>}
        <p className="text-xs text-suave">Cada item recebido vira uma entrada no estoque da obra com o valor do pedido. A situação do pedido é atualizada pelo servidor.</p>
      </div>
    </Modal>
  )
}

function PedidoForm({ inicial, novo, obras, fornecedores, materiais, aoFechar }: { inicial: PedidoCompra; novo: boolean; obras: { id: string; nome: string }[]; fornecedores: Fornecedor[]; materiais: Material[]; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [f, setF] = useState(inicial)
  const [erro, setErro] = useState<string | null>(null)
  const set = (p: Partial<PedidoCompra>) => setF((x) => ({ ...x, ...p }))
  const setI = (k: number, p: Partial<ItemPedido>) => set({ itens: f.itens.map((x, j) => (j === k ? { ...x, ...p } : x)) })
  const setC = (k: number, p: Partial<Cotacao>) => set({ cotacoes: f.cotacoes.map((x, j) => (j === k ? { ...x, ...p } : p.escolhida ? { ...x, escolhida: false } : x)) })
  const total = totalPedido(f.itens.map((i) => ({ ...i, quantidade: Number(i.quantidade) || 0, valor_unitario: Number(i.valor_unitario) || 0 })), Number(f.frete) || 0)
  async function salvar() {
    setErro(null)
    if (!f.obra_id) return setErro('Escolha a obra.')
    const itens = f.itens.filter((i) => i.descricao.trim()).map((i) => ({ ...i, descricao: i.descricao.trim(), quantidade: Number(i.quantidade), valor_unitario: Number(i.valor_unitario) }))
    if (itens.some((i) => !(i.quantidade > 0) || !(i.valor_unitario >= 0))) return setErro('Cada item precisa de quantidade maior que zero e valor unitário.')
    const reg = { ...f, itens, frete: Number(f.frete) || 0, cotacoes: f.cotacoes.filter((c) => Number(c.valor_total) > 0).map((c) => ({ ...c, valor_total: Number(c.valor_total), prazo_dias: c.prazo_dias ? Number(c.prazo_dias) : null })),
      condicao_pagamento: f.condicao_pagamento?.trim() || null, observacoes: f.observacoes?.trim() || null }
    try {
      if (novo) await motor!.criar('pedidos', reg as never); else await motor!.editar('pedidos', inicial as never, reg as never)
      if (online) void sincronizarAgora()
      aoFechar()
    } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={novo ? 'Novo pedido de compra' : 'Editar pedido'} rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={salvar}>Salvar rascunho</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        {f.solicitacao_id && <Alerta>Gerado a partir de uma solicitação aprovada. Ao aprovar o pedido, ela passa para "Em compra".</Alerta>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Obra">{(i) => <Selecao id={i} value={f.obra_id} disabled={!novo || !!f.solicitacao_id} onChange={(e) => set({ obra_id: e.target.value })}>{obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>}</Campo>
          <Campo rotulo="Fornecedor">{(i) => <Selecao id={i} value={f.fornecedor_id ?? ''} onChange={(e) => set({ fornecedor_id: e.target.value || null })}><option value="">{fornecedores.length ? 'Escolha…' : 'Cadastre em Fornecedores'}</option>{fornecedores.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</Selecao>}</Campo>
          <Campo rotulo="Previsão de entrega">{(i) => <Entrada id={i} type="date" value={f.previsao_entrega ?? ''} onChange={(e) => set({ previsao_entrega: e.target.value || null })} />}</Campo>
          <Campo rotulo="Condição de pagamento">{(i) => <Entrada id={i} value={f.condicao_pagamento ?? ''} onChange={(e) => set({ condicao_pagamento: e.target.value })} placeholder="Ex.: 28 dias, boleto" maxLength={200} />}</Campo>
        </div>
        <fieldset className="space-y-2"><legend className="rotulo">Itens</legend>
          {f.itens.map((it, k) => (
            <div key={it.id} className="space-y-1 rounded-lg border border-borda p-2">
              <Campo rotulo={`Material do item ${k + 1}`}>{(i) => <Selecao id={i} value={it.material_id ?? ''} onChange={(e) => { const m = materiais.find((x) => x.id === e.target.value); setI(k, { material_id: m?.id ?? null, ...(m ? { descricao: m.nome, unidade: m.unidade } : {}) }) }}>
                <option value="">Sem vínculo com o estoque (serviço ou item avulso)</option>{materiais.map((m) => <option key={m.id} value={m.id}>{m.nome} ({m.unidade})</option>)}</Selecao>}</Campo>
              <div className="grid grid-cols-[1fr_5rem_4rem_6rem_auto] items-end gap-2">
                <Campo rotulo="Descrição">{(i) => <Entrada id={i} value={it.descricao} onChange={(e) => setI(k, { descricao: e.target.value })} />}</Campo>
                <Campo rotulo="Qtd">{(i) => <Entrada id={i} type="number" min={0} step="0.001" value={it.quantidade} onChange={(e) => setI(k, { quantidade: e.target.value as never })} />}</Campo>
                <Campo rotulo="Un.">{(i) => <Entrada id={i} value={it.unidade ?? ''} disabled={!!it.material_id} onChange={(e) => setI(k, { unidade: e.target.value })} maxLength={10} />}</Campo>
                <Campo rotulo="R$ unit.">{(i) => <Entrada id={i} type="number" min={0} step="0.01" value={it.valor_unitario} onChange={(e) => setI(k, { valor_unitario: e.target.value as never })} />}</Campo>
                <button type="button" className="mb-1 rounded p-2 hover:bg-superficie-2" aria-label={`Remover item ${k + 1}`} onClick={() => set({ itens: f.itens.filter((_, j) => j !== k) })}><Trash2 className="size-4" /></button>
              </div>
            </div>))}
          <Botao variante="secundario" icone={<Plus className="size-4" />} onClick={() => set({ itens: [...f.itens, { id: crypto.randomUUID().slice(0, 8), material_id: null, descricao: '', quantidade: 1, unidade: 'un', valor_unitario: 0 }] })}>Adicionar item</Botao>
        </fieldset>
        <div className="grid grid-cols-2 items-end gap-3">
          <Campo rotulo="Frete (R$)">{(i) => <Entrada id={i} type="number" min={0} step="0.01" value={f.frete} onChange={(e) => set({ frete: e.target.value as never })} />}</Campo>
          <p className="pb-2 text-right">Total: <strong>{moeda(total)}</strong></p>
        </div>
        <fieldset className="space-y-2 rounded-lg border border-borda p-3"><legend className="px-1 text-sm font-medium">Cotações (mapa de preços)</legend>
          {f.cotacoes.map((c, k) => (
            <div key={k} className="grid grid-cols-[1fr_6rem_4.5rem_auto_auto] items-end gap-2">
              <Campo rotulo="Fornecedor">{(i) => <Selecao id={i} value={c.fornecedor_id ?? ''} onChange={(e) => setC(k, { fornecedor_id: e.target.value || null })}><option value="">Escolha…</option>{fornecedores.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</Selecao>}</Campo>
              <Campo rotulo="Valor (R$)">{(i) => <Entrada id={i} type="number" min={0} step="0.01" value={c.valor_total} onChange={(e) => setC(k, { valor_total: e.target.value as never })} />}</Campo>
              <Campo rotulo="Prazo (d)">{(i) => <Entrada id={i} type="number" min={0} value={c.prazo_dias ?? ''} onChange={(e) => setC(k, { prazo_dias: e.target.value as never })} />}</Campo>
              <label className="mb-2 flex items-center gap-1 text-xs"><input type="radio" name="escolhida" checked={!!c.escolhida} onChange={() => { setC(k, { escolhida: true }); if (c.fornecedor_id) set({ fornecedor_id: c.fornecedor_id }) }} />Escolhida</label>
              <button type="button" className="mb-1 rounded p-2 hover:bg-superficie-2" aria-label={`Remover cotação ${k + 1}`} onClick={() => set({ cotacoes: f.cotacoes.filter((_, j) => j !== k) })}><Trash2 className="size-4" /></button>
            </div>))}
          <Botao variante="secundario" icone={<Plus className="size-4" />} onClick={() => set({ cotacoes: [...f.cotacoes, { fornecedor_id: null, valor_total: 0, prazo_dias: null, escolhida: f.cotacoes.length === 0 }] })}>Adicionar cotação</Botao>
          {(() => { const m = melhorCotacao(f.cotacoes.map((c) => ({ ...c, valor_total: Number(c.valor_total) }))); return m ? <p className="text-xs text-suave">Menor valor: {moeda(m.valor_total)}.</p> : null })()}
        </fieldset>
        <Campo rotulo="Observações">{(i) => <AreaTexto id={i} rows={2} value={f.observacoes ?? ''} onChange={(e) => set({ observacoes: e.target.value })} maxLength={2000} />}</Campo>
      </div>
    </Modal>
  )
}
