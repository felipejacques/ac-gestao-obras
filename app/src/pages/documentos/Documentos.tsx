import { pedirPersistencia } from '../../offline/armazenamento'
import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, Download, Eye, FileText, FileUp, History, Upload } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fmtData, dataHora, hojeISO, numero } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { sha256Hex } from '../../lib/imagem'
import { caminhoArquivo } from '../../lib/rdo'
import { supabase } from '../../lib/supabase'
import { CATEGORIAS_DOC, type Arquivo, type Documento } from '../../lib/types'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Carregando, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'

export const LIMITE_DOCUMENTO = 50 * 1024 * 1024

/** Situação da validade: vencido, vence em até 30 dias ou em dia */
export function situacaoValidade(validade: string | null, hoje: string): 'vencido' | 'vencendo' | null {
  if (!validade) return null
  if (validade < hoje) return 'vencido'
  const limite = new Date(`${hoje}T12:00:00`); limite.setDate(limite.getDate() + 30)
  return validade <= limite.toISOString().slice(0, 10) ? 'vencendo' : null
}

export const tamanhoArquivo = (b: number) => (b < 1024 ? `${b} bytes` : b < 1024 * 1024 ? `${numero(b / 1024, 0)} KB` : `${numero(b / 1024 / 1024, 1)} MB`)
const extensao = (nome: string) => /\.([a-z0-9]{1,6})$/i.exec(nome)?.[1]?.toLowerCase() ?? 'bin'

interface Formulario { titulo: string; categoria: string; revisao: string; validade: string; descricao: string; visivel_cliente: boolean; arquivo: File | null }

export function DocumentosObra({ obraId }: { obraId?: string }) {
  const { db, empresa, motor, sincronizarAgora, pode, membro, online } = useAuth()
  const [params, setParams] = useSearchParams()
  const f = { obra: obraId ?? params.get('obra') ?? '', categoria: params.get('categoria') ?? '', busca: params.get('q') ?? '' }
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }) }
  const entrada = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState<Formulario | null>(null)
  const [origem, setOrigem] = useState<Documento | null>(null)
  const [versoes, setVersoes] = useState<Documento | null>(null)
  const [arquivar, setArquivar] = useState<Documento | null>(null)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [baixando, setBaixando] = useState<string | null>(null)

  const docs = useLiveQuery(() => (db && empresa ? db.documentos.where('empresa_id').equals(empresa.id).toArray() : undefined) as Promise<Documento[] | undefined>, [db, empresa?.id])
  const arquivos = useLiveQuery(() => (db && empresa ? db.arquivos.where('entidade').equals('documento').filter((a) => a.empresa_id === empresa.id).toArray() : []), [db, empresa?.id]) ?? []
  const obras = useLiveQuery(() => (db && empresa ? db.obras.where('empresa_id').equals(empresa.id).toArray() : []), [db, empresa?.id]) ?? []
  const arq = useMemo(() => new Map(arquivos.map((a) => [a.id, a])), [arquivos])
  const nomeObra = useMemo(() => new Map(obras.map((o) => [o.id, o.nome])), [obras])
  const hoje = hojeISO()

  // versão vigente = a mais nova de cada documento (não depende da ordem em que as cópias chegaram ao aparelho)
  const ultima = useMemo(() => {
    const m = new Map<string, number>()
    for (const d of docs ?? []) { const k = d.documento_origem_id ?? d.id; m.set(k, Math.max(m.get(k) ?? 0, d.versao_doc)) }
    return m
  }, [docs])
  const substituido = (d: Documento) => !!d.substituido_por || (ultima.get(d.documento_origem_id ?? d.id) ?? 0) > d.versao_doc
  const vigentes = useMemo(() => (docs ?? [])
    .filter((d) => !substituido(d) && !d.arquivado_em && (!f.obra || d.obra_id === f.obra) && (!f.categoria || d.categoria === f.categoria))
    .filter((d) => !f.busca || `${d.titulo} ${d.descricao ?? ''} ${d.revisao ?? ''}`.toLowerCase().includes(f.busca.toLowerCase()))
    .sort((a, b) => a.categoria.localeCompare(b.categoria) || a.titulo.localeCompare(b.titulo, 'pt-BR')), [docs, ultima, f.obra, f.categoria, f.busca]) // eslint-disable-line

  if (!docs) return <Carregando />
  const interno = membro?.perfis?.tipo !== 'cliente'
  const podeEnviar = interno && pode('documentos', 'criar') && !!f.obra && !obras.find((o) => o.id === f.obra)?.arquivado_em
  const historicoDe = (d: Documento) => docs.filter((x) => (x.documento_origem_id ?? x.id) === (d.documento_origem_id ?? d.id)).sort((a, b) => b.versao_doc - a.versao_doc)

  function novo(base?: Documento) {
    setErro(null); setOrigem(base ?? null)
    setForm(base ? { titulo: base.titulo, categoria: base.categoria, revisao: '', validade: base.validade ?? '', descricao: base.descricao ?? '', visivel_cliente: base.visivel_cliente, arquivo: null }
      : { titulo: '', categoria: 'projeto', revisao: '', validade: '', descricao: '', visivel_cliente: false, arquivo: null })
  }
  async function salvar() {
    if (!form || !db || !motor || !empresa) return
    const obra = origem?.obra_id ?? f.obra
    if (!form.arquivo) return setErro('Selecione o arquivo.')
    if (form.arquivo.size > LIMITE_DOCUMENTO) return setErro('Arquivo acima de 50 MB.')
    if (form.titulo.trim().length < 3) return setErro('Informe o título (mínimo 3 caracteres).')
    setSalvando(true); setErro(null)
    try {
      const docId = crypto.randomUUID(), arqId = crypto.randomUUID()
      const caminho = caminhoArquivo(empresa.id, obra, 'documento', docId, arqId, extensao(form.arquivo.name))
      const sha = await sha256Hex(form.arquivo)
      await db.blobs.put({ id: arqId, caminho, blob: form.arquivo, enviado: false, criado_em: new Date().toISOString() })
      void pedirPersistencia()
      const a: Arquivo = { id: arqId, empresa_id: empresa.id, obra_id: obra, entidade: 'documento', entidade_id: docId, tipo: 'documento', caminho,
        nome: form.arquivo.name.slice(0, 200), mime: form.arquivo.type || 'application/octet-stream', tamanho: form.arquivo.size, sha256: sha, legenda: null,
        latitude: null, longitude: null, capturado_em: new Date().toISOString(), largura: null, altura: null, arquivado_em: null, motivo_arquivamento: null, versao: 0 }
      await motor.criar('arquivos', a as never)
      const d: Documento = { id: docId, empresa_id: empresa.id, obra_id: obra, titulo: form.titulo.trim(), categoria: form.categoria, descricao: form.descricao.trim() || null,
        revisao: form.revisao.trim() || null, versao_doc: origem ? origem.versao_doc + 1 : 1, documento_origem_id: origem ? (origem.documento_origem_id ?? origem.id) : null,
        substituido_por: null, validade: form.validade || null, visivel_cliente: form.visivel_cliente, arquivo_id: arqId, arquivado_em: null, motivo_arquivamento: null,
        versao: 0, criado_em: new Date().toISOString() }
      await motor.criar('documentos', d as never)
      setForm(null); sincronizarAgora()
    } catch (e) { setErro(mensagemErro(e)) } finally { setSalvando(false) }
  }
  async function baixar(d: Documento) {
    const a = arq.get(d.arquivo_id)
    if (!a || !db) { setErro('Arquivo ainda não sincronizado neste aparelho.'); return }
    setBaixando(d.id); setErro(null)
    try {
      let b = (await db.blobs.where('caminho').equals(a.caminho).first())?.blob
      if (!b) {
        if (!online) throw new Error('Sem conexão: o arquivo não está guardado neste aparelho.')
        const r = await supabase.storage.from('empresa').download(a.caminho)
        if (r.error || !r.data) throw new Error(r.error?.message ?? 'Falha ao baixar')
        b = r.data
        await db.blobs.put({ id: a.id, caminho: a.caminho, blob: b, enviado: true, criado_em: new Date().toISOString() })
      }
      const { baixarArquivo } = await import('../../lib/baixar')
      await baixarArquivo(b, a.nome ?? `${d.titulo}.${extensao(a.caminho)}`)
    } catch (e) { setErro(mensagemErro(e)) } finally { setBaixando(null) }
  }
  async function confirmarArquivo() {
    if (!arquivar || !motor) return
    if (motivo.trim().length < 5) { setErro('Informe a justificativa (mínimo 5 caracteres).'); return }
    await motor.editar('documentos', arquivar as never, { ...arquivar, arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo.trim() } as never)
    setArquivar(null); sincronizarAgora()
  }
  async function alternarCliente(d: Documento) {
    if (!motor) return
    await motor.editar('documentos', d as never, { ...d, visivel_cliente: !d.visivel_cliente } as never)
    sincronizarAgora()
  }

  return (
    <div>
      {!obraId && <Cabecalho titulo="Documentos" subtitulo="Projetos, contratos, ART/RRT, licenças e laudos, com controle de versões" />}
      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4">
        {!obraId && <Selecao aria-label="Obra" value={f.obra} onChange={(e) => set('obra', e.target.value)} className="col-span-2 md:col-span-1">
          <option value="">Todas as obras</option>
          {obras.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>}
        <Selecao aria-label="Categoria" value={f.categoria} onChange={(e) => set('categoria', e.target.value)}><option value="">Todas as categorias</option>{Object.entries(CATEGORIAS_DOC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>
        <Entrada type="search" aria-label="Buscar documento" placeholder="Buscar…" value={f.busca} onChange={(e) => set('q', e.target.value)} />
        {podeEnviar ? <Botao icone={<Upload className="size-4" />} onClick={() => novo()}>Enviar documento</Botao>
          : interno && pode('documentos', 'criar') && <p className="self-center text-sm text-suave">Selecione uma obra para enviar.</p>}
      </div>
      {erro && !form && !arquivar && <div className="mb-3"><Alerta tipo="erro">{erro}</Alerta></div>}
      {vigentes.length === 0 ? <Vazio icone={<FileText className="size-8" />} titulo="Nenhum documento" texto={docs.length ? 'Ajuste os filtros.' : 'Envie projetos, contratos e licenças da obra.'} /> : (
        <ul className="grid gap-2">
          {vigentes.map((d) => {
            const a = arq.get(d.arquivo_id)
            const val = situacaoValidade(d.validade, hoje)
            const n = historicoDe(d).length
            return (
              <li key={d.id} className="rounded-xl border border-borda bg-superficie p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{d.titulo}{d.revisao && <span className="ml-1 text-suave">({d.revisao})</span>}</p>
                    <p className="text-xs text-suave">{CATEGORIAS_DOC[d.categoria] ?? d.categoria}{!f.obra ? ` · ${nomeObra.get(d.obra_id) ?? ''}` : ''} · versão {d.versao_doc}
                      {a ? ` · ${a.nome ?? ''} · ${tamanhoArquivo(a.tamanho)}` : ''}{d.criado_em ? ` · ${dataHora(d.criado_em)}` : ''}</p>
                    <p className="mt-1 flex flex-wrap gap-1">
                      {d.validade && <Selo className={val === 'vencido' ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200' : val === 'vencendo' ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200' : 'bg-superficie-2 text-suave'}>
                        {val === 'vencido' ? 'Vencido em ' : 'Válido até '}{fmtData(d.validade)}</Selo>}
                      {d.visivel_cliente && <Selo className="bg-superficie-2 text-suave"><Eye className="mr-1 inline size-3" />Visível ao cliente</Selo>}
                      <SeloSync estado={d._sync} compacto />
                    </p>
                    {d.descricao && <p className="mt-1 text-sm">{d.descricao}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Botao variante="secundario" icone={<Download className="size-4" />} carregando={baixando === d.id} onClick={() => baixar(d)}>Baixar</Botao>
                    {n > 1 && <Botao variante="fantasma" icone={<History className="size-4" />} onClick={() => setVersoes(d)}>{n} versões</Botao>}
                    {interno && pode('documentos', 'editar') && <Botao variante="fantasma" icone={<FileUp className="size-4" />} onClick={() => novo(d)}>Nova versão</Botao>}
                    {interno && pode('documentos', 'editar') && <Botao variante="fantasma" onClick={() => alternarCliente(d)}>{d.visivel_cliente ? 'Ocultar do cliente' : 'Liberar ao cliente'}</Botao>}
                    {interno && pode('documentos', 'arquivar') && <Botao variante="fantasma" icone={<Archive className="size-4" />} onClick={() => { setArquivar(d); setMotivo(''); setErro(null) }}>Arquivar</Botao>}
                  </div>
                </div>
              </li>)
          })}
        </ul>)}

      <Modal aberto={!!form} aoFechar={() => setForm(null)} titulo={origem ? `Nova versão: ${origem.titulo}` : 'Enviar documento'}
        rodape={<><Botao variante="secundario" onClick={() => setForm(null)}>Cancelar</Botao><Botao carregando={salvando} onClick={salvar}>Enviar</Botao></>}>
        {form && <div className="grid gap-3">
          {erro && <Alerta tipo="erro">{erro}</Alerta>}
          {origem && <p className="text-sm text-suave">A versão {origem.versao_doc} continua disponível no histórico, marcada como substituída.</p>}
          <div>
            <input ref={entrada} type="file" className="hidden" aria-label="Selecionar arquivo" onChange={(e) => setForm({ ...form, arquivo: e.target.files?.[0] ?? null,
              titulo: form.titulo || (e.target.files?.[0]?.name.replace(/\.[^.]+$/, '') ?? '') })} />
            <Botao variante="secundario" icone={<Upload className="size-4" />} onClick={() => entrada.current?.click()}>{form.arquivo ? 'Trocar arquivo' : 'Escolher arquivo'}</Botao>
            {form.arquivo && <p className="mt-1 text-sm">{form.arquivo.name} · {tamanhoArquivo(form.arquivo.size)}</p>}
            <p className="mt-1 text-xs text-suave">PDF, DWG, imagens, planilhas e outros, até 50 MB. O arquivo fica no aparelho e é enviado ao sincronizar.</p>
          </div>
          <Campo rotulo="Título" obrigatorio>{(i) => <Entrada id={i} maxLength={200} value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} />}</Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Categoria">{(i) => <Selecao id={i} value={form.categoria} disabled={!!origem} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>{Object.entries(CATEGORIAS_DOC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>}</Campo>
            <Campo rotulo="Revisão" ajuda="Ex.: R01">{(i) => <Entrada id={i} maxLength={20} value={form.revisao} onChange={(e) => setForm({ ...form, revisao: e.target.value })} />}</Campo>
          </div>
          <Campo rotulo="Validade" ajuda="Para licenças, alvarás, laudos e ART: o app avisa 30 dias antes.">{(i) => <Entrada id={i} type="date" value={form.validade} onChange={(e) => setForm({ ...form, validade: e.target.value })} />}</Campo>
          <Campo rotulo="Descrição">{(i) => <AreaTexto id={i} rows={2} maxLength={5000} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} />}</Campo>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.visivel_cliente} onChange={(e) => setForm({ ...form, visivel_cliente: e.target.checked })} />Visível para o cliente</label>
        </div>}
      </Modal>
      <Modal aberto={!!versoes} aoFechar={() => setVersoes(null)} titulo="Versões do documento">
        {versoes && <ul className="grid gap-2">{historicoDe(versoes).map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-borda p-2 text-sm">
            <span><strong>Versão {d.versao_doc}</strong>{d.revisao ? ` (${d.revisao})` : ''} · {dataHora(d.criado_em)}{substituido(d) ? <span className="text-suave"> · substituída</span> : <span className="text-emerald-700"> · vigente</span>}</span>
            <Botao variante="fantasma" icone={<Download className="size-4" />} carregando={baixando === d.id} onClick={() => baixar(d)}>Baixar</Botao>
          </li>))}</ul>}
      </Modal>
      <Modal aberto={!!arquivar} aoFechar={() => setArquivar(null)} titulo="Arquivar documento"
        rodape={<><Botao variante="secundario" onClick={() => setArquivar(null)}>Cancelar</Botao><Botao onClick={confirmarArquivo}>Arquivar</Botao></>}>
        <p className="mb-3 text-sm">O documento não é excluído: sai da lista e fica no histórico com a justificativa.</p>
        {erro && <div className="mb-2"><Alerta tipo="erro">{erro}</Alerta></div>}
        <Campo rotulo="Justificativa" obrigatorio>{(i) => <AreaTexto id={i} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
      </Modal>
    </div>
  )
}

export function DocumentosPagina() { return <DocumentosObra /> }
