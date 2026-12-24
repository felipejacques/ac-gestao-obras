import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import clsx from 'clsx'
import { AlertTriangle, CheckCircle2, CloudOff, GitMerge, HardDrive, RefreshCw, RotateCcw, Trash2, UploadCloud, Wifi } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import type { BancoLocal, ItemFila, TabelaLocal } from '../offline/db'
import {
  definirSomenteWifi, deveAdiarMidia, limparCache, pedirPersistencia, preferenciaSomenteWifi, resumoBlobs, situacaoArmazenamento, tamanhoLegivel, tipoConexao,
} from '../offline/armazenamento'
import { dataHora } from '../lib/format'
import { rotuloOs } from '../lib/os'
import { rotuloRdo } from '../lib/rdo'
import { rotuloAtividade, rotuloOcorrencia } from '../lib/campo'
import { Alerta, Botao, Cabecalho, Cartao, Modal, Vazio } from '../components/ui'

const TIPOS: Record<TabelaLocal, string> = {
  obras: 'Obra', clientes: 'Cliente', financeiro: 'Dados financeiros da obra', rdos: 'Diário de obra (RDO)', arquivos: 'Foto ou arquivo',
  assinaturas: 'Assinatura', os: 'Ordem de serviço', atividades: 'Atividade', ocorrencias: 'Ocorrência', documentos: 'Documento', cronograma: 'Item do cronograma',
  colaboradores: 'Colaborador', equipes: 'Equipe', jornadas: 'Apontamento de jornada', eventos: 'Evento do calendário',
  fornecedores: 'Fornecedor', equipamentos: 'Equipamento', eventosEquipamento: 'Evento de equipamento', materiais: 'Material', movimentos: 'Movimento de estoque', solicitacoes: 'Solicitação', pedidos: 'Pedido de compra',
  contratoItens: 'Item da planilha contratual', medicoes: 'Medição', medicaoItens: 'Quantidade medida', lancamentos: 'Lançamento financeiro',
  dds: 'DDS', aprs: 'APR', pts: 'Permissão de trabalho', epis: 'Entrega de EPI', inspecoes: 'Inspeção de qualidade',
  formModelos: 'Modelo de formulário', formRespostas: 'Formulário preenchido', notificacoes: 'Leitura de notificação',
}

const ROTA_ENTIDADE: Record<string, string> = { rdo: '/rdos/', os: '/os/', atividade: '/atividades/', ocorrencia: '/ocorrencias/', obra: '/obras/' }

export interface GrupoEnvio {
  chave: string
  tabela: TabelaLocal
  registroId: string
  titulo: string
  detalhe: string
  rota: string | null
  itens: ItemFila[]
  estado: 'pendente' | 'falha' | 'conflito'
  erro: string | null
  bytes: number | null
  aguardaMidia: boolean
}

async function descrever(db: BancoLocal, t: TabelaLocal, id: string): Promise<Pick<GrupoEnvio, 'titulo' | 'detalhe' | 'rota' | 'bytes' | 'aguardaMidia'>> {
  const nomeObra = async (obraId: unknown) => (obraId ? (await db.obras.get(String(obraId)))?.nome ?? '' : '')
  switch (t) {
    case 'obras': { const o = await db.obras.get(id); return { titulo: o?.nome ?? 'Obra', detalhe: o?.codigo ?? '', rota: `/obras/${id}`, bytes: null, aguardaMidia: false } }
    case 'financeiro': { return { titulo: 'Valores da obra', detalhe: await nomeObra(id), rota: `/obras/${id}`, bytes: null, aguardaMidia: false } }
    case 'clientes': { const c = await db.clientes.get(id); return { titulo: c?.nome ?? 'Cliente', detalhe: '', rota: `/clientes/${id}`, bytes: null, aguardaMidia: false } }
    case 'rdos': { const r = await db.rdos.get(id); return { titulo: r ? `${rotuloRdo(r)} · ${r.data.split('-').reverse().join('/')}` : 'RDO', detalhe: await nomeObra(r?.obra_id), rota: `/rdos/${id}`, bytes: null, aguardaMidia: false } }
    case 'os': { const o = await db.os.get(id); return { titulo: o ? `${rotuloOs(o)} · ${o.titulo}` : 'OS', detalhe: await nomeObra(o?.obra_id), rota: `/os/${id}`, bytes: null, aguardaMidia: false } }
    case 'atividades': { const a = await db.atividades.get(id); return { titulo: a ? `${rotuloAtividade(a)} · ${a.titulo}` : 'Atividade', detalhe: await nomeObra(a?.obra_id), rota: `/atividades/${id}`, bytes: null, aguardaMidia: false } }
    case 'ocorrencias': { const o = await db.ocorrencias.get(id); return { titulo: o ? `${rotuloOcorrencia(o)} · ${o.titulo}` : 'Ocorrência', detalhe: await nomeObra(o?.obra_id), rota: `/ocorrencias/${id}`, bytes: null, aguardaMidia: false } }
    case 'documentos': { const d = await db.documentos.get(id); return { titulo: d?.titulo ?? 'Documento', detalhe: await nomeObra(d?.obra_id), rota: d ? `/documentos?obra=${d.obra_id}` : null, bytes: null, aguardaMidia: false } }
    case 'assinaturas': {
      const a = await db.assinaturas.get(id)
      const base = a ? ROTA_ENTIDADE[String(a.entidade)] : undefined
      return { titulo: a ? `Assinatura de ${a.nome}` : 'Assinatura', detalhe: await nomeObra(a?.obra_id), rota: base && a ? base + a.entidade_id : null, bytes: null, aguardaMidia: false }
    }
    case 'cronograma': { const c = await db.cronograma.get(id); return { titulo: c?.nome ?? 'Item do cronograma', detalhe: await nomeObra(c?.obra_id), rota: c ? `/planejamento?obra=${c.obra_id}` : null, bytes: null, aguardaMidia: false } }
    case 'colaboradores': { const c = await db.colaboradores.get(id); return { titulo: c?.nome ?? 'Colaborador', detalhe: c?.funcao ?? '', rota: '/equipes', bytes: null, aguardaMidia: false } }
    case 'equipes': { const e = await db.equipes.get(id); return { titulo: e?.nome ?? 'Equipe', detalhe: await nomeObra(e?.obra_id), rota: '/equipes?aba=equipes', bytes: null, aguardaMidia: false } }
    case 'jornadas': { const j = await db.jornadas.get(id); const c = j ? await db.colaboradores.get(j.colaborador_id) : undefined
      return { titulo: `${c?.nome ?? 'Colaborador'} · ${j ? j.data.split('-').reverse().join('/') : ''}`, detalhe: await nomeObra(j?.obra_id), rota: '/jornada', bytes: null, aguardaMidia: false } }
    case 'eventos': { const e = await db.eventos.get(id); return { titulo: e?.titulo ?? 'Evento', detalhe: await nomeObra(e?.obra_id), rota: '/calendario', bytes: null, aguardaMidia: false } }
    case 'fornecedores': { const f = await db.fornecedores.get(id); return { titulo: f?.nome ?? 'Fornecedor', detalhe: '', rota: '/fornecedores', bytes: null, aguardaMidia: false } }
    case 'equipamentos': { const e = await db.equipamentos.get(id); return { titulo: e?.nome ?? 'Equipamento', detalhe: e?.codigo ?? '', rota: '/equipamentos', bytes: null, aguardaMidia: false } }
    case 'eventosEquipamento': { const e = await db.eventosEquipamento.get(id); const q = e ? await db.equipamentos.get(e.equipamento_id) : undefined
      return { titulo: `${q?.nome ?? 'Equipamento'} · ${e ? e.data.split('-').reverse().join('/') : ''}`, detalhe: await nomeObra(e?.obra_id), rota: '/equipamentos', bytes: null, aguardaMidia: false } }
    case 'materiais': { const m = await db.materiais.get(id); return { titulo: m?.nome ?? 'Material', detalhe: m?.unidade ?? '', rota: '/estoque?aba=catalogo', bytes: null, aguardaMidia: false } }
    case 'movimentos': { const m = await db.movimentos.get(id); const mat = m ? await db.materiais.get(m.material_id) : undefined
      return { titulo: `${mat?.nome ?? 'Material'} · ${m ? `${String(m.quantidade).replace('.', ',')} ${mat?.unidade ?? ''}` : ''}`, detalhe: await nomeObra(m?.obra_id), rota: '/estoque', bytes: null, aguardaMidia: false } }
    case 'solicitacoes': { const s = await db.solicitacoes.get(id); return { titulo: s?.titulo ?? 'Solicitação', detalhe: await nomeObra(s?.obra_id), rota: '/solicitacoes', bytes: null, aguardaMidia: false } }
    case 'pedidos': { const p = await db.pedidos.get(id); return { titulo: p?.codigo ?? 'Pedido de compra (aguardando número)', detalhe: await nomeObra(p?.obra_id), rota: '/compras', bytes: null, aguardaMidia: false } }
    case 'contratoItens': { const c = await db.contratoItens.get(id); return { titulo: c?.descricao ?? 'Item', detalhe: await nomeObra(c?.obra_id), rota: '/medicoes?aba=planilha', bytes: null, aguardaMidia: false } }
    case 'medicoes': { const m = await db.medicoes.get(id); return { titulo: m?.numero ? `Medição ${m.numero}` : 'Medição (número ao sincronizar)', detalhe: await nomeObra(m?.obra_id), rota: '/medicoes', bytes: null, aguardaMidia: false } }
    case 'medicaoItens': { const m = await db.medicaoItens.get(id); const c = m ? await db.contratoItens.get(m.contrato_item_id) : undefined; return { titulo: c?.descricao ?? 'Quantidade medida', detalhe: await nomeObra(m?.obra_id), rota: '/medicoes', bytes: null, aguardaMidia: false } }
    case 'lancamentos': { const l = await db.lancamentos.get(id); return { titulo: l?.descricao ?? 'Lançamento', detalhe: await nomeObra(l?.obra_id), rota: '/financeiro', bytes: null, aguardaMidia: false } }
    case 'dds': { const r = await db.dds.get(id); return { titulo: r ? `DDS: ${r.tema}` : 'DDS', detalhe: await nomeObra(r?.obra_id), rota: '/seguranca?aba=dds', bytes: null, aguardaMidia: false } }
    case 'aprs': { const r = await db.aprs.get(id); return { titulo: r ? `APR: ${r.atividade}` : 'APR', detalhe: await nomeObra(r?.obra_id), rota: '/seguranca?aba=apr', bytes: null, aguardaMidia: false } }
    case 'pts': { const r = await db.pts.get(id); return { titulo: r ? `PT: ${r.atividade}` : 'Permissão de trabalho', detalhe: await nomeObra(r?.obra_id), rota: '/seguranca?aba=pt', bytes: null, aguardaMidia: false } }
    case 'epis': { const r = await db.epis.get(id); return { titulo: r ? `EPI: ${r.epi}` : 'Entrega de EPI', detalhe: await nomeObra(r?.obra_id), rota: '/seguranca?aba=epi', bytes: null, aguardaMidia: false } }
    case 'inspecoes': { const r = await db.inspecoes.get(id); return { titulo: r ? `Inspeção: ${r.servico}` : 'Inspeção', detalhe: await nomeObra(r?.obra_id), rota: '/qualidade', bytes: null, aguardaMidia: false } }
    case 'formModelos': { const r = await db.formModelos.get(id); return { titulo: r?.nome ?? 'Modelo de formulário', detalhe: '', rota: '/formularios?aba=modelos', bytes: null, aguardaMidia: false } }
    case 'formRespostas': { const r = await db.formRespostas.get(id); return { titulo: r?.modelo_nome ?? 'Formulário', detalhe: await nomeObra(r?.obra_id), rota: '/formularios', bytes: null, aguardaMidia: false } }
    case 'notificacoes': { const r = await db.notificacoes.get(id); return { titulo: r?.titulo ?? 'Notificação', detalhe: 'Marcada como lida', rota: '/notificacoes', bytes: null, aguardaMidia: false } }
    case 'arquivos': {
      const a = await db.arquivos.get(id)
      const b = await db.blobs.get(id)
      const tipo = a?.tipo === 'video' ? 'Vídeo' : a?.tipo === 'documento' ? 'Arquivo de documento' : 'Foto'
      const base = a ? ROTA_ENTIDADE[a.entidade] : undefined
      const rota = a ? (a.entidade === 'documento' ? `/documentos?obra=${a.obra_id}` : base ? base + a.entidade_id : null) : null
      return { titulo: `${tipo}${a?.legenda ? ` · ${a.legenda}` : a?.nome ? ` · ${a.nome}` : ''}`, detalhe: await nomeObra(a?.obra_id), rota,
        bytes: b && !b.enviado ? b.blob.size : null, aguardaMidia: Boolean(b && !b.enviado && a?.tipo !== 'documento') }
    }
  }
}

/** Agrupa a fila por registro, na ordem em que as alterações foram feitas. */
export async function gruposDaFila(db: BancoLocal): Promise<GrupoEnvio[]> {
  const itens = await db.fila.orderBy('seq').toArray()
  const mapa = new Map<string, ItemFila[]>()
  for (const i of itens) {
    const k = `${i.tabela}:${i.registro_id}`
    mapa.set(k, [...(mapa.get(k) ?? []), i])
  }
  const grupos: GrupoEnvio[] = []
  for (const [chave, lista] of mapa) {
    const { tabela, registro_id } = lista[0]
    const estado = lista.some((i) => i.estado === 'conflito') ? 'conflito' : lista.some((i) => i.estado === 'falha') ? 'falha' : 'pendente'
    const erro = lista.find((i) => i.erro)?.erro ?? null
    grupos.push({ chave, tabela, registroId: registro_id, itens: lista, estado, erro, ...(await descrever(db, tabela, registro_id)) })
  }
  return grupos
}

const ESTADO: Record<GrupoEnvio['estado'], { rotulo: string; cls: string; Icone: typeof CheckCircle2 }> = {
  pendente: { rotulo: 'Aguardando envio', cls: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100', Icone: UploadCloud },
  falha: { rotulo: 'Falha no envio', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-100', Icone: AlertTriangle },
  conflito: { rotulo: 'Conflito de informações', cls: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-100', Icone: GitMerge },
}

export function EnviosPagina() {
  const { db, motor, online, sincronizando, ultimaSync, sincronizarAgora } = useAuth()
  const grupos = useLiveQuery(() => (db ? gruposDaFila(db) : []), [db]) ?? []
  const blobs = useLiveQuery(() => (db ? resumoBlobs(db) : null), [db])
  const [armaz, setArmaz] = useState<Awaited<ReturnType<typeof situacaoArmazenamento>> | null>(null)
  const [somenteWifi, setSomenteWifi] = useState(preferenciaSomenteWifi)
  const [descartar, setDescartar] = useState<GrupoEnvio | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const rede = tipoConexao()
  const adiando = deveAdiarMidia()

  useEffect(() => { situacaoArmazenamento().then(setArmaz) }, [blobs?.bytesAguardando, blobs?.bytesEnviados])

  const pendentes = grupos.filter((g) => g.estado === 'pendente').length
  const falhas = grupos.filter((g) => g.estado === 'falha').length
  const conflitos = grupos.filter((g) => g.estado === 'conflito').length

  return (
    <div>
      <Cabecalho titulo="Envios pendentes" subtitulo="O que foi registrado neste aparelho e ainda não chegou ao servidor"
        acoes={<Botao onClick={() => sincronizarAgora()} disabled={!online} carregando={sincronizando} icone={<RefreshCw className="size-4" />}>Sincronizar agora</Botao>} />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Indicador rotulo="Conexão" valor={online ? (rede === 'movel' ? 'Rede móvel' : rede === 'wifi' ? 'Wi-Fi' : 'Online') : 'Sem conexão'} icone={online ? <Wifi className="size-5" /> : <CloudOff className="size-5" />} />
        <Indicador rotulo="Registros aguardando" valor={String(pendentes)} />
        <Indicador rotulo="Fotos e arquivos aguardando" valor={blobs ? `${blobs.aguardando} · ${tamanhoLegivel(blobs.bytesAguardando)}` : '—'} />
        <Indicador rotulo="Com problema" valor={String(falhas + conflitos)} destaque={falhas + conflitos > 0} />
      </div>
      <p className="mb-4 text-sm text-suave">Última sincronização: {dataHora(ultimaSync)}</p>

      {!online && <div className="mb-4"><Alerta tipo="aviso">Sem conexão. Continue trabalhando: tudo fica salvo neste aparelho e é enviado quando a internet voltar. Não saia da conta nem limpe os dados do navegador antes disso.</Alerta></div>}
      {adiando && (blobs?.aguardando ?? 0) > 0 && <div className="mb-4"><Alerta tipo="info">Rede móvel: {blobs?.aguardando} foto(s) ou vídeo(s) aguardam o Wi-Fi. Os demais registros continuam sendo enviados.</Alerta></div>}
      {aviso && <div className="mb-4"><Alerta tipo="sucesso">{aviso}</Alerta></div>}

      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <section aria-label="Fila de envio">
          {grupos.length === 0 ? (
            <Vazio icone={<CheckCircle2 className="size-8 text-emerald-600" />} titulo="Tudo enviado" texto="Não há nada aguardando envio neste aparelho." />
          ) : (
            <ul className="grid gap-2">
              {grupos.map((g) => {
                const e = ESTADO[g.estado]
                return (
                  <li key={g.chave} className="rounded-xl border border-borda bg-superficie p-3 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-suave">{TIPOS[g.tabela]}{g.detalhe ? ` · ${g.detalhe}` : ''}</p>
                        {g.rota ? <Link to={g.rota} className="font-semibold underline-offset-2 hover:underline">{g.titulo}</Link> : <p className="font-semibold">{g.titulo}</p>}
                        <p className="text-xs text-suave">
                          {g.itens.some((i) => i.op === 'insert') ? 'Criação' : 'Alteração'}{g.itens.length > 1 ? ` + ${g.itens.length - 1} alteração(ões)` : ''}
                          {' · '}registrado em {dataHora(g.itens[0].criado_em)}{g.bytes != null ? ` · ${tamanhoLegivel(g.bytes)}` : ''}
                        </p>
                      </div>
                      <span className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', e.cls)}><e.Icone className="size-3.5" />{g.estado === 'pendente' && g.aguardaMidia && adiando ? 'Aguardando Wi-Fi' : e.rotulo}</span>
                    </div>
                    {g.erro && g.estado !== 'pendente' && <p className="mt-2 rounded-lg bg-superficie-2 p-2 text-sm">{g.erro}</p>}
                    {g.estado === 'falha' && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Botao variante="secundario" icone={<RotateCcw className="size-4" />} onClick={async () => { await motor?.reenviar(g.tabela, g.registroId); sincronizarAgora() }}>Tentar novamente</Botao>
                        <Botao variante="secundario" icone={<Trash2 className="size-4" />} onClick={() => setDescartar(g)} disabled={!online}>Descartar alteração</Botao>
                      </div>
                    )}
                    {g.estado === 'conflito' && g.rota && <p className="mt-2 text-sm">Abra o registro para escolher entre a sua versão e a do servidor.</p>}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <aside className="grid content-start gap-4">
          <Cartao titulo="Fotos e vídeos">
            <label className="flex min-h-11 items-start gap-3">
              <input type="checkbox" className="mt-1 size-5" checked={somenteWifi} onChange={(ev) => { definirSomenteWifi(ev.target.checked); setSomenteWifi(ev.target.checked); if (!ev.target.checked) sincronizarAgora() }} />
              <span><span className="font-medium">Enviar fotos e vídeos somente no Wi-Fi</span>
                <span className="block text-sm text-suave">Os registros (RDO, OS, ocorrências) continuam indo pela rede móvel. Documentos não esperam o Wi-Fi.</span></span>
            </label>
            {somenteWifi && rede === 'desconhecido' && <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">Este navegador não informa o tipo de rede (comum no iPhone). Nele, as fotos são enviadas em qualquer conexão.</p>}
          </Cartao>
          <Cartao titulo={<span className="flex items-center gap-2"><HardDrive className="size-4" />Armazenamento neste aparelho</span>}>
            <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 text-sm">
              <dt className="text-suave">Usado pelo app</dt><dd>{tamanhoLegivel(armaz?.usado)}</dd>
              <dt className="text-suave">Disponível para o app</dt><dd>{armaz?.cota != null && armaz.usado != null ? tamanhoLegivel(armaz.cota - armaz.usado) : '—'}</dd>
              <dt className="text-suave">Cópias de fotos já enviadas</dt><dd>{blobs ? `${blobs.enviados} · ${tamanhoLegivel(blobs.bytesEnviados)}` : '—'}</dd>
              <dt className="text-suave">Proteção contra limpeza automática</dt><dd>{armaz?.persistente == null ? 'Não informado' : armaz.persistente ? 'Ativa' : 'Inativa'}</dd>
            </dl>
            {armaz?.persistente === false && (
              <Botao variante="secundario" className="mt-3 w-full" onClick={async () => { const ok = await pedirPersistencia(); setArmaz(await situacaoArmazenamento()); setAviso(ok ? 'Proteção ativada: o navegador não apagará os dados do app para liberar espaço.' : 'O navegador recusou a proteção. Envie as pendências assim que possível.') }}>Proteger dados do app</Botao>
            )}
            <Botao variante="secundario" className="mt-2 w-full" disabled={!blobs?.enviados}
              onClick={async () => { if (!db) return; const r = await limparCache(db, 0); setAviso(`${r.removidos} cópia(s) removida(s), ${tamanhoLegivel(r.bytes)} liberados. Elas voltam a ser baixadas quando abertas com internet.`) }}>
              Liberar espaço (cópias já enviadas)
            </Botao>
            <p className="mt-2 text-xs text-suave">Fotos e arquivos que ainda não foram enviados nunca são removidos.</p>
          </Cartao>
        </aside>
      </div>

      <Modal aberto={!!descartar} aoFechar={() => setDescartar(null)} titulo="Descartar alteração"
        rodape={<><Botao variante="secundario" onClick={() => setDescartar(null)}>Voltar</Botao>
          <Botao variante="perigo" onClick={async () => { if (descartar) await motor?.descartar(descartar.tabela, descartar.registroId); setDescartar(null) }}>Descartar</Botao></>}>
        {descartar && <>
          <p><strong>{descartar.titulo}</strong></p>
          <p className="mt-2 text-sm">O que foi feito neste aparelho e não chegou ao servidor será apagado {descartar.itens.some((i) => i.op === 'insert') ? '(o registro não existirá no servidor)' : 'e o registro volta para a versão do servidor'}. Isso não pode ser desfeito.</p>
          {descartar.erro && <p className="mt-2 rounded-lg bg-superficie-2 p-2 text-sm">Motivo da falha: {descartar.erro}</p>}
        </>}
      </Modal>
    </div>
  )
}

function Indicador({ rotulo, valor, icone, destaque }: { rotulo: string; valor: string; icone?: React.ReactNode; destaque?: boolean }) {
  return (
    <div className={clsx('rounded-xl border bg-superficie p-3 shadow-sm', destaque ? 'border-rose-400' : 'border-borda')}>
      <p className="text-xs text-suave">{rotulo}</p>
      <p className="mt-1 flex items-center gap-1.5 text-lg font-semibold">{icone}{valor}</p>
    </div>
  )
}
