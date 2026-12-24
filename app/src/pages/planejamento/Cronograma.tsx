import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import clsx from 'clsx'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Archive, ArrowDown, ArrowUp, CalendarRange, Diamond, FolderPlus, GanttChartSquare, IndentDecrease, IndentIncrease, LineChart as IconeCurva, Plus, Save, Table2, Wand2, X } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { api } from '../../lib/api'
import { data as fData, dataHora, hojeISO, numero, percentual } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import {
  arvoreEap, calcularCpm, consolidarGrupos, criaCiclo, curvaS, deDia, descendentes, duracao, indicadoresCronograma, paraDia, proximaOrdem, reprogramar, somarDias,
  type LinhaEap,
} from '../../lib/cronograma'
import type { CronogramaTarefa, Predecessora, TipoItemCronograma } from '../../lib/types'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Cartao, Entrada, Modal, Selecao, SeloSync, Vazio } from '../../components/ui'
import { useContextoModulo } from '../atividades/Atividades'

const ROTULO_TIPO: Record<TipoItemCronograma, string> = { grupo: 'Grupo (etapa da EAP)', tarefa: 'Tarefa', marco: 'Marco' }
const ESCALAS = { dia: { rotulo: 'Dias', px: 26 }, semana: { rotulo: 'Semanas', px: 9 }, mes: { rotulo: 'Meses', px: 3 } } as const
type Escala = keyof typeof ESCALAS

function useCronograma(obraId: string) {
  const { db } = useAuth()
  return useLiveQuery(() => (db ? db.cronograma.where('obra_id').equals(obraId).toArray() : []), [db, obraId])
}

/** Cronograma de uma obra: EAP, Gantt, caminho crítico, curva S e linha de base. */
export function CronogramaObra({ obraId }: { obraId: string }) {
  const { db, empresa, motor, online, sincronizarAgora, membro } = useAuth()
  const ctx = useContextoModulo('planejamento')
  const interno = membro?.perfis?.tipo === 'interno'
  const podeCriar = ctx.podeCriar && interno, podeEditar = ctx.podeEditar && interno
  const itens = useCronograma(obraId)
  const pessoas = useLiveQuery(() => (db && empresa ? db.diretorio.where('empresa_id').equals(empresa.id).sortBy('nome') : []), [db, empresa?.id]) ?? []
  const [vista, setVista] = useState<'gantt' | 'curva'>('gantt')
  const [escala, setEscala] = useState<Escala>('semana')
  const [editar, setEditar] = useState<{ item: CronogramaTarefa; novo: boolean } | null>(null)
  const [reprog, setReprog] = useState(false)
  const [base, setBase] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const hoje = hojeISO()

  const linhas = useMemo(() => arvoreEap(itens ?? []), [itens])
  const grupos = useMemo(() => consolidarGrupos(itens ?? []), [itens])
  const cpm = useMemo(() => calcularCpm(itens ?? []), [itens])
  const ind = useMemo(() => indicadoresCronograma(itens ?? [], hoje), [itens, hoje])
  const codigo = useMemo(() => new Map(linhas.map((l) => [l.item.id, l.codigo])), [linhas])
  const mudancas = useMemo(() => reprogramar(itens ?? []), [itens])

  if (!itens || !empresa) return null

  const novo = (tipo: TipoItemCronograma, parent: string | null = null) => {
    const irmaos = itens.filter((t) => !t.arquivado_em && t.parent_id === parent)
    const ultimo = linhas.filter((l) => l.item.tipo !== 'grupo' && l.item.fim).pop()?.item
    const inicio = ultimo?.fim ? somarDias(ultimo.fim, 1) : hoje
    setEditar({ novo: true, item: {
      id: crypto.randomUUID(), empresa_id: empresa.id, obra_id: obraId, parent_id: parent, ordem: proximaOrdem(irmaos), tipo, nome: '', descricao: null,
      inicio: tipo === 'grupo' ? null : inicio, fim: tipo === 'grupo' ? null : tipo === 'marco' ? inicio : somarDias(inicio, 4), peso: 1, percentual: 0,
      responsavel_id: null, predecessoras: [], arquivado_em: null, motivo_arquivamento: null, versao: 0,
    } })
  }

  const aplicarReprogramacao = async () => {
    if (!motor) return
    for (const m of mudancas) {
      const t = itens.find((x) => x.id === m.id)!
      await motor.editar('cronograma', t as never, { ...t, inicio: m.inicio, fim: m.fim } as never)
    }
    setReprog(false); setAviso(`${mudancas.length} item(ns) reprogramado(s) pelas dependências.`); sincronizarAgora()
  }

  const pendentes = itens.filter((t) => t._sync && t._sync !== 'sincronizado').length

  return (
    <div>
      {itens.filter((t) => !t.arquivado_em).length > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <Numero rotulo="Avanço realizado" valor={percentual(ind.realizado)} />
          <Numero rotulo="Previsto para hoje" valor={percentual(ind.previstoHoje)} />
          <Numero rotulo="Desvio" valor={`${ind.desvio > 0 ? '+' : ''}${numero(ind.desvio, 1)} p.p.`} alerta={ind.desvio < -5} />
          <Numero rotulo="Tarefas atrasadas" valor={String(ind.atrasadas)} alerta={ind.atrasadas > 0} />
          <Numero rotulo="No caminho crítico" valor={String(ind.criticas)} />
          <Numero rotulo="Término previsto" valor={fData(ind.termino)} detalhe={ind.terminoBase ? `Linha de base: ${fData(ind.terminoBase)}` : 'Sem linha de base'}
            alerta={!!ind.terminoBase && !!ind.termino && ind.termino > ind.terminoBase} />
        </div>
      )}
      {aviso && <div className="mb-3"><Alerta tipo="sucesso">{aviso}</Alerta></div>}
      {ind.semDatas > 0 && <div className="mb-3"><Alerta tipo="aviso">{ind.semDatas} tarefa(s) sem datas ficam fora do Gantt, da curva S e do avanço.</Alerta></div>}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-borda bg-superficie p-0.5" role="group" aria-label="Visualização">
          <button className={clsx('flex min-h-10 items-center gap-1.5 rounded-md px-3 text-sm', vista === 'gantt' && 'bg-primaria font-semibold text-[#1F1F1F]')} aria-pressed={vista === 'gantt'} onClick={() => setVista('gantt')}><GanttChartSquare className="size-4" />Gantt</button>
          <button className={clsx('flex min-h-10 items-center gap-1.5 rounded-md px-3 text-sm', vista === 'curva' && 'bg-primaria font-semibold text-[#1F1F1F]')} aria-pressed={vista === 'curva'} onClick={() => setVista('curva')}><IconeCurva className="size-4" />Curva S</button>
        </div>
        {vista === 'gantt' && (
          <Selecao aria-label="Escala do Gantt" value={escala} onChange={(e) => setEscala(e.target.value as Escala)} className="!w-auto">
            {Object.entries(ESCALAS).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
          </Selecao>
        )}
        <span className="flex-1" />
        {podeCriar && <>
          <Botao variante="secundario" icone={<FolderPlus className="size-4" />} onClick={() => novo('grupo')}>Novo grupo</Botao>
          <Botao variante="secundario" icone={<Diamond className="size-4" />} onClick={() => novo('marco')}>Novo marco</Botao>
          <Botao icone={<Plus className="size-4" />} onClick={() => novo('tarefa')}>Nova tarefa</Botao>
        </>}
        {podeEditar && mudancas.length > 0 && <Botao variante="secundario" icone={<Wand2 className="size-4" />} onClick={() => setReprog(true)}>Aplicar dependências ({mudancas.length})</Botao>}
        {ctx.podeAprovar && interno && itens.some((t) => !t.arquivado_em && t.tipo !== 'grupo') && (
          <Botao variante="secundario" icone={<Save className="size-4" />} disabled={!online} title={online ? undefined : 'Precisa de internet'} onClick={() => setBase(true)}>Salvar linha de base</Botao>
        )}
      </div>

      {linhas.length === 0 ? (
        <Vazio icone={<CalendarRange className="size-8" />} titulo="Cronograma ainda não montado"
          texto={podeCriar ? 'Comece pelos grupos da EAP (ex.: Fundações, Estrutura, Alvenaria) e inclua as tarefas e marcos de cada um.' : 'O planejamento desta obra ainda não foi cadastrado.'} />
      ) : vista === 'gantt' ? (
        <Gantt linhas={linhas} grupos={grupos} cpm={cpm} codigo={codigo} escala={escala} hoje={hoje}
          aoAbrir={(t) => setEditar({ item: t, novo: false })} />
      ) : (
        <CurvaS itens={itens} hoje={hoje} />
      )}
      {pendentes > 0 && <p className="mt-2 text-xs text-suave">{pendentes} item(ns) aguardando envio ao servidor.</p>}

      {editar && <TarefaForm key={editar.item.id} item={editar.item} novo={editar.novo} itens={itens} codigo={codigo} pessoas={pessoas}
        podeEditar={editar.novo ? podeCriar : podeEditar} podeArquivar={ctx.podeArquivar && interno} aoFechar={() => setEditar(null)}
        aoNovoFilho={(pai) => { setEditar(null); novo('tarefa', pai) }} />}

      <Modal aberto={reprog} aoFechar={() => setReprog(false)} titulo="Aplicar dependências"
        rodape={<><Botao variante="secundario" onClick={() => setReprog(false)}>Cancelar</Botao><Botao onClick={aplicarReprogramacao}>Reprogramar {mudancas.length} item(ns)</Botao></>}>
        <p className="text-sm">As datas abaixo seguem as predecessoras, mantendo a duração de cada tarefa. Tarefas sem predecessoras não mudam.</p>
        <ul className="mt-3 grid gap-1 text-sm">
          {mudancas.map((m) => { const t = itens.find((x) => x.id === m.id)!; return (
            <li key={m.id} className="rounded-lg bg-superficie-2 p-2"><strong>{codigo.get(m.id)} {t.nome}</strong><br />
              {fData(t.inicio)} – {fData(t.fim)} → <strong>{fData(m.inicio)} – {fData(m.fim)}</strong></li>) })}
        </ul>
      </Modal>
      {base && <LinhaBaseModal obraId={obraId} pendentes={pendentes} aoFechar={() => setBase(false)} aoSalvar={() => { setBase(false); setAviso('Linha de base salva.'); sincronizarAgora() }} />}
    </div>
  )
}

function Numero({ rotulo, valor, detalhe, alerta }: { rotulo: string; valor: string; detalhe?: string; alerta?: boolean }) {
  return (
    <div className={clsx('rounded-xl border bg-superficie p-3 shadow-sm', alerta ? 'border-rose-300 dark:border-rose-800' : 'border-borda')}>
      <p className="text-xs text-suave">{rotulo}</p>
      <p className={clsx('text-lg font-bold', alerta && 'text-rose-700 dark:text-rose-300')}>{valor}</p>
      {detalhe && <p className="text-xs text-suave">{detalhe}</p>}
    </div>
  )
}

// ------------------------------------------------------------------ Gantt
function Gantt({ linhas, grupos, cpm, codigo, escala, hoje, aoAbrir }: {
  linhas: LinhaEap[]; grupos: ReturnType<typeof consolidarGrupos>; cpm: ReturnType<typeof calcularCpm>; codigo: Map<string, string>
  escala: Escala; hoje: string; aoAbrir: (t: CronogramaTarefa) => void
}) {
  const datas = (t: CronogramaTarefa) => (t.tipo === 'grupo' ? grupos.get(t.id) : null) ?? { inicio: t.inicio, fim: t.fim, percentual: Number(t.percentual) }
  // sem nenhuma data ainda (só grupos), a régua mostra o mês corrente
  const todas = [...linhas.flatMap((l) => { const d = datas(l.item); return [d.inicio, d.fim, l.item.linha_base_inicio, l.item.linha_base_fim] }).filter(Boolean) as string[], ...(linhas.some((l) => l.item.inicio) ? [] : [hoje])]
  const rolagem = useRef<HTMLDivElement>(null)
  const ini = paraDia(todas.reduce((a, b) => (a < b ? a : b))) - 3
  const fim = paraDia(todas.reduce((a, b) => (a > b ? a : b))) + 7
  const px = ESCALAS[escala].px
  const largura = (fim - ini + 1) * px
  const x = (iso: string) => (paraDia(iso) - ini) * px
  // marcas do eixo: meses (sempre) e dias/semanas conforme a escala
  const meses: { x: number; rotulo: string }[] = []
  for (let d = ini; d <= fim; d++) { const iso = deDia(d); if (iso.endsWith('-01') || d === ini) meses.push({ x: (d - ini) * px, rotulo: new Intl.DateTimeFormat('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(d * 86_400_000)) }) }
  const marcas: { x: number; rotulo: string }[] = []
  if (escala !== 'mes') for (let d = ini; d <= fim; d++) { const iso = deDia(d); const dow = new Date(d * 86_400_000).getUTCDay(); if (escala === 'dia' || dow === 1) marcas.push({ x: (d - ini) * px, rotulo: iso.slice(8, 10) }) }
  const hojeX = paraDia(hoje) >= ini && paraDia(hoje) <= fim ? x(hoje) : null

  return (
    <div className="rounded-xl border border-borda bg-superficie shadow-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-borda px-3 py-2 text-xs text-suave">
        <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-5 rounded-sm bg-[var(--grafico-ref)]" />Previsto</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-5 rounded-sm bg-[var(--grafico-real)]" />Realizado</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-5 rounded-sm border-2 border-rose-600" />Caminho crítico</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-1 w-5 rounded-sm bg-stone-400" />Linha de base</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-0.5 bg-sky-600" />Hoje</span>
      </div>
      <div ref={rolagem} className="overflow-x-auto">
        <table className="border-separate border-spacing-0 text-sm" role="grid" aria-label="Cronograma da obra">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-20 w-44 min-w-44 border-b border-r border-borda bg-superficie px-2 py-1 text-left text-xs font-medium text-suave sm:w-80 sm:min-w-80">Item da EAP</th>
              <th scope="col" className="hidden border-b border-borda px-2 text-right text-xs font-medium text-suave md:table-cell">Dur.</th>
              <th scope="col" className="hidden border-b border-borda px-2 text-left text-xs font-medium text-suave md:table-cell">Início</th>
              <th scope="col" className="hidden border-b border-borda px-2 text-left text-xs font-medium text-suave md:table-cell">Término</th>
              <th scope="col" className="hidden border-b border-borda px-2 text-right text-xs font-medium text-suave sm:table-cell">%</th>
              <th scope="col" className="hidden border-b border-r border-borda px-2 text-left text-xs font-medium text-suave lg:table-cell">Predec.</th>
              <th scope="col" className="border-b border-borda p-0" style={{ minWidth: largura }}>
                <div className="relative h-10" style={{ width: largura }} aria-hidden>
                  {meses.map((m) => <span key={m.x} className="absolute top-0.5 border-l border-borda pl-1 text-[11px] font-semibold text-suave" style={{ left: m.x }}>{m.rotulo}</span>)}
                  {marcas.map((m) => <span key={m.x} className="absolute bottom-0.5 pl-0.5 text-[10px] text-suave" style={{ left: m.x }}>{m.rotulo}</span>)}
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {linhas.map(({ item: t, nivel, codigo: cod }) => {
              const d = datas(t), c = cpm.get(t.id)
              const critica = !!c?.critica
              const atrasada = t.tipo !== 'grupo' && !!t.fim && t.fim < hoje && Number(t.percentual) < 100
              const preds = (t.predecessoras ?? []).map((p) => `${codigo.get(p.id) ?? '?'}${p.tipo}${p.defasagem ? (p.defasagem > 0 ? `+${p.defasagem}` : p.defasagem) : ''}`).join('; ')
              return (
                <tr key={t.id} className="group cursor-pointer hover:bg-superficie-2" onClick={() => aoAbrir(t)}>
                  <th scope="row" className="sticky left-0 z-10 border-b border-r border-borda bg-superficie px-2 py-1.5 text-left font-normal group-hover:bg-superficie-2">
                    <button className="flex w-full items-center gap-1.5 text-left" style={{ paddingLeft: nivel * 14 }} aria-label={`${cod} ${t.nome}: abrir`}>
                      <span className="shrink-0 text-xs text-suave">{cod}</span>
                      {t.tipo === 'marco' && <Diamond className="size-3.5 shrink-0 text-destaque" aria-label="Marco" />}
                      <span className={clsx('truncate', t.tipo === 'grupo' && 'font-semibold', atrasada && 'text-rose-700 dark:text-rose-300')}>{t.nome}</span>
                      {t._sync && t._sync !== 'sincronizado' && <SeloSync estado={t._sync} compacto />}
                    </button>
                  </th>
                  <td className="hidden border-b border-borda px-2 text-right tabular-nums md:table-cell">{t.tipo === 'grupo' ? (d.inicio && d.fim ? `${paraDia(d.fim) - paraDia(d.inicio) + 1}d` : '—') : `${duracao(t)}d`}</td>
                  <td className="hidden border-b border-borda px-2 tabular-nums md:table-cell">{fData(d.inicio)}</td>
                  <td className="hidden border-b border-borda px-2 tabular-nums md:table-cell">{fData(d.fim)}</td>
                  <td className="hidden border-b border-borda px-2 text-right tabular-nums sm:table-cell">{percentual(d.percentual)}</td>
                  <td className="hidden max-w-28 truncate border-b border-r border-borda px-2 text-xs text-suave lg:table-cell" title={preds}>{preds || '—'}</td>
                  <td className="border-b border-borda p-0">
                    <div className="relative h-9" style={{ width: largura }}>
                      {hojeX !== null && <span className="absolute inset-y-0 w-0.5 bg-sky-600/70" style={{ left: hojeX }} aria-hidden />}
                      {t.linha_base_inicio && t.linha_base_fim && (
                        <span className="absolute bottom-1 h-1 rounded-sm bg-stone-400" style={{ left: x(t.linha_base_inicio), width: Math.max(px, x(t.linha_base_fim) - x(t.linha_base_inicio) + px) }}
                          title={`Linha de base: ${fData(t.linha_base_inicio)} a ${fData(t.linha_base_fim)}`} />
                      )}
                      {d.inicio && d.fim && (t.tipo === 'marco' ? (
                        <span className={clsx('absolute top-2 size-4 rotate-45 border-2', Number(t.percentual) >= 100 ? 'bg-[var(--grafico-real)]' : 'bg-superficie', critica ? 'border-rose-600' : 'border-[var(--grafico-real)]')}
                          style={{ left: x(d.inicio) + px / 2 - 8 }} title={`${t.nome}: ${fData(d.inicio)}`} />
                      ) : t.tipo === 'grupo' ? (
                        <span className="absolute top-2.5 h-2.5 rounded-sm bg-stone-700 dark:bg-stone-300" style={{ left: x(d.inicio), width: x(d.fim) - x(d.inicio) + px }}
                          title={`${t.nome}: ${fData(d.inicio)} a ${fData(d.fim)} · ${percentual(d.percentual)}`} />
                      ) : (
                        <span className={clsx('absolute top-1.5 h-4 overflow-hidden rounded bg-[var(--grafico-ref)]', critica && 'ring-2 ring-rose-600')}
                          style={{ left: x(d.inicio), width: x(d.fim) - x(d.inicio) + px }} title={`${t.nome}: ${fData(d.inicio)} a ${fData(d.fim)} · ${percentual(d.percentual)}${critica ? ' · caminho crítico' : c ? ` · folga ${c.folga} dia(s)` : ''}`}>
                          <span className="block h-full bg-[var(--grafico-real)]" style={{ width: `${d.percentual}%` }} />
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ Curva S
function CurvaS({ itens, hoje }: { itens: CronogramaTarefa[]; hoje: string }) {
  const pontos = useMemo(() => curvaS(itens, hoje), [itens, hoje])
  const [tabela, setTabela] = useState(false)
  if (pontos.length === 0) return <Alerta tipo="info">Informe as datas das tarefas para ver a curva S.</Alerta>
  const temBase = pontos.some((p) => p.linhaBase !== null)
  const dados = pontos.map((p) => ({ ...p, rotulo: fData(p.data).slice(0, 5) }))
  return (
    <Cartao titulo="Curva S: avanço físico acumulado (%)" acoes={
      <button onClick={() => setTabela((v) => !v)} className="flex items-center gap-1 rounded px-2 py-1 text-xs text-suave hover:bg-superficie-2" aria-pressed={tabela}>
        <Table2 className="size-3.5" /> {tabela ? 'Gráfico' : 'Tabela'}</button>}>
      {tabela ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-borda text-left text-suave"><th className="py-1.5 pr-3 font-medium">Data</th><th className="pr-3 text-right font-medium">Previsto</th>{temBase && <th className="pr-3 text-right font-medium">Linha de base</th>}<th className="pr-3 text-right font-medium">Realizado</th></tr></thead>
            <tbody>{pontos.map((p) => <tr key={p.data} className="border-b border-borda/60"><td className="py-1.5 pr-3">{fData(p.data)}</td><td className="pr-3 text-right tabular-nums">{percentual(p.previsto)}</td>
              {temBase && <td className="pr-3 text-right tabular-nums">{p.linhaBase === null ? '—' : percentual(p.linhaBase)}</td>}<td className="pr-3 text-right tabular-nums">{p.realizado === null ? '—' : percentual(p.realizado)}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={dados} margin={{ left: 0, right: 16, top: 8 }}>
            <CartesianGrid vertical={false} stroke="var(--borda)" />
            <XAxis dataKey="rotulo" stroke="var(--texto-suave)" fontSize={12} minTickGap={16} />
            <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} stroke="var(--texto-suave)" fontSize={12} width={44} />
            <Tooltip formatter={(v) => (v === null || v === undefined ? '—' : percentual(Number(v)))} labelFormatter={(_, p) => (p?.[0] ? fData((p[0].payload as { data: string }).data) : '')}
              contentStyle={{ background: 'var(--superficie)', border: '1px solid var(--borda)', borderRadius: 8, fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line isAnimationActive={false} type="monotone" dataKey="previsto" name="Previsto (atual)" stroke="var(--grafico-ref)" strokeWidth={2} dot={false} />
            {temBase && <Line isAnimationActive={false} type="monotone" dataKey="linhaBase" name="Linha de base" stroke="var(--grafico-ref)" strokeWidth={2} strokeDasharray="5 4" dot={false} />}
            <Line isAnimationActive={false} type="linear" dataKey="realizado" name="Realizado" stroke="var(--grafico-real)" strokeWidth={2} dot={{ r: 4 }} connectNulls={false} />
          </LineChart>
        </ResponsiveContainer>
      )}
      <p className="mt-2 text-xs text-suave">O realizado usa o avanço registrado a cada dia. O previsto distribui o peso de cada tarefa igualmente entre seus dias.</p>
    </Cartao>
  )
}

// ------------------------------------------------------------------ Formulário
function TarefaForm({ item, novo, itens, codigo, pessoas, podeEditar, podeArquivar, aoFechar, aoNovoFilho }: {
  item: CronogramaTarefa; novo: boolean; itens: CronogramaTarefa[]; codigo: Map<string, string>; pessoas: { id: string; nome: string; ativo: boolean }[]
  podeEditar: boolean; podeArquivar: boolean; aoFechar: () => void; aoNovoFilho: (pai: string) => void
}) {
  const { motor, sincronizarAgora } = useAuth()
  const [t, setT] = useState<CronogramaTarefa>({ ...item, predecessoras: item.predecessoras ?? [] })
  const [erro, setErro] = useState<string | null>(null)
  const [arquivar, setArquivar] = useState<string | null>(null)
  const set = (p: Partial<CronogramaTarefa>) => setT((x) => ({ ...x, ...p }))
  const bloqueados = descendentes(itens, t.id)
  const gruposDisponiveis = itens.filter((g) => g.tipo === 'grupo' && !g.arquivado_em && !bloqueados.has(g.id))
  const candidatas = itens.filter((x) => x.tipo !== 'grupo' && !x.arquivado_em && x.id !== t.id)
  const dur = t.inicio && t.fim ? duracao(t) : ''
  const irmaos = itens.filter((x) => !x.arquivado_em && x.parent_id === t.parent_id && x.id !== t.id).sort((a, b) => a.ordem - b.ordem)
  const somente = !podeEditar || !!t.arquivado_em

  const validar = (): string | null => {
    if (t.nome.trim().length < 2) return 'Informe o nome.'
    if (t.tipo !== 'grupo') {
      if (!t.inicio || !t.fim) return 'Informe início e término.'
      if (t.fim < t.inicio) return 'O término não pode ser antes do início.'
      if (!(Number(t.peso) > 0)) return 'O peso deve ser maior que zero.'
    }
    if (t.predecessoras.some((p) => !p.id)) return 'Escolha a tarefa de cada predecessora.'
    if (new Set(t.predecessoras.map((p) => p.id)).size !== t.predecessoras.length) return 'Predecessora repetida.'
    if (criaCiclo(itens, t.id, t.predecessoras)) return 'Dependência circular: a sequência voltaria para este item.'
    return null
  }
  const salvar = async (extra: Partial<CronogramaTarefa> = {}) => {
    if (!motor) return
    const final = { ...t, ...extra, nome: t.nome.trim(), descricao: t.descricao?.trim() || null, fim: t.tipo === 'marco' ? t.inicio : t.fim,
      predecessoras: t.tipo === 'grupo' ? [] : t.predecessoras.map((p) => ({ ...p, defasagem: Number(p.defasagem) || 0 })) }
    const e = validar(); if (e) return setErro(e)
    try {
      if (novo) await motor.criar('cronograma', final as never)
      else await motor.editar('cronograma', item as never, final as never)
      sincronizarAgora(); aoFechar()
    } catch (x) { setErro(mensagemErro(x)) }
  }
  const mover = async (patch: Partial<CronogramaTarefa>) => {
    if (!motor) return
    await motor.editar('cronograma', item as never, { ...item, ...patch } as never); sincronizarAgora(); aoFechar()
  }
  const anterior = irmaos.filter((x) => x.ordem < t.ordem).pop()
  const seguinte = irmaos.find((x) => x.ordem > t.ordem)
  const pai = itens.find((x) => x.id === t.parent_id)

  return (
    <Modal aberto aoFechar={aoFechar} titulo={novo ? `Novo: ${ROTULO_TIPO[t.tipo].toLowerCase()}` : `${codigo.get(t.id) ?? ''} ${item.nome}`}
      rodape={somente ? <Botao variante="secundario" onClick={aoFechar}>Fechar</Botao> : <><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={() => salvar()}>{novo ? 'Incluir' : 'Salvar'}</Botao></>}>
      {erro && <div className="mb-3"><Alerta tipo="erro">{erro}</Alerta></div>}
      {t.arquivado_em && <div className="mb-3"><Alerta tipo="aviso">Arquivado em {dataHora(t.arquivado_em)}: {t.motivo_arquivamento}</Alerta></div>}
      <fieldset disabled={somente} className="grid gap-3">
        <Campo rotulo="Nome" obrigatorio>{(i) => <Entrada id={i} maxLength={200} value={t.nome} onChange={(e) => set({ nome: e.target.value })} placeholder={t.tipo === 'grupo' ? 'Ex.: Fundações' : t.tipo === 'marco' ? 'Ex.: Estrutura concluída' : 'Ex.: Concretagem das sapatas'} />}</Campo>
        <Campo rotulo="Dentro do grupo">{(i) => (
          <Selecao id={i} value={t.parent_id ?? ''} onChange={(e) => set({ parent_id: e.target.value || null, ordem: proximaOrdem(itens.filter((x) => !x.arquivado_em && x.parent_id === (e.target.value || null))) })}>
            <option value="">(nível principal)</option>
            {gruposDisponiveis.map((g) => <option key={g.id} value={g.id}>{codigo.get(g.id)} {g.nome}</option>)}
          </Selecao>)}</Campo>
        {t.tipo !== 'grupo' && <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Campo rotulo={t.tipo === 'marco' ? 'Data' : 'Início'} obrigatorio>{(i) => <Entrada id={i} type="date" value={t.inicio ?? ''} onChange={(e) => {
              const ini = e.target.value || null
              set({ inicio: ini, fim: t.tipo === 'marco' ? ini : ini && dur ? somarDias(ini, Number(dur) - 1) : t.fim })
            }} />}</Campo>
            {t.tipo === 'tarefa' && <>
              <Campo rotulo="Duração (dias corridos)">{(i) => <Entrada id={i} type="number" min={1} max={3650} inputMode="numeric" value={dur} onChange={(e) => {
                const n = Math.max(1, Number(e.target.value) || 1); if (t.inicio) set({ fim: somarDias(t.inicio, n - 1) })
              }} />}</Campo>
              <Campo rotulo="Término" obrigatorio>{(i) => <Entrada id={i} type="date" value={t.fim ?? ''} min={t.inicio ?? undefined} onChange={(e) => set({ fim: e.target.value || null })} />}</Campo>
            </>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Peso no avanço" ajuda="Ex.: custo ou horas previstas. Pesos maiores contam mais no % da obra.">{(i) => <Entrada id={i} type="number" min={0.01} step="any" inputMode="decimal" value={t.peso} onChange={(e) => set({ peso: Number(e.target.value) })} />}</Campo>
            <Campo rotulo="Responsável">{(i) => (
              <Selecao id={i} value={t.responsavel_id ?? ''} onChange={(e) => set({ responsavel_id: e.target.value || null })}>
                <option value="">—</option>
                {pessoas.filter((p) => p.ativo || p.id === t.responsavel_id).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </Selecao>)}</Campo>
          </div>
          {t.tipo === 'tarefa' ? (
            <Campo rotulo={`Avanço físico: ${percentual(t.percentual)}`}>{(i) => <input id={i} type="range" min={0} max={100} step={5} value={t.percentual} onChange={(e) => set({ percentual: Number(e.target.value) })} className="w-full accent-[var(--grafico-real)]" />}</Campo>
          ) : (
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5" checked={Number(t.percentual) >= 100} onChange={(e) => set({ percentual: e.target.checked ? 100 : 0 })} />Marco atingido</label>
          )}
          <div>
            <p className="rotulo">Predecessoras</p>
            <ul className="grid gap-2">
              {t.predecessoras.map((p, idx) => (
                <li key={idx} className="grid grid-cols-[1fr_auto_5rem_auto] items-center gap-2">
                  <Selecao aria-label={`Predecessora ${idx + 1}`} value={p.id} onChange={(e) => set({ predecessoras: t.predecessoras.map((q, j) => (j === idx ? { ...q, id: e.target.value } : q)) })}>
                    <option value="">Escolha…</option>
                    {candidatas.map((c) => <option key={c.id} value={c.id}>{codigo.get(c.id)} {c.nome}</option>)}
                  </Selecao>
                  <Selecao aria-label={`Tipo da predecessora ${idx + 1}`} value={p.tipo} onChange={(e) => set({ predecessoras: t.predecessoras.map((q, j) => (j === idx ? { ...q, tipo: e.target.value as Predecessora['tipo'] } : q)) })} className="!w-auto">
                    <option value="TI">Término → início</option><option value="II">Início → início</option>
                  </Selecao>
                  <Entrada aria-label={`Defasagem da predecessora ${idx + 1} (dias)`} type="number" min={-365} max={365} value={p.defasagem} onChange={(e) => set({ predecessoras: t.predecessoras.map((q, j) => (j === idx ? { ...q, defasagem: Number(e.target.value) } : q)) })} />
                  <button type="button" className="grid size-10 place-items-center rounded-lg hover:bg-superficie-2" aria-label={`Remover predecessora ${idx + 1}`} onClick={() => set({ predecessoras: t.predecessoras.filter((_, j) => j !== idx) })}><X className="size-4" /></button>
                </li>
              ))}
            </ul>
            {candidatas.length > 0 && <Botao type="button" variante="fantasma" className="mt-1" icone={<Plus className="size-4" />} onClick={() => set({ predecessoras: [...t.predecessoras, { id: '', tipo: 'TI', defasagem: 0 }] })}>Adicionar predecessora</Botao>}
            <p className="mt-1 text-xs text-suave">Defasagem em dias corridos (negativa antecipa). As datas só mudam ao usar "Aplicar dependências".</p>
          </div>
        </>}
        <Campo rotulo="Observações">{(i) => <AreaTexto id={i} rows={2} maxLength={5000} value={t.descricao ?? ''} onChange={(e) => set({ descricao: e.target.value })} />}</Campo>
      </fieldset>

      {!novo && podeEditar && !t.arquivado_em && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-borda pt-3">
          {item.tipo === 'grupo' && <Botao variante="secundario" icone={<Plus className="size-4" />} onClick={() => aoNovoFilho(item.id)}>Incluir tarefa no grupo</Botao>}
          <Botao variante="fantasma" icone={<ArrowUp className="size-4" />} disabled={!anterior} onClick={() => mover({ ordem: anterior ? (irmaos.filter((x) => x.ordem < anterior.ordem).pop()?.ordem ?? anterior.ordem - 1) / 2 + anterior.ordem / 2 : t.ordem })}>Subir</Botao>
          <Botao variante="fantasma" icone={<ArrowDown className="size-4" />} disabled={!seguinte} onClick={() => mover({ ordem: seguinte ? ((irmaos.find((x) => x.ordem > seguinte.ordem)?.ordem ?? seguinte.ordem + 1) + seguinte.ordem) / 2 : t.ordem })}>Descer</Botao>
          <Botao variante="fantasma" icone={<IndentIncrease className="size-4" />} disabled={!anterior || anterior.tipo !== 'grupo'} title="Colocar dentro do grupo de cima"
            onClick={() => anterior && mover({ parent_id: anterior.id, ordem: proximaOrdem(itens.filter((x) => !x.arquivado_em && x.parent_id === anterior.id)) })}>Recuar</Botao>
          <Botao variante="fantasma" icone={<IndentDecrease className="size-4" />} disabled={!pai} title="Tirar do grupo"
            onClick={() => pai && mover({ parent_id: pai.parent_id, ordem: Number(pai.ordem) + 0.5 })}>Avançar nível</Botao>
          {podeArquivar && <Botao variante="fantasma" icone={<Archive className="size-4" />} onClick={() => setArquivar('')}>Arquivar</Botao>}
        </div>
      )}
      {arquivar !== null && (
        <div className="mt-3 grid gap-2 rounded-lg border border-borda p-3">
          <Campo rotulo="Justificativa do arquivamento" obrigatorio>{(i) => <AreaTexto id={i} rows={2} value={arquivar} onChange={(e) => setArquivar(e.target.value)} />}</Campo>
          {itens.some((x) => !x.arquivado_em && (x.predecessoras ?? []).some((p) => p.id === item.id)) && <Alerta tipo="aviso">Outras tarefas dependem deste item: retire a dependência antes de arquivar.</Alerta>}
          <Botao variante="perigo" disabled={arquivar.trim().length < 5} onClick={() => salvar({ arquivado_em: new Date().toISOString(), motivo_arquivamento: arquivar.trim() })}>Confirmar arquivamento</Botao>
        </div>
      )}
    </Modal>
  )
}

// ------------------------------------------------------------------ Linha de base
function LinhaBaseModal({ obraId, pendentes, aoFechar, aoSalvar }: { obraId: string; pendentes: number; aoFechar: () => void; aoSalvar: () => void }) {
  const [descricao, setDescricao] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const historico = useLiveQuery(async () => {
    // módulo fora da V1: o servidor do Apps Script ainda não guarda linhas de base
    return await api<{ id: string; descricao: string; criado_em: string }[]>('cronograma.linhasBase', { obra_id: obraId }).catch(() => [])
  }, [obraId])
  const salvar = async () => {
    setSalvando(true); setErro(null)
    try { await api('cronograma.salvarLinhaBase', { obra_id: obraId, descricao }) } catch (e) { setSalvando(false); return setErro(mensagemErro(e)) }
    setSalvando(false)
    aoSalvar()
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo="Salvar linha de base"
      rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao carregando={salvando} disabled={descricao.trim().length < 3 || pendentes > 0} onClick={salvar}>Salvar</Botao></>}>
      <p className="text-sm">A linha de base congela as datas e pesos atuais para comparar com o andamento real. Uma nova linha de base substitui a anterior no Gantt e na curva S; as anteriores ficam no histórico.</p>
      {pendentes > 0 && <div className="mt-3"><Alerta tipo="aviso">Há {pendentes} alteração(ões) do cronograma ainda não enviadas. Sincronize antes de salvar a linha de base.</Alerta></div>}
      {erro && <div className="mt-3"><Alerta tipo="erro">{erro}</Alerta></div>}
      <div className="mt-3"><Campo rotulo="Descrição" obrigatorio>{(i) => <Entrada id={i} maxLength={200} value={descricao} placeholder="Ex.: Cronograma contratual" onChange={(e) => setDescricao(e.target.value)} />}</Campo></div>
      {historico && historico.length > 0 && (
        <div className="mt-4"><p className="rotulo">Linhas de base anteriores</p>
          <ul className="grid gap-1 text-sm">{historico.map((h) => <li key={h.id} className="rounded-lg bg-superficie-2 px-2 py-1">{h.descricao} · {dataHora(h.criado_em)}</li>)}</ul></div>
      )}
    </Modal>
  )
}

// ------------------------------------------------------------------ Página
export function PlanejamentoPagina() {
  const { db, empresa } = useAuth()
  const [params, setParams] = useSearchParams()
  const obraId = params.get('obra') ?? ''
  const obras = useLiveQuery(() => (db && empresa ? db.obras.where('empresa_id').equals(empresa.id).filter((o) => !o.arquivado_em).sortBy('nome') : []), [db, empresa?.id]) ?? []
  const todos = useLiveQuery(() => (db && empresa ? db.cronograma.where('empresa_id').equals(empresa.id).toArray() : []), [db, empresa?.id]) ?? []
  const hoje = hojeISO()
  const resumo = useMemo(() => obras.map((o) => ({ o, ind: indicadoresCronograma(todos.filter((t) => t.obra_id === o.id), hoje), qtd: todos.filter((t) => t.obra_id === o.id && !t.arquivado_em).length })), [obras, todos, hoje])
  return (
    <div>
      <Cabecalho titulo="Planejamento e cronograma" subtitulo="EAP, Gantt, caminho crítico, linha de base e curva S por obra" />
      <Selecao aria-label="Obra" value={obraId} onChange={(e) => setParams(e.target.value ? { obra: e.target.value } : {})} className="mb-4">
        <option value="">Resumo de todas as obras</option>
        {obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
      </Selecao>
      {obraId ? <CronogramaObra obraId={obraId} /> : (
        <div className="overflow-x-auto rounded-xl border border-borda bg-superficie shadow-sm">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-borda text-left text-suave">
              <th className="p-2 font-medium">Obra</th><th className="p-2 text-right font-medium">Itens</th><th className="p-2 text-right font-medium">Realizado</th>
              <th className="p-2 text-right font-medium">Previsto hoje</th><th className="p-2 text-right font-medium">Desvio</th><th className="p-2 text-right font-medium">Atrasadas</th><th className="p-2 font-medium">Término previsto</th></tr></thead>
            <tbody>
              {resumo.map(({ o, ind, qtd }) => (
                <tr key={o.id} className="cursor-pointer border-b border-borda/60 hover:bg-superficie-2" onClick={() => setParams({ obra: o.id })}>
                  <td className="p-2"><button className="text-left font-medium underline-offset-2 hover:underline">{o.nome}</button><span className="block text-xs text-suave">{o.codigo}</span></td>
                  {qtd === 0 ? <td colSpan={6} className="p-2 text-suave">Sem cronograma</td> : <>
                    <td className="p-2 text-right tabular-nums">{qtd}</td><td className="p-2 text-right tabular-nums">{percentual(ind.realizado)}</td><td className="p-2 text-right tabular-nums">{percentual(ind.previstoHoje)}</td>
                    <td className={clsx('p-2 text-right tabular-nums', ind.desvio < -5 && 'font-semibold text-rose-700 dark:text-rose-300')}>{numero(ind.desvio, 1)} p.p.</td>
                    <td className="p-2 text-right tabular-nums">{ind.atrasadas}</td><td className="p-2">{fData(ind.termino)}</td></>}
                </tr>
              ))}
            </tbody>
          </table>
          {resumo.length === 0 && <p className="p-4 text-sm text-suave">Nenhuma obra ativa.</p>}
        </div>
      )}
    </div>
  )
}
