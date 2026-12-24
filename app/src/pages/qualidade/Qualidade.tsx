import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { BadgeCheck, FileDown, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fData, dataHora, hojeISO } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { MODELOS_FVS, pendenciasInspecao, resumoInspecoes } from '../../lib/seguranca'
import type { Inspecao, ItemInspecao, Obra, ResultadoItem } from '../../lib/types'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { useContextoModulo } from '../atividades/Atividades'

const SIT = { em_andamento: ['Em andamento', 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100'], aprovada: ['Aprovada', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'], reprovada: ['Reprovada', 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200'], cancelada: ['Cancelada', 'bg-stone-200 text-stone-600 dark:bg-stone-700'] } as const
const situacao = (i: Inspecao) => (i.status === 'concluida' ? (i.resultado ?? 'aprovada') : i.status) as keyof typeof SIT
const RES: { v: Exclude<ResultadoItem, null>; r: string }[] = [{ v: 'conforme', r: 'Conforme' }, { v: 'nao_conforme', r: 'Não conforme' }, { v: 'na', r: 'Não se aplica' }]

export function QualidadePagina() {
  const { db, empresa } = useAuth()
  const ctx = useContextoModulo('qualidade')
  const [params, setParams] = useSearchParams()
  const eid = empresa?.id ?? ''
  const dados = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [obras, inspecoes, ocorrencias, pessoas] = await Promise.all([
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em).sortBy('nome'), db.inspecoes.where('empresa_id').equals(eid).toArray(),
      db.ocorrencias.where('empresa_id').equals(eid).filter((o) => o.tipo === 'nao_conformidade').toArray(), db.diretorio.where('empresa_id').equals(eid).toArray(),
    ])
    return { obras, inspecoes, ocorrencias, pessoas }
  }, [db, eid])
  const obraId = params.get('obra') || dados?.obras[0]?.id || ''
  const [form, setForm] = useState<{ r: Inspecao; novo: boolean } | null>(null)
  const [aberta, setAberta] = useState<string | null>(null)
  if (!dados || !empresa) return null
  if (!dados.obras.length) return <><Cabecalho titulo="Controle de qualidade" /><Vazio icone={<BadgeCheck className="size-8" />} titulo="Nenhuma obra disponível" /></>
  const lista = dados.inspecoes.filter((i) => i.obra_id === obraId && !i.arquivado_em).sort((a, b) => b.data.localeCompare(a.data) || (b.numero ?? 0) - (a.numero ?? 0))
  const r = resumoInspecoes(lista)
  const ncs = dados.ocorrencias.filter((o) => o.obra_id === obraId && !o.arquivado_em)
  const ncsAbertas = ncs.filter((o) => !['encerrada', 'cancelada', 'resolvida'].includes(o.status))
  const nova = (origem?: Inspecao): Inspecao => ({
    id: crypto.randomUUID(), empresa_id: eid, obra_id: obraId, servico: origem ? `${origem.servico} (reinspeção)`.slice(0, 200) : '', local: origem?.local ?? null, data: hojeISO(),
    itens: origem ? origem.itens.filter((x) => x.resultado === 'nao_conforme').map((x) => ({ id: crypto.randomUUID().slice(0, 8), criterio: x.criterio, resultado: null, observacao: null })) : [],
    inspecao_origem_id: origem?.id ?? null, status: 'em_andamento', motivo_status: null, observacoes: null, arquivado_em: null, motivo_arquivamento: null, versao: 0,
  } as Inspecao)
  const sel = aberta ? dados.inspecoes.find((i) => i.id === aberta) : null
  return (
    <div className="space-y-4">
      <Cabecalho titulo="Controle de qualidade" subtitulo="Fichas de verificação de serviço (FVS). Item não conforme abre uma não conformidade para tratativa."
        acoes={ctx.podeCriar && ctx.tipoPerfil === 'interno' && <Botao icone={<Plus className="size-4" />} onClick={() => setForm({ r: nova(), novo: true })}>Nova inspeção</Botao>} />
      <Selecao aria-label="Obra" value={obraId} onChange={(e) => setParams({ obra: e.target.value }, { replace: true })} className="max-w-64">{dados.obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Indicadores de qualidade">
        <Ind r="Inspeções concluídas" v={String(r.concluidas)} d={`${r.aprovadas} aprovada(s), ${r.reprovadas} reprovada(s)`} />
        <Ind r="Índice de conformidade" v={r.indiceConformidade == null ? '—' : `${r.indiceConformidade.toLocaleString('pt-BR')}%`} d="itens conformes / itens avaliados" />
        <Ind r="Em andamento" v={String(r.emAndamento)} />
        <Ind r="Não conformidades abertas" v={String(ncsAbertas.length)} d={`${ncs.length} no total`} />
      </div>
      {ncsAbertas.length > 0 && <Alerta tipo="aviso">{ncsAbertas.length} não conformidade(s) em aberto. <Link className="underline" to={`/ocorrencias?obra=${obraId}&tipo=nao_conformidade`}>Tratar em Ocorrências</Link></Alerta>}
      {lista.length === 0 ? <Vazio icone={<BadgeCheck className="size-8" />} titulo="Nenhuma inspeção nesta obra" texto="Use um modelo de FVS como ponto de partida e ajuste os critérios ao seu procedimento." /> : (
        <ul className="space-y-2" aria-label="Inspeções">{lista.map((i) => { const s = SIT[situacao(i)]; const nc = i.itens.filter((x) => x.resultado === 'nao_conforme').length; return (
          <li key={i.id}><button className="w-full rounded-xl border border-borda bg-superficie p-3 text-left hover:border-primaria" onClick={() => setAberta(i.id)}>
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{i.numero ? `FVS ${i.numero} · ` : ''}{i.servico}</p><div className="flex gap-1"><Selo className={s[1]}>{s[0]}</Selo><SeloSync estado={i._sync} compacto /></div></div>
            <p className="text-sm text-suave">{fData(i.data)}{i.local ? ` · ${i.local}` : ''} · {i.itens.length} critério(s){nc ? ` · ${nc} não conforme(s)` : ''}</p>
          </button></li>) })}</ul>)}
      {sel && <InspecaoDetalhe i={sel} inspetor={dados.pessoas.find((p) => p.user_id === sel.concluida_por)?.nome ?? null} ncs={dados.ocorrencias.filter((o) => o.inspecao_id === sel.id)}
        aoReinspecionar={() => { setForm({ r: nova(sel), novo: true }); setAberta(null) }} aoEditar={() => { setForm({ r: sel, novo: false }); setAberta(null) }} aoFechar={() => setAberta(null)} />}
      {form && <InspecaoForm inicial={form.r} novo={form.novo} aoFechar={(id) => { setForm(null); if (id) setAberta(id) }} />}
    </div>
  )
}
const Ind = ({ r, v, d }: { r: string; v: string; d?: string }) => <div className="rounded-xl border border-borda bg-superficie p-3"><p className="text-xs text-suave">{r}</p><p className="text-lg font-semibold">{v}</p>{d && <p className="text-xs text-suave">{d}</p>}</div>

function InspecaoForm({ inicial, novo, aoFechar }: { inicial: Inspecao; novo: boolean; aoFechar: (id?: string) => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [f, setF] = useState(inicial)
  const [criterio, setCriterio] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const modelo = (nome: string) => setF({ ...f, servico: f.servico || nome, itens: MODELOS_FVS[nome].map((criterio) => ({ id: crypto.randomUUID().slice(0, 8), criterio, resultado: null, observacao: null })) })
  async function ok() {
    setErro(null)
    const reg = { ...f, servico: f.servico.trim(), local: f.local?.trim() || null, itens: f.itens.filter((x) => x.criterio.trim().length >= 3) }
    if (reg.servico.length < 3) return setErro('Informe o serviço inspecionado.')
    if (!reg.itens.length) return setErro('Inclua ao menos um critério.')
    try {
      if (novo) await motor!.criar('inspecoes', reg as never); else await motor!.editar('inspecoes', inicial as never, reg as never)
      if (online) void sincronizarAgora()
      aoFechar(reg.id)
    } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={() => aoFechar()} titulo={novo ? (f.inspecao_origem_id ? 'Reinspeção' : 'Nova inspeção') : 'Editar inspeção'} rodape={<><Botao variante="secundario" onClick={() => aoFechar()}>Cancelar</Botao><Botao onClick={ok}>Salvar</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        {novo && !f.inspecao_origem_id && <Campo rotulo="Modelo de FVS (opcional)">{(i) => <Selecao id={i} value="" onChange={(e) => e.target.value && modelo(e.target.value)}><option value="">Escolha para carregar os critérios…</option>{Object.keys(MODELOS_FVS).map((m) => <option key={m}>{m}</option>)}</Selecao>}</Campo>}
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="Serviço" obrigatorio className="sm:col-span-2">{(i) => <Entrada id={i} value={f.servico} onChange={(e) => setF({ ...f, servico: e.target.value })} maxLength={200} />}</Campo>
          <Campo rotulo="Data">{(i) => <Entrada id={i} type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} />}</Campo>
          <Campo rotulo="Local" className="sm:col-span-3">{(i) => <Entrada id={i} value={f.local ?? ''} onChange={(e) => setF({ ...f, local: e.target.value })} maxLength={200} placeholder="Ex.: Bloco A, 2º pavimento, apto 21" />}</Campo>
        </div>
        <fieldset className="space-y-1"><legend className="rotulo">Critérios ({f.itens.length})</legend>
          {f.itens.map((x, k) => <div key={x.id} className="flex items-center gap-2"><Entrada aria-label={`Critério ${k + 1}`} value={x.criterio} onChange={(e) => setF({ ...f, itens: f.itens.map((y, j) => (j === k ? { ...y, criterio: e.target.value } : y)) })} />
            <button type="button" aria-label={`Remover critério ${k + 1}`} onClick={() => setF({ ...f, itens: f.itens.filter((_, j) => j !== k) })}><Trash2 className="size-4" /></button></div>)}
          <div className="flex gap-2"><Entrada aria-label="Novo critério" placeholder="Incluir critério" value={criterio} onChange={(e) => setCriterio(e.target.value)} />
            <Botao type="button" variante="secundario" disabled={criterio.trim().length < 3} onClick={() => { setF({ ...f, itens: [...f.itens, { id: crypto.randomUUID().slice(0, 8), criterio: criterio.trim(), resultado: null, observacao: null }] }); setCriterio('') }}>Incluir</Botao></div>
          <p className="text-xs text-suave">Os modelos são pontos de partida: confira tolerâncias e critérios com o projeto e as normas aplicáveis.</p>
        </fieldset>
      </div>
    </Modal>
  )
}

function InspecaoDetalhe({ i, inspetor, ncs, aoReinspecionar, aoEditar, aoFechar }: { i: Inspecao; inspetor: string | null; ncs: { id: string; numero: number | null; titulo: string; status: string }[]; aoReinspecionar: () => void; aoEditar: () => void; aoFechar: () => void }) {
  const { db, motor, online, sincronizarAgora, empresa, logoUrl, membro } = useAuth()
  const ctx = useContextoModulo('qualidade')
  const [itens, setItens] = useState<ItemInspecao[]>(i.itens)
  const [cancelar, setCancelar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const editavel = i.status === 'em_andamento' && (ctx.podeEditar || i.criado_por === ctx.userId || !i.criado_por) && ctx.tipoPerfil === 'interno'
  const alterado = JSON.stringify(itens) !== JSON.stringify(i.itens)
  const pend = pendenciasInspecao({ itens })
  const setI = (k: number, p: Partial<ItemInspecao>) => setItens(itens.map((x, j) => (j === k ? { ...x, ...p } : x)))
  async function salvar(extra: Partial<Inspecao> = {}) {
    setErro(null)
    try {
      await motor!.editar('inspecoes', i as never, { ...i, itens, ...extra } as never, extra.status ? { novoItem: true } : undefined)
      if (online) void sincronizarAgora()
      if (extra.status) aoFechar()
    } catch (e) { setErro(mensagemErro(e)) }
  }
  async function pdf() {
    const [{ gerarPdfInspecao }, { baixarArquivo }, obra] = await Promise.all([import('../../lib/pdfSeguranca'), import('../../lib/baixar'), db!.obras.get(i.obra_id) as Promise<Obra | undefined>])
    await baixarArquivo(await gerarPdfInspecao({ r: { ...i, itens }, obra, inspetor, empresa, logo: logoUrl, geradoPor: membro?.nome ?? '' }), `fvs-${i.numero ?? 'rascunho'}.pdf`)
  }
  const s = SIT[situacao(i)]
  return (
    <Modal largo aberto aoFechar={aoFechar} titulo={i.numero ? `FVS ${i.numero}` : 'Inspeção'} rodape={<>
      {editavel && <><Botao variante="secundario" onClick={aoEditar}>Editar critérios</Botao><Botao variante="secundario" onClick={() => setCancelar(true)}>Cancelar</Botao>
        {alterado && <Botao variante="secundario" onClick={() => salvar()}>Salvar avaliação</Botao>}<Botao disabled={pend.length > 0} onClick={() => salvar({ status: 'concluida' })}>Concluir inspeção</Botao></>}
      {i.status === 'concluida' && i.resultado === 'reprovada' && ctx.podeCriar && ctx.tipoPerfil === 'interno' && <Botao variante="secundario" icone={<RotateCcw className="size-4" />} onClick={aoReinspecionar}>Reinspeção</Botao>}
      <Botao variante="secundario" icone={<FileDown className="size-4" />} onClick={() => pdf().catch((e) => setErro(mensagemErro(e)))}>PDF</Botao>
    </>}>
      <div className="space-y-3 text-sm">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <p><Selo className={s[1]}>{s[0]}</Selo> {i.servico}{i.local ? ` · ${i.local}` : ''} · {fData(i.data)}</p>
        {i.concluida_em && <p className="text-suave">Concluída por {inspetor ?? '—'} em {dataHora(i.concluida_em)}</p>}
        {i.motivo_status && <Alerta tipo="erro">Motivo: {i.motivo_status}</Alerta>}
        <ul className="space-y-2" aria-label="Critérios da inspeção">{itens.map((x, k) => (
          <li key={x.id} className="rounded-lg border border-borda p-2">
            <p className="font-medium">{k + 1}. {x.criterio}</p>
            {editavel ? <>
              <div className="mt-1 flex flex-wrap gap-3" role="radiogroup" aria-label={`Resultado: ${x.criterio}`}>{RES.map((o) => <label key={o.v} className="flex items-center gap-1"><input type="radio" name={`r-${x.id}`} checked={x.resultado === o.v} onChange={() => setI(k, { resultado: o.v })} />{o.r}</label>)}</div>
              {x.resultado === 'nao_conforme' && <Entrada className="mt-1" aria-label={`Observação: ${x.criterio}`} placeholder="Descreva a não conformidade" value={x.observacao ?? ''} onChange={(e) => setI(k, { observacao: e.target.value })} maxLength={500} />}
            </> : <p className={x.resultado === 'nao_conforme' ? 'text-rose-700 dark:text-rose-300' : 'text-suave'}>{RES.find((o) => o.v === x.resultado)?.r ?? 'Sem avaliação'}{x.observacao ? ` · ${x.observacao}` : ''}</p>}
          </li>))}</ul>
        {editavel && <p className="text-xs text-suave">Ao concluir, cada item não conforme abre uma ocorrência de não conformidade (causa, ação corretiva e encerramento ficam lá). Depois de concluída, a inspeção não muda: faça uma reinspeção.</p>}
        {ncs.length > 0 && <section aria-label="Não conformidades geradas"><h3 className="font-semibold">Não conformidades geradas</h3>
          <ul>{ncs.map((o) => <li key={o.id}><Link className="underline" to={`/ocorrencias/${o.id}`}>{o.numero ? `Ocorrência ${o.numero}: ` : ''}{o.titulo}</Link> <span className="text-suave">({o.status})</span></li>)}</ul></section>}
        {cancelar && <div className="space-y-2 rounded-lg border border-amber-300 p-3"><Campo rotulo="Motivo do cancelamento" obrigatorio>{(id) => <AreaTexto id={id} rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <Botao variante="perigo" disabled={motivo.trim().length < 5} onClick={() => salvar({ status: 'cancelada', motivo_status: motivo.trim() })}>Confirmar</Botao></div>}
      </div>
    </Modal>
  )
}
