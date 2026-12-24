import { BotaoDitado } from '../../components/Ditado'
import { juntarTexto } from '../../lib/ditado'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, ArrowRight, ClipboardList, CloudSun, Copy, Plus, Save, Send, Trash2 } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { buscarClima } from '../../lib/clima'
import { atividadesDeOs } from '../../lib/os'
import { data as fmtData, dataHora, hojeISO, numero } from '../../lib/format'
import { mensagemErro } from '../../lib/erros'
import { editavel, ehEditor, horasDaLinha, horasEmHHMM, horasJornada, novoIdLinha, rotuloRdo, totaisMaoObra, validarRdo, type ContextoRdo } from '../../lib/rdo'
import {
  ETIQUETAS_SUGERIDAS, ROTULO_SITUACAO, SITUACOES_MAO_OBRA, TEMPOS, type ClimaRdo, type LinhaAtividade, type LinhaEquipamento, type LinhaMaoObra,
  type LinhaMaterial, type LinhaOcorrencia, type Obra, type PeriodoClima, type Rdo, type Tempo,
} from '../../lib/types'
import { FotosPendentes } from '../../components/FotosPendentes'
import { FotosEntidade } from '../../components/Anexos'
import { gravarMidia } from '../../components/Midia'
import { posicaoAtual } from '../../lib/imagem'
import { Abas, Alerta, AreaTexto, Botao, Cabecalho, Campo, Carregando, Cartao, Entrada, Selecao, Vazio } from '../../components/ui'

type Aba = 'geral' | 'equipe' | 'equipamentos' | 'atividades' | 'materiais' | 'ocorrencias' | 'fotos' | 'observacoes'
const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'geral', rotulo: 'Dia e clima' }, { id: 'equipe', rotulo: 'Mão de obra' }, { id: 'equipamentos', rotulo: 'Equipamentos' },
  { id: 'atividades', rotulo: 'Atividades' }, { id: 'materiais', rotulo: 'Materiais' }, { id: 'ocorrencias', rotulo: 'Ocorrências' },
  { id: 'fotos', rotulo: 'Fotos e vídeos' }, { id: 'observacoes', rotulo: 'Observações' },
]

const num = (v: string): number | null => (v.trim() === '' ? null : Number(v.replace(',', '.')))

export function useContextoRdo(): ContextoRdo {
  const { pode, membro, session } = useAuth()
  return {
    podeCriar: pode('rdo', 'criar'), podeEditar: pode('rdo', 'editar'), podeAprovar: pode('rdo', 'aprovar'),
    podeAssinar: pode('rdo', 'assinar'), ehCliente: membro?.perfis?.tipo === 'cliente', userId: session?.user.id ?? null,
  }
}

/** Lista editável de linhas (cada linha vira um cartão no celular) */
export function Linhas<T extends { id: string }>({ itens, aoMudar, novo, render, vazio, rotuloAdicionar }:
  { itens: T[]; aoMudar: (l: T[]) => void; novo: () => T; render: (it: T, set: (p: Partial<T>) => void, i: number) => ReactNode; vazio: string; rotuloAdicionar: string }) {
  return (
    <div className="grid gap-2">
      {itens.length === 0 && <p className="rounded-lg border border-dashed border-borda p-4 text-center text-sm text-suave">{vazio}</p>}
      {itens.map((it, i) => (
        <div key={it.id} className="relative rounded-lg border border-borda bg-superficie p-3 pr-12">
          {render(it, (p) => aoMudar(itens.map((x) => (x.id === it.id ? { ...x, ...p } : x))), i)}
          <button type="button" aria-label={`Remover linha ${i + 1}`} onClick={() => aoMudar(itens.filter((x) => x.id !== it.id))}
            className="absolute right-1 top-1 rounded p-2.5 text-suave hover:bg-rose-50 hover:text-rose-600"><Trash2 className="size-4" /></button>
        </div>
      ))}
      <div><Botao type="button" variante="secundario" icone={<Plus className="size-4" />} disabled={itens.length >= 200} onClick={() => aoMudar([...itens, novo()])}>{rotuloAdicionar}</Botao></div>
    </div>
  )
}

function EditorPeriodo({ rotulo, p, aoMudar }: { rotulo: string; p: PeriodoClima | undefined; aoMudar: (p: PeriodoClima) => void }) {
  const v = p ?? { tempo: null, condicao: null }
  return (
    <fieldset className="rounded-lg border border-borda p-3">
      <legend className="px-1 text-sm font-semibold">{rotulo}</legend>
      <Selecao aria-label={`Tempo — ${rotulo}`} value={v.tempo ?? ''} onChange={(e) => aoMudar({ ...v, tempo: (e.target.value || null) as Tempo | null })}>
        <option value="">Tempo não informado</option>
        {Object.entries(TEMPOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
      </Selecao>
      <div className="mt-2 flex flex-wrap gap-3 text-sm" role="radiogroup" aria-label={`Condição de trabalho — ${rotulo}`}>
        {(['praticavel', 'impraticavel'] as const).map((c) => (
          <label key={c} className="flex min-h-11 items-center gap-2">
            <input type="radio" name={`cond-${rotulo}`} checked={v.condicao === c} onChange={() => aoMudar({ ...v, condicao: c })} />
            {c === 'praticavel' ? 'Praticável' : 'Impraticável'}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function RdoForm() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const { db, empresa, motor, sincronizarAgora, online, pode } = useAuth()
  const ctx = useContextoRdo()
  const [aba, setAba] = useState<Aba>('geral')
  const [r, setR] = useState<Rdo | null>(null)
  const [original, setOriginal] = useState<Rdo | null>(null)
  const [erros, setErros] = useState<string[]>([])
  const [salvando, setSalvando] = useState(false)
  const [climaMsg, setClimaMsg] = useState<{ tipo: 'info' | 'erro' | 'sucesso'; texto: string } | null>(null)
  const [buscandoClima, setBuscandoClima] = useState(false)
  const [pendentes, setPendentes] = useState<File[]>([])
  const [gravandoFotos, setGravandoFotos] = useState<string | null>(null)

  const obras = useLiveQuery(() => (db && empresa ? db.obras.where('empresa_id').equals(empresa.id).toArray() : undefined) as Promise<Obra[] | undefined>, [db, empresa?.id])
  const ordens = useLiveQuery(() => (db && r?.obra_id && pode('os') ? db.os.where('obra_id').equals(r.obra_id).toArray() : []), [db, r?.obra_id]) ?? []
  const existentes = useLiveQuery(() => (db && r?.obra_id ? db.rdos.where('obra_id').equals(r.obra_id).toArray() : []), [db, r?.obra_id]) ?? []

  // carrega o RDO (edição) ou monta um novo
  useEffect(() => {
    if (!db || !empresa) return
    if (id) {
      db.rdos.get(id).then((x) => { if (x) { setR(structuredClone(x)); setOriginal(x) } else setR(null) })
    } else {
      const novo: Rdo = {
        id: crypto.randomUUID(), empresa_id: empresa.id, obra_id: params.get('obra') ?? '', versao: 0,
        numero: null, revisao: 0, rdo_origem_id: null, substituido_por: null, motivo_revisao: null,
        data: params.get('data') ?? hojeISO(), status: 'rascunho', motivo_status: null,
        hora_inicio: '07:00', hora_fim: '17:00', intervalo_min: 60, clima: {},
        mao_obra: [], equipamentos: [], atividades: [], materiais: [], ocorrencias: [], observacoes: null,
        arquivado_em: null, motivo_arquivamento: null,
      }
      setR(novo)
    }
  }, [db, empresa?.id, id]) // eslint-disable-line

  const obra = useMemo(() => obras?.find((o) => o.id === r?.obra_id), [obras, r?.obra_id])
  const duplicado = r && existentes.find((x) => x.id !== r.id && x.data === r.data && !x.substituido_por && !x.arquivado_em)
  const anterior = r && existentes.filter((x) => x.id !== r.id && x.data < r.data && !x.substituido_por && !x.arquivado_em).sort((a, b) => b.data.localeCompare(a.data))[0]

  if (!obras || (id && r === undefined)) return <Carregando />
  if (r === null) return <Vazio titulo="RDO não encontrado" acao={<Link to="/rdos" className="text-destaque underline">Voltar</Link>} />
  if (!r) return <Carregando />
  if (id && original && (!editavel(original.status) || !ehEditor(original, ctx) || original.substituido_por))
    return <Vazio titulo="Este RDO não pode ser editado" texto="RDOs enviados para assinatura ou aprovados ficam bloqueados. Para corrigir, gere uma nova revisão na tela do RDO." acao={<Link to={`/rdos/${id}`} className="text-destaque underline">Abrir RDO</Link>} />
  if (!id && !ctx.podeCriar) return <Vazio titulo="Sem permissão para criar RDO" />

  const set = (p: Partial<Rdo>) => setR({ ...r, ...p })
  const setClima = (p: Partial<ClimaRdo>) => set({ clima: { ...r.clima, ...p, fonte: p.fonte ?? (r.clima.fonte === 'open-meteo' ? 'open-meteo' : 'manual') } })
  const t = totaisMaoObra(r)
  const jornada = horasJornada(r.hora_inicio, r.hora_fim, r.intervalo_min)
  const obrasAtivas = obras.filter((o) => !o.arquivado_em || o.id === r.obra_id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const idxAba = ABAS.findIndex((a) => a.id === aba)

  async function obterClima() {
    if (!obra || obra.latitude == null || obra.longitude == null) return
    setBuscandoClima(true); setClimaMsg(null)
    try {
      const c = await buscarClima(Number(obra.latitude), Number(obra.longitude), r!.data)
      if (!c) { setClimaMsg({ tipo: 'info', texto: 'Não há dados de clima para esta data. Preencha manualmente.' }); return }
      // a condição de trabalho já escolhida é mantida
      const manter = (p: 'manha' | 'tarde' | 'noite') => ({ ...c[p]!, condicao: r!.clima[p]?.condicao ?? null })
      set({ clima: { ...c, manha: manter('manha'), tarde: manter('tarde'), noite: manter('noite') } })
      setClimaMsg({ tipo: 'sucesso', texto: 'Clima preenchido com dados da Open-Meteo para a localização da obra. Confira e ajuste se necessário; a condição de trabalho é escolha sua.' })
    } catch (e) {
      setClimaMsg({ tipo: 'erro', texto: `Não foi possível obter o clima (${mensagemErro(e)}). Preencha manualmente.` })
    } finally { setBuscandoClima(false) }
  }

  function copiarAnterior() {
    if (!anterior) return
    set({
      mao_obra: anterior.mao_obra.map((l) => ({ ...l, id: novoIdLinha() })),
      equipamentos: anterior.equipamentos.map((l) => ({ ...l, id: novoIdLinha() })),
    })
  }

  async function salvar(enviar: boolean) {
    if (!motor || !r) return
    const e = validarRdo(r)
    if (!r.obra_id) e.unshift('Selecione a obra.')
    if (duplicado) e.unshift(`Já existe um RDO desta obra em ${fmtData(r.data)}. Abra o existente ou gere uma revisão.`)
    setErros(e)
    if (e.length) { window.scrollTo({ top: 0, behavior: 'smooth' }); return }
    setSalvando(true)
    try {
      const limpo: Rdo = { ...r, observacoes: r.observacoes?.trim() || null }
      if (!id) {
        await motor.criar('rdos', { ...limpo, status: 'em_preenchimento' } as never)
        // fotos escolhidas antes de salvar: entram na fila depois do RDO (o servidor exige o RDO antes)
        if (pendentes.length && db) {
          const pos = await posicaoAtual(6000)
          const falhas: string[] = []
          for (let i = 0; i < pendentes.length; i++) {
            setGravandoFotos(`Gravando foto ${i + 1} de ${pendentes.length}…`)
            try { await gravarMidia(db, motor, { empresa_id: limpo.empresa_id, obra_id: limpo.obra_id, entidade: 'rdo', entidade_id: limpo.id }, pendentes[i], {}, pos) }
            catch (err) { falhas.push(`${pendentes[i].name}: ${mensagemErro(err)}`) }
          }
          setGravandoFotos(null)
          if (falhas.length) window.alert(`O RDO foi salvo, mas ${falhas.length} arquivo(s) não foram gravados:\n${falhas.join('\n')}`)
        }
        if (enviar) await motor.editar('rdos', { ...limpo, status: 'em_preenchimento' } as never, { ...limpo, status: 'aguardando_revisao' } as never, { separado: true })
      } else {
        const conteudo = { ...limpo, status: original!.status === 'rascunho' ? 'em_preenchimento' : original!.status } as Rdo
        await motor.editar('rdos', original as never, conteudo as never)
        if (enviar) await motor.editar('rdos', conteudo as never, { ...conteudo, status: 'aguardando_revisao' } as never, { separado: true })
      }
      sincronizarAgora()
      nav(`/rdos/${r.id}`, { replace: true })
    } catch (err) {
      setErros([mensagemErro(err)])
    } finally { setSalvando(false) }
  }

  return (
    <div>
      <Cabecalho
        voltar={<Link to={id ? `/rdos/${id}` : r.obra_id ? `/obras/${r.obra_id}` : '/rdos'} className="mb-1 inline-flex items-center gap-1 text-sm text-suave hover:text-texto"><ArrowLeft className="size-4" />Voltar</Link>}
        titulo={id ? `Editar ${rotuloRdo(r)}` : 'Novo RDO'}
        subtitulo={obra ? `${obra.nome} · ${fmtData(r.data)}` : 'Selecione a obra'} />
      {original?.motivo_status && ['devolvido', 'reprovado'].includes(original.status) && (
        <div className="mb-3"><Alerta tipo="aviso"><strong>{original.status === 'devolvido' ? 'Devolvido para correção' : 'Reprovado'}:</strong> {original.motivo_status}</Alerta></div>)}
      {erros.length > 0 && <div className="mb-3"><Alerta tipo="erro"><ul className="list-disc pl-4">{erros.map((e) => <li key={e}>{e}</li>)}</ul></Alerta></div>}

      <Abas abas={ABAS} ativa={aba} aoMudar={setAba} />
      <div className="mt-4 grid gap-4">
        {aba === 'geral' && <>
          <Cartao titulo="Identificação">
            <div className="grid gap-3 md:grid-cols-2">
              <Campo rotulo="Obra" obrigatorio>{(i) => (
                <Selecao id={i} value={r.obra_id} disabled={!!id} onChange={(e) => set({ obra_id: e.target.value })}>
                  <option value="">Selecione…</option>
                  {obrasAtivas.map((o) => <option key={o.id} value={o.id}>{o.nome}{o.codigo ? ` (${o.codigo})` : ''}</option>)}
                </Selecao>)}</Campo>
              <Campo rotulo="Data" obrigatorio erro={duplicado ? 'Já existe um RDO desta obra nesta data.' : null}>{(i) => (
                <Entrada id={i} type="date" value={r.data} disabled={!!id} max="2100-12-31" onChange={(e) => set({ data: e.target.value })} />)}</Campo>
            </div>
            {duplicado && <p className="mt-2 text-sm"><Link className="text-destaque underline" to={`/rdos/${duplicado.id}`}>Abrir o RDO existente desta data</Link></p>}
          </Cartao>
          <Cartao titulo="Expediente">
            <div className="grid grid-cols-3 gap-3">
              <Campo rotulo="Início">{(i) => <Entrada id={i} type="time" value={r.hora_inicio ?? ''} onChange={(e) => set({ hora_inicio: e.target.value || null })} />}</Campo>
              <Campo rotulo="Fim">{(i) => <Entrada id={i} type="time" value={r.hora_fim ?? ''} onChange={(e) => set({ hora_fim: e.target.value || null })} />}</Campo>
              <Campo rotulo="Intervalo (min)">{(i) => <Entrada id={i} type="number" inputMode="numeric" min={0} max={600} value={r.intervalo_min ?? ''} onChange={(e) => set({ intervalo_min: num(e.target.value) })} />}</Campo>
            </div>
            <p className="mt-2 text-sm text-suave">Jornada: {jornada !== null ? `${numero(jornada)} h` : '—'}</p>
          </Cartao>
          <Cartao titulo="Clima" acoes={obra?.latitude != null && obra?.longitude != null
            ? <Botao type="button" variante="secundario" icone={<CloudSun className="size-4" />} carregando={buscandoClima} disabled={!online} onClick={obterClima}>Buscar clima</Botao> : null}>
            {obra && (obra.latitude == null || obra.longitude == null) && <p className="mb-3 text-sm text-suave">Para buscar o clima automaticamente, informe latitude e longitude no cadastro da obra. Enquanto isso, preencha manualmente.</p>}
            {obra?.latitude != null && !online && <p className="mb-3 text-sm text-suave">Sem internet: preencha o clima manualmente.</p>}
            {climaMsg && <div className="mb-3"><Alerta tipo={climaMsg.tipo}>{climaMsg.texto}</Alerta></div>}
            <div className="grid gap-3 md:grid-cols-3">
              <EditorPeriodo rotulo="Manhã" p={r.clima.manha} aoMudar={(p) => setClima({ manha: p })} />
              <EditorPeriodo rotulo="Tarde" p={r.clima.tarde} aoMudar={(p) => setClima({ tarde: p })} />
              <EditorPeriodo rotulo="Noite" p={r.clima.noite} aoMudar={(p) => setClima({ noite: p })} />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <Campo rotulo="Mín. (°C)">{(i) => <Entrada id={i} type="number" inputMode="decimal" step="0.1" value={r.clima.temp_min ?? ''} onChange={(e) => setClima({ temp_min: num(e.target.value) })} />}</Campo>
              <Campo rotulo="Máx. (°C)">{(i) => <Entrada id={i} type="number" inputMode="decimal" step="0.1" value={r.clima.temp_max ?? ''} onChange={(e) => setClima({ temp_max: num(e.target.value) })} />}</Campo>
              <Campo rotulo="Chuva (mm)">{(i) => <Entrada id={i} type="number" inputMode="decimal" step="0.1" min={0} value={r.clima.precipitacao_mm ?? ''} onChange={(e) => setClima({ precipitacao_mm: num(e.target.value) })} />}</Campo>
            </div>
            {r.clima.fonte === 'open-meteo' && <p className="mt-2 text-xs text-suave">Fonte: Open-Meteo (open-meteo.com), consultado em {dataHora(r.clima.obtido_em)}.</p>}
          </Cartao>
        </>}

        {aba === 'equipe' && <Cartao titulo={`Mão de obra — ${t.efetivo} pessoas · ${numero(t.hh)} homem-hora`}
          acoes={anterior && <Botao type="button" variante="secundario" icone={<Copy className="size-4" />} onClick={() => { if (r.mao_obra.length + r.equipamentos.length === 0 || confirm('Substituir mão de obra e equipamentos pelos do RDO anterior?')) copiarAnterior() }}>Copiar de {fmtData(anterior.data)}</Botao>}>
          <Linhas<LinhaMaoObra> itens={r.mao_obra} aoMudar={(l) => set({ mao_obra: l })} vazio="Nenhuma pessoa ou função registrada." rotuloAdicionar="Adicionar pessoa ou função"
            novo={() => ({ id: novoIdLinha(), funcao: '', quantidade: 1, horas: jornada, tipo: 'propria', empresa: null, situacao: 'presente',
              nome: null, entrada: r.hora_inicio, saida: r.hora_fim, intervalo: r.intervalo_min != null ? horasEmHHMM(r.intervalo_min / 60) : null })}
            render={(l, s, i) => {
              const calc = !!(l.entrada && l.saida)
              return (
              <div className="grid grid-cols-2 gap-2 md:grid-cols-8">
                <Campo rotulo="Nome (opcional)" className="col-span-2">{(k) => <Entrada id={k} value={l.nome ?? ''} placeholder="Ex.: João Silva" onChange={(e) => s({ nome: e.target.value || null, quantidade: e.target.value ? 1 : l.quantidade })} aria-label={`Nome ${i + 1}`} />}</Campo>
                <Campo rotulo="Função" className="col-span-2">{(k) => <Entrada id={k} value={l.funcao} placeholder="Ex.: Pedreiro" onChange={(e) => s({ funcao: e.target.value })} aria-label={`Função ${i + 1}`} />}</Campo>
                <Campo rotulo="Presença">{(k) => <Selecao id={k} value={l.situacao} onChange={(e) => s({ situacao: e.target.value })}>{SITUACOES_MAO_OBRA.map((x) => <option key={x} value={x}>{ROTULO_SITUACAO[x]}</option>)}</Selecao>}</Campo>
                <Campo rotulo="Qtd.">{(k) => <Entrada id={k} type="number" inputMode="numeric" min={0} disabled={!!l.nome} value={l.quantidade} onChange={(e) => s({ quantidade: Number(e.target.value) })} />}</Campo>
                <Campo rotulo="Vínculo" className="col-span-2">{(k) => <Selecao id={k} value={l.tipo} onChange={(e) => s({ tipo: e.target.value as LinhaMaoObra['tipo'] })}><option value="propria">Própria</option><option value="terceirizada">Terceirizada</option></Selecao>}</Campo>
                <Campo rotulo="Entrada">{(k) => <Entrada id={k} type="time" value={l.entrada ?? ''} onChange={(e) => s({ entrada: e.target.value || null })} />}</Campo>
                <Campo rotulo="Saída">{(k) => <Entrada id={k} type="time" value={l.saida ?? ''} onChange={(e) => s({ saida: e.target.value || null })} />}</Campo>
                <Campo rotulo="Intervalo">{(k) => <Entrada id={k} type="time" value={l.intervalo ?? ''} onChange={(e) => s({ intervalo: e.target.value || null })} />}</Campo>
                <Campo rotulo="Horas trabalhadas">{(k) => calc
                  ? <p id={k} className="flex min-h-11 items-center font-semibold" aria-live="polite">{horasEmHHMM(horasDaLinha(l))}</p>
                  : <Entrada id={k} type="number" inputMode="decimal" step="0.5" min={0} max={24} value={l.horas ?? ''} onChange={(e) => s({ horas: num(e.target.value) })} />}</Campo>
                {l.tipo === 'terceirizada' && <Campo rotulo="Empresa terceirizada" className="col-span-2 md:col-span-4">{(k) => <Entrada id={k} value={l.empresa ?? ''} onChange={(e) => s({ empresa: e.target.value || null })} />}</Campo>}
              </div>) }} />
        </Cartao>}

        {aba === 'equipamentos' && <Cartao titulo="Equipamentos">
          <Linhas<LinhaEquipamento> itens={r.equipamentos} aoMudar={(l) => set({ equipamentos: l })} vazio="Nenhum equipamento registrado." rotuloAdicionar="Adicionar equipamento"
            novo={() => ({ id: novoIdLinha(), descricao: '', quantidade: 1, horas: null, situacao: 'operando' })}
            render={(l, s, i) => (
              <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
                <Campo rotulo="Descrição" className="col-span-2">{(k) => <Entrada id={k} value={l.descricao} placeholder="Ex.: Betoneira 400 L" onChange={(e) => s({ descricao: e.target.value })} aria-label={`Equipamento ${i + 1}`} />}</Campo>
                <Campo rotulo="Qtd.">{(k) => <Entrada id={k} type="number" inputMode="numeric" min={0} value={l.quantidade} onChange={(e) => s({ quantidade: Number(e.target.value) })} />}</Campo>
                <Campo rotulo="Horas de uso">{(k) => <Entrada id={k} type="number" inputMode="decimal" step="0.5" min={0} max={24} value={l.horas ?? ''} onChange={(e) => s({ horas: num(e.target.value) })} />}</Campo>
                <Campo rotulo="Situação">{(k) => <Selecao id={k} value={l.situacao} onChange={(e) => s({ situacao: e.target.value as LinhaEquipamento['situacao'] })}><option value="operando">Operando</option><option value="parado">Parado</option><option value="manutencao">Em manutenção</option></Selecao>}</Campo>
              </div>)} />
        </Cartao>}

        {aba === 'atividades' && <Cartao titulo="Atividades executadas" acoes={pode('os') && (() => {
          const novas = atividadesDeOs(ordens, r)
          return <Botao type="button" variante="secundario" icone={<ClipboardList className="size-4" />} disabled={novas.length === 0}
            title={novas.length === 0 ? 'Nenhuma OS finalizada nesta data ainda não importada' : undefined}
            onClick={() => set({ atividades: [...r.atividades, ...novas] })}>Importar OS do dia ({novas.length})</Botao>
        })()}>
          <Linhas<LinhaAtividade> itens={r.atividades} aoMudar={(l) => set({ atividades: l })} vazio="Nenhuma atividade registrada." rotuloAdicionar="Adicionar atividade"
            novo={() => ({ id: novoIdLinha(), descricao: '', local: null, percentual: null, situacao: 'em_andamento' })}
            render={(l, s, i) => (
              <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
                <Campo rotulo="Descrição" className="col-span-2 md:col-span-3">{(k) => <AreaTexto id={k} rows={2} value={l.descricao} onChange={(e) => s({ descricao: e.target.value })} aria-label={`Atividade ${i + 1}`} />}</Campo>
                <Campo rotulo="Local / frente" className="col-span-2 md:col-span-1">{(k) => <Entrada id={k} value={l.local ?? ''} placeholder="Ex.: Bloco B, 2º pav." onChange={(e) => s({ local: e.target.value || null })} />}</Campo>
                <Campo rotulo="% concluído">{(k) => <Entrada id={k} type="number" inputMode="decimal" min={0} max={100} value={l.percentual ?? ''} onChange={(e) => s({ percentual: num(e.target.value) })} />}</Campo>
                <Campo rotulo="Situação">{(k) => <Selecao id={k} value={l.situacao} onChange={(e) => s({ situacao: e.target.value as LinhaAtividade['situacao'] })}><option value="iniciada">Iniciada</option><option value="em_andamento">Em andamento</option><option value="concluida">Concluída</option><option value="paralisada">Paralisada</option></Selecao>}</Campo>
              </div>)} />
        </Cartao>}

        {aba === 'materiais' && <Cartao titulo="Materiais recebidos e utilizados">
          <Linhas<LinhaMaterial> itens={r.materiais} aoMudar={(l) => set({ materiais: l })} vazio="Nenhum material registrado." rotuloAdicionar="Adicionar material"
            novo={() => ({ id: novoIdLinha(), descricao: '', quantidade: 1, unidade: 'un', fornecedor: null, nota_fiscal: null, movimento: 'recebido' })}
            render={(l, s, i) => (
              <div className="grid grid-cols-2 gap-2 md:grid-cols-7">
                <Campo rotulo="Movimento">{(k) => <Selecao id={k} value={l.movimento ?? 'recebido'} onChange={(e) => s({ movimento: e.target.value as LinhaMaterial['movimento'] })}><option value="recebido">Recebido</option><option value="utilizado">Utilizado</option></Selecao>}</Campo>
                <Campo rotulo="Material" className="col-span-2">{(k) => <Entrada id={k} value={l.descricao} onChange={(e) => s({ descricao: e.target.value })} aria-label={`Material ${i + 1}`} />}</Campo>
                <Campo rotulo="Qtd.">{(k) => <Entrada id={k} type="number" inputMode="decimal" min={0} step="any" value={l.quantidade} onChange={(e) => s({ quantidade: Number(e.target.value) })} />}</Campo>
                <Campo rotulo="Unidade">{(k) => <Selecao id={k} value={l.unidade} onChange={(e) => s({ unidade: e.target.value })}>{['un', 'm', 'm²', 'm³', 'kg', 't', 'L', 'sc', 'cx', 'pç', 'vb'].map((u) => <option key={u}>{u}</option>)}</Selecao>}</Campo>
                <Campo rotulo="Fornecedor">{(k) => <Entrada id={k} value={l.fornecedor ?? ''} onChange={(e) => s({ fornecedor: e.target.value || null })} />}</Campo>
                <Campo rotulo="Nota fiscal">{(k) => <Entrada id={k} value={l.nota_fiscal ?? ''} onChange={(e) => s({ nota_fiscal: e.target.value || null })} />}</Campo>
              </div>)} />
        </Cartao>}

        {aba === 'ocorrencias' && <Cartao titulo="Ocorrências do dia">
          <Linhas<LinhaOcorrencia> itens={r.ocorrencias} aoMudar={(l) => set({ ocorrencias: l })} vazio="Nenhuma ocorrência registrada." rotuloAdicionar="Adicionar ocorrência"
            novo={() => ({ id: novoIdLinha(), tipo: 'outro', descricao: '', gravidade: 'baixa' })}
            render={(l, s, i) => (
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                <Campo rotulo="Tipo">{(k) => <Selecao id={k} value={l.tipo} onChange={(e) => s({ tipo: e.target.value as LinhaOcorrencia['tipo'] })}>
                  <option value="seguranca">Segurança</option><option value="qualidade">Qualidade</option><option value="clima">Clima</option><option value="atraso">Atraso</option><option value="acidente">Acidente</option><option value="outro">Outro</option></Selecao>}</Campo>
                <Campo rotulo="Gravidade">{(k) => <Selecao id={k} value={l.gravidade} onChange={(e) => s({ gravidade: e.target.value as LinhaOcorrencia['gravidade'] })}><option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option></Selecao>}</Campo>
                <Campo rotulo="Descrição" className="col-span-2">{(k) => <AreaTexto id={k} rows={2} value={l.descricao} onChange={(e) => s({ descricao: e.target.value })} aria-label={`Ocorrência ${i + 1}`} />}</Campo>
                <div className="col-span-2 md:col-span-4"><p className="mb-1 text-sm font-medium">Etiquetas</p>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Etiquetas da ocorrência ${i + 1}`}>
                    {ETIQUETAS_SUGERIDAS.map((et) => { const on = (l.etiquetas ?? []).includes(et); return (
                      <button key={et} type="button" aria-pressed={on} onClick={() => s({ etiquetas: on ? (l.etiquetas ?? []).filter((x) => x !== et) : [...(l.etiquetas ?? []), et] })}
                        className={`min-h-9 rounded-full border px-3 text-xs ${on ? 'border-primaria bg-primaria/20 font-semibold text-destaque' : 'border-borda text-suave hover:border-primaria'}`}>{et}</button>) })}
                  </div></div>
              </div>)} />
        </Cartao>}

        {aba === 'fotos' && (id
          ? <FotosEntidade entidade="rdo" registro={r} podeEditar comVideo titulo="Fotos e vídeos" ajuda="" vinculos={r.atividades.map((a) => ({ id: `atividade:${a.id}`, rotulo: a.descricao.slice(0, 60) || 'Atividade' }))} />
          : <FotosPendentes itens={pendentes} aoMudar={setPendentes} />)}
        {gravandoFotos && <p className="mt-2 text-sm text-suave" role="status">{gravandoFotos}</p>}

        {aba === 'observacoes' && <Cartao titulo="Observações gerais">
          <AreaTexto rows={8} maxLength={20000} aria-label="Observações" value={r.observacoes ?? ''} onChange={(e) => set({ observacoes: e.target.value })} />
          <BotaoDitado aoTexto={(t) => setR((x) => (x ? { ...x, observacoes: juntarTexto(x.observacoes ?? '', t) } : x))} />
          <p className="mt-2 text-xs text-suave">As fotos e vídeos ficam na seção "Fotos e vídeos". As assinaturas são feitas na tela do RDO depois de salvar.</p>
        </Cartao>}
      </div>

      <div className="sticky bottom-16 z-20 -mx-3 mt-4 border-t border-borda bg-superficie/95 px-3 py-2 backdrop-blur md:bottom-0 md:mx-0 md:rounded-xl md:border">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1">
            <Botao type="button" variante="fantasma" disabled={idxAba === 0} onClick={() => setAba(ABAS[idxAba - 1].id)} aria-label="Seção anterior"><ArrowLeft className="size-4" /></Botao>
            <Botao type="button" variante="fantasma" disabled={idxAba === ABAS.length - 1} onClick={() => setAba(ABAS[idxAba + 1].id)} aria-label="Próxima seção"><ArrowRight className="size-4" /></Botao>
          </div>
          <div className="flex gap-2">
            <Botao type="button" variante="secundario" icone={<Save className="size-4" />} carregando={salvando} onClick={() => salvar(false)}>Salvar</Botao>
            <Botao type="button" icone={<Send className="size-4" />} carregando={salvando} onClick={() => salvar(true)}>Salvar e enviar para revisão</Botao>
          </div>
        </div>
      </div>
    </div>
  )
}
