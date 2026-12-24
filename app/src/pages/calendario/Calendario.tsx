import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import clsx from 'clsx'
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, List, Plus } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fData, dataHora, hojeISO } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { gradeMes, itensDoDia, montarAgenda, ORIGENS, type ItemAgenda, type OrigemAgenda } from '../../lib/calendario'
import { TIPOS_EVENTO, type EventoCalendario, type TipoEvento } from '../../lib/types'
import { Abas, Alerta, AreaTexto, Botao, Cabecalho, Campo, Entrada, Modal, Selecao, SeloSync } from '../../components/ui'
import { useContextoModulo } from '../atividades/Atividades'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

/** Agenda consolidada: eventos cadastrados + datas que já existem nos módulos (OS, atividades, cronograma, documentos, qualificações) + feriados nacionais. */
export function CalendarioPagina() {
  const { db, empresa, pode } = useAuth()
  const ctx = useContextoModulo('calendario')
  const [params, setParams] = useSearchParams()
  const hoje = hojeISO()
  const mesRef = params.get('mes') ?? hoje.slice(0, 7)
  const ano = Number(mesRef.slice(0, 4)), mes = Number(mesRef.slice(5, 7))
  const obraFiltro = params.get('obra') ?? ''
  const [vista, setVista] = useState<'mes' | 'agenda'>(() => (window.matchMedia?.('(max-width: 640px)').matches ? 'agenda' : 'mes'))
  const [diaSel, setDiaSel] = useState<string | null>(null)
  const [origens, setOrigens] = useState<Set<OrigemAgenda>>(new Set(Object.keys(ORIGENS) as OrigemAgenda[]))
  const [editar, setEditar] = useState<{ e: EventoCalendario; novo: boolean } | null>(null)
  const eid = empresa?.id ?? ''
  const fontes = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [obras, eventos, os, atividades, cronograma, documentos, colaboradores] = await Promise.all([
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em).sortBy('nome'),
      db.eventos.where('empresa_id').equals(eid).toArray(), pode('os') ? db.os.where('empresa_id').equals(eid).toArray() : [],
      pode('atividades') ? db.atividades.where('empresa_id').equals(eid).toArray() : [], pode('planejamento') ? db.cronograma.where('empresa_id').equals(eid).toArray() : [],
      pode('documentos') ? db.documentos.where('empresa_id').equals(eid).toArray() : [], pode('equipes') ? db.colaboradores.where('empresa_id').equals(eid).toArray() : [],
    ])
    return { obras, eventos, os, atividades, cronograma, documentos, colaboradores }
  }, [db, eid])
  const semanas = useMemo(() => gradeMes(ano, mes), [ano, mes])
  const de = semanas[0][0], ate = semanas[semanas.length - 1][6]
  const itens = useMemo(() => {
    if (!fontes) return []
    return montarAgenda(fontes, de, ate, hoje).filter((i) => origens.has(i.origem) && (!obraFiltro || !i.obraId || i.obraId === obraFiltro))
  }, [fontes, de, ate, hoje, origens, obraFiltro])
  if (!fontes || !empresa) return null
  const nomeObra = new Map(fontes.obras.map((o) => [o.id, o.nome]))
  const mudarMes = (n: number) => { const d = new Date(Date.UTC(ano, mes - 1 + n, 1)); setParams({ mes: d.toISOString().slice(0, 7), ...(obraFiltro ? { obra: obraFiltro } : {}) }, { replace: true }) }
  const novoEvento = (dia?: string): EventoCalendario => ({
    id: crypto.randomUUID(), empresa_id: eid, obra_id: obraFiltro || null, titulo: '', tipo: 'reuniao', inicio: `${dia ?? hoje}T09:00`, fim: null, dia_inteiro: false, local: null, descricao: null, visivel_cliente: false,
    arquivado_em: null, motivo_arquivamento: null, versao: 0,
  })
  const doMes = itens.filter((i) => i.data.slice(0, 7) === mesRef || (i.fim && i.fim.slice(0, 7) >= mesRef && i.data.slice(0, 7) <= mesRef))
  const abrirItem = (i: ItemAgenda) => {
    const e = fontes.eventos.find((x) => `ev-${x.id}` === i.id)
    if (e) setEditar({ e, novo: false })
  }
  const Chip = ({ i }: { i: ItemAgenda }) => {
    const conteudo = <>{i.alerta && <AlertTriangle className="mr-0.5 inline size-3" aria-label="Atrasado ou vencido" />}{i.hora && <span className="font-medium">{i.hora} </span>}{i.titulo}</>
    const cls = clsx('block w-full truncate rounded border-l-4 px-1 py-0.5 text-left text-[11px] leading-tight', ORIGENS[i.origem].cor)
    const editavel = i.id.startsWith('ev-') && ctx.podeEditar && ctx.tipoPerfil === 'interno'
    if (!i.rota && !editavel) return <span className={cls} title={`${ORIGENS[i.origem].rotulo}: ${i.titulo}`}>{conteudo}</span>
    return i.rota ? <Link to={i.rota} className={cls} title={`${ORIGENS[i.origem].rotulo}: ${i.titulo}`}>{conteudo}</Link>
      : <button type="button" className={cls} title={`${ORIGENS[i.origem].rotulo}: ${i.titulo}`} onClick={() => abrirItem(i)}>{conteudo}</button>
  }

  return (
    <div className="space-y-4">
      <Cabecalho titulo="Calendário" subtitulo="Eventos da empresa e das obras, com prazos que já estão cadastrados nos módulos e feriados nacionais."
        acoes={ctx.podeCriar && ctx.tipoPerfil === 'interno' && <Botao icone={<Plus className="size-4" />} onClick={() => setEditar({ e: novoEvento(), novo: true })}>Novo evento</Botao>} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex items-center gap-1">
          <Botao variante="secundario" aria-label="Mês anterior" onClick={() => mudarMes(-1)}><ChevronLeft className="size-4" /></Botao>
          <h2 className="min-w-40 text-center text-lg font-semibold" aria-live="polite">{MESES[mes - 1].charAt(0).toUpperCase() + MESES[mes - 1].slice(1)} de {ano}</h2>
          <Botao variante="secundario" aria-label="Próximo mês" onClick={() => mudarMes(1)}><ChevronRight className="size-4" /></Botao>
          <Botao variante="fantasma" onClick={() => setParams({}, { replace: true })}>Hoje</Botao>
        </div>
        <Campo rotulo="Obra">{(i) => <Selecao id={i} value={obraFiltro} onChange={(e) => setParams({ mes: mesRef, ...(e.target.value ? { obra: e.target.value } : {}) }, { replace: true })}>
          <option value="">Todas as obras</option>{fontes.obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>}</Campo>
      </div>
      <fieldset className="flex flex-wrap gap-1" aria-label="Tipos exibidos">
        {(Object.keys(ORIGENS) as OrigemAgenda[]).map((o) => (
          <label key={o} className={clsx('flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-xs', origens.has(o) ? ORIGENS[o].cor : 'border-borda text-suave line-through')}>
            <input type="checkbox" className="sr-only" checked={origens.has(o)} onChange={() => { const s = new Set(origens); if (s.has(o)) s.delete(o); else s.add(o); setOrigens(s) }} />{ORIGENS[o].rotulo}
          </label>))}
      </fieldset>
      <Abas abas={[{ id: 'mes', rotulo: 'Mês' }, { id: 'agenda', rotulo: `Agenda (${doMes.length})` }]} ativa={vista} aoMudar={setVista} />
      {vista === 'mes' ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] table-fixed border-collapse" role="grid" aria-label={`Calendário de ${MESES[mes - 1]} de ${ano}`}>
            <thead><tr>{SEMANA.map((d) => <th key={d} className="p-1 text-xs font-medium text-suave">{d}</th>)}</tr></thead>
            <tbody>{semanas.map((s) => (
              <tr key={s[0]}>{s.map((d) => {
                const doDia = itensDoDia(itens, d), fora = d.slice(0, 7) !== mesRef
                return (
                  <td key={d} className={clsx('h-24 border border-borda p-1 align-top', fora && 'bg-superficie-2/60 text-suave', d === hoje && 'ring-2 ring-inset ring-primaria')}>
                    <button type="button" className="mb-0.5 text-xs font-medium hover:underline" onClick={() => setDiaSel(d)} aria-label={`${fData(d)}: ${doDia.length} item(ns)`}>{Number(d.slice(8))}</button>
                    <div className="space-y-0.5">{doDia.slice(0, 3).map((i) => <Chip key={i.id} i={i} />)}
                      {doDia.length > 3 && <button type="button" className="text-[11px] text-suave hover:underline" onClick={() => setDiaSel(d)}>+{doDia.length - 3} mais</button>}</div>
                  </td>)
              })}</tr>))}</tbody>
          </table>
        </div>
      ) : (
        doMes.length === 0 ? <p className="py-8 text-center text-suave"><CalendarDays className="mx-auto mb-2 size-8" />Nada agendado neste mês.</p> : (
          <ol className="space-y-3" aria-label="Agenda do mês">
            {[...new Set(doMes.map((i) => i.data))].map((d) => (
              <li key={d}>
                <h3 className={clsx('text-sm font-semibold', d === hoje && 'text-primaria-escura dark:text-primaria')}>{fData(d)} · {SEMANA[new Date(d + 'T12:00').getDay()]}{d === hoje ? ' · hoje' : ''}</h3>
                <ul className="mt-1 space-y-1">{doMes.filter((i) => i.data === d).map((i) => (
                  <li key={i.id} className="flex items-start gap-2">
                    <span className={clsx('mt-0.5 shrink-0 rounded border-l-4 px-1 text-[11px]', ORIGENS[i.origem].cor)}>{ORIGENS[i.origem].rotulo}</span>
                    <div className="min-w-0 flex-1 text-sm"><Chip i={i} />
                      <p className="text-xs text-suave">{[i.obraId ? nomeObra.get(i.obraId) : null, i.detalhe, i.fim && i.fim !== i.data ? `até ${fData(i.fim)}` : null].filter(Boolean).join(' · ')}</p></div>
                  </li>))}</ul>
              </li>))}
          </ol>
        )
      )}
      <p className="flex items-center gap-1 text-xs text-suave"><List className="size-3" />Datas de OS, atividades, cronograma, documentos e qualificações vêm dos próprios cadastros; mude-as lá. Feriados estaduais e municipais: cadastre como evento do tipo "Feriado local".</p>
      {diaSel && (
        <Modal aberto aoFechar={() => setDiaSel(null)} titulo={fData(diaSel)}
          rodape={ctx.podeCriar && ctx.tipoPerfil === 'interno' ? <Botao icone={<Plus className="size-4" />} onClick={() => { setEditar({ e: novoEvento(diaSel), novo: true }); setDiaSel(null) }}>Novo evento neste dia</Botao> : undefined}>
          {itensDoDia(itens, diaSel).length === 0 ? <p className="text-suave">Nada neste dia.</p> : <ul className="space-y-1">{itensDoDia(itens, diaSel).map((i) => <li key={i.id}><Chip i={i} /></li>)}</ul>}
        </Modal>
      )}
      {editar && <EventoForm inicial={editar.e} novo={editar.novo} obras={fontes.obras} podeArquivar={ctx.podeArquivar} aoFechar={() => setEditar(null)} />}
    </div>
  )
}

const paraLocal = (iso: string) => { const d = new Date(iso); if (isNaN(d.getTime())) return iso.slice(0, 16); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}` }

function EventoForm({ inicial, novo, obras, podeArquivar, aoFechar }: { inicial: EventoCalendario; novo: boolean; obras: { id: string; nome: string }[]; podeArquivar: boolean; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [f, setF] = useState({ ...inicial, inicio: paraLocal(inicial.inicio), fim: inicial.fim ? paraLocal(inicial.fim) : '' })
  const [erro, setErro] = useState<string | null>(null)
  const [arquivar, setArquivar] = useState<string | null>(null)
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  async function salvar(motivo?: string) {
    setErro(null)
    if (f.titulo.trim().length < 3) return setErro('Informe o título do evento.')
    const ini = f.dia_inteiro ? new Date(f.inicio.slice(0, 10) + 'T00:00') : new Date(f.inicio)
    const fim = f.fim ? (f.dia_inteiro ? new Date(f.fim.slice(0, 10) + 'T23:59') : new Date(f.fim)) : null
    if (isNaN(ini.getTime())) return setErro('Informe a data de início.')
    if (fim && fim < ini) return setErro('O fim não pode ser antes do início.')
    const reg: EventoCalendario = { ...f, titulo: f.titulo.trim(), local: f.local?.trim() || null, descricao: f.descricao?.trim() || null, inicio: ini.toISOString(), fim: fim?.toISOString() ?? null,
      ...(motivo ? { arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo } : {}) }
    try {
      if (novo) await motor!.criar('eventos', reg as never); else await motor!.editar('eventos', inicial as never, reg as never)
      if (online) void sincronizarAgora()
      aoFechar()
    } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={novo ? 'Novo evento' : 'Editar evento'}
      rodape={<>{!novo && podeArquivar && arquivar === null && <Botao variante="secundario" onClick={() => setArquivar('')}>Cancelar evento</Botao>}<Botao variante="secundario" onClick={aoFechar}>Fechar</Botao><Botao onClick={() => salvar()}>Salvar</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        {!novo && <div className="flex justify-end"><SeloSync estado={inicial._sync} /></div>}
        <Campo rotulo="Título" obrigatorio>{(i) => <Entrada id={i} value={f.titulo} onChange={(e) => set({ titulo: e.target.value })} maxLength={150} placeholder="Ex.: Reunião de obra semanal" />}</Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Tipo">{(i) => <Selecao id={i} value={f.tipo} onChange={(e) => set({ tipo: e.target.value as TipoEvento })}>{Object.entries(TIPOS_EVENTO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>}</Campo>
          <Campo rotulo="Obra">{(i) => <Selecao id={i} value={f.obra_id ?? ''} onChange={(e) => set({ obra_id: e.target.value || null, ...(e.target.value ? {} : { visivel_cliente: false }) })}><option value="">Geral da empresa</option>{obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>}</Campo>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.dia_inteiro} onChange={(e) => set({ dia_inteiro: e.target.checked })} /> Dia inteiro</label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Início" obrigatorio>{(i) => <Entrada id={i} type={f.dia_inteiro ? 'date' : 'datetime-local'} value={f.dia_inteiro ? f.inicio.slice(0, 10) : f.inicio} onChange={(e) => set({ inicio: f.dia_inteiro ? e.target.value + 'T00:00' : e.target.value })} />}</Campo>
          <Campo rotulo="Fim (opcional)">{(i) => <Entrada id={i} type={f.dia_inteiro ? 'date' : 'datetime-local'} value={f.dia_inteiro ? (f.fim ?? '').slice(0, 10) : f.fim ?? ''} onChange={(e) => set({ fim: e.target.value ? (f.dia_inteiro ? e.target.value + 'T23:59' : e.target.value) : '' })} />}</Campo>
        </div>
        <Campo rotulo="Local">{(i) => <Entrada id={i} value={f.local ?? ''} onChange={(e) => set({ local: e.target.value })} maxLength={200} />}</Campo>
        <Campo rotulo="Descrição">{(i) => <AreaTexto id={i} rows={3} value={f.descricao ?? ''} onChange={(e) => set({ descricao: e.target.value })} maxLength={2000} />}</Campo>
        {f.obra_id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.visivel_cliente} onChange={(e) => set({ visivel_cliente: e.target.checked })} /> Visível para o cliente da obra</label>}
        {!novo && inicial.criado_em && <p className="text-xs text-suave">Criado em {dataHora(inicial.criado_em)}</p>}
        {arquivar !== null && <div className="space-y-2 rounded-lg border border-amber-300 p-3">
          <Campo rotulo="Motivo do cancelamento" obrigatorio>{(i) => <Entrada id={i} value={arquivar} onChange={(e) => setArquivar(e.target.value)} />}</Campo>
          <Botao variante="perigo" disabled={arquivar.trim().length < 5} onClick={() => salvar(arquivar.trim())}>Confirmar cancelamento</Botao></div>}
      </div>
    </Modal>
  )
}
