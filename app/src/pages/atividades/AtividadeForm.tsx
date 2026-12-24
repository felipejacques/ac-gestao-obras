import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Save } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { mensagemErro } from '../../lib/erros'
import { podePlanejarAtividade, rotuloAtividade } from '../../lib/campo'
import { PRIORIDADES_OS, type Atividade, type ItemChecklist, type Obra } from '../../lib/types'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Carregando, Cartao, Entrada, Selecao, Vazio } from '../../components/ui'
import { Linhas } from '../rdo/RdoForm'
import { useContextoModulo } from './Atividades'

export function validarAtividade(a: Atividade): Record<string, string> {
  const e: Record<string, string> = {}
  if (!a.obra_id) e.obra_id = 'Selecione a obra.'
  if (a.titulo.trim().length < 3) e.titulo = 'Descreva a atividade (mínimo 3 caracteres).'
  if (a.data_inicio && a.data_fim && a.data_fim < a.data_inicio) e.data_fim = 'O término deve ser igual ou posterior ao início.'
  if (a.checklist.some((i) => !i.item.trim())) e.checklist = 'Preencha a descrição de todos os itens do checklist.'
  if (a.etiquetas.some((t) => t.length > 30)) e.etiquetas = 'Cada etiqueta pode ter até 30 caracteres.'
  if (a.etiquetas.length > 10) e.etiquetas = 'Use no máximo 10 etiquetas.'
  return e
}

export function AtividadeForm() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const { db, empresa, motor, sincronizarAgora } = useAuth()
  const ctx = useContextoModulo('atividades')
  const [a, setA] = useState<Atividade | null | undefined>(undefined)
  const [original, setOriginal] = useState<Atividade | null>(null)
  const [etiquetas, setEtiquetas] = useState('')
  const [erros, setErros] = useState<Record<string, string>>({})
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const obras = useLiveQuery(() => (db && empresa ? db.obras.where('empresa_id').equals(empresa.id).toArray() : undefined) as Promise<Obra[] | undefined>, [db, empresa?.id])
  const pessoas = useLiveQuery(() => (db && empresa ? db.diretorio.where('empresa_id').equals(empresa.id).sortBy('nome') : []), [db, empresa?.id]) ?? []

  useEffect(() => {
    if (!db || !empresa) return
    if (id) db.atividades.get(id).then((x) => { setA(x ? structuredClone(x) : null); setOriginal(x ?? null); setEtiquetas(x?.etiquetas.join(', ') ?? '') })
    else {
      const obra = params.get('obra') ?? ''
      // nova atividade entra no fim da coluna "A fazer"
      db.atividades.where('obra_id').equals(obra || '-').toArray().then((l) => setA({
        id: crypto.randomUUID(), empresa_id: empresa.id, obra_id: obra, versao: 0, numero: null, titulo: '', descricao: null, status: 'a_fazer',
        ordem: Math.max(0, ...l.filter((x) => x.status === 'a_fazer').map((x) => x.ordem)) + 1000, prioridade: 'media', responsavel_id: null, equipe: [],
        data_inicio: null, data_fim: null, percentual: 0, checklist: [], etiquetas: [], motivo_status: null, historico: [], arquivado_em: null, motivo_arquivamento: null,
      }))
    }
  }, [db, empresa?.id, id]) // eslint-disable-line

  if (a === undefined || !obras) return <Carregando />
  if (a === null) return <Vazio titulo="Atividade não encontrada" acao={<Link to="/atividades" className="text-destaque underline">Voltar</Link>} />
  if (id ? !podePlanejarAtividade(original!, ctx) : !(ctx.podeCriar && ctx.tipoPerfil === 'interno'))
    return <Vazio titulo="Sem permissão para esta ação" texto="Atividades são criadas e planejadas por usuários internos. Atividades concluídas ou canceladas precisam ser reabertas antes." />

  const set = (p: Partial<Atividade>) => setA({ ...a, ...p })
  const ativas = pessoas.filter((p) => p.ativo)

  async function salvar() {
    if (!motor || !a) return
    const tags = [...new Set(etiquetas.split(',').map((t) => t.trim()).filter(Boolean))]
    const x = { ...a, etiquetas: tags }
    const e = validarAtividade(x)
    setErros(e); setErro(null)
    if (Object.keys(e).length) return
    setSalvando(true)
    try {
      const limpo = { ...x, titulo: x.titulo.trim(), descricao: x.descricao?.trim() || null, equipe: x.equipe.filter((m) => m !== x.responsavel_id),
        checklist: x.checklist.map((i) => ({ ...i, item: i.item.trim() })) }
      if (id) await motor.editar('atividades', original as never, limpo as never)
      else await motor.criar('atividades', limpo as never)
      sincronizarAgora()
      nav(`/atividades/${a.id}`, { replace: true })
    } catch (err) { setErro(mensagemErro(err)) } finally { setSalvando(false) }
  }

  return (
    <div>
      <Cabecalho voltar={<Link to={id ? `/atividades/${id}` : a.obra_id ? `/obras/${a.obra_id}?aba=atividades` : '/atividades'} className="mb-1 inline-flex items-center gap-1 text-sm text-suave hover:text-texto"><ArrowLeft className="size-4" />Voltar</Link>}
        titulo={id ? `Editar ${rotuloAtividade(a)}` : 'Nova atividade'} />
      {erro && <div className="mb-3"><Alerta tipo="erro">{erro}</Alerta></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Atividade">
          <div className="grid gap-3">
            <Campo rotulo="Obra" obrigatorio erro={erros.obra_id}>{(i) => (
              <Selecao id={i} value={a.obra_id} disabled={!!id} onChange={(e) => set({ obra_id: e.target.value })}>
                <option value="">Selecione…</option>
                {obras.filter((x) => !x.arquivado_em || x.id === a.obra_id).sort((p, q) => p.nome.localeCompare(q.nome, 'pt-BR')).map((x) => <option key={x.id} value={x.id}>{x.nome}{x.codigo ? ` (${x.codigo})` : ''}</option>)}
              </Selecao>)}</Campo>
            <Campo rotulo="Título" obrigatorio erro={erros.titulo}>{(i) => <Entrada id={i} maxLength={200} value={a.titulo} placeholder="Ex.: Alvenaria do 2º pavimento – bloco A" onChange={(e) => set({ titulo: e.target.value })} />}</Campo>
            <Campo rotulo="Descrição">{(i) => <AreaTexto id={i} rows={4} maxLength={10000} value={a.descricao ?? ''} onChange={(e) => set({ descricao: e.target.value })} />}</Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Prioridade">{(i) => <Selecao id={i} value={a.prioridade} onChange={(e) => set({ prioridade: e.target.value as Atividade['prioridade'] })}>{Object.entries(PRIORIDADES_OS).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}</Selecao>}</Campo>
              <Campo rotulo="Etiquetas" ajuda="Separe por vírgula" erro={erros.etiquetas}>{(i) => <Entrada id={i} value={etiquetas} placeholder="Ex.: estrutura, térreo" onChange={(e) => setEtiquetas(e.target.value)} />}</Campo>
            </div>
          </div>
        </Cartao>
        <Cartao titulo="Equipe e prazo">
          <div className="grid gap-3">
            <Campo rotulo="Responsável">{(i) => (
              <Selecao id={i} value={a.responsavel_id ?? ''} onChange={(e) => set({ responsavel_id: e.target.value || null })}>
                <option value="">Sem responsável definido</option>
                {ativas.map((p) => <option key={p.id} value={p.id}>{p.nome}{p.cargo ? ` — ${p.cargo}` : ''}</option>)}
              </Selecao>)}</Campo>
            <fieldset>
              <legend className="rotulo">Equipe</legend>
              <div className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border border-borda p-2">
                {ativas.filter((p) => p.id !== a.responsavel_id).map((p) => (
                  <label key={p.id} className="flex min-h-10 items-center gap-2 text-sm">
                    <input type="checkbox" checked={a.equipe.includes(p.id)} onChange={(e) => set({ equipe: e.target.checked ? [...a.equipe, p.id] : a.equipe.filter((x) => x !== p.id) })} />
                    {p.nome}{p.cargo ? <span className="text-suave"> — {p.cargo}</span> : null}
                  </label>))}
                {ativas.length <= 1 && <p className="text-sm text-suave">Convide usuários em "Usuários e permissões" para montar equipes.</p>}
              </div>
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Início">{(i) => <Entrada id={i} type="date" value={a.data_inicio ?? ''} onChange={(e) => set({ data_inicio: e.target.value || null })} />}</Campo>
              <Campo rotulo="Término previsto" erro={erros.data_fim}>{(i) => <Entrada id={i} type="date" value={a.data_fim ?? ''} onChange={(e) => set({ data_fim: e.target.value || null })} />}</Campo>
            </div>
            <p className="text-xs text-suave">Colaboradores só veem as atividades em que são responsáveis ou fazem parte da equipe.</p>
          </div>
        </Cartao>
        <Cartao titulo="Checklist" className="lg:col-span-2">
          {erros.checklist && <div className="mb-2"><Alerta tipo="erro">{erros.checklist}</Alerta></div>}
          <Linhas<ItemChecklist> itens={a.checklist} aoMudar={(l) => set({ checklist: l })} vazio="Sem checklist. Para concluir, todos os itens precisam estar marcados." rotuloAdicionar="Adicionar item"
            novo={() => ({ id: crypto.randomUUID(), item: '', feito: false })}
            render={(it, s, n) => <Entrada value={it.item} maxLength={300} aria-label={`Item ${n + 1} do checklist`} placeholder="Ex.: Conferir prumo e nível" onChange={(e) => s({ item: e.target.value })} />} />
        </Cartao>
      </div>
      <div className="sticky bottom-16 z-20 -mx-3 mt-4 flex justify-end border-t border-borda bg-superficie/95 px-3 py-2 backdrop-blur md:bottom-0 md:mx-0 md:rounded-xl md:border">
        <Botao icone={<Save className="size-4" />} carregando={salvando} onClick={salvar}>{id ? 'Salvar alterações' : 'Criar atividade'}</Botao>
      </div>
    </div>
  )
}
