import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { dataHora } from '../lib/format'
import { mensagemErro } from '../lib/erros'
import type { Auditoria as Aud } from '../lib/types'
import { Alerta, Botao, Cabecalho, Carregando, Entrada, Selecao, SemConexao, Vazio } from '../components/ui'

const TABELAS: Record<string, string> = {
  obras: 'Obra', obra_financeiro: 'Financeiro da obra', obra_membros: 'Equipe da obra', clientes: 'Cliente', membros: 'Usuário',
  perfis: 'Perfil', perfil_permissoes: 'Permissão do perfil', membro_permissoes: 'Permissão individual', convites: 'Convite',
  empresas: 'Empresa', categorias_obra: 'Categoria',
}
const ACOES: Record<string, string> = { INSERT: 'Criação', UPDATE: 'Alteração', DELETE: 'Remoção', ARQUIVAR: 'Arquivamento', DESARQUIVAR: 'Desarquivamento' }
const CAMPOS: Record<string, string> = {
  nome: 'Nome', status: 'Status', percentual_conclusao: '% de conclusão', cliente_id: 'Cliente', categoria_id: 'Tipo de serviço',
  data_inicio_prevista: 'Início previsto', data_inicio_real: 'Início real', data_conclusao_prevista: 'Conclusão prevista', data_conclusao_real: 'Conclusão real',
  valor_contratado: 'Valor contratado', orcamento_previsto: 'Orçamento previsto', arquivado_em: 'Arquivado em', motivo_arquivamento: 'Justificativa',
  perfil_id: 'Perfil', ativo: 'Ativo', documento: 'CPF/CNPJ', escopo: 'Escopo', observacoes: 'Observações', cor_primaria: 'Cor primária',
  logo_path: 'Logo', gestor_id: 'Gestor', supervisor_id: 'Supervisor', cargo: 'Cargo', email: 'E-mail', telefone: 'Telefone',
}

const fmt = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v))

function useNomesUsuarios(empresaId?: string) {
  const [nomes, setNomes] = useState<Map<string, string>>(new Map())
  useEffect(() => {
    if (!empresaId) return
    supabase.from('membros').select('user_id, nome').eq('empresa_id', empresaId).then(({ data }) => {
      setNomes(new Map((data ?? []).map((m) => [m.user_id as string, m.nome as string])))
    })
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
                <td className="py-0.5"><span className="text-rose-700 line-through decoration-rose-400 dark:text-rose-300">{fmt(a.dados_anteriores?.[c])}</span> → <span className="text-emerald-700 dark:text-emerald-300">{fmt(a.dados_novos?.[c])}</span></td></tr>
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
    supabase.from('auditoria').select('*').in('tabela', tabela)
      .or(`registro_id.eq.${registro},registro_id.like.${registro}:*`).order('criado_em', { ascending: false }).limit(200)
      .then(({ data, error }) => { if (error) setErro(mensagemErro(error)); else setItens(data as Aud[]) })
  }, [online, registro, tabela.join()]) // eslint-disable-line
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
    let q = supabase.from('auditoria').select('*').eq('empresa_id', empresa.id).order('criado_em', { ascending: false }).range(pagina * POR, pagina * POR + POR - 1)
    if (tabela) q = q.eq('tabela', tabela)
    if (de) q = q.gte('criado_em', `${de}T00:00:00-03:00`)
    if (ate) q = q.lte('criado_em', `${ate}T23:59:59-03:00`)
    q.then(({ data, error }) => {
      setCarregando(false)
      if (error) return setErro(mensagemErro(error))
      setItens((ant) => (pagina === 0 ? (data as Aud[]) : [...ant, ...(data as Aud[])]))
      setFim((data ?? []).length < POR)
    })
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
