import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, CalendarDays, Columns3, KanbanSquare, List, Plus, User } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data, hojeISO } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import {
  atrasadaAtividade, COLUNAS, errosConclusao, ordemEntre, podeMoverAtividade, rotuloAtividade, transicoesAtividade, type ContextoModulo, type Transicao,
} from '../../lib/campo'
import { PRIORIDADES_OS, STATUS_ATIVIDADE, type Atividade, type StatusAtividade } from '../../lib/types'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Carregando, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'

export function useContextoModulo(modulo: string): ContextoModulo {
  const { pode, membro, session } = useAuth()
  return {
    podeVer: pode(modulo), podeCriar: pode(modulo, 'criar'), podeEditar: pode(modulo, 'editar'), podeAprovar: pode(modulo, 'aprovar'),
    podeCancelar: pode(modulo, 'cancelar'), podeArquivar: pode(modulo, 'arquivar'),
    tipoPerfil: (membro?.perfis?.tipo ?? null) as ContextoModulo['tipoPerfil'], membroId: membro?.id ?? null, userId: session?.user.id ?? null,
  }
}

export function StatusAtividadeSelo({ s }: { s: StatusAtividade }) {
  return <Selo className={STATUS_ATIVIDADE[s].cor}>{STATUS_ATIVIDADE[s].rotulo}</Selo>
}

/** Mudança de etapa feita no aparelho (vale offline; o servidor confirma ou recusa ao sincronizar). */
export function useMoverAtividade() {
  const { motor, sincronizarAgora, membro, session } = useAuth()
  const [pendente, setPendente] = useState<{ a: Atividade; t: Transicao<StatusAtividade>; ordem?: number } | null>(null)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function aplicar(a: Atividade, t: Transicao<StatusAtividade>, m: string | null, ordem?: number) {
    if (!motor) return
    const ev = { de: a.status, para: t.para, em: new Date().toISOString(), por: session?.user.id, membro: membro?.id, ...(m ? { motivo: m } : {}) }
    await motor.editar('atividades', a as never, {
      ...a, status: t.para, motivo_status: m ?? a.motivo_status, ordem: ordem ?? a.ordem, historico: [...a.historico, ev],
      ...(t.para === 'concluida' ? { percentual: 100 } : {}),
    } as never, { novoItem: true })
    sincronizarAgora()
  }
  function mover(a: Atividade, t: Transicao<StatusAtividade>, ordem?: number): string | null {
    setErro(null)
    if (t.para === 'concluida') {
      const e = errosConclusao(a)
      if (e.length) return e.join(' ')
    }
    if (t.exigeMotivo) { setMotivo(''); setPendente({ a, t, ordem }); return null }
    aplicar(a, t, null, ordem).catch((e) => setErro(mensagemErro(e)))
    return null
  }
  async function confirmar() {
    if (!pendente) return
    if (motivo.trim().length < 5) { setErro('Informe o motivo (mínimo 5 caracteres).'); return }
    setEnviando(true)
    try { await aplicar(pendente.a, pendente.t, motivo.trim(), pendente.ordem); setPendente(null) } catch (e) { setErro(mensagemErro(e)) } finally { setEnviando(false) }
  }
  const modal = (
    <Modal aberto={!!pendente} aoFechar={() => setPendente(null)} titulo={pendente?.t.rotulo ?? ''}
      rodape={<><Botao variante="secundario" onClick={() => setPendente(null)}>Voltar</Botao><Botao carregando={enviando} variante={pendente?.t.perigo ? 'perigo' : 'primario'} onClick={confirmar}>Confirmar</Botao></>}>
      <p className="mb-3 text-sm">A atividade passará para <strong>{pendente ? STATUS_ATIVIDADE[pendente.t.para].rotulo : ''}</strong>. O motivo fica no histórico.</p>
      {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
      <Campo rotulo="Motivo" obrigatorio>{(i) => <AreaTexto id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
    </Modal>
  )
  return { mover, modal, erro, setErro }
}

function Cartao({ a, nomeObra, nomePessoa, ctx, aoMover, arrastavel, aoArrastar }: {
  a: Atividade; nomeObra?: string; nomePessoa: (id: string | null) => string; ctx: ContextoModulo
  aoMover: (a: Atividade, t: Transicao<StatusAtividade>) => void; arrastavel: boolean; aoArrastar: (id: string) => void
}) {
  const hoje = hojeISO()
  const atrasada = atrasadaAtividade(a, hoje)
  const feitos = a.checklist.filter((i) => i.feito).length
  const ts = transicoesAtividade(a, ctx).filter((t) => !t.perigo)
  return (
    <li draggable={arrastavel} onDragStart={(e) => { e.dataTransfer.setData('text/plain', a.id); e.dataTransfer.effectAllowed = 'move'; aoArrastar(a.id) }}
      data-atividade={a.id} className="rounded-xl border border-borda bg-superficie p-3 shadow-sm">
      <Link to={`/atividades/${a.id}`} className="block">
        <p className="text-xs text-suave">{rotuloAtividade(a)}{nomeObra ? ` · ${nomeObra}` : ''}</p>
        <p className="font-semibold leading-snug">{a.titulo}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-suave">
          <span className="inline-flex items-center gap-1"><User className="size-3.5" />{nomePessoa(a.responsavel_id)}</span>
          {a.data_fim && <span className={atrasada ? 'inline-flex items-center gap-1 font-semibold text-rose-600' : 'inline-flex items-center gap-1'}>{atrasada ? <AlertTriangle className="size-3.5" /> : <CalendarDays className="size-3.5" />}{data(a.data_fim)}</span>}
          {a.checklist.length > 0 && <span>{feitos}/{a.checklist.length}</span>}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <Selo className={PRIORIDADES_OS[a.prioridade].cor}>{PRIORIDADES_OS[a.prioridade].rotulo}</Selo>
          {a.etiquetas.map((e) => <Selo key={e} className="bg-superficie-2 text-suave">{e}</Selo>)}
          <SeloSync estado={a._sync} compacto />
        </div>
        {a.percentual > 0 && a.status !== 'concluida' && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-superficie-2" title={`${a.percentual}%`}><div className="h-full bg-primaria" style={{ width: `${a.percentual}%` }} /></div>}
      </Link>
      {ts.length > 0 && (
        <Selecao aria-label={`Mover ${a.titulo}`} className="mt-2 min-h-10 py-1 text-sm" value="" onChange={(e) => { const t = ts.find((x) => x.para === e.target.value); if (t) aoMover(a, t) }}>
          <option value="">Mover para…</option>
          {ts.map((t) => <option key={t.para} value={t.para}>{t.rotulo}</option>)}
        </Selecao>)}
    </li>
  )
}

export function QuadroAtividades({ obraId, compacta }: { obraId?: string; compacta?: boolean }) {
  const { db, empresa, motor, sincronizarAgora } = useAuth()
  const ctx = useContextoModulo('atividades')
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const { mover, modal, erro, setErro } = useMoverAtividade()
  const [arrastando, setArrastando] = useState<string | null>(null)
  const f = { obra: obraId ?? params.get('obra') ?? '', vista: params.get('vista') ?? 'quadro', minhas: params.get('minhas') === '1', canceladas: params.get('canceladas') === '1' }
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }) }

  const todas = useLiveQuery(() => (db && empresa ? db.atividades.where('empresa_id').equals(empresa.id).toArray() : undefined) as Promise<Atividade[] | undefined>, [db, empresa?.id])
  const obras = useLiveQuery(() => (db && empresa ? db.obras.where('empresa_id').equals(empresa.id).toArray() : []), [db, empresa?.id]) ?? []
  const pessoas = useLiveQuery(() => (db && empresa ? db.diretorio.where('empresa_id').equals(empresa.id).toArray() : []), [db, empresa?.id]) ?? []
  const nomeObra = useMemo(() => new Map(obras.map((o) => [o.id, o.nome])), [obras])
  const nomes = useMemo(() => new Map(pessoas.map((p) => [p.id, p.nome])), [pessoas])
  const nomePessoa = (id: string | null) => (id ? nomes.get(id) ?? 'Responsável' : 'Sem responsável')

  const lista = useMemo(() => (todas ?? [])
    .filter((a) => !a.arquivado_em && (!f.obra || a.obra_id === f.obra))
    .filter((a) => !f.minhas || (!!ctx.membroId && (a.responsavel_id === ctx.membroId || a.equipe.includes(ctx.membroId))))
    .sort((a, b) => a.ordem - b.ordem || (a.numero ?? 0) - (b.numero ?? 0)), [todas, f.obra, f.minhas, ctx.membroId])

  if (!todas) return <Carregando />
  const podeCriar = ctx.podeCriar && ctx.tipoPerfil === 'interno'
  const nova = podeCriar && <Botao icone={<Plus className="size-4" />} onClick={() => nav(`/atividades/nova${f.obra ? `?obra=${f.obra}` : ''}`)}>Nova atividade</Botao>
  const colunas: StatusAtividade[] = f.canceladas ? [...COLUNAS, 'cancelada'] : COLUNAS

  function aoMover(a: Atividade, t: Transicao<StatusAtividade>, ordem?: number) {
    const e = mover(a, t, ordem)
    if (e) setErro(e)
  }
  function soltar(coluna: StatusAtividade, antesDeId: string | null) {
    const a = lista.find((x) => x.id === arrastando)
    setArrastando(null)
    if (!a) return
    const naColuna = lista.filter((x) => x.status === coluna && x.id !== a.id)
    const idx = antesDeId ? naColuna.findIndex((x) => x.id === antesDeId) : naColuna.length
    const ordem = ordemEntre(idx > 0 ? naColuna[idx - 1].ordem : null, idx >= 0 && idx < naColuna.length ? naColuna[idx].ordem : null)
    if (a.status === coluna) {
      if (podeMoverAtividade(a, ctx)) aoMoverOrdem(a, ordem)
      return
    }
    const t = transicoesAtividade(a, ctx).find((x) => x.para === coluna)
    if (!t) { setErro(`Não é possível mover de "${STATUS_ATIVIDADE[a.status].rotulo}" para "${STATUS_ATIVIDADE[coluna].rotulo}".`); return }
    aoMover(a, t, ordem)
  }
  async function aoMoverOrdem(a: Atividade, ordem: number) {
    if (!motor) return
    await motor.editar('atividades', a as never, { ...a, ordem } as never)
    sincronizarAgora()
  }

  return (
    <div>
      {!compacta && <Cabecalho titulo="Atividades" subtitulo="Quadro de tarefas por obra, do planejamento à conclusão" acoes={nova} />}
      {compacta && nova && <div className="mb-3 flex justify-end">{nova}</div>}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {!obraId && <Selecao aria-label="Obra" value={f.obra} onChange={(e) => set('obra', e.target.value)} className="w-auto min-w-48">
          <option value="">Todas as obras</option>
          {obras.filter((o) => !o.arquivado_em).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        </Selecao>}
        <div className="flex rounded-lg border border-borda p-0.5" role="group" aria-label="Visualização">
          <button type="button" aria-pressed={f.vista === 'quadro'} onClick={() => set('vista', '')} className={`inline-flex min-h-10 items-center gap-1 rounded-md px-3 text-sm ${f.vista === 'quadro' ? 'bg-primaria text-[#1F1F1F]' : ''}`}><Columns3 className="size-4" />Quadro</button>
          <button type="button" aria-pressed={f.vista === 'lista'} onClick={() => set('vista', 'lista')} className={`inline-flex min-h-10 items-center gap-1 rounded-md px-3 text-sm ${f.vista === 'lista' ? 'bg-primaria text-[#1F1F1F]' : ''}`}><List className="size-4" />Lista</button>
        </div>
        {ctx.membroId && <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={f.minhas} onChange={(e) => set('minhas', e.target.checked ? '1' : '')} />Somente as minhas</label>}
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={f.canceladas} onChange={(e) => set('canceladas', e.target.checked ? '1' : '')} />Mostrar canceladas</label>
      </div>
      {erro && <div className="mb-3"><Alerta tipo="erro">{erro}</Alerta></div>}
      {lista.length === 0 ? (
        <Vazio icone={<KanbanSquare className="size-8" />} titulo="Nenhuma atividade"
          texto={todas.length === 0 ? (ctx.tipoPerfil === 'colaborador' ? 'Quando uma atividade for atribuída a você, ela aparece aqui.' : 'Crie a primeira atividade da obra.') : 'Ajuste os filtros para ver outras atividades.'} />
      ) : f.vista === 'lista' ? (
        <ul className="grid gap-2">
          {lista.filter((a) => f.canceladas || a.status !== 'cancelada')
            .sort((a, b) => colunas.indexOf(a.status) - colunas.indexOf(b.status) || (a.data_fim ?? '9').localeCompare(b.data_fim ?? '9'))
            .map((a) => (
              <li key={a.id}><Link to={`/atividades/${a.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-borda bg-superficie p-3 hover:border-primaria">
                <span className="min-w-0"><span className="text-suave">{rotuloAtividade(a)}</span> · <span className="font-semibold">{a.titulo}</span>
                  <span className="block text-xs text-suave">{!obraId && `${nomeObra.get(a.obra_id) ?? 'Obra'} · `}{nomePessoa(a.responsavel_id)}{a.data_fim ? ` · até ${data(a.data_fim)}` : ''}</span></span>
                <span className="flex items-center gap-1"><StatusAtividadeSelo s={a.status} /><SeloSync estado={a._sync} compacto /></span>
              </Link></li>))}
        </ul>
      ) : (
        <div className="-mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-3 md:mx-0 md:px-0" aria-label="Quadro de atividades">
          {colunas.map((c) => {
            const itens = lista.filter((a) => a.status === c)
            return (
              <section key={c} aria-label={STATUS_ATIVIDADE[c].rotulo} onDragOver={(e) => { if (arrastando) e.preventDefault() }}
                onDrop={(e) => { e.preventDefault(); const alvo = (e.target as HTMLElement).closest('[data-atividade]')?.getAttribute('data-atividade') ?? null; soltar(c, alvo) }}
                className="flex w-[82vw] max-w-80 shrink-0 snap-start flex-col rounded-xl bg-superficie-2 p-2 md:w-72 xl:w-auto xl:min-w-56 xl:max-w-none xl:flex-1">
                <h2 className="mb-2 flex items-center justify-between px-1 text-sm font-semibold">{STATUS_ATIVIDADE[c].rotulo}<span className="rounded-full bg-superficie px-2 text-xs text-suave">{itens.length}</span></h2>
                <ul className="grid min-h-24 content-start gap-2">
                  {itens.map((a) => <Cartao key={a.id} a={a} nomeObra={obraId ? undefined : nomeObra.get(a.obra_id)} nomePessoa={nomePessoa} ctx={ctx}
                    aoMover={aoMover} arrastavel={podeMoverAtividade(a, ctx)} aoArrastar={setArrastando} />)}
                  {itens.length === 0 && <li className="rounded-lg border border-dashed border-borda p-3 text-center text-xs text-suave">Nenhuma atividade</li>}
                </ul>
              </section>)
          })}
        </div>
      )}
      {modal}
    </div>
  )
}

export function AtividadesPagina() { return <QuadroAtividades /> }
