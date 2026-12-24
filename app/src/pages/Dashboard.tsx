import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  Building2, NotebookPen, ClipboardList, AlertOctagon, KanbanSquare, PenLine, Undo2, PlayCircle, CheckCircle2, PauseCircle, AlertTriangle, CalendarClock, Percent, Users2, Wallet, PiggyBank, Filter, X, Table2,
} from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { api } from '../lib/api'
import { data as fData, dataHora, moeda, moedaCurta, numero, percentual } from '../lib/format'
import { STATUS_OBRA, type StatusObra } from '../lib/types'
import { mensagemErro, ehErroDeRede } from '../lib/erros'
import { indicadoresCampo } from '../lib/indicadoresCampo'
import { hojeISO } from '../lib/format'
import { GraficosRdo } from '../components/GraficosRdo'
import { Alerta, Botao, Cabecalho, Cartao, Carregando, Entrada, Selecao, Vazio } from '../components/ui'

interface Resumo {
  total: number; em_andamento: number; concluidas: number; paralisadas: number; previstas: number; canceladas: number; atrasadas: number
  percentual_medio: number; clientes_ativos: number; financeiro_visivel: boolean; valor_contratado: number; orcamento_previsto: number
  por_status: { status: StatusObra; qtd: number }[]
  por_categoria: { categoria_id: string | null; categoria: string; qtd: number }[]
  execucao: { id: string; codigo: string; nome: string; percentual: number; previsto: number | null; atrasada: boolean }[]
  valor_por_obra: { id: string; codigo: string; nome: string; valor_contratado: number | null; orcamento_previsto: number | null }[]
  proximas_entregas: { id: string; codigo: string; nome: string; data: string; atrasada: boolean }[]
}

interface Filtros { inicio: string; fim: string; cliente: string; categoria: string; status: string; gestor: string }
const VAZIO: Filtros = { inicio: '', fim: '', cliente: '', categoria: '', status: '', gestor: '' }

// cores dos gráficos: dourado da marca para o realizado; cinza neutro como referência (previsto)
const COR_REAL = 'var(--grafico-real)'
const COR_REF = 'var(--grafico-ref)'

function Indicador({ rotulo, valor, icone: Icone, para, destaque }: { rotulo: string; valor: string; icone: typeof Building2; para?: string; destaque?: 'alerta' }) {
  const conteudo = (
    <div className={`flex h-full items-center gap-3 rounded-xl border bg-superficie p-3 shadow-sm transition md:p-4 ${para ? 'hover:border-primaria hover:shadow' : ''} ${destaque === 'alerta' ? 'border-rose-300 dark:border-rose-900' : 'border-borda'}`}>
      <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${destaque === 'alerta' ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-primaria-clara text-destaque'}`}><Icone className="size-5" aria-hidden /></span>
      <span className="min-w-0">
        <span className="block text-xl font-bold leading-tight md:text-2xl">{valor}</span>
        <span className="line-clamp-2 block text-xs leading-tight text-suave md:text-sm">{rotulo}</span>
      </span>
    </div>
  )
  return para ? <Link to={para} aria-label={`${rotulo}: ${valor}. Ver registros`}>{conteudo}</Link> : conteudo
}

function DicaGrafico({ active, payload, label, formato }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; formato?: (v: number) => string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-borda bg-superficie px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2"><span className="size-2.5 rounded-sm" style={{ background: p.color }} />{p.name}: <strong>{formato ? formato(p.value) : numero(p.value)}</strong></p>
      ))}
    </div>
  )
}

function TabelaDados({ colunas, linhas }: { colunas: string[]; linhas: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b border-borda text-left text-suave">{colunas.map((c) => <th key={c} className="py-1.5 pr-3 font-medium">{c}</th>)}</tr></thead>
        <tbody>{linhas.map((l, i) => <tr key={i} className="border-b border-borda/60">{l.map((c, j) => <td key={j} className="py-1.5 pr-3">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

function GraficoComTabela({ titulo, grafico, tabela }: { titulo: string; grafico: React.ReactNode; tabela: React.ReactNode }) {
  const [verTabela, setVerTabela] = useState(false)
  return (
    <Cartao titulo={titulo} acoes={
      <button onClick={() => setVerTabela((v) => !v)} className="flex items-center gap-1 rounded px-2 py-1 text-xs text-suave hover:bg-superficie-2" aria-pressed={verTabela}>
        <Table2 className="size-3.5" /> {verTabela ? 'Gráfico' : 'Tabela'}
      </button>}>
      {verTabela ? tabela : grafico}
    </Cartao>
  )
}

export function Dashboard() {
  const { empresa, db, online, pode } = useAuth()
  const nav = useNavigate()
  const [filtros, setFiltros] = useState<Filtros>(VAZIO)
  const [mostrarFiltros, setMostrarFiltros] = useState(false)
  const [resumo, setResumo] = useState<Resumo | null>(null)
  const [atualizadoEm, setAtualizadoEm] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)

  const clientes = useLiveQuery(async () => {
    if (!db || !empresa) return []
    const obras = await db.obras.where('empresa_id').equals(empresa.id).toArray()
    const mapa = new Map<string, string>()
    obras.forEach((o) => mapa.set(o.cliente_id, o.cliente_nome ?? '—'))
    return [...mapa.entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
  }, [db, empresa?.id]) ?? []
  const categorias = useLiveQuery(() => (db && empresa ? db.categorias.where('empresa_id').equals(empresa.id).sortBy('ordem') : []), [db, empresa?.id]) ?? []
  const rdosTodos = useLiveQuery(() => (db && empresa ? db.rdos.where('empresa_id').equals(empresa.id).toArray() : []), [db, empresa?.id]) ?? []
  const pessoas = useLiveQuery(() => (db && empresa ? db.diretorio.where('empresa_id').equals(empresa.id).sortBy('nome') : []), [db, empresa?.id]) ?? []

  const chaveCache = useMemo(() => `dashboard-${empresa?.id}-${JSON.stringify(filtros)}`, [empresa?.id, filtros])

  useEffect(() => {
    if (!empresa) return
    let cancelado = false
    setCarregando(true); setErro(null)
    ;(async () => {
      try {
        const data = await api('dashboard', { empresa_id: empresa.id, filtros: {
          inicio: filtros.inicio || null, fim: filtros.fim || null, cliente: filtros.cliente || null,
          categoria: filtros.categoria || null, status: filtros.status || null, gestor: filtros.gestor || null,
        } })
        if (cancelado) return
        const agora = new Date().toISOString()
        setResumo(data as Resumo); setAtualizadoEm(agora)
        await db?.meta.put({ chave: chaveCache, valor: { resumo: data, em: agora } })
      } catch (e) {
        const cache = (await db?.meta.get(chaveCache))?.valor as { resumo: Resumo; em: string } | undefined
        if (cancelado) return
        if (cache) { setResumo(cache.resumo); setAtualizadoEm(cache.em) }
        if (!ehErroDeRede(e)) setErro(mensagemErro(e))
      } finally {
        if (!cancelado) setCarregando(false)
      }
    })()
    return () => { cancelado = true }
  }, [empresa, chaveCache, filtros, online, db])

  const q = (extra: Record<string, string>) => {
    const p = new URLSearchParams()
    if (filtros.cliente) p.set('cliente', filtros.cliente)
    if (filtros.categoria) p.set('categoria', filtros.categoria)
    if (filtros.gestor) p.set('responsavel', filtros.gestor)
    Object.entries(extra).forEach(([k, v]) => p.set(k, v))
    return `/obras?${p.toString()}`
  }
  const filtrosAtivos = Object.values(filtros).filter(Boolean).length

  if (carregando && !resumo) return <Carregando />
  const r = resumo

  return (
    <div>
      
      <Cabecalho titulo="Dashboard" subtitulo={<>
        {empresa?.nome_fantasia || empresa?.razao_social}
        {atualizadoEm && <> · atualizado em {dataHora(atualizadoEm)}{!online && ' (offline — últimos dados conhecidos)'}</>}
      </>}
        acoes={<Botao variante="secundario" icone={<Filter className="size-4" />} onClick={() => setMostrarFiltros((m) => !m)} aria-expanded={mostrarFiltros}>
          Filtros{filtrosAtivos ? ` (${filtrosAtivos})` : ''}</Botao>} />

      {mostrarFiltros && (
        <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl border border-borda bg-superficie p-3 md:grid-cols-4 lg:grid-cols-7">
          <label className="text-xs text-suave">De<Entrada type="date" value={filtros.inicio} onChange={(e) => setFiltros({ ...filtros, inicio: e.target.value })} /></label>
          <label className="text-xs text-suave">Até<Entrada type="date" value={filtros.fim} onChange={(e) => setFiltros({ ...filtros, fim: e.target.value })} /></label>
          <label className="text-xs text-suave">Cliente<Selecao value={filtros.cliente} onChange={(e) => setFiltros({ ...filtros, cliente: e.target.value })}>
            <option value="">Todos</option>{clientes.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</Selecao></label>
          <label className="text-xs text-suave">Tipo de serviço<Selecao value={filtros.categoria} onChange={(e) => setFiltros({ ...filtros, categoria: e.target.value })}>
            <option value="">Todos</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao></label>
          <label className="text-xs text-suave">Status<Selecao value={filtros.status} onChange={(e) => setFiltros({ ...filtros, status: e.target.value })}>
            <option value="">Todos</option>{Object.entries(STATUS_OBRA).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}</Selecao></label>
          <label className="text-xs text-suave">Responsável<Selecao value={filtros.gestor} onChange={(e) => setFiltros({ ...filtros, gestor: e.target.value })}>
            <option value="">Todos</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</Selecao></label>
          <div className="flex items-end"><Botao variante="fantasma" className="w-full" icone={<X className="size-4" />} onClick={() => setFiltros(VAZIO)} disabled={!filtrosAtivos}>Limpar</Botao></div>
        </div>
      )}

      {erro && <div className="mb-4"><Alerta tipo="erro">{erro}</Alerta></div>}
      {!r ? <Vazio titulo="Sem dados disponíveis" texto="Conecte-se à internet para carregar os indicadores pela primeira vez." /> : r.total === 0 && !filtrosAtivos ? (
        <Vazio icone={<Building2 className="size-8" />} titulo="Nenhuma obra cadastrada ainda"
          texto="Cadastre seu primeiro cliente e sua primeira obra. Os indicadores aparecem aqui automaticamente."
          acao={pode('obras', 'criar') && <Botao onClick={() => nav('/obras/nova')}>Cadastrar obra</Botao>} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            <Indicador rotulo="Obras cadastradas" valor={numero(r.total)} icone={Building2} para={q({})} />
            <Indicador rotulo="Em andamento" valor={numero(r.em_andamento)} icone={PlayCircle} para={q({ status: 'em_andamento' })} />
            <Indicador rotulo="Atrasadas" valor={numero(r.atrasadas)} icone={AlertTriangle} para={q({ atrasadas: '1' })} destaque={r.atrasadas ? 'alerta' : undefined} />
            <Indicador rotulo="Paralisadas" valor={numero(r.paralisadas)} icone={PauseCircle} para={q({ status: 'paralisada' })} />
            <Indicador rotulo="Previstas" valor={numero(r.previstas)} icone={CalendarClock} para={q({ status: 'prevista' })} />
            <Indicador rotulo="Concluídas" valor={numero(r.concluidas)} icone={CheckCircle2} para={q({ status: 'concluida' })} />
            <Indicador rotulo="Execução média" valor={percentual(r.percentual_medio)} icone={Percent} para={q({})} />
            <Indicador rotulo="Clientes com obras ativas" valor={numero(r.clientes_ativos)} icone={Users2} para={pode('clientes') ? '/clientes' : undefined} />
            {r.financeiro_visivel && <>
              <Indicador rotulo="Valor contratado" valor={moedaCurta(r.valor_contratado)} icone={Wallet} para={q({})} />
              <Indicador rotulo="Orçamento previsto" valor={moedaCurta(r.orcamento_previsto)} icone={PiggyBank} para={q({})} />
            </>}
          </div>

          <PainelCampo />

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <GraficoComTabela titulo="Execução física: realizado × previsto pelo prazo (%)"
              grafico={r.execucao.length === 0 ? <p className="text-sm text-suave">Nenhuma obra ativa.</p> : (
                <ResponsiveContainer width="100%" height={Math.max(220, r.execucao.length * 44)}>
                  <BarChart data={r.execucao.map((e) => ({ ...e, rotulo: e.codigo ?? e.nome }))} layout="vertical" margin={{ left: 8, right: 16 }} barGap={2}
                    onClick={(s: any) => s?.activePayload?.[0] && nav(`/obras/${s.activePayload[0].payload.id}`)}>
                    <CartesianGrid horizontal={false} stroke="var(--borda)" />
                    <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} stroke="var(--texto-suave)" fontSize={12} />
                    <YAxis type="category" dataKey="rotulo" width={96} stroke="var(--texto-suave)" fontSize={12} />
                    <Tooltip content={<DicaGrafico formato={(v) => percentual(v)} />} cursor={{ fill: 'var(--superficie-2)' }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar isAnimationActive={false} dataKey="percentual" name="Realizado" fill={COR_REAL} radius={[0, 4, 4, 0]} barSize={12} className="cursor-pointer" />
                    <Bar isAnimationActive={false} dataKey="previsto" name="Previsto pelo prazo" fill={COR_REF} radius={[0, 4, 4, 0]} barSize={12} className="cursor-pointer" />
                  </BarChart>
                </ResponsiveContainer>)}
              tabela={<TabelaDados colunas={['Obra', 'Realizado', 'Previsto', 'Situação']} linhas={r.execucao.map((e) => [`${e.codigo} — ${e.nome}`, percentual(e.percentual), e.previsto === null ? '—' : percentual(e.previsto), e.atrasada ? 'Atrasada' : 'No prazo'])} />} />

            <GraficoComTabela titulo="Obras por status"
              grafico={
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={r.por_status.map((s) => ({ ...s, rotulo: STATUS_OBRA[s.status]?.rotulo }))}
                    onClick={(s: any) => s?.activePayload?.[0] && nav(q({ status: s.activePayload[0].payload.status }))}>
                    <CartesianGrid vertical={false} stroke="var(--borda)" />
                    <XAxis dataKey="rotulo" stroke="var(--texto-suave)" fontSize={12} />
                    <YAxis allowDecimals={false} stroke="var(--texto-suave)" fontSize={12} width={32} />
                    <Tooltip content={<DicaGrafico />} cursor={{ fill: 'var(--superficie-2)' }} />
                    <Bar isAnimationActive={false} dataKey="qtd" name="Obras" fill={COR_REAL} radius={[4, 4, 0, 0]} barSize={32} className="cursor-pointer" />
                  </BarChart>
                </ResponsiveContainer>}
              tabela={<TabelaDados colunas={['Status', 'Obras']} linhas={r.por_status.map((s) => [STATUS_OBRA[s.status]?.rotulo, s.qtd])} />} />

            <GraficoComTabela titulo="Obras por tipo de serviço"
              grafico={
                <ResponsiveContainer width="100%" height={Math.max(200, r.por_categoria.length * 36)}>
                  <BarChart data={r.por_categoria} layout="vertical" margin={{ left: 8, right: 16 }}
                    onClick={(s: any) => s?.activePayload?.[0]?.payload.categoria_id && nav(q({ categoria: s.activePayload[0].payload.categoria_id }))}>
                    <CartesianGrid horizontal={false} stroke="var(--borda)" />
                    <XAxis type="number" allowDecimals={false} stroke="var(--texto-suave)" fontSize={12} />
                    <YAxis type="category" dataKey="categoria" width={150} stroke="var(--texto-suave)" fontSize={12} />
                    <Tooltip content={<DicaGrafico />} cursor={{ fill: 'var(--superficie-2)' }} />
                    <Bar isAnimationActive={false} dataKey="qtd" name="Obras" fill={COR_REAL} radius={[0, 4, 4, 0]} barSize={16} className="cursor-pointer" />
                  </BarChart>
                </ResponsiveContainer>}
              tabela={<TabelaDados colunas={['Tipo de serviço', 'Obras']} linhas={r.por_categoria.map((c) => [c.categoria, c.qtd])} />} />

            {r.financeiro_visivel && r.valor_por_obra.length > 0 && (
              <GraficoComTabela titulo="Valor contratado × orçamento previsto por obra"
                grafico={
                  <ResponsiveContainer width="100%" height={Math.max(220, r.valor_por_obra.length * 44)}>
                    <BarChart data={r.valor_por_obra.map((v) => ({ ...v, rotulo: v.codigo }))} layout="vertical" margin={{ left: 8, right: 16 }} barGap={2}
                      onClick={(s: any) => s?.activePayload?.[0] && nav(`/obras/${s.activePayload[0].payload.id}`)}>
                      <CartesianGrid horizontal={false} stroke="var(--borda)" />
                      <XAxis type="number" tickFormatter={(v) => moedaCurta(v)} stroke="var(--texto-suave)" fontSize={12} />
                      <YAxis type="category" dataKey="rotulo" width={96} stroke="var(--texto-suave)" fontSize={12} />
                      <Tooltip content={<DicaGrafico formato={(v) => moeda(v)} />} cursor={{ fill: 'var(--superficie-2)' }} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar isAnimationActive={false} dataKey="valor_contratado" name="Contratado" fill={COR_REAL} radius={[0, 4, 4, 0]} barSize={12} className="cursor-pointer" />
                      <Bar isAnimationActive={false} dataKey="orcamento_previsto" name="Orçamento" fill={COR_REF} radius={[0, 4, 4, 0]} barSize={12} className="cursor-pointer" />
                    </BarChart>
                  </ResponsiveContainer>}
                tabela={<TabelaDados colunas={['Obra', 'Contratado', 'Orçamento', 'Margem prevista']} linhas={r.valor_por_obra.map((v) => [`${v.codigo} — ${v.nome}`, moeda(v.valor_contratado), moeda(v.orcamento_previsto),
                  v.valor_contratado && v.orcamento_previsto ? percentual(100 * (v.valor_contratado - v.orcamento_previsto) / v.valor_contratado) : '—'])} />} />
            )}

            {pode('rdo') && <Cartao titulo="Diários de obra (RDO) - todas as obras" className="lg:col-span-2"><GraficosRdo rdos={rdosTodos as never} /></Cartao>}

            <Cartao titulo="Próximas entregas">
              {r.proximas_entregas.length === 0 ? <p className="text-sm text-suave">Nenhuma obra ativa com data de conclusão prevista.</p> : (
                <ul className="divide-y divide-borda">
                  {r.proximas_entregas.map((p) => (
                    <li key={p.id}>
                      <Link to={`/obras/${p.id}`} className="flex min-h-11 items-center justify-between gap-2 py-2 hover:text-destaque">
                        <span className="min-w-0 truncate text-sm"><span className="text-suave">{p.codigo}</span> · {p.nome}</span>
                        <span className={`shrink-0 text-sm font-medium ${p.atrasada ? 'text-rose-600' : ''}`}>{p.atrasada && <AlertTriangle className="mr-1 inline size-4" aria-label="Atrasada" />}{fData(p.data)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Cartao>
          </div>
          <p className="mt-6 text-xs text-suave">Indicadores de RDO, ordens de serviço, equipes, equipamentos, estoque, medições e custos realizados entram no dashboard à medida que esses módulos são entregues (Fases 2 a 4).</p>
        </>
      )}
    </div>
  )
}

/** Operação de campo: pendências de RDO, OS, ocorrências e atividades (cópia local; funciona sem internet). */
function PainelCampo() {
  const { db, empresa, pode } = useAuth()
  const eid = empresa?.id ?? ''
  const hoje = hojeISO()
  const ind = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [rdos, os, ocorrencias, atividades, obras] = await Promise.all([
      db.rdos.where('empresa_id').equals(eid).toArray(), db.os.where('empresa_id').equals(eid).toArray(),
      db.ocorrencias.where('empresa_id').equals(eid).toArray(), db.atividades.where('empresa_id').equals(eid).toArray(),
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em && o.status === 'em_andamento').toArray(),
    ])
    return indicadoresCampo({ rdos, os, ocorrencias, atividades, obrasAtivas: obras.map((o) => o.id) }, hoje)
  }, [db, eid, hoje])
  if (!ind || !['rdo', 'os', 'ocorrencias', 'atividades'].some((m) => pode(m))) return null
  const alerta = (n: number) => (n ? 'alerta' as const : undefined)
  return (
    <section aria-label="Operação de campo" className="mt-4">
      <h2 className="mb-2 text-sm font-semibold text-suave">Operação de campo</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {pode('rdo') && <>
          <Indicador rotulo="Obras em andamento sem diário hoje" valor={numero(ind.rdoSemDiario)} icone={NotebookPen} para={`/rdos?de=${hoje}&ate=${hoje}`} destaque={alerta(ind.rdoSemDiario)} />
          <Indicador rotulo="Diários aguardando revisão" valor={numero(ind.rdoRevisao)} icone={NotebookPen} para="/rdos?status=aguardando_revisao" />
          <Indicador rotulo="Diários aguardando assinatura" valor={numero(ind.rdoAssinatura)} icone={PenLine} para="/rdos?status=aguardando_assinatura" />
          <Indicador rotulo="Diários devolvidos para correção" valor={numero(ind.rdoCorrecao)} icone={Undo2} para="/rdos?status=devolvido" destaque={alerta(ind.rdoCorrecao)} />
        </>}
        {pode('os') && <>
          <Indicador rotulo="OS em aberto" valor={numero(ind.osAtivas)} icone={ClipboardList} para="/os" />
          <Indicador rotulo="OS atrasadas" valor={numero(ind.osAtrasadas)} icone={ClipboardList} para="/os?status=atrasadas" destaque={alerta(ind.osAtrasadas)} />
        </>}
        {pode('ocorrencias') && <>
          <Indicador rotulo="Ocorrências em aberto" valor={numero(ind.ocorrenciasAbertas)} icone={AlertOctagon} para="/ocorrencias" />
          <Indicador rotulo="Ocorrências de gravidade alta ou crítica" valor={numero(ind.ocorrenciasGraves)} icone={AlertOctagon} para="/ocorrencias" destaque={alerta(ind.ocorrenciasGraves)} />
        </>}
        {pode('atividades') && <Indicador rotulo="Atividades atrasadas" valor={numero(ind.atividadesAtrasadas)} icone={KanbanSquare} para="/atividades?vista=lista" destaque={alerta(ind.atividadesAtrasadas)} />}
      </div>
    </section>
  )
}
