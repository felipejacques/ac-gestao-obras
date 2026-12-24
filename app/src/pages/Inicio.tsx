import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertOctagon, Building2, CheckCircle2, FileText, Images, NotebookPen } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { data as fData, dataHora, hojeISO, percentual } from '../lib/format'
import { documentosRecentes, fotosRecentes, pendenciasCliente, resumoObraCliente } from '../lib/portal'
import type { Arquivo } from '../lib/types'
import { STATUS_RDO } from '../lib/types'
import { useUrlArquivo } from '../components/Anexos'
import { Alerta, Cabecalho, Cartao, Selo, Vazio } from '../components/ui'
import { StatusObraSelo } from './obras/ObrasLista'
import { ImagemCapaObra } from '../components/CapaObra'

const moeda = (v: number | null | undefined) => (v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))

/** Portal do cliente (e início de quem não tem dashboard): obras, pendências de aprovação e novidades. */
export function Inicio() {
  const { db, empresa, membro, pode } = useAuth()
  const eid = empresa?.id ?? ''
  const cliente = membro?.perfis?.tipo === 'cliente'
  const d = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [obras, rdos, medicoes, ocorrencias, arquivos, documentos] = await Promise.all([
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em).sortBy('nome'), db.rdos.where('empresa_id').equals(eid).toArray(), db.medicoes.where('empresa_id').equals(eid).toArray(),
      db.ocorrencias.where('empresa_id').equals(eid).toArray(), db.arquivos.where('empresa_id').equals(eid).toArray(), db.documentos.where('empresa_id').equals(eid).toArray(),
    ])
    return { obras, rdos, medicoes, ocorrencias, arquivos, documentos }
  }, [db, eid])
  if (!d) return null
  const hoje = hojeISO()
  const nomeObra = new Map(d.obras.map((o) => [o.id, o.nome]))
  const pend = cliente ? pendenciasCliente(d.medicoes, d.rdos) : []
  const fotos = pode('galeria') ? fotosRecentes(d.arquivos) : []
  const docs = pode('documentos') ? documentosRecentes(d.documentos) : []
  const diarios = d.rdos.filter((r) => !r.arquivado_em && ['aprovado', 'finalizado'].includes(r.status)).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 5)
  const ocorr = d.ocorrencias.filter((o) => !o.arquivado_em && !['encerrada', 'cancelada'].includes(o.status)).slice(0, 5)
  return (
    <div className="space-y-5">
      <Cabecalho titulo={`Olá, ${membro?.nome?.split(' ')[0] ?? ''}`} subtitulo={cliente ? (pode('medicoes') ? 'Acompanhe suas obras, aprove medições e diários e veja as novidades.' : 'Acompanhe suas obras, aprove ou devolva os diários (RDO) e veja fotos e documentos.') : 'Suas obras e atividades.'} />
      {cliente && (pend.length > 0
        ? <Cartao titulo={<span className="flex items-center gap-2"><CheckCircle2 className="size-4 text-primaria" />Aguardando sua aprovação ({pend.length})</span>}>
            <ul className="divide-y divide-borda" aria-label="Aguardando sua aprovação">{pend.map((p) => (
              <li key={p.id}><Link to={p.rota} className="flex flex-wrap items-center justify-between gap-2 py-2 hover:text-primaria">
                <span><strong>{p.titulo}</strong> · {nomeObra.get(p.obra_id)}</span>
                <span className="text-sm text-suave">{p.valor != null ? `${moeda(p.valor)} · ` : ''}{p.desde ? `desde ${dataHora(p.desde)}` : ''}</span></Link></li>))}</ul>
          </Cartao>
        : <Alerta tipo="sucesso">Nada aguardando sua aprovação.</Alerta>)}
      <section>
        <h2 className="mb-2 text-sm font-semibold text-suave">{cliente ? 'Obras contratadas' : 'Minhas obras'}</h2>
        {d.obras.length === 0 ? <Vazio icone={<Building2 className="size-8" />} titulo="Nenhuma obra vinculada" texto="Quando você for incluído em uma obra, ela aparecerá aqui." /> : (
          <ul className="grid gap-3 sm:grid-cols-2" aria-label="Obras">{d.obras.map((o) => { const r = resumoObraCliente(o, { ...d, hoje }); return (
            <li key={o.id}><Link to={`/obras/${o.id}`} className="block overflow-hidden rounded-xl border border-borda bg-superficie shadow-sm hover:border-primaria">
              <ImagemCapaObra obra={o} className="h-40 w-full" />
              <div className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-2"><div><p className="text-xs text-suave">{o.codigo}</p><p className="text-lg font-semibold">{o.nome}</p></div><StatusObraSelo o={o} /></div>
              <div><div className="flex justify-between text-sm"><span className="text-suave">Avanço físico</span><strong>{percentual(o.percentual_conclusao)}</strong></div>
                <div className="mt-1 h-2 rounded bg-superficie-2" role="progressbar" aria-label={`Avanço de ${o.nome}`} aria-valuenow={Number(o.percentual_conclusao)} aria-valuemin={0} aria-valuemax={100}><div className="h-2 rounded bg-primaria" style={{ width: `${Math.min(100, Number(o.percentual_conclusao))}%` }} /></div></div>
              <dl className="grid grid-cols-2 gap-1 text-sm">
                <dt className="text-suave">Previsão de término</dt><dd className={r.atrasada ? 'font-semibold text-rose-700 dark:text-rose-300' : ''}>{o.data_conclusao_prevista ? `${fData(o.data_conclusao_prevista)}${r.diasRestantes != null ? (r.diasRestantes >= 0 ? ` (${r.diasRestantes} dia(s))` : ' (prazo vencido)') : ''}` : '—'}</dd>
                {pode('rdo') && <><dt className="text-suave">Último diário</dt><dd>{r.ultimoRdo ? fData(r.ultimoRdo.data) : '—'}</dd></>}
                {pode('medicoes') && <><dt className="text-suave">Medido e aprovado</dt><dd>{moeda(r.medidoAprovado)}</dd></>}
                {r.ocorrenciasAbertas > 0 && <><dt className="text-suave">Ocorrências em aberto</dt><dd>{r.ocorrenciasAbertas}</dd></>}
              </dl>
              </div>
            </Link></li>) })}</ul>)}
      </section>
      {diarios.length > 0 && <Cartao titulo={<span className="flex items-center gap-2"><NotebookPen className="size-4" />Diários recentes</span>}>
        <ul className="divide-y divide-borda" aria-label="Diários recentes">{diarios.map((r) => <li key={r.id}><Link to={`/rdos/${r.id}`} className="flex justify-between gap-2 py-2 hover:text-primaria"><span>{fData(r.data)} · {nomeObra.get(r.obra_id)}{r.numero ? ` · nº ${r.numero}` : ''}</span><Selo className={STATUS_RDO[r.status].cor}>{STATUS_RDO[r.status].rotulo}</Selo></Link></li>)}</ul></Cartao>}
      {fotos.length > 0 && <Cartao titulo={<span className="flex items-center gap-2"><Images className="size-4" />Fotos recentes</span>} acoes={<Link className="text-sm underline" to="/galeria">Ver galeria</Link>}>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Fotos recentes">{fotos.map((a) => <li key={a.id}><Miniatura a={a} legenda={nomeObra.get(a.obra_id) ?? ''} /></li>)}</ul></Cartao>}
      {docs.length > 0 && <Cartao titulo={<span className="flex items-center gap-2"><FileText className="size-4" />Documentos</span>}>
        <ul className="divide-y divide-borda" aria-label="Documentos recentes">{docs.map((x) => <li key={x.id}><Link to={`/documentos?obra=${x.obra_id}`} className="flex justify-between gap-2 py-2 hover:text-primaria"><span>{x.titulo}{x.revisao ? ` (rev. ${x.revisao})` : ''}</span><span className="text-sm text-suave">{nomeObra.get(x.obra_id)}</span></Link></li>)}</ul></Cartao>}
      {cliente && ocorr.length > 0 && <Cartao titulo={<span className="flex items-center gap-2"><AlertOctagon className="size-4" />Ocorrências comunicadas</span>}>
        <ul className="divide-y divide-borda">{ocorr.map((o) => <li key={o.id}><Link to={`/ocorrencias/${o.id}`} className="block py-2 hover:text-primaria">{o.titulo} <span className="text-sm text-suave">· {nomeObra.get(o.obra_id)}</span></Link></li>)}</ul></Cartao>}
    </div>
  )
}

function Miniatura({ a, legenda }: { a: Arquivo; legenda: string }) {
  const { db, online } = useAuth()
  const { url, falhou } = useUrlArquivo(db, a, online)
  return (
    <Link to={`/galeria?obra=${a.obra_id}`} className="block overflow-hidden rounded-lg border border-borda bg-superficie-2" title={legenda}>
      {url ? <img src={url} alt={a.legenda ?? `Foto de ${legenda}`} className="aspect-square w-full object-cover" loading="lazy" /> : <div className="flex aspect-square items-center justify-center text-xs text-suave">{falhou ? 'Sem conexão' : '…'}</div>}
    </Link>
  )
}
