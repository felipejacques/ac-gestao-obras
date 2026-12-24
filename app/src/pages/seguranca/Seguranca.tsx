import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { FileDown, HardHat, Plus, ShieldAlert, Trash2 } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fData, dataHora, hojeISO } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { CHECKLIST_PT, fichaEpi, indicadoresSeguranca, nivelRisco, pendenciasApr, pendenciasPt, PROBABILIDADE, SEVERIDADE, situacaoEpi, situacaoPt, TIPOS_PT } from '../../lib/seguranca'
import type { Apr, Obra, Colaborador, Dds, EntregaEpi, Participante, PermissaoTrabalho, RiscoApr, TipoPt } from '../../lib/types'
import { Abas, Alerta, AreaTexto, Botao, Cabecalho, Campo, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { useContextoModulo } from '../atividades/Atividades'

type Aba = 'dds' | 'apr' | 'pt' | 'epi'
const COR = { cinza: 'bg-stone-200 text-stone-800 dark:bg-stone-700 dark:text-stone-100', ambar: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100', verde: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200', vermelho: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200', azul: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' }
const SIT: Record<string, [string, string]> = {
  rascunho: ['Rascunho', COR.cinza], realizado: ['Realizado', COR.verde], cancelado: ['Cancelado', COR.cinza], cancelada: ['Cancelada', COR.cinza], aprovada: ['Aprovada', COR.verde], encerrada: ['Encerrada', COR.azul],
  solicitada: ['Aguardando liberação', COR.ambar], liberada: ['Liberada', COR.verde], vencida: ['Vencida', COR.vermelho], agendada: ['Liberada (agendada)', COR.azul],
  em_uso: ['Em uso', COR.verde], trocar: ['Trocar', COR.vermelho], devolvido: ['Devolvido', COR.cinza],
}
const SeloSit = ({ s }: { s: string }) => <Selo className={SIT[s]?.[1] ?? COR.cinza}>{SIT[s]?.[0] ?? s}</Selo>
const paraLocal = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) }

export function SegurancaPagina() {
  const { db, empresa } = useAuth()
  const ctx = useContextoModulo('seguranca')
  const [params, setParams] = useSearchParams()
  const eid = empresa?.id ?? ''
  const dados = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [obras, dds, aprs, pts, epis, colaboradores, pessoas] = await Promise.all([
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em).sortBy('nome'), db.dds.where('empresa_id').equals(eid).toArray(), db.aprs.where('empresa_id').equals(eid).toArray(),
      db.pts.where('empresa_id').equals(eid).toArray(), db.epis.where('empresa_id').equals(eid).toArray(), db.colaboradores.where('empresa_id').equals(eid).filter((c) => !c.arquivado_em && c.ativo).sortBy('nome'), db.diretorio.where('empresa_id').equals(eid).toArray(),
    ])
    return { obras, dds, aprs, pts, epis, colaboradores, pessoas }
  }, [db, eid])
  const aba = (['dds', 'apr', 'pt', 'epi'].includes(params.get('aba') ?? '') ? params.get('aba') : 'dds') as Aba
  const obraId = params.get('obra') || dados?.obras[0]?.id || ''
  const ir = (p: Record<string, string>) => setParams({ obra: obraId, aba, ...p }, { replace: true })
  const [form, setForm] = useState<{ tipo: Aba; reg: unknown; novo: boolean } | null>(null)
  const [aberto, setAberto] = useState<{ tipo: Aba; id: string } | null>(null)
  if (!dados || !empresa) return null
  if (!dados.obras.length) return <><Cabecalho titulo="Segurança do trabalho" /><Vazio icone={<ShieldAlert className="size-8" />} titulo="Nenhuma obra disponível" /></>
  const daObra = <T extends { obra_id: string; arquivado_em?: string | null }>(l: T[]) => l.filter((x) => x.obra_id === obraId && !x.arquivado_em)
  const hoje = hojeISO()
  const ind = indicadoresSeguranca({ dds: daObra(dados.dds), aprs: daObra(dados.aprs), pts: daObra(dados.pts), epis: dados.epis.filter((e) => e.obra_id === obraId), hoje })
  const pessoa = (uid?: string | null) => dados.pessoas.find((p) => p.user_id === uid)?.nome ?? null
  const novo = (tipo: Aba) => {
    const base = { id: crypto.randomUUID(), empresa_id: eid, obra_id: obraId, arquivado_em: null, motivo_arquivamento: null, versao: 0, motivo_status: null }
    const reg = tipo === 'dds' ? { ...base, data: hoje, tema: '', conteudo: '', ministrante: '', duracao_min: 10, participantes: [], status: 'rascunho' }
      : tipo === 'apr' ? { ...base, atividade: '', local: '', data: hoje, validade_ate: null, riscos: [], epis: [], equipe: '', status: 'rascunho' }
        : tipo === 'pt' ? { ...base, tipo: 'altura', atividade: '', local: '', inicio: new Date().toISOString(), fim: new Date(Date.now() + 8 * 3600e3).toISOString(), apr_id: null, executantes: [], checklist: CHECKLIST_PT.altura.map((item) => ({ item, ok: false })), status: 'solicitada', observacoes: null }
          : { id: crypto.randomUUID(), empresa_id: eid, obra_id: obraId, colaborador_id: dados.colaboradores[0]?.id ?? '', epi: '', ca: null, quantidade: 1, data_entrega: hoje, troca_prevista: null, motivo: 'primeira', observacao: null, devolvido_em: null, versao: 0 }
    setForm({ tipo, reg, novo: true })
  }
  const linha = (key: string, titulo: ReactNode, sit: string, detalhe: ReactNode, sync: unknown, onClick: () => void) => (
    <li key={key}><button className="w-full rounded-xl border border-borda bg-superficie p-3 text-left hover:border-primaria" onClick={onClick}>
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{titulo}</p><div className="flex gap-1"><SeloSit s={sit} /><SeloSync estado={sync as never} compacto /></div></div>
      <p className="text-sm text-suave">{detalhe}</p></button></li>)
  const listaDds = daObra(dados.dds).sort((a, b) => b.data.localeCompare(a.data))
  const listaApr = daObra(dados.aprs).sort((a, b) => b.data.localeCompare(a.data))
  const listaPt = daObra(dados.pts).sort((a, b) => b.inicio.localeCompare(a.inicio))
  const episObra = dados.epis.filter((e) => e.obra_id === obraId)
  const comEpi = dados.colaboradores.filter((c) => episObra.some((e) => e.colaborador_id === c.id))
  const selDds = aberto?.tipo === 'dds' ? dados.dds.find((x) => x.id === aberto.id) : undefined
  const selApr = aberto?.tipo === 'apr' ? dados.aprs.find((x) => x.id === aberto.id) : undefined
  const selPt = aberto?.tipo === 'pt' ? dados.pts.find((x) => x.id === aberto.id) : undefined
  const selCol = aberto?.tipo === 'epi' ? dados.colaboradores.find((x) => x.id === aberto.id) : undefined
  return (
    <div className="space-y-4">
      <Cabecalho titulo="Segurança do trabalho" subtitulo="DDS, análise preliminar de risco, permissão de trabalho e entrega de EPI."
        acoes={ctx.podeCriar && ctx.tipoPerfil === 'interno' && <Botao icone={<Plus className="size-4" />} onClick={() => novo(aba)}>{{ dds: 'Novo DDS', apr: 'Nova APR', pt: 'Nova PT', epi: 'Registrar entrega' }[aba]}</Botao>} />
      <div className="flex flex-wrap items-center gap-2">
        <Selecao aria-label="Obra" value={obraId} onChange={(e) => setParams({ obra: e.target.value, aba }, { replace: true })} className="max-w-64">{dados.obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>
        <Abas abas={[{ id: 'dds', rotulo: 'DDS' }, { id: 'apr', rotulo: 'APR' }, { id: 'pt', rotulo: 'Permissões de trabalho' }, { id: 'epi', rotulo: 'EPI' }]} ativa={aba} aoMudar={(a) => ir({ aba: a })} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Indicadores de segurança">
        <Ind r="DDS no mês" v={String(ind.ddsMes)} d={`${ind.participacoesMes} participação(ões)`} />
        <Ind r="PTs liberadas agora" v={String(ind.ptsAbertas)} d={ind.ptsAguardando ? `${ind.ptsAguardando} aguardando liberação` : undefined} />
        <Ind r="APRs aguardando aprovação" v={String(ind.aprsAguardando)} />
        <Ind r="EPIs com troca vencida" v={String(ind.episTrocar)} />
      </div>
      {ind.ptsVencidas > 0 && <Alerta tipo="erro">{ind.ptsVencidas} PT(s) liberada(s) com a janela vencida: encerre ou cancele.</Alerta>}
      {aba === 'dds' && (listaDds.length === 0 ? <Vazio titulo="Nenhum DDS nesta obra" texto="Registre o diálogo diário com tema e lista de presença." /> :
        <ul className="space-y-2" aria-label="DDS">{listaDds.map((r) => linha(r.id, `${r.numero ? `DDS ${r.numero} · ` : ''}${r.tema}`, r.status, <>{fData(r.data)} · {r.ministrante} · {r.participantes.length} participante(s)</>, r._sync, () => setAberto({ tipo: 'dds', id: r.id })))}</ul>)}
      {aba === 'apr' && (listaApr.length === 0 ? <Vazio titulo="Nenhuma APR nesta obra" texto="Analise etapas, perigos e medidas antes de atividades de risco." /> :
        <ul className="space-y-2" aria-label="APRs">{listaApr.map((r) => linha(r.id, `${r.numero ? `APR ${r.numero} · ` : ''}${r.atividade}`, r.status, <>{fData(r.data)}{r.local ? ` · ${r.local}` : ''} · {r.riscos.length} risco(s), {r.riscos.filter((x) => nivelRisco(x).nivel === 'alto').length} alto(s)</>, r._sync, () => setAberto({ tipo: 'apr', id: r.id })))}</ul>)}
      {aba === 'pt' && (listaPt.length === 0 ? <Vazio titulo="Nenhuma permissão de trabalho" texto="Atividades críticas (altura, quente, espaço confinado, eletricidade, escavação, içamento) exigem PT liberada." /> :
        <ul className="space-y-2" aria-label="Permissões de trabalho">{listaPt.map((r) => linha(r.id, `${r.numero ? `PT ${r.numero} · ` : ''}${r.atividade}`, situacaoPt(r), <>{TIPOS_PT[r.tipo].rotulo} · {r.local} · {dataHora(r.inicio)} a {dataHora(r.fim)}</>, r._sync, () => setAberto({ tipo: 'pt', id: r.id })))}</ul>)}
      {aba === 'epi' && (!dados.colaboradores.length ? <Vazio icone={<HardHat className="size-8" />} titulo="Nenhum colaborador cadastrado" texto="Cadastre os colaboradores em Equipes e colaboradores para registrar entregas de EPI." /> : comEpi.length === 0 ? <Vazio titulo="Nenhuma entrega de EPI nesta obra" /> :
        <ul className="space-y-2" aria-label="Fichas de EPI">{comEpi.map((c) => { const f = fichaEpi(episObra, c.id, hoje); return linha(c.id, c.nome, f.trocar.length ? 'trocar' : f.emUso.length ? 'em_uso' : 'devolvido', <>{c.funcao ?? ''} · {f.emUso.length} EPI(s) em uso{f.trocar.length ? ` · ${f.trocar.length} para trocar` : ''}</>, undefined, () => setAberto({ tipo: 'epi', id: c.id })) })}</ul>)}
      {selDds && <DdsDetalhe r={selDds} aoEditar={() => { setForm({ tipo: 'dds', reg: selDds, novo: false }); setAberto(null) }} aoFechar={() => setAberto(null)} />}
      {selApr && <AprDetalhe r={selApr} aprovador={pessoa(selApr.aprovada_por)} aoEditar={() => { setForm({ tipo: 'apr', reg: selApr, novo: false }); setAberto(null) }} aoFechar={() => setAberto(null)} />}
      {selPt && <PtDetalhe r={selPt} apr={dados.aprs.find((a) => a.id === selPt.apr_id)} liberador={pessoa(selPt.liberada_por)} aoEditar={() => { setForm({ tipo: 'pt', reg: selPt, novo: false }); setAberto(null) }} aoFechar={() => setAberto(null)} />}
      {selCol && <FichaEpi c={selCol} entregas={episObra} aoFechar={() => setAberto(null)} />}
      {form?.tipo === 'dds' && <DdsForm inicial={form.reg as Dds} novo={form.novo} colaboradores={dados.colaboradores} aoFechar={() => setForm(null)} />}
      {form?.tipo === 'apr' && <AprForm inicial={form.reg as Apr} novo={form.novo} aoFechar={() => setForm(null)} />}
      {form?.tipo === 'pt' && <PtForm inicial={form.reg as PermissaoTrabalho} novo={form.novo} aprs={daObra(dados.aprs).filter((a) => a.status === 'aprovada')} colaboradores={dados.colaboradores} aoFechar={() => setForm(null)} />}
      {form?.tipo === 'epi' && <EpiForm inicial={form.reg as EntregaEpi} colaboradores={dados.colaboradores} aoFechar={() => setForm(null)} />}
    </div>
  )
}
const Ind = ({ r, v, d }: { r: string; v: string; d?: string }) => <div className="rounded-xl border border-borda bg-superficie p-3"><p className="text-xs text-suave">{r}</p><p className="text-lg font-semibold">{v}</p>{d && <p className="text-xs text-suave">{d}</p>}</div>

/** Salva (cria ou edita) e sincroniza. */
function useSalvar() {
  const { motor, online, sincronizarAgora } = useAuth()
  return async (tabela: 'dds' | 'aprs' | 'pts' | 'epis', novo: boolean, original: unknown, reg: unknown, mudouStatus = false) => {
    if (novo) await motor!.criar(tabela, reg as never)
    else await motor!.editar(tabela, original as never, reg as never, mudouStatus ? { novoItem: true } : undefined)
    if (online) void sincronizarAgora()
  }
}
function usePdf() {
  const { db, empresa, logoUrl, membro } = useAuth()
  return async (obraId: string, nome: string, gerar: (b: { obra: Obra | undefined; empresa: typeof empresa; logo: string | null; geradoPor: string }) => Promise<Blob>) => {
    const [{ baixarArquivo }, obra] = await Promise.all([import('../../lib/baixar'), db!.obras.get(obraId) as Promise<Obra | undefined>])
    await baixarArquivo(await gerar({ obra, empresa, logo: logoUrl, geradoPor: membro?.nome ?? '' }), nome)
  }
}

function Participantes({ valor, aoMudar, colaboradores, rotulo }: { valor: Participante[]; aoMudar: (v: Participante[]) => void; colaboradores: Colaborador[]; rotulo: string }) {
  const [avulso, setAvulso] = useState('')
  const marcado = (c: Colaborador) => valor.some((p) => p.colaborador_id === c.id)
  return (
    <fieldset className="space-y-2"><legend className="rotulo">{rotulo} ({valor.length})</legend>
      {colaboradores.length > 0 && <div className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border border-borda p-2 sm:grid-cols-2">{colaboradores.map((c) => (
        <label key={c.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={marcado(c)} onChange={(e) => aoMudar(e.target.checked ? [...valor, { colaborador_id: c.id, nome: c.nome }] : valor.filter((p) => p.colaborador_id !== c.id))} />{c.nome}{c.funcao ? <span className="text-suave"> · {c.funcao}</span> : null}</label>))}</div>}
      {valor.filter((p) => !p.colaborador_id).map((p, k) => <div key={k} className="flex items-center justify-between text-sm"><span>{p.nome} <span className="text-suave">(sem cadastro)</span></span><button type="button" aria-label={`Remover ${p.nome}`} onClick={() => aoMudar(valor.filter((x) => x !== p))}><Trash2 className="size-4" /></button></div>)}
      <div className="flex gap-2"><Entrada aria-label="Nome de participante sem cadastro" placeholder="Nome (visitante, terceiro sem cadastro)" value={avulso} onChange={(e) => setAvulso(e.target.value)} />
        <Botao type="button" variante="secundario" disabled={avulso.trim().length < 3} onClick={() => { aoMudar([...valor, { colaborador_id: null, nome: avulso.trim() }]); setAvulso('') }}>Incluir</Botao></div>
    </fieldset>
  )
}

function Motivo({ rotulo, aoConfirmar }: { rotulo: string; aoConfirmar: (m: string) => void }) {
  const [m, setM] = useState('')
  return <div className="space-y-2 rounded-lg border border-amber-300 p-3"><Campo rotulo={rotulo} obrigatorio>{(i) => <AreaTexto id={i} rows={2} value={m} onChange={(e) => setM(e.target.value)} />}</Campo><Botao variante="perigo" disabled={m.trim().length < 5} onClick={() => aoConfirmar(m.trim())}>Confirmar</Botao></div>
}

// ------------------------------------------------------------------ DDS
function DdsForm({ inicial, novo, colaboradores, aoFechar }: { inicial: Dds; novo: boolean; colaboradores: Colaborador[]; aoFechar: () => void }) {
  const { membro } = useAuth()
  const salvar = useSalvar()
  const [f, setF] = useState<Dds>({ ...inicial, ministrante: inicial.ministrante || membro?.nome || '' })
  const [erro, setErro] = useState<string | null>(null)
  async function ok(realizado: boolean) {
    setErro(null)
    const reg = { ...f, tema: f.tema.trim(), ministrante: f.ministrante.trim(), conteudo: f.conteudo?.trim() || null, duracao_min: f.duracao_min ? Number(f.duracao_min) : null, status: realizado ? 'realizado' : 'rascunho' } as Dds
    if (reg.tema.length < 3 || reg.ministrante.length < 3) return setErro('Informe tema e ministrante.')
    if (realizado && !reg.participantes.length) return setErro('Registre ao menos um participante.')
    if (realizado && reg.data > hojeISO()) return setErro('DDS realizado não pode ter data futura.')
    try { await salvar('dds', novo, inicial, reg, !novo && realizado); aoFechar() } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={novo ? 'Novo DDS' : 'Editar DDS'} rodape={<><Botao variante="secundario" onClick={() => ok(false)}>Salvar rascunho</Botao><Botao onClick={() => ok(true)}>Registrar como realizado</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="Data">{(i) => <Entrada id={i} type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} />}</Campo>
          <Campo rotulo="Ministrante" obrigatorio>{(i) => <Entrada id={i} value={f.ministrante} onChange={(e) => setF({ ...f, ministrante: e.target.value })} maxLength={120} />}</Campo>
          <Campo rotulo="Duração (min)">{(i) => <Entrada id={i} type="number" min={1} max={240} value={f.duracao_min ?? ''} onChange={(e) => setF({ ...f, duracao_min: e.target.value ? Number(e.target.value) : null })} />}</Campo>
        </div>
        <Campo rotulo="Tema" obrigatorio>{(i) => <Entrada id={i} value={f.tema} onChange={(e) => setF({ ...f, tema: e.target.value })} maxLength={200} placeholder="Ex.: uso correto do cinto paraquedista" />}</Campo>
        <Campo rotulo="Assuntos abordados">{(i) => <AreaTexto id={i} rows={3} value={f.conteudo ?? ''} onChange={(e) => setF({ ...f, conteudo: e.target.value })} />}</Campo>
        <Participantes rotulo="Participantes" valor={f.participantes} aoMudar={(participantes) => setF({ ...f, participantes })} colaboradores={colaboradores} />
      </div>
    </Modal>
  )
}
function DdsDetalhe({ r, aoEditar, aoFechar }: { r: Dds; aoEditar: () => void; aoFechar: () => void }) {
  const ctx = useContextoModulo('seguranca')
  const salvar = useSalvar(); const pdf = usePdf()
  const [cancelar, setCancelar] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const podeEditar = r.status === 'rascunho' && (ctx.podeEditar || r.criado_por === ctx.userId || !r.criado_por)
  return (
    <Modal aberto aoFechar={aoFechar} titulo={r.numero ? `DDS ${r.numero}` : 'DDS'} rodape={<>
      {podeEditar && <><Botao variante="secundario" onClick={() => setCancelar(true)}>Cancelar DDS</Botao><Botao variante="secundario" onClick={aoEditar}>Editar</Botao></>}
      {ctx.podeVer && <Botao variante="secundario" icone={<FileDown className="size-4" />} onClick={() => pdf(r.obra_id, `dds-${r.numero ?? 'rascunho'}.pdf`, async (b) => (await import('../../lib/pdfSeguranca')).gerarPdfDds({ ...b, r })).catch((e) => setErro(mensagemErro(e)))}>Lista de presença (PDF)</Botao>}
    </>}>
      <div className="space-y-2 text-sm">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <p><SeloSit s={r.status} /> {fData(r.data)} · {r.ministrante}{r.duracao_min ? ` · ${r.duracao_min} min` : ''}</p>
        <p className="text-base font-medium">{r.tema}</p>
        {r.conteudo && <p className="whitespace-pre-line">{r.conteudo}</p>}
        {r.motivo_status && <Alerta tipo="erro">Motivo: {r.motivo_status}</Alerta>}
        <h3 className="font-semibold">Participantes ({r.participantes.length})</h3>
        <ul className="list-inside list-disc">{r.participantes.map((p, k) => <li key={k}>{p.nome}</li>)}</ul>
        {cancelar && <Motivo rotulo="Motivo do cancelamento" aoConfirmar={(m) => salvar('dds', false, r, { ...r, status: 'cancelado', motivo_status: m }, true).then(aoFechar).catch((e) => setErro(mensagemErro(e)))} />}
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ APR
function AprForm({ inicial, novo, aoFechar }: { inicial: Apr; novo: boolean; aoFechar: () => void }) {
  const salvar = useSalvar()
  const [f, setF] = useState<Apr>(inicial)
  const [epis, setEpis] = useState(inicial.epis.join(', '))
  const [erro, setErro] = useState<string | null>(null)
  const setR = (k: number, p: Partial<RiscoApr>) => setF({ ...f, riscos: f.riscos.map((x, j) => (j === k ? { ...x, ...p } : x)) })
  async function ok() {
    setErro(null)
    const reg = { ...f, atividade: f.atividade.trim(), local: f.local?.trim() || null, equipe: f.equipe?.trim() || null, validade_ate: f.validade_ate || null, epis: epis.split(',').map((x) => x.trim()).filter(Boolean),
      riscos: f.riscos.filter((r) => r.perigo.trim() || r.medidas.trim()).map((r) => ({ ...r, etapa: r.etapa.trim(), perigo: r.perigo.trim(), risco: r.risco.trim(), medidas: r.medidas.trim() })) }
    if (reg.atividade.length < 3) return setErro('Informe a atividade.')
    try { await salvar('aprs', novo, inicial, reg); aoFechar() } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal largo aberto aoFechar={aoFechar} titulo={novo ? 'Nova APR' : 'Editar APR'} rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={ok}>Salvar</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <div className="grid gap-3 sm:grid-cols-4">
          <Campo rotulo="Atividade" obrigatorio className="sm:col-span-2">{(i) => <Entrada id={i} value={f.atividade} onChange={(e) => setF({ ...f, atividade: e.target.value })} maxLength={200} />}</Campo>
          <Campo rotulo="Data">{(i) => <Entrada id={i} type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} />}</Campo>
          <Campo rotulo="Válida até">{(i) => <Entrada id={i} type="date" value={f.validade_ate ?? ''} onChange={(e) => setF({ ...f, validade_ate: e.target.value || null })} />}</Campo>
          <Campo rotulo="Local" className="sm:col-span-2">{(i) => <Entrada id={i} value={f.local ?? ''} onChange={(e) => setF({ ...f, local: e.target.value })} maxLength={200} />}</Campo>
          <Campo rotulo="EPIs obrigatórios (separe por vírgula)" className="sm:col-span-2">{(i) => <Entrada id={i} value={epis} onChange={(e) => setEpis(e.target.value)} />}</Campo>
        </div>
        <fieldset className="space-y-2"><legend className="rotulo">Riscos ({f.riscos.length})</legend>
          {f.riscos.map((r, k) => { const n = nivelRisco(r); return (
            <div key={r.id} className="grid gap-2 rounded-lg border border-borda p-2 sm:grid-cols-6" aria-label={`Risco ${k + 1}`}>
              <Entrada aria-label={`Etapa ${k + 1}`} placeholder="Etapa" value={r.etapa} onChange={(e) => setR(k, { etapa: e.target.value })} />
              <Entrada aria-label={`Perigo ${k + 1}`} placeholder="Perigo" value={r.perigo} onChange={(e) => setR(k, { perigo: e.target.value })} />
              <Entrada aria-label={`Risco/dano ${k + 1}`} placeholder="Risco / dano" value={r.risco} onChange={(e) => setR(k, { risco: e.target.value })} />
              <Selecao aria-label={`Probabilidade ${k + 1}`} value={r.probabilidade} onChange={(e) => setR(k, { probabilidade: Number(e.target.value) as 1 })}>{Object.entries(PROBABILIDADE).map(([v, t]) => <option key={v} value={v}>P: {t}</option>)}</Selecao>
              <Selecao aria-label={`Severidade ${k + 1}`} value={r.severidade} onChange={(e) => setR(k, { severidade: Number(e.target.value) as 1 })}>{Object.entries(SEVERIDADE).map(([v, t]) => <option key={v} value={v}>S: {t}</option>)}</Selecao>
              <span className="self-center text-sm">Nível: <strong>{n.rotulo}</strong> <button type="button" className="ml-2 align-middle" aria-label={`Remover risco ${k + 1}`} onClick={() => setF({ ...f, riscos: f.riscos.filter((_, j) => j !== k) })}><Trash2 className="inline size-4" /></button></span>
              <AreaTexto aria-label={`Medidas de controle ${k + 1}`} placeholder="Medidas de controle" rows={2} className="sm:col-span-6" value={r.medidas} onChange={(e) => setR(k, { medidas: e.target.value })} />
            </div>) })}
          <Botao type="button" variante="secundario" icone={<Plus className="size-4" />} onClick={() => setF({ ...f, riscos: [...f.riscos, { id: crypto.randomUUID().slice(0, 8), etapa: '', perigo: '', risco: '', probabilidade: 2, severidade: 2, medidas: '' }] })}>Adicionar risco</Botao>
        </fieldset>
        <Campo rotulo="Equipe envolvida">{(i) => <AreaTexto id={i} rows={2} value={f.equipe ?? ''} onChange={(e) => setF({ ...f, equipe: e.target.value })} />}</Campo>
        <p className="text-xs text-suave">Nível = probabilidade × severidade (matriz 3×3). A aprovação é feita por outra pessoa com permissão de aprovar em Segurança.</p>
      </div>
    </Modal>
  )
}
function AprDetalhe({ r, aprovador, aoEditar, aoFechar }: { r: Apr; aprovador: string | null; aoEditar: () => void; aoFechar: () => void }) {
  const ctx = useContextoModulo('seguranca')
  const salvar = useSalvar(); const pdf = usePdf()
  const [cancelar, setCancelar] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const { membro } = useAuth()
  const autor = (r.criado_por === ctx.userId || !r.criado_por) && !membro?.perfis?.administrador
  const pend = pendenciasApr(r)
  const mudar = (status: Apr['status'], motivo?: string) => salvar('aprs', false, r, { ...r, status, motivo_status: motivo ?? null }, true).catch((e) => setErro(mensagemErro(e)))
  return (
    <Modal largo aberto aoFechar={aoFechar} titulo={r.numero ? `APR ${r.numero}` : 'APR'} rodape={<>
      {r.status === 'rascunho' && (ctx.podeEditar || r.criado_por === ctx.userId) && <Botao variante="secundario" onClick={aoEditar}>Editar</Botao>}
      {r.status === 'rascunho' && ctx.podeAprovar && !autor && <Botao disabled={pend.length > 0} onClick={() => mudar('aprovada')}>Aprovar APR</Botao>}
      {r.status === 'aprovada' && ctx.podeEditar && <Botao variante="secundario" onClick={() => mudar('encerrada')}>Encerrar</Botao>}
      {(r.status === 'rascunho' || r.status === 'aprovada') && (ctx.podeEditar || ctx.podeCancelar) && <Botao variante="secundario" onClick={() => setCancelar(true)}>Cancelar</Botao>}
      <Botao variante="secundario" icone={<FileDown className="size-4" />} onClick={() => pdf(r.obra_id, `apr-${r.numero ?? 'rascunho'}.pdf`, async (b) => (await import('../../lib/pdfSeguranca')).gerarPdfApr({ ...b, r, aprovador })).catch((e) => setErro(mensagemErro(e)))}>PDF</Botao>
    </>}>
      <div className="space-y-2 text-sm">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <p><SeloSit s={r.status} /> {r.atividade}{r.local ? ` · ${r.local}` : ''} · {fData(r.data)}{r.validade_ate ? ` a ${fData(r.validade_ate)}` : ''}</p>
        {r.aprovada_em && <p className="text-suave">Aprovada por {aprovador ?? '—'} em {dataHora(r.aprovada_em)}</p>}
        {r.motivo_status && <Alerta tipo="erro">Motivo: {r.motivo_status}</Alerta>}
        {r.status === 'rascunho' && pend.length > 0 && <Alerta tipo="aviso">Para aprovar: {pend.join('; ')}.</Alerta>}
        {r.status === 'rascunho' && autor && ctx.podeAprovar && <p className="text-xs text-suave">Quem elabora a APR não a aprova (exceto o administrador).</p>}
        <div className="overflow-x-auto"><table className="w-full" aria-label="Riscos da APR"><thead><tr className="text-left text-suave"><th>Etapa</th><th>Perigo</th><th>Risco</th><th>Nível</th><th>Medidas</th></tr></thead>
          <tbody>{r.riscos.map((x) => { const n = nivelRisco(x); return <tr key={x.id} className="border-t border-borda align-top"><td className="py-1 pr-2">{x.etapa}</td><td className="pr-2">{x.perigo}</td><td className="pr-2">{x.risco}</td><td className="pr-2"><Selo className={n.nivel === 'alto' ? COR.vermelho : n.nivel === 'medio' ? COR.ambar : COR.verde}>{n.rotulo}</Selo></td><td>{x.medidas}</td></tr> })}</tbody></table></div>
        {r.epis.length > 0 && <p><span className="text-suave">EPIs:</span> {r.epis.join(', ')}</p>}
        {r.equipe && <p><span className="text-suave">Equipe:</span> {r.equipe}</p>}
        {cancelar && <Motivo rotulo="Motivo do cancelamento" aoConfirmar={(m) => mudar('cancelada', m)} />}
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ PT
function PtForm({ inicial, novo, aprs, colaboradores, aoFechar }: { inicial: PermissaoTrabalho; novo: boolean; aprs: Apr[]; colaboradores: Colaborador[]; aoFechar: () => void }) {
  const salvar = useSalvar()
  const [f, setF] = useState<PermissaoTrabalho>(inicial)
  const [novoItem, setNovoItem] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  async function ok() {
    setErro(null)
    const reg = { ...f, atividade: f.atividade.trim(), local: f.local.trim(), observacoes: f.observacoes?.trim() || null }
    if (reg.atividade.length < 3 || reg.local.length < 2) return setErro('Informe atividade e local.')
    const h = (new Date(reg.fim).getTime() - new Date(reg.inicio).getTime()) / 3600e3
    if (!(h > 0) || h > 24) return setErro('A janela da PT deve ter fim depois do início e no máximo 24 h.')
    try { await salvar('pts', novo, inicial, reg); aoFechar() } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal largo aberto aoFechar={aoFechar} titulo={novo ? 'Nova permissão de trabalho' : 'Editar permissão de trabalho'} rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={ok}>Solicitar liberação</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Tipo">{(i) => <Selecao id={i} value={f.tipo} onChange={(e) => { const tipo = e.target.value as TipoPt; setF({ ...f, tipo, checklist: CHECKLIST_PT[tipo].map((item) => ({ item, ok: false })) }) }}>{Object.entries(TIPOS_PT).map(([k, v]) => <option key={k} value={k}>{v.rotulo}{v.norma ? ` (${v.norma})` : ''}</option>)}</Selecao>}</Campo>
          <Campo rotulo="APR vinculada">{(i) => <Selecao id={i} value={f.apr_id ?? ''} onChange={(e) => setF({ ...f, apr_id: e.target.value || null })}><option value="">{aprs.length ? 'Nenhuma' : 'Nenhuma APR aprovada nesta obra'}</option>{aprs.map((a) => <option key={a.id} value={a.id}>APR {a.numero ?? ''} · {a.atividade}</option>)}</Selecao>}</Campo>
          <Campo rotulo="Atividade" obrigatorio>{(i) => <Entrada id={i} value={f.atividade} onChange={(e) => setF({ ...f, atividade: e.target.value })} maxLength={200} />}</Campo>
          <Campo rotulo="Local" obrigatorio>{(i) => <Entrada id={i} value={f.local} onChange={(e) => setF({ ...f, local: e.target.value })} maxLength={200} />}</Campo>
          <Campo rotulo="Início">{(i) => <Entrada id={i} type="datetime-local" value={paraLocal(f.inicio)} onChange={(e) => e.target.value && setF({ ...f, inicio: new Date(e.target.value).toISOString() })} />}</Campo>
          <Campo rotulo="Fim">{(i) => <Entrada id={i} type="datetime-local" value={paraLocal(f.fim)} onChange={(e) => e.target.value && setF({ ...f, fim: new Date(e.target.value).toISOString() })} />}</Campo>
        </div>
        <Participantes rotulo="Executantes" valor={f.executantes} aoMudar={(executantes) => setF({ ...f, executantes })} colaboradores={colaboradores} />
        <fieldset className="space-y-1"><legend className="rotulo">Verificações antes da liberação</legend>
          {f.checklist.map((c, k) => <label key={k} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={c.ok} onChange={(e) => setF({ ...f, checklist: f.checklist.map((x, j) => (j === k ? { ...x, ok: e.target.checked } : x)) })} /><span className="flex-1">{c.item}</span>
            <button type="button" aria-label={`Remover verificação ${c.item}`} onClick={() => setF({ ...f, checklist: f.checklist.filter((_, j) => j !== k) })}><Trash2 className="size-4" /></button></label>)}
          <div className="flex gap-2"><Entrada aria-label="Nova verificação" placeholder="Incluir verificação" value={novoItem} onChange={(e) => setNovoItem(e.target.value)} /><Botao type="button" variante="secundario" disabled={novoItem.trim().length < 3} onClick={() => { setF({ ...f, checklist: [...f.checklist, { item: novoItem.trim(), ok: false }] }); setNovoItem('') }}>Incluir</Botao></div>
          <p className="text-xs text-suave">Lista inicial sugerida pela norma do tipo escolhido; ajuste ao procedimento da empresa. A PT só é liberada com todos os itens conferidos.</p>
        </fieldset>
        <Campo rotulo="Observações">{(i) => <AreaTexto id={i} rows={2} value={f.observacoes ?? ''} onChange={(e) => setF({ ...f, observacoes: e.target.value })} />}</Campo>
      </div>
    </Modal>
  )
}
function PtDetalhe({ r, apr, liberador, aoEditar, aoFechar }: { r: PermissaoTrabalho; apr?: Apr; liberador: string | null; aoEditar: () => void; aoFechar: () => void }) {
  const ctx = useContextoModulo('seguranca')
  const salvar = useSalvar(); const pdf = usePdf()
  const [cancelar, setCancelar] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const { membro } = useAuth()
  const autor = (r.criado_por === ctx.userId || !r.criado_por) && !membro?.perfis?.administrador
  const sit = situacaoPt(r)
  const pend = [...pendenciasPt(r), ...(apr && apr.status !== 'aprovada' ? ['A APR vinculada precisa estar aprovada'] : [])]
  const mudar = (status: PermissaoTrabalho['status'], motivo?: string) => salvar('pts', false, r, { ...r, status, motivo_status: motivo ?? null }, true).catch((e) => setErro(mensagemErro(e)))
  return (
    <Modal largo aberto aoFechar={aoFechar} titulo={r.numero ? `PT ${r.numero}` : 'Permissão de trabalho'} rodape={<>
      {r.status === 'solicitada' && (ctx.podeEditar || r.criado_por === ctx.userId) && <Botao variante="secundario" onClick={aoEditar}>Editar</Botao>}
      {r.status === 'solicitada' && ctx.podeAprovar && !autor && <Botao disabled={pend.length > 0} onClick={() => mudar('liberada')}>Liberar PT</Botao>}
      {r.status === 'liberada' && ctx.podeCriar && <Botao onClick={() => mudar('encerrada')}>Encerrar PT</Botao>}
      {(r.status === 'solicitada' || r.status === 'liberada') && (ctx.podeEditar || ctx.podeCancelar || r.criado_por === ctx.userId) && <Botao variante="secundario" onClick={() => setCancelar(true)}>Cancelar</Botao>}
      <Botao variante="secundario" icone={<FileDown className="size-4" />} onClick={() => pdf(r.obra_id, `pt-${r.numero ?? 'solicitada'}.pdf`, async (b) => (await import('../../lib/pdfSeguranca')).gerarPdfPt({ ...b, r, apr, liberador })).catch((e) => setErro(mensagemErro(e)))}>PDF</Botao>
    </>}>
      <div className="space-y-2 text-sm">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <p><SeloSit s={sit} /> {TIPOS_PT[r.tipo].rotulo}{TIPOS_PT[r.tipo].norma ? ` (${TIPOS_PT[r.tipo].norma})` : ''}</p>
        <p className="text-base font-medium">{r.atividade} · {r.local}</p>
        <p>{dataHora(r.inicio)} a {dataHora(r.fim)}{apr ? ` · APR ${apr.numero ?? ''}` : ''}</p>
        {sit === 'vencida' && <Alerta tipo="erro">A janela desta PT terminou. Encerre-a; para continuar o trabalho, solicite uma nova PT.</Alerta>}
        {r.liberada_em && <p className="text-suave">Liberada por {liberador ?? '—'} em {dataHora(r.liberada_em)}{r.encerrada_em ? ` · encerrada em ${dataHora(r.encerrada_em)}` : ''}</p>}
        {r.motivo_status && <Alerta tipo="erro">Motivo: {r.motivo_status}</Alerta>}
        {r.status === 'solicitada' && pend.length > 0 && <Alerta tipo="aviso">Para liberar: {pend.join('; ')}.</Alerta>}
        {r.status === 'solicitada' && autor && ctx.podeAprovar && <p className="text-xs text-suave">Quem solicita a PT não a libera (exceto o administrador).</p>}
        <h3 className="font-semibold">Executantes</h3><ul className="list-inside list-disc">{r.executantes.map((p, k) => <li key={k}>{p.nome}</li>)}</ul>
        <h3 className="font-semibold">Verificações</h3><ul aria-label="Verificações da PT">{r.checklist.map((c, k) => <li key={k}>{c.ok ? '✔' : '✘'} {c.item}</li>)}</ul>
        {r.observacoes && <p><span className="text-suave">Observações:</span> {r.observacoes}</p>}
        {cancelar && <Motivo rotulo="Motivo do cancelamento" aoConfirmar={(m) => mudar('cancelada', m)} />}
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ EPI
function EpiForm({ inicial, colaboradores, aoFechar }: { inicial: EntregaEpi; colaboradores: Colaborador[]; aoFechar: () => void }) {
  const salvar = useSalvar()
  const [f, setF] = useState(inicial)
  const [erro, setErro] = useState<string | null>(null)
  async function ok() {
    setErro(null)
    const reg = { ...f, epi: f.epi.trim(), ca: f.ca?.replace(/\D/g, '') || null, quantidade: Number(f.quantidade) || 1, troca_prevista: f.troca_prevista || null, observacao: f.observacao?.trim() || null }
    if (!reg.colaborador_id) return setErro('Escolha o colaborador.')
    if (reg.epi.length < 2) return setErro('Informe o EPI.')
    if (reg.ca && !/^\d{3,6}$/.test(reg.ca)) return setErro('CA deve ter de 3 a 6 dígitos.')
    if (reg.data_entrega > hojeISO()) return setErro('Data de entrega futura.')
    try { await salvar('epis', true, null, reg); aoFechar() } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo="Registrar entrega de EPI" rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={ok}>Registrar</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <Campo rotulo="Colaborador">{(i) => <Selecao id={i} value={f.colaborador_id} onChange={(e) => setF({ ...f, colaborador_id: e.target.value })}>{colaboradores.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao>}</Campo>
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="EPI" obrigatorio className="sm:col-span-2">{(i) => <Entrada id={i} value={f.epi} onChange={(e) => setF({ ...f, epi: e.target.value })} maxLength={120} placeholder="Ex.: capacete classe B com jugular" />}</Campo>
          <Campo rotulo="CA">{(i) => <Entrada id={i} inputMode="numeric" value={f.ca ?? ''} onChange={(e) => setF({ ...f, ca: e.target.value })} maxLength={6} />}</Campo>
          <Campo rotulo="Quantidade">{(i) => <Entrada id={i} type="number" min={1} max={100} value={f.quantidade} onChange={(e) => setF({ ...f, quantidade: Number(e.target.value) })} />}</Campo>
          <Campo rotulo="Data da entrega">{(i) => <Entrada id={i} type="date" max={hojeISO()} value={f.data_entrega} onChange={(e) => setF({ ...f, data_entrega: e.target.value })} />}</Campo>
          <Campo rotulo="Troca prevista">{(i) => <Entrada id={i} type="date" value={f.troca_prevista ?? ''} onChange={(e) => setF({ ...f, troca_prevista: e.target.value || null })} />}</Campo>
          <Campo rotulo="Motivo">{(i) => <Selecao id={i} value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value as EntregaEpi['motivo'] })}><option value="primeira">Primeira entrega</option><option value="troca">Troca</option><option value="perda">Perda</option><option value="dano">Dano</option><option value="outro">Outro</option></Selecao>}</Campo>
        </div>
        <Campo rotulo="Observação">{(i) => <Entrada id={i} value={f.observacao ?? ''} onChange={(e) => setF({ ...f, observacao: e.target.value })} maxLength={500} />}</Campo>
        <p className="text-xs text-suave">O registro não pode ser alterado depois; só a devolução é anotada. Imprima a ficha para a assinatura do colaborador.</p>
      </div>
    </Modal>
  )
}
function FichaEpi({ c, entregas, aoFechar }: { c: Colaborador; entregas: EntregaEpi[]; aoFechar: () => void }) {
  const { empresa, logoUrl, membro } = useAuth()
  const ctx = useContextoModulo('seguranca')
  const salvar = useSalvar()
  const [erro, setErro] = useState<string | null>(null)
  const hoje = hojeISO()
  const f = fichaEpi(entregas, c.id, hoje)
  async function pdf() {
    const [{ gerarPdfFichaEpi }, { baixarArquivo }] = await Promise.all([import('../../lib/pdfSeguranca'), import('../../lib/baixar')])
    await baixarArquivo(await gerarPdfFichaEpi({ colaborador: c, entregas: f.entregas, empresa, logo: logoUrl, geradoPor: membro?.nome ?? '' }), `ficha-epi-${c.nome.replace(/[^\w-]+/g, '_')}.pdf`)
  }
  return (
    <Modal largo aberto aoFechar={aoFechar} titulo={`Ficha de EPI · ${c.nome}`} rodape={<Botao variante="secundario" icone={<FileDown className="size-4" />} onClick={() => pdf().catch((e) => setErro(mensagemErro(e)))}>Ficha (PDF)</Botao>}>
      <div className="space-y-2 text-sm">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        {f.trocar.length > 0 && <Alerta tipo="aviso">Troca vencida: {f.trocar.map((e) => e.epi).join(', ')}.</Alerta>}
        <div className="overflow-x-auto"><table className="w-full" aria-label="Entregas de EPI"><thead><tr className="text-left text-suave"><th>Data</th><th>EPI</th><th>CA</th><th>Qtd.</th><th>Troca</th><th>Situação</th><th /></tr></thead>
          <tbody>{f.entregas.map((e) => <tr key={e.id} className="border-t border-borda"><td className="py-1">{fData(e.data_entrega)}</td><td>{e.epi}</td><td>{e.ca ?? '—'}</td><td>{e.quantidade}</td><td>{fData(e.troca_prevista)}</td><td><SeloSit s={situacaoEpi(e, hoje)} /> <SeloSync estado={e._sync} compacto /></td>
            <td>{!e.devolvido_em && ctx.podeCriar && e._sync !== 'pendente' && <Botao variante="secundario" onClick={() => salvar('epis', false, e, { ...e, devolvido_em: hoje }).catch((x) => setErro(mensagemErro(x)))}>Devolução</Botao>}</td></tr>)}</tbody></table></div>
      </div>
    </Modal>
  )
}
