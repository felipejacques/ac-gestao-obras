import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import clsx from 'clsx'
import { AlertTriangle, ArrowDownToLine, ArrowRightLeft, ArrowUpFromLine, Boxes, Plus, RotateCcw, Scale, Trash2 } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { data as fData, hojeISO } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { abaixoDoMinimo, calcularSaldos, casarComCatalogo, estornavel, saldoDe, sinalDe } from '../../lib/suprimentos'
import { TIPOS_MOVIMENTO, UNIDADES, type Material, type MovimentoEstoque, type TipoMovimento, type Unidade } from '../../lib/types'
import { Abas, Alerta, Botao, Cabecalho, Campo, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { useContextoModulo } from '../atividades/Atividades'
import { BlocoArquivar, moeda, qtd } from './comum'

type Modo = 'entrada' | 'saida' | 'transferencia_saida' | 'ajuste'
const MODOS: Record<Modo, { rotulo: string; icone: typeof Plus }> = {
  entrada: { rotulo: 'Entrada', icone: ArrowDownToLine }, saida: { rotulo: 'Saída', icone: ArrowUpFromLine },
  transferencia_saida: { rotulo: 'Transferir', icone: ArrowRightLeft }, ajuste: { rotulo: 'Ajuste de inventário', icone: Scale },
}

export function EstoquePagina() {
  const { db, empresa } = useAuth()
  const ctx = useContextoModulo('estoque')
  const [params, setParams] = useSearchParams()
  const aba = (params.get('aba') as 'saldos' | 'movimentos' | 'catalogo') ?? 'saldos'
  const eid = empresa?.id ?? ''
  const [modo, setModo] = useState<Modo | null>(null)
  const [estornar, setEstornar] = useState<MovimentoEstoque | null>(null)
  const [material, setMaterial] = useState<{ m: Material; novo: boolean } | null>(null)
  const [busca, setBusca] = useState('')
  const dados = useLiveQuery(async () => {
    if (!db || !eid) return null
    const [obras, materiais, movimentos, os, rdos] = await Promise.all([
      db.obras.where('empresa_id').equals(eid).filter((o) => !o.arquivado_em).sortBy('nome'), db.materiais.where('empresa_id').equals(eid).sortBy('nome'),
      db.movimentos.where('empresa_id').equals(eid).toArray(), db.os.where('empresa_id').equals(eid).toArray(), db.rdos.where('empresa_id').equals(eid).toArray(),
    ])
    return { obras, materiais, movimentos, os, rdos }
  }, [db, eid])
  const obraId = params.get('obra') ?? dados?.obras[0]?.id ?? ''
  const saldos = useMemo(() => calcularSaldos(dados?.movimentos ?? []), [dados])
  if (!dados || !empresa) return null
  const mat = new Map(dados.materiais.map((m) => [m.id, m]))
  const nomeObra = new Map(dados.obras.map((o) => [o.id, o.nome]))
  const movObra = dados.movimentos.filter((m) => m.obra_id === obraId).sort((a, b) => b.data.localeCompare(a.data) || (b.criado_em ?? '').localeCompare(a.criado_em ?? ''))
  const porId = new Map(dados.movimentos.map((m) => [m.id, m]))
  const linhasSaldo = dados.materiais.filter((m) => !m.arquivado_em || saldoDe(saldos, obraId, m.id) !== 0)
    .map((m) => ({ m, s: saldos.get(`${obraId}|${m.id}`) })).filter(({ m, s }) => s || abaixoDoMinimo(0, m))
    .filter(({ m }) => !busca || m.nome.toLowerCase().includes(busca.toLowerCase()))
  const abaixo = linhasSaldo.filter(({ m, s }) => abaixoDoMinimo(s?.saldo ?? 0, m))
  const podeMov = ctx.podeCriar && ctx.tipoPerfil === 'interno'
  const novoMaterial = (): Material => ({ id: crypto.randomUUID(), empresa_id: eid, codigo: null, nome: '', unidade: 'un', categoria: null, estoque_minimo: 0, ativo: true, arquivado_em: null, motivo_arquivamento: null, versao: 0 })
  const mudar = (p: Record<string, string>) => setParams({ obra: obraId, aba, ...p }, { replace: true })
  return (
    <div className="space-y-4">
      <Cabecalho titulo="Materiais e estoque" subtitulo="Saldo por obra. Movimentos não são apagados: corrige-se com estorno." />
      <div className="flex flex-wrap items-end gap-2">
        <Campo rotulo="Obra">{(i) => <Selecao id={i} value={obraId} onChange={(e) => mudar({ obra: e.target.value })}>{dados.obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>}</Campo>
        {podeMov && obraId && (Object.keys(MODOS) as Modo[]).map((k) => { const I = MODOS[k].icone; return <Botao key={k} variante={k === 'entrada' ? 'primario' : 'secundario'} icone={<I className="size-4" />} disabled={dados.materiais.length === 0} onClick={() => setModo(k)}>{MODOS[k].rotulo}</Botao> })}
      </div>
      {podeMov && dados.materiais.length === 0 && <Alerta>Cadastre os materiais na aba Catálogo antes de lançar movimentos.</Alerta>}
      <Abas abas={[{ id: 'saldos', rotulo: 'Saldos' }, { id: 'movimentos', rotulo: `Movimentos (${movObra.length})` }, { id: 'catalogo', rotulo: `Catálogo (${dados.materiais.filter((m) => !m.arquivado_em).length})` }]} ativa={aba} aoMudar={(a) => mudar({ aba: a })} />
      {aba === 'saldos' && <>
        {abaixo.length > 0 && <Alerta tipo="aviso"><AlertTriangle className="mr-1 inline size-4" />{abaixo.length} material(is) abaixo do estoque mínimo nesta obra.</Alerta>}
        <Entrada type="search" aria-label="Buscar material" placeholder="Buscar material" value={busca} onChange={(e) => setBusca(e.target.value)} className="max-w-xs" />
        {linhasSaldo.length === 0 ? <Vazio icone={<Boxes className="size-8" />} titulo="Sem estoque nesta obra" texto="Lance uma entrada (nota fiscal, transferência ou recebimento de pedido)." /> : (
          <div className="overflow-x-auto rounded-xl border border-borda"><table className="w-full text-sm" aria-label="Saldos da obra">
            <thead className="bg-superficie-2 text-left"><tr><th className="p-2">Material</th><th className="p-2 text-right">Entradas</th><th className="p-2 text-right">Saídas</th><th className="p-2 text-right">Saldo</th><th className="p-2 text-right">Mínimo</th><th className="p-2 text-right">Custo médio</th></tr></thead>
            <tbody>{linhasSaldo.map(({ m, s }) => {
              const saldo = s?.saldo ?? 0, baixo = abaixoDoMinimo(saldo, m)
              return <tr key={m.id} className="border-t border-borda"><td className="p-2">{m.nome}</td><td className="p-2 text-right">{qtd(s?.entradas ?? 0)}</td><td className="p-2 text-right">{qtd(s?.saidas ?? 0)}</td>
                <td className={clsx('p-2 text-right font-semibold', saldo < 0 && 'text-rose-700 dark:text-rose-300', baixo && saldo >= 0 && 'text-amber-800 dark:text-amber-200')}>{qtd(saldo)} {m.unidade}{baixo && <AlertTriangle className="ml-1 inline size-3" aria-label="Abaixo do mínimo" />}</td>
                <td className="p-2 text-right text-suave">{Number(m.estoque_minimo) ? qtd(m.estoque_minimo) : '—'}</td><td className="p-2 text-right">{moeda(s?.custoMedio)}</td></tr>
            })}</tbody></table></div>)}
        <p className="text-xs text-suave">Saldo inclui lançamentos deste aparelho ainda não enviados. Transferências recebidas aparecem na obra de destino depois da sincronização.</p>
      </>}
      {aba === 'movimentos' && (movObra.length === 0 ? <Vazio titulo="Nenhum movimento nesta obra" /> : (
        <div className="overflow-x-auto rounded-xl border border-borda"><table className="w-full text-sm" aria-label="Movimentos da obra">
          <thead className="bg-superficie-2 text-left"><tr><th className="p-2">Data</th><th className="p-2">Tipo</th><th className="p-2">Material</th><th className="p-2 text-right">Quantidade</th><th className="p-2">Referência</th><th className="p-2"><span className="sr-only">Ações</span></th></tr></thead>
          <tbody>{movObra.map((m) => {
            const s = sinalDe(m, porId), mm = mat.get(m.material_id)
            const ref = [m.documento, m.aplicacao, m.obra_destino_id && `para ${nomeObra.get(m.obra_destino_id) ?? 'outra obra'}`, m.os_id && 'OS vinculada', m.pedido_id && 'Pedido de compra', m.justificativa && `Justificativa: ${m.justificativa}`].filter(Boolean).join(' · ')
            return <tr key={m.id} className="border-t border-borda align-top"><td className="p-2 whitespace-nowrap">{fData(m.data)}</td>
              <td className="p-2">{TIPOS_MOVIMENTO[m.tipo]}{m.saldo_negativo && <Selo className="ml-1 bg-rose-100 text-rose-800">saldo negativo</Selo>}<SeloSync estado={m._sync} compacto /></td>
              <td className="p-2">{mm?.nome ?? '—'}</td><td className={clsx('p-2 text-right font-medium', s > 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300')}>{s > 0 ? '+' : '−'}{qtd(m.quantidade)} {mm?.unidade}</td>
              <td className="p-2 text-xs text-suave">{ref}</td>
              <td className="p-2">{ctx.podeCancelar && ctx.tipoPerfil === 'interno' && estornavel(m, dados.movimentos) && m._sync !== 'pendente' && <Botao variante="fantasma" icone={<RotateCcw className="size-4" />} onClick={() => setEstornar(m)}>Estornar</Botao>}</td></tr>
          })}</tbody></table></div>))}
      {aba === 'catalogo' && <>
        {ctx.podeCriar && ctx.tipoPerfil === 'interno' && <Botao icone={<Plus className="size-4" />} onClick={() => setMaterial({ m: novoMaterial(), novo: true })}>Novo material</Botao>}
        {dados.materiais.filter((m) => !m.arquivado_em).length === 0 ? <Vazio titulo="Catálogo vazio" texto="Cadastre os materiais usados nas obras (unidade no padrão: un, m, m², m³, kg, sc…)." /> : (
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3" aria-label="Catálogo de materiais">{dados.materiais.filter((m) => !m.arquivado_em).map((m) => (
            <li key={m.id}><button className="w-full rounded-xl border border-borda bg-superficie p-3 text-left hover:border-primaria" disabled={!ctx.podeEditar} onClick={() => setMaterial({ m, novo: false })}>
              <p className="font-medium">{m.nome} <span className="text-suave">({m.unidade})</span></p><p className="text-xs text-suave">{[m.codigo, m.categoria, Number(m.estoque_minimo) ? `mínimo ${qtd(m.estoque_minimo)} ${m.unidade}` : null].filter(Boolean).join(' · ')}</p></button></li>))}</ul>)}
      </>}
      {modo && <MovimentoForm modo={modo} obraId={obraId} dados={dados} saldos={saldos} aoFechar={() => setModo(null)} />}
      {estornar && <EstornoModal m={estornar} material={mat.get(estornar.material_id)} aoFechar={() => setEstornar(null)} />}
      {material && <MaterialForm inicial={material.m} novo={material.novo} outros={dados.materiais} usado={dados.movimentos.some((x) => x.material_id === material.m.id)} podeArquivar={ctx.podeArquivar} aoFechar={() => setMaterial(null)} />}
    </div>
  )
}

interface Linha { material_id: string; quantidade: string; valor_unitario: string }
function MovimentoForm({ modo, obraId, dados, saldos, aoFechar }: { modo: Modo; obraId: string; dados: { obras: { id: string; nome: string }[]; materiais: Material[]; os: { id: string; obra_id: string; titulo: string; numero: number | null; materiais: { descricao: string; quantidade: number; unidade: string }[] }[]; rdos: { id: string; obra_id: string; data: string; numero: number | null }[] }; saldos: ReturnType<typeof calcularSaldos>; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const hoje = hojeISO()
  const [linhas, setLinhas] = useState<Linha[]>([{ material_id: '', quantidade: '', valor_unitario: '' }])
  const [c, setC] = useState({ data: hoje, documento: '', aplicacao: '', justificativa: '', destino: '', os: '', rdo: '', sentido: 'ajuste_entrada' as TipoMovimento })
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const ativos = dados.materiais.filter((m) => !m.arquivado_em && m.ativo)
  const osObra = dados.os.filter((o) => o.obra_id === obraId && o.materiais?.length)
  const setL = (k: number, p: Partial<Linha>) => setLinhas(linhas.map((l, j) => (j === k ? { ...l, ...p } : l)))
  const tipo: TipoMovimento = modo === 'ajuste' ? c.sentido : modo
  const negativos = tipo !== 'entrada' && tipo !== 'ajuste_entrada' ? linhas.filter((l) => l.material_id && Number(l.quantidade) > saldoDe(saldos, obraId, l.material_id) - linhas.filter((x) => x !== l && x.material_id === l.material_id).reduce((a, x) => a + Number(x.quantidade || 0), 0)) : []
  function importarOs(id: string) {
    setC({ ...c, os: id }); setAviso(null)
    const o = dados.os.find((x) => x.id === id); if (!o) return
    const r = casarComCatalogo(o.materiais, dados.materiais)
    setLinhas(r.filter((x) => x.material).map((x) => ({ material_id: x.material!.id, quantidade: String(x.linha.quantidade), valor_unitario: '' })).concat(r.every((x) => !x.material) ? [{ material_id: '', quantidade: '', valor_unitario: '' }] : []))
    const fora = r.filter((x) => !x.material)
    if (fora.length) setAviso(`Não encontrados no catálogo (lance manualmente se for o caso): ${fora.map((x) => `${x.linha.descricao} (${x.linha.quantidade} ${x.linha.unidade})`).join(', ')}.`)
  }
  async function salvar() {
    setErro(null)
    const validas = linhas.filter((l) => l.material_id && Number(l.quantidade) > 0)
    if (validas.length === 0) return setErro('Inclua ao menos um material com quantidade maior que zero.')
    if (modo === 'transferencia_saida' && !c.destino) return setErro('Escolha a obra de destino.')
    if (modo === 'ajuste' && c.justificativa.trim().length < 10) return setErro('Ajuste de inventário exige justificativa (mínimo 10 caracteres).')
    if (negativos.length && c.justificativa.trim().length < 10) return setErro('Há saída maior que o saldo. Justifique com pelo menos 10 caracteres ou corrija a quantidade.')
    for (const l of validas) {
      await motor!.criar('movimentos', { id: crypto.randomUUID(), empresa_id: dados.materiais[0].empresa_id, obra_id: obraId, material_id: l.material_id, tipo, quantidade: Number(l.quantidade), data: c.data,
        valor_unitario: l.valor_unitario ? Number(l.valor_unitario) : null, obra_destino_id: modo === 'transferencia_saida' ? c.destino : null, pedido_id: null, pedido_item: null, solicitacao_id: null,
        os_id: c.os || null, rdo_id: c.rdo || null, origem_id: null, documento: c.documento.trim() || null, aplicacao: c.aplicacao.trim() || null, justificativa: c.justificativa.trim() || null } as never)
    }
    if (online) void sincronizarAgora()
    aoFechar()
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={MODOS[modo].rotulo} rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={() => salvar().catch((e) => setErro(mensagemErro(e)))}>Lançar</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <div className="grid gap-2 sm:grid-cols-2">
          <Campo rotulo="Data">{(i) => <Entrada id={i} type="date" max={hoje} value={c.data} onChange={(e) => setC({ ...c, data: e.target.value })} />}</Campo>
          {modo === 'ajuste' && <Campo rotulo="Sentido">{(i) => <Selecao id={i} value={c.sentido} onChange={(e) => setC({ ...c, sentido: e.target.value as TipoMovimento })}><option value="ajuste_entrada">Sobra na contagem (+)</option><option value="ajuste_saida">Falta na contagem (−)</option></Selecao>}</Campo>}
          {modo === 'transferencia_saida' && <Campo rotulo="Obra de destino">{(i) => <Selecao id={i} value={c.destino} onChange={(e) => setC({ ...c, destino: e.target.value })}><option value="">Escolha…</option>{dados.obras.filter((o) => o.id !== obraId).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>}</Campo>}
          {modo === 'saida' && osObra.length > 0 && <Campo rotulo="Importar materiais da OS">{(i) => <Selecao id={i} value={c.os} onChange={(e) => importarOs(e.target.value)}><option value="">Sem OS</option>{osObra.map((o) => <option key={o.id} value={o.id}>{o.numero ? `OS ${o.numero} · ` : ''}{o.titulo}</option>)}</Selecao>}</Campo>}
          {modo === 'saida' && <Campo rotulo="RDO do dia (opcional)">{(i) => <Selecao id={i} value={c.rdo} onChange={(e) => setC({ ...c, rdo: e.target.value })}><option value="">Sem RDO</option>{dados.rdos.filter((r) => r.obra_id === obraId).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 30).map((r) => <option key={r.id} value={r.id}>RDO {fData(r.data)}</option>)}</Selecao>}</Campo>}
          {(modo === 'entrada' || modo === 'transferencia_saida') && <Campo rotulo={modo === 'entrada' ? 'Nota fiscal / documento' : 'Guia / documento'}>{(i) => <Entrada id={i} value={c.documento} onChange={(e) => setC({ ...c, documento: e.target.value })} maxLength={60} />}</Campo>}
          {modo === 'saida' && <Campo rotulo="Aplicação (onde foi usado)">{(i) => <Entrada id={i} value={c.aplicacao} onChange={(e) => setC({ ...c, aplicacao: e.target.value })} maxLength={300} placeholder="Ex.: alvenaria 2º pavimento" />}</Campo>}
        </div>
        {aviso && <Alerta tipo="aviso">{aviso}</Alerta>}
        <fieldset className="space-y-2"><legend className="rotulo">Materiais</legend>
          {linhas.map((l, k) => {
            const m = ativos.find((x) => x.id === l.material_id)
            return (
              <div key={k} className="grid grid-cols-[1fr_6rem_auto] items-end gap-2 sm:grid-cols-[1fr_6rem_7rem_auto]">
                <Campo rotulo={`Material ${k + 1}`}>{(i) => <Selecao id={i} value={l.material_id} onChange={(e) => setL(k, { material_id: e.target.value })}><option value="">Escolha…</option>{ativos.map((x) => <option key={x.id} value={x.id}>{x.nome} ({x.unidade}) · saldo {qtd(saldoDe(saldos, obraId, x.id))}</option>)}</Selecao>}</Campo>
                <Campo rotulo={`Qtd${m ? ` (${m.unidade})` : ''}`}>{(i) => <Entrada id={i} type="number" min={0} step="0.001" inputMode="decimal" value={l.quantidade} onChange={(e) => setL(k, { quantidade: e.target.value })} />}</Campo>
                {(modo === 'entrada' || tipo === 'ajuste_entrada') && <Campo rotulo="R$ unitário" className="hidden sm:block">{(i) => <Entrada id={i} type="number" min={0} step="0.01" value={l.valor_unitario} onChange={(e) => setL(k, { valor_unitario: e.target.value })} />}</Campo>}
                <button type="button" className="mb-1 rounded p-2 hover:bg-superficie-2" aria-label={`Remover material ${k + 1}`} onClick={() => setLinhas(linhas.length > 1 ? linhas.filter((_, j) => j !== k) : linhas)}><Trash2 className="size-4" /></button>
              </div>)
          })}
          <Botao variante="secundario" icone={<Plus className="size-4" />} onClick={() => setLinhas([...linhas, { material_id: '', quantidade: '', valor_unitario: '' }])}>Adicionar material</Botao>
        </fieldset>
        {negativos.length > 0 && <Alerta tipo="aviso">Saída maior que o saldo em: {negativos.map((l) => ativos.find((x) => x.id === l.material_id)?.nome).join(', ')}. Só é aceito com justificativa e fica marcado.</Alerta>}
        {(modo === 'ajuste' || negativos.length > 0 || modo === 'transferencia_saida') && <Campo rotulo="Justificativa" obrigatorio={modo === 'ajuste' || negativos.length > 0}>{(i) => <Entrada id={i} value={c.justificativa} onChange={(e) => setC({ ...c, justificativa: e.target.value })} maxLength={500} />}</Campo>}
      </div>
    </Modal>
  )
}

function EstornoModal({ m, material, aoFechar }: { m: MovimentoEstoque; material?: Material; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [j, setJ] = useState('')
  async function ok() {
    await motor!.criar('movimentos', { id: crypto.randomUUID(), empresa_id: m.empresa_id, obra_id: m.obra_id, material_id: m.material_id, tipo: 'estorno', quantidade: m.quantidade, data: hojeISO(), valor_unitario: null,
      obra_destino_id: null, pedido_id: m.pedido_id, pedido_item: m.pedido_item, solicitacao_id: null, os_id: null, rdo_id: null, origem_id: m.id, documento: null, aplicacao: null, justificativa: j.trim() } as never)
    if (online) void sincronizarAgora()
    aoFechar()
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo="Estornar movimento" rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao variante="perigo" disabled={j.trim().length < 10} onClick={ok}>Estornar</Botao></>}>
      <p className="mb-3 text-sm">{TIPOS_MOVIMENTO[m.tipo]} de {qtd(m.quantidade)} {material?.unidade} de {material?.nome} em {fData(m.data)}. O estorno lança o movimento inverso; o original continua no histórico.{m.tipo === 'transferencia_saida' ? ' A entrada na obra de destino também é estornada.' : ''}</p>
      <Campo rotulo="Justificativa" obrigatorio ajuda="Mínimo de 10 caracteres.">{(i) => <Entrada id={i} value={j} onChange={(e) => setJ(e.target.value)} />}</Campo>
    </Modal>
  )
}

function MaterialForm({ inicial, novo, outros, usado, podeArquivar, aoFechar }: { inicial: Material; novo: boolean; outros: Material[]; usado: boolean; podeArquivar: boolean; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [f, setF] = useState(inicial)
  const [erro, setErro] = useState<string | null>(null)
  const [arquivar, setArquivar] = useState<string | null>(null)
  async function salvar(motivo?: string) {
    if (f.nome.trim().length < 2) return setErro('Informe o nome do material.')
    if (outros.some((o) => o.id !== f.id && !o.arquivado_em && o.nome.trim().toLowerCase() === f.nome.trim().toLowerCase() && o.unidade === f.unidade)) return setErro('Já existe material com este nome e unidade.')
    const reg = { ...f, nome: f.nome.trim(), codigo: f.codigo?.trim() || null, categoria: f.categoria?.trim() || null, estoque_minimo: Number(f.estoque_minimo) || 0, ...(motivo ? { arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo } : {}) }
    try {
      if (novo) await motor!.criar('materiais', reg as never); else await motor!.editar('materiais', inicial as never, reg as never)
      if (online) void sincronizarAgora()
      aoFechar()
    } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={novo ? 'Novo material' : 'Editar material'}
      rodape={<>{!novo && podeArquivar && arquivar === null && <Botao variante="secundario" onClick={() => setArquivar('')}>Arquivar</Botao>}<Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={() => salvar()}>Salvar</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <Campo rotulo="Nome" obrigatorio>{(i) => <Entrada id={i} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Ex.: Cimento CP II 50 kg" maxLength={150} />}</Campo>
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="Unidade" ajuda={usado ? 'Não muda depois de haver movimentos.' : undefined}>{(i) => <Selecao id={i} value={f.unidade} disabled={usado} onChange={(e) => setF({ ...f, unidade: e.target.value as Unidade })}>{UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}</Selecao>}</Campo>
          <Campo rotulo="Estoque mínimo">{(i) => <Entrada id={i} type="number" min={0} step="0.001" value={f.estoque_minimo} onChange={(e) => setF({ ...f, estoque_minimo: Number(e.target.value) })} />}</Campo>
          <Campo rotulo="Código">{(i) => <Entrada id={i} value={f.codigo ?? ''} onChange={(e) => setF({ ...f, codigo: e.target.value })} maxLength={40} />}</Campo>
        </div>
        <Campo rotulo="Categoria">{(i) => <Entrada id={i} value={f.categoria ?? ''} onChange={(e) => setF({ ...f, categoria: e.target.value })} placeholder="Ex.: aglomerantes, agregados, aço" maxLength={80} />}</Campo>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} /> Ativo</label>
        {arquivar !== null && <BlocoArquivar valor={arquivar} aoMudar={setArquivar} aoConfirmar={() => salvar(arquivar.trim())} />}
      </div>
    </Modal>
  )
}
