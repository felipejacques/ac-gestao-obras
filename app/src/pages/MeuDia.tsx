import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import clsx from 'clsx'
import { AlertOctagon, Building2, PackagePlus, CalendarDays, Camera, CheckCircle2, ClipboardList, Clock, CloudOff, KanbanSquare, NotebookPen, UploadCloud } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { data, dataHora, hojeISO, percentual } from '../lib/format'
import { meusRdosEmAberto, minhasAtividades, minhasOcorrencias, minhasOs } from '../lib/meuDia'
import { rotuloOs } from '../lib/os'
import { rotuloRdo } from '../lib/rdo'
import { rotuloAtividade, rotuloOcorrencia } from '../lib/campo'
import { GRAVIDADES, PRIORIDADES_OS, STATUS_JORNADA, TIPOS_JORNADA } from '../lib/types'
import { pendenciasQualificacao } from '../lib/equipes'
import { montarAgenda } from '../lib/calendario'
import { somarDias } from '../lib/cronograma'
import { Cabecalho, Selo } from '../components/ui'
import { StatusOsSelo } from './os/OsLista'
import { StatusRdoSelo } from './rdo/RdoLista'
import { StatusAtividadeSelo } from './atividades/Atividades'
import { StatusOcorrenciaSelo } from './ocorrencias/Ocorrencias'
import { StatusObraSelo } from './obras/ObrasLista'

/** Portal do colaborador: o que cabe a esta pessoa hoje, com os atalhos de campo. */
export function MeuDia() {
  const { db, empresa, membro, session, pode, online, fila, ultimaSync } = useAuth()
  const membroId = membro?.id ?? null
  const userId = session?.user.id ?? null
  const hoje = hojeISO()
  const eid = empresa?.id ?? ''
  const dados = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [obras, os, atividades, ocorrencias, rdos, colaboradores, jornadas, eventos] = await Promise.all([
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em).toArray(),
      db.os.where('empresa_id').equals(eid).toArray(),
      db.atividades.where('empresa_id').equals(eid).toArray(),
      db.ocorrencias.where('empresa_id').equals(eid).toArray(),
      db.rdos.where('empresa_id').equals(eid).toArray(),
      db.colaboradores.where('empresa_id').equals(eid).toArray(), db.jornadas.where('empresa_id').equals(eid).toArray(), db.eventos.where('empresa_id').equals(eid).toArray(),
    ])
    return { obras, os, atividades, ocorrencias, rdos, colaboradores, jornadas, eventos }
  }, [db, eid])
  const nomeObra = new Map((dados?.obras ?? []).map((o) => [o.id, o.nome]))
  const os = pode('os') ? minhasOs(dados?.os ?? [], membroId, hoje) : []
  const atividades = pode('atividades') ? minhasAtividades(dados?.atividades ?? [], membroId, hoje) : []
  const ocorrencias = pode('ocorrencias') ? minhasOcorrencias(dados?.ocorrencias ?? [], userId, membroId) : []
  const rdos = pode('rdo', 'criar') ? meusRdosEmAberto(dados?.rdos ?? [], userId) : []
  const eu = (dados?.colaboradores ?? []).find((c) => c.membro_id && c.membro_id === membroId && !c.arquivado_em) ?? null
  const minhasJornadas = eu ? (dados?.jornadas ?? []).filter((j) => j.colaborador_id === eu.id && !j.arquivado_em && j.data >= somarDias(hoje, -6)).sort((a, b) => b.data.localeCompare(a.data)) : []
  const minhasQualif = eu ? pendenciasQualificacao(eu, hoje) : []
  const proximos = pode('calendario') ? montarAgenda({ eventos: dados?.eventos ?? [] }, hoje, somarDias(hoje, 7), hoje).filter((i) => i.origem === 'evento' || i.id.startsWith('fer-') || i.id.startsWith('ev-')) : []
  const naoEnviados = fila.pendentes + fila.falhas + fila.conflitos
  const diaSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' }).format(new Date())

  const atalhos = [
    pode('ocorrencias', 'criar') && { rotulo: 'Registrar ocorrência', icone: AlertOctagon, rota: '/ocorrencias/nova' },
    pode('galeria', 'criar') && { rotulo: 'Fotografar serviço', icone: Camera, rota: '/galeria' },
    pode('rdo', 'criar') && { rotulo: 'Novo diário (RDO)', icone: NotebookPen, rota: '/rdos/novo' },
    pode('solicitacoes', 'criar') && { rotulo: 'Solicitar material', icone: PackagePlus, rota: '/solicitacoes' },
    pode('jornada', 'criar') && { rotulo: eu ? 'Apontar minha jornada' : 'Apontar jornada', icone: Clock, rota: '/jornada' },
    pode('os') && { rotulo: 'Ordens de serviço', icone: ClipboardList, rota: '/os' },
  ].filter(Boolean) as { rotulo: string; icone: typeof Camera; rota: string }[]

  return (
    <div>
      <Cabecalho titulo={`Olá, ${membro?.nome?.split(' ')[0] ?? ''}`} subtitulo={`${diaSemana.charAt(0).toUpperCase()}${diaSemana.slice(1)}, ${data(hoje)}`} />

      <Link to="/envios" className={clsx('mb-4 flex min-h-12 items-center gap-3 rounded-xl border p-3 text-sm',
        naoEnviados ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100' : 'border-borda bg-superficie')}>
        {!online ? <CloudOff className="size-5 shrink-0" /> : naoEnviados ? <UploadCloud className="size-5 shrink-0" /> : <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />}
        <span>
          {naoEnviados ? <strong>{naoEnviados} registro(s) deste aparelho ainda não enviados</strong> : <strong>Tudo enviado</strong>}
          <span className="block text-xs opacity-80">{online ? `Última sincronização: ${dataHora(ultimaSync)}` : 'Sem conexão: continue registrando, o envio é automático quando a internet voltar.'}</span>
        </span>
      </Link>

      {atalhos.length > 0 && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {atalhos.map((a) => (
            <Link key={a.rota} to={a.rota} className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-borda bg-superficie p-3 text-center text-sm font-semibold shadow-sm hover:border-primaria active:bg-superficie-2">
              <a.icone className="size-7 text-destaque" aria-hidden />{a.rotulo}
            </Link>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {pode('os') && (
          <Secao titulo="Minhas ordens de serviço" total={os.length} vazio="Nenhuma OS em aberto atribuída a você." icone={<ClipboardList className="size-4" />}>
            {os.map((o) => (
              <Item key={o.id} rota={`/os/${o.id}`} topo={`${rotuloOs(o)} · ${nomeObra.get(o.obra_id) ?? ''}`} titulo={o.titulo}
                selos={<><StatusOsSelo s={o.status} /><Selo className={PRIORIDADES_OS[o.prioridade].cor}>{PRIORIDADES_OS[o.prioridade].rotulo}</Selo>
                  {o.prazo && <Selo className={o.prazo < hoje ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-100' : 'bg-superficie-2'}>{o.prazo < hoje ? 'Atrasada · ' : 'Prazo '}{data(o.prazo)}</Selo>}</>} />
            ))}
          </Secao>
        )}
        {pode('atividades') && (
          <Secao titulo="Minhas atividades" total={atividades.length} vazio="Nenhuma atividade em aberto atribuída a você." icone={<KanbanSquare className="size-4" />}>
            {atividades.map((a) => (
              <Item key={a.id} rota={`/atividades/${a.id}`} topo={`${rotuloAtividade(a)} · ${nomeObra.get(a.obra_id) ?? ''}`} titulo={a.titulo}
                selos={<><StatusAtividadeSelo s={a.status} /><Selo className="bg-superficie-2">{percentual(a.percentual)}</Selo>
                  {a.data_fim && <Selo className={a.data_fim < hoje ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-100' : 'bg-superficie-2'}>{a.data_fim < hoje ? 'Atrasada · ' : 'Até '}{data(a.data_fim)}</Selo>}</>} />
            ))}
          </Secao>
        )}
        {pode('rdo', 'criar') && (
          <Secao titulo="Meus diários em aberto" total={rdos.length} vazio="Nenhum diário seu em preenchimento." icone={<NotebookPen className="size-4" />}>
            {rdos.map((r) => (
              <Item key={r.id} rota={`/rdos/${r.id}`} topo={`${rotuloRdo(r)} · ${nomeObra.get(r.obra_id) ?? ''}`} titulo={`Diário de ${data(r.data)}`}
                selos={<><StatusRdoSelo s={r.status} />{(r.status === 'devolvido' || r.status === 'reprovado') && <Selo className="bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-100">Precisa de correção</Selo>}</>} />
            ))}
          </Secao>
        )}
        {pode('ocorrencias') && (
          <Secao titulo="Ocorrências em aberto" total={ocorrencias.length} vazio="Nenhuma ocorrência aberta registrada por você ou sob sua responsabilidade." icone={<AlertOctagon className="size-4" />}>
            {ocorrencias.map((o) => (
              <Item key={o.id} rota={`/ocorrencias/${o.id}`} topo={`${rotuloOcorrencia(o)} · ${nomeObra.get(o.obra_id) ?? ''}`} titulo={o.titulo}
                selos={<><StatusOcorrenciaSelo s={o.status} /><Selo className={GRAVIDADES[o.gravidade].cor}>Gravidade {GRAVIDADES[o.gravidade].rotulo.toLowerCase()}</Selo></>} />
            ))}
          </Secao>
        )}
        {eu && pode('jornada') && (
          <Secao titulo="Minha jornada (últimos 7 dias)" total={minhasJornadas.length} vazio="Nenhum apontamento nos últimos 7 dias." icone={<Clock className="size-4" />}>
            {minhasQualif.map((p) => (
              <Item key={p.q.nome} rota={null} topo="Qualificação" titulo={`${p.q.nome} ${p.situacao === 'vencida' ? 'vencida desde' : 'vence em'} ${data(p.q.validade!)}`}
                selos={<Selo className="bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-100">Procure o administrativo</Selo>} />
            ))}
            {minhasJornadas.map((j) => (
              <Item key={j.id} rota={`/jornada?obra=${j.obra_id}&data=${j.data}`} topo={`${data(j.data)} · ${nomeObra.get(j.obra_id) ?? ''}`}
                titulo={j.tipo === 'trabalho' ? `${(j.entrada ?? '').slice(0, 5)}–${(j.saida ?? '').slice(0, 5)}${j.horas != null ? ` · ${String(j.horas).replace('.', ',')} h` : ''}` : TIPOS_JORNADA[j.tipo]}
                selos={<Selo className={STATUS_JORNADA[j.status].cor}>{STATUS_JORNADA[j.status].rotulo}</Selo>} />
            ))}
          </Secao>
        )}
        {pode('calendario') && (
          <Secao titulo="Próximos 7 dias" total={proximos.length} vazio="Nenhum evento ou feriado nos próximos 7 dias." icone={<CalendarDays className="size-4" />}>
            {proximos.map((i) => (
              <Item key={i.id} rota="/calendario" topo={`${data(i.data)}${i.hora ? ` · ${i.hora}` : ''}${i.obraId ? ` · ${nomeObra.get(i.obraId) ?? ''}` : ''}`} titulo={i.titulo} selos={null} />
            ))}
          </Secao>
        )}
        <Secao titulo="Minhas obras" total={dados?.obras.length ?? 0} vazio="Quando você for incluído na equipe de uma obra, ela aparecerá aqui." icone={<Building2 className="size-4" />}>
          {(dados?.obras ?? []).map((o) => (
            <Item key={o.id} rota={pode('obras') ? `/obras/${o.id}` : null} topo={o.codigo ?? ''} titulo={o.nome}
              selos={<><StatusObraSelo o={o} /><Selo className="bg-superficie-2">{percentual(o.percentual_conclusao)}</Selo></>} />
          ))}
        </Secao>
      </div>
    </div>
  )
}

function Secao({ titulo, total, vazio, icone, children }: { titulo: string; total: number; vazio: string; icone: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={titulo}>
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-suave">{icone}{titulo}<span className="rounded-full bg-superficie-2 px-2 text-xs">{total}</span></h2>
      {total === 0 ? <p className="rounded-xl border border-dashed border-borda p-4 text-sm text-suave">{vazio}</p> : <ul className="grid gap-2">{children}</ul>}
    </section>
  )
}

function Item({ rota, topo, titulo, selos }: { rota: string | null; topo: string; titulo: string; selos: ReactNode }) {
  const corpo = (<><p className="text-xs text-suave">{topo}</p><p className="font-semibold">{titulo}</p><div className="mt-1.5 flex flex-wrap gap-1.5">{selos}</div></>)
  return (
    <li>
      {rota ? <Link to={rota} className="block rounded-xl border border-borda bg-superficie p-3 shadow-sm hover:border-primaria active:bg-superficie-2">{corpo}</Link>
        : <div className="rounded-xl border border-borda bg-superficie p-3 shadow-sm">{corpo}</div>}
    </li>
  )
}
