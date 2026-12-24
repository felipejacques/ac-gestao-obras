import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, ClipboardList, Clock, Plus, User } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { PRIORIDADES_OS, STATUS_OS, type OrdemServico, type StatusOs } from '../../lib/types'
import { data, hojeISO } from '../../lib/format'
import { atrasadaOs, ehExecutor, formatarDuracao, minutosTrabalhados, rotuloOs } from '../../lib/os'
import { Botao, Cabecalho, Carregando, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { useContextoOs } from './OsForm'

export function StatusOsSelo({ s }: { s: StatusOs }) {
  return <Selo className={STATUS_OS[s].cor}>{STATUS_OS[s].rotulo}</Selo>
}

const ORDEM: Record<StatusOs, number> = { em_execucao: 0, pausada: 1, aberta: 2, finalizada: 3, aprovada: 4, cancelada: 5 }
const PRIO: Record<string, number> = { urgente: 0, alta: 1, media: 2, baixa: 3 }

export function ListaOs({ obraId, compacta }: { obraId?: string; compacta?: boolean }) {
  const { db, empresa } = useAuth()
  const ctx = useContextoOs()
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const f = { obra: obraId ?? params.get('obra') ?? '', status: params.get('status') ?? 'ativas', minhas: params.get('minhas') === '1' }
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }) }

  const ordens = useLiveQuery(() => (db && empresa ? db.os.where('empresa_id').equals(empresa.id).toArray() : undefined) as Promise<OrdemServico[] | undefined>, [db, empresa?.id])
  const obras = useLiveQuery(() => (db && empresa ? db.obras.where('empresa_id').equals(empresa.id).toArray() : []), [db, empresa?.id])
  const pessoas = useLiveQuery(() => (db && empresa ? db.diretorio.where('empresa_id').equals(empresa.id).toArray() : []), [db, empresa?.id])
  const nomeObra = useMemo(() => new Map((obras ?? []).map((o) => [o.id, o.nome])), [obras])
  const nomePessoa = useMemo(() => new Map((pessoas ?? []).map((p) => [p.id, p.nome])), [pessoas])
  const hoje = hojeISO()

  const lista = useMemo(() => (ordens ?? [])
    .filter((o) => !o.arquivado_em)
    .filter((o) => !f.obra || o.obra_id === f.obra)
    .filter((o) => f.status === 'todas' || (f.status === 'ativas' ? ['aberta', 'em_execucao', 'pausada'].includes(o.status) : f.status === 'atrasadas' ? atrasadaOs(o, hoje) : o.status === f.status))
    .filter((o) => !f.minhas || ehExecutor(o, ctx))
    .sort((a, b) => ORDEM[a.status] - ORDEM[b.status] || PRIO[a.prioridade] - PRIO[b.prioridade] || (a.prazo ?? '9').localeCompare(b.prazo ?? '9') || (b.numero ?? 0) - (a.numero ?? 0)),
  [ordens, f.obra, f.status, f.minhas, ctx.membroId, hoje]) // eslint-disable-line

  if (!ordens) return <Carregando />
  const nova = ctx.podeCriar && ctx.tipoPerfil === 'interno' && (
    <Botao icone={<Plus className="size-4" />} onClick={() => nav(`/os/nova${f.obra ? `?obra=${f.obra}` : ''}`)}>Nova OS</Botao>)

  return (
    <div>
      {!compacta && <Cabecalho titulo="Ordens de serviço" subtitulo="Abertura, execução em campo e aprovação" acoes={nova} />}
      {compacta && nova && <div className="mb-3 flex justify-end">{nova}</div>}
      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4">
        {!obraId && <Selecao aria-label="Obra" value={f.obra} onChange={(e) => set('obra', e.target.value)} className="col-span-2 md:col-span-1">
          <option value="">Todas as obras</option>
          {(obras ?? []).filter((o) => !o.arquivado_em).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        </Selecao>}
        <Selecao aria-label="Situação" value={f.status} onChange={(e) => set('status', e.target.value === 'ativas' ? '' : e.target.value)}>
          <option value="ativas">Em aberto (abertas, em execução, pausadas)</option>
          <option value="atrasadas">Com prazo vencido</option>
          {Object.entries(STATUS_OS).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
          <option value="todas">Todas</option>
        </Selecao>
        {ctx.membroId && <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={f.minhas} onChange={(e) => set('minhas', e.target.checked ? '1' : '')} />Somente as minhas</label>}
      </div>
      {lista.length === 0 ? (
        <Vazio icone={<ClipboardList className="size-8" />} titulo="Nenhuma ordem de serviço"
          texto={ordens.length === 0 ? (ctx.tipoPerfil === 'colaborador' ? 'Quando uma OS for atribuída a você, ela aparece aqui.' : 'Abra a primeira ordem de serviço.') : 'Ajuste os filtros para ver outras OS.'} />
      ) : (
        <ul className="grid gap-2">
          {lista.map((o) => {
            const atrasada = atrasadaOs(o, hoje)
            const feitos = o.checklist.filter((i) => i.feito).length
            return (
              <li key={o.id}>
                <Link to={`/os/${o.id}`} className="block rounded-xl border border-borda bg-superficie p-3 shadow-sm transition hover:border-primaria">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 font-semibold"><span className="text-suave">{rotuloOs(o)}</span> · {o.titulo}</span>
                    <span className="flex flex-wrap gap-1"><StatusOsSelo s={o.status} /><Selo className={PRIORIDADES_OS[o.prioridade].cor}>{PRIORIDADES_OS[o.prioridade].rotulo}</Selo><SeloSync estado={o._sync} compacto /></span>
                  </div>
                  {!obraId && <p className="mt-0.5 truncate text-sm text-suave">{nomeObra.get(o.obra_id) ?? 'Obra'}{o.local ? ` · ${o.local}` : ''}</p>}
                  <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-suave">
                    <span className="inline-flex items-center gap-1"><User className="size-3.5" />{o.responsavel_id ? nomePessoa.get(o.responsavel_id) ?? 'Responsável' : 'Sem responsável'}</span>
                    {o.prazo && <span className={atrasada ? 'inline-flex items-center gap-1 font-semibold text-rose-600' : ''}>{atrasada && <AlertTriangle className="size-3.5" />}Prazo {data(o.prazo)}</span>}
                    {o.checklist.length > 0 && <span>Checklist {feitos}/{o.checklist.length}</span>}
                    {(o.tempo_execucao_min > 0 || o.status === 'em_execucao') && <span className="inline-flex items-center gap-1"><Clock className="size-3.5" />{formatarDuracao(minutosTrabalhados(o))}</span>}
                  </p>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function OsLista() { return <ListaOs /> }
