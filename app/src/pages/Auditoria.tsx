import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { api } from '../lib/api'
import { data, dataHora } from '../lib/format'
import { mensagemErro } from '../lib/erros'
import { STATUS_OBRA, STATUS_OCORRENCIA, STATUS_RDO, type Auditoria as Aud } from '../lib/types'
import { Alerta, Botao, Cabecalho, Carregando, Entrada, Selecao, SemConexao, Vazio } from '../components/ui'

const TABELAS: Record<string, string> = {
  obras: 'Obra', obra_financeiro: 'Valores da obra', clientes: 'Cliente', rdos: 'RDO', assinaturas: 'Assinatura',
  arquivos: 'Foto ou arquivo', ocorrencias: 'Ocorrência', documentos: 'Documento', membros: 'Usuário',
  empresas: 'Empresa', categorias_obra: 'Tipo de serviço',
}
const ACOES: Record<string, string> = { INSERT: 'Criação', UPDATE: 'Alteração', DELETE: 'Remoção', ARQUIVAR: 'Arquivamento', DESARQUIVAR: 'Desarquivamento' }
const CAMPOS: Record<string, string> = {
  nome: 'Nome', status: 'Status', percentual_conclusao: '% de conclusão', cliente_id: 'Cliente', categoria_id: 'Tipo de serviço',
  data_inicio_prevista: 'Início previsto', data_inicio_real: 'Início real', data_conclusao_prevista: 'Conclusão prevista', data_conclusao_real: 'Conclusão real',
  valor_contratado: 'Valor contratado', orcamento_previsto: 'Orçamento previsto', arquivado_em: 'Arquivado em', motivo_arquivamento: 'Justificativa',
  perfil_id: 'Perfil', ativo: 'Ativo', documento: 'CPF/CNPJ', escopo: 'Escopo', observacoes: 'Observações', cor_primaria: 'Cor primária',
  logo_path: 'Logo', gestor_id: 'Gestor', supervisor_id: 'Supervisor', cargo: 'Cargo', email: 'E-mail', telefone: 'Telefone',
  status_alterado_em: 'Status alterado em', status_alterado_por: 'Status alterado por', aprovado_em: 'Aprovado em', aprovado_por: 'Aprovado por',
  bloqueado: 'Travado', motivo_reprovacao: 'Motivo da devolução', motivo_devolucao: 'Motivo da devolução', arquivado_por: 'Arquivado por',
  data: 'Data', titulo: 'Título', descricao: 'Descrição', gravidade: 'Gravidade', visivel_cliente: 'Visível ao cliente', perfil: 'Perfil',
}
const STATUS: Record<string, Record<string, { rotulo: string }>> = { obras: STATUS_OBRA, rdos: STATUS_RDO, ocorrencias: STATUS_OCORRENCIA }
const ISO_DATA = /^\d{4}-\d{2}-\d{2}$/
const ISO_HORA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

const fmt = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v))
// valor legível: status pelo rótulo, sim/não, datas no formato brasileiro e pessoas pelo nome
function valor(tabela: string, campo: string, v: unknown, nomes: Map<string, string>): string {
  if (v === true) return 'Sim'
  if (v === false) return 'Não'
  if (typeof v === 'string') {
    if (campo === 'status' && STATUS[tabela]?.[v]) return STATUS[tabela][v].rotulo
    if (/_por$|^usuario_id$|^gestor_id$|^supervisor_id$/.test(campo)) return nomes.get(v) ?? 'Usuário'
    if (ISO_HORA.test(v)) return dataHora(v)
    if (ISO_DATA.test(v)) return data(v)
  }
  return fmt(v)
}

function useNomesUsuarios(empresaId?: string) {
  const [nomes, setNomes] = useState<Map<string, string>>(new Map())
  useEffect(() => {
    if (!empresaId) return
    api<{ user_id: string; nome: string }[]>('diretorio', { empresa_id: empresaId }).then((data) => {
      setNomes(new Map(data.map((m) => [m.user_id, m.nome])))
    }).catch(() => undefined)
  }, [empresaId])
  return nomes
}

function ItemAuditoria({ a, nomes }: { a: Aud; nomes: Map<string, string> }) {
  const campos = a.acao === 'UPDATE' || a.acao.includes('ARQUIVAR') ? (a.campos_alterados ?? []) : []
  return (
    <li className="border-b border-borda py-3 last:border-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span><strong>{ACOES[a.acao] ?? a.acao}</strong> · {TABELAS[a.tabela] ?? a.tabela}
          {a.dados_novos?.nome || a.dados_anteriores?.nome ? <> · {fmt(a.dados_novos?.nome ?? a.dados_anteriores?.nome)}</> : null}</span>
        <span className="text-xs text-suave">{dataHora(a.criado_em)} · {a.usuario_id ? nomes.get(a.usuario_id) ?? 'Usuário' : 'Sistema'}</span>
      </div>
      {campos.length > 0 && (
        <table className="mt-1 w-full text-xs">
          <tbody>
            {campos.map((c) => (
              <tr key={c}><td className="w-40 py-0.5 pr-2 text-suave">{CAMPOS[c] ?? c}</td>
                <td className="py-0.5"><span className="text-rose-700 line-through decoration-rose-400 dark:text-rose-300">{valor(a.tabela, c, a.dados_anteriores?.[c], nomes)}</span> → <span className="text-emerald-700 dark:text-emerald-300">{valor(a.tabela, c, a.dados_novos?.[c], nomes)}</span></td></tr>
            ))}
          </tbody>
        </table>
      )}
    </li>
  )
}

/** Histórico de um registro (aba Histórico das páginas de obra e cliente) */
export function HistoricoAuditoria({ tabela, registro }: { tabela: string[]; registro: string }) {
  const { online, empresa } = useAuth()
  const [itens, setItens] = useState<Aud[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const nomes = useNomesUsuarios(empresa?.id)
  useEffect(() => {
    if (!online) return
    if (!empresa) return
    api<Aud[]>('auditoria.listar', { empresa_id: empresa.id, tabelas: tabela, registro, por: 200 })
      .then(setItens).catch((e) => setErro(mensagemErro(e)))
  }, [online, registro, tabela.join(), empresa?.id]) // eslint-disable-line
  if (!online) return <SemConexao />
  if (erro) return <Alerta tipo="erro">{erro}</Alerta>
  if (!itens) return <Carregando />
  if (!itens.length) return <Vazio titulo="Sem histórico" texto="O histórico aparece depois que o registro é sincronizado." />
  return <ul className="rounded-xl border border-borda bg-superficie px-4">{itens.map((a) => <ItemAuditoria key={a.id} a={a} nomes={nomes} />)}</ul>
}

export function Auditoria() {
  const { online, empresa } = useAuth()
  const [tabela, setTabela] = useState('')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [itens, setItens] = useState<Aud[]>([])
  const [pagina, setPagina] = useState(0)
  const [fim, setFim] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const nomes = useNomesUsuarios(empresa?.id)
  const POR = 50

  useEffect(() => {
    if (!online || !empresa) return
    setCarregando(true)
    api<Aud[]>('auditoria.listar', {
      empresa_id: empresa.id, tabelas: tabela ? [tabela] : null, pagina, por: POR,
      de: de ? `${de}T00:00:00-03:00` : null, ate: ate ? `${ate}T23:59:59-03:00` : null,
    }).then((data) => {
      setCarregando(false)
      setItens((ant) => (pagina === 0 ? data : [...ant, ...data]))
      setFim(data.length < POR)
    }).catch((e) => { setCarregando(false); setErro(mensagemErro(e)) })
  }, [online, empresa, tabela, de, ate, pagina])

  if (!online) return <><Cabecalho titulo="Auditoria" /><SemConexao /></>
  const filtrar = (f: () => void) => { setPagina(0); f() }
  return (
    <div>
      <Cabecalho titulo="Auditoria" subtitulo="Histórico imutável de todas as alterações: quem, quando, valor anterior e novo." />
      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4">
        <Selecao value={tabela} onChange={(e) => filtrar(() => setTabela(e.target.value))} aria-label="Tipo de registro">
          <option value="">Todos os registros</option>{Object.entries(TABELAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Selecao>
        <Entrada type="date" value={de} onChange={(e) => filtrar(() => setDe(e.target.value))} aria-label="De" />
        <Entrada type="date" value={ate} onChange={(e) => filtrar(() => setAte(e.target.value))} aria-label="Até" />
      </div>
      {erro && <Alerta tipo="erro">{erro}</Alerta>}
      {itens.length === 0 && !carregando ? <Vazio titulo="Nenhum registro no período" /> : (
        <ul className="rounded-xl border border-borda bg-superficie px-4">{itens.map((a) => <ItemAuditoria key={a.id} a={a} nomes={nomes} />)}</ul>
      )}
      {carregando && <Carregando />}
      {!fim && !carregando && itens.length > 0 && <div className="mt-3 text-center"><Botao variante="secundario" onClick={() => setPagina((p) => p + 1)}>Carregar mais</Botao></div>}
    </div>
  )
}
