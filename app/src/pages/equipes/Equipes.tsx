import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, Archive, Plus, Trash2, UserPlus, Users } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fData, hojeISO } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { cpfValido, formatarCpf, pendenciasQualificacao } from '../../lib/equipes'
import { VINCULOS, type Colaborador, type Equipe, type Qualificacao, type Vinculo } from '../../lib/types'
import { Abas, Alerta, AreaTexto, Botao, Cabecalho, Campo, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { useContextoModulo } from '../atividades/Atividades'

export function EquipesPagina() {
  const { db, empresa, membro } = useAuth()
  const ctx = useContextoModulo('equipes')
  const interno = membro?.perfis?.tipo === 'interno'
  const [params, setParams] = useSearchParams()
  const aba = (params.get('aba') as 'colaboradores' | 'equipes') ?? 'colaboradores'
  const [busca, setBusca] = useState('')
  const [verArquivados, setVerArquivados] = useState(false)
  const [editCol, setEditCol] = useState<{ c: Colaborador; novo: boolean } | null>(null)
  const [editEq, setEditEq] = useState<{ e: Equipe; novo: boolean } | null>(null)
  const eid = empresa?.id ?? ''
  const hoje = hojeISO()
  const dados = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [colaboradores, equipes, obras, pessoas] = await Promise.all([
      db.colaboradores.where('empresa_id').equals(eid).sortBy('nome'), db.equipes.where('empresa_id').equals(eid).sortBy('nome'),
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em).sortBy('nome'), db.diretorio.where('empresa_id').equals(eid).sortBy('nome'),
    ])
    return { colaboradores, equipes, obras, pessoas }
  }, [db, eid])
  const cols = useMemo(() => (dados?.colaboradores ?? []).filter((c) => (verArquivados ? !!c.arquivado_em : !c.arquivado_em)
    && (!busca || `${c.nome} ${c.funcao ?? ''} ${c.empresa_terceira ?? ''}`.toLowerCase().includes(busca.toLowerCase()))), [dados, busca, verArquivados])
  const pendencias = useMemo(() => (dados?.colaboradores ?? []).filter((c) => !c.arquivado_em && c.ativo).flatMap((c) => pendenciasQualificacao(c, hoje).map((p) => ({ c, ...p }))), [dados, hoje])
  if (!dados || !empresa) return null
  const nomeCol = new Map(dados.colaboradores.map((c) => [c.id, c.nome]))
  const nomeObra = new Map(dados.obras.map((o) => [o.id, o.nome]))
  const podeCriar = ctx.podeCriar && interno, podeEditar = ctx.podeEditar && interno

  const novoCol = (): Colaborador => ({ id: crypto.randomUUID(), empresa_id: eid, nome: '', cpf: null, funcao: null, vinculo: 'proprio', empresa_terceira: null, telefone: null, membro_id: null, qualificacoes: [], ativo: true, observacoes: null, arquivado_em: null, motivo_arquivamento: null, versao: 0 })
  const novaEq = (): Equipe => ({ id: crypto.randomUUID(), empresa_id: eid, nome: '', obra_id: null, encarregado_id: null, integrantes: [], arquivado_em: null, motivo_arquivamento: null, versao: 0 })

  return (
    <div className="space-y-4">
      <Cabecalho titulo="Equipes e colaboradores" subtitulo="Cadastro de quem trabalha nas obras, qualificações (NRs, ASO, integração) e composição das equipes."
        acoes={podeCriar && (aba === 'colaboradores'
          ? <Botao icone={<UserPlus className="size-4" />} onClick={() => setEditCol({ c: novoCol(), novo: true })}>Novo colaborador</Botao>
          : <Botao icone={<Plus className="size-4" />} onClick={() => setEditEq({ e: novaEq(), novo: true })}>Nova equipe</Botao>)} />
      {pendencias.length > 0 && (
        <Alerta tipo="aviso">
          <p className="font-medium"><AlertTriangle className="mr-1 inline size-4" />{pendencias.length} qualificação(ões) vencida(s) ou vencendo em até 30 dias</p>
          <ul className="mt-1 list-disc pl-5 text-sm">{pendencias.slice(0, 8).map((p) => (
            <li key={p.c.id + p.q.nome}>{p.c.nome}: {p.q.nome} {p.situacao === 'vencida' ? `venceu em ${fData(p.q.validade!)}` : `vence em ${fData(p.q.validade!)} (${p.dias} dia(s))`}</li>))}</ul>
        </Alerta>
      )}
      <Abas abas={[{ id: 'colaboradores', rotulo: `Colaboradores (${dados.colaboradores.filter((c) => !c.arquivado_em).length})` }, { id: 'equipes', rotulo: `Equipes (${dados.equipes.filter((e) => !e.arquivado_em).length})` }]}
        ativa={aba} aoMudar={(a) => setParams({ aba: a }, { replace: true })} />
      {aba === 'colaboradores' ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Entrada type="search" placeholder="Buscar por nome, função ou empresa" value={busca} onChange={(e) => setBusca(e.target.value)} className="max-w-xs" aria-label="Buscar colaborador" />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={verArquivados} onChange={(e) => setVerArquivados(e.target.checked)} /> Ver arquivados</label>
          </div>
          {cols.length === 0 ? <Vazio icone={<Users className="size-8" />} titulo={verArquivados ? 'Nenhum colaborador arquivado' : 'Nenhum colaborador cadastrado'} texto="Cadastre quem trabalha nas obras para apontar a jornada e montar equipes." /> : (
            <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3" aria-label="Colaboradores">
              {cols.map((c) => {
                const pend = pendenciasQualificacao(c, hoje)
                return (
                  <li key={c.id}>
                    <button className="w-full rounded-xl border border-borda bg-superficie p-3 text-left hover:border-primaria disabled:cursor-default" disabled={!podeEditar} onClick={() => setEditCol({ c, novo: false })}>
                      <div className="flex items-start justify-between gap-2">
                        <div><p className="font-medium">{c.nome}</p><p className="text-sm text-suave">{c.funcao ?? 'Função não informada'} · {VINCULOS[c.vinculo]}{c.empresa_terceira ? ` (${c.empresa_terceira})` : ''}</p></div>
                        <div className="flex flex-col items-end gap-1">{!c.ativo && <Selo className="bg-stone-200 text-stone-700">Inativo</Selo>}<SeloSync estado={c._sync} compacto /></div>
                      </div>
                      {c.qualificacoes.length > 0 && <p className="mt-1 text-xs text-suave">Qualificações: {c.qualificacoes.map((q) => q.nome).join(', ')}</p>}
                      {pend.length > 0 && <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">{pend.map((p) => `${p.q.nome} ${p.situacao === 'vencida' ? 'vencida' : 'vencendo'}`).join(' · ')}</p>}
                      {c.arquivado_em && <p className="mt-1 text-xs text-suave">Arquivado: {c.motivo_arquivamento}</p>}
                    </button>
                  </li>)
              })}
            </ul>
          )}
        </>
      ) : (
        dados.equipes.filter((e) => !e.arquivado_em).length === 0 ? <Vazio icone={<Users className="size-8" />} titulo="Nenhuma equipe montada" texto="Agrupe colaboradores por frente de serviço e defina o encarregado." /> : (
          <ul className="grid gap-2 md:grid-cols-2" aria-label="Equipes">
            {dados.equipes.filter((e) => !e.arquivado_em).map((e) => (
              <li key={e.id}><button className="w-full rounded-xl border border-borda bg-superficie p-3 text-left hover:border-primaria" disabled={!podeEditar} onClick={() => setEditEq({ e, novo: false })}>
                <div className="flex justify-between"><p className="font-medium">{e.nome}</p><SeloSync estado={e._sync} compacto /></div>
                <p className="text-sm text-suave">{e.obra_id ? nomeObra.get(e.obra_id) ?? 'Obra' : 'Sem obra fixa'} · Encarregado: {e.encarregado_id ? nomeCol.get(e.encarregado_id) : 'não definido'}</p>
                <p className="mt-1 text-sm">{e.integrantes.length} integrante(s): {e.integrantes.map((i) => nomeCol.get(i) ?? '—').join(', ')}</p>
              </button></li>))}
          </ul>
        )
      )}
      {editCol && <ColaboradorForm inicial={editCol.c} novo={editCol.novo} pessoas={dados.pessoas} outros={dados.colaboradores} podeArquivar={ctx.podeArquivar} aoFechar={() => setEditCol(null)} />}
      {editEq && <EquipeForm inicial={editEq.e} novo={editEq.novo} colaboradores={dados.colaboradores.filter((c) => !c.arquivado_em && c.ativo)} obras={dados.obras} podeArquivar={ctx.podeArquivar} aoFechar={() => setEditEq(null)} />}
    </div>
  )
}

function ColaboradorForm({ inicial, novo, pessoas, outros, podeArquivar, aoFechar }: { inicial: Colaborador; novo: boolean; pessoas: { id: string; nome: string }[]; outros: Colaborador[]; podeArquivar: boolean; aoFechar: () => void }) {
  const { motor, sincronizarAgora, online } = useAuth()
  const [f, setF] = useState<Colaborador>({ ...inicial, cpf: inicial.cpf ? formatarCpf(inicial.cpf) : null })
  const [erro, setErro] = useState<string | null>(null)
  const [arquivar, setArquivar] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const set = (p: Partial<Colaborador>) => setF((x) => ({ ...x, ...p }))
  const setQ = (i: number, p: Partial<Qualificacao>) => set({ qualificacoes: f.qualificacoes.map((q, j) => (j === i ? { ...q, ...p } : q)) })
  const vinculados = new Set(outros.filter((o) => o.id !== f.id && o.membro_id).map((o) => o.membro_id))

  async function salvar(arquivarMotivo?: string) {
    setErro(null)
    const cpf = f.cpf?.replace(/\D/g, '') || null
    if (f.nome.trim().length < 3) return setErro('Informe o nome completo.')
    if (cpf && !cpfValido(cpf)) return setErro('CPF inválido: confira os dígitos.')
    if (cpf && outros.some((o) => o.id !== f.id && o.cpf === cpf)) return setErro('Já existe colaborador com este CPF.')
    if (f.vinculo !== 'proprio' && f.vinculo !== 'autonomo' && !f.empresa_terceira?.trim()) return setErro('Informe a empresa do terceirizado ou empreiteiro.')
    const quals = f.qualificacoes.filter((q) => q.nome.trim()).map((q) => ({ nome: q.nome.trim(), numero: q.numero?.trim() || null, validade: q.validade || null }))
    const reg: Colaborador = { ...f, nome: f.nome.trim(), cpf, funcao: f.funcao?.trim() || null, empresa_terceira: f.vinculo === 'proprio' ? null : f.empresa_terceira?.trim() || null, telefone: f.telefone?.trim() || null, observacoes: f.observacoes?.trim() || null, qualificacoes: quals,
      ...(arquivarMotivo ? { arquivado_em: new Date().toISOString(), motivo_arquivamento: arquivarMotivo } : {}) }
    setSalvando(true)
    try {
      if (novo) await motor!.criar('colaboradores', reg as never); else await motor!.editar('colaboradores', inicial as never, reg as never)
      if (online) void sincronizarAgora()
      aoFechar()
    } catch (e) { setErro(mensagemErro(e)) } finally { setSalvando(false) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={novo ? 'Novo colaborador' : 'Editar colaborador'}
      rodape={<>{!novo && podeArquivar && arquivar === null && <Botao variante="secundario" icone={<Archive className="size-4" />} onClick={() => setArquivar('')}>Arquivar</Botao>}
        <Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao carregando={salvando} onClick={() => salvar()}>Salvar</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <Campo rotulo="Nome completo" obrigatorio>{(i) => <Entrada id={i} value={f.nome} onChange={(e) => set({ nome: e.target.value })} maxLength={150} />}</Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="CPF" ajuda="Opcional. Dado pessoal: só a equipe interna vê.">{(i) => <Entrada id={i} inputMode="numeric" value={f.cpf ?? ''} onChange={(e) => set({ cpf: e.target.value })} maxLength={14} />}</Campo>
          <Campo rotulo="Função">{(i) => <Entrada id={i} value={f.funcao ?? ''} onChange={(e) => set({ funcao: e.target.value })} placeholder="Ex.: Pedreiro, Armador" maxLength={80} />}</Campo>
          <Campo rotulo="Vínculo">{(i) => <Selecao id={i} value={f.vinculo} onChange={(e) => set({ vinculo: e.target.value as Vinculo })}>{Object.entries(VINCULOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao>}</Campo>
          {f.vinculo !== 'proprio' && <Campo rotulo="Empresa (terceiro/empreiteiro)">{(i) => <Entrada id={i} value={f.empresa_terceira ?? ''} onChange={(e) => set({ empresa_terceira: e.target.value })} maxLength={150} />}</Campo>}
          <Campo rotulo="Telefone">{(i) => <Entrada id={i} type="tel" value={f.telefone ?? ''} onChange={(e) => set({ telefone: e.target.value })} maxLength={20} />}</Campo>
          <Campo rotulo="Usuário do app" ajuda="Liga o cadastro ao login para a pessoa apontar a própria jornada.">
            {(i) => <Selecao id={i} value={f.membro_id ?? ''} onChange={(e) => set({ membro_id: e.target.value || null })}>
              <option value="">Sem acesso ao app</option>
              {pessoas.filter((p) => !vinculados.has(p.id)).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </Selecao>
          }</Campo>
        </div>
        <fieldset className="space-y-2 rounded-lg border border-borda p-3">
          <legend className="px-1 text-sm font-medium">Qualificações e treinamentos</legend>
          {f.qualificacoes.map((q, k) => (
            <div key={k} className="grid grid-cols-[1fr_7rem_auto] items-end gap-2 sm:grid-cols-[1fr_7rem_9rem_auto]">
              <Campo rotulo="Nome">{(i) => <Entrada id={i} value={q.nome} onChange={(e) => setQ(k, { nome: e.target.value })} placeholder="NR-35, ASO…" />}</Campo>
              <Campo rotulo="Nº/certificado" className="hidden sm:block">{(i) => <Entrada id={i} value={q.numero ?? ''} onChange={(e) => setQ(k, { numero: e.target.value })} />}</Campo>
              <Campo rotulo="Validade">{(i) => <Entrada id={i} type="date" value={q.validade ?? ''} onChange={(e) => setQ(k, { validade: e.target.value })} />}</Campo>
              <button type="button" className="mb-1 rounded p-2 hover:bg-superficie-2" aria-label={`Remover ${q.nome || 'qualificação'}`} onClick={() => set({ qualificacoes: f.qualificacoes.filter((_, j) => j !== k) })}><Trash2 className="size-4" /></button>
            </div>))}
          <Botao variante="secundario" icone={<Plus className="size-4" />} onClick={() => set({ qualificacoes: [...f.qualificacoes, { nome: '', validade: null }] })}>Adicionar qualificação</Botao>
        </fieldset>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.ativo} onChange={(e) => set({ ativo: e.target.checked })} /> Ativo (aparece no apontamento)</label>
        <Campo rotulo="Observações">{(i) => <AreaTexto id={i} rows={2} value={f.observacoes ?? ''} onChange={(e) => set({ observacoes: e.target.value })} maxLength={1000} />}</Campo>
        {arquivar !== null && (
          <div className="space-y-2 rounded-lg border border-amber-300 p-3">
            <Campo rotulo="Motivo do arquivamento" obrigatorio>{(i) => <Entrada id={i} value={arquivar} onChange={(e) => setArquivar(e.target.value)} placeholder="Ex.: desligado em 20/12/2026" />}</Campo>
            <Botao variante="perigo" disabled={arquivar.trim().length < 5} onClick={() => salvar(arquivar.trim())}>Confirmar arquivamento</Botao>
            <p className="text-xs text-suave">O histórico de jornada é mantido.</p>
          </div>
        )}
      </div>
    </Modal>
  )
}

function EquipeForm({ inicial, novo, colaboradores, obras, podeArquivar, aoFechar }: { inicial: Equipe; novo: boolean; colaboradores: Colaborador[]; obras: { id: string; nome: string }[]; podeArquivar: boolean; aoFechar: () => void }) {
  const { motor, sincronizarAgora, online } = useAuth()
  const [f, setF] = useState<Equipe>(inicial)
  const [erro, setErro] = useState<string | null>(null)
  const [arquivar, setArquivar] = useState<string | null>(null)
  const set = (p: Partial<Equipe>) => setF((x) => ({ ...x, ...p }))
  async function salvar(motivo?: string) {
    if (f.nome.trim().length < 2) return setErro('Informe o nome da equipe.')
    const integrantes = f.encarregado_id && !f.integrantes.includes(f.encarregado_id) ? [...f.integrantes, f.encarregado_id] : f.integrantes
    const reg = { ...f, nome: f.nome.trim(), integrantes, ...(motivo ? { arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo } : {}) }
    try {
      if (novo) await motor!.criar('equipes', reg as never); else await motor!.editar('equipes', inicial as never, reg as never)
      if (online) void sincronizarAgora()
      aoFechar()
    } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={novo ? 'Nova equipe' : 'Editar equipe'}
      rodape={<>{!novo && podeArquivar && arquivar === null && <Botao variante="secundario" icone={<Archive className="size-4" />} onClick={() => setArquivar('')}>Arquivar</Botao>}
        <Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={() => salvar()}>Salvar</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <Campo rotulo="Nome da equipe" obrigatorio>{(i) => <Entrada id={i} value={f.nome} onChange={(e) => set({ nome: e.target.value })} placeholder="Ex.: Alvenaria bloco B" maxLength={100} />}</Campo>
        <Campo rotulo="Obra">{(i) => <Selecao id={i} value={f.obra_id ?? ''} onChange={(e) => set({ obra_id: e.target.value || null })}><option value="">Sem obra fixa</option>{obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>}</Campo>
        <Campo rotulo="Encarregado">{(i) => <Selecao id={i} value={f.encarregado_id ?? ''} onChange={(e) => set({ encarregado_id: e.target.value || null })}><option value="">Não definido</option>{colaboradores.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao>}</Campo>
        <fieldset className="rounded-lg border border-borda p-3"><legend className="px-1 text-sm font-medium">Integrantes ({f.integrantes.length})</legend>
          {colaboradores.length === 0 ? <p className="text-sm text-suave">Cadastre colaboradores primeiro.</p> : (
            <div className="grid max-h-60 gap-1 overflow-y-auto sm:grid-cols-2">{colaboradores.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.integrantes.includes(c.id)}
                onChange={(e) => set({ integrantes: e.target.checked ? [...f.integrantes, c.id] : f.integrantes.filter((i) => i !== c.id) })} />{c.nome}<span className="text-suave">{c.funcao}</span></label>))}</div>)}
        </fieldset>
        {arquivar !== null && (
          <div className="space-y-2 rounded-lg border border-amber-300 p-3">
            <Campo rotulo="Motivo do arquivamento" obrigatorio>{(i) => <Entrada id={i} value={arquivar} onChange={(e) => setArquivar(e.target.value)} />}</Campo>
            <Botao variante="perigo" disabled={arquivar.trim().length < 5} onClick={() => salvar(arquivar.trim())}>Confirmar arquivamento</Botao>
          </div>
        )}
      </div>
    </Modal>
  )
}
