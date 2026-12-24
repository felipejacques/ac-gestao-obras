import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Pencil, Archive, ArchiveRestore, MapPin, GitMerge, AlertTriangle } from 'lucide-react'
import { ImagemCapaObra, TrocarCapaObra } from '../../components/CapaObra'
import { useAuth } from '../../auth/AuthProvider'
import { data, moeda, percentual, numero } from '../../lib/format'
import { prazoObra, obraAtrasada } from '../../lib/obras'
import { STATUS_OBRA, type Obra } from '../../lib/types'
import { Abas, Alerta, AreaTexto, Botao, Cabecalho, Campo, Carregando, Cartao, Modal, SeloSync, Vazio } from '../../components/ui'
import { StatusObraSelo } from './ObrasLista'
import { HistoricoAuditoria } from '../Auditoria'
import { ListaRdos } from '../rdo/RdoLista'
import { ListaOs } from '../os/OsLista'
import { QuadroAtividades } from '../atividades/Atividades'
import { CronogramaObra } from '../planejamento/Cronograma'
import { ListaOcorrencias } from '../ocorrencias/Ocorrencias'
import { GaleriaObra } from '../galeria/Galeria'
import { DocumentosObra } from '../documentos/Documentos'
import { GraficosRdo } from '../../components/GraficosRdo'
import { Foto } from '../../components/Anexos'
import type { Arquivo, Rdo } from '../../lib/types'

type Aba = 'resumo' | 'cronograma' | 'rdos' | 'os' | 'atividades' | 'ocorrencias' | 'fotos' | 'documentos' | 'dados' | 'equipe' | 'historico'

function Linha({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,10rem)_1fr] gap-2 border-b border-borda/60 py-2 text-sm last:border-0">
      <dt className="text-suave">{rotulo}</dt><dd className="min-w-0 break-words">{valor ?? '—'}</dd>
    </div>
  )
}

function BarraSync({ obra }: { obra: Obra }) {
  const { motor, sincronizarAgora } = useAuth()
  if (obra._sync === 'conflito') {
    const srv = (obra._servidor ?? {}) as Record<string, unknown>
    return (
      <div className="mb-4"><Alerta tipo="aviso">
        <p className="flex items-center gap-1 font-semibold"><GitMerge className="size-4" />Conflito: esta obra foi alterada por outra pessoa enquanto você editava.</p>
        <p className="mt-1">Versão no servidor: <strong>{String(srv.nome ?? '')}</strong>, status {STATUS_OBRA[srv.status as keyof typeof STATUS_OBRA]?.rotulo ?? '—'}, {percentual(srv.percentual_conclusao as number)} — alterada em {data(String(srv.atualizado_em ?? ''))}.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Botao variante="secundario" onClick={async () => { await motor?.resolverConflito('obras', obra.id, 'minha'); sincronizarAgora() }}>Manter minhas alterações</Botao>
          <Botao variante="secundario" onClick={() => motor?.resolverConflito('obras', obra.id, 'servidor')}>Usar a versão do servidor</Botao>
        </div>
      </Alerta></div>
    )
  }
  if (obra._sync === 'falha') return (
    <div className="mb-4"><Alerta tipo="erro">
      <p className="font-semibold">Não foi possível sincronizar: {obra._erro}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Botao variante="secundario" onClick={() => sincronizarAgora()}>Tentar novamente</Botao>
        <Botao variante="secundario" onClick={() => { if (confirm('Descartar as alterações não enviadas desta obra?')) motor?.descartar('obras', obra.id) }}>Descartar alterações locais</Botao>
      </div>
    </Alerta></div>
  )
  return null
}

function PainelObra({ obraId, irPara }: { obraId: string; irPara: (a: Aba) => void }) {
  const { db, pode } = useAuth()
  const rdos = useLiveQuery(() => (db ? db.rdos.where('obra_id').equals(obraId).toArray() : []), [db, obraId]) as Rdo[] | undefined
  const arquivos = useLiveQuery(() => (db ? db.arquivos.where('obra_id').equals(obraId).toArray() : []), [db, obraId]) as Arquivo[] | undefined
  const ocorrencias = useLiveQuery(() => (db ? db.ocorrencias.where('obra_id').equals(obraId).toArray() : []), [db, obraId]) ?? []
  const documentos = useLiveQuery(() => (db ? db.documentos.where('obra_id').equals(obraId).toArray() : []), [db, obraId]) ?? []
  const nav = useNavigate()
  if (!rdos || !arquivos) return null
  const midias = arquivos.filter((a) => !a.arquivado_em && a.tipo !== 'documento' && a.entidade !== 'documento')
    .sort((a, b) => (b.capturado_em ?? '').localeCompare(a.capturado_em ?? ''))
  const fotos = midias.filter((a) => a.tipo === 'foto'), videos = midias.filter((a) => a.tipo === 'video')
  const validos = rdos.filter((r) => !r.substituido_por)
  const cont: { rotulo: string; n: number; aba: Aba | null }[] = [
    { rotulo: 'RDOs', n: validos.length, aba: pode('rdo') ? 'rdos' : null },
    { rotulo: 'Fotos', n: fotos.length, aba: pode('galeria') ? 'fotos' : null },
    { rotulo: 'Vídeos', n: videos.length, aba: pode('galeria') ? 'fotos' : null },
    { rotulo: 'Ocorrências', n: ocorrencias.filter((o: any) => !o.arquivado_em).length, aba: pode('ocorrencias') ? 'ocorrencias' : null },
    { rotulo: 'Documentos', n: documentos.filter((d: any) => !d.arquivado_em).length, aba: pode('documentos') ? 'documentos' : null },
  ]
  return (
    <>
      <Cartao titulo="Painel da obra" className="lg:col-span-3">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {cont.map((c) => (
            <button key={c.rotulo} type="button" disabled={!c.aba} onClick={() => c.aba && irPara(c.aba)}
              className="rounded-xl border border-borda bg-superficie-2 p-3 text-left enabled:hover:border-primaria disabled:cursor-default">
              <span className="block text-2xl font-bold tabular-nums">{c.n}</span><span className="text-xs text-suave">{c.rotulo}</span>
            </button>))}
        </div>
        {midias.length > 0 && <>
          <div className="mt-4 mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">Fotos e vídeos recentes</h3>
            {pode('galeria') && <button type="button" className="text-sm text-destaque hover:underline" onClick={() => irPara('fotos')}>Ver galeria</button>}</div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {midias.slice(0, 12).map((a) => <div key={a.id} className="w-24 shrink-0 sm:w-28">
              <Foto a={a} podeEditar={false} aoAbrir={() => (a.entidade === 'rdo' ? nav(`/rdos/${a.entidade_id}`) : irPara('fotos'))} /></div>)}
          </div></>}
      </Cartao>
      {pode('rdo') && <Cartao titulo="Indicadores de RDO" className="lg:col-span-3"><GraficosRdo rdos={rdos} /></Cartao>}
    </>
  )
}

export function ObraDetalhe() {
  const { id } = useParams()
  const { db, pode, motor, sincronizarAgora } = useAuth()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [aba, setAba] = useState<Aba>((params.get('aba') as Aba) || 'resumo')
  const [arquivar, setArquivar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)

  const obra = useLiveQuery(() => (db && id ? db.obras.get(id).then((o) => o ?? null) : undefined) as Promise<any>, [db, id])
  const fin = useLiveQuery(() => (db && id ? db.financeiro.get(id).then((f) => f ?? null) : undefined) as Promise<any>, [db, id])
  const pessoas = useLiveQuery(() => (db ? db.diretorio.toArray() : []), [db]) ?? []
  const nome = (mid: string | null) => (mid ? pessoas.find((p) => p.id === mid)?.nome ?? '—' : '—')

  if (obra === undefined) return <Carregando />
  if (obra === null) return <Vazio titulo="Obra não encontrada" texto="Ela pode não estar sincronizada neste dispositivo ou você não tem acesso." acao={<Link to="/obras" className="text-destaque underline">Voltar para obras</Link>} />

  const pz = prazoObra(obra)
  const atrasada = obraAtrasada(obra)
  const abas: { id: Aba; rotulo: string }[] = [
    { id: 'resumo', rotulo: 'Resumo' }, ...(pode('planejamento') ? [{ id: 'cronograma' as Aba, rotulo: 'Cronograma' }] : []), ...(pode('rdo') ? [{ id: 'rdos' as Aba, rotulo: 'Diário (RDO)' }] : []), ...(pode('os') ? [{ id: 'os' as Aba, rotulo: 'Ordens de serviço' }] : []),
    ...(pode('atividades') ? [{ id: 'atividades' as Aba, rotulo: 'Atividades' }] : []), ...(pode('ocorrencias') ? [{ id: 'ocorrencias' as Aba, rotulo: 'Ocorrências' }] : []),
    ...(pode('galeria') ? [{ id: 'fotos' as Aba, rotulo: 'Fotos' }] : []), ...(pode('documentos') ? [{ id: 'documentos' as Aba, rotulo: 'Documentos' }] : []), { id: 'dados', rotulo: 'Dados' },
    ...(pode('auditoria') ? [{ id: 'historico' as Aba, rotulo: 'Histórico' }] : []),
  ]

  async function confirmarArquivamento() {
    if (!motor || !obra) return
    if (!obra.arquivado_em && motivo.trim().length < 5) { setErro('Informe a justificativa (mínimo 5 caracteres).'); return }
    const novo = obra.arquivado_em
      ? { ...obra, arquivado_em: null, motivo_arquivamento: null }
      : { ...obra, arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo.trim() }
    await motor.editar('obras', obra as never, novo as never)
    setArquivar(false); setMotivo(''); setErro(null)
    sincronizarAgora()
  }

  return (
    <div>
      <Cabecalho
        voltar={<Link to="/obras" className="mb-1 inline-flex items-center gap-1 text-sm text-suave hover:text-texto"><ArrowLeft className="size-4" />Obras</Link>}
        titulo={obra.nome}
        subtitulo={<span className="flex flex-wrap items-center gap-2"><span className="font-mono">{obra.codigo ?? 'código gerado ao sincronizar'}</span> · {obra.cliente_nome} <StatusObraSelo o={obra} /> <SeloSync estado={obra._sync} /></span>}
        acoes={<>
          {pode('obras', 'arquivar') && <Botao variante="secundario" icone={obra.arquivado_em ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />} onClick={() => setArquivar(true)}>
            {obra.arquivado_em ? 'Desarquivar' : 'Arquivar'}</Botao>}
          {pode('obras', 'editar') && !obra.arquivado_em && <Botao icone={<Pencil className="size-4" />} onClick={() => nav(`/obras/${obra.id}/editar`)}>Editar</Botao>}
        </>} />
      <BarraSync obra={obra} />
      <div className="mb-4 overflow-hidden rounded-xl border border-borda bg-superficie">
        <ImagemCapaObra obra={obra} className="h-44 w-full sm:h-64" />
        {pode('obras', 'editar') && !obra.arquivado_em && <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <span className="text-sm text-suave">Foto de capa da obra (aparece no card da lista)</span><TrocarCapaObra obra={obra} /></div>}
      </div>
      {obra.arquivado_em && <div className="mb-4"><Alerta tipo="info">Obra arquivada em {data(obra.arquivado_em)}. Motivo: {obra.motivo_arquivamento}</Alerta></div>}

      <Abas abas={abas} ativa={aba} aoMudar={setAba} />
      <div className="mt-4">
        {aba === 'resumo' && (
          <div className="grid gap-4 lg:grid-cols-3">
            <PainelObra obraId={obra.id} irPara={setAba} />
            <Cartao titulo="Execução" className="lg:col-span-2">
              <div className="flex flex-wrap items-end gap-6">
                <div><p className="text-4xl font-bold">{percentual(obra.percentual_conclusao)}</p><p className="text-sm text-suave">realizado</p></div>
                {pz.previsto !== null && <div><p className="text-2xl font-semibold text-suave">{percentual(pz.previsto)}</p><p className="text-sm text-suave">previsto pelo prazo</p></div>}
                {atrasada && <p className="flex items-center gap-1 text-sm font-semibold text-rose-600"><AlertTriangle className="size-4" />Prazo de conclusão vencido</p>}
              </div>
              <div className="mt-4 h-3 overflow-hidden rounded-full bg-superficie-2 ring-1 ring-borda">
                <div className={`h-full ${atrasada ? 'bg-rose-500' : 'bg-primaria'}`} style={{ width: `${obra.percentual_conclusao}%` }} />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div><dt className="text-suave">Prazo contratual</dt><dd className="font-semibold">{pz.prazo !== null ? `${numero(pz.prazo)} dias` : '—'}</dd></div>
                <div><dt className="text-suave">Dias decorridos</dt><dd className="font-semibold">{pz.decorridos ?? '—'}</dd></div>
                <div><dt className="text-suave">Dias restantes</dt><dd className={`font-semibold ${pz.restantes !== null && pz.restantes < 0 ? 'text-rose-600' : ''}`}>{pz.restantes ?? '—'}</dd></div>
                <div><dt className="text-suave">Conclusão prevista</dt><dd className="font-semibold">{data(obra.data_conclusao_prevista)}</dd></div>
              </dl>
            </Cartao>
            {pode('financeiro') && (
              <Cartao titulo="Financeiro">
                <dl className="grid gap-2 text-sm">
                  <div className="flex justify-between"><dt className="text-suave">Valor contratado</dt><dd className="font-semibold">{moeda(fin?.valor_contratado)}</dd></div>
                  <div className="flex justify-between"><dt className="text-suave">Orçamento previsto</dt><dd className="font-semibold">{moeda(fin?.orcamento_previsto)}</dd></div>
                  <div className="flex justify-between"><dt className="text-suave">Margem prevista</dt><dd className="font-semibold">
                    {fin?.valor_contratado && fin?.orcamento_previsto ? percentual(100 * (fin.valor_contratado - fin.orcamento_previsto) / fin.valor_contratado) : '—'}</dd></div>
                </dl>
                <p className="mt-3 text-xs text-suave">Custos realizados, medições e fluxo de caixa ficam para a próxima versão.</p>
              </Cartao>
            )}
            <Cartao titulo="Responsáveis">
              <dl>
                <Linha rotulo="Responsável técnico" valor={obra.responsavel_tecnico} />
                <Linha rotulo="CREA/CAU" valor={obra.crea} />
                <Linha rotulo="ART/RRT" valor={obra.art_rrt} />
                <Linha rotulo="Gestor" valor={nome(obra.gestor_id)} />
                <Linha rotulo="Supervisor" valor={nome(obra.supervisor_id)} />
              </dl>
            </Cartao>
            <Cartao titulo="Local" className="lg:col-span-2">
              <p className="text-sm">{[obra.endereco, obra.cidade && `${obra.cidade}/${obra.estado ?? ''}`].filter(Boolean).join(' — ') || '—'}</p>
              {obra.latitude != null && obra.longitude != null && (
                <a className="mt-2 inline-flex items-center gap-1 text-sm text-destaque hover:underline" target="_blank" rel="noopener noreferrer"
                  href={`https://www.google.com/maps/search/?api=1&query=${obra.latitude},${obra.longitude}`}><MapPin className="size-4" />Abrir no mapa ({obra.latitude}, {obra.longitude})</a>
              )}
            </Cartao>
          </div>
        )}

        {aba === 'dados' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Cartao titulo="Identificação e contrato"><dl>
              <Linha rotulo="Código" valor={obra.codigo} /><Linha rotulo="Cliente" valor={pode('clientes') ? <Link className="text-destaque hover:underline" to={`/clientes/${obra.cliente_id}`}>{obra.cliente_nome}</Link> : obra.cliente_nome} />
              <Linha rotulo="Tipo de serviço" valor={obra.categoria_nome} /><Linha rotulo="Nº do contrato" valor={obra.numero_contrato} />
              <Linha rotulo="Nº do pedido" valor={obra.numero_pedido} /><Linha rotulo="Nº da proposta" valor={obra.numero_proposta} />
            </dl></Cartao>
            <Cartao titulo="Datas"><dl>
              <Linha rotulo="Início previsto" valor={data(obra.data_inicio_prevista)} /><Linha rotulo="Início real" valor={data(obra.data_inicio_real)} />
              <Linha rotulo="Conclusão prevista" valor={data(obra.data_conclusao_prevista)} /><Linha rotulo="Conclusão real" valor={data(obra.data_conclusao_real)} />
              <Linha rotulo="Cadastrada em" valor={data(obra.criado_em)} /><Linha rotulo="Última alteração" valor={data(obra.atualizado_em)} />
            </dl></Cartao>
            <Cartao titulo="Escopo" className="lg:col-span-2"><p className="whitespace-pre-wrap text-sm">{obra.escopo || '—'}</p>
              {obra.observacoes && <><h3 className="mt-4 text-sm font-semibold">Observações</h3><p className="whitespace-pre-wrap text-sm">{obra.observacoes}</p></>}</Cartao>
          </div>
        )}
        {aba === 'rdos' && <ListaRdos obraId={obra.id} compacta />}
        {aba === 'os' && <ListaOs obraId={obra.id} compacta />}
        {aba === 'atividades' && <QuadroAtividades obraId={obra.id} compacta />}
        {aba === 'cronograma' && <CronogramaObra obraId={obra.id} />}
        {aba === 'ocorrencias' && <ListaOcorrencias obraId={obra.id} compacta />}
        {aba === 'fotos' && <GaleriaObra obraId={obra.id} />}
        {aba === 'documentos' && <DocumentosObra obraId={obra.id} />}
        {aba === 'historico' && <HistoricoAuditoria tabela={['obras', 'obra_financeiro', 'obra_membros']} registro={obra.id} />}
      </div>

      <Modal aberto={arquivar} aoFechar={() => setArquivar(false)} titulo={obra.arquivado_em ? 'Desarquivar obra' : 'Arquivar obra'}
        rodape={<><Botao variante="secundario" onClick={() => setArquivar(false)}>Cancelar</Botao><Botao onClick={confirmarArquivamento}>{obra.arquivado_em ? 'Desarquivar' : 'Arquivar'}</Botao></>}>
        {obra.arquivado_em ? <p className="text-sm">A obra voltará a aparecer nas listas e indicadores.</p> : <>
          <p className="mb-3 text-sm">Registros não são excluídos. A obra sai das listas e indicadores, mas o histórico completo é preservado.</p>
          {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
          <Campo rotulo="Justificativa" obrigatorio>{(i) => <AreaTexto id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
        </>}
      </Modal>
    </div>
  )
}
