import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, NotebookPen, Users, CloudRain, Camera, PenLine } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { STATUS_RDO, type Arquivo, type Rdo, type StatusRdo } from '../../lib/types'
import { data, numero } from '../../lib/format'
import { escolherCapa, rotuloRdo, totaisMaoObra } from '../../lib/rdo'
import { useUrlArquivo } from '../../components/Anexos'
import { Botao, Cabecalho, Carregando, Entrada, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'

export function StatusRdoSelo({ s }: { s: StatusRdo }) {
  return <Selo className={STATUS_RDO[s].cor}>{STATUS_RDO[s].rotulo}</Selo>
}

/** Lista de RDOs (geral ou de uma obra). Lê a cópia local: funciona sem internet. */
export function ListaRdos({ obraId, compacta }: { obraId?: string; compacta?: boolean }) {
  const { db, empresa, pode } = useAuth()
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const f = { obra: obraId ?? params.get('obra') ?? '', status: params.get('status') ?? '', de: params.get('de') ?? '', ate: params.get('ate') ?? '', revisoes: params.get('revisoes') === '1' }
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }) }

  const rdos = useLiveQuery(() => (db && empresa ? db.rdos.where('empresa_id').equals(empresa.id).toArray() : undefined) as Promise<Rdo[] | undefined>, [db, empresa?.id])
  const obras = useLiveQuery(() => (db && empresa ? db.obras.where('empresa_id').equals(empresa.id).toArray() : []), [db, empresa?.id]) ?? []
  const porRdo = useLiveQuery(async () => {
    if (!db || !empresa) return new Map<string, Arquivo[]>()
    const m = new Map<string, Arquivo[]>()
    for (const a of await db.arquivos.where('empresa_id').equals(empresa.id).toArray()) if (!a.arquivado_em && a.entidade === 'rdo') m.set(a.entidade_id, [...(m.get(a.entidade_id) ?? []), a])
    return m
  }, [db, empresa?.id]) ?? new Map<string, Arquivo[]>()
  const fotos = useMemo(() => new Map([...porRdo].map(([k, v]) => [k, v.length])), [porRdo])
  const assin = useLiveQuery(async () => {
    if (!db || !empresa) return new Map<string, number>()
    const m = new Map<string, number>()
    for (const a of await db.assinaturas.where('empresa_id').equals(empresa.id).toArray()) m.set(a.entidade_id, (m.get(a.entidade_id) ?? 0) + 1)
    return m
  }, [db, empresa?.id]) ?? new Map()
  const nomeObra = useMemo(() => new Map(obras.map((o) => [o.id, o.nome])), [obras])

  const lista = useMemo(() => (rdos ?? [])
    .filter((r) => !r.arquivado_em)
    .filter((r) => f.revisoes || !r.substituido_por)
    .filter((r) => !f.obra || r.obra_id === f.obra)
    .filter((r) => !f.status || r.status === f.status)
    .filter((r) => !f.de || r.data >= f.de)
    .filter((r) => !f.ate || r.data <= f.ate)
    .sort((a, b) => b.data.localeCompare(a.data) || (b.revisao - a.revisao)), [rdos, f.obra, f.status, f.de, f.ate, f.revisoes])

  if (!rdos) return <Carregando />
  const novo = pode('rdo', 'criar') && (
    <Botao icone={<Plus className="size-4" />} onClick={() => nav(`/rdos/novo${f.obra ? `?obra=${f.obra}` : ''}`)}>Novo RDO</Botao>)

  return (
    <div>
      {!compacta && <Cabecalho titulo="Diário de obras" subtitulo="Relatórios diários de obra (RDO)" acoes={novo} />}
      {compacta && novo && <div className="mb-3 flex justify-end">{novo}</div>}
      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-5">
        {!obraId && <Selecao aria-label="Obra" value={f.obra} onChange={(e) => set('obra', e.target.value)} className="col-span-2 md:col-span-1">
          <option value="">Todas as obras</option>
          {obras.filter((o) => !o.arquivado_em).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        </Selecao>}
        <Selecao aria-label="Status" value={f.status} onChange={(e) => set('status', e.target.value)}>
          <option value="">Todos os status</option>
          {Object.entries(STATUS_RDO).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
        </Selecao>
        <Entrada type="date" aria-label="De" value={f.de} onChange={(e) => set('de', e.target.value)} />
        <Entrada type="date" aria-label="Até" value={f.ate} onChange={(e) => set('ate', e.target.value)} />
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={f.revisoes} onChange={(e) => set('revisoes', e.target.checked ? '1' : '')} />Mostrar revisões anteriores</label>
      </div>
      {lista.length === 0 ? (
        <Vazio icone={<NotebookPen className="size-8" />} titulo="Nenhum RDO encontrado"
          texto={rdos.length === 0 ? 'Registre o primeiro relatório diário de obra.' : 'Ajuste os filtros para ver outros relatórios.'} />
      ) : (
        <ul className="grid gap-2">
          {lista.map((r) => {
            const t = totaisMaoObra(r)
            const chuva = ['manha', 'tarde', 'noite'].some((p) => r.clima?.[p as 'manha']?.condicao === 'impraticavel')
            return (
              <li key={r.id}>
                <Link to={`/rdos/${r.id}`} className="flex gap-3 rounded-xl border border-borda bg-superficie p-3 shadow-sm transition hover:border-primaria">
                  <Miniatura a={escolherCapa(r.capa_id, porRdo.get(r.id) ?? [])} />
                  <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{data(r.data)} · {rotuloRdo(r)}</span>
                    <span className="flex flex-wrap gap-1"><StatusRdoSelo s={r.status} /><SeloSync estado={r._sync} compacto />
                      {r.substituido_por && <Selo className="bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-200">Substituído</Selo>}</span>
                  </div>
                  {!obraId && <p className="mt-0.5 truncate text-sm text-suave">{nomeObra.get(r.obra_id) ?? 'Obra'}</p>}
                  <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-suave">
                    <span className="inline-flex items-center gap-1"><Users className="size-3.5" />{t.efetivo} {t.efetivo === 1 ? 'pessoa' : 'pessoas'} · {numero(t.hh)} HH</span>
                    <span>{r.atividades.length} {r.atividades.length === 1 ? 'atividade' : 'atividades'}</span>
                    {r.ocorrencias.length > 0 && <span>{r.ocorrencias.length} {r.ocorrencias.length === 1 ? 'ocorrência' : 'ocorrências'}</span>}
                    {(fotos.get(r.id) ?? 0) > 0 && <span className="inline-flex items-center gap-1"><Camera className="size-3.5" />{fotos.get(r.id)}</span>}
                    {(assin.get(r.id) ?? 0) > 0 && <span className="inline-flex items-center gap-1"><PenLine className="size-3.5" />{assin.get(r.id)}</span>}
                    {chuva && <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-300"><CloudRain className="size-3.5" />Período impraticável</span>}
                  </p>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function RdoLista() { return <ListaRdos /> }

function Miniatura({ a }: { a: Arquivo | null }) {
  const { db, online } = useAuth()
  const { url } = useUrlArquivo(db, a, online)
  return (
    <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-superficie-2 sm:size-20">
      {url ? <img src={url} alt="" className="size-full object-cover" loading="lazy" /> : <Camera className="size-5 text-suave" />}
    </span>
  )
}
