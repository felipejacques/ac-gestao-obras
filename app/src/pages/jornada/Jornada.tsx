import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { CheckCheck, CheckCircle2, ChevronLeft, ChevronRight, Clock, RotateCcw, Users, XCircle } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fData, hojeISO, numero } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { calcularHoras } from '../../lib/equipes'
import { somarDias } from '../../lib/cronograma'
import { STATUS_JORNADA, TIPOS_JORNADA, type Colaborador, type Jornada, type TipoJornada } from '../../lib/types'
import { Abas, Alerta, AreaTexto, Botao, Cabecalho, Campo, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { useContextoModulo } from '../atividades/Atividades'

const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : '')
const horasDe = (j: Jornada) => (j.horas != null ? { horas: Number(j.horas), extras: Number(j.horas_extras ?? 0) } : j.tipo === 'trabalho' ? calcularHoras(hhmm(j.entrada), hhmm(j.saida), j.intervalo_min) : { horas: 0, extras: 0 })
const fmtH = (h: number | null | undefined) => (h == null ? '—' : `${numero(h, 2)} h`)

export function StatusJornadaSelo({ s }: { s: Jornada['status'] }) { return <Selo className={STATUS_JORNADA[s].cor}>{STATUS_JORNADA[s].rotulo}</Selo> }

/** Apontamento de jornada por obra e dia, com aprovação. Não é registro eletrônico de ponto (Portaria MTP 671/2021). */
export function JornadaPagina() {
  const { db, empresa, membro, motor, online, sincronizarAgora } = useAuth()
  const ctx = useContextoModulo('jornada')
  const [params, setParams] = useSearchParams()
  const hoje = hojeISO()
  const eid = empresa?.id ?? ''
  const dia = params.get('data') ?? hoje
  const [vista, setVista] = useState<'dia' | 'periodo'>('dia')
  const [editar, setEditar] = useState<{ j: Jornada; novo: boolean } | null>(null)
  const [lote, setLote] = useState(false)
  const [decidir, setDecidir] = useState<{ j: Jornada; acao: 'reprovar' | 'reabrir' } | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const dados = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [obras, colaboradores, equipes, jornadas] = await Promise.all([
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em).sortBy('nome'),
      db.colaboradores.where('empresa_id').equals(eid).sortBy('nome'), db.equipes.where('empresa_id').equals(eid).toArray(),
      db.jornadas.where('empresa_id').equals(eid).filter((j) => !j.arquivado_em).toArray(),
    ])
    return { obras, colaboradores, equipes, jornadas }
  }, [db, eid])
  const obraId = params.get('obra') ?? dados?.obras[0]?.id ?? ''
  const meu = dados?.colaboradores.find((c) => c.membro_id && c.membro_id === membro?.id) ?? null
  const somenteProprio = ctx.tipoPerfil === 'colaborador'
  const podeAprovar = ctx.podeAprovar && ctx.tipoPerfil === 'interno'

  const lista = useMemo(() => {
    if (!dados) return [] as Colaborador[]
    if (somenteProprio) return meu ? [meu] : []
    const daObra = new Set(dados.equipes.filter((e) => !e.arquivado_em && e.obra_id === obraId).flatMap((e) => e.integrantes))
    const comApont = new Set(dados.jornadas.filter((j) => j.obra_id === obraId && j.data === dia).map((j) => j.colaborador_id))
    return dados.colaboradores.filter((c) => !c.arquivado_em && (c.ativo || comApont.has(c.id)))
      .sort((a, b) => Number(daObra.has(b.id)) - Number(daObra.has(a.id)) || a.nome.localeCompare(b.nome))
  }, [dados, somenteProprio, meu, obraId, dia])

  if (!dados || !empresa) return null
  const doDia = new Map(dados.jornadas.filter((j) => j.obra_id === obraId && j.data === dia).map((j) => [j.colaborador_id, j]))
  const daEquipe = new Set(dados.equipes.filter((e) => !e.arquivado_em && e.obra_id === obraId).flatMap((e) => e.integrantes))
  const mudar = (p: Record<string, string>) => setParams({ obra: obraId, data: dia, ...p }, { replace: true })
  const nova = (c: Colaborador, base?: Partial<Jornada>): Jornada => ({
    id: crypto.randomUUID(), empresa_id: eid, obra_id: obraId, colaborador_id: c.id, data: dia, tipo: 'trabalho', entrada: '07:00', saida: '17:00', intervalo_min: 60,
    atividade: null, observacao: null, status: 'registrada', motivo_status: null, latitude: null, longitude: null, arquivado_em: null, motivo_arquivamento: null, versao: 0, ...base,
  })
  const registradas = [...doDia.values()].filter((j) => j.status === 'registrada')

  async function aprovarTodas() {
    for (const j of registradas) await motor!.editar('jornadas', j as never, { ...j, status: 'aprovada' } as never, { novoItem: true })
    setAviso(`${registradas.length} apontamento(s) aprovados${online ? '' : ' no aparelho; o servidor confirma ao sincronizar'}.`)
    if (online) void sincronizarAgora()
  }

  if (somenteProprio && !meu) return (
    <div className="space-y-4"><Cabecalho titulo="Minha jornada" />
      <Vazio icone={<Clock className="size-8" />} titulo="Seu cadastro de colaborador ainda não foi ligado ao seu usuário" texto="Peça ao administrativo da obra para vincular seu usuário no cadastro de colaboradores." /></div>)

  return (
    <div className="space-y-4">
      <Cabecalho titulo={somenteProprio ? 'Minha jornada' : 'Jornada e apontamento'} subtitulo="Apontamento de horas por obra para controle de produção e custo de mão de obra. Não substitui o registro de ponto exigido pela legislação trabalhista." />
      <div className="flex flex-wrap items-end gap-2">
        <Campo rotulo="Obra">{(i) => <Selecao id={i} value={obraId} onChange={(e) => mudar({ obra: e.target.value })}>{dados.obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>}</Campo>
        {vista === 'dia' && <div className="flex items-end gap-1">
          <Botao variante="secundario" aria-label="Dia anterior" onClick={() => mudar({ data: somarDias(dia, -1) })}><ChevronLeft className="size-4" /></Botao>
          <Campo rotulo="Data">{(i) => <Entrada id={i} type="date" max={hoje} value={dia} onChange={(e) => e.target.value && mudar({ data: e.target.value })} />}</Campo>
          <Botao variante="secundario" aria-label="Próximo dia" disabled={dia >= hoje} onClick={() => mudar({ data: somarDias(dia, 1) })}><ChevronRight className="size-4" /></Botao>
        </div>}
      </div>
      {!obraId ? <Vazio titulo="Nenhuma obra disponível" /> : <>
        <Abas abas={[{ id: 'dia', rotulo: 'Apontamento do dia' }, { id: 'periodo', rotulo: 'Resumo do período' }]} ativa={vista} aoMudar={setVista} />
        {aviso && <Alerta tipo="sucesso">{aviso}</Alerta>}
        {vista === 'dia' ? <>
          <div className="flex flex-wrap gap-2">
            {!somenteProprio && ctx.podeCriar && <Botao variante="secundario" icone={<Users className="size-4" />} onClick={() => setLote(true)}>Apontar vários</Botao>}
            {podeAprovar && registradas.length > 0 && <Botao icone={<CheckCheck className="size-4" />} onClick={aprovarTodas}>Aprovar {registradas.length} registrada(s)</Botao>}
          </div>
          {lista.length === 0 ? <Vazio icone={<Users className="size-8" />} titulo="Nenhum colaborador cadastrado" texto="Cadastre os colaboradores em Equipes para apontar a jornada." /> : (
            <div className="overflow-x-auto rounded-xl border border-borda">
              <table className="w-full text-sm" aria-label="Apontamento do dia">
                <thead className="bg-superficie-2 text-left"><tr><th className="p-2">Colaborador</th><th className="p-2">Situação</th><th className="p-2">Horário</th><th className="p-2 text-right">Horas</th><th className="p-2 text-right">Extras</th><th className="p-2"><span className="sr-only">Ações</span></th></tr></thead>
                <tbody>{lista.map((c) => {
                  const j = doDia.get(c.id), h = j ? horasDe(j) : null
                  return (
                    <tr key={c.id} className="border-t border-borda">
                      <td className="p-2"><p className="font-medium">{c.nome}</p><p className="text-xs text-suave">{c.funcao}{!somenteProprio && !daEquipe.has(c.id) ? ' · fora das equipes desta obra' : ''}</p></td>
                      <td className="p-2">{j ? <div className="flex flex-wrap items-center gap-1"><StatusJornadaSelo s={j.status} />{j.tipo !== 'trabalho' && <Selo className="bg-stone-200 text-stone-800">{TIPOS_JORNADA[j.tipo]}</Selo>}<SeloSync estado={j._sync} compacto /></div> : <span className="text-suave">Sem apontamento</span>}
                        {j?.status === 'reprovada' && j.motivo_status && <p className="text-xs text-rose-700 dark:text-rose-300">Motivo: {j.motivo_status}</p>}</td>
                      <td className="p-2 whitespace-nowrap">{j?.tipo === 'trabalho' ? `${hhmm(j.entrada)}–${hhmm(j.saida)}${j.intervalo_min ? ` (int. ${j.intervalo_min} min)` : ''}` : '—'}</td>
                      <td className="p-2 text-right">{j ? fmtH(h?.horas) : ''}</td>
                      <td className="p-2 text-right">{j && h?.extras ? fmtH(h.extras) : ''}</td>
                      <td className="p-2 text-right whitespace-nowrap">
                        {!j && ctx.podeCriar && <Botao variante="secundario" onClick={() => setEditar({ j: nova(c), novo: true })}>Apontar</Botao>}
                        {j?.status === 'registrada' && <>
                          <Botao variante="fantasma" onClick={() => setEditar({ j, novo: false })}>Editar</Botao>
                          {podeAprovar && <><Botao variante="fantasma" aria-label={`Aprovar ${c.nome}`} onClick={() => aprovar(j)}><CheckCircle2 className="size-4 text-emerald-600" /></Botao>
                            <Botao variante="fantasma" aria-label={`Reprovar ${c.nome}`} onClick={() => setDecidir({ j, acao: 'reprovar' })}><XCircle className="size-4 text-rose-600" /></Botao></>}
                        </>}
                        {j && j.status !== 'registrada' && podeAprovar && <Botao variante="fantasma" icone={<RotateCcw className="size-4" />} onClick={() => setDecidir({ j, acao: 'reabrir' })}>Reabrir</Botao>}
                      </td>
                    </tr>)
                })}</tbody>
              </table>
            </div>
          )}
        </> : <ResumoPeriodo jornadas={dados.jornadas.filter((j) => j.obra_id === obraId && (!somenteProprio || j.colaborador_id === meu?.id))} colaboradores={dados.colaboradores} hoje={hoje} />}
      </>}
      {editar && <JornadaForm inicial={editar.j} novo={editar.novo} colaborador={dados.colaboradores.find((c) => c.id === editar.j.colaborador_id)!} proprio={somenteProprio} aoFechar={() => setEditar(null)} />}
      {lote && <LoteForm colaboradores={lista.filter((c) => !doDia.has(c.id) && c.ativo)} daEquipe={daEquipe} criar={nova} aoFechar={(n) => { setLote(false); if (n) setAviso(`${n} apontamento(s) registrados.`) }} />}
      {decidir && <DecisaoModal {...decidir} aoFechar={() => setDecidir(null)} />}
    </div>
  )

  async function aprovar(j: Jornada) {
    await motor!.editar('jornadas', j as never, { ...j, status: 'aprovada' } as never, { novoItem: true })
    if (online) void sincronizarAgora()
  }
}

function JornadaForm({ inicial, novo, colaborador, proprio, aoFechar }: { inicial: Jornada; novo: boolean; colaborador: Colaborador; proprio: boolean; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [f, setF] = useState<Jornada>({ ...inicial, entrada: hhmm(inicial.entrada) || null, saida: hhmm(inicial.saida) || null })
  const [erro, setErro] = useState<string | null>(null)
  const [local, setLocal] = useState(proprio && novo)
  const [salvando, setSalvando] = useState(false)
  const set = (p: Partial<Jornada>) => setF((x) => ({ ...x, ...p }))
  const h = f.tipo === 'trabalho' ? calcularHoras(f.entrada, f.saida, f.intervalo_min) : { horas: 0, extras: 0 }
  async function salvar() {
    setErro(null)
    if (f.tipo === 'trabalho' && !h) return setErro('Confira entrada, saída e intervalo: a jornada precisa ter entre 1 minuto e 16 horas.')
    let pos: { latitude: number | null; longitude: number | null } = { latitude: f.latitude, longitude: f.longitude }
    setSalvando(true)
    if (local && 'geolocation' in navigator) {
      pos = await new Promise((ok) => navigator.geolocation.getCurrentPosition((p) => ok({ latitude: Number(p.coords.latitude.toFixed(6)), longitude: Number(p.coords.longitude.toFixed(6)) }), () => ok(pos), { timeout: 8000, maximumAge: 60000 }))
    }
    const reg: Jornada = { ...f, ...pos, ...(f.tipo !== 'trabalho' ? { entrada: null, saida: null, intervalo_min: 0 } : {}), atividade: f.atividade?.trim() || null, observacao: f.observacao?.trim() || null, horas: undefined, horas_extras: undefined }
    try {
      if (novo) await motor!.criar('jornadas', reg as never); else await motor!.editar('jornadas', inicial as never, reg as never)
      if (online) void sincronizarAgora()
      aoFechar()
    } catch (e) { setErro(mensagemErro(e)) } finally { setSalvando(false) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`${colaborador.nome} · ${fData(f.data)}`} rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao carregando={salvando} onClick={salvar}>Salvar</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <Campo rotulo="Tipo">{(i) => <Selecao id={i} value={f.tipo} onChange={(e) => set({ tipo: e.target.value as TipoJornada })}>{Object.entries(TIPOS_JORNADA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>}</Campo>
        {f.tipo === 'trabalho' && <div className="grid grid-cols-3 gap-2">
          <Campo rotulo="Entrada">{(i) => <Entrada id={i} type="time" value={f.entrada ?? ''} onChange={(e) => set({ entrada: e.target.value || null })} />}</Campo>
          <Campo rotulo="Saída">{(i) => <Entrada id={i} type="time" value={f.saida ?? ''} onChange={(e) => set({ saida: e.target.value || null })} />}</Campo>
          <Campo rotulo="Intervalo (min)">{(i) => <Entrada id={i} type="number" min={0} max={600} step={15} value={f.intervalo_min} onChange={(e) => set({ intervalo_min: Math.max(0, Number(e.target.value) || 0) })} />}</Campo>
        </div>}
        {f.tipo === 'trabalho' && <p className="text-sm" aria-live="polite">{h ? <>Total: <strong>{fmtH(h.horas)}</strong>{h.extras > 0 && <> · extras: <strong>{fmtH(h.extras)}</strong> (acima de 8 h)</>}</> : 'Horário inválido.'} <span className="text-suave">O servidor recalcula ao sincronizar.</span></p>}
        <Campo rotulo="Serviço executado">{(i) => <Entrada id={i} value={f.atividade ?? ''} onChange={(e) => set({ atividade: e.target.value })} maxLength={500} placeholder="Ex.: alvenaria 2º pavimento" />}</Campo>
        <Campo rotulo="Observação">{(i) => <AreaTexto id={i} rows={2} value={f.observacao ?? ''} onChange={(e) => set({ observacao: e.target.value })} maxLength={1000} />}</Campo>
        {proprio && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={local} onChange={(e) => setLocal(e.target.checked)} /> Registrar minha localização neste apontamento</label>}
      </div>
    </Modal>
  )
}

function LoteForm({ colaboradores, daEquipe, criar, aoFechar }: { colaboradores: Colaborador[]; daEquipe: Set<string>; criar: (c: Colaborador, b?: Partial<Jornada>) => Jornada; aoFechar: (n?: number) => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [sel, setSel] = useState<Set<string>>(new Set(colaboradores.filter((c) => daEquipe.has(c.id)).map((c) => c.id)))
  const [b, setB] = useState({ entrada: '07:00', saida: '17:00', intervalo_min: 60, atividade: '' })
  const h = calcularHoras(b.entrada, b.saida, b.intervalo_min)
  async function salvar() {
    for (const c of colaboradores.filter((x) => sel.has(x.id))) await motor!.criar('jornadas', criar(c, { ...b, atividade: b.atividade.trim() || null }) as never)
    if (online) void sincronizarAgora()
    aoFechar(sel.size)
  }
  return (
    <Modal aberto aoFechar={() => aoFechar()} titulo="Apontar vários colaboradores" rodape={<><Botao variante="secundario" onClick={() => aoFechar()}>Cancelar</Botao><Botao disabled={!h || sel.size === 0} onClick={salvar}>Registrar {sel.size}</Botao></>}>
      <div className="space-y-3">
        {colaboradores.length === 0 ? <p className="text-sm text-suave">Todos os colaboradores ativos já têm apontamento neste dia.</p> : <>
          <div className="grid grid-cols-3 gap-2">
            <Campo rotulo="Entrada">{(i) => <Entrada id={i} type="time" value={b.entrada} onChange={(e) => setB({ ...b, entrada: e.target.value })} />}</Campo>
            <Campo rotulo="Saída">{(i) => <Entrada id={i} type="time" value={b.saida} onChange={(e) => setB({ ...b, saida: e.target.value })} />}</Campo>
            <Campo rotulo="Intervalo (min)">{(i) => <Entrada id={i} type="number" min={0} step={15} value={b.intervalo_min} onChange={(e) => setB({ ...b, intervalo_min: Number(e.target.value) || 0 })} />}</Campo>
          </div>
          <p className="text-sm">{h ? `${fmtH(h.horas)} por pessoa${h.extras ? `, ${fmtH(h.extras)} extras` : ''}` : 'Horário inválido.'}</p>
          <Campo rotulo="Serviço executado">{(i) => <Entrada id={i} value={b.atividade} onChange={(e) => setB({ ...b, atividade: e.target.value })} maxLength={500} />}</Campo>
          <fieldset className="max-h-60 space-y-1 overflow-y-auto rounded-lg border border-borda p-3"><legend className="px-1 text-sm font-medium">Quem trabalhou</legend>
            {colaboradores.map((c) => <label key={c.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sel.has(c.id)} onChange={(e) => { const s = new Set(sel); if (e.target.checked) s.add(c.id); else s.delete(c.id); setSel(s) }} />{c.nome}<span className="text-suave">{c.funcao}</span></label>)}
          </fieldset>
          <p className="text-xs text-suave">Faltas e atestados devem ser apontados individualmente.</p>
        </>}
      </div>
    </Modal>
  )
}

function DecisaoModal({ j, acao, aoFechar }: { j: Jornada; acao: 'reprovar' | 'reabrir'; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [motivo, setMotivo] = useState('')
  async function ok() {
    await motor!.editar('jornadas', j as never, { ...j, status: acao === 'reprovar' ? 'reprovada' : 'registrada', motivo_status: motivo.trim() } as never, { novoItem: true })
    if (online) void sincronizarAgora()
    aoFechar()
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={acao === 'reprovar' ? 'Reprovar apontamento' : 'Reabrir apontamento'} rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao variante={acao === 'reprovar' ? 'perigo' : 'primario'} disabled={motivo.trim().length < 5} onClick={ok}>Confirmar</Botao></>}>
      <Campo rotulo="Motivo" obrigatorio ajuda="Mínimo de 5 caracteres; fica registrado na auditoria.">{(i) => <AreaTexto id={i} rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
    </Modal>
  )
}

function ResumoPeriodo({ jornadas, colaboradores, hoje }: { jornadas: Jornada[]; colaboradores: Colaborador[]; hoje: string }) {
  const [de, setDe] = useState(hoje.slice(0, 8) + '01')
  const [ate, setAte] = useState(hoje)
  const linhas = useMemo(() => {
    const nome = new Map(colaboradores.map((c) => [c.id, c.nome]))
    const m = new Map<string, { horas: number; extras: number; dias: number; faltas: number; pendentes: number }>()
    for (const j of jornadas) {
      if (j.data < de || j.data > ate || j.status === 'reprovada') continue
      const r = m.get(j.colaborador_id) ?? { horas: 0, extras: 0, dias: 0, faltas: 0, pendentes: 0 }
      const h = horasDe(j)
      if (j.tipo === 'trabalho') { r.dias++; r.horas += h?.horas ?? 0; r.extras += h?.extras ?? 0 }
      if (j.tipo === 'falta') r.faltas++
      if (j.status === 'registrada') r.pendentes++
      m.set(j.colaborador_id, r)
    }
    return [...m.entries()].map(([id, r]) => ({ id, nome: nome.get(id) ?? '—', ...r })).sort((a, b) => a.nome.localeCompare(b.nome))
  }, [jornadas, de, ate, colaboradores])
  const tot = linhas.reduce((s, l) => ({ horas: s.horas + l.horas, extras: s.extras + l.extras }), { horas: 0, extras: 0 })
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Campo rotulo="De">{(i) => <Entrada id={i} type="date" value={de} max={ate} onChange={(e) => setDe(e.target.value)} />}</Campo>
        <Campo rotulo="Até">{(i) => <Entrada id={i} type="date" value={ate} min={de} max={hoje} onChange={(e) => setAte(e.target.value)} />}</Campo>
      </div>
      {linhas.length === 0 ? <Vazio titulo="Sem apontamentos no período" /> : (
        <div className="overflow-x-auto rounded-xl border border-borda">
          <table className="w-full text-sm" aria-label="Resumo de horas do período">
            <thead className="bg-superficie-2 text-left"><tr><th className="p-2">Colaborador</th><th className="p-2 text-right">Dias</th><th className="p-2 text-right">Horas</th><th className="p-2 text-right">Extras</th><th className="p-2 text-right">Faltas</th><th className="p-2 text-right">A aprovar</th></tr></thead>
            <tbody>{linhas.map((l) => <tr key={l.id} className="border-t border-borda"><td className="p-2">{l.nome}</td><td className="p-2 text-right">{l.dias}</td><td className="p-2 text-right">{fmtH(l.horas)}</td><td className="p-2 text-right">{fmtH(l.extras)}</td><td className="p-2 text-right">{l.faltas}</td><td className="p-2 text-right">{l.pendentes}</td></tr>)}</tbody>
            <tfoot className="border-t-2 border-borda font-medium"><tr><td className="p-2">Total</td><td /><td className="p-2 text-right">{fmtH(tot.horas)}</td><td className="p-2 text-right">{fmtH(tot.extras)}</td><td colSpan={2} /></tr></tfoot>
          </table>
        </div>
      )}
      <p className="text-xs text-suave">Reprovados não entram na soma. Apontamentos ainda não aprovados entram e aparecem em "A aprovar".</p>
    </div>
  )
}
