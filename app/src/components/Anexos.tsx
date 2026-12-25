import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, Highlighter, ImageOff, Images, MapPin, PenLine, ShieldCheck, Star, Video } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { baixarConteudo } from '../lib/api'
import { dataHora, numero } from '../lib/format'
import { mensagemErro } from '../lib/erros'
import { posicaoAtual } from '../lib/imagem'
import type { Arquivo, Assinatura } from '../lib/types'
import type { BancoLocal } from '../offline/db'
import { Alerta, AreaTexto, Botao, Campo, Cartao, Entrada, Modal, SeloSync } from './ui'
import { AssinaturaPad } from './AssinaturaPad'
import { CameraApp } from './Camera'
import { gravarMidia, Marcador, VerMidia, type EntidadeMidia } from './Midia'

/** Registro que recebe fotos e assinaturas (RDO, OS…) */
export interface RegistroBase { id: string; empresa_id: string; obra_id: string }

export function useUrlArquivo(db: BancoLocal | null, a: Pick<Arquivo, 'id' | 'caminho'> | null, online: boolean) {
  const [url, setUrl] = useState<string | null>(null)
  const [falhou, setFalhou] = useState(false)
  useEffect(() => {
    if (!db || !a) return
    let vivo = true, criado: string | null = null
    ;(async () => {
      const local = await db.blobs.where('caminho').equals(a.caminho).first()
      if (local) { criado = URL.createObjectURL(local.blob); if (vivo) setUrl(criado); return }
      if (!online) { if (vivo) setFalhou(true); return }
      // uma nova tentativa: a primeira chamada ao Apps Script às vezes demora ou falha ao "acordar"
      let { data, error } = await baixarConteudo(a.caminho)
      if ((error || !data) && vivo && error?.code !== 'P0002' && error?.code !== '42501') {
        await new Promise((ok) => setTimeout(ok, 1500))
        ;({ data, error } = await baixarConteudo(a.caminho))
      }
      if (error || !data) { if (vivo) setFalhou(true); return }
      await db.blobs.put({ id: a.id, caminho: a.caminho, blob: data, enviado: true, criado_em: new Date().toISOString() })
      criado = URL.createObjectURL(data); if (vivo) setUrl(criado)
    })()
    return () => { vivo = false; if (criado) URL.revokeObjectURL(criado) }
  }, [db, a?.id, a?.caminho, online]) // eslint-disable-line
  return { url, falhou }
}

export const ETAPAS: Record<string, string> = { antes: 'Antes', durante: 'Durante', depois: 'Depois' }

export function Foto({ a, podeEditar, aoAbrir, capa }: { a: Arquivo; podeEditar: boolean; aoAbrir: (a: Arquivo) => void; capa?: boolean }) {
  const { db, online } = useAuth()
  const { url, falhou } = useUrlArquivo(db, a, online)
  return (
    <figure className={`relative overflow-hidden rounded-lg border bg-superficie ${capa ? 'border-primaria ring-2 ring-primaria/40' : 'border-borda'}`}>
      {capa && <span className="absolute left-1.5 top-1.5 z-10 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-200"><Star className="size-3" />Capa</span>}
      <button type="button" onClick={() => aoAbrir(a)} className="block aspect-[4/3] w-full bg-superficie-2" aria-label={`Abrir foto${a.legenda ? `: ${a.legenda}` : ''}`}>
        {url ? (a.tipo === 'video' ? <span className="relative flex size-full items-center justify-center bg-black"><video src={url} preload="metadata" muted className="size-full object-cover" /><Video className="absolute size-8 text-white drop-shadow" /></span>
          : <img src={url} alt={a.legenda ?? 'Foto'} className="size-full object-cover" loading="lazy" />)
          : <span className="flex size-full items-center justify-center text-xs text-suave">{falhou ? <><ImageOff className="mr-1 size-4" />Indisponível offline</> : 'Carregando…'}</span>}
      </button>
      <figcaption className="p-2 text-xs">
        {(a.etapa || a.marcado) && <p className="mb-1 flex gap-1">{a.etapa && <span className="rounded bg-primaria/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-destaque">{ETAPAS[a.etapa]}</span>}{a.marcado && <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-rose-800 dark:bg-rose-900/40 dark:text-rose-200">Com marcação</span>}</p>}
        <p className="line-clamp-2 min-h-8">{a.legenda || <span className="text-suave">{podeEditar ? 'Toque para legendar' : 'Sem legenda'}</span>}</p>
        <p className="mt-1 flex items-center justify-between gap-1 text-suave"><span>{dataHora(a.capturado_em)}</span><SeloSync estado={a._sync} compacto /></p>
      </figcaption>
    </figure>
  )
}

export function FotosEntidade({ entidade, registro: rdo, podeEditar, ajuda, comEtapa, comVideo, titulo = 'Fotos', capaId, aoDefinirCapa, vinculos }:
  { entidade: EntidadeMidia; registro: RegistroBase; podeEditar: boolean; ajuda?: string; comEtapa?: boolean; comVideo?: boolean; titulo?: string
    /** foto de capa atual (id), quando o registro tem capa */
    capaId?: string | null
    aoDefinirCapa?: (arquivoId: string) => Promise<void> | void
    /** itens a que a foto pode ser ligada (ex.: atividades do RDO); gravado no campo album */
    vinculos?: { id: string; rotulo: string }[] }) {
  const { db, motor, sincronizarAgora, online } = useAuth()
  const entrada = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const [cameraAberta, setCameraAberta] = useState(false)
  const [processando, setProcessando] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aberta, setAberta] = useState<Arquivo | null>(null)
  const [legenda, setLegenda] = useState('')
  const [motivo, setMotivo] = useState('')
  const [etapa, setEtapa] = useState<'' | 'antes' | 'durante' | 'depois'>('')
  const [vinculo, setVinculo] = useState('')
  const [vinculoAberta, setVinculoAberta] = useState('')
  const [marcando, setMarcando] = useState(false)
  const fotos = useLiveQuery(() => (db ? db.arquivos.where('entidade_id').equals(rdo.id).toArray() : []), [db, rdo.id]) ?? []
  const ativas = fotos.filter((f) => !f.arquivado_em).sort((a, b) => (a.capturado_em ?? '').localeCompare(b.capturado_em ?? ''))
  const { url } = useUrlArquivo(db, aberta, online)
  const capaEfetiva = aoDefinirCapa ? (ativas.find((a) => a.id === capaId && a.tipo === 'foto') ?? ativas.find((a) => a.tipo === 'foto'))?.id : undefined

  async function adicionar(lista: FileList | File[] | null) {
    if (!lista?.length || !motor || !db) return
    setErro(null)
    const arquivos = [...lista]
    setProcessando(`Preparando ${arquivos.length === 1 ? 'a foto' : `${arquivos.length} fotos`}…`)
    // a localização é opcional: não segura a foto se o GPS demorar ou a permissão não for respondida
    const pos = await posicaoAtual(6000)
    for (let i = 0; i < arquivos.length; i++) {
      const f = arquivos[i]
      setProcessando(`Preparando ${f.type.startsWith('video/') ? 'vídeo' : 'foto'} ${i + 1} de ${arquivos.length}…`)
      try {
        await gravarMidia(db, motor, { empresa_id: rdo.empresa_id, obra_id: rdo.obra_id, entidade, entidade_id: rdo.id }, f, { etapa: etapa || null, ...(vinculo ? { album: vinculo } : {}) }, pos)
      } catch (e) {
        setErro(`${f.name}: ${mensagemErro(e)}`)
      }
    }
    setProcessando(null)
    if (entrada.current) entrada.current.value = ''
    if (camera.current) camera.current.value = ''
    sincronizarAgora()
  }

  async function salvarMarcacao(b: Blob) {
    if (!aberta || !motor || !db) return
    try {
      await gravarMidia(db, motor, { empresa_id: aberta.empresa_id, obra_id: aberta.obra_id, entidade: aberta.entidade, entidade_id: aberta.entidade_id }, b,
        { nome: `marcacao-${aberta.nome ?? 'foto'}`.slice(0, 200), marcado: true, etapa: aberta.etapa ?? null, album: aberta.album ?? null,
          legenda: aberta.legenda ? `${aberta.legenda} (com marcação)`.slice(0, 500) : 'Foto com marcação', capturado_em: new Date().toISOString() })
      setMarcando(false); setAberta(null); sincronizarAgora()
    } catch (e) { setErro(mensagemErro(e)) }
  }
  async function salvarLegenda() {
    if (!aberta || !motor) return
    await motor.editar('arquivos', aberta as never, { ...aberta, legenda: legenda.trim().slice(0, 500) || null, ...(vinculos ? { album: vinculoAberta || null } : {}) } as never)
    setAberta(null); sincronizarAgora()
  }
  async function arquivarFoto() {
    if (!aberta || !motor) return
    if (motivo.trim().length < 5) { setErro('Informe o motivo para retirar a foto (mínimo 5 caracteres).'); return }
    await motor.editar('arquivos', aberta as never, { ...aberta, arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo.trim() } as never)
    setAberta(null); setMotivo(''); setErro(null); sincronizarAgora()
  }

  return (
    <Cartao titulo={`${titulo} (${ativas.length})`} acoes={podeEditar && (<>
      {comEtapa && <select aria-label="Etapa das fotos" value={etapa} onChange={(e) => setEtapa(e.target.value as typeof etapa)} className="campo min-h-11 w-auto py-1 text-sm">
        <option value="">Sem etapa</option><option value="antes">Antes</option><option value="durante">Durante</option><option value="depois">Depois</option></select>}
      {!!vinculos?.length && <select aria-label="Ligar as próximas fotos a uma atividade" value={vinculo} onChange={(e) => setVinculo(e.target.value)} className="campo min-h-11 w-auto max-w-56 py-1 text-sm">
        <option value="">Sem atividade</option>{vinculos.map((v) => <option key={v.id} value={v.id}>{v.rotulo}</option>)}</select>}
      {/* câmera: abre direto a câmera traseira no celular; galeria: escolhe fotos já tiradas (várias de uma vez) */}
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => adicionar(e.target.files)} aria-label="Tirar foto com a câmera" />
      <input ref={entrada} type="file" accept={comVideo ? 'image/*,video/*' : 'image/*'} multiple className="hidden" onChange={(e) => adicionar(e.target.files)} aria-label="Escolher fotos da galeria" />
      <Botao variante="secundario" icone={<Camera className="size-4" />} carregando={!!processando} onClick={() => setCameraAberta(true)}>{comVideo ? 'Câmera (foto/vídeo)' : 'Tirar foto'}</Botao>
      <CameraApp comVideo={comVideo} aberta={cameraAberta} aoFechar={() => setCameraAberta(false)} aoCapturar={(f) => adicionar([f])} alternativa={() => camera.current?.click()} />
      <Botao variante="secundario" icone={<Images className="size-4" />} disabled={!!processando} onClick={() => entrada.current?.click()}>{comVideo ? 'Galeria (fotos/vídeos)' : 'Da galeria'}</Botao>
    </>)}>
      {processando && <p className="mb-2 text-sm text-suave" role="status">{processando}</p>}
      {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
      {ativas.length === 0 ? <p className="text-sm text-suave">Nenhuma foto. {podeEditar ? 'As fotos são reduzidas no aparelho (até 1600 px) e enviadas quando houver conexão.' : ajuda ?? ''}</p> : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {ativas.map((a) => <Foto key={a.id} a={a} podeEditar={podeEditar} capa={!!aoDefinirCapa && a.id === capaEfetiva} aoAbrir={(x) => { setAberta(x); setLegenda(x.legenda ?? ''); setVinculoAberta(x.album ?? ''); setMotivo(''); setErro(null) }} />)}
        </div>
      )}
      <Modal aberto={!!aberta} aoFechar={() => { setAberta(null); setMarcando(false) }} titulo={aberta?.tipo === 'video' ? 'Vídeo' : 'Foto'}
        rodape={podeEditar && !marcando ? <><Botao variante="secundario" onClick={() => setAberta(null)}>Fechar</Botao>
          {podeEditar && aoDefinirCapa && aberta?.tipo === 'foto' && aberta.id !== capaEfetiva && <Botao variante="secundario" icone={<Star className="size-4" />} onClick={async () => { await aoDefinirCapa(aberta.id); setAberta(null) }}>Usar como capa</Botao>}
          <Botao onClick={salvarLegenda}>Salvar legenda</Botao></> : undefined}>
        {aberta && marcando && url && <Marcador url={url} aoCancelar={() => setMarcando(false)} aoConcluir={salvarMarcacao} />}
        {aberta && !marcando && <div className="grid gap-3">
          {url ? <VerMidia a={aberta} url={url} className="max-h-[50vh] w-full rounded-lg object-contain" /> : <p className="text-sm text-suave">Arquivo indisponível neste aparelho.</p>}
          {podeEditar && url && aberta.tipo === 'foto' && <div><Botao variante="secundario" icone={<Highlighter className="size-4" />} onClick={() => setMarcando(true)}>Marcar na foto</Botao>
            <p className="mt-1 text-xs text-suave">A marcação gera uma nova foto; a original é mantida sem alterações.</p></div>}
          <dl className="grid grid-cols-2 gap-1 text-xs text-suave">
            <dt>Registrada em</dt><dd>{dataHora(aberta.capturado_em)}</dd>
            <dt>Dimensões</dt><dd>{aberta.largura && aberta.altura ? `${aberta.largura} × ${aberta.altura} px, ${numero(aberta.tamanho / 1024, 0)} KB` : '—'}</dd>
            {aberta.latitude != null && <><dt>Local</dt><dd><a className="inline-flex items-center gap-1 text-destaque underline" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${aberta.latitude},${aberta.longitude}`}><MapPin className="size-3" />{Number(aberta.latitude).toFixed(5)}, {Number(aberta.longitude).toFixed(5)}</a></dd></>}
            {aberta.sha256 && <><dt>SHA-256</dt><dd className="break-all font-mono">{aberta.sha256}</dd></>}
          </dl>
          {podeEditar ? <>
            <Campo rotulo="Legenda">{(i) => <AreaTexto id={i} rows={2} maxLength={500} value={legenda} onChange={(e) => setLegenda(e.target.value)} />}</Campo>
            {!!vinculos?.length && <Campo rotulo="Atividade">{(i) => <select id={i} className="campo" value={vinculoAberta} onChange={(e) => setVinculoAberta(e.target.value)}>
              <option value="">Sem atividade</option>{vinculos.map((v) => <option key={v.id} value={v.id}>{v.rotulo}</option>)}</select>}</Campo>}
            <details className="rounded-lg border border-borda p-2 text-sm">
              <summary className="cursor-pointer">Retirar esta foto</summary>
              <p className="my-2 text-xs text-suave">A foto não é apagada: fica arquivada com o motivo, no histórico.</p>
              {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
              <Campo rotulo="Motivo">{(i) => <Entrada id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
              <Botao className="mt-2" variante="perigo" onClick={arquivarFoto}>Retirar foto</Botao>
            </details>
          </> : aberta.legenda && <p className="text-sm">{aberta.legenda}</p>}
        </div>}
      </Modal>
    </Cartao>
  )
}

const PAPEIS = ['Responsável técnico', 'Engenheiro(a)', 'Encarregado(a)', 'Mestre de obras', 'Fiscal', 'Cliente', 'Representante do cliente']

export function AssinaturasEntidade({ entidade, registro: rdo, assinaturas, podeAssinar, descricao, aviso }:
  { entidade: 'rdo' | 'os'; registro: RegistroBase; assinaturas: Assinatura[]; podeAssinar: (jaAssinou: boolean) => boolean; descricao: string; aviso?: string | null }) {
  const { motor, membro, session, sincronizarAgora } = useAuth()
  const [aberto, setAberto] = useState(false)
  const [papel, setPapel] = useState('')
  const [nome, setNome] = useState('')
  const [documento, setDocumento] = useState('')
  const [png, setPng] = useState<string | null>(null)
  const [aceite, setAceite] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const uid = session?.user.id
  const jaAssinou = assinaturas.some((a) => a.user_id === uid)
  const pode = podeAssinar(jaAssinou)

  function abrir() {
    setPapel(membro?.perfis?.tipo === 'cliente' ? 'Cliente' : (membro?.cargo || membro?.perfis?.nome || ''))
    setNome(membro?.nome ?? ''); setDocumento(''); setPng(null); setAceite(false); setErro(null); setAberto(true)
  }
  async function assinar() {
    if (!motor || !uid) return
    if (papel.trim().length < 2) return setErro('Informe o papel de quem assina.')
    if (nome.trim().length < 3) return setErro('Informe o nome completo.')
    if (!png || png.length < 200) return setErro('Desenhe a assinatura.')
    if (png.length > 400000) return setErro('Assinatura muito detalhada. Limpe e assine novamente.')
    if (!aceite) return setErro('Confirme a declaração para assinar.')
    setSalvando(true)
    try {
      const pos = await posicaoAtual(6000)
      const a: Assinatura = {
        id: crypto.randomUUID(), empresa_id: rdo.empresa_id, obra_id: rdo.obra_id, entidade, entidade_id: rdo.id,
        papel: papel.trim(), nome: nome.trim(), documento: documento.trim() || null, imagem: png, declaracao_aceita: true,
        latitude: pos ? Number(pos.coords.latitude.toFixed(6)) : null, longitude: pos ? Number(pos.coords.longitude.toFixed(6)) : null,
        precisao_m: pos ? Math.round(pos.coords.accuracy * 10) / 10 : null, assinado_no_dispositivo_em: new Date().toISOString(),
        user_id: uid,
      }
      await motor.criar('assinaturas', a as never)
      setAberto(false); sincronizarAgora()
    } catch (e) { setErro(mensagemErro(e)) } finally { setSalvando(false) }
  }

  return (
    <Cartao titulo={`Assinaturas (${assinaturas.length})`} acoes={pode && <Botao icone={<PenLine className="size-4" />} onClick={abrir}>Assinar</Botao>}>
      {aviso && assinaturas.length === 0 && <p className="mb-2 text-sm text-suave">{aviso}</p>}
      {assinaturas.length === 0 ? <p className="text-sm text-suave">Nenhuma assinatura.</p> : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {assinaturas.map((a) => (
            <li key={a.id} className="rounded-lg border border-borda p-3">
              <img src={a.imagem} alt={`Assinatura de ${a.nome}`} className="h-16 rounded bg-white object-contain" />
              <p className="mt-1 font-semibold">{a.nome}</p>
              <p className="text-sm text-suave">{a.papel}{a.documento ? ` · ${a.documento}` : ''}</p>
              <p className="text-xs text-suave">{a.registrado_em ? `Registrada em ${dataHora(a.registrado_em)}` : `Assinada no aparelho em ${dataHora(a.assinado_no_dispositivo_em)}`} <SeloSync estado={a._sync} compacto /></p>
              {a.hash_conteudo && <p className="mt-1 break-all font-mono text-[10px] text-suave" title="Resumo SHA-256 do conteúdo no momento da assinatura">SHA-256: {a.hash_conteudo}</p>}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 flex items-start gap-1 text-xs text-suave"><ShieldCheck className="mt-0.5 size-3.5 shrink-0" />Assinatura eletrônica simples: o sistema registra usuário, data e hora do servidor, IP, aparelho, localização (se permitida) e o resumo SHA-256 do conteúdo assinado. Não é assinatura com certificado ICP-Brasil.</p>
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo="Assinar"
        rodape={<><Botao variante="secundario" onClick={() => setAberto(false)}>Cancelar</Botao><Botao carregando={salvando} onClick={assinar}>Confirmar assinatura</Botao></>}>
        <div className="grid gap-3">
          {erro && <Alerta tipo="erro">{erro}</Alerta>}
          <Campo rotulo="Papel" obrigatorio>{(i) => <><Entrada id={i} list="papeis-assinatura" value={papel} maxLength={60} onChange={(e) => setPapel(e.target.value)} />
            <datalist id="papeis-assinatura">{PAPEIS.map((p) => <option key={p} value={p} />)}</datalist></>}</Campo>
          <Campo rotulo="Nome completo" obrigatorio>{(i) => <Entrada id={i} value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} />}</Campo>
          <Campo rotulo="Documento (CPF, CREA/CAU)" ajuda="Opcional">{(i) => <Entrada id={i} value={documento} maxLength={30} onChange={(e) => setDocumento(e.target.value)} />}</Campo>
          <AssinaturaPad aoMudar={setPng} />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={aceite} onChange={(e) => setAceite(e.target.checked)} />
            <span>Declaro que revisei o conteúdo de {descricao} e que as informações conferem. Estou ciente de que esta é uma assinatura eletrônica simples.</span>
          </label>
        </div>
      </Modal>
    </Cartao>
  )
}


/** Fotos de um registro para o PDF: cópia do aparelho ou download (se houver conexão) */
export async function fotosParaPdf(db: BancoLocal, entidadeId: string, online: boolean) {
  const arquivos = (await db.arquivos.where('entidade_id').equals(entidadeId).toArray()).filter((a) => !a.arquivado_em && a.tipo === 'foto')
    .sort((a, b) => (a.capturado_em ?? '').localeCompare(b.capturado_em ?? ''))
  return Promise.all(arquivos.map(async (a) => {
    let b = (await db.blobs.where('caminho').equals(a.caminho).first())?.blob
    if (!b && online) { const r = await baixarConteudo(a.caminho); b = r.data ?? undefined }
    return { arquivo: a, url: b ? URL.createObjectURL(b) : null }
  }))
}
