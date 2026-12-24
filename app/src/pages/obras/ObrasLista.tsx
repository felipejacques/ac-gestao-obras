import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Building2, AlertTriangle, MapPin, Archive } from 'lucide-react'
import { ImagemCapaObra } from '../../components/CapaObra'
import { useAuth } from '../../auth/AuthProvider'
import { STATUS_OBRA, type Obra } from '../../lib/types'
import { data, percentual } from '../../lib/format'
import { obraAtrasada } from '../../lib/obras'
import { Botao, Cabecalho, Entrada, Selecao, Selo, SeloSync, Vazio, Carregando } from '../../components/ui'

const norm = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function Progresso({ valor, atrasada }: { valor: number; atrasada?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-full min-w-16 overflow-hidden rounded-full bg-superficie-2 ring-1 ring-borda" role="progressbar" aria-valuenow={valor} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full ${atrasada ? 'bg-rose-500' : 'bg-primaria'}`} style={{ width: `${Math.min(100, valor)}%` }} />
      </div>
      <span className="w-12 text-right text-xs tabular-nums">{percentual(valor)}</span>
    </div>
  )
}

export function StatusObraSelo({ o }: { o: Obra }) {
  const s = STATUS_OBRA[o.status]
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Selo className={s.cor}>{s.rotulo}</Selo>
      {obraAtrasada(o) && <Selo className="bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200"><AlertTriangle className="size-3" />Atrasada</Selo>}
      {o.arquivado_em && <Selo className="bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-200"><Archive className="size-3" />Arquivada</Selo>}
    </span>
  )
}

export function ObrasLista() {
  const { db, empresa, pode } = useAuth()
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const f = {
    q: params.get('q') ?? '', status: params.get('status') ?? '', cliente: params.get('cliente') ?? '',
    categoria: params.get('categoria') ?? '', responsavel: params.get('responsavel') ?? '',
    atrasadas: params.get('atrasadas') === '1', arquivadas: params.get('arquivadas') === '1',
  }
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }) }

  const obras = useLiveQuery(() => (db && empresa ? db.obras.where("empresa_id").equals(empresa.id).toArray() : undefined) as Promise<Obra[] | undefined>, [db, empresa?.id])
  const categorias = useLiveQuery(() => (db && empresa ? db.categorias.where('empresa_id').equals(empresa.id).sortBy('ordem') : []), [db, empresa?.id]) ?? []

  const clientes = useMemo(() => {
    const m = new Map<string, string>()
    obras?.forEach((o) => m.set(o.cliente_id, o.cliente_nome ?? '—'))
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
  }, [obras])

  const lista = useMemo(() => {
    const t = norm(f.q)
    return (obras ?? [])
      .filter((o) => (f.arquivadas ? !!o.arquivado_em : !o.arquivado_em))
      .filter((o) => !f.status || o.status === f.status)
      .filter((o) => !f.cliente || o.cliente_id === f.cliente)
      .filter((o) => !f.categoria || o.categoria_id === f.categoria)
      .filter((o) => !f.responsavel || o.gestor_id === f.responsavel || o.supervisor_id === f.responsavel)
      .filter((o) => !f.atrasadas || obraAtrasada(o))
      .filter((o) => !t || [o.nome, o.codigo, o.cliente_nome, o.cidade, o.numero_contrato].some((c) => norm(c).includes(t)))
      .sort((a, b) => (b.codigo ?? '~').localeCompare(a.codigo ?? '~'))
  }, [obras, f.q, f.status, f.cliente, f.categoria, f.responsavel, f.atrasadas, f.arquivadas])

  if (!obras) return <Carregando />
  return (
    <div>
      <Cabecalho titulo="Obras e projetos" subtitulo={`${lista.length} obra(s)`}
        acoes={pode('obras', 'criar') && <Botao icone={<Plus className="size-4" />} onClick={() => nav('/obras/nova')}>Nova obra</Botao>} />

      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-6">
        <Entrada className="col-span-2" type="search" placeholder="Buscar por nome, código, cliente, cidade, contrato…" value={f.q} onChange={(e) => set('q', e.target.value)} aria-label="Buscar obras" />
        <Selecao value={f.status} onChange={(e) => set('status', e.target.value)} aria-label="Status">
          <option value="">Todos os status</option>{Object.entries(STATUS_OBRA).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
        </Selecao>
        <Selecao value={f.cliente} onChange={(e) => set('cliente', e.target.value)} aria-label="Cliente">
          <option value="">Todos os clientes</option>{clientes.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
        </Selecao>
        <Selecao value={f.categoria} onChange={(e) => set('categoria', e.target.value)} aria-label="Tipo de serviço">
          <option value="">Todos os tipos</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </Selecao>
        <div className="col-span-2 flex items-center gap-4 text-sm md:col-span-1">
          <label className="flex items-center gap-1.5"><input type="checkbox" className="size-4 accent-[var(--cor-primaria)]" checked={f.atrasadas} onChange={(e) => set('atrasadas', e.target.checked ? '1' : '')} />Atrasadas</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" className="size-4 accent-[var(--cor-primaria)]" checked={f.arquivadas} onChange={(e) => set('arquivadas', e.target.checked ? '1' : '')} />Arquivadas</label>
        </div>
      </div>

      {lista.length === 0 ? (
        <Vazio icone={<Building2 className="size-8" />} titulo={obras.length ? 'Nenhuma obra encontrada com esses filtros' : 'Nenhuma obra cadastrada'}
          texto={obras.length ? 'Ajuste os filtros ou a busca.' : pode('obras', 'criar') ? 'Cadastre a primeira obra para começar.' : 'Você ainda não está vinculado a nenhuma obra. Fale com seu gestor.'}
          acao={!obras.length && pode('obras', 'criar') && <Botao onClick={() => nav('/obras/nova')}>Cadastrar obra</Botao>} />
      ) : (
        <>
          {/* celular: cards */}
          <ul className="grid gap-2 md:hidden">
            {lista.map((o) => (
              <li key={o.id}>
                <Link to={`/obras/${o.id}`} className="block overflow-hidden rounded-xl border border-borda bg-superficie shadow-sm active:bg-superficie-2">
                  <ImagemCapaObra obra={o} className="h-36 w-full" />
                  <div className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-suave">{o.codigo ?? 'Código após sincronizar'}</p>
                      <p className="font-semibold leading-snug">{o.nome}</p>
                      <p className="truncate text-sm text-suave">{o.cliente_nome}</p>
                    </div>
                    <SeloSync estado={o._sync} compacto />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><StatusObraSelo o={o} />
                    {o.cidade && <span className="flex items-center gap-1 text-xs text-suave"><MapPin className="size-3" />{o.cidade}/{o.estado}</span>}</div>
                  <div className="mt-2"><Progresso valor={Number(o.percentual_conclusao)} atrasada={obraAtrasada(o)} /></div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {/* computador: tabela */}
          <div className="hidden overflow-x-auto rounded-xl border border-borda bg-superficie md:block">
            <table className="w-full text-sm">
              <thead className="bg-superficie-2 text-left text-xs uppercase tracking-wide text-suave">
                <tr><th className="px-3 py-2.5">Código</th><th className="px-3 py-2.5">Obra</th><th className="px-3 py-2.5">Cliente</th><th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Conclusão prevista</th><th className="w-44 px-3 py-2.5">Execução</th><th className="px-3 py-2.5"></th></tr>
              </thead>
              <tbody>
                {lista.map((o) => (
                  <tr key={o.id} className="cursor-pointer border-t border-borda hover:bg-superficie-2" onClick={() => nav(`/obras/${o.id}`)}>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs">{o.codigo ?? '—'}</td>
                    <td className="px-3 py-2.5"><span className="flex items-center gap-3"><ImagemCapaObra obra={o} className="size-12 shrink-0 rounded-lg" />
                      <span><Link to={`/obras/${o.id}`} className="font-medium hover:text-destaque" onClick={(e) => e.stopPropagation()}>{o.nome}</Link>
                      {o.categoria_nome && <span className="block text-xs text-suave">{o.categoria_nome}</span>}</span></span></td>
                    <td className="px-3 py-2.5">{o.cliente_nome}</td>
                    <td className="px-3 py-2.5"><StatusObraSelo o={o} /></td>
                    <td className="whitespace-nowrap px-3 py-2.5">{data(o.data_conclusao_prevista)}</td>
                    <td className="px-3 py-2.5"><Progresso valor={Number(o.percentual_conclusao)} atrasada={obraAtrasada(o)} /></td>
                    <td className="px-3 py-2.5"><SeloSync estado={o._sync} compacto /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
