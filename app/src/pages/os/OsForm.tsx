import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Save } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { mensagemErro } from '../../lib/erros'
import { podePlanejar, rotuloOs, type ContextoOs } from '../../lib/os'
import { PRIORIDADES_OS, TIPOS_OS, type ItemChecklist, type Obra, type OrdemServico } from '../../lib/types'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Carregando, Cartao, Entrada, Selecao, Vazio } from '../../components/ui'
import { Linhas } from '../rdo/RdoForm'

export function useContextoOs(): ContextoOs {
  const { pode, membro } = useAuth()
  return {
    podeCriar: pode('os', 'criar'), podeEditar: pode('os', 'editar'), podeAprovar: pode('os', 'aprovar'),
    podeAssinar: pode('os', 'assinar'), podeCancelar: pode('os', 'cancelar'),
    tipoPerfil: (membro?.perfis?.tipo ?? null) as ContextoOs['tipoPerfil'], membroId: membro?.id ?? null,
  }
}

export function validarOs(o: OrdemServico): Record<string, string> {
  const e: Record<string, string> = {}
  if (!o.obra_id) e.obra_id = 'Selecione a obra.'
  if (o.titulo.trim().length < 3) e.titulo = 'Descreva o serviço (mínimo 3 caracteres).'
  if (o.data_prevista && o.prazo && o.prazo < o.data_prevista) e.prazo = 'O prazo deve ser igual ou posterior à data prevista.'
  if (o.checklist.some((i) => !i.item.trim())) e.checklist = 'Preencha a descrição de todos os itens do checklist.'
  return e
}

export function OsForm() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const { db, empresa, motor, sincronizarAgora } = useAuth()
  const ctx = useContextoOs()
  const [o, setO] = useState<OrdemServico | null | undefined>(undefined)
  const [original, setOriginal] = useState<OrdemServico | null>(null)
  const [erros, setErros] = useState<Record<string, string>>({})
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const obras = useLiveQuery(() => (db && empresa ? db.obras.where('empresa_id').equals(empresa.id).toArray() : undefined) as Promise<Obra[] | undefined>, [db, empresa?.id])
  const pessoas = useLiveQuery(() => (db && empresa ? db.diretorio.where('empresa_id').equals(empresa.id).sortBy('nome') : []), [db, empresa?.id]) ?? []

  useEffect(() => {
    if (!db || !empresa) return
    if (id) db.os.get(id).then((x) => { setO(x ? structuredClone(x) : null); setOriginal(x ?? null) })
    else setO({
      id: crypto.randomUUID(), empresa_id: empresa.id, obra_id: params.get('obra') ?? '', versao: 0, numero: null,
      titulo: '', descricao: null, tipo: 'execucao', prioridade: 'media', responsavel_id: null, equipe: [], data_prevista: null, prazo: null,
      local: null, status: 'aberta', motivo_status: null, checklist: [], materiais: [], relato_execucao: null, pendencias: null,
      execucao: [], tempo_execucao_min: 0, iniciado_em: null, finalizado_em: null, arquivado_em: null, motivo_arquivamento: null,
    })
  }, [db, empresa?.id, id]) // eslint-disable-line

  if (o === undefined || !obras) return <Carregando />
  if (o === null) return <Vazio titulo="OS não encontrada" acao={<Link to="/os" className="text-destaque underline">Voltar</Link>} />
  if (id ? !podePlanejar(original!, ctx) : !(ctx.podeCriar && ctx.tipoPerfil === 'interno'))
    return <Vazio titulo="Sem permissão para esta ação" texto="Ordens de serviço são abertas e planejadas por usuários internos. OS encerradas não podem ser alteradas." />

  const set = (p: Partial<OrdemServico>) => setO({ ...o, ...p })
  const ativas = pessoas.filter((p) => p.ativo)

  async function salvar() {
    if (!motor || !o) return
    const e = validarOs(o)
    setErros(e); setErro(null)
    if (Object.keys(e).length) return
    setSalvando(true)
    try {
      const limpo = { ...o, titulo: o.titulo.trim(), descricao: o.descricao?.trim() || null, local: o.local?.trim() || null,
        equipe: o.equipe.filter((m) => m !== o.responsavel_id), checklist: o.checklist.map((i) => ({ ...i, item: i.item.trim() })) }
      if (id) await motor.editar('os', original as never, limpo as never)
      else await motor.criar('os', limpo as never)
      sincronizarAgora()
      nav(`/os/${o.id}`, { replace: true })
    } catch (err) { setErro(mensagemErro(err)) } finally { setSalvando(false) }
  }

  return (
    <div>
      <Cabecalho voltar={<Link to={id ? `/os/${id}` : o.obra_id ? `/obras/${o.obra_id}?aba=os` : '/os'} className="mb-1 inline-flex items-center gap-1 text-sm text-suave hover:text-texto"><ArrowLeft className="size-4" />Voltar</Link>}
        titulo={id ? `Editar ${rotuloOs(o)}` : 'Nova ordem de serviço'} />
      {erro && <div className="mb-3"><Alerta tipo="erro">{erro}</Alerta></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Serviço">
          <div className="grid gap-3">
            <Campo rotulo="Obra" obrigatorio erro={erros.obra_id}>{(i) => (
              <Selecao id={i} value={o.obra_id} disabled={!!id} onChange={(e) => set({ obra_id: e.target.value })}>
                <option value="">Selecione…</option>
                {obras.filter((x) => !x.arquivado_em || x.id === o.obra_id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((x) => <option key={x.id} value={x.id}>{x.nome}{x.codigo ? ` (${x.codigo})` : ''}</option>)}
              </Selecao>)}</Campo>
            <Campo rotulo="Serviço a executar" obrigatorio erro={erros.titulo}>{(i) => <Entrada id={i} maxLength={200} value={o.titulo} placeholder="Ex.: Instalar quadro de distribuição do bloco B" onChange={(e) => set({ titulo: e.target.value })} />}</Campo>
            <Campo rotulo="Descrição / instruções">{(i) => <AreaTexto id={i} rows={4} maxLength={10000} value={o.descricao ?? ''} onChange={(e) => set({ descricao: e.target.value })} />}</Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Tipo">{(i) => <Selecao id={i} value={o.tipo} onChange={(e) => set({ tipo: e.target.value })}>{Object.entries(TIPOS_OS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>}</Campo>
              <Campo rotulo="Prioridade">{(i) => <Selecao id={i} value={o.prioridade} onChange={(e) => set({ prioridade: e.target.value as OrdemServico['prioridade'] })}>{Object.entries(PRIORIDADES_OS).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}</Selecao>}</Campo>
            </div>
            <Campo rotulo="Local na obra">{(i) => <Entrada id={i} maxLength={200} value={o.local ?? ''} placeholder="Ex.: Bloco B, térreo" onChange={(e) => set({ local: e.target.value })} />}</Campo>
          </div>
        </Cartao>
        <Cartao titulo="Equipe e prazo">
          <div className="grid gap-3">
            <Campo rotulo="Responsável" ajuda="Quem executa e registra a OS em campo.">{(i) => (
              <Selecao id={i} value={o.responsavel_id ?? ''} onChange={(e) => set({ responsavel_id: e.target.value || null })}>
                <option value="">Sem responsável definido</option>
                {ativas.map((p) => <option key={p.id} value={p.id}>{p.nome}{p.cargo ? ` — ${p.cargo}` : ''}</option>)}
              </Selecao>)}</Campo>
            <fieldset>
              <legend className="rotulo">Equipe de apoio</legend>
              <div className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border border-borda p-2">
                {ativas.filter((p) => p.id !== o.responsavel_id).map((p) => (
                  <label key={p.id} className="flex min-h-10 items-center gap-2 text-sm">
                    <input type="checkbox" checked={o.equipe.includes(p.id)} onChange={(e) => set({ equipe: e.target.checked ? [...o.equipe, p.id] : o.equipe.filter((x) => x !== p.id) })} />
                    {p.nome}{p.cargo ? <span className="text-suave"> — {p.cargo}</span> : null}
                  </label>))}
                {ativas.length <= 1 && <p className="text-sm text-suave">Convide usuários em "Usuários e permissões" para montar equipes.</p>}
              </div>
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Data prevista">{(i) => <Entrada id={i} type="date" value={o.data_prevista ?? ''} onChange={(e) => set({ data_prevista: e.target.value || null })} />}</Campo>
              <Campo rotulo="Prazo" erro={erros.prazo}>{(i) => <Entrada id={i} type="date" value={o.prazo ?? ''} onChange={(e) => set({ prazo: e.target.value || null })} />}</Campo>
            </div>
            <p className="text-xs text-suave">Colaboradores só veem as OS em que são responsáveis ou fazem parte da equipe, e precisam estar vinculados à obra.</p>
          </div>
        </Cartao>
        <Cartao titulo="Checklist de execução" className="lg:col-span-2">
          {erros.checklist && <div className="mb-2"><Alerta tipo="erro">{erros.checklist}</Alerta></div>}
          <Linhas<ItemChecklist> itens={o.checklist} aoMudar={(l) => set({ checklist: l })} vazio="Sem checklist. Itens ajudam a conferir a execução em campo." rotuloAdicionar="Adicionar item"
            novo={() => ({ id: crypto.randomUUID(), item: '', feito: false })}
            render={(it, s, n) => <Entrada value={it.item} maxLength={300} aria-label={`Item ${n + 1} do checklist`} placeholder="Ex.: Conferir aterramento" onChange={(e) => s({ item: e.target.value })} />} />
        </Cartao>
      </div>
      <div className="sticky bottom-16 z-20 -mx-3 mt-4 flex justify-end border-t border-borda bg-superficie/95 px-3 py-2 backdrop-blur md:bottom-0 md:mx-0 md:rounded-xl md:border">
        <Botao icone={<Save className="size-4" />} carregando={salvando} onClick={salvar}>{id ? 'Salvar alterações' : 'Abrir OS'}</Botao>
      </div>
    </div>
  )
}
