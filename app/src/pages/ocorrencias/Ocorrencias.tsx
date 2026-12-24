import { BotaoDitado } from '../../components/Ditado'
import { juntarTexto } from '../../lib/ditado'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertOctagon, AlertTriangle, Archive, ArrowLeft, Eye, GitMerge, MapPin, Pencil, Plus, Save } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fmtData, dataHora, hojeISO } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { posicaoAtual } from '../../lib/imagem'
import {
  atrasadaOcorrencia, errosResolucao, podeEditarOcorrencia, podeTratarOcorrencia, rotuloAtividade, rotuloOcorrencia, transicoesOcorrencia, type Transicao, ehAutor } from '../../lib/campo'
import { rotuloOs } from '../../lib/os'
import { rotuloRdo } from '../../lib/rdo'
import { GRAVIDADES, STATUS_OCORRENCIA, TIPOS_OCORRENCIA, type Obra, type Ocorrencia, type StatusOcorrencia } from '../../lib/types'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Carregando, Cartao, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { FotosEntidade } from '../../components/Anexos'
import { HistoricoAuditoria } from '../Auditoria'
import { useContextoModulo } from '../atividades/Atividades'
import { LinhaDoTempo } from '../atividades/AtividadeDetalhe'

export function StatusOcorrenciaSelo({ s }: { s: StatusOcorrencia }) {
  return <Selo className={STATUS_OCORRENCIA[s].cor}>{STATUS_OCORRENCIA[s].rotulo}</Selo>
}
const ORDEM: Record<StatusOcorrencia, number> = { aberta: 0, em_tratativa: 1, resolvida: 2, encerrada: 3, cancelada: 4 }
const GRAV: Record<string, number> = { critica: 0, alta: 1, media: 2, baixa: 3 }
// datetime-local (horário local do aparelho) ↔ ISO
const paraLocal = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }

export function ListaOcorrencias({ obraId, compacta }: { obraId?: string; compacta?: boolean }) {
  const { db, empresa } = useAuth()
  const ctx = useContextoModulo('ocorrencias')
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const f = { obra: obraId ?? params.get('obra') ?? '', status: params.get('status') ?? 'abertas', gravidade: params.get('gravidade') ?? '', tipo: params.get('tipo') ?? '' }
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }) }
  const todas = useLiveQuery(() => (db && empresa ? db.ocorrencias.where('empresa_id').equals(empresa.id).toArray() : undefined) as Promise<Ocorrencia[] | undefined>, [db, empresa?.id])
  const obras = useLiveQuery(() => (db && empresa ? db.obras.where('empresa_id').equals(empresa.id).toArray() : []), [db, empresa?.id]) ?? []
  const nomeObra = useMemo(() => new Map(obras.map((o) => [o.id, o.nome])), [obras])
  const hoje = hojeISO()
  const lista = useMemo(() => (todas ?? [])
    .filter((o) => !o.arquivado_em && (!f.obra || o.obra_id === f.obra))
    .filter((o) => f.status === 'todas' || (f.status === 'abertas' ? ['aberta', 'em_tratativa'].includes(o.status) : f.status === 'atrasadas' ? atrasadaOcorrencia(o, hoje) : o.status === f.status))
    .filter((o) => !f.gravidade || o.gravidade === f.gravidade)
    .filter((o) => !f.tipo || o.tipo === f.tipo)
    .sort((a, b) => ORDEM[a.status] - ORDEM[b.status] || GRAV[a.gravidade] - GRAV[b.gravidade] || b.ocorrida_em.localeCompare(a.ocorrida_em)),
  [todas, f.obra, f.status, f.gravidade, f.tipo, hoje])

  if (!todas) return <Carregando />
  const nova = ctx.podeCriar && ctx.tipoPerfil !== 'cliente' && <Botao icone={<Plus className="size-4" />} onClick={() => nav(`/ocorrencias/nova${f.obra ? `?obra=${f.obra}` : ''}`)}>Registrar ocorrência</Botao>
  return (
    <div>
      {!compacta && <Cabecalho titulo="Ocorrências" subtitulo="Problemas, não conformidades e incidentes, com tratativa e encerramento" acoes={nova} />}
      {compacta && nova && <div className="mb-3 flex justify-end">{nova}</div>}
      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4">
        {!obraId && <Selecao aria-label="Obra" value={f.obra} onChange={(e) => set('obra', e.target.value)} className="col-span-2 md:col-span-1">
          <option value="">Todas as obras</option>
          {obras.filter((o) => !o.arquivado_em).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        </Selecao>}
        <Selecao aria-label="Situação" value={f.status} onChange={(e) => set('status', e.target.value === 'abertas' ? '' : e.target.value)}>
          <option value="abertas">Em aberto (abertas e em tratativa)</option>
          <option value="atrasadas">Com prazo de tratativa vencido</option>
          {Object.entries(STATUS_OCORRENCIA).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
          <option value="todas">Todas</option>
        </Selecao>
        <Selecao aria-label="Gravidade" value={f.gravidade} onChange={(e) => set('gravidade', e.target.value)}>
          <option value="">Todas as gravidades</option>{Object.entries(GRAVIDADES).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
        </Selecao>
        <Selecao aria-label="Tipo" value={f.tipo} onChange={(e) => set('tipo', e.target.value)}>
          <option value="">Todos os tipos</option>{Object.entries(TIPOS_OCORRENCIA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Selecao>
      </div>
      {lista.length === 0 ? (
        <Vazio icone={<AlertOctagon className="size-8" />} titulo="Nenhuma ocorrência" texto={todas.length === 0 ? 'Nenhuma ocorrência registrada.' : 'Ajuste os filtros para ver outras ocorrências.'} />
      ) : (
        <ul className="grid gap-2">
          {lista.map((o) => (
            <li key={o.id}><Link to={`/ocorrencias/${o.id}`} className="block rounded-xl border border-borda bg-superficie p-3 shadow-sm hover:border-primaria">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 font-semibold"><span className="text-suave">{rotuloOcorrencia(o)}</span> · {o.titulo}</span>
                <span className="flex flex-wrap gap-1"><StatusOcorrenciaSelo s={o.status} /><Selo className={GRAVIDADES[o.gravidade].cor}>{GRAVIDADES[o.gravidade].rotulo}</Selo><SeloSync estado={o._sync} compacto /></span>
              </div>
              <p className="mt-1 text-xs text-suave">{!obraId && `${nomeObra.get(o.obra_id) ?? 'Obra'} · `}{TIPOS_OCORRENCIA[o.tipo] ?? o.tipo} · {dataHora(o.ocorrida_em)}
                {atrasadaOcorrencia(o, hoje) && <span className="ml-2 inline-flex items-center gap-1 font-semibold text-rose-600"><AlertTriangle className="size-3.5" />Tratativa vencida</span>}</p>
            </Link></li>))}
        </ul>
      )}
    </div>
  )
}
export function OcorrenciasPagina() { return <ListaOcorrencias /> }

export function OcorrenciaForm() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const { db, empresa, motor, sincronizarAgora } = useAuth()
  const ctx = useContextoModulo('ocorrencias')
  const [o, setO] = useState<Ocorrencia | null | undefined>(undefined)
  const [original, setOriginal] = useState<Ocorrencia | null>(null)
  const [erros, setErros] = useState<Record<string, string>>({})
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const obras = useLiveQuery(() => (db && empresa ? db.obras.where('empresa_id').equals(empresa.id).toArray() : undefined) as Promise<Obra[] | undefined>, [db, empresa?.id])
  const pessoas = useLiveQuery(() => (db && empresa ? db.diretorio.where('empresa_id').equals(empresa.id).sortBy('nome') : []), [db, empresa?.id]) ?? []
  const rdos = useLiveQuery(() => (db && o?.obra_id ? db.rdos.where('obra_id').equals(o.obra_id).toArray() : []), [db, o?.obra_id]) ?? []
  const ordens = useLiveQuery(() => (db && o?.obra_id ? db.os.where('obra_id').equals(o.obra_id).toArray() : []), [db, o?.obra_id]) ?? []
  const atividades = useLiveQuery(() => (db && o?.obra_id ? db.atividades.where('obra_id').equals(o.obra_id).toArray() : []), [db, o?.obra_id]) ?? []

  useEffect(() => {
    if (!db || !empresa) return
    if (id) db.ocorrencias.get(id).then((x) => { setO(x ? structuredClone(x) : null); setOriginal(x ?? null) })
    else setO({
      id: crypto.randomUUID(), empresa_id: empresa.id, obra_id: params.get('obra') ?? '', versao: 0, numero: null, titulo: '', descricao: '', tipo: 'outro',
      gravidade: 'media', ocorrida_em: new Date().toISOString(), local: null, rdo_id: params.get('rdo'), os_id: params.get('os'), atividade_id: params.get('atividade'),
      responsavel_id: null, acao_imediata: null, causa: null, acao_corretiva: null, prazo_tratativa: null, visivel_cliente: false, status: 'aberta',
      motivo_status: null, historico: [], latitude: null, longitude: null, arquivado_em: null, motivo_arquivamento: null,
    })
  }, [db, empresa?.id, id]) // eslint-disable-line

  if (o === undefined || !obras) return <Carregando />
  if (o === null) return <Vazio titulo="Ocorrência não encontrada" acao={<Link to="/ocorrencias" className="text-destaque underline">Voltar</Link>} />
  if (id ? !podeEditarOcorrencia(original!, ctx) : !(ctx.podeCriar && ctx.tipoPerfil !== 'cliente'))
    return <Vazio titulo="Sem permissão para esta ação" texto="Ocorrências encerradas ou canceladas não podem ser alteradas." />
  const tratar = podeTratarOcorrencia(ctx)
  const set = (p: Partial<Ocorrencia>) => setO({ ...o, ...p })

  async function salvar() {
    if (!motor || !o) return
    const e: Record<string, string> = {}
    if (!o.obra_id) e.obra_id = 'Selecione a obra.'
    if (o.titulo.trim().length < 3) e.titulo = 'Resuma a ocorrência (mínimo 3 caracteres).'
    if (o.descricao.trim().length < 5) e.descricao = 'Descreva o que aconteceu (mínimo 5 caracteres).'
    if (new Date(o.ocorrida_em).getTime() > Date.now() + 5 * 60000) e.ocorrida_em = 'A data não pode estar no futuro.'
    setErros(e); setErro(null)
    if (Object.keys(e).length) return
    setSalvando(true)
    try {
      let x = { ...o, titulo: o.titulo.trim(), descricao: o.descricao.trim(), local: o.local?.trim() || null, acao_imediata: o.acao_imediata?.trim() || null,
        causa: o.causa?.trim() || null, acao_corretiva: o.acao_corretiva?.trim() || null }
      if (!id) {
        const pos = await posicaoAtual(5000)
        if (pos) x = { ...x, latitude: Number(pos.coords.latitude.toFixed(6)), longitude: Number(pos.coords.longitude.toFixed(6)) }
        await motor.criar('ocorrencias', x as never)
      } else await motor.editar('ocorrencias', original as never, x as never)
      sincronizarAgora()
      nav(`/ocorrencias/${o.id}`, { replace: true })
    } catch (err) { setErro(mensagemErro(err)) } finally { setSalvando(false) }
  }

  return (
    <div>
      <Cabecalho voltar={<Link to={id ? `/ocorrencias/${id}` : '/ocorrencias'} className="mb-1 inline-flex items-center gap-1 text-sm text-suave hover:text-texto"><ArrowLeft className="size-4" />Voltar</Link>}
        titulo={id ? `Editar ${rotuloOcorrencia(o)}` : 'Registrar ocorrência'} />
      {erro && <div className="mb-3"><Alerta tipo="erro">{erro}</Alerta></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="O que aconteceu">
          <div className="grid gap-3">
            <Campo rotulo="Obra" obrigatorio erro={erros.obra_id}>{(i) => (
              <Selecao id={i} value={o.obra_id} disabled={!!id} onChange={(e) => set({ obra_id: e.target.value, rdo_id: null, os_id: null, atividade_id: null })}>
                <option value="">Selecione…</option>
                {obras.filter((x) => !x.arquivado_em || x.id === o.obra_id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
              </Selecao>)}</Campo>
            <Campo rotulo="Título" obrigatorio erro={erros.titulo}>{(i) => <Entrada id={i} maxLength={200} value={o.titulo} placeholder="Ex.: Escoramento cedendo no 2º pavimento" onChange={(e) => set({ titulo: e.target.value })} />}</Campo>
            <Campo rotulo="Descrição" obrigatorio erro={erros.descricao}>{(i) => <><AreaTexto id={i} rows={4} maxLength={10000} value={o.descricao} onChange={(e) => set({ descricao: e.target.value })} /><BotaoDitado aoTexto={(t) => setO((x) => (x ? { ...x, descricao: juntarTexto(x.descricao, t) } : x))} /></>}</Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Tipo">{(i) => <Selecao id={i} value={o.tipo} onChange={(e) => set({ tipo: e.target.value })}>{Object.entries(TIPOS_OCORRENCIA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>}</Campo>
              <Campo rotulo="Gravidade">{(i) => <Selecao id={i} value={o.gravidade} onChange={(e) => set({ gravidade: e.target.value as Ocorrencia['gravidade'] })}>{Object.entries(GRAVIDADES).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}</Selecao>}</Campo>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Data e hora" erro={erros.ocorrida_em}>{(i) => <Entrada id={i} type="datetime-local" value={paraLocal(o.ocorrida_em)} onChange={(e) => e.target.value && set({ ocorrida_em: new Date(e.target.value).toISOString() })} />}</Campo>
              <Campo rotulo="Local na obra">{(i) => <Entrada id={i} maxLength={200} value={o.local ?? ''} onChange={(e) => set({ local: e.target.value })} />}</Campo>
            </div>
            <Campo rotulo="Ação imediata tomada">{(i) => <AreaTexto id={i} rows={2} maxLength={5000} value={o.acao_imediata ?? ''} onChange={(e) => set({ acao_imediata: e.target.value })} />}</Campo>
          </div>
        </Cartao>
        <div className="grid content-start gap-4">
          <Cartao titulo="Vínculos (opcional)">
            <div className="grid gap-3">
              <Campo rotulo="RDO">{(i) => <Selecao id={i} value={o.rdo_id ?? ''} onChange={(e) => set({ rdo_id: e.target.value || null })}><option value="">—</option>
                {rdos.filter((r) => !r.arquivado_em).sort((a, b) => b.data.localeCompare(a.data)).map((r) => <option key={r.id} value={r.id}>{rotuloRdo(r)} · {fmtData(r.data)}</option>)}</Selecao>}</Campo>
              <Campo rotulo="Ordem de serviço">{(i) => <Selecao id={i} value={o.os_id ?? ''} onChange={(e) => set({ os_id: e.target.value || null })}><option value="">—</option>
                {ordens.filter((x) => !x.arquivado_em).map((x) => <option key={x.id} value={x.id}>{rotuloOs(x)} · {x.titulo}</option>)}</Selecao>}</Campo>
              <Campo rotulo="Atividade">{(i) => <Selecao id={i} value={o.atividade_id ?? ''} onChange={(e) => set({ atividade_id: e.target.value || null })}><option value="">—</option>
                {atividades.filter((x) => !x.arquivado_em).map((x) => <option key={x.id} value={x.id}>{rotuloAtividade(x)} · {x.titulo}</option>)}</Selecao>}</Campo>
            </div>
          </Cartao>
          {tratar && <Cartao titulo="Tratativa">
            <div className="grid gap-3">
              <div className="grid grid-cols-2 gap-3">
                <Campo rotulo="Responsável">{(i) => <Selecao id={i} value={o.responsavel_id ?? ''} onChange={(e) => set({ responsavel_id: e.target.value || null })}><option value="">—</option>
                  {pessoas.filter((p) => p.ativo).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</Selecao>}</Campo>
                <Campo rotulo="Prazo">{(i) => <Entrada id={i} type="date" value={o.prazo_tratativa ?? ''} onChange={(e) => set({ prazo_tratativa: e.target.value || null })} />}</Campo>
              </div>
              <Campo rotulo="Causa">{(i) => <AreaTexto id={i} rows={2} maxLength={5000} value={o.causa ?? ''} onChange={(e) => set({ causa: e.target.value })} />}</Campo>
              <Campo rotulo="Ação corretiva" ajuda="Obrigatória para marcar como resolvida.">{(i) => <AreaTexto id={i} rows={2} maxLength={5000} value={o.acao_corretiva ?? ''} onChange={(e) => set({ acao_corretiva: e.target.value })} />}</Campo>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={o.visivel_cliente} onChange={(e) => set({ visivel_cliente: e.target.checked })} />
                <span>Visível para o cliente <span className="block text-xs text-suave">Usuários do cliente só veem ocorrências marcadas aqui.</span></span></label>
            </div>
          </Cartao>}
        </div>
      </div>
      <div className="sticky bottom-16 z-20 -mx-3 mt-4 flex justify-end border-t border-borda bg-superficie/95 px-3 py-2 backdrop-blur md:bottom-0 md:mx-0 md:rounded-xl md:border">
        <Botao icone={<Save className="size-4" />} carregando={salvando} onClick={salvar}>{id ? 'Salvar alterações' : 'Registrar'}</Botao>
      </div>
    </div>
  )
}

export function OcorrenciaDetalhe() {
  const { id } = useParams()
  const nav = useNavigate()
  const { db, motor, sincronizarAgora, pode, empresa, membro, session } = useAuth()
  const ctx = useContextoModulo('ocorrencias')
  const [acao, setAcao] = useState<Transicao<StatusOcorrencia> | null>(null)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [arquivar, setArquivar] = useState(false)
  const [historico, setHistorico] = useState(false)
  const o = useLiveQuery(() => (db && id ? db.ocorrencias.get(id).then((x) => x ?? null) : undefined) as Promise<Ocorrencia | null | undefined>, [db, id])
  const obra = useLiveQuery(() => (db && o ? db.obras.get(o.obra_id) : undefined), [db, o?.obra_id])
  const pessoas = useLiveQuery(() => (db && empresa ? db.diretorio.where('empresa_id').equals(empresa.id).toArray() : []), [db, empresa?.id])
  const vinculos = useLiveQuery(async () => (db && o ? {
    rdo: o.rdo_id ? await db.rdos.get(o.rdo_id) : undefined, os: o.os_id ? await db.os.get(o.os_id) : undefined,
    at: o.atividade_id ? await db.atividades.get(o.atividade_id) : undefined } : undefined), [db, o?.rdo_id, o?.os_id, o?.atividade_id])
  const nomes = useMemo(() => new Map((pessoas ?? []).map((p) => [p.id, p.nome])), [pessoas])

  if (o === undefined) return <Carregando />
  if (o === null) return <Vazio titulo="Ocorrência não encontrada" texto="Ela pode não estar sincronizada neste aparelho ou você não tem acesso." acao={<Link to="/ocorrencias" className="text-destaque underline">Voltar</Link>} />
  const nome = (m?: string | null) => (m ? nomes.get(m) ?? '—' : '—')
  const ts = transicoesOcorrencia(o, ctx)
  const podeArquivar = ctx.podeArquivar && ['encerrada', 'cancelada'].includes(o.status) && !o.arquivado_em

  function abrir(t: Transicao<StatusOcorrencia>) {
    setErro(null); setMotivo('')
    if (t.para === 'resolvida') { const e = errosResolucao(o!); if (e.length) { setErro(`${e.join(' ')} Use "Editar" para registrar a tratativa.`); return } }
    if (t.exigeMotivo) { setAcao(t); return }
    aplicar(t, null)
  }
  async function aplicar(t: Transicao<StatusOcorrencia>, m: string | null) {
    if (!motor || !o) return
    const ev = { de: o.status, para: t.para, em: new Date().toISOString(), por: session?.user.id, membro: membro?.id, ...(m ? { motivo: m } : {}) }
    await motor.editar('ocorrencias', o as never, { ...o, status: t.para, motivo_status: m ?? o.motivo_status, historico: [...o.historico, ev] } as never, { novoItem: true })
    setAcao(null); sincronizarAgora()
  }
  async function confirmarArquivo() {
    if (!motor || !o) return
    if (motivo.trim().length < 5) { setErro('Informe a justificativa (mínimo 5 caracteres).'); return }
    await motor.editar('ocorrencias', o as never, { ...o, arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo.trim() } as never)
    setArquivar(false); sincronizarAgora(); nav(-1)
  }

  return (
    <div>
      <Cabecalho
        voltar={<Link to={obra ? `/obras/${obra.id}?aba=ocorrencias` : '/ocorrencias'} className="mb-1 inline-flex items-center gap-1 text-sm text-suave hover:text-texto"><ArrowLeft className="size-4" />{obra?.nome ?? 'Ocorrências'}</Link>}
        titulo={<><span className="text-suave">{rotuloOcorrencia(o)}</span> · {o.titulo}</>}
        subtitulo={<span className="flex flex-wrap items-center gap-2"><StatusOcorrenciaSelo s={o.status} /><Selo className={GRAVIDADES[o.gravidade].cor}>Gravidade {GRAVIDADES[o.gravidade].rotulo.toLowerCase()}</Selo>
          {o.visivel_cliente && <Selo className="bg-superficie-2 text-suave"><Eye className="mr-1 inline size-3" />Visível ao cliente</Selo>}<SeloSync estado={o._sync} /></span>}
        acoes={podeEditarOcorrencia(o, ctx) && <Botao variante="secundario" icone={<Pencil className="size-4" />} onClick={() => nav(`/ocorrencias/${o.id}/editar`)}>Editar</Botao>} />
      {o._sync === 'falha' && <div className="mb-3"><Alerta tipo="erro"><p className="font-semibold">Não foi possível sincronizar: {o._erro}</p>
        <div className="mt-2 flex flex-wrap gap-2"><Botao variante="secundario" onClick={() => sincronizarAgora()}>Tentar novamente</Botao>
          <Botao variante="secundario" onClick={() => { if (confirm('Descartar as alterações desta ocorrência que não foram aceitas pelo servidor?')) motor?.descartar('ocorrencias', o.id) }}>Descartar alterações locais</Botao></div></Alerta></div>}
      {o._sync === 'conflito' && <div className="mb-3"><Alerta tipo="aviso"><p className="flex items-center gap-1 font-semibold"><GitMerge className="size-4" />Esta ocorrência foi alterada por outra pessoa.</p>
        <div className="mt-2 flex flex-wrap gap-2"><Botao variante="secundario" onClick={async () => { await motor?.resolverConflito('ocorrencias', o.id, 'minha'); sincronizarAgora() }}>Manter minhas alterações</Botao>
          <Botao variante="secundario" onClick={() => motor?.resolverConflito('ocorrencias', o.id, 'servidor')}>Usar a versão do servidor</Botao></div></Alerta></div>}
      {o.arquivado_em && <div className="mb-3"><Alerta tipo="info">Arquivada em {fmtData(o.arquivado_em)}. Motivo: {o.motivo_arquivamento}</Alerta></div>}
      {erro && !acao && !arquivar && <div className="mb-3"><Alerta tipo="erro">{erro}</Alerta></div>}
      {(ts.length > 0 || podeArquivar) && (
        <div className="mb-4 flex flex-wrap gap-2 rounded-xl border border-borda bg-superficie p-3">
          {ts.map((t) => <Botao key={t.para + t.rotulo} variante={t.principal ? 'primario' : t.perigo ? 'perigo' : 'secundario'} onClick={() => abrir(t)}>{t.rotulo}</Botao>)}
          {podeArquivar && <Botao variante="fantasma" icone={<Archive className="size-4" />} onClick={() => { setArquivar(true); setMotivo(''); setErro(null) }}>Arquivar</Botao>}
        </div>)}
      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Ocorrência">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-suave">Tipo</dt><dd className="font-medium">{TIPOS_OCORRENCIA[o.tipo] ?? o.tipo}</dd></div>
            <div><dt className="text-suave">Data e hora</dt><dd className="font-medium">{dataHora(o.ocorrida_em)}</dd></div>
            <div><dt className="text-suave">Local</dt><dd className="font-medium">{o.local ?? '—'}</dd></div>
            <div><dt className="text-suave">Registro</dt><dd className="font-medium">{o.latitude != null ? <a className="inline-flex items-center gap-1 text-destaque underline" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${o.latitude},${o.longitude}`}><MapPin className="size-3" />ver no mapa</a> : '—'}</dd></div>
          </dl>
          <p className="mt-3 whitespace-pre-wrap border-t border-borda pt-3 text-sm">{o.descricao}</p>
          {o.acao_imediata && <p className="mt-2 text-sm"><span className="text-suave">Ação imediata: </span>{o.acao_imediata}</p>}
          {vinculos && (vinculos.rdo || vinculos.os || vinculos.at) && <p className="mt-3 flex flex-wrap gap-3 border-t border-borda pt-3 text-sm">
            {vinculos.rdo && <Link className="text-destaque underline" to={`/rdos/${vinculos.rdo.id}`}>{rotuloRdo(vinculos.rdo)}</Link>}
            {vinculos.os && <Link className="text-destaque underline" to={`/os/${vinculos.os.id}`}>{rotuloOs(vinculos.os)}</Link>}
            {vinculos.at && <Link className="text-destaque underline" to={`/atividades/${vinculos.at.id}`}>{rotuloAtividade(vinculos.at)}</Link>}</p>}
        </Cartao>
        <Cartao titulo="Tratativa">
          <dl className="grid gap-3 text-sm">
            <div className="grid grid-cols-2 gap-3"><div><dt className="text-suave">Responsável</dt><dd className="font-medium">{nome(o.responsavel_id)}</dd></div>
              <div><dt className="text-suave">Prazo</dt><dd className={`font-medium ${atrasadaOcorrencia(o, hojeISO()) ? 'text-rose-600' : ''}`}>{fmtData(o.prazo_tratativa)}</dd></div></div>
            <div><dt className="text-suave">Causa</dt><dd className="whitespace-pre-wrap">{o.causa || '—'}</dd></div>
            <div><dt className="text-suave">Ação corretiva</dt><dd className="whitespace-pre-wrap">{o.acao_corretiva || '—'}</dd></div>
            {o.resolvida_em && <div><dt className="text-suave">Resolvida em</dt><dd>{dataHora(o.resolvida_em)}</dd></div>}
            {o.encerrada_em && <div><dt className="text-suave">Encerrada em</dt><dd>{dataHora(o.encerrada_em)}</dd></div>}
          </dl>
        </Cartao>
        <div className="lg:col-span-2"><FotosEntidade entidade="ocorrencia" registro={o} comEtapa
          podeEditar={!o.arquivado_em && !['encerrada', 'cancelada'].includes(o.status) && ctx.tipoPerfil !== 'cliente' && (ctx.podeEditar || (ctx.podeCriar && ehAutor(o, session?.user.id ?? null)))} /></div>
        <Cartao titulo="Histórico" className="lg:col-span-2">
          <LinhaDoTempo eventos={o.historico} rotulo={(s) => STATUS_OCORRENCIA[s as StatusOcorrencia]?.rotulo ?? s} nome={(m) => nome(m)} />
        </Cartao>
        {pode('auditoria') && <div className="lg:col-span-2">
          {historico ? <HistoricoAuditoria tabela={['ocorrencias']} registro={o.id} /> : <Botao variante="fantasma" onClick={() => setHistorico(true)}>Ver histórico de alterações</Botao>}
        </div>}
      </div>
      <Modal aberto={!!acao} aoFechar={() => setAcao(null)} titulo={acao?.rotulo ?? ''}
        rodape={<><Botao variante="secundario" onClick={() => setAcao(null)}>Voltar</Botao><Botao variante={acao?.perigo ? 'perigo' : 'primario'} onClick={() => { if (motivo.trim().length < 5) setErro('Informe o motivo (mínimo 5 caracteres).'); else if (acao) aplicar(acao, motivo.trim()) }}>Confirmar</Botao></>}>
        {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
        <Campo rotulo="Motivo" obrigatorio>{(i) => <AreaTexto id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
      </Modal>
      <Modal aberto={arquivar} aoFechar={() => setArquivar(false)} titulo="Arquivar ocorrência"
        rodape={<><Botao variante="secundario" onClick={() => setArquivar(false)}>Cancelar</Botao><Botao onClick={confirmarArquivo}>Arquivar</Botao></>}>
        <p className="mb-3 text-sm">A ocorrência não é excluída: sai das listas e fica no histórico com a justificativa.</p>
        {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
        <Campo rotulo="Justificativa" obrigatorio>{(i) => <AreaTexto id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
      </Modal>
    </div>
  )
}
