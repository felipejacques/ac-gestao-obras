import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, ArrowLeft, CheckSquare, GitMerge, Pencil, Square } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fmtData, dataHora, hojeISO } from '../../lib/format'
import { atrasadaAtividade, podeMoverAtividade, podePlanejarAtividade, rotuloAtividade, transicoesAtividade } from '../../lib/campo'
import { PRIORIDADES_OS, STATUS_ATIVIDADE, type Atividade } from '../../lib/types'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Carregando, Cartao, Modal, Selo, SeloSync, Vazio } from '../../components/ui'
import { FotosEntidade } from '../../components/Anexos'
import { HistoricoAuditoria } from '../Auditoria'
import { StatusAtividadeSelo, useContextoModulo, useMoverAtividade } from './Atividades'

export function LinhaDoTempo({ eventos, rotulo, nome }: { eventos: { de: string | null; para: string; em: string; membro?: string; motivo?: string }[]; rotulo: (s: string) => string; nome: (id?: string) => string }) {
  if (!eventos.length) return <p className="text-sm text-suave">Sem registros.</p>
  return (
    <ol className="grid gap-2 border-l-2 border-primaria/40 pl-4 text-sm">
      {eventos.map((e, i) => (
        <li key={i} className="relative">
          <span className="absolute -left-[1.4rem] top-1.5 size-2.5 rounded-full bg-primaria" />
          <p><strong>{e.de ? `${rotulo(e.de)} → ${rotulo(e.para)}` : `Criada como ${rotulo(e.para)}`}</strong> · {dataHora(e.em)}{e.membro ? ` · ${nome(e.membro)}` : ''}</p>
          {e.motivo && <p className="text-suave">{e.motivo}</p>}
        </li>))}
    </ol>
  )
}

export function AtividadeDetalhe() {
  const { id } = useParams()
  const nav = useNavigate()
  const { db, motor, sincronizarAgora, pode, empresa } = useAuth()
  const ctx = useContextoModulo('atividades')
  const { mover, modal, erro, setErro } = useMoverAtividade()
  const [percentual, setPercentual] = useState(0)
  const [arquivar, setArquivar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [historico, setHistorico] = useState(false)

  const a = useLiveQuery(() => (db && id ? db.atividades.get(id).then((x) => x ?? null) : undefined) as Promise<Atividade | null | undefined>, [db, id])
  const obra = useLiveQuery(() => (db && a ? db.obras.get(a.obra_id) : undefined), [db, a?.obra_id])
  const pessoas = useLiveQuery(() => (db && empresa ? db.diretorio.where('empresa_id').equals(empresa.id).toArray() : []), [db, empresa?.id])
  const nomes = useMemo(() => new Map((pessoas ?? []).map((p) => [p.id, p.nome])), [pessoas])
  useEffect(() => { if (a) setPercentual(a.percentual) }, [a?.id, a?.versao, a?.percentual]) // eslint-disable-line

  if (a === undefined) return <Carregando />
  if (a === null) return <Vazio titulo="Atividade não encontrada" texto="Ela pode não estar sincronizada neste aparelho ou você não tem acesso." acao={<Link to="/atividades" className="text-destaque underline">Voltar</Link>} />

  const nome = (mid?: string | null) => (mid ? nomes.get(mid) ?? '—' : '—')
  const ts = transicoesAtividade(a, ctx)
  const andamento = podeMoverAtividade(a, ctx) && ['a_fazer', 'em_andamento'].includes(a.status)
  const atrasada = atrasadaAtividade(a, hojeISO())
  const podeArquivar = ctx.podeArquivar && ['a_fazer', 'concluida', 'cancelada'].includes(a.status) && !a.arquivado_em

  async function marcar(itemId: string, feito: boolean) {
    if (!motor || !a) return
    const checklist = a.checklist.map((i) => (i.id === itemId ? { ...i, feito } : i))
    const pct = checklist.length ? Math.round((100 * checklist.filter((i) => i.feito).length) / checklist.length) : a.percentual
    await motor.editar('atividades', a as never, { ...a, checklist, percentual: Math.max(a.percentual, Math.min(pct, 99)) } as never)
    sincronizarAgora()
  }
  async function salvarPercentual() {
    if (!motor || !a) return
    await motor.editar('atividades', a as never, { ...a, percentual } as never)
    sincronizarAgora()
  }
  async function confirmarArquivo() {
    if (!motor || !a) return
    if (motivo.trim().length < 5) { setErro('Informe a justificativa (mínimo 5 caracteres).'); return }
    await motor.editar('atividades', a as never, { ...a, arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo.trim() } as never)
    setArquivar(false); sincronizarAgora(); nav(-1)
  }

  return (
    <div>
      <Cabecalho
        voltar={<Link to={obra ? `/obras/${obra.id}?aba=atividades` : '/atividades'} className="mb-1 inline-flex items-center gap-1 text-sm text-suave hover:text-texto"><ArrowLeft className="size-4" />{obra?.nome ?? 'Atividades'}</Link>}
        titulo={<><span className="text-suave">{rotuloAtividade(a)}</span> · {a.titulo}</>}
        subtitulo={<span className="flex flex-wrap items-center gap-2"><StatusAtividadeSelo s={a.status} /><Selo className={PRIORIDADES_OS[a.prioridade].cor}>{PRIORIDADES_OS[a.prioridade].rotulo}</Selo><SeloSync estado={a._sync} />
          {atrasada && <Selo className="bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200">Prazo vencido</Selo>}</span>}
        acoes={podePlanejarAtividade(a, ctx) && <Botao variante="secundario" icone={<Pencil className="size-4" />} onClick={() => nav(`/atividades/${a.id}/editar`)}>Editar</Botao>} />

      {a._sync === 'falha' && <div className="mb-3"><Alerta tipo="erro">
        <p className="font-semibold">Não foi possível sincronizar: {a._erro}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Botao variante="secundario" onClick={() => sincronizarAgora()}>Tentar novamente</Botao>
          <Botao variante="secundario" onClick={() => { if (confirm('Descartar as alterações desta atividade que não foram aceitas pelo servidor?')) motor?.descartar('atividades', a.id) }}>Descartar alterações locais</Botao>
        </div></Alerta></div>}
      {a._sync === 'conflito' && <div className="mb-3"><Alerta tipo="aviso">
        <p className="flex items-center gap-1 font-semibold"><GitMerge className="size-4" />Esta atividade foi alterada por outra pessoa.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Botao variante="secundario" onClick={async () => { await motor?.resolverConflito('atividades', a.id, 'minha'); sincronizarAgora() }}>Manter minhas alterações</Botao>
          <Botao variante="secundario" onClick={() => motor?.resolverConflito('atividades', a.id, 'servidor')}>Usar a versão do servidor</Botao>
        </div></Alerta></div>}
      {a.arquivado_em && <div className="mb-3"><Alerta tipo="info">Atividade arquivada em {fmtData(a.arquivado_em)}. Motivo: {a.motivo_arquivamento}</Alerta></div>}
      {erro && !arquivar && <div className="mb-3"><Alerta tipo="erro">{erro}</Alerta></div>}

      {(ts.length > 0 || podeArquivar) && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-borda bg-superficie p-3">
          {ts.map((t) => <Botao key={t.para} className={t.principal ? 'min-h-12 px-5' : ''} variante={t.principal ? 'primario' : t.perigo ? 'perigo' : 'secundario'}
            onClick={() => { const e = mover(a, t); if (e) setErro(e) }}>{t.rotulo}</Botao>)}
          {podeArquivar && <Botao variante="fantasma" icone={<Archive className="size-4" />} onClick={() => { setArquivar(true); setMotivo(''); setErro(null) }}>Arquivar</Botao>}
        </div>)}

      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Dados">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-suave">Responsável</dt><dd className="font-medium">{nome(a.responsavel_id)}</dd></div>
            <div><dt className="text-suave">Equipe</dt><dd className="font-medium">{a.equipe.length ? a.equipe.map((m) => nome(m)).join(', ') : '—'}</dd></div>
            <div><dt className="text-suave">Início</dt><dd className="font-medium">{fmtData(a.data_inicio)}</dd></div>
            <div><dt className="text-suave">Término previsto</dt><dd className={`font-medium ${atrasada ? 'text-rose-600' : ''}`}>{fmtData(a.data_fim)}</dd></div>
            <div><dt className="text-suave">Concluída em</dt><dd className="font-medium">{dataHora(a.concluida_em)}</dd></div>
            <div><dt className="text-suave">Etiquetas</dt><dd className="font-medium">{a.etiquetas.join(', ') || '—'}</dd></div>
          </dl>
          {a.descricao && <p className="mt-3 whitespace-pre-wrap border-t border-borda pt-3 text-sm">{a.descricao}</p>}
        </Cartao>
        <Cartao titulo={`Andamento: ${a.percentual}%`}>
          <div className="mb-3 h-3 overflow-hidden rounded-full bg-superficie-2 ring-1 ring-borda"><div className="h-full bg-primaria" style={{ width: `${a.percentual}%` }} /></div>
          {andamento && (
            <div className="mb-3 flex flex-wrap items-end gap-2">
              <Campo rotulo="Percentual executado" className="grow">{(i) => <input id={i} type="range" min={0} max={99} step={5} value={Math.min(percentual, 99)} onChange={(e) => setPercentual(Number(e.target.value))} className="w-full accent-[var(--cor-primaria)]" />}</Campo>
              <span className="w-12 text-right tabular-nums">{Math.min(percentual, 99)}%</span>
              <Botao variante="secundario" disabled={percentual === a.percentual} onClick={salvarPercentual}>Salvar</Botao>
            </div>)}
          {a.checklist.length === 0 ? <p className="text-sm text-suave">Esta atividade não tem checklist.</p> : (
            <ul className="grid gap-1">
              {a.checklist.map((i) => (
                <li key={i.id}>
                  <button type="button" disabled={!andamento} onClick={() => marcar(i.id, !i.feito)} aria-pressed={i.feito}
                    className="flex min-h-12 w-full items-center gap-3 rounded-lg border border-borda px-3 text-left text-sm disabled:cursor-default enabled:hover:border-primaria">
                    {i.feito ? <CheckSquare className="size-5 shrink-0 text-emerald-600" /> : <Square className="size-5 shrink-0 text-suave" />}
                    <span className={i.feito ? 'text-suave line-through' : ''}>{i.item}</span>
                  </button>
                </li>))}
            </ul>)}
          {!andamento && a.status === 'em_revisao' && <p className="mt-2 text-xs text-suave">Em revisão: aguardando a aprovação de quem gerencia a obra.</p>}
        </Cartao>
        <div className="lg:col-span-2"><FotosEntidade entidade="atividade" registro={a} comEtapa podeEditar={!a.arquivado_em && !['concluida', 'cancelada'].includes(a.status) && podeMoverAtividade(a, ctx)} /></div>
        <Cartao titulo="Histórico de etapas" className="lg:col-span-2">
          <LinhaDoTempo eventos={a.historico} rotulo={(s) => STATUS_ATIVIDADE[s as keyof typeof STATUS_ATIVIDADE]?.rotulo ?? s} nome={(m) => nome(m)} />
        </Cartao>
        {pode('auditoria') && <div className="lg:col-span-2">
          {historico ? <HistoricoAuditoria tabela={['atividades']} registro={a.id} /> : <Botao variante="fantasma" onClick={() => setHistorico(true)}>Ver histórico de alterações</Botao>}
        </div>}
      </div>
      {modal}
      <Modal aberto={arquivar} aoFechar={() => setArquivar(false)} titulo="Arquivar atividade"
        rodape={<><Botao variante="secundario" onClick={() => setArquivar(false)}>Cancelar</Botao><Botao onClick={confirmarArquivo}>Arquivar</Botao></>}>
        <p className="mb-3 text-sm">A atividade não é excluída: sai do quadro e fica no histórico com a justificativa.</p>
        {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
        <Campo rotulo="Justificativa" obrigatorio>{(i) => <AreaTexto id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
      </Modal>
    </div>
  )
}
