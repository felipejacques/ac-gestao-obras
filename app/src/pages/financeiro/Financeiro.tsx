import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { FileSpreadsheet, Plus, Wallet } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fData, hojeISO } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { resumoFinanceiro } from '../../lib/medicoes'
import { CATEGORIAS_LANCAMENTO, type CategoriaLancamento, type Lancamento, type NaturezaLancamento, type SituacaoLancamento } from '../../lib/types'
import { Abas, Alerta, AreaTexto, Botao, Cabecalho, Campo, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { useContextoModulo } from '../atividades/Atividades'
import { moeda } from '../suprimentos/comum'

const SITUACAO: Record<SituacaoLancamento, { rotulo: string; cor: string }> = {
  previsto: { rotulo: 'Previsto', cor: 'bg-stone-200 text-stone-800 dark:bg-stone-700 dark:text-stone-100' },
  aberto: { rotulo: 'Em aberto', cor: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100' },
  liquidado: { rotulo: 'Liquidado', cor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  cancelado: { rotulo: 'Cancelado', cor: 'bg-stone-200 text-stone-600 line-through dark:bg-stone-700' },
}

export function FinanceiroPagina() {
  const { db, empresa } = useAuth()
  const ctx = useContextoModulo('financeiro')
  const [params, setParams] = useSearchParams()
  const eid = empresa?.id ?? ''
  const dados = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [obras, lancamentos, fin, itens, medicoes, fornecedores] = await Promise.all([
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em).sortBy('nome'), db.lancamentos.where('empresa_id').equals(eid).toArray(), db.financeiro.where('empresa_id').equals(eid).toArray(),
      db.contratoItens.where('empresa_id').equals(eid).toArray(), db.medicoes.where('empresa_id').equals(eid).toArray(), db.fornecedores.where('empresa_id').equals(eid).sortBy('nome'),
    ])
    return { obras, lancamentos, fin, itens, medicoes, fornecedores }
  }, [db, eid])
  const obraId = params.get('obra') ?? ''
  const aba = (params.get('aba') ?? 'resumo') as 'resumo' | 'pagar' | 'receber'
  const sit = params.get('situacao') ?? 'pendentes'
  const set = (p: Record<string, string>) => setParams({ ...Object.fromEntries(params), ...p }, { replace: true })
  const [form, setForm] = useState<{ l: Lancamento; novo: boolean } | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  const hoje = hojeISO()
  const daObra = useMemo(() => (dados?.lancamentos ?? []).filter((l) => !l.arquivado_em && (!obraId || l.obra_id === obraId)), [dados, obraId])
  if (!dados || !empresa) return null
  const nomeObra = new Map(dados.obras.map((o) => [o.id, o.nome]))
  const resumo = resumoFinanceiro({
    orcamento: obraId ? dados.fin.find((f) => f.obra_id === obraId)?.orcamento_previsto : sumOrNull(dados.fin.map((f) => f.orcamento_previsto)),
    contratado: obraId ? dados.fin.find((f) => f.obra_id === obraId)?.valor_contratado : sumOrNull(dados.fin.map((f) => f.valor_contratado)),
    itens: dados.itens.filter((i) => !obraId || i.obra_id === obraId), medicoes: dados.medicoes.filter((m) => !obraId || m.obra_id === obraId), lancamentos: daObra, hoje,
  })
  const lista = daObra.filter((l) => l.natureza === aba && (sit === 'todos' || (sit === 'pendentes' ? l.situacao === 'aberto' || l.situacao === 'previsto' : l.situacao === sit)))
    .sort((a, b) => (a.vencimento ?? a.competencia).localeCompare(b.vencimento ?? b.competencia))
  const novo = (natureza: NaturezaLancamento): Lancamento => ({ id: crypto.randomUUID(), empresa_id: eid, obra_id: obraId || dados.obras[0]?.id || '', natureza, categoria: natureza === 'receber' ? 'outros' : 'material', descricao: '', valor: 0, competencia: hoje, vencimento: null,
    situacao: 'aberto', data_liquidacao: null, valor_liquidado: null, documento: null, fornecedor_id: null, origem_tipo: null, origem_id: null, motivo_status: null, observacoes: null, arquivado_em: null, motivo_arquivamento: null, versao: 0 } as Lancamento)
  const criar = ctx.podeCriar || ctx.podeEditar
  async function exportar() {
    const [{ gerarXlsx }, { baixarArquivo }] = await Promise.all([import('../../lib/planilhaXlsx'), import('../../lib/baixar')])
    const linhas = daObra.filter((l) => l.natureza !== 'receber' || aba !== 'pagar').sort((a, b) => a.competencia.localeCompare(b.competencia))
    await baixarArquivo(gerarXlsx('Lançamentos', [['Obra', 'Natureza', 'Categoria', 'Descrição', 'Competência', 'Vencimento', 'Situação', 'Valor', 'Liquidado em', 'Valor liquidado', 'Documento', 'Origem'],
      ...linhas.map((l) => [nomeObra.get(l.obra_id) ?? '', l.natureza === 'pagar' ? 'A pagar' : 'A receber', CATEGORIAS_LANCAMENTO[l.categoria], l.descricao, fData(l.competencia), fData(l.vencimento), SITUACAO[l.situacao].rotulo, Number(l.valor), fData(l.data_liquidacao), l.valor_liquidado != null ? Number(l.valor_liquidado) : null, l.documento ?? '', l.origem_tipo === 'pedido' ? 'Pedido de compra' : l.origem_tipo === 'medicao' ? 'Medição' : 'Manual'])],
    [24, 11, 18, 40, 12, 12, 11, 14, 12, 14, 16, 16]), `financeiro-${obraId ? (nomeObra.get(obraId) ?? 'obra').replace(/[^\w-]+/g, '_') : 'todas'}.xlsx`)
  }
  const sel = aberto ? dados.lancamentos.find((l) => l.id === aberto) : null
  return (
    <div className="space-y-4">
      <Cabecalho titulo="Financeiro" subtitulo="Contas a pagar e a receber por obra, com pedidos de compra e medições faturadas entrando automaticamente."
        acoes={<>{ctx.podeVer && <Botao variante="secundario" icone={<FileSpreadsheet className="size-4" />} onClick={() => exportar()}>Excel</Botao>}
          {criar && aba !== 'resumo' && <Botao icone={<Plus className="size-4" />} onClick={() => setForm({ l: novo(aba), novo: true })}>Novo lançamento</Botao>}</>} />
      <div className="flex flex-wrap items-center gap-2">
        <Selecao aria-label="Obra" value={obraId} onChange={(e) => set({ obra: e.target.value })} className="max-w-64"><option value="">Todas as obras</option>{dados.obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>
        <Abas abas={[{ id: 'resumo', rotulo: 'Resumo' }, { id: 'pagar', rotulo: 'A pagar' }, { id: 'receber', rotulo: 'A receber' }]} ativa={aba} aoMudar={(a) => set({ aba: a })} />
      </div>
      {(resumo.vencidosPagar > 0 || resumo.vencidosReceber > 0) && <Alerta tipo="aviso">Vencidos: {moeda(resumo.vencidosPagar)} a pagar e {moeda(resumo.vencidosReceber)} a receber.</Alerta>}
      {aba === 'resumo' ? <Resumo r={resumo} /> : <>
        <Selecao aria-label="Situação" value={sit} onChange={(e) => set({ situacao: e.target.value })} className="max-w-48"><option value="pendentes">Pendentes</option><option value="liquidado">Liquidados</option><option value="cancelado">Cancelados</option><option value="todos">Todos</option></Selecao>
        {lista.length === 0 ? <Vazio icone={<Wallet className="size-8" />} titulo="Nenhum lançamento" texto={aba === 'pagar' ? 'Pedidos de compra aprovados entram aqui automaticamente; lance também mão de obra, serviços e despesas.' : 'Medições faturadas entram aqui automaticamente.'} /> : (
          <ul className="space-y-2" aria-label={aba === 'pagar' ? 'Contas a pagar' : 'Contas a receber'}>{lista.map((l) => {
            const vencido = (l.situacao === 'aberto' || l.situacao === 'previsto') && !!l.vencimento && l.vencimento < hoje
            return <li key={l.id}><button className="w-full rounded-xl border border-borda bg-superficie p-3 text-left hover:border-primaria" onClick={() => setAberto(l.id)}>
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{l.descricao}</p><div className="flex gap-1">{vencido && <Selo className="bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200">Vencido</Selo>}<Selo className={SITUACAO[l.situacao].cor}>{SITUACAO[l.situacao].rotulo}</Selo><SeloSync estado={l._sync} compacto /></div></div>
              <p className="text-sm text-suave">{nomeObra.get(l.obra_id)} · {CATEGORIAS_LANCAMENTO[l.categoria]} · <strong className="text-texto">{moeda(l.valor)}</strong>{l.vencimento ? ` · vence ${fData(l.vencimento)}` : ''}{l.origem_tipo ? ` · ${l.origem_tipo === 'pedido' ? 'pedido de compra' : 'medição'}` : ''}</p>
            </button></li>
          })}</ul>)}
        <p className="text-sm text-suave">Total listado: <strong className="text-texto">{moeda(lista.filter((l) => l.situacao !== 'cancelado').reduce((a, l) => a + Number(l.valor), 0))}</strong></p>
      </>}
      {sel && <LancamentoDetalhe l={sel} obra={nomeObra.get(sel.obra_id) ?? ''} fornecedor={dados.fornecedores.find((f) => f.id === sel.fornecedor_id)?.nome} aoEditar={() => { setForm({ l: sel, novo: false }); setAberto(null) }} aoFechar={() => setAberto(null)} />}
      {form && <LancamentoForm inicial={form.l} novo={form.novo} obras={dados.obras} fornecedores={dados.fornecedores.filter((f) => !f.arquivado_em)} aoFechar={() => setForm(null)} />}
    </div>
  )
}
const sumOrNull = (v: (number | null | undefined)[]) => (v.some((x) => x != null) ? v.reduce<number>((a, x) => a + Number(x ?? 0), 0) : null)

function Resumo({ r }: { r: ReturnType<typeof resumoFinanceiro> }) {
  const base = r.orcamento ?? null
  const pct = (v: number) => (base ? `${((v / base) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% do orçamento` : undefined)
  const t = (rotulo: string, valor: number | null, detalhe?: string) => <div className="rounded-xl border border-borda bg-superficie p-3"><p className="text-xs text-suave">{rotulo}</p><p className="text-lg font-semibold">{moeda(valor)}</p>{detalhe && <p className="text-xs text-suave">{detalhe}</p>}</div>
  return (
    <div className="space-y-4" aria-label="Resumo financeiro">
      <section><h2 className="mb-2 font-semibold">Receita</h2><div className="grid gap-2 sm:grid-cols-4">
        {t('Valor contratado', r.contratado, r.margemPrevista != null ? `margem prevista ${r.margemPrevista.toLocaleString('pt-BR')}%` : 'informe em Obras → Financeiro')}
        {t('Planilha de medição', r.planilha)}{t('Medido e aprovado', r.medido, r.planilha ? `${((r.medido / r.planilha) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% da planilha` : undefined)}
        {t('Recebido', r.recebido, r.aReceber ? `${moeda(r.aReceber)} a receber` : undefined)}</div></section>
      <section><h2 className="mb-2 font-semibold">Custo</h2><div className="grid gap-2 sm:grid-cols-4">
        {t('Orçamento previsto', r.orcamento, r.orcamento == null ? 'informe em Obras → Financeiro' : undefined)}{t('Comprometido', r.comprometido, pct(r.comprometido))}{t('Pago', r.pago, pct(r.pago))}{t('A pagar', r.aPagar)}</div></section>
      <section><h2 className="mb-2 font-semibold">Caixa da obra</h2><div className="grid gap-2 sm:grid-cols-2">{t('Recebido − pago', r.saldoCaixa, r.saldoCaixa < 0 ? 'a obra está consumindo caixa' : undefined)}</div></section>
      {r.consumoOrcamento != null && r.consumoOrcamento > 100 && <Alerta tipo="erro">O comprometido passou do orçamento previsto ({r.consumoOrcamento.toLocaleString('pt-BR')}%).</Alerta>}
      {r.porCategoria.length > 0 && <section><h2 className="mb-2 font-semibold">Custo por categoria</h2>
        <div className="overflow-x-auto rounded-xl border border-borda bg-superficie"><table className="w-full text-sm" aria-label="Custo por categoria"><thead><tr className="text-left text-suave"><th className="p-2">Categoria</th><th className="text-right">Comprometido</th><th className="text-right">Pago</th><th className="p-2 text-right">Participação</th></tr></thead>
          <tbody>{r.porCategoria.map((c) => <tr key={c.categoria} className="border-t border-borda"><td className="p-2">{CATEGORIAS_LANCAMENTO[c.categoria as CategoriaLancamento] ?? c.categoria}</td><td className="text-right">{moeda(c.previsto)}</td><td className="text-right">{moeda(c.pago)}</td>
            <td className="p-2"><div className="flex items-center justify-end gap-2"><span className="h-2 rounded bg-primaria" style={{ width: `${Math.max(4, (c.previsto / (r.comprometido || 1)) * 80)}px` }} aria-hidden />{((c.previsto / (r.comprometido || 1)) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</div></td></tr>)}</tbody></table></div></section>}
      <p className="text-xs text-suave">Os números vêm só dos lançamentos registrados, das medições aprovadas e dos valores informados na obra. Não há estimativa nem dado de exemplo.</p>
    </div>
  )
}

function LancamentoDetalhe({ l, obra, fornecedor, aoEditar, aoFechar }: { l: Lancamento; obra: string; fornecedor?: string; aoEditar: () => void; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const ctx = useContextoModulo('financeiro')
  const [modo, setModo] = useState<'liquidar' | 'estornar' | 'cancelar' | null>(null)
  const [dt, setDt] = useState(hojeISO())
  const [valor, setValor] = useState(String(l.valor))
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  async function aplicar() {
    setErro(null)
    let novo: Lancamento
    if (modo === 'liquidar') {
      if (!dt || dt > hojeISO()) return setErro('Data de liquidação até hoje.')
      if (!(Number(valor) > 0)) return setErro('Informe o valor pago/recebido.')
      novo = { ...l, situacao: 'liquidado', data_liquidacao: dt, valor_liquidado: Number(valor) }
    } else if (modo === 'estornar') novo = { ...l, situacao: 'aberto', data_liquidacao: null, valor_liquidado: null, motivo_status: motivo.trim() }
    else novo = { ...l, situacao: 'cancelado', motivo_status: motivo.trim() }
    try {
      await motor!.editar('lancamentos', l as never, novo as never, { novoItem: true })
      if (online) void sincronizarAgora()
      setModo(null); setMotivo('')
    } catch (e) { setErro(mensagemErro(e)) }
  }
  const pendente = l.situacao === 'aberto' || l.situacao === 'previsto'
  return (
    <Modal aberto aoFechar={aoFechar} titulo={l.natureza === 'pagar' ? 'Conta a pagar' : 'Conta a receber'}
      rodape={ctx.podeEditar && <>
        {pendente && !l.origem_id && <Botao variante="secundario" onClick={aoEditar}>Editar</Botao>}
        {pendente && <Botao onClick={() => setModo('liquidar')}>{l.natureza === 'pagar' ? 'Registrar pagamento' : 'Registrar recebimento'}</Botao>}
        {l.situacao === 'liquidado' && <Botao variante="secundario" onClick={() => setModo('estornar')}>Estornar liquidação</Botao>}
        {pendente && <Botao variante="secundario" onClick={() => setModo('cancelar')}>Cancelar</Botao>}
      </>}>
      <div className="space-y-2 text-sm">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <p className="text-base font-medium">{l.descricao}</p>
        <p><Selo className={SITUACAO[l.situacao].cor}>{SITUACAO[l.situacao].rotulo}</Selo> {obra} · {CATEGORIAS_LANCAMENTO[l.categoria]}</p>
        <dl className="grid grid-cols-2 gap-1">
          <dt className="text-suave">Valor</dt><dd className="font-semibold">{moeda(l.valor)}</dd>
          <dt className="text-suave">Competência</dt><dd>{fData(l.competencia)}</dd>
          <dt className="text-suave">Vencimento</dt><dd>{fData(l.vencimento)}</dd>
          {l.data_liquidacao && <><dt className="text-suave">Liquidado em</dt><dd>{fData(l.data_liquidacao)} · {moeda(l.valor_liquidado)}</dd></>}
          {fornecedor && <><dt className="text-suave">Fornecedor</dt><dd>{fornecedor}</dd></>}
          {l.documento && <><dt className="text-suave">Documento</dt><dd>{l.documento}</dd></>}
          <dt className="text-suave">Origem</dt><dd>{l.origem_tipo === 'pedido' ? 'Pedido de compra aprovado' : l.origem_tipo === 'medicao' ? 'Medição faturada' : 'Lançamento manual'}</dd>
        </dl>
        {l.origem_id && <p className="text-xs text-suave">Valor gerado pelo sistema: para mudar, altere o pedido ou a medição de origem.</p>}
        {l.motivo_status && <Alerta tipo={l.situacao === 'cancelado' ? 'erro' : 'info'}>Motivo: {l.motivo_status}</Alerta>}
        {l.observacoes && <p><span className="text-suave">Observações:</span> {l.observacoes}</p>}
        {modo === 'liquidar' && <div className="grid gap-2 rounded-lg border border-borda p-3 sm:grid-cols-2">
          <Campo rotulo="Data">{(i) => <Entrada id={i} type="date" max={hojeISO()} value={dt} onChange={(e) => setDt(e.target.value)} />}</Campo>
          <Campo rotulo="Valor (R$)">{(i) => <Entrada id={i} type="number" min={0} step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} />}</Campo>
          <Botao onClick={aplicar}>Confirmar</Botao></div>}
        {(modo === 'estornar' || modo === 'cancelar') && <div className="space-y-2 rounded-lg border border-amber-300 p-3">
          <Campo rotulo={modo === 'estornar' ? 'Motivo do estorno' : 'Motivo do cancelamento'} obrigatorio>{(i) => <AreaTexto id={i} rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <Botao variante="perigo" disabled={motivo.trim().length < 5} onClick={aplicar}>Confirmar</Botao></div>}
      </div>
    </Modal>
  )
}

function LancamentoForm({ inicial, novo, obras, fornecedores, aoFechar }: { inicial: Lancamento; novo: boolean; obras: { id: string; nome: string }[]; fornecedores: { id: string; nome: string }[]; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [f, setF] = useState({ ...inicial, valor: novo ? '' : String(inicial.valor) } as unknown as Record<string, string | null>)
  const [erro, setErro] = useState<string | null>(null)
  const set = (p: Record<string, string | null>) => setF((x) => ({ ...x, ...p }))
  async function salvar() {
    setErro(null)
    const reg = { ...inicial, obra_id: String(f.obra_id), categoria: f.categoria as CategoriaLancamento, descricao: String(f.descricao ?? '').trim(), valor: Number(f.valor), competencia: String(f.competencia), vencimento: f.vencimento || null,
      situacao: f.situacao as SituacaoLancamento, documento: String(f.documento ?? '').trim() || null, fornecedor_id: f.fornecedor_id || null, observacoes: String(f.observacoes ?? '').trim() || null }
    if (!reg.obra_id) return setErro('Escolha a obra.')
    if (reg.descricao.length < 3) return setErro('Descreva o lançamento.')
    if (!(reg.valor > 0)) return setErro('Valor maior que zero.')
    if (!reg.competencia) return setErro('Informe a competência.')
    try {
      if (novo) await motor!.criar('lancamentos', reg as never); else await motor!.editar('lancamentos', inicial as never, reg as never)
      if (online) void sincronizarAgora()
      aoFechar()
    } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`${novo ? 'Novo lançamento' : 'Editar lançamento'} ${inicial.natureza === 'pagar' ? 'a pagar' : 'a receber'}`} rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={salvar}>Salvar</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Obra">{(i) => <Selecao id={i} value={String(f.obra_id)} disabled={!novo} onChange={(e) => set({ obra_id: e.target.value })}>{obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>}</Campo>
          <Campo rotulo="Categoria">{(i) => <Selecao id={i} value={String(f.categoria)} onChange={(e) => set({ categoria: e.target.value })}>{Object.entries(CATEGORIAS_LANCAMENTO).filter(([k]) => k !== 'medicao').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>}</Campo>
          <Campo rotulo="Descrição" obrigatorio className="sm:col-span-2">{(i) => <Entrada id={i} value={String(f.descricao ?? '')} onChange={(e) => set({ descricao: e.target.value })} maxLength={300} />}</Campo>
          <Campo rotulo="Valor (R$)" obrigatorio>{(i) => <Entrada id={i} type="number" min={0} step="0.01" value={String(f.valor)} onChange={(e) => set({ valor: e.target.value })} />}</Campo>
          <Campo rotulo="Situação">{(i) => <Selecao id={i} value={String(f.situacao)} onChange={(e) => set({ situacao: e.target.value })}><option value="aberto">Em aberto</option><option value="previsto">Previsto</option></Selecao>}</Campo>
          <Campo rotulo="Competência" obrigatorio>{(i) => <Entrada id={i} type="date" value={String(f.competencia ?? '')} onChange={(e) => set({ competencia: e.target.value })} />}</Campo>
          <Campo rotulo="Vencimento">{(i) => <Entrada id={i} type="date" value={String(f.vencimento ?? '')} onChange={(e) => set({ vencimento: e.target.value })} />}</Campo>
          {inicial.natureza === 'pagar' && <Campo rotulo="Fornecedor">{(i) => <Selecao id={i} value={String(f.fornecedor_id ?? '')} onChange={(e) => set({ fornecedor_id: e.target.value })}><option value="">—</option>{fornecedores.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</Selecao>}</Campo>}
          <Campo rotulo="Documento (NF, boleto)">{(i) => <Entrada id={i} value={String(f.documento ?? '')} onChange={(e) => set({ documento: e.target.value })} maxLength={80} />}</Campo>
        </div>
        <Campo rotulo="Observações">{(i) => <AreaTexto id={i} rows={2} value={String(f.observacoes ?? '')} onChange={(e) => set({ observacoes: e.target.value })} />}</Campo>
      </div>
    </Modal>
  )
}
