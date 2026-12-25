import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, ArrowLeft, CloudSun, FileDown, GitBranch, GitMerge, Pencil, Users } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { api, baixarConteudo } from '../../lib/api'
import { data as fmtData, numero } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import {
  acoesDeStatus, horasJornada, podeAssinarAgora, editarGeraRevisao, podeEditarConteudo, podeNovaRevisao, rotuloRdo,
  totaisMaoObra, type AcaoStatus,
  escolherCapa, horasDaLinha, horasEmHHMM,
} from '../../lib/rdo'
import { ROTULO_SITUACAO, STATUS_RDO, TEMPOS, type Arquivo, type PeriodoClima, type Rdo } from '../../lib/types'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Carregando, Cartao, Modal, Selo, SeloSync, Vazio } from '../../components/ui'
import { AssinaturasEntidade, FotosEntidade, useUrlArquivo } from '../../components/Anexos'
import { HistoricoAuditoria } from '../Auditoria'
import { StatusRdoSelo } from './RdoLista'
import { useContextoRdo } from './RdoForm'

/** Endereço para exibir um arquivo: cópia no aparelho ou download do servidor (que fica guardado para uso offline). */
function Periodo({ rotulo, p }: { rotulo: string; p?: PeriodoClima }) {
  return (
    <div className="rounded-lg bg-superficie-2 p-2 text-sm">
      <p className="text-xs text-suave">{rotulo}</p>
      <p className="font-medium">{p?.tempo ? TEMPOS[p.tempo] : 'Não informado'}</p>
      {p?.condicao && <p className={p.condicao === 'impraticavel' ? 'text-xs font-semibold text-rose-600' : 'text-xs text-emerald-700 dark:text-emerald-300'}>{p.condicao === 'praticavel' ? 'Praticável' : 'Impraticável'}</p>}
    </div>
  )
}

function Tabela({ cab, linhas, vazio }: { cab: string[]; linhas: ReactNode[][]; vazio: string }) {
  if (!linhas.length) return <p className="text-sm text-suave">{vazio}</p>
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full min-w-[32rem] text-sm">
        <thead><tr className="border-b border-borda text-left text-xs text-suave">{cab.map((c) => <th key={c} className="py-1.5 pr-3 font-medium">{c}</th>)}</tr></thead>
        <tbody>{linhas.map((l, i) => <tr key={i} className="border-b border-borda/60 last:border-0">{l.map((c, j) => <td key={j} className="py-1.5 pr-3 align-top">{c ?? '—'}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

function MiniaturasAtividade({ arquivos }: { arquivos: Arquivo[] }) {
  if (!arquivos.length) return null
  return <span className="flex gap-1">{arquivos.slice(0, 4).map((a) => <Miniatura key={a.id} a={a} />)}{arquivos.length > 4 && <span className="self-center text-xs text-suave">+{arquivos.length - 4}</span>}</span>
}
function Miniatura({ a }: { a: Arquivo }) {
  const { db, online } = useAuth()
  const { url } = useUrlArquivo(db, a, online)
  return <span className="block size-9 overflow-hidden rounded bg-superficie-2">{url && a.tipo === 'foto' && <img src={url} alt="" className="size-full object-cover" />}</span>
}

export function RdoDetalhe() {
  const { id } = useParams()
  const nav = useNavigate()
  const { db, motor, sincronizarAgora, online, pode, empresa, logoUrl, membro } = useAuth()
  const ctx = useContextoRdo()
  const [acao, setAcao] = useState<AcaoStatus | null>(null)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [revisao, setRevisao] = useState(false)
  const [editarDepois, setEditarDepois] = useState(false)
  const [arquivar, setArquivar] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [historico, setHistorico] = useState(false)

  const rdo = useLiveQuery(() => (db && id ? db.rdos.get(id).then((r) => r ?? null) : undefined) as Promise<Rdo | null | undefined>, [db, id])
  const obra = useLiveQuery(() => (db && rdo ? db.obras.get(rdo.obra_id) : undefined), [db, rdo?.obra_id])
  const assinaturas = useLiveQuery(() => (db && id ? db.assinaturas.where('entidade_id').equals(id).toArray() : []), [db, id]) ?? []
  const cadeia = useLiveQuery(() => (db && rdo ? db.rdos.where('[obra_id+data]').equals([rdo.obra_id, rdo.data]).toArray() : []), [db, rdo?.obra_id, rdo?.data]) ?? []
  const arquivosRdo = useLiveQuery(() => (db && id ? db.arquivos.where('entidade_id').equals(id).toArray() : []), [db, id]) ?? []
  const capa = escolherCapa(rdo?.capa_id, arquivosRdo)
  const { url: urlCapa } = useUrlArquivo(db, capa, online)
  const revisoes = useMemo(() => cadeia.filter((x) => x.numero === rdo?.numero && x.id !== rdo?.id).sort((a, b) => b.revisao - a.revisao), [cadeia, rdo])

  if (rdo === undefined) return <Carregando />
  if (rdo === null) return <Vazio titulo="RDO não encontrado" texto="Ele pode não estar sincronizado neste dispositivo ou você não tem acesso." acao={<Link to="/rdos" className="text-destaque underline">Voltar</Link>} />

  const editavelAgora = podeEditarConteudo(rdo, ctx)
  const podeFotos = editavelAgora
  const editarComRevisao = !editavelAgora && editarGeraRevisao(rdo, ctx)
  const acoes = acoesDeStatus(rdo, ctx, assinaturas.length)
  const t = totaisMaoObra(rdo)
  const jornada = horasJornada(rdo.hora_inicio, rdo.hora_fim, rdo.intervalo_min)
  const pendenteDeEnvio = rdo.versao === 0

  async function mudarStatus() {
    if (!motor || !acao || !rdo) return
    if (acao.exigeMotivo && motivo.trim().length < 5) { setErro('Informe o motivo (mínimo 5 caracteres).'); return }
    await motor.editar('rdos', rdo as never, { ...rdo, status: acao.para, motivo_status: acao.exigeMotivo ? motivo.trim() : rdo.motivo_status } as never, { separado: true, novoItem: true })
    setAcao(null); setMotivo(''); setErro(null); sincronizarAgora()
  }
  async function gerarRevisao() {
    if (!rdo) return
    if (motivo.trim().length < 5) { setErro('Informe o motivo da revisão (mínimo 5 caracteres).'); return }
    let novoId: string
    try { novoId = (await api<{ id: string }>('rdoNovaRevisao', { rdo_id: rdo.id, motivo: motivo.trim() })).id } catch (e) { setErro(mensagemErro(e)); return }
    setRevisao(false); setMotivo('')
    await sincronizarAgora()
    nav(editarDepois ? `/rdos/${novoId}/editar` : `/rdos/${novoId}`)
  }
  async function definirCapa(arquivoId: string) {
    if (!motor || !rdo) return
    await motor.editar('rdos', rdo as never, { ...rdo, capa_id: arquivoId } as never)
    sincronizarAgora()
  }
  async function confirmarArquivo() {
    if (!motor || !rdo) return
    if (motivo.trim().length < 5) { setErro('Informe a justificativa (mínimo 5 caracteres).'); return }
    await motor.editar('rdos', rdo as never, { ...rdo, arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo.trim() } as never)
    setArquivar(false); setMotivo(''); sincronizarAgora(); nav(-1)
  }
  async function baixarPdf() {
    if (!db || !rdo) return
    setGerando(true); setErro(null)
    try {
      const { gerarPdfRdo } = await import('../../lib/pdfRdo')
      const todos = (await db.arquivos.where('entidade_id').equals(rdo.id).toArray()).filter((a) => !a.arquivado_em)
      const arquivos = todos.filter((a) => a.tipo === 'foto')
      const videos = todos.filter((a) => a.tipo === 'video').map((a) => ({ arquivo: a, url: null }))
      const fotos = await Promise.all(arquivos.map(async (a) => {
        let b = (await db.blobs.where('caminho').equals(a.caminho).first())?.blob
        if (!b && online) { const r = await baixarConteudo(a.caminho); b = r.data ?? undefined }
        return { arquivo: a, url: b ? URL.createObjectURL(b) : null }
      }))
      const fotoCapa = escolherCapa(rdo.capa_id, arquivos)
      const blob = await gerarPdfRdo({ rdo, obra, empresa, logo: logoUrl, fotos: [...fotos, ...videos], capa: fotos.find((f) => f.arquivo.id === fotoCapa?.id) ?? null, assinaturas, geradoPor: membro?.nome ?? '' })
      fotos.forEach((f) => f.url && URL.revokeObjectURL(f.url))
      const { baixarArquivo } = await import('../../lib/baixar')
      await baixarArquivo(blob, `RDO-${obra?.codigo ?? 'obra'}-${rdo.data}${rdo.numero ? `-n${rdo.numero}` : ''}${rdo.revisao ? `-rev${rdo.revisao}` : ''}.pdf`)
    } catch (e) { setErro(`Não foi possível gerar o PDF: ${mensagemErro(e)}`) } finally { setGerando(false) }
  }

  return (
    <div>
      <Cabecalho
        voltar={<Link to={obra ? `/obras/${obra.id}?aba=rdos` : '/rdos'} className="mb-1 inline-flex items-center gap-1 text-sm text-suave hover:text-texto"><ArrowLeft className="size-4" />{obra?.nome ?? 'Diário de obras'}</Link>}
        titulo={`${fmtData(rdo.data)} · ${rotuloRdo(rdo)}`}
        subtitulo={<span className="flex flex-wrap items-center gap-2"><StatusRdoSelo s={rdo.status} /><SeloSync estado={rdo._sync} />
          {rdo.substituido_por && <Selo className="bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-200">Substituído por revisão mais recente</Selo>}</span>}
        acoes={<>
          {pode('rdo', 'exportar') && <Botao variante="secundario" icone={<FileDown className="size-4" />} carregando={gerando} onClick={baixarPdf}>PDF</Botao>}
          {editavelAgora && <Botao icone={<Pencil className="size-4" />} onClick={() => nav(`/rdos/${rdo.id}/editar`)}>Editar</Botao>}
          {editarComRevisao && <Botao icone={<Pencil className="size-4" />} disabled={!online || pendenteDeEnvio} title={!online ? 'Requer conexão' : undefined}
            onClick={() => { setRevisao(true); setEditarDepois(true); setMotivo('Correção ou complemento do RDO'); setErro(null) }}>Editar</Botao>}
        </>} />

      {capa && <figure className="mb-4 overflow-hidden rounded-xl border border-borda bg-superficie-2">
        {urlCapa ? <img src={urlCapa} alt={capa.legenda ?? 'Foto de capa do RDO'} className="max-h-72 w-full object-cover sm:max-h-96" />
          : <div className="flex h-40 items-center justify-center text-sm text-suave">Carregando a foto de capa…</div>}
        {capa.legenda && <figcaption className="px-3 py-2 text-sm">{capa.legenda}</figcaption>}
      </figure>}
      {rdo._sync === 'falha' && <div className="mb-3"><Alerta tipo="erro">
        <p className="font-semibold">Não foi possível sincronizar: {rdo._erro}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Botao variante="secundario" onClick={() => sincronizarAgora()}>Tentar novamente</Botao>
          <Botao variante="secundario" onClick={() => { if (confirm('Descartar as alterações deste RDO que não foram aceitas pelo servidor?')) motor?.descartar('rdos', rdo.id) }}>Descartar alterações locais</Botao>
        </div></Alerta></div>}
      {rdo._sync === 'conflito' && <div className="mb-3"><Alerta tipo="aviso">
        <p className="flex items-center gap-1 font-semibold"><GitMerge className="size-4" />Este RDO foi alterado por outra pessoa enquanto você editava.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Botao variante="secundario" onClick={async () => { await motor?.resolverConflito('rdos', rdo.id, 'minha'); sincronizarAgora() }}>Manter minhas alterações</Botao>
          <Botao variante="secundario" onClick={() => motor?.resolverConflito('rdos', rdo.id, 'servidor')}>Usar a versão do servidor</Botao>
        </div></Alerta></div>}
      {rdo.motivo_status && ['devolvido', 'reprovado'].includes(rdo.status) && <div className="mb-3"><Alerta tipo="aviso"><strong>{STATUS_RDO[rdo.status].rotulo}:</strong> {rdo.motivo_status}</Alerta></div>}
      {rdo.revisao > 0 && <div className="mb-3"><Alerta tipo="info">Revisão {rdo.revisao}. Motivo: {rdo.motivo_revisao}</Alerta></div>}
      {rdo.substituido_por && <div className="mb-3"><Alerta tipo="info">Esta versão foi substituída. <Link className="underline" to={`/rdos/${rdo.substituido_por}`}>Abrir a revisão vigente</Link></Alerta></div>}
      {erro && !acao && !revisao && !arquivar && <div className="mb-3"><Alerta tipo="erro">{erro}</Alerta></div>}

      {(acoes.length > 0 || podeNovaRevisao(rdo, ctx) || (editavelAgora && pode('rdo', 'arquivar'))) && (
        <div className="mb-4 flex flex-wrap gap-2 rounded-xl border border-borda bg-superficie p-3">
          {acoes.map((a) => <Botao key={a.para + a.rotulo} variante={a.principal ? 'primario' : a.perigo ? 'secundario' : 'secundario'} onClick={() => { setAcao(a); setMotivo(''); setErro(null) }}>{a.rotulo}</Botao>)}
          {podeNovaRevisao(rdo, ctx) && <Botao variante="secundario" icone={<GitBranch className="size-4" />} disabled={!online || pendenteDeEnvio} title={!online ? 'Requer conexão' : undefined} onClick={() => { setRevisao(true); setEditarDepois(false); setMotivo(''); setErro(null) }}>Gerar nova revisão</Botao>}
          {editavelAgora && pode('rdo', 'arquivar') && <Botao variante="fantasma" icone={<Archive className="size-4" />} onClick={() => { setArquivar(true); setMotivo(''); setErro(null) }}>Arquivar</Botao>}
        </div>)}

      <div className="grid gap-4 lg:grid-cols-3">
        <Cartao titulo="Dia" className="lg:col-span-1">
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div><dt className="text-suave">Expediente</dt><dd className="font-medium">{rdo.hora_inicio && rdo.hora_fim ? `${rdo.hora_inicio.slice(0, 5)}–${rdo.hora_fim.slice(0, 5)}` : '—'}</dd></div>
            <div><dt className="text-suave">Intervalo</dt><dd className="font-medium">{rdo.intervalo_min != null ? `${rdo.intervalo_min} min` : '—'}</dd></div>
            <div><dt className="text-suave">Jornada</dt><dd className="font-medium">{jornada !== null ? `${numero(jornada)} h` : '—'}</dd></div>
            <div><dt className="text-suave">Efetivo</dt><dd className="flex items-center gap-1 font-medium"><Users className="size-4" />{t.efetivo} · {numero(t.hh)} HH</dd></div>
          </dl>
        </Cartao>
        <Cartao titulo={<span className="inline-flex items-center gap-1"><CloudSun className="size-4" />Clima</span>} className="lg:col-span-2">
          <div className="grid grid-cols-3 gap-2"><Periodo rotulo="Manhã" p={rdo.clima.manha} /><Periodo rotulo="Tarde" p={rdo.clima.tarde} /><Periodo rotulo="Noite" p={rdo.clima.noite} /></div>
          <p className="mt-2 text-sm text-suave">
            {rdo.clima.temp_min != null || rdo.clima.temp_max != null ? `${numero(rdo.clima.temp_min)} °C a ${numero(rdo.clima.temp_max)} °C` : 'Temperatura não informada'}
            {rdo.clima.precipitacao_mm != null && ` · chuva ${numero(rdo.clima.precipitacao_mm)} mm`}
            {rdo.clima.fonte === 'open-meteo' && ' · fonte: Open-Meteo'}
          </p>
        </Cartao>
        <Cartao titulo={`Mão de obra (${t.efetivo} pessoas, ${numero(t.hh)} HH${t.ausentes ? `, ${t.ausentes} ausentes` : ''})`} className="lg:col-span-3">
          <Tabela vazio="Nenhuma pessoa ou função registrada." cab={['Nome / função', 'Presença', 'Entrada', 'Saída', 'Intervalo', 'Hs. trabalhadas', 'Qtd.', 'Vínculo']}
            linhas={rdo.mao_obra.map((l) => [
              <span><span className="font-medium">{l.nome || l.funcao}</span>{l.nome && <span className="block text-xs text-suave">{l.funcao}</span>}</span>,
              <span className={l.situacao === 'presente' ? '' : 'font-semibold text-rose-700 dark:text-rose-300'}>{ROTULO_SITUACAO[l.situacao]}</span>,
              l.entrada?.slice(0, 5), l.saida?.slice(0, 5), l.intervalo?.slice(0, 5), horasEmHHMM(horasDaLinha(l)), l.quantidade,
              l.tipo === 'terceirizada' ? `Terceirizada${l.empresa ? ` — ${l.empresa}` : ''}` : 'Própria'])} />
        </Cartao>
        <Cartao titulo="Equipamentos" className="lg:col-span-3">
          <Tabela vazio="Nenhum equipamento registrado." cab={['Equipamento', 'Qtd.', 'Horas', 'Situação']}
            linhas={rdo.equipamentos.map((l) => [l.descricao, l.quantidade, l.horas != null ? numero(l.horas) : null, ({ operando: 'Operando', parado: 'Parado', manutencao: 'Em manutenção' })[l.situacao]])} />
        </Cartao>
        <Cartao titulo="Atividades" className="lg:col-span-3">
          <Tabela vazio="Nenhuma atividade registrada." cab={['Atividade', 'Local', '%', 'Situação', 'Fotos']}
            linhas={rdo.atividades.map((l) => [l.descricao, l.local, l.percentual != null ? `${numero(l.percentual)}%` : null, ({ iniciada: 'Iniciada', em_andamento: 'Em andamento', concluida: 'Concluída', paralisada: 'Paralisada' })[l.situacao],
              <MiniaturasAtividade arquivos={arquivosRdo.filter((a) => a.album === `atividade:${l.id}` && !a.arquivado_em)} />])} />
        </Cartao>
        {(['recebido', 'utilizado'] as const).map((mov) => { const ls = rdo.materiais.filter((l) => (l.movimento ?? 'recebido') === mov); return (
          <Cartao key={mov} titulo={`Materiais ${mov === 'recebido' ? 'recebidos' : 'utilizados'} (${ls.length})`} className="lg:col-span-3 xl:col-span-3">
            <Tabela vazio={mov === 'recebido' ? 'Nenhum material recebido.' : 'Nenhum material utilizado.'} cab={mov === 'recebido' ? ['Material', 'Qtd.', 'Un.', 'Fornecedor', 'NF'] : ['Material', 'Qtd.', 'Un.']}
              linhas={ls.map((l) => mov === 'recebido' ? [l.descricao, numero(l.quantidade), l.unidade, l.fornecedor, l.nota_fiscal] : [l.descricao, numero(l.quantidade), l.unidade])} />
          </Cartao>) })}
        <Cartao titulo="Ocorrências" className="lg:col-span-3">
          <Tabela vazio="Nenhuma ocorrência registrada." cab={['Tipo', 'Gravidade', 'Descrição']}
            linhas={rdo.ocorrencias.map((l) => [({ seguranca: 'Segurança', qualidade: 'Qualidade', clima: 'Clima', atraso: 'Atraso', acidente: 'Acidente', outro: 'Outro' })[l.tipo], ({ baixa: 'Baixa', media: 'Média', alta: 'Alta' })[l.gravidade],
              <span>{l.descricao}{!!l.etiquetas?.length && <span className="mt-1 flex flex-wrap gap-1">{l.etiquetas.map((e) => <span key={e} className="rounded bg-superficie-2 px-1.5 py-0.5 text-[11px] text-suave">{e}</span>)}</span>}</span>])} />
        </Cartao>
        {rdo.observacoes && <Cartao titulo="Observações" className="lg:col-span-3"><p className="whitespace-pre-wrap text-sm">{rdo.observacoes}</p></Cartao>}
        <div className="lg:col-span-3"><FotosEntidade entidade="rdo" registro={rdo} podeEditar={podeFotos} capaId={rdo.capa_id} aoDefinirCapa={definirCapa} comVideo titulo="Fotos e vídeos"
          vinculos={rdo.atividades.map((a) => ({ id: `atividade:${a.id}`, rotulo: a.descricao.slice(0, 60) }))}
          ajuda="As fotos entram enquanto o RDO está em elaboração ou em revisão." /></div>
        {editarComRevisao && <p className="text-xs text-suave lg:col-span-3">Para incluir fotos ou mudar o conteúdo, toque em Editar: o app cria uma nova revisão e a versão assinada fica preservada.</p>}
        <div className="lg:col-span-3"><AssinaturasEntidade entidade="rdo" registro={rdo} assinaturas={assinaturas} podeAssinar={(j) => podeAssinarAgora(rdo, ctx, j)}
          descricao={`${rotuloRdo(rdo)} de ${fmtData(rdo.data)}`} aviso={rdo.status === 'aguardando_assinatura' ? 'O RDO precisa de ao menos uma assinatura para seguir para aprovação.' : null} /></div>
        {revisoes.length > 0 && <Cartao titulo="Outras revisões deste RDO" className="lg:col-span-3">
          <ul className="grid gap-1 text-sm">{revisoes.map((x) => <li key={x.id}><Link className="text-destaque hover:underline" to={`/rdos/${x.id}`}>Revisão {x.revisao}</Link> — {STATUS_RDO[x.status].rotulo}{x.motivo_revisao ? ` · ${x.motivo_revisao}` : ''}</li>)}</ul>
        </Cartao>}
        {pode('auditoria') && <div className="lg:col-span-3">
          {historico ? <HistoricoAuditoria tabela={['rdos']} registro={rdo.id} />
            : <Botao variante="fantasma" onClick={() => setHistorico(true)}>Ver histórico de alterações</Botao>}
        </div>}
      </div>

      <Modal aberto={!!acao} aoFechar={() => setAcao(null)} titulo={acao?.rotulo ?? ''}
        rodape={<><Botao variante="secundario" onClick={() => setAcao(null)}>Cancelar</Botao><Botao variante={acao?.perigo ? 'perigo' : 'primario'} onClick={mudarStatus}>Confirmar</Botao></>}>
        <p className="mb-3 text-sm">O RDO passará para <strong>{acao ? STATUS_RDO[acao.para].rotulo : ''}</strong>.
          {acao?.para === 'aguardando_assinatura' && ' A partir daqui o conteúdo fica bloqueado; correções exigem nova revisão.'}</p>
        {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
        {acao?.exigeMotivo && <Campo rotulo="Motivo" obrigatorio>{(i) => <AreaTexto id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>}
      </Modal>
      <Modal aberto={revisao} aoFechar={() => setRevisao(false)} titulo={editarDepois ? 'Editar RDO' : 'Gerar nova revisão'}
        rodape={<><Botao variante="secundario" onClick={() => setRevisao(false)}>Cancelar</Botao><Botao onClick={gerarRevisao}>{editarDepois ? 'Criar revisão e editar' : 'Gerar revisão'}</Botao></>}>
        <p className="mb-3 text-sm">{editarDepois
          ? `Este RDO já foi para assinatura ou aprovação. Para não mudar o que foi assinado ou aprovado, a edição cria a revisão ${rdo.revisao + 1}, com o mesmo conteúdo, fotos e capa, e abre ela para você editar à vontade. Depois ela passa de novo por revisão, assinatura e aprovação. A versão atual fica preservada no histórico.`
          : `Será criada a revisão ${rdo.revisao + 1}, editável, com o mesmo conteúdo e fotos. Esta versão e suas assinaturas ficam preservadas no histórico, marcadas como substituídas.`}</p>
        {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
        <Campo rotulo="Motivo da revisão" obrigatorio>{(i) => <AreaTexto id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
      </Modal>
      <Modal aberto={arquivar} aoFechar={() => setArquivar(false)} titulo="Arquivar RDO"
        rodape={<><Botao variante="secundario" onClick={() => setArquivar(false)}>Cancelar</Botao><Botao onClick={confirmarArquivo}>Arquivar</Botao></>}>
        <p className="mb-3 text-sm">O RDO não é excluído: sai das listas e fica no histórico com a justificativa. A data fica livre para um novo RDO.</p>
        {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
        <Campo rotulo="Justificativa" obrigatorio>{(i) => <AreaTexto id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
      </Modal>
    </div>
  )
}
