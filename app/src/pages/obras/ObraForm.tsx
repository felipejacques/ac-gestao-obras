import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, LocateFixed, Save } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { STATUS_OBRA, type Obra, type ObraFinanceiro } from '../../lib/types'
import { UFS } from '../../lib/documentos'
import { parseNumeroBR, numero } from '../../lib/format'
import { validarObra } from '../../lib/obras'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Carregando, Cartao, Entrada, Selecao, Vazio } from '../../components/ui'

const VAZIA = (empresaId: string): Obra => ({
  id: crypto.randomUUID(), empresa_id: empresaId, versao: 0, codigo: null, nome: '', cliente_id: '', categoria_id: null,
  numero_contrato: null, numero_pedido: null, numero_proposta: null, endereco: null, cidade: null, estado: null,
  latitude: null, longitude: null, responsavel_tecnico: null, crea: null, art_rrt: null, gestor_id: null, supervisor_id: null,
  data_inicio_prevista: null, data_inicio_real: null, data_conclusao_prevista: null, data_conclusao_real: null,
  escopo: null, observacoes: null, status: 'prevista', percentual_conclusao: 0, arquivado_em: null, motivo_arquivamento: null,
})

const vazioNulo = (v: string) => (v.trim() === '' ? null : v)

export function ObraForm() {
  const { id } = useParams()
  const editando = Boolean(id)
  const { db, empresa, motor, pode, sincronizarAgora } = useAuth()
  const nav = useNavigate()
  const [obra, setObra] = useState<Obra | null | undefined>(undefined)
  const [original, setOriginal] = useState<Obra | null>(null)
  const [fin, setFin] = useState<{ valor: string; orcamento: string }>({ valor: '', orcamento: '' })
  const [finOriginal, setFinOriginal] = useState<ObraFinanceiro | null>(null)
  const [erros, setErros] = useState<Record<string, string>>({})
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [localizando, setLocalizando] = useState(false)

  const podeFin = pode('financeiro', 'editar')
  const clientes = useLiveQuery(() => (db && empresa ? db.clientes.where('empresa_id').equals(empresa.id).filter((c) => !c.arquivado_em).sortBy('nome') : []), [db, empresa?.id]) ?? []
  const temCronograma = (useLiveQuery(() => (db && id ? db.cronograma.where('obra_id').equals(id).filter((t) => !t.arquivado_em && t.tipo !== 'grupo').count() : 0), [db, id]) ?? 0) > 0
  const percentualAtual = useLiveQuery(() => (db && id ? db.obras.get(id).then((o) => o?.percentual_conclusao) : undefined), [db, id])
  const categorias = useLiveQuery(() => (db && empresa ? db.categorias.where('empresa_id').equals(empresa.id).filter((c) => c.ativo).sortBy('ordem') : []), [db, empresa?.id]) ?? []
  const pessoas = useLiveQuery(() => (db && empresa ? db.diretorio.where('empresa_id').equals(empresa.id).filter((p) => p.ativo).sortBy('nome') : []), [db, empresa?.id]) ?? []

  useEffect(() => {
    if (!db || !empresa) return
    if (!id) { setObra(VAZIA(empresa.id)); return }
    db.obras.get(id).then((o) => { setObra(o ?? null); setOriginal(o ?? null) })
    db.financeiro.get(id).then((f) => {
      setFinOriginal(f ?? null)
      setFin({ valor: f?.valor_contratado != null ? numero(f.valor_contratado, 2) : '', orcamento: f?.orcamento_previsto != null ? numero(f.orcamento_previsto, 2) : '' })
    })
  }, [db, empresa, id])

  if (obra === undefined) return <Carregando />
  if (obra === null) return <Vazio titulo="Obra não encontrada" texto="Ela pode não estar sincronizada neste dispositivo ou você não tem acesso." />
  if (!pode('obras', editando ? 'editar' : 'criar')) return <Vazio titulo="Sem permissão" texto="Seu perfil não permite esta ação." />

  const set = <K extends keyof Obra>(k: K, v: Obra[K]) => setObra((o) => (o ? { ...o, [k]: v } : o))
  const txt = (k: keyof Obra) => ({ value: (obra[k] as string | null) ?? '', onChange: (e: { target: { value: string } }) => set(k, vazioNulo(e.target.value) as never) })

  function localizar() {
    if (!navigator.geolocation) return setErroGeral('Este dispositivo não informa a localização.')
    setLocalizando(true)
    navigator.geolocation.getCurrentPosition(
      (p) => { setObra((o) => o && { ...o, latitude: +p.coords.latitude.toFixed(6), longitude: +p.coords.longitude.toFixed(6) }); setLocalizando(false) },
      () => { setErroGeral('Não foi possível obter a localização (permissão negada ou sinal indisponível).'); setLocalizando(false) },
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!obra || !motor || !empresa) return
    setErroGeral(null)
    const v = validarObra(obra)
    const valor = fin.valor ? parseNumeroBR(fin.valor) : null
    const orc = fin.orcamento ? parseNumeroBR(fin.orcamento) : null
    if (fin.valor && (valor === null || valor < 0)) v.valor = 'Valor inválido.'
    if (fin.orcamento && (orc === null || orc < 0)) v.orcamento = 'Valor inválido.'
    setErros(v)
    if (Object.keys(v).length) { setErroGeral('Corrija os campos destacados.'); return }
    setSalvando(true)
    try {
      const cli = clientes.find((c) => c.id === obra.cliente_id)
      const cat = categorias.find((c) => c.id === obra.categoria_id)
      const completo = { ...obra, percentual_conclusao: Number(obra.percentual_conclusao), cliente_nome: cli?.nome ?? obra.cliente_nome, categoria_nome: cat?.nome ?? null }
      if (editando && original) await motor.editar('obras', original as never, completo as never)
      else await motor.criar('obras', completo as never)

      if (podeFin && (valor !== (finOriginal?.valor_contratado ?? null) || orc !== (finOriginal?.orcamento_previsto ?? null))) {
        const novoFin = { id: obra.id, obra_id: obra.id, empresa_id: empresa.id, valor_contratado: valor, orcamento_previsto: orc, versao: finOriginal?.versao ?? 0 }
        if (finOriginal) await motor.editar('financeiro', finOriginal as never, { ...finOriginal, ...novoFin } as never)
        else await motor.criar('financeiro', novoFin as never)
      }
      sincronizarAgora()
      nav(`/obras/${obra.id}`, { replace: true })
    } catch (err) {
      setErroGeral(String((err as Error).message ?? err))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form onSubmit={salvar} noValidate>
      <Cabecalho titulo={editando ? `Editar obra ${obra.codigo ?? ''}` : 'Nova obra'}
        voltar={<Link to={editando ? `/obras/${obra.id}` : '/obras'} className="mb-1 inline-flex items-center gap-1 text-sm text-suave hover:text-texto"><ArrowLeft className="size-4" />Voltar</Link>}
        acoes={<Botao type="submit" carregando={salvando} icone={<Save className="size-4" />}>Salvar</Botao>} />
      {erroGeral && <div className="mb-4"><Alerta tipo="erro">{erroGeral}</Alerta></div>}
      {clientes.length === 0 && (
        <div className="mb-4"><Alerta tipo="aviso">Nenhum cliente cadastrado. <Link to="/clientes/novo" className="font-semibold underline">Cadastre o cliente</Link> antes de criar a obra.</Alerta></div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Identificação">
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Nome da obra" obrigatorio erro={erros.nome} className="sm:col-span-2">{(i) => <Entrada id={i} {...txt('nome')} required autoFocus={!editando} />}</Campo>
            <Campo rotulo="Cliente" obrigatorio erro={erros.cliente_id} className="sm:col-span-2">{(i) => (
              <Selecao id={i} value={obra.cliente_id} onChange={(e) => set('cliente_id', e.target.value)} required>
                <option value="">Selecione…</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.codigo ? ` (${c.codigo})` : ''}</option>)}
              </Selecao>)}</Campo>
            <Campo rotulo="Tipo de serviço">{(i) => (
              <Selecao id={i} value={obra.categoria_id ?? ''} onChange={(e) => set('categoria_id', e.target.value || null)}>
                <option value="">—</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </Selecao>)}</Campo>
            <Campo rotulo="Status">{(i) => (
              <Selecao id={i} value={obra.status} onChange={(e) => set('status', e.target.value as Obra['status'])}>
                {Object.entries(STATUS_OBRA).map(([k, s]) => <option key={k} value={k}>{s.rotulo}</option>)}
              </Selecao>)}</Campo>
            <Campo rotulo="Percentual de conclusão (%)" erro={erros.percentual_conclusao} ajuda={temCronograma ? 'Calculado pelo cronograma (média ponderada das tarefas).' : 'Informado manualmente enquanto a obra não tiver cronograma.'}>{(i) => (
              <Entrada id={i} type="number" min={0} max={100} step="0.1" inputMode="decimal" value={temCronograma ? (percentualAtual ?? obra.percentual_conclusao) : obra.percentual_conclusao} readOnly={temCronograma} disabled={temCronograma}
                onChange={(e) => set('percentual_conclusao', e.target.value === '' ? 0 : Number(e.target.value))} />)}</Campo>
          </div>
        </Cartao>

        <Cartao titulo="Prazos">
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Início previsto">{(i) => <Entrada id={i} type="date" {...txt('data_inicio_prevista')} />}</Campo>
            <Campo rotulo="Conclusão prevista" erro={erros.data_conclusao_prevista}>{(i) => <Entrada id={i} type="date" {...txt('data_conclusao_prevista')} />}</Campo>
            <Campo rotulo="Início real" erro={erros.data_inicio_real}>{(i) => <Entrada id={i} type="date" {...txt('data_inicio_real')} />}</Campo>
            <Campo rotulo="Conclusão real" erro={erros.data_conclusao_real}>{(i) => <Entrada id={i} type="date" {...txt('data_conclusao_real')} />}</Campo>
          </div>
        </Cartao>

        <Cartao titulo="Contrato">
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo rotulo="Nº do contrato">{(i) => <Entrada id={i} {...txt('numero_contrato')} />}</Campo>
            <Campo rotulo="Nº do pedido de compra">{(i) => <Entrada id={i} {...txt('numero_pedido')} />}</Campo>
            <Campo rotulo="Nº da proposta">{(i) => <Entrada id={i} {...txt('numero_proposta')} />}</Campo>
          </div>
          {podeFin && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Valor contratado (R$)" erro={erros.valor}>{(i) => <Entrada id={i} inputMode="decimal" placeholder="0,00" value={fin.valor} onChange={(e) => setFin({ ...fin, valor: e.target.value })} />}</Campo>
              <Campo rotulo="Orçamento previsto (R$)" erro={erros.orcamento}>{(i) => <Entrada id={i} inputMode="decimal" placeholder="0,00" value={fin.orcamento} onChange={(e) => setFin({ ...fin, orcamento: e.target.value })} />}</Campo>
            </div>
          )}
        </Cartao>

        <Cartao titulo="Responsáveis">
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo rotulo="Responsável técnico" className="sm:col-span-3">{(i) => <Entrada id={i} {...txt('responsavel_tecnico')} />}</Campo>
            <Campo rotulo="CREA/CAU">{(i) => <Entrada id={i} {...txt('crea')} />}</Campo>
            <Campo rotulo="ART/RRT" className="sm:col-span-2">{(i) => <Entrada id={i} {...txt('art_rrt')} />}</Campo>
            <Campo rotulo="Gestor responsável" className="sm:col-span-3 lg:col-span-3">{(i) => (
              <Selecao id={i} value={obra.gestor_id ?? ''} onChange={(e) => set('gestor_id', e.target.value || null)}>
                <option value="">—</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}{p.cargo ? ` — ${p.cargo}` : ''}</option>)}
              </Selecao>)}</Campo>
            <Campo rotulo="Supervisor" className="sm:col-span-3">{(i) => (
              <Selecao id={i} value={obra.supervisor_id ?? ''} onChange={(e) => set('supervisor_id', e.target.value || null)}>
                <option value="">—</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}{p.cargo ? ` — ${p.cargo}` : ''}</option>)}
              </Selecao>)}</Campo>
          </div>
          <p className="mt-2 text-xs text-suave">A equipe com acesso à obra é definida na aba Equipe, depois de salvar.</p>
        </Cartao>

        <Cartao titulo="Localização">
          <div className="grid gap-3 sm:grid-cols-4">
            <Campo rotulo="Endereço" className="sm:col-span-4">{(i) => <Entrada id={i} {...txt('endereco')} />}</Campo>
            <Campo rotulo="Cidade" className="sm:col-span-3">{(i) => <Entrada id={i} {...txt('cidade')} />}</Campo>
            <Campo rotulo="UF">{(i) => (
              <Selecao id={i} value={obra.estado ?? ''} onChange={(e) => set('estado', e.target.value || null)}>
                <option value="">—</option>{UFS.map((u) => <option key={u}>{u}</option>)}
              </Selecao>)}</Campo>
            <Campo rotulo="Latitude" erro={erros.latitude}>{(i) => <Entrada id={i} type="number" step="0.000001" value={obra.latitude ?? ''} onChange={(e) => set('latitude', e.target.value === '' ? null : Number(e.target.value))} />}</Campo>
            <Campo rotulo="Longitude" erro={erros.longitude}>{(i) => <Entrada id={i} type="number" step="0.000001" value={obra.longitude ?? ''} onChange={(e) => set('longitude', e.target.value === '' ? null : Number(e.target.value))} />}</Campo>
            <div className="flex items-end sm:col-span-2">
              <Botao type="button" variante="secundario" className="w-full" carregando={localizando} icone={<LocateFixed className="size-4" />} onClick={localizar}>Usar minha localização</Botao>
            </div>
          </div>
        </Cartao>

        <Cartao titulo="Escopo e observações">
          <div className="grid gap-3">
            <Campo rotulo="Descrição do escopo">{(i) => <AreaTexto id={i} rows={4} {...txt('escopo')} />}</Campo>
            <Campo rotulo="Observações">{(i) => <AreaTexto id={i} {...txt('observacoes')} />}</Campo>
          </div>
          <p className="mt-2 text-xs text-suave">Documentos contratuais, projetos técnicos e fotografias iniciais são anexados na aba Documentos da obra, depois de salvar.</p>
        </Cartao>
      </div>
      <div className="mt-4 flex justify-end"><Botao type="submit" carregando={salvando} icone={<Save className="size-4" />}>Salvar obra</Botao></div>
    </form>
  )
}
