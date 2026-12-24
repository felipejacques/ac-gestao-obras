import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { CheckCircle2, ClipboardPaste, FileDown, FileSpreadsheet, Plus, Ruler, Send, XCircle } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fData, dataHora } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { boletim, lerPlanilhaColada, medidoAcumulado, ordenarItens, totaisMedicao, valorContrato } from '../../lib/medicoes'
import { STATUS_MEDICAO, UNIDADES, type ContratoItem, type Medicao, type MedicaoItem, type StatusMedicao } from '../../lib/types'
import { Abas, Alerta, AreaTexto, Botao, Cabecalho, Campo, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { useContextoModulo } from '../atividades/Atividades'
import { moeda, qtd } from '../suprimentos/comum'

export function StatusMedicaoSelo({ s }: { s: StatusMedicao }) { return <Selo className={STATUS_MEDICAO[s].cor}>{STATUS_MEDICAO[s].rotulo}</Selo> }

export function MedicoesPagina() {
  const { db, empresa } = useAuth()
  const ctx = useContextoModulo('medicoes')
  const [params, setParams] = useSearchParams()
  const eid = empresa?.id ?? ''
  const dados = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [obras, itens, medicoes, medItens, pessoas, clientes] = await Promise.all([
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em).sortBy('nome'), db.contratoItens.where('empresa_id').equals(eid).toArray(),
      db.medicoes.where('empresa_id').equals(eid).toArray(), db.medicaoItens.where('empresa_id').equals(eid).toArray(), db.diretorio.where('empresa_id').equals(eid).toArray(), db.clientes.where('empresa_id').equals(eid).toArray(),
    ])
    return { obras, itens, medicoes, medItens, pessoas, clientes }
  }, [db, eid])
  const obraId = params.get('obra') || dados?.obras[0]?.id || ''
  const aba = (params.get('aba') === 'planilha' ? 'planilha' : 'medicoes') as 'planilha' | 'medicoes'
  const ir = (p: Record<string, string>) => setParams({ obra: obraId, aba, ...p }, { replace: true })
  const [nova, setNova] = useState(false)
  const [aberta, setAberta] = useState<string | null>(null)
  if (!dados || !empresa) return null
  if (!dados.obras.length) return <><Cabecalho titulo="Medições" /><Vazio icone={<Ruler className="size-8" />} titulo="Nenhuma obra disponível" texto="As medições são feitas por obra." /></>
  const itens = dados.itens.filter((i) => i.obra_id === obraId && !i.arquivado_em).sort(ordenarItens)
  const meds = dados.medicoes.filter((m) => m.obra_id === obraId).sort((a, b) => b.periodo_inicio.localeCompare(a.periodo_inicio))
  const interno = ctx.tipoPerfil === 'interno'
  const editar = interno && ctx.podeEditar
  const sel = aberta ? dados.medicoes.find((m) => m.id === aberta) : null
  const aguardando = meds.filter((m) => m.status === 'enviada')
  const medidoAprovado = meds.filter((m) => m.status === 'aprovada' || m.status === 'faturada').reduce((a, m) => a + Number(m.valor_bruto ?? 0), 0)
  const contrato = valorContrato(itens)
  return (
    <div className="space-y-4">
      <Cabecalho titulo="Medições" subtitulo="Planilha contratual, boletins de medição e aprovação do cliente."
        acoes={editar && aba === 'medicoes' && itens.length > 0 && <Botao icone={<Plus className="size-4" />} onClick={() => setNova(true)}>Nova medição</Botao>} />
      <div className="flex flex-wrap items-center gap-2">
        <Selecao aria-label="Obra" value={obraId} onChange={(e) => setParams({ obra: e.target.value, aba }, { replace: true })} className="max-w-64">{dados.obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>
        <Abas abas={[{ id: 'medicoes', rotulo: `Medições (${meds.length})` }, { id: 'planilha', rotulo: `Planilha contratual (${itens.length})` }]} ativa={aba} aoMudar={(a) => setParams({ obra: obraId, aba: a }, { replace: true })} />
      </div>
      <div className="grid gap-2 sm:grid-cols-3" aria-label="Resumo da obra">
        <Indicador rotulo="Valor da planilha" valor={moeda(contrato)} />
        <Indicador rotulo="Medido e aprovado" valor={moeda(medidoAprovado)} detalhe={contrato ? `${((medidoAprovado / contrato) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% da planilha` : undefined} />
        <Indicador rotulo="Saldo a medir" valor={moeda(Math.max(0, contrato - medidoAprovado))} />
      </div>
      {aguardando.length > 0 && ctx.podeAprovar && <Alerta tipo="aviso">{aguardando.length} medição(ões) aguardando sua aprovação.</Alerta>}
      {aba === 'planilha'
        ? <Planilha obraId={obraId} itens={itens} meds={dados.medicoes} medItens={dados.medItens} editar={editar} />
        : meds.length === 0
          ? <Vazio icone={<Ruler className="size-8" />} titulo="Nenhuma medição nesta obra" texto={itens.length ? 'Crie a primeira medição do período.' : 'Cadastre primeiro a planilha contratual (aba ao lado).'} acao={!itens.length && editar ? <Botao variante="secundario" onClick={() => ir({ aba: 'planilha' })}>Ir para a planilha</Botao> : undefined} />
          : <ul className="space-y-2" aria-label="Medições">{meds.map((m) => {
            const t = m.status === 'rascunho' ? totaisMedicao(boletim(m, dados.itens, dados.medicoes, dados.medItens), m.retencao_percentual) : null
            return <li key={m.id}><button className="w-full rounded-xl border border-borda bg-superficie p-3 text-left hover:border-primaria" onClick={() => setAberta(m.id)}>
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{m.numero ? `Medição ${m.numero}` : 'Medição (número ao sincronizar)'} · {fData(m.periodo_inicio)} a {fData(m.periodo_fim)}</p>
                <div className="flex gap-1"><StatusMedicaoSelo s={m.status} /><SeloSync estado={m._sync} compacto /></div></div>
              <p className="text-sm text-suave">{t ? <>Prévia (rascunho): <strong className="text-texto">{moeda(t.bruto)}</strong></> : <>Bruto <strong className="text-texto">{moeda(m.valor_bruto)}</strong> · líquido {moeda(m.valor_liquido)}</>}</p>
            </button></li>
          })}</ul>}
      {nova && <NovaMedicao obraId={obraId} meds={meds} aoFechar={(id) => { setNova(false); if (id) setAberta(id) }} />}
      {sel && <MedicaoDetalhe m={sel} dados={dados} aoFechar={() => setAberta(null)} />}
    </div>
  )
}

function Indicador({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return <div className="rounded-xl border border-borda bg-superficie p-3"><p className="text-xs text-suave">{rotulo}</p><p className="text-lg font-semibold">{valor}</p>{detalhe && <p className="text-xs text-suave">{detalhe}</p>}</div>
}

// ------------------------------------------------------------------ planilha contratual
function Planilha({ obraId, itens, meds, medItens, editar }: { obraId: string; itens: ContratoItem[]; meds: Medicao[]; medItens: MedicaoItem[]; editar: boolean }) {
  const [form, setForm] = useState<{ i: ContratoItem; novo: boolean } | null>(null)
  const [colar, setColar] = useState(false)
  const { empresa } = useAuth()
  const novo = (): ContratoItem => ({ id: crypto.randomUUID(), empresa_id: empresa!.id, obra_id: obraId, codigo: null, descricao: '', unidade: 'm²', quantidade: 0, preco_unitario: 0, ordem: itens.length + 1, aditivo: false, arquivado_em: null, motivo_arquivamento: null, versao: 0 } as ContratoItem)
  return (
    <section className="space-y-2" aria-label="Planilha contratual">
      {editar && <div className="flex flex-wrap gap-2"><Botao variante="secundario" icone={<Plus className="size-4" />} onClick={() => setForm({ i: novo(), novo: true })}>Adicionar item</Botao>
        <Botao variante="secundario" icone={<ClipboardPaste className="size-4" />} onClick={() => setColar(true)}>Colar do Excel</Botao></div>}
      {itens.length === 0 ? <Vazio titulo="Planilha vazia" texto={editar ? 'Cadastre os itens do contrato (código, descrição, unidade, quantidade e preço unitário) ou cole do Excel.' : 'A planilha desta obra ainda não foi cadastrada.'} /> : (
        <div className="overflow-x-auto rounded-xl border border-borda bg-superficie"><table className="w-full text-sm" aria-label="Itens do contrato">
          <thead><tr className="text-left text-suave"><th className="p-2">Item</th><th>Descrição</th><th>Un.</th><th className="text-right">Quantidade</th><th className="text-right">Preço unit.</th><th className="text-right">Total</th><th className="p-2 text-right">Medido</th></tr></thead>
          <tbody>{itens.map((i) => {
            const med = medidoAcumulado(i.id, meds, medItens)
            return <tr key={i.id} className={`border-t border-borda ${editar ? 'cursor-pointer hover:bg-fundo' : ''}`} onClick={() => editar && setForm({ i, novo: false })}>
              <td className="p-2">{i.codigo ?? '—'}</td><td>{i.descricao}{i.aditivo && <Selo className="ml-1 bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200">Aditivo</Selo>} <SeloSync estado={i._sync} compacto /></td><td>{i.unidade}</td>
              <td className="text-right">{qtd(i.quantidade)}</td><td className="text-right">{moeda(i.preco_unitario)}</td><td className="text-right">{moeda(Number(i.quantidade) * Number(i.preco_unitario))}</td>
              <td className="p-2 text-right">{qtd(med)} ({Number(i.quantidade) ? ((med / Number(i.quantidade)) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : 0}%)</td></tr>
          })}</tbody>
          <tfoot><tr className="border-t border-borda font-semibold"><td colSpan={5} className="p-2 text-right">Total da planilha</td><td className="text-right">{moeda(valorContrato(itens))}</td><td /></tr></tfoot>
        </table></div>)}
      <p className="text-xs text-suave">Item que já entrou em medição aprovada não muda quantidade, unidade nem preço: lance um item de aditivo. O servidor aplica essa regra.</p>
      {form && <ItemForm inicial={form.i} novo={form.novo} medido={form.novo ? 0 : medidoAcumulado(form.i.id, meds, medItens)} aoFechar={() => setForm(null)} />}
      {colar && <ColarPlanilha obraId={obraId} proximaOrdem={itens.length + 1} aoFechar={() => setColar(false)} />}
    </section>
  )
}

function ItemForm({ inicial, novo, medido, aoFechar }: { inicial: ContratoItem; novo: boolean; medido: number; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [f, setF] = useState({ ...inicial, quantidade: novo ? '' : String(inicial.quantidade), preco_unitario: novo ? '' : String(inicial.preco_unitario) } as unknown as Record<string, string | boolean | null>)
  const [motivo, setMotivo] = useState('')
  const [arquivar, setArquivar] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const set = (p: Record<string, string | boolean | null>) => setF((x) => ({ ...x, ...p }))
  async function salvar(arq = false) {
    setErro(null)
    const reg = { ...inicial, codigo: String(f.codigo ?? '').trim() || null, descricao: String(f.descricao).trim(), unidade: String(f.unidade), quantidade: Number(f.quantidade), preco_unitario: Number(f.preco_unitario), aditivo: Boolean(f.aditivo),
      ...(arq ? { arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo.trim() } : {}) }
    if (reg.descricao.length < 2) return setErro('Informe a descrição.')
    if (!(reg.quantidade > 0) || !(reg.preco_unitario >= 0) || Number.isNaN(reg.preco_unitario)) return setErro('Quantidade maior que zero e preço unitário válido.')
    if (reg.quantidade < medido) return setErro(`Já foram medidos ${qtd(medido)} ${reg.unidade}: a quantidade não pode ser menor.`)
    if (arq && medido > 0) return setErro('Item com medição não pode ser arquivado.')
    try {
      if (novo) await motor!.criar('contratoItens', reg as never); else await motor!.editar('contratoItens', inicial as never, reg as never)
      if (online) void sincronizarAgora()
      aoFechar()
    } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={novo ? 'Novo item da planilha' : 'Editar item da planilha'} rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={() => salvar()}>Salvar</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        {medido > 0 && <Alerta>Medido até agora: {qtd(medido)} {inicial.unidade}. Se houver medição aprovada, quantidade, unidade e preço ficam travados.</Alerta>}
        <div className="grid gap-3 sm:grid-cols-4">
          <Campo rotulo="Código">{(i) => <Entrada id={i} value={String(f.codigo ?? "")} onChange={(e) => set({ codigo: e.target.value })} maxLength={30} placeholder="1.1" />}</Campo>
          <Campo rotulo="Descrição" obrigatorio className="sm:col-span-3">{(i) => <Entrada id={i} value={String(f.descricao)} onChange={(e) => set({ descricao: e.target.value })} maxLength={300} />}</Campo>
          <Campo rotulo="Unidade">{(i) => <Selecao id={i} value={String(f.unidade)} onChange={(e) => set({ unidade: e.target.value })}>{[...new Set([...UNIDADES, String(f.unidade)])].map((u) => <option key={u}>{u}</option>)}</Selecao>}</Campo>
          <Campo rotulo="Quantidade" obrigatorio>{(i) => <Entrada id={i} type="number" min={0} step="0.001" value={String(f.quantidade)} onChange={(e) => set({ quantidade: e.target.value })} />}</Campo>
          <Campo rotulo="Preço unitário (R$)" obrigatorio>{(i) => <Entrada id={i} type="number" min={0} step="0.01" value={String(f.preco_unitario)} onChange={(e) => set({ preco_unitario: e.target.value })} />}</Campo>
          <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={Boolean(f.aditivo)} onChange={(e) => set({ aditivo: e.target.checked })} /> Aditivo</label>
        </div>
        <p className="text-sm text-suave">Total do item: <strong className="text-texto">{moeda((Number(f.quantidade) || 0) * (Number(f.preco_unitario) || 0))}</strong></p>
        {!novo && medido === 0 && (arquivar
          ? <div className="space-y-2 rounded-lg border border-amber-300 p-3"><Campo rotulo="Motivo do arquivamento" obrigatorio>{(i) => <Entrada id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo><Botao variante="perigo" disabled={motivo.trim().length < 5} onClick={() => salvar(true)}>Confirmar arquivamento</Botao></div>
          : <Botao variante="secundario" onClick={() => setArquivar(true)}>Arquivar item</Botao>)}
      </div>
    </Modal>
  )
}

function ColarPlanilha({ obraId, proximaOrdem, aoFechar }: { obraId: string; proximaOrdem: number; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora, empresa } = useAuth()
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const r = useMemo(() => lerPlanilhaColada(texto), [texto])
  async function importar() {
    setErro(null)
    try {
      let k = proximaOrdem
      for (const l of r.ok) await motor!.criar('contratoItens', { id: crypto.randomUUID(), empresa_id: empresa!.id, obra_id: obraId, ...l, ordem: k++, aditivo: false, arquivado_em: null, motivo_arquivamento: null } as never)
      if (online) void sincronizarAgora()
      aoFechar()
    } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo="Colar planilha do Excel" rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao disabled={!r.ok.length} onClick={importar}>Importar {r.ok.length} item(ns)</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <p className="text-sm">Copie no Excel as colunas <strong>código, descrição, unidade, quantidade, preço unitário</strong> (nessa ordem) e cole abaixo. A linha de cabeçalho é ignorada.</p>
        <Campo rotulo="Linhas copiadas">{(i) => <AreaTexto id={i} rows={8} value={texto} onChange={(e) => setTexto(e.target.value)} className="font-mono text-xs" />}</Campo>
        {texto && <p className="text-sm">{r.ok.length} item(ns) válidos, total {moeda(r.ok.reduce((a, l) => a + l.quantidade * l.preco_unitario, 0))}.</p>}
        {r.erros.length > 0 && <Alerta tipo="aviso">{r.erros.slice(0, 5).join(' · ')}{r.erros.length > 5 ? ` e mais ${r.erros.length - 5}` : ''}</Alerta>}
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ medição
function NovaMedicao({ obraId, meds, aoFechar }: { obraId: string; meds: Medicao[]; aoFechar: (id?: string) => void }) {
  const { motor, online, sincronizarAgora, empresa } = useAuth()
  const ultima = meds.filter((m) => m.status !== 'cancelada' && m.status !== 'reprovada').sort((a, b) => b.periodo_fim.localeCompare(a.periodo_fim))[0]
  const inicio = ultima ? new Date(new Date(ultima.periodo_fim + 'T12:00:00').getTime() + 864e5).toISOString().slice(0, 10) : ''
  const [f, setF] = useState({ ini: inicio, fim: '', ret: String(ultima?.retencao_percentual ?? 0), obs: '' })
  const [erro, setErro] = useState<string | null>(null)
  async function criar() {
    setErro(null)
    if (!f.ini || !f.fim || f.fim < f.ini) return setErro('Informe o período (fim igual ou depois do início).')
    const ret = Number(f.ret)
    if (!(ret >= 0 && ret <= 30)) return setErro('Retenção entre 0% e 30%.')
    if (meds.some((m) => !['cancelada', 'reprovada'].includes(m.status) && m.periodo_inicio <= f.fim && m.periodo_fim >= f.ini)) return setErro('O período se sobrepõe a outra medição desta obra.')
    const id = crypto.randomUUID()
    try {
      await motor!.criar('medicoes', { id, empresa_id: empresa!.id, obra_id: obraId, periodo_inicio: f.ini, periodo_fim: f.fim, retencao_percentual: ret, status: 'rascunho', motivo_status: null, observacoes: f.obs.trim() || null, arquivado_em: null, motivo_arquivamento: null } as never)
      if (online) void sincronizarAgora()
      aoFechar(id)
    } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={() => aoFechar()} titulo="Nova medição" rodape={<><Botao variante="secundario" onClick={() => aoFechar()}>Cancelar</Botao><Botao onClick={criar}>Criar rascunho</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="Início do período" obrigatorio>{(i) => <Entrada id={i} type="date" value={f.ini} onChange={(e) => setF({ ...f, ini: e.target.value })} />}</Campo>
          <Campo rotulo="Fim do período" obrigatorio>{(i) => <Entrada id={i} type="date" value={f.fim} onChange={(e) => setF({ ...f, fim: e.target.value })} />}</Campo>
          <Campo rotulo="Retenção contratual (%)">{(i) => <Entrada id={i} type="number" min={0} max={30} step="0.01" value={f.ret} onChange={(e) => setF({ ...f, ret: e.target.value })} />}</Campo>
        </div>
        <Campo rotulo="Observações">{(i) => <AreaTexto id={i} rows={2} value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} />}</Campo>
      </div>
    </Modal>
  )
}

interface DadosMed { obras: { id: string; nome: string; cliente_id?: string | null }[]; itens: ContratoItem[]; medicoes: Medicao[]; medItens: MedicaoItem[]; pessoas: { nome: string; user_id?: string | null }[]; clientes: { id: string; nome: string }[] }
function MedicaoDetalhe({ m, dados, aoFechar }: { m: Medicao; dados: DadosMed; aoFechar: () => void }) {
  const { db, motor, online, sincronizarAgora, pode, empresa, logoUrl, membro } = useAuth()
  const ctx = useContextoModulo('medicoes')
  const linhas = boletim(m, dados.itens, dados.medicoes, dados.medItens)
  const [q, setQ] = useState<Record<string, string>>(Object.fromEntries(linhas.map((l) => [l.item.id, l.medicaoItem ? String(l.medicaoItem.quantidade) : ''])))
  const [acao, setAcao] = useState<StatusMedicao | null>(null)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const interno = ctx.tipoPerfil === 'interno'
  const editavel = m.status === 'rascunho' && interno && ctx.podeEditar
  const vivas = editavel ? linhas.map((l) => { const p = Number(q[l.item.id] || 0); return { ...l, periodo: p, valorPeriodo: Math.round(p * Number(l.item.preco_unitario) * 100) / 100 } }) : linhas
  const t = totaisMedicao(vivas, m.retencao_percentual)
  const alteradas = linhas.filter((l) => (q[l.item.id] ?? '') !== (l.medicaoItem ? String(l.medicaoItem.quantidade) : ''))
  const aprovador = dados.pessoas.find((p) => p.user_id === m.aprovada_por)?.nome ?? (m.aprovada_por ? 'cliente' : null)
  async function salvarQuantidades(): Promise<boolean> {
    setErro(null); setOk(null)
    for (const l of alteradas) {
      const v = Number(q[l.item.id] || 0)
      if (v < 0 || Number.isNaN(v)) { setErro(`Quantidade inválida em ${l.item.codigo ?? l.item.descricao}.`); return false }
      const outros = medidoAcumulado(l.item.id, dados.medicoes, dados.medItens, m.id)
      if (outros + v > Number(l.item.quantidade) + 1e-9) { setErro(`${l.item.codigo ?? l.item.descricao}: acumulado ${qtd(outros + v)} passaria do contratado ${qtd(l.item.quantidade)} ${l.item.unidade}. Lance um aditivo na planilha.`); return false }
    }
    try {
      for (const l of alteradas) {
        const v = Number(q[l.item.id] || 0)
        if (l.medicaoItem) await motor!.editar('medicaoItens', l.medicaoItem as never, { ...l.medicaoItem, quantidade: v } as never)
        else if (v > 0) await motor!.criar('medicaoItens', { id: crypto.randomUUID(), empresa_id: m.empresa_id, obra_id: m.obra_id, medicao_id: m.id, contrato_item_id: l.item.id, quantidade: v, observacao: null } as never)
      }
      if (online) void sincronizarAgora()
      setOk('Quantidades salvas.')
      return true
    } catch (e) { setErro(mensagemErro(e)); return false }
  }
  async function mudar(para: StatusMedicao, mot?: string) {
    setErro(null)
    if (para === 'enviada') {
      if (alteradas.length && !(await salvarQuantidades())) return
      if (t.bruto <= 0) return setErro('Lance ao menos uma quantidade antes de enviar.')
    }
    try {
      await motor!.editar('medicoes', m as never, { ...m, status: para, motivo_status: mot ?? null } as never, { novoItem: true })
      if (online) void sincronizarAgora()
      setAcao(null); setMotivo('')
    } catch (e) { setErro(mensagemErro(e)) }
  }
  async function exportar(tipo: 'pdf' | 'xlsx' | 'csv') {
    if (!db) return
    const { baixarArquivo } = await import('../../lib/baixar')
    const nome = `medicao-${m.numero ?? 'rascunho'}-${(dados.obras.find((o) => o.id === m.obra_id)?.nome ?? 'obra').replace(/[^\w-]+/g, '_')}`
    if (tipo === 'pdf') {
      const { gerarPdfMedicao } = await import('../../lib/pdfMedicao')
      const obra = await db.obras.get(m.obra_id)
      const cli = obra?.cliente_id ? dados.clientes.find((c) => c.id === obra.cliente_id)?.nome ?? null : null
      return baixarArquivo(await gerarPdfMedicao({ m, linhas: vivas, obra, cliente: cli, empresa, logo: logoUrl, aprovador, geradoPor: membro?.nome ?? '' }), `${nome}.pdf`)
    }
    const cab = ['Item', 'Descrição', 'Unidade', 'Contratado', 'Preço unitário', 'Anterior', 'Período', 'Acumulado', 'Saldo', '% acumulado', 'Valor do período', 'Valor acumulado']
    const corpo = vivas.map((l) => [l.item.codigo ?? '', l.item.descricao, l.item.unidade, Number(l.item.quantidade), Number(l.item.preco_unitario), l.anterior, l.periodo, l.acumulado, l.saldo, l.percentual, l.valorPeriodo, l.valorAcumulado])
    const rodape = [['', 'Valor bruto do período', '', '', '', '', '', '', '', '', t.bruto, ''], ['', `Retenção (${m.retencao_percentual}%)`, '', '', '', '', '', '', '', '', t.retencao, ''], ['', 'Valor líquido', '', '', '', '', '', '', '', '', t.liquido, '']]
    if (tipo === 'xlsx') {
      const { gerarXlsx } = await import('../../lib/planilhaXlsx')
      return baixarArquivo(gerarXlsx(`Medição ${m.numero ?? ''}`, [cab, ...corpo, ...rodape], [8, 40, 8, 12, 12, 12, 12, 12, 12, 10, 15, 15]), `${nome}.xlsx`)
    }
    const csv = [cab, ...corpo, ...rodape].map((l) => l.map((c) => (typeof c === 'number' ? c.toLocaleString('pt-BR', { useGrouping: false, maximumFractionDigits: 3 }) : `"${String(c).replace(/"/g, '""')}"`)).join(';')).join('\r\n')
    return baixarArquivo(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }), `${nome}.csv`)
  }
  const podeAprovar = ctx.podeAprovar && m.status === 'enviada'
  const podeFaturar = interno && m.status === 'aprovada' && (pode('financeiro', 'editar') || pode('financeiro', 'criar'))
  const sincronizada = m._sync !== 'pendente'
  return (
    <Modal largo aberto aoFechar={aoFechar} titulo={m.numero ? `Medição ${m.numero}` : 'Medição (rascunho)'}
      rodape={<>
        {editavel && alteradas.length > 0 && <Botao variante="secundario" onClick={() => salvarQuantidades()}>Salvar quantidades</Botao>}
        {editavel && <Botao icone={<Send className="size-4" />} disabled={!sincronizada && !online} onClick={() => mudar('enviada')}>Enviar para aprovação</Botao>}
        {m.status === 'reprovada' && interno && <Botao variante="secundario" onClick={() => mudar('rascunho')}>Voltar para rascunho</Botao>}
        {podeAprovar && <><Botao variante="secundario" icone={<XCircle className="size-4" />} onClick={() => setAcao('reprovada')}>Reprovar</Botao><Botao icone={<CheckCircle2 className="size-4" />} onClick={() => mudar('aprovada')}>Aprovar medição</Botao></>}
        {podeFaturar && <Botao onClick={() => mudar('faturada')}>Marcar como faturada</Botao>}
        {(m.status === 'rascunho' || m.status === 'enviada') && interno && ctx.podeEditar && <Botao variante="secundario" onClick={() => setAcao('cancelada')}>Cancelar</Botao>}
        {pode('medicoes', 'exportar') && <><Botao variante="secundario" icone={<FileDown className="size-4" />} onClick={() => exportar('pdf').catch((e) => setErro(mensagemErro(e)))}>PDF</Botao>
          <Botao variante="secundario" icone={<FileSpreadsheet className="size-4" />} onClick={() => exportar('xlsx').catch((e) => setErro(mensagemErro(e)))}>Excel</Botao>
          <Botao variante="secundario" onClick={() => exportar('csv').catch((e) => setErro(mensagemErro(e)))}>CSV</Botao></>}
      </>}>
      <div className="space-y-3 text-sm">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        {ok && <Alerta tipo="sucesso">{ok}</Alerta>}
        <p><StatusMedicaoSelo s={m.status} /> {dados.obras.find((o) => o.id === m.obra_id)?.nome} · {fData(m.periodo_inicio)} a {fData(m.periodo_fim)} · retenção {Number(m.retencao_percentual).toLocaleString('pt-BR')}%</p>
        {m.motivo_status && <Alerta tipo={m.status === 'reprovada' || m.status === 'cancelada' ? 'erro' : 'info'}>Motivo: {m.motivo_status}</Alerta>}
        {m.enviada_em && <p className="text-suave">Enviada em {dataHora(m.enviada_em)}{m.aprovada_em ? ` · ${m.status === 'reprovada' ? 'reprovada' : 'aprovada'} por ${aprovador ?? '—'} em ${dataHora(m.aprovada_em)}` : ''}</p>}
        <div className="overflow-x-auto"><table className="w-full" aria-label="Boletim de medição">
          <thead><tr className="text-left text-suave"><th>Item</th><th>Descrição</th><th className="text-right">Contratado</th><th className="text-right">Anterior</th><th className="text-right">Período</th><th className="text-right">Acumulado</th><th className="text-right">Saldo</th><th className="text-right">Valor</th></tr></thead>
          <tbody>{vivas.map((l) => <tr key={l.item.id} className="border-t border-borda">
            <td className="py-1 pr-1">{l.item.codigo ?? '—'}</td><td>{l.item.descricao}</td><td className="text-right">{qtd(l.item.quantidade)} {l.item.unidade}</td><td className="text-right">{qtd(l.anterior)}</td>
            <td className="text-right">{editavel ? <Entrada aria-label={`Quantidade do período: ${l.item.codigo ?? ''} ${l.item.descricao}`} type="number" min={0} step="0.001" className="w-24 text-right" value={q[l.item.id] ?? ''} onChange={(e) => setQ({ ...q, [l.item.id]: e.target.value })} /> : qtd(l.periodo)}</td>
            <td className="text-right">{qtd(l.acumulado)}</td><td className={`text-right ${l.saldo < 0 ? 'text-rose-700' : ''}`}>{qtd(l.saldo)}</td><td className="text-right">{moeda(l.valorPeriodo)}</td></tr>)}</tbody>
        </table></div>
        <dl className="grid grid-cols-2 gap-1 rounded-lg bg-fundo p-2 sm:grid-cols-4" aria-label="Totais da medição">
          <div><dt className="text-xs text-suave">Bruto</dt><dd className="font-semibold">{moeda(m.status !== 'rascunho' ? m.valor_bruto : t.bruto)}</dd></div>
          <div><dt className="text-xs text-suave">Retenção</dt><dd>{moeda(m.status !== 'rascunho' ? m.valor_retencao : t.retencao)}</dd></div>
          <div><dt className="text-xs text-suave">Líquido</dt><dd className="font-semibold">{moeda(m.status !== 'rascunho' ? m.valor_liquido : t.liquido)}</dd></div>
          <div><dt className="text-xs text-suave">Acumulado medido</dt><dd>{moeda(t.acumulado)}</dd></div>
        </dl>
        {m.status === 'rascunho' && <p className="text-xs text-suave">Os valores são calculados e congelados pelo servidor no envio. Depois de enviada, a medição não muda; se for reprovada, volta para rascunho.</p>}
        {podeFaturar && <p className="text-xs text-suave">Ao marcar como faturada, o sistema cria a conta a receber do valor líquido no Financeiro.</p>}
        {m.observacoes && <p><span className="text-suave">Observações:</span> {m.observacoes}</p>}
        {acao && <div className="space-y-2 rounded-lg border border-amber-300 p-3"><Campo rotulo={`Motivo (${acao === 'reprovada' ? 'reprovação' : 'cancelamento'})`} obrigatorio>{(i) => <AreaTexto id={i} rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <Botao variante="perigo" disabled={motivo.trim().length < 5} onClick={() => mudar(acao, motivo.trim())}>Confirmar</Botao></div>}
      </div>
    </Modal>
  )
}
