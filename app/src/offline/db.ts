import Dexie, { type Table } from 'dexie'
import type { Arquivo, Assinatura, Atividade, Categoria, Cliente, Colaborador, CronogramaTarefa, Documento, Equipe, EventoCalendario, Jornada, Fornecedor, Equipamento, EventoEquipamento, Material, MovimentoEstoque, Solicitacao, PedidoCompra, ContratoItem, Medicao, MedicaoItem, Lancamento, Dds, Apr, PermissaoTrabalho, EntregaEpi, Inspecao, FormularioModelo, FormularioResposta, Notificacao, Obra, ObraFinanceiro, Ocorrencia, OrdemServico, Rdo } from '../lib/types'

/** Operação pendente de envio ao servidor (fila de sincronização) */
export interface ItemFila {
  seq?: number
  tabela: TabelaLocal
  registro_id: string
  op: 'insert' | 'update'
  dados: Record<string, unknown>
  base_versao: number | null
  criado_em: string
  tentativas: number
  erro?: string | null
  estado?: 'pendente' | 'falha' | 'conflito'
}

export interface Diretorio { id: string; empresa_id: string; nome: string; cargo: string | null; ativo: boolean; user_id?: string | null }
export interface Meta { chave: string; valor: unknown }

export type TabelaLocal = 'obras' | 'clientes' | 'financeiro' | 'rdos' | 'arquivos' | 'assinaturas' | 'os' | 'atividades' | 'ocorrencias' | 'documentos' | 'cronograma' | 'colaboradores' | 'equipes' | 'jornadas' | 'eventos' | 'fornecedores' | 'equipamentos' | 'eventosEquipamento' | 'materiais' | 'movimentos' | 'solicitacoes' | 'pedidos' | 'contratoItens' | 'medicoes' | 'medicaoItens' | 'lancamentos' | 'dds' | 'aprs' | 'pts' | 'epis' | 'inspecoes' | 'formModelos' | 'formRespostas' | 'notificacoes'

/** Conteúdo de foto/arquivo guardado no dispositivo (enviado ao Storage antes do registro) */
export interface BlobLocal { id: string; caminho: string; blob: Blob; enviado: boolean; criado_em: string }

export class BancoLocal extends Dexie {
  obras!: Table<Obra, string>
  clientes!: Table<Cliente, string>
  financeiro!: Table<ObraFinanceiro, string>
  categorias!: Table<Categoria, string>
  diretorio!: Table<Diretorio, string>
  fila!: Table<ItemFila, number>
  meta!: Table<Meta, string>
  rdos!: Table<Rdo, string>
  arquivos!: Table<Arquivo, string>
  assinaturas!: Table<Assinatura, string>
  blobs!: Table<BlobLocal, string>
  os!: Table<OrdemServico, string>
  atividades!: Table<Atividade, string>
  ocorrencias!: Table<Ocorrencia, string>
  documentos!: Table<Documento, string>
  cronograma!: Table<CronogramaTarefa, string>
  colaboradores!: Table<Colaborador, string>
  equipes!: Table<Equipe, string>
  jornadas!: Table<Jornada, string>
  eventos!: Table<EventoCalendario, string>
  fornecedores!: Table<Fornecedor, string>
  equipamentos!: Table<Equipamento, string>
  eventosEquipamento!: Table<EventoEquipamento, string>
  materiais!: Table<Material, string>
  movimentos!: Table<MovimentoEstoque, string>
  solicitacoes!: Table<Solicitacao, string>
  pedidos!: Table<PedidoCompra, string>
  contratoItens!: Table<ContratoItem, string>
  medicoes!: Table<Medicao, string>
  medicaoItens!: Table<MedicaoItem, string>
  lancamentos!: Table<Lancamento, string>
  dds!: Table<Dds, string>
  aprs!: Table<Apr, string>
  pts!: Table<PermissaoTrabalho, string>
  epis!: Table<EntregaEpi, string>
  inspecoes!: Table<Inspecao, string>
  formModelos!: Table<FormularioModelo, string>
  formRespostas!: Table<FormularioResposta, string>
  notificacoes!: Table<Notificacao, string>

  constructor(nome: string) {
    super(nome)
    this.version(1).stores({
      obras: 'id, empresa_id, cliente_id, status, _sync, nome, codigo',
      clientes: 'id, empresa_id, nome, _sync, codigo',
      financeiro: 'id, obra_id, empresa_id, _sync',
      categorias: 'id, empresa_id',
      diretorio: 'id, empresa_id',
      fila: '++seq, tabela, registro_id',
      meta: 'chave',
    })
    this.version(2).stores({
      rdos: 'id, empresa_id, obra_id, data, status, _sync, [obra_id+data]',
      arquivos: 'id, empresa_id, obra_id, entidade_id, _sync',
      assinaturas: 'id, empresa_id, entidade_id, _sync',
      blobs: 'id, caminho, enviado',
    })
    this.version(3).stores({
      os: 'id, empresa_id, obra_id, status, responsavel_id, _sync',
    })
    this.version(4).stores({
      atividades: 'id, empresa_id, obra_id, status, responsavel_id, _sync',
      ocorrencias: 'id, empresa_id, obra_id, status, _sync',
      documentos: 'id, empresa_id, obra_id, arquivo_id, _sync',
      arquivos: 'id, empresa_id, obra_id, entidade_id, entidade, _sync',
    })
    this.version(5).stores({
      cronograma: 'id, empresa_id, obra_id, parent_id, _sync',
    })
    this.version(6).stores({
      colaboradores: 'id, empresa_id, membro_id, _sync',
      equipes: 'id, empresa_id, obra_id, _sync',
      jornadas: 'id, empresa_id, obra_id, colaborador_id, data, _sync',
      eventos: 'id, empresa_id, obra_id, inicio, _sync',
    })
    this.version(7).stores({
      fornecedores: 'id, empresa_id, _sync',
      equipamentos: 'id, empresa_id, obra_id, _sync',
      eventosEquipamento: 'id, empresa_id, equipamento_id, _sync',
      materiais: 'id, empresa_id, _sync',
      movimentos: 'id, empresa_id, obra_id, material_id, pedido_id, _sync',
      solicitacoes: 'id, empresa_id, obra_id, _sync',
      pedidos: 'id, empresa_id, obra_id, solicitacao_id, _sync',
    })
    this.version(8).stores({
      contratoItens: 'id, empresa_id, obra_id, _sync',
      medicoes: 'id, empresa_id, obra_id, _sync',
      medicaoItens: 'id, empresa_id, medicao_id, contrato_item_id, _sync',
      lancamentos: 'id, empresa_id, obra_id, origem_id, _sync',
    })
    this.version(9).stores({
      dds: 'id, empresa_id, obra_id, _sync',
      aprs: 'id, empresa_id, obra_id, _sync',
      pts: 'id, empresa_id, obra_id, _sync',
      epis: 'id, empresa_id, obra_id, colaborador_id, _sync',
      inspecoes: 'id, empresa_id, obra_id, _sync',
    })
    this.version(10).stores({
      formModelos: 'id, empresa_id, _sync',
      formRespostas: 'id, empresa_id, obra_id, modelo_id, _sync',
    })
    this.version(11).stores({
      notificacoes: 'id, empresa_id, membro_id, criado_em, _sync',
    })
  }
}

let atual: BancoLocal | null = null

/** Um banco local por usuário: dados de um usuário nunca ficam visíveis a outro no mesmo aparelho. */
export function abrirBanco(userId: string): BancoLocal {
  const nome = `obras-${userId}`
  if (atual?.name === nome) return atual
  atual?.close()
  atual = new BancoLocal(nome)
  return atual
}

export function bancoAtual(): BancoLocal {
  if (!atual) throw new Error('Banco local não inicializado')
  return atual
}

export async function apagarBancoAtual() {
  if (!atual) return
  const nome = atual.name
  atual.close()
  atual = null
  await Dexie.delete(nome)
}
