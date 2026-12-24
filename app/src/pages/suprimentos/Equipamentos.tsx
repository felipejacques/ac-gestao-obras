import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, Pencil, Plus, Trash2, Truck, Wrench } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fData, hojeISO } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { previsaoManutencao } from '../../lib/suprimentos'
import { SITUACOES_EQUIPAMENTO, TIPOS_EVENTO_EQUIPAMENTO, type Equipamento, type EventoEquipamento, type ItemPlanoManutencao, type SituacaoEquipamento, type TipoEventoEquipamento } from '../../lib/types'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { useContextoModulo } from '../atividades/Atividades'
import { BlocoArquivar, moeda, qtd } from './comum'

const UNID_LEITURA = { nenhum: '', horimetro: 'h', km: 'km' } as const

export function EquipamentosPagina() {
  const { db, empresa } = useAuth()
  const ctx = useContextoModulo('equipamentos')
  const hoje = hojeISO()
  const eid = empresa?.id ?? ''
  const [filtro, setFiltro] = useState<{ situacao: string; obra: string; busca: string }>({ situacao: '', obra: '', busca: '' })
  const [editar, setEditar] = useState<{ e: Equipamento; novo: boolean } | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  const dados = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [equipamentos, eventos, obras, fornecedores] = await Promise.all([
      db.equipamentos.where('empresa_id').equals(eid).sortBy('nome'), db.eventosEquipamento.where('empresa_id').equals(eid).toArray(),
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em).sortBy('nome'), db.fornecedores.where('empresa_id').equals(eid).filter((f) => !f.arquivado_em).sortBy('nome'),
    ])
    return { equipamentos, eventos, obras, fornecedores }
  }, [db, eid])
  const lista = useMemo(() => (dados?.equipamentos ?? []).filter((e) => !e.arquivado_em && (!filtro.situacao || e.situacao === filtro.situacao) && (!filtro.obra || e.obra_id === filtro.obra)
    && (!filtro.busca || `${e.nome} ${e.codigo ?? ''} ${e.identificacao ?? ''} ${e.categoria ?? ''}`.toLowerCase().includes(filtro.busca.toLowerCase()))), [dados, filtro])
  if (!dados || !empresa) return null
  const nomeObra = new Map(dados.obras.map((o) => [o.id, o.nome]))
  const alertas = dados.equipamentos.filter((e) => !e.arquivado_em).flatMap((e) => previsaoManutencao(e, hoje).filter((p) => p.situacao === 'vencida' || p.situacao === 'proxima').map((p) => ({ e, p })))
  const novo = (): Equipamento => ({ id: crypto.randomUUID(), empresa_id: eid, nome: '', categoria: null, marca: null, modelo: null, identificacao: null, propriedade: 'proprio', fornecedor_id: null, obra_id: null, situacao: 'disponivel', controla: 'nenhum', leitura_atual: 0, plano_manutencao: [], observacoes: null, arquivado_em: null, motivo_arquivamento: null, versao: 0 })
  const sel = aberto ? dados.equipamentos.find((e) => e.id === aberto) : null
  return (
    <div className="space-y-4">
      <Cabecalho titulo="Equipamentos e veículos" subtitulo="Próprios e locados: alocação por obra, horímetro/km e plano de manutenção."
        acoes={ctx.podeCriar && ctx.tipoPerfil === 'interno' && <Botao icone={<Plus className="size-4" />} onClick={() => setEditar({ e: novo(), novo: true })}>Novo equipamento</Botao>} />
      {alertas.length > 0 && <Alerta tipo="aviso"><p className="font-medium"><Wrench className="mr-1 inline size-4" />{alertas.length} manutenção(ões) vencida(s) ou próxima(s)</p>
        <ul className="mt-1 list-disc pl-5 text-sm">{alertas.slice(0, 8).map(({ e, p }) => <li key={e.id + p.descricao}>{e.nome}: {p.descricao} {p.situacao === 'vencida' ? 'vencida' : 'próxima'}{p.proximaData ? ` (${fData(p.proximaData)})` : ''}{p.leituraRestante != null ? ` (${p.leituraRestante < 0 ? 'passou' : 'faltam'} ${qtd(Math.abs(p.leituraRestante), 1)} ${UNID_LEITURA[e.controla]})` : ''}</li>)}</ul></Alerta>}
      <div className="flex flex-wrap gap-2">
        <Entrada type="search" aria-label="Buscar equipamento" placeholder="Buscar por nome, código ou placa" value={filtro.busca} onChange={(e) => setFiltro({ ...filtro, busca: e.target.value })} className="max-w-xs" />
        <Selecao aria-label="Situação" value={filtro.situacao} onChange={(e) => setFiltro({ ...filtro, situacao: e.target.value })} className="max-w-48"><option value="">Todas as situações</option>{Object.entries(SITUACOES_EQUIPAMENTO).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}</Selecao>
        <Selecao aria-label="Obra" value={filtro.obra} onChange={(e) => setFiltro({ ...filtro, obra: e.target.value })} className="max-w-56"><option value="">Todas as obras</option>{dados.obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>
      </div>
      {lista.length === 0 ? <Vazio icone={<Truck className="size-8" />} titulo="Nenhum equipamento" texto="Cadastre equipamentos e veículos para controlar alocação e manutenção." /> : (
        <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3" aria-label="Equipamentos">
          {lista.map((e) => {
            const pend = previsaoManutencao(e, hoje).filter((p) => p.situacao === 'vencida' || p.situacao === 'proxima')
            return (
              <li key={e.id}><button className="w-full rounded-xl border border-borda bg-superficie p-3 text-left hover:border-primaria" onClick={() => setAberto(e.id)}>
                <div className="flex justify-between gap-2"><div><p className="text-xs text-suave">{e.codigo ?? 'Aguardando código'}</p><p className="font-medium">{e.nome}</p></div>
                  <div className="flex flex-col items-end gap-1"><Selo className={SITUACOES_EQUIPAMENTO[e.situacao].cor}>{SITUACOES_EQUIPAMENTO[e.situacao].rotulo}</Selo><SeloSync estado={e._sync} compacto /></div></div>
                <p className="text-sm text-suave">{[e.marca, e.modelo, e.identificacao].filter(Boolean).join(' · ') || e.categoria}{e.propriedade === 'locado' ? ' · locado' : ''}</p>
                <p className="mt-1 text-sm">{e.obra_id ? `Na obra: ${nomeObra.get(e.obra_id) ?? '—'}` : 'No pátio'}{e.controla !== 'nenhum' ? ` · ${qtd(e.leitura_atual, 1)} ${UNID_LEITURA[e.controla]}` : ''}</p>
                {pend.length > 0 && <p className="mt-1 text-xs font-medium text-amber-800 dark:text-amber-200"><AlertTriangle className="mr-1 inline size-3" />{pend.map((p) => `${p.descricao} ${p.situacao === 'vencida' ? 'vencida' : 'próxima'}`).join(' · ')}</p>}
              </button></li>)
          })}
        </ul>)}
      {sel && <EquipamentoDetalhe e={sel} eventos={dados.eventos.filter((x) => x.equipamento_id === sel.id)} obras={dados.obras} nomeObra={nomeObra}
        aoEditar={() => { setEditar({ e: sel, novo: false }); setAberto(null) }} podeEditar={ctx.podeEditar && ctx.tipoPerfil === 'interno'} podeEvento={(ctx.podeCriar || ctx.podeEditar) && ctx.tipoPerfil === 'interno'} aoFechar={() => setAberto(null)} />}
      {editar && <EquipamentoForm inicial={editar.e} novo={editar.novo} fornecedores={dados.fornecedores} obras={dados.obras} podeArquivar={ctx.podeArquivar} aoFechar={() => setEditar(null)} />}
    </div>
  )
}

function EquipamentoDetalhe({ e, eventos, obras, nomeObra, aoEditar, podeEditar, podeEvento, aoFechar }: { e: Equipamento; eventos: EventoEquipamento[]; obras: { id: string; nome: string }[]; nomeObra: Map<string, string>; aoEditar: () => void; podeEditar: boolean; podeEvento: boolean; aoFechar: () => void }) {
  const { db, motor, online, sincronizarAgora } = useAuth()
  const hoje = hojeISO()
  const [ev, setEv] = useState<Partial<EventoEquipamento> | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const prev = previsaoManutencao(e, hoje)
  const tipos = (Object.keys(TIPOS_EVENTO_EQUIPAMENTO) as TipoEventoEquipamento[]).filter((t) => (t !== 'leitura' || e.controla !== 'nenhum') && (t !== 'preventiva' || e.plano_manutencao.length > 0) && (t !== 'devolucao' || e.obra_id))
  async function registrar() {
    if (!ev || !db) return
    setErro(null)
    const leitura = ev.leitura != null && String(ev.leitura) !== '' ? Number(ev.leitura) : null
    if (ev.tipo === 'alocacao' && !ev.obra_id) return setErro('Escolha a obra.')
    if (ev.tipo === 'leitura' && leitura == null) return setErro('Informe a leitura.')
    if (leitura != null && leitura < Number(e.leitura_atual) && (ev.justificativa ?? '').trim().length < 10) return setErro(`A leitura é menor que a atual (${qtd(e.leitura_atual, 1)}). Justifique com pelo menos 10 caracteres.`)
    if (ev.tipo === 'preventiva' && !ev.plano_item) return setErro('Escolha o item do plano atendido.')
    if (ev.tipo === 'abastecimento' && !(Number(ev.litros) > 0)) return setErro('Informe os litros.')
    if (ev.tipo === 'situacao' && !ev.situacao) return setErro('Escolha a situação.')
    const reg = { id: crypto.randomUUID(), empresa_id: e.empresa_id, equipamento_id: e.id, tipo: ev.tipo!, data: ev.data ?? hoje, leitura, obra_id: ev.tipo === 'alocacao' ? ev.obra_id ?? null : null,
      plano_item: ev.tipo === 'preventiva' ? ev.plano_item ?? null : null, situacao: ev.tipo === 'situacao' ? ev.situacao ?? null : null, descricao: ev.descricao?.trim() || null,
      custo: ev.custo != null && String(ev.custo) !== '' ? Number(ev.custo) : null, litros: ev.tipo === 'abastecimento' ? Number(ev.litros) : null, justificativa: ev.justificativa?.trim() || null }
    try {
      await motor!.criar('eventosEquipamento', reg as never)
      // prévia local até o servidor confirmar (a próxima sincronização traz o valor oficial)
      const plano = reg.tipo === 'preventiva' ? e.plano_manutencao.map((p) => (p.descricao === reg.plano_item ? { ...p, ultima_data: reg.data, ultima_leitura: leitura ?? e.leitura_atual } : p)) : e.plano_manutencao
      await db.equipamentos.update(e.id, {
        leitura_atual: leitura ?? e.leitura_atual, plano_manutencao: plano,
        obra_id: reg.tipo === 'alocacao' ? reg.obra_id : reg.tipo === 'devolucao' ? null : e.obra_id,
        situacao: reg.tipo === 'alocacao' ? 'em_uso' : reg.tipo === 'devolucao' ? 'disponivel' : reg.tipo === 'situacao' ? reg.situacao! : e.situacao,
      })
      if (online) void sincronizarAgora()
      setEv(null)
    } catch (x) { setErro(mensagemErro(x)) }
  }
  const custo = eventos.reduce((a, x) => a + Number(x.custo ?? 0), 0)
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`${e.codigo ?? ''} ${e.nome}`.trim()}
      rodape={<>{podeEditar && <Botao variante="secundario" icone={<Pencil className="size-4" />} onClick={aoEditar}>Editar cadastro</Botao>}{podeEvento && !ev && <Botao icone={<Plus className="size-4" />} onClick={() => setEv({ tipo: tipos[0], data: hoje })}>Registrar evento</Botao>}</>}>
      <div className="space-y-3 text-sm">
        <p><Selo className={SITUACOES_EQUIPAMENTO[e.situacao].cor}>{SITUACOES_EQUIPAMENTO[e.situacao].rotulo}</Selo> {e.obra_id ? `na obra ${nomeObra.get(e.obra_id) ?? ''}` : 'no pátio'}{e.controla !== 'nenhum' && ` · leitura atual ${qtd(e.leitura_atual, 1)} ${UNID_LEITURA[e.controla]}`}</p>
        {ev && (
          <div className="space-y-2 rounded-lg border border-primaria p-3">
            {erro && <Alerta tipo="erro">{erro}</Alerta>}
            <div className="grid gap-2 sm:grid-cols-2">
              <Campo rotulo="Evento">{(i) => <Selecao id={i} value={ev.tipo} onChange={(x) => setEv({ ...ev, tipo: x.target.value as TipoEventoEquipamento })}>{tipos.map((t) => <option key={t} value={t}>{TIPOS_EVENTO_EQUIPAMENTO[t]}</option>)}</Selecao>}</Campo>
              <Campo rotulo="Data">{(i) => <Entrada id={i} type="date" max={hoje} value={ev.data ?? hoje} onChange={(x) => setEv({ ...ev, data: x.target.value })} />}</Campo>
              {ev.tipo === 'alocacao' && <Campo rotulo="Obra de destino">{(i) => <Selecao id={i} value={ev.obra_id ?? ''} onChange={(x) => setEv({ ...ev, obra_id: x.target.value || null })}><option value="">Escolha…</option>{obras.filter((o) => o.id !== e.obra_id).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>}</Campo>}
              {ev.tipo === 'preventiva' && <Campo rotulo="Item do plano">{(i) => <Selecao id={i} value={ev.plano_item ?? ''} onChange={(x) => setEv({ ...ev, plano_item: x.target.value })}><option value="">Escolha…</option>{e.plano_manutencao.map((p) => <option key={p.descricao} value={p.descricao}>{p.descricao}</option>)}</Selecao>}</Campo>}
              {ev.tipo === 'situacao' && <Campo rotulo="Nova situação">{(i) => <Selecao id={i} value={ev.situacao ?? ''} onChange={(x) => setEv({ ...ev, situacao: x.target.value as SituacaoEquipamento })}><option value="">Escolha…</option>{Object.entries(SITUACOES_EQUIPAMENTO).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}</Selecao>}</Campo>}
              {e.controla !== 'nenhum' && <Campo rotulo={`Leitura (${UNID_LEITURA[e.controla]})`} ajuda={ev.tipo === 'leitura' ? undefined : 'Opcional'}>{(i) => <Entrada id={i} type="number" step="0.1" min={0} value={ev.leitura ?? ''} onChange={(x) => setEv({ ...ev, leitura: x.target.value as never })} />}</Campo>}
              {ev.tipo === 'abastecimento' && <Campo rotulo="Litros">{(i) => <Entrada id={i} type="number" step="0.01" min={0} value={ev.litros ?? ''} onChange={(x) => setEv({ ...ev, litros: x.target.value as never })} />}</Campo>}
              {['preventiva', 'corretiva', 'abastecimento'].includes(ev.tipo!) && <Campo rotulo="Custo (R$)">{(i) => <Entrada id={i} type="number" step="0.01" min={0} value={ev.custo ?? ''} onChange={(x) => setEv({ ...ev, custo: x.target.value as never })} />}</Campo>}
            </div>
            <Campo rotulo="Descrição">{(i) => <AreaTexto id={i} rows={2} value={ev.descricao ?? ''} onChange={(x) => setEv({ ...ev, descricao: x.target.value })} maxLength={2000} />}</Campo>
            {ev.leitura != null && String(ev.leitura) !== '' && Number(ev.leitura) < Number(e.leitura_atual) && <Campo rotulo="Justificativa da leitura menor" obrigatorio>{(i) => <Entrada id={i} value={ev.justificativa ?? ''} onChange={(x) => setEv({ ...ev, justificativa: x.target.value })} />}</Campo>}
            <div className="flex justify-end gap-2"><Botao variante="secundario" onClick={() => setEv(null)}>Cancelar</Botao><Botao onClick={registrar}>Registrar</Botao></div>
            <p className="text-xs text-suave">Eventos não podem ser alterados depois de enviados. Para corrigir, registre um novo evento.</p>
          </div>)}
        {prev.length > 0 && <section aria-label="Plano de manutenção"><h3 className="mb-1 font-semibold">Plano de manutenção</h3>
          <ul className="space-y-1">{prev.map((p) => (
            <li key={p.descricao} className="flex flex-wrap items-center justify-between gap-2 rounded border border-borda px-2 py-1">
              <span>{p.descricao}</span>
              <span className={p.situacao === 'vencida' ? 'font-medium text-rose-700 dark:text-rose-300' : p.situacao === 'proxima' ? 'font-medium text-amber-800 dark:text-amber-200' : 'text-suave'}>
                {p.situacao === 'sem_registro' ? 'Sem registro anterior' : [p.proximaData && `até ${fData(p.proximaData)}`, p.proximaLeitura != null && `até ${qtd(p.proximaLeitura, 1)} ${UNID_LEITURA[e.controla]}`].filter(Boolean).join(' ou ')}
                {p.situacao === 'vencida' ? ' · vencida' : p.situacao === 'proxima' ? ' · próxima' : ''}</span>
            </li>))}</ul></section>}
        <section aria-label="Histórico do equipamento"><h3 className="mb-1 font-semibold">Histórico ({eventos.length}) · custos {moeda(custo)}</h3>
          {eventos.length === 0 ? <p className="text-suave">Nenhum evento registrado.</p> : (
            <ol className="space-y-1">{[...eventos].sort((a, b) => b.data.localeCompare(a.data) || (b.criado_em ?? '').localeCompare(a.criado_em ?? '')).map((x) => (
              <li key={x.id} className="border-b border-borda pb-1"><span className="text-suave">{fData(x.data)}</span> · <strong>{TIPOS_EVENTO_EQUIPAMENTO[x.tipo]}</strong>
                {x.obra_id && ` → ${nomeObra.get(x.obra_id) ?? ''}`}{x.plano_item && `: ${x.plano_item}`}{x.situacao && `: ${SITUACOES_EQUIPAMENTO[x.situacao].rotulo}`}{x.leitura != null && ` · ${qtd(x.leitura, 1)} ${UNID_LEITURA[e.controla]}`}{x.litros != null && ` · ${qtd(x.litros, 2)} L`}{x.custo != null && ` · ${moeda(x.custo)}`}
                {x.descricao && <span className="block text-xs text-suave">{x.descricao}</span>}<SeloSync estado={x._sync} compacto /></li>))}</ol>)}
        </section>
      </div>
    </Modal>
  )
}

function EquipamentoForm({ inicial, novo, fornecedores, obras, podeArquivar, aoFechar }: { inicial: Equipamento; novo: boolean; fornecedores: { id: string; nome: string }[]; obras: { id: string; nome: string }[]; podeArquivar: boolean; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [f, setF] = useState<Equipamento>(inicial)
  const [erro, setErro] = useState<string | null>(null)
  const [arquivar, setArquivar] = useState<string | null>(null)
  const set = (p: Partial<Equipamento>) => setF((x) => ({ ...x, ...p }))
  const setP = (k: number, p: Partial<ItemPlanoManutencao>) => set({ plano_manutencao: f.plano_manutencao.map((x, j) => (j === k ? { ...x, ...p } : x)) })
  async function salvar(motivo?: string) {
    setErro(null)
    if (f.nome.trim().length < 2) return setErro('Informe o nome do equipamento.')
    if (f.propriedade === 'locado' && !f.fornecedor_id) return setErro('Equipamento locado precisa da locadora.')
    const plano = f.plano_manutencao.filter((p) => p.descricao.trim()).map((p) => ({ ...p, descricao: p.descricao.trim(), intervalo_dias: Number(p.intervalo_dias) || null, intervalo_leitura: Number(p.intervalo_leitura) || null }))
    if (plano.some((p) => !p.intervalo_dias && !p.intervalo_leitura)) return setErro('Cada item do plano precisa de intervalo em dias ou em leitura.')
    if (new Set(plano.map((p) => p.descricao)).size !== plano.length) return setErro('Os itens do plano precisam ter nomes diferentes.')
    const reg = { ...f, nome: f.nome.trim(), plano_manutencao: plano, fornecedor_id: f.propriedade === 'locado' ? f.fornecedor_id : f.fornecedor_id || null, leitura_atual: Number(f.leitura_atual) || 0,
      ...(motivo ? { arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo } : {}) }
    try {
      if (novo) await motor!.criar('equipamentos', reg as never); else await motor!.editar('equipamentos', inicial as never, reg as never)
      if (online) void sincronizarAgora()
      aoFechar()
    } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={novo ? 'Novo equipamento' : 'Editar equipamento'}
      rodape={<>{!novo && podeArquivar && arquivar === null && <Botao variante="secundario" onClick={() => setArquivar('')}>Arquivar</Botao>}<Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={() => salvar()}>Salvar</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <Campo rotulo="Nome" obrigatorio>{(i) => <Entrada id={i} value={f.nome} onChange={(e) => set({ nome: e.target.value })} placeholder="Ex.: Retroescavadeira" maxLength={150} />}</Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Categoria">{(i) => <Entrada id={i} value={f.categoria ?? ''} onChange={(e) => set({ categoria: e.target.value || null })} placeholder="Terraplenagem, veículo leve…" maxLength={80} />}</Campo>
          <Campo rotulo="Placa, chassi ou nº de série">{(i) => <Entrada id={i} value={f.identificacao ?? ''} onChange={(e) => set({ identificacao: e.target.value || null })} maxLength={60} />}</Campo>
          <Campo rotulo="Marca">{(i) => <Entrada id={i} value={f.marca ?? ''} onChange={(e) => set({ marca: e.target.value || null })} maxLength={80} />}</Campo>
          <Campo rotulo="Modelo">{(i) => <Entrada id={i} value={f.modelo ?? ''} onChange={(e) => set({ modelo: e.target.value || null })} maxLength={80} />}</Campo>
          <Campo rotulo="Propriedade">{(i) => <Selecao id={i} value={f.propriedade} onChange={(e) => set({ propriedade: e.target.value as 'proprio' | 'locado' })}><option value="proprio">Próprio</option><option value="locado">Locado</option></Selecao>}</Campo>
          <Campo rotulo={f.propriedade === 'locado' ? 'Locadora' : 'Fornecedor (opcional)'}>{(i) => <Selecao id={i} value={f.fornecedor_id ?? ''} onChange={(e) => set({ fornecedor_id: e.target.value || null })}><option value="">{fornecedores.length ? 'Escolha…' : 'Cadastre em Fornecedores'}</option>{fornecedores.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</Selecao>}</Campo>
          <Campo rotulo="Controle de uso">{(i) => <Selecao id={i} value={f.controla} disabled={!novo} onChange={(e) => set({ controla: e.target.value as Equipamento['controla'] })}><option value="nenhum">Sem controle</option><option value="horimetro">Horímetro (h)</option><option value="km">Hodômetro (km)</option></Selecao>}</Campo>
          {novo && f.controla !== 'nenhum' && <Campo rotulo="Leitura inicial">{(i) => <Entrada id={i} type="number" step="0.1" min={0} value={f.leitura_atual} onChange={(e) => set({ leitura_atual: Number(e.target.value) })} />}</Campo>}
          {novo && <Campo rotulo="Obra atual">{(i) => <Selecao id={i} value={f.obra_id ?? ''} onChange={(e) => set({ obra_id: e.target.value || null })}><option value="">No pátio</option>{obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>}</Campo>}
        </div>
        <fieldset className="space-y-2 rounded-lg border border-borda p-3"><legend className="px-1 text-sm font-medium">Plano de manutenção</legend>
          {f.plano_manutencao.map((p, k) => (
            <div key={k} className="grid grid-cols-[1fr_5.5rem_5.5rem_auto] items-end gap-2">
              <Campo rotulo="Serviço">{(i) => <Entrada id={i} value={p.descricao} onChange={(e) => setP(k, { descricao: e.target.value })} placeholder="Troca de óleo" />}</Campo>
              <Campo rotulo="A cada (dias)">{(i) => <Entrada id={i} type="number" min={0} value={p.intervalo_dias ?? ''} onChange={(e) => setP(k, { intervalo_dias: Number(e.target.value) || null })} />}</Campo>
              <Campo rotulo={`A cada (${f.controla === 'km' ? 'km' : 'h'})`}>{(i) => <Entrada id={i} type="number" min={0} disabled={f.controla === 'nenhum'} value={p.intervalo_leitura ?? ''} onChange={(e) => setP(k, { intervalo_leitura: Number(e.target.value) || null })} />}</Campo>
              <button type="button" className="mb-1 rounded p-2 hover:bg-superficie-2" aria-label={`Remover ${p.descricao || 'item'}`} onClick={() => set({ plano_manutencao: f.plano_manutencao.filter((_, j) => j !== k) })}><Trash2 className="size-4" /></button>
            </div>))}
          <Botao variante="secundario" icone={<Plus className="size-4" />} onClick={() => set({ plano_manutencao: [...f.plano_manutencao, { descricao: '', intervalo_dias: null, intervalo_leitura: null }] })}>Adicionar item</Botao>
          <p className="text-xs text-suave">A contagem começa na primeira manutenção preventiva registrada para cada item.</p>
        </fieldset>
        <Campo rotulo="Observações">{(i) => <AreaTexto id={i} rows={2} value={f.observacoes ?? ''} onChange={(e) => set({ observacoes: e.target.value || null })} maxLength={2000} />}</Campo>
        {arquivar !== null && <BlocoArquivar valor={arquivar} aoMudar={setArquivar} aoConfirmar={() => salvar(arquivar.trim())} aviso="O histórico de eventos é mantido." />}
      </div>
    </Modal>
  )
}
