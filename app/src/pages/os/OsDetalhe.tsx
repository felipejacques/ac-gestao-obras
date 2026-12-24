import { BotaoDitado } from '../../components/Ditado'
import { juntarTexto } from '../../lib/ditado'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, ArrowLeft, CheckSquare, Clock, FileDown, GitMerge, MapPin, Pause, Pencil, Play, Square, StopCircle } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fmtData, dataHora, hojeISO, numero } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { posicaoAtual } from '../../lib/imagem'
import {
  acoesOs, atrasadaOs, errosFinalizacao, formatarDuracao, minutosTrabalhados, podeExecutar, podePlanejar, podeRegistrarExecucao, rotuloOs, type AcaoOs,
} from '../../lib/os'
import { PRIORIDADES_OS, STATUS_OS, TIPOS_OS, type MaterialOs, type OrdemServico } from '../../lib/types'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Carregando, Cartao, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { AssinaturasEntidade, FotosEntidade, fotosParaPdf } from '../../components/Anexos'
import { HistoricoAuditoria } from '../Auditoria'
import { Linhas } from '../rdo/RdoForm'
import { StatusOsSelo } from './OsLista'
import { useContextoOs } from './OsForm'

const EVENTO: Record<string, string> = {
  iniciar: 'Iniciada', pausar: 'Pausada', retomar: 'Retomada', finalizar: 'Finalizada', reabrir: 'Reaberta', aprovar: 'Aprovada', cancelar: 'Cancelada',
}
const ICONE: Record<string, typeof Play> = { iniciar: Play, retomar: Play, reabrir: Play, pausar: Pause, finalizar: StopCircle }

function Cronometro({ os }: { os: OrdemServico }) {
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    if (os.status !== 'em_execucao') return
    const t = setInterval(() => setAgora(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [os.status])
  return <span className="tabular-nums">{formatarDuracao(minutosTrabalhados(os, agora))}</span>
}

/** Registro de execução em campo: checklist, materiais, relato e pendências */
function Execucao({ os, pode }: { os: OrdemServico; pode: boolean }) {
  const { motor, sincronizarAgora } = useAuth()
  const [materiais, setMateriais] = useState<MaterialOs[]>(os.materiais)
  const [relato, setRelato] = useState(os.relato_execucao ?? '')
  const [pendencias, setPendencias] = useState(os.pendencias ?? '')
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'sucesso'; texto: string } | null>(null)
  useEffect(() => { setMateriais(os.materiais); setRelato(os.relato_execucao ?? ''); setPendencias(os.pendencias ?? '') }, [os.id, os.versao]) // eslint-disable-line
  const alterado = JSON.stringify(materiais) !== JSON.stringify(os.materiais) || relato !== (os.relato_execucao ?? '') || pendencias !== (os.pendencias ?? '')

  async function marcar(itemId: string, feito: boolean) {
    if (!motor || !pode) return
    await motor.editar('os', os as never, { ...os, checklist: os.checklist.map((i) => (i.id === itemId ? { ...i, feito } : i)) } as never)
    sincronizarAgora()
  }
  async function salvar() {
    if (!motor) return
    const invalido = materiais.find((m) => !m.descricao.trim() || !(m.quantidade >= 0))
    if (invalido) { setMsg({ tipo: 'erro', texto: 'Materiais: informe descrição e quantidade em todas as linhas.' }); return }
    await motor.editar('os', os as never, { ...os, materiais, relato_execucao: relato.trim() || null, pendencias: pendencias.trim() || null } as never)
    setMsg({ tipo: 'sucesso', texto: 'Registro salvo no aparelho.' }); sincronizarAgora()
  }

  const feitos = os.checklist.filter((i) => i.feito).length
  return (
    <>
      <Cartao titulo={`Checklist${os.checklist.length ? ` (${feitos}/${os.checklist.length})` : ''}`}>
        {os.checklist.length === 0 ? <p className="text-sm text-suave">Esta OS não tem checklist.</p> : (
          <ul className="grid gap-1">
            {os.checklist.map((i) => (
              <li key={i.id}>
                <button type="button" disabled={!pode} onClick={() => marcar(i.id, !i.feito)} aria-pressed={i.feito}
                  className="flex min-h-12 w-full items-center gap-3 rounded-lg border border-borda px-3 text-left text-sm disabled:cursor-default enabled:hover:border-primaria">
                  {i.feito ? <CheckSquare className="size-5 shrink-0 text-emerald-600" /> : <Square className="size-5 shrink-0 text-suave" />}
                  <span className={i.feito ? 'text-suave line-through' : ''}>{i.item}</span>
                </button>
              </li>))}
          </ul>)}
        {!pode && os.status === 'aberta' && os.checklist.length > 0 && <p className="mt-2 text-xs text-suave">Os itens são marcados depois de iniciar a execução.</p>}
      </Cartao>
      <Cartao titulo="Registro da execução">
        {msg && <div className="mb-2"><Alerta tipo={msg.tipo}>{msg.texto}</Alerta></div>}
        {pode ? (
          <div className="grid gap-3">
            <Campo rotulo="O que foi executado" ajuda="Obrigatório para finalizar.">{(i) => <><AreaTexto id={i} rows={4} maxLength={10000} value={relato} onChange={(e) => { setRelato(e.target.value); setMsg(null) }} /><BotaoDitado aoTexto={(t) => setRelato((x) => juntarTexto(x, t))} /></>}</Campo>
            <Campo rotulo="Pendências" ajuda="Obrigatório se algum item do checklist não foi concluído.">{(i) => <AreaTexto id={i} rows={2} maxLength={5000} value={pendencias} onChange={(e) => { setPendencias(e.target.value); setMsg(null) }} />}</Campo>
            <div>
              <p className="rotulo">Materiais utilizados</p>
              <Linhas<MaterialOs> itens={materiais} aoMudar={(l) => { setMateriais(l); setMsg(null) }} vazio="Nenhum material registrado." rotuloAdicionar="Adicionar material"
                novo={() => ({ id: crypto.randomUUID(), descricao: '', quantidade: 1, unidade: 'un' })}
                render={(m, s, n) => (
                  <div className="grid grid-cols-4 gap-2">
                    <Entrada className="col-span-2" aria-label={`Material ${n + 1}`} value={m.descricao} onChange={(e) => s({ descricao: e.target.value })} />
                    <Entrada type="number" inputMode="decimal" min={0} step="any" aria-label={`Quantidade ${n + 1}`} value={m.quantidade} onChange={(e) => s({ quantidade: Number(e.target.value) })} />
                    <Selecao aria-label={`Unidade ${n + 1}`} value={m.unidade} onChange={(e) => s({ unidade: e.target.value })}>{['un', 'm', 'm²', 'm³', 'kg', 'L', 'pç', 'cx', 'sc', 'vb'].map((u) => <option key={u}>{u}</option>)}</Selecao>
                  </div>)} />
            </div>
            <div><Botao variante="secundario" disabled={!alterado} onClick={salvar}>Salvar registro</Botao></div>
          </div>
        ) : (
          <dl className="grid gap-3 text-sm">
            <div><dt className="text-suave">O que foi executado</dt><dd className="whitespace-pre-wrap">{os.relato_execucao || '—'}</dd></div>
            {os.pendencias && <div><dt className="text-suave">Pendências</dt><dd className="whitespace-pre-wrap">{os.pendencias}</dd></div>}
            <div><dt className="text-suave">Materiais utilizados</dt><dd>{os.materiais.length ? <ul className="list-disc pl-5">{os.materiais.map((m) => <li key={m.id}>{m.descricao}: {numero(m.quantidade)} {m.unidade}</li>)}</ul> : '—'}</dd></div>
          </dl>
        )}
      </Cartao>
    </>
  )
}

export function OsDetalhe() {
  const { id } = useParams()
  const nav = useNavigate()
  const { db, motor, sincronizarAgora, online, pode, empresa, logoUrl, membro } = useAuth()
  const ctx = useContextoOs()
  const [acao, setAcao] = useState<AcaoOs | null>(null)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [arquivar, setArquivar] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [historico, setHistorico] = useState(false)

  const os = useLiveQuery(() => (db && id ? db.os.get(id).then((x) => x ?? null) : undefined) as Promise<OrdemServico | null | undefined>, [db, id])
  const obra = useLiveQuery(() => (db && os ? db.obras.get(os.obra_id) : undefined), [db, os?.obra_id])
  const assinaturas = useLiveQuery(() => (db && id ? db.assinaturas.where('entidade_id').equals(id).toArray() : []), [db, id]) ?? []
  const pessoas = useLiveQuery(() => (db && empresa ? db.diretorio.where('empresa_id').equals(empresa.id).toArray() : []), [db, empresa?.id])
  const nomes = useMemo(() => new Map((pessoas ?? []).map((p) => [p.id, p.nome])), [pessoas])

  if (os === undefined) return <Carregando />
  if (os === null) return <Vazio titulo="OS não encontrada" texto="Ela pode não estar sincronizada neste aparelho ou você não tem acesso." acao={<Link to="/os" className="text-destaque underline">Voltar</Link>} />

  const acoes = acoesOs(os, ctx, assinaturas.length)
  const registrar = podeRegistrarExecucao(os, ctx)
  const fotosEditaveis = !os.arquivado_em && ['aberta', 'em_execucao', 'pausada'].includes(os.status) && podeExecutar(os, ctx)
  const atrasada = atrasadaOs(os, hojeISO())
  // usuário que é do cliente: nomes internos não são carregados; mostra o que houver
  const nome = (mid: string | null) => (mid ? nomes.get(mid) ?? '—' : '—')

  function abrirAcao(a: AcaoOs) {
    setErro(null); setMotivo('')
    if (a.evento === 'finalizar') {
      const e = errosFinalizacao(os!)
      if (e.length) { setErro(e.join(' ')); return }
    }
    setAcao(a)
  }
  async function confirmar() {
    if (!motor || !acao || !os) return
    if (acao.exigeMotivo && motivo.trim().length < 5) { setErro('Informe o motivo (mínimo 5 caracteres).'); return }
    setEnviando(true)
    try {
      const pos = await posicaoAtual(5000)
      const evento = { em: new Date().toISOString(), ...(pos ? { latitude: Number(pos.coords.latitude.toFixed(6)), longitude: Number(pos.coords.longitude.toFixed(6)) } : {}) }
      // aparece de imediato no aparelho; o servidor grava o evento oficial ao sincronizar
      const previsto = { evento: acao.evento, em: evento.em, ...(acao.exigeMotivo ? { motivo: motivo.trim() } : {}) }
      await motor.editar('os', os as never, {
        ...os, status: acao.para, motivo_status: acao.exigeMotivo ? motivo.trim() : os.motivo_status, evento_dispositivo: evento,
        execucao: [...os.execucao, previsto],
      } as never, { novoItem: true })
      setAcao(null); sincronizarAgora()
    } catch (e) { setErro(mensagemErro(e)) } finally { setEnviando(false) }
  }
  async function confirmarArquivo() {
    if (!motor || !os) return
    if (motivo.trim().length < 5) { setErro('Informe a justificativa (mínimo 5 caracteres).'); return }
    await motor.editar('os', os as never, { ...os, arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo.trim() } as never)
    setArquivar(false); sincronizarAgora(); nav(-1)
  }
  async function baixarPdf() {
    if (!db || !os) return
    setGerando(true); setErro(null)
    try {
      const [{ gerarPdfOs }, { baixarArquivo }] = await Promise.all([import('../../lib/pdfOs'), import('../../lib/baixar')])
      const fotos = await fotosParaPdf(db, os.id, online)
      const blob = await gerarPdfOs({ os, obra, empresa, logo: logoUrl, fotos, assinaturas, nomes, geradoPor: membro?.nome ?? '' })
      fotos.forEach((f) => f.url && URL.revokeObjectURL(f.url))
      await baixarArquivo(blob, `OS-${obra?.codigo ?? 'obra'}-n${os.numero ?? 'nova'}.pdf`)
    } catch (e) { setErro(`Não foi possível gerar o PDF: ${mensagemErro(e)}`) } finally { setGerando(false) }
  }

  return (
    <div>
      <Cabecalho
        voltar={<Link to={obra ? `/obras/${obra.id}?aba=os` : '/os'} className="mb-1 inline-flex items-center gap-1 text-sm text-suave hover:text-texto"><ArrowLeft className="size-4" />{obra?.nome ?? 'Ordens de serviço'}</Link>}
        titulo={<><span className="text-suave">{rotuloOs(os)}</span> · {os.titulo}</>}
        subtitulo={<span className="flex flex-wrap items-center gap-2"><StatusOsSelo s={os.status} /><Selo className={PRIORIDADES_OS[os.prioridade].cor}>{PRIORIDADES_OS[os.prioridade].rotulo}</Selo><SeloSync estado={os._sync} />
          {atrasada && <Selo className="bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200">Prazo vencido</Selo>}</span>}
        acoes={<>
          {pode('os', 'exportar') && <Botao variante="secundario" icone={<FileDown className="size-4" />} carregando={gerando} onClick={baixarPdf}>PDF</Botao>}
          {podePlanejar(os, ctx) && <Botao variante="secundario" icone={<Pencil className="size-4" />} onClick={() => nav(`/os/${os.id}/editar`)}>Editar</Botao>}
        </>} />

      {os._sync === 'falha' && <div className="mb-3"><Alerta tipo="erro">
        <p className="font-semibold">Não foi possível sincronizar: {os._erro}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Botao variante="secundario" onClick={() => sincronizarAgora()}>Tentar novamente</Botao>
          <Botao variante="secundario" onClick={() => { if (confirm('Descartar as alterações desta OS que não foram aceitas pelo servidor?')) motor?.descartar('os', os.id) }}>Descartar alterações locais</Botao>
        </div></Alerta></div>}
      {os._sync === 'conflito' && <div className="mb-3"><Alerta tipo="aviso">
        <p className="flex items-center gap-1 font-semibold"><GitMerge className="size-4" />Esta OS foi alterada por outra pessoa enquanto você registrava.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Botao variante="secundario" onClick={async () => { await motor?.resolverConflito('os', os.id, 'minha'); sincronizarAgora() }}>Manter minhas alterações</Botao>
          <Botao variante="secundario" onClick={() => motor?.resolverConflito('os', os.id, 'servidor')}>Usar a versão do servidor</Botao>
        </div></Alerta></div>}
      {os.motivo_status && ['pausada', 'cancelada', 'em_execucao'].includes(os.status) && <div className="mb-3"><Alerta tipo="aviso"><strong>{os.status === 'em_execucao' ? 'Reaberta' : STATUS_OS[os.status].rotulo}:</strong> {os.motivo_status}</Alerta></div>}
      {os.arquivado_em && <div className="mb-3"><Alerta tipo="info">OS arquivada em {fmtData(os.arquivado_em)}. Motivo: {os.motivo_arquivamento}</Alerta></div>}
      {erro && !acao && !arquivar && <div className="mb-3"><Alerta tipo="erro">{erro}</Alerta></div>}

      {(acoes.length > 0 || (pode('os', 'arquivar') && ['aberta', 'cancelada'].includes(os.status) && !os.arquivado_em)) && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-borda bg-superficie p-3">
          {acoes.map((a) => {
            const Icone = ICONE[a.evento]
            return <Botao key={a.evento} className={a.principal ? 'min-h-14 px-6 text-base' : ''} variante={a.principal ? 'primario' : 'secundario'}
              icone={Icone ? <Icone className="size-5" /> : undefined} onClick={() => abrirAcao(a)}>{a.rotulo}</Botao>
          })}
          {pode('os', 'arquivar') && ['aberta', 'cancelada'].includes(os.status) && !os.arquivado_em &&
            <Botao variante="fantasma" icone={<Archive className="size-4" />} onClick={() => { setArquivar(true); setMotivo(''); setErro(null) }}>Arquivar</Botao>}
          {(os.status === 'em_execucao' || os.tempo_execucao_min > 0) && <span className="ml-auto inline-flex items-center gap-1 text-sm text-suave"><Clock className="size-4" />Tempo trabalhado: <strong className="text-texto"><Cronometro os={os} /></strong></span>}
        </div>)}

      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Serviço">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-suave">Tipo</dt><dd className="font-medium">{TIPOS_OS[os.tipo] ?? os.tipo}</dd></div>
            <div><dt className="text-suave">Local</dt><dd className="font-medium">{os.local ?? '—'}</dd></div>
            <div><dt className="text-suave">Responsável</dt><dd className="font-medium">{nome(os.responsavel_id)}</dd></div>
            <div><dt className="text-suave">Equipe</dt><dd className="font-medium">{os.equipe.length ? os.equipe.map(nome).join(', ') : '—'}</dd></div>
            <div><dt className="text-suave">Data prevista</dt><dd className="font-medium">{fmtData(os.data_prevista)}</dd></div>
            <div><dt className="text-suave">Prazo</dt><dd className={`font-medium ${atrasada ? 'text-rose-600' : ''}`}>{fmtData(os.prazo)}</dd></div>
            <div><dt className="text-suave">Início</dt><dd className="font-medium">{dataHora(os.iniciado_em)}</dd></div>
            <div><dt className="text-suave">Finalização</dt><dd className="font-medium">{dataHora(os.finalizado_em)}</dd></div>
          </dl>
          {os.descricao && <p className="mt-3 whitespace-pre-wrap border-t border-borda pt-3 text-sm">{os.descricao}</p>}
        </Cartao>
        <Cartao titulo="Histórico da execução">
          {os.execucao.length === 0 ? <p className="text-sm text-suave">A execução ainda não foi iniciada.</p> : (
            <ol className="grid gap-2 border-l-2 border-primaria/40 pl-4 text-sm">
              {os.execucao.map((e, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[1.4rem] top-1.5 size-2.5 rounded-full bg-primaria" />
                  <p><strong>{EVENTO[e.evento] ?? e.evento}</strong> · {dataHora(e.em)}{e.membro ? ` · ${nome(e.membro)}` : ''}{!e.registrado_em && <span className="text-suave"> (aguardando sincronização)</span>}</p>
                  {e.motivo && <p className="text-suave">{e.motivo}</p>}
                  {e.latitude != null && <a className="inline-flex items-center gap-1 text-xs text-destaque underline" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${e.latitude},${e.longitude}`}><MapPin className="size-3" />{e.latitude}, {e.longitude}</a>}
                </li>))}
            </ol>)}
        </Cartao>
        <Execucao os={os} pode={registrar} />
        <div className="lg:col-span-2"><FotosEntidade entidade="os" registro={os} podeEditar={fotosEditaveis} /></div>
        <div className="lg:col-span-2">
          <AssinaturasEntidade entidade="os" registro={os} assinaturas={assinaturas} descricao={`${rotuloOs(os)} (${os.titulo})`}
            podeAssinar={(j) => ctx.podeAssinar && !j && os.status === 'finalizada' && !os.arquivado_em}
            aviso={os.status === 'finalizada' ? 'A OS precisa de ao menos uma assinatura para ser aprovada.' : 'A assinatura fica disponível quando a OS for finalizada.'} />
        </div>
        {pode('auditoria') && <div className="lg:col-span-2">
          {historico ? <HistoricoAuditoria tabela={['ordens_servico']} registro={os.id} /> : <Botao variante="fantasma" onClick={() => setHistorico(true)}>Ver histórico de alterações</Botao>}
        </div>}
      </div>

      <Modal aberto={!!acao} aoFechar={() => setAcao(null)} titulo={acao?.rotulo ?? ''}
        rodape={<><Botao variante="secundario" onClick={() => setAcao(null)}>Voltar</Botao><Botao carregando={enviando} variante={acao?.perigo ? 'perigo' : 'primario'} onClick={confirmar}>Confirmar</Botao></>}>
        <p className="mb-3 text-sm">A OS passará para <strong>{acao ? STATUS_OS[acao.para].rotulo : ''}</strong>. O horário e a localização (se permitida) deste aparelho ficam registrados.
          {acao?.evento === 'finalizar' && ' Depois de finalizada, a execução não pode mais ser alterada.'}</p>
        {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
        {acao?.exigeMotivo && <Campo rotulo="Motivo" obrigatorio>{(i) => <AreaTexto id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>}
      </Modal>
      <Modal aberto={arquivar} aoFechar={() => setArquivar(false)} titulo="Arquivar OS"
        rodape={<><Botao variante="secundario" onClick={() => setArquivar(false)}>Cancelar</Botao><Botao onClick={confirmarArquivo}>Arquivar</Botao></>}>
        <p className="mb-3 text-sm">A OS não é excluída: sai das listas e fica no histórico com a justificativa.</p>
        {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
        <Campo rotulo="Justificativa" obrigatorio>{(i) => <AreaTexto id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
      </Modal>
    </div>
  )
}
