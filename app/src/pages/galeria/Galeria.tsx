import { ehAutor } from '../../lib/campo'
import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, Columns2, Images, MapPin } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as dataCurta, dataHora, hojeISO, numero } from '../../lib/format'
import { rotuloRdo } from '../../lib/rdo'
import { mensagemErro } from '../../lib/erros'
import { posicaoAtual } from '../../lib/imagem'
import type { Arquivo, Obra, Rdo } from '../../lib/types'
import { ETAPAS, Foto, useUrlArquivo } from '../../components/Anexos'
import { gravarMidia, VerMidia } from '../../components/Midia'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Carregando, Entrada, Modal, Selecao, Vazio } from '../../components/ui'

const ORIGEM: Record<string, string> = { obra: 'Galeria da obra', rdo: 'RDO', os: 'Ordem de serviço', atividade: 'Atividade', ocorrencia: 'Ocorrência' }
const ROTA: Record<string, string> = { rdo: '/rdos/', os: '/os/', atividade: '/atividades/', ocorrencia: '/ocorrencias/' }

function Midia({ a, className }: { a: Arquivo; className?: string }) {
  const { db, online } = useAuth()
  const { url, falhou } = useUrlArquivo(db, a, online)
  if (!url) return <div className={`flex items-center justify-center bg-superficie-2 text-xs text-suave ${className}`}>{falhou ? 'Indisponível offline' : 'Carregando…'}</div>
  return <VerMidia a={a} url={url} className={className} />
}

export function GaleriaObra({ obraId }: { obraId?: string }) {
  const { db, empresa, motor, sincronizarAgora, pode, session, membro } = useAuth()
  const [params, setParams] = useSearchParams()
  const entrada = useRef<HTMLInputElement>(null)
  const f = { obra: obraId ?? params.get('obra') ?? '', origem: params.get('origem') ?? '', etapa: params.get('etapa') ?? '', album: params.get('album') ?? '', tipo: params.get('tipo') ?? '', agrupar: params.get('agrupar') ?? 'rdo', de: params.get('de') ?? '', ate: params.get('ate') ?? '' }
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }) }
  const [aberta, setAberta] = useState<Arquivo | null>(null)
  const [edicao, setEdicao] = useState<{ legenda: string; etapa: string; album: string; motivo: string }>({ legenda: '', etapa: '', album: '', motivo: '' })
  const [envio, setEnvio] = useState<{ etapa: string; album: string }>({ etapa: '', album: '' })
  const [processando, setProcessando] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [comparar, setComparar] = useState<string[]>([])
  const [modoComparar, setModoComparar] = useState(false)

  const todos = useLiveQuery(() => (db && empresa ? db.arquivos.where('empresa_id').equals(empresa.id).toArray() : undefined) as Promise<Arquivo[] | undefined>, [db, empresa?.id])
  const obras = useLiveQuery(() => (db && empresa ? db.obras.where('empresa_id').equals(empresa.id).toArray() : []), [db, empresa?.id]) ?? []
  const nomeObra = useMemo(() => new Map(obras.map((o: Obra) => [o.id, o.nome])), [obras])
  const rdos = useLiveQuery(() => (db && empresa ? db.rdos.where('empresa_id').equals(empresa.id).toArray() : []), [db, empresa?.id]) ?? []
  const rdoPorId = useMemo(() => new Map((rdos as Rdo[]).map((r) => [r.id, r])), [rdos])
  const nomeAtividade = useMemo(() => new Map<string, string>((rdos as Rdo[]).flatMap((r) => (r.atividades ?? []).map((a): [string, string] => [`atividade:${a.id}`, a.descricao]))), [rdos])
  const rotuloAlbum = (al: string) => nomeAtividade.get(al) ?? (al.startsWith('atividade:') ? 'Atividade do RDO' : al)

  const midias = useMemo(() => (todos ?? []).filter((a) => !a.arquivado_em && a.tipo !== 'documento' && a.entidade !== 'documento'), [todos])
  const albuns = useMemo(() => [...new Set(midias.filter((a) => !f.obra || a.obra_id === f.obra).map((a) => a.album).filter(Boolean) as string[])].sort(), [midias, f.obra])
  const lista = useMemo(() => midias
    .filter((a) => !f.obra || a.obra_id === f.obra)
    .filter((a) => !f.origem || a.entidade === f.origem)
    .filter((a) => !f.etapa || a.etapa === f.etapa)
    .filter((a) => !f.album || a.album === f.album)
    .filter((a) => !f.tipo || a.tipo === f.tipo)
    .filter((a) => !f.de || (a.capturado_em ?? '') >= f.de)
    .filter((a) => !f.ate || (a.capturado_em ?? '').slice(0, 10) <= f.ate)
    .sort((a, b) => (b.capturado_em ?? '').localeCompare(a.capturado_em ?? '')), [midias, f.obra, f.origem, f.etapa, f.album, f.tipo, f.de, f.ate])

  const grupos = useMemo(() => {
    if (f.agrupar === 'nenhum') return [{ chave: 'todas', titulo: '', sub: '', link: '', itens: lista }]
    const m = new Map<string, { chave: string; titulo: string; sub: string; link: string; ordem: string; itens: Arquivo[] }>()
    for (const a of lista) {
      let chave: string, titulo: string, sub = '', link = '', ordem: string
      if (f.agrupar === 'rdo' && a.entidade === 'rdo') {
        const r = rdoPorId.get(a.entidade_id); chave = `rdo:${a.entidade_id}`
        titulo = r ? rotuloRdo(r) : 'RDO'; sub = r ? dataCurta(r.data) : ''; link = `/rdos/${a.entidade_id}`; ordem = r?.data ?? (a.capturado_em ?? '')
      } else if (f.agrupar === 'rdo') {
        chave = `ent:${a.entidade}`; titulo = ORIGEM[a.entidade] ?? 'Outras'; ordem = '0000'
      } else {
        const d = (a.capturado_em ?? '').slice(0, 10); chave = `dia:${d}`; titulo = d ? dataCurta(d) : 'Sem data'; ordem = d
      }
      if (!m.has(chave)) m.set(chave, { chave, titulo, sub, link, ordem, itens: [] })
      m.get(chave)!.itens.push(a)
    }
    return [...m.values()].sort((x, y) => y.ordem.localeCompare(x.ordem))
  }, [lista, f.agrupar, rdoPorId])

  if (!todos) return <Carregando />
  const podeEnviar = pode('galeria', 'criar') && membro?.perfis?.tipo !== 'cliente' && !!f.obra && !obras.find((o) => o.id === f.obra)?.arquivado_em
  const editavel = (a: Arquivo) => a.entidade === 'obra' && membro?.perfis?.tipo !== 'cliente' && (pode('galeria', 'editar') || ehAutor(a, session?.user.id ?? null))

  async function enviar(lista: FileList | null) {
    if (!lista?.length || !db || !motor || !empresa || !f.obra) return
    setErro(null)
    const pos = await posicaoAtual()
    const arqs = [...lista]
    for (let i = 0; i < arqs.length; i++) {
      setProcessando(`Preparando ${i + 1} de ${arqs.length}…`)
      try {
        await gravarMidia(db, motor, { empresa_id: empresa.id, obra_id: f.obra, entidade: 'obra', entidade_id: f.obra }, arqs[i],
          { etapa: (envio.etapa || null) as Arquivo['etapa'], album: envio.album.trim().slice(0, 80) || null }, pos)
      } catch (e) { setErro(`${arqs[i].name}: ${mensagemErro(e)}`) }
    }
    setProcessando(null)
    if (entrada.current) entrada.current.value = ''
    sincronizarAgora()
  }
  function abrir(a: Arquivo) {
    if (modoComparar) {
      setComparar((c) => (c.includes(a.id) ? c.filter((x) => x !== a.id) : [...c, a.id].slice(-2)))
      return
    }
    setAberta(a); setErro(null); setEdicao({ legenda: a.legenda ?? '', etapa: a.etapa ?? '', album: a.album ?? '', motivo: '' })
  }
  async function salvar() {
    if (!aberta || !motor) return
    await motor.editar('arquivos', aberta as never, { ...aberta, legenda: edicao.legenda.trim().slice(0, 500) || null, etapa: edicao.etapa || null, album: edicao.album.trim().slice(0, 80) || null } as never)
    setAberta(null); sincronizarAgora()
  }
  async function retirar() {
    if (!aberta || !motor) return
    if (edicao.motivo.trim().length < 5) { setErro('Informe o motivo (mínimo 5 caracteres).'); return }
    await motor.editar('arquivos', aberta as never, { ...aberta, arquivado_em: new Date().toISOString(), motivo_arquivamento: edicao.motivo.trim() } as never)
    setAberta(null); sincronizarAgora()
  }
  const par = comparar.map((id) => lista.find((a) => a.id === id)).filter(Boolean) as Arquivo[]

  return (
    <div>
      {!obraId && <Cabecalho titulo="Galeria de fotos e vídeos" subtitulo="Fotos da obra e de RDOs, OS, atividades e ocorrências" />}
      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-8">
        {!obraId && <Selecao aria-label="Obra" value={f.obra} onChange={(e) => set('obra', e.target.value)} className="col-span-2">
          <option value="">Todas as obras</option>
          {obras.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        </Selecao>}
        <Selecao aria-label="Filtrar por origem" value={f.origem} onChange={(e) => set('origem', e.target.value)}><option value="">Todas as origens</option>{Object.entries(ORIGEM).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>
        <Selecao aria-label="Filtrar por etapa" value={f.etapa} onChange={(e) => set('etapa', e.target.value)}><option value="">Antes, durante e depois</option>{Object.entries(ETAPAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>
        <Selecao aria-label="Filtrar por álbum" value={f.album} onChange={(e) => set('album', e.target.value)}><option value="">Todos os álbuns</option>{albuns.map((a) => <option key={a} value={a}>{rotuloAlbum(a)}</option>)}</Selecao>
        <Selecao aria-label="Fotos ou vídeos" value={f.tipo} onChange={(e) => set('tipo', e.target.value)}><option value="">Fotos e vídeos</option><option value="foto">Só fotos</option><option value="video">Só vídeos</option></Selecao>
        <Selecao aria-label="Agrupar" value={f.agrupar} onChange={(e) => set('agrupar', e.target.value)}><option value="rdo">Agrupar por RDO</option><option value="dia">Agrupar por dia</option><option value="nenhum">Sem agrupar</option></Selecao>
        <Entrada type="date" aria-label="Fotos a partir de" value={f.de} max={hojeISO()} onChange={(e) => set('de', e.target.value)} />
        <Entrada type="date" aria-label="Fotos até" value={f.ate} onChange={(e) => set('ate', e.target.value)} />
      </div>

      <div className="mb-3 flex flex-wrap items-end gap-2 rounded-xl border border-borda bg-superficie p-3">
        {podeEnviar ? <>
          <Campo rotulo="Etapa">{(i) => <Selecao id={i} value={envio.etapa} onChange={(e) => setEnvio({ ...envio, etapa: e.target.value })}><option value="">Sem etapa</option>{Object.entries(ETAPAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>}</Campo>
          <Campo rotulo="Álbum">{(i) => <><Entrada id={i} list="albuns-galeria" maxLength={80} value={envio.album} placeholder="Ex.: Fachada" onChange={(e) => setEnvio({ ...envio, album: e.target.value })} /><datalist id="albuns-galeria">{albuns.map((a) => <option key={a} value={a} />)}</datalist></>}</Campo>
          <input ref={entrada} type="file" accept="image/*,video/*" multiple className="hidden" aria-label="Selecionar fotos ou vídeos" onChange={(e) => enviar(e.target.files)} />
          <Botao icone={<Camera className="size-4" />} carregando={!!processando} onClick={() => entrada.current?.click()}>Fotografar / enviar</Botao>
        </> : <p className="text-sm text-suave">{f.obra ? 'Você pode ver as fotos desta obra.' : 'Selecione uma obra para enviar fotos e vídeos.'}</p>}
        <Botao className="ml-auto" variante={modoComparar ? 'primario' : 'secundario'} icone={<Columns2 className="size-4" />} onClick={() => { setModoComparar(!modoComparar); setComparar([]) }}>
          {modoComparar ? `Comparar (${comparar.length}/2)` : 'Comparar antes/depois'}</Botao>
      </div>
      {processando && <p className="mb-2 text-sm text-suave" role="status">{processando}</p>}
      {erro && !aberta && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
      {modoComparar && <p className="mb-2 text-sm text-suave">Toque em duas fotos para ver lado a lado.</p>}

      {lista.length === 0 ? <Vazio icone={<Images className="size-8" />} titulo="Nenhuma foto ou vídeo" texto={midias.length ? 'Ajuste os filtros para ver outras fotos.' : 'As fotos de RDOs, OS, atividades e ocorrências aparecem aqui automaticamente.'} /> : (
        <div className="grid gap-5">{grupos.map((g) => (
          <section key={g.chave} aria-label={g.titulo}>
            {g.titulo && <div className="mb-2 flex flex-wrap items-baseline gap-x-2 border-b border-borda pb-1">
              <h3 className="text-sm font-semibold">{g.link ? <Link className="hover:underline" to={g.link}>{g.titulo}</Link> : g.titulo}</h3>
              <span className="text-xs text-suave">{g.sub}{g.sub ? ' · ' : ''}{g.itens.filter((a) => a.tipo === 'foto').length} foto(s), {g.itens.filter((a) => a.tipo === 'video').length} vídeo(s)</span></div>}
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
          {g.itens.map((a) => (
            <div key={a.id} className={comparar.includes(a.id) ? 'rounded-lg ring-4 ring-primaria' : ''}>
              <Foto a={a} podeEditar={editavel(a)} aoAbrir={abrir} />
              <p className="mt-0.5 truncate px-1 text-[11px] text-suave">{f.agrupar === 'rdo' && a.entidade === 'rdo' ? '' : ORIGEM[a.entidade]}{!f.obra ? ` · ${nomeObra.get(a.obra_id) ?? ''}` : ''}{a.album ? ` · ${rotuloAlbum(a.album)}` : ''}</p>
            </div>))}
        </div></section>))}
        </div>)}

      <Modal aberto={par.length === 2 && modoComparar} aoFechar={() => setComparar([])} titulo="Comparação">
        <div className="grid grid-cols-2 gap-2">
          {[...par].sort((a, b) => (a.capturado_em ?? '').localeCompare(b.capturado_em ?? '')).map((a) => (
            <figure key={a.id}><Midia a={a} className="aspect-[3/4] w-full rounded-lg object-cover" />
              <figcaption className="mt-1 text-xs"><strong>{a.etapa ? ETAPAS[a.etapa] : 'Foto'}</strong> · {dataHora(a.capturado_em)}<br />{a.legenda}</figcaption></figure>))}
        </div>
      </Modal>

      <Modal aberto={!!aberta} aoFechar={() => setAberta(null)} titulo={aberta?.tipo === 'video' ? 'Vídeo' : 'Foto'}
        rodape={aberta && editavel(aberta) ? <><Botao variante="secundario" onClick={() => setAberta(null)}>Fechar</Botao><Botao onClick={salvar}>Salvar</Botao></> : undefined}>
        {aberta && <div className="grid gap-3">
          <Midia a={aberta} className="max-h-[50vh] w-full rounded-lg object-contain" />
          <dl className="grid grid-cols-2 gap-1 text-xs text-suave">
            <dt>Origem</dt><dd>{ROTA[aberta.entidade] ? <Link className="text-destaque underline" to={`${ROTA[aberta.entidade]}${aberta.entidade_id}`}>{ORIGEM[aberta.entidade]}</Link> : ORIGEM[aberta.entidade]}</dd>
            <dt>Obra</dt><dd>{nomeObra.get(aberta.obra_id) ?? '—'}</dd>
            <dt>Registrada em</dt><dd>{dataHora(aberta.capturado_em)}</dd>
            <dt>Tamanho</dt><dd>{numero(aberta.tamanho / 1024, 0)} KB{aberta.largura ? ` · ${aberta.largura} × ${aberta.altura} px` : ''}</dd>
            {aberta.latitude != null && <><dt>Local</dt><dd><a className="inline-flex items-center gap-1 text-destaque underline" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${aberta.latitude},${aberta.longitude}`}><MapPin className="size-3" />ver no mapa</a></dd></>}
            {aberta.sha256 && <><dt>SHA-256</dt><dd className="break-all font-mono">{aberta.sha256}</dd></>}
          </dl>
          {editavel(aberta) ? <>
            <Campo rotulo="Legenda">{(i) => <AreaTexto id={i} rows={2} maxLength={500} value={edicao.legenda} onChange={(e) => setEdicao({ ...edicao, legenda: e.target.value })} />}</Campo>
            <div className="grid grid-cols-2 gap-2">
              <Campo rotulo="Etapa">{(i) => <Selecao id={i} value={edicao.etapa} onChange={(e) => setEdicao({ ...edicao, etapa: e.target.value })}><option value="">Sem etapa</option>{Object.entries(ETAPAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>}</Campo>
              <Campo rotulo="Álbum">{(i) => <Entrada id={i} maxLength={80} value={edicao.album} onChange={(e) => setEdicao({ ...edicao, album: e.target.value })} />}</Campo>
            </div>
            <details className="rounded-lg border border-borda p-2 text-sm"><summary className="cursor-pointer">Retirar da galeria</summary>
              <p className="my-2 text-xs text-suave">O arquivo não é apagado: fica arquivado com o motivo.</p>
              {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
              <Campo rotulo="Motivo">{(i) => <Entrada id={i} value={edicao.motivo} onChange={(e) => setEdicao({ ...edicao, motivo: e.target.value })} />}</Campo>
              <Botao className="mt-2" variante="perigo" onClick={retirar}>Retirar</Botao></details>
          </> : <>{aberta.legenda && <p className="text-sm">{aberta.legenda}</p>}
            {aberta.entidade !== 'obra' && <p className="text-xs text-suave">Legenda e retirada são feitas no registro de origem.</p>}</>}
        </div>}
      </Modal>
    </div>
  )
}

export function GaleriaPagina() { return <GaleriaObra /> }
