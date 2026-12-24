export type StatusObra = 'prevista' | 'em_andamento' | 'paralisada' | 'concluida' | 'cancelada'

export const STATUS_OBRA: Record<StatusObra, { rotulo: string; cor: string }> = {
  prevista: { rotulo: 'Prevista', cor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' },
  em_andamento: { rotulo: 'Em andamento', cor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  paralisada: { rotulo: 'Paralisada', cor: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200' },
  concluida: { rotulo: 'Concluída', cor: 'bg-stone-200 text-stone-800 dark:bg-stone-700/60 dark:text-stone-100' },
  cancelada: { rotulo: 'Cancelada', cor: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200' },
}

/** Estado de sincronização de um registro local */
export type EstadoSync = 'local' | 'pendente' | 'sincronizando' | 'sincronizado' | 'falha' | 'conflito'

export interface Registro {
  id: string
  empresa_id: string
  versao: number
  criado_em?: string
  atualizado_em?: string
  /** campos locais (não vão ao servidor) */
  _sync?: EstadoSync
  _erro?: string | null
  _servidor?: Record<string, unknown> | null
}

export interface Empresa {
  id: string
  razao_social: string
  nome_fantasia: string | null
  cnpj: string | null
  email: string | null
  telefone: string | null
  endereco: string | null
  cidade: string | null
  estado: string | null
  logo_path: string | null
  cor_primaria: string
  cor_secundaria: string
  prefixo_obra: string
  prefixo_cliente: string
  demonstracao: boolean
  versao: number
}

export interface Perfil {
  id: string
  empresa_id: string
  nome: string
  descricao: string | null
  tipo: 'interno' | 'colaborador' | 'cliente'
  administrador: boolean
  todas_obras: boolean
  sistema: boolean
  versao: number
}

export interface Membro {
  id: string
  empresa_id: string
  user_id: string
  perfil_id: string
  cliente_id: string | null
  nome: string
  email: string
  telefone: string | null
  cargo: string | null
  ativo: boolean
  versao: number
  empresas?: Empresa
  perfis?: Perfil
  /** Permissões efetivas ("modulo:acao"), calculadas pelo servidor */
  permissoes?: string[]
}

export interface Cliente extends Registro {
  codigo: string | null
  tipo_pessoa: 'PF' | 'PJ'
  nome: string
  nome_fantasia: string | null
  documento: string | null
  email: string | null
  telefone: string | null
  contato: string | null
  endereco: string | null
  cidade: string | null
  estado: string | null
  observacoes: string | null
  arquivado_em: string | null
  motivo_arquivamento: string | null
}

export interface Obra extends Registro {
  /** foto de capa do card (caminho do arquivo no servidor) */
  capa_caminho?: string | null
  codigo: string | null
  nome: string
  cliente_id: string
  categoria_id: string | null
  numero_contrato: string | null
  numero_pedido: string | null
  numero_proposta: string | null
  endereco: string | null
  cidade: string | null
  estado: string | null
  latitude: number | null
  longitude: number | null
  responsavel_tecnico: string | null
  crea: string | null
  art_rrt: string | null
  gestor_id: string | null
  supervisor_id: string | null
  data_inicio_prevista: string | null
  data_inicio_real: string | null
  data_conclusao_prevista: string | null
  data_conclusao_real: string | null
  escopo: string | null
  observacoes: string | null
  status: StatusObra
  percentual_conclusao: number
  arquivado_em: string | null
  motivo_arquivamento: string | null
  /** campos da view v_obras */
  cliente_nome?: string | null
  categoria_nome?: string | null
  atrasada?: boolean
}

export interface ObraFinanceiro extends Registro {
  obra_id: string
  valor_contratado: number | null
  orcamento_previsto: number | null
}

export interface Categoria {
  id: string
  empresa_id: string
  nome: string
  ativo: boolean
  ordem: number
  versao: number
}

export interface Convite {
  id: string
  empresa_id: string
  email: string
  nome: string
  cargo: string | null
  perfil_id: string
  cliente_id: string | null
  criado_em: string
  expira_em: string
  aceito_em: string | null
  revogado_em: string | null
}

export interface Auditoria {
  id: number
  empresa_id: string
  tabela: string
  registro_id: string
  acao: string
  usuario_id: string | null
  dados_anteriores: Record<string, unknown> | null
  dados_novos: Record<string, unknown> | null
  campos_alterados: string[] | null
  criado_em: string
}

// ----------------------------------------------------------------- Fase 2A: RDO

export type StatusRdo = 'rascunho' | 'em_preenchimento' | 'aguardando_revisao' | 'devolvido' | 'aguardando_assinatura'
  | 'aguardando_aprovacao_cliente' | 'aprovado' | 'reprovado' | 'finalizado'

export const STATUS_RDO: Record<StatusRdo, { rotulo: string; cor: string }> = {
  rascunho: { rotulo: 'Rascunho', cor: 'bg-stone-200 text-stone-800 dark:bg-stone-700/60 dark:text-stone-100' },
  em_preenchimento: { rotulo: 'Em preenchimento', cor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' },
  aguardando_revisao: { rotulo: 'Aguardando revisão', cor: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200' },
  devolvido: { rotulo: 'Devolvido para correção', cor: 'bg-orange-100 text-orange-900 dark:bg-orange-900/40 dark:text-orange-200' },
  aguardando_assinatura: { rotulo: 'Aguardando assinatura', cor: 'bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-200' },
  aguardando_aprovacao_cliente: { rotulo: 'Aguardando aprovação do cliente', cor: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-900/40 dark:text-indigo-200' },
  aprovado: { rotulo: 'Aprovado', cor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  reprovado: { rotulo: 'Reprovado', cor: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200' },
  finalizado: { rotulo: 'Finalizado', cor: 'bg-stone-800 text-white dark:bg-stone-200 dark:text-stone-900' },
}
export const STATUS_RDO_EDITAVEIS: StatusRdo[] = ['rascunho', 'em_preenchimento', 'devolvido', 'reprovado']

export type Tempo = 'ensolarado' | 'parcialmente_nublado' | 'nublado' | 'chuvoso' | 'tempestade' | 'neblina'
export const TEMPOS: Record<Tempo, string> = {
  ensolarado: 'Ensolarado', parcialmente_nublado: 'Parcialmente nublado', nublado: 'Nublado',
  chuvoso: 'Chuvoso', tempestade: 'Tempestade', neblina: 'Neblina',
}
export interface PeriodoClima { tempo: Tempo | null; condicao: 'praticavel' | 'impraticavel' | null }
export interface ClimaRdo {
  manha?: PeriodoClima; tarde?: PeriodoClima; noite?: PeriodoClima
  temp_min?: number | null; temp_max?: number | null; precipitacao_mm?: number | null
  fonte?: 'manual' | 'open-meteo'; obtido_em?: string | null
}

export const SITUACOES_MAO_OBRA = ['presente', 'falta', 'falta_justificada', 'atestado', 'afastado', 'ferias', 'folga', 'treinamento', 'deslocamento'] as const
export const ROTULO_SITUACAO: Record<string, string> = {
  presente: 'Presente', falta: 'Falta', falta_justificada: 'Falta justificada', atestado: 'Atestado', afastado: 'Afastado',
  ferias: 'Férias', folga: 'Folga', treinamento: 'Treinamento', deslocamento: 'Deslocamento',
}
export interface LinhaMaoObra {
  id: string; funcao: string; quantidade: number; horas: number | null; tipo: 'propria' | 'terceirizada'; empresa?: string | null; situacao: string
  /** opcional: lançamento por pessoa, com horários (as horas são calculadas) */
  nome?: string | null; entrada?: string | null; saida?: string | null; intervalo?: string | null
}
export interface LinhaEquipamento { id: string; descricao: string; quantidade: number; horas: number | null; situacao: 'operando' | 'parado' | 'manutencao' }
export interface LinhaAtividade { id: string; descricao: string; local?: string | null; percentual?: number | null; situacao: 'iniciada' | 'em_andamento' | 'concluida' | 'paralisada' }
export interface LinhaMaterial { id: string; descricao: string; quantidade: number; unidade: string; fornecedor?: string | null; nota_fiscal?: string | null; movimento?: 'recebido' | 'utilizado' }
export interface LinhaOcorrencia { id: string; tipo: 'seguranca' | 'qualidade' | 'clima' | 'atraso' | 'acidente' | 'outro'; descricao: string; gravidade: 'baixa' | 'media' | 'alta'; etiquetas?: string[] }
export const ETIQUETAS_SUGERIDAS = ['Retrabalho', 'Solicitação fora do escopo', 'Visita técnica', 'Visita do fiscal', 'Falta de material', 'Atraso de fornecedor', 'Chuva', 'Projeto divergente']

export interface Rdo extends Registro {
  obra_id: string
  /** foto escolhida como capa (id em arquivos); vazio = primeira foto */
  capa_id?: string | null
  numero: number | null
  revisao: number
  rdo_origem_id: string | null
  substituido_por: string | null
  motivo_revisao: string | null
  data: string
  status: StatusRdo
  motivo_status: string | null
  status_alterado_em?: string | null
  aprovado_em?: string | null
  aprovado_por?: string | null
  hora_inicio: string | null
  hora_fim: string | null
  intervalo_min: number | null
  clima: ClimaRdo
  mao_obra: LinhaMaoObra[]
  equipamentos: LinhaEquipamento[]
  atividades: LinhaAtividade[]
  materiais: LinhaMaterial[]
  ocorrencias: LinhaOcorrencia[]
  observacoes: string | null
  arquivado_em: string | null
  motivo_arquivamento: string | null
  criado_por?: string | null
}

export interface Arquivo extends Registro {
  obra_id: string
  entidade: 'rdo' | 'os' | 'obra' | 'ocorrencia' | 'atividade' | 'documento'
  entidade_id: string
  tipo: 'foto' | 'video' | 'documento'
  etapa?: 'antes' | 'durante' | 'depois' | null
  album?: string | null
  marcado?: boolean
  caminho: string
  nome: string | null
  mime: string
  tamanho: number
  sha256: string | null
  legenda: string | null
  latitude: number | null
  longitude: number | null
  capturado_em: string | null
  largura: number | null
  altura: number | null
  arquivado_em: string | null
  motivo_arquivamento: string | null
  criado_por?: string | null
}

export interface Assinatura {
  id: string
  empresa_id: string
  obra_id: string
  entidade: 'rdo' | 'os'
  entidade_id: string
  papel: string
  nome: string
  documento: string | null
  imagem: string
  declaracao_aceita: boolean
  hash_conteudo?: string | null
  ip?: string | null
  user_agent?: string | null
  latitude: number | null
  longitude: number | null
  precisao_m: number | null
  assinado_no_dispositivo_em: string | null
  registrado_em?: string | null
  user_id?: string | null
  versao?: number
  _sync?: EstadoSync
  _erro?: string | null
}

// ---------------------------------------------------------------- Ordens de serviço (Fase 2B)
export type StatusOs = 'aberta' | 'em_execucao' | 'pausada' | 'finalizada' | 'aprovada' | 'cancelada'
export const STATUS_OS: Record<StatusOs, { rotulo: string; cor: string }> = {
  aberta: { rotulo: 'Aberta', cor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' },
  em_execucao: { rotulo: 'Em execução', cor: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200' },
  pausada: { rotulo: 'Pausada', cor: 'bg-orange-100 text-orange-900 dark:bg-orange-900/40 dark:text-orange-200' },
  finalizada: { rotulo: 'Finalizada', cor: 'bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-200' },
  aprovada: { rotulo: 'Aprovada', cor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  cancelada: { rotulo: 'Cancelada', cor: 'bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-200' },
}
export const TIPOS_OS: Record<string, string> = {
  execucao: 'Execução de serviço', manutencao: 'Manutenção', inspecao: 'Inspeção', instalacao: 'Instalação', reparo: 'Reparo', outro: 'Outro',
}
export const PRIORIDADES_OS: Record<string, { rotulo: string; cor: string }> = {
  baixa: { rotulo: 'Baixa', cor: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-200' },
  media: { rotulo: 'Média', cor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' },
  alta: { rotulo: 'Alta', cor: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200' },
  urgente: { rotulo: 'Urgente', cor: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200' },
}
export interface ItemChecklist { id: string; item: string; feito: boolean }
export interface MaterialOs { id: string; descricao: string; quantidade: number; unidade: string }
export interface EventoOs { evento: 'iniciar' | 'pausar' | 'retomar' | 'finalizar' | 'reabrir' | 'aprovar' | 'cancelar'; em: string; registrado_em?: string; por?: string; membro?: string; motivo?: string; latitude?: number; longitude?: number }

export interface OrdemServico extends Registro {
  obra_id: string
  numero: number | null
  titulo: string
  descricao: string | null
  tipo: string
  prioridade: 'baixa' | 'media' | 'alta' | 'urgente'
  responsavel_id: string | null
  equipe: string[]
  data_prevista: string | null
  prazo: string | null
  local: string | null
  status: StatusOs
  motivo_status: string | null
  checklist: ItemChecklist[]
  materiais: MaterialOs[]
  relato_execucao: string | null
  pendencias: string | null
  evento_dispositivo?: { em: string; latitude?: number; longitude?: number } | null
  execucao: EventoOs[]
  tempo_execucao_min: number
  iniciado_em: string | null
  finalizado_em: string | null
  aprovado_em?: string | null
  arquivado_em: string | null
  motivo_arquivamento: string | null
  criado_por?: string | null
}

// ---------------------------------------------------------------- Atividades, ocorrências, documentos (Fase 2C)
export type StatusAtividade = 'a_fazer' | 'em_andamento' | 'em_revisao' | 'concluida' | 'cancelada'
export const STATUS_ATIVIDADE: Record<StatusAtividade, { rotulo: string; cor: string }> = {
  a_fazer: { rotulo: 'A fazer', cor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' },
  em_andamento: { rotulo: 'Em andamento', cor: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200' },
  em_revisao: { rotulo: 'Em revisão', cor: 'bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-200' },
  concluida: { rotulo: 'Concluída', cor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  cancelada: { rotulo: 'Cancelada', cor: 'bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-200' },
}
export interface EventoHistorico { de: string | null; para: string; em: string; por?: string; membro?: string; motivo?: string }

export interface Atividade extends Registro {
  obra_id: string
  numero: number | null
  titulo: string
  descricao: string | null
  status: StatusAtividade
  ordem: number
  prioridade: 'baixa' | 'media' | 'alta' | 'urgente'
  responsavel_id: string | null
  equipe: string[]
  data_inicio: string | null
  data_fim: string | null
  percentual: number
  checklist: ItemChecklist[]
  etiquetas: string[]
  motivo_status: string | null
  historico: EventoHistorico[]
  concluida_em?: string | null
  arquivado_em: string | null
  motivo_arquivamento: string | null
  criado_por?: string | null
}

export type StatusOcorrencia = 'aberta' | 'em_tratativa' | 'resolvida' | 'encerrada' | 'cancelada'
export const STATUS_OCORRENCIA: Record<StatusOcorrencia, { rotulo: string; cor: string }> = {
  aberta: { rotulo: 'Aberta', cor: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200' },
  em_tratativa: { rotulo: 'Em tratativa', cor: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200' },
  resolvida: { rotulo: 'Resolvida', cor: 'bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-200' },
  encerrada: { rotulo: 'Encerrada', cor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  cancelada: { rotulo: 'Cancelada', cor: 'bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-200' },
}
export const TIPOS_OCORRENCIA: Record<string, string> = {
  seguranca: 'Segurança do trabalho', acidente: 'Acidente', quase_acidente: 'Quase acidente', qualidade: 'Qualidade',
  nao_conformidade: 'Não conformidade', ambiental: 'Ambiental', atraso: 'Atraso', clima: 'Clima', material: 'Material',
  equipamento: 'Equipamento', projeto: 'Projeto / interferência', cliente: 'Solicitação do cliente', outro: 'Outro',
}
export const GRAVIDADES: Record<string, { rotulo: string; cor: string }> = {
  baixa: { rotulo: 'Baixa', cor: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-200' },
  media: { rotulo: 'Média', cor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' },
  alta: { rotulo: 'Alta', cor: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200' },
  critica: { rotulo: 'Crítica', cor: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200' },
}

export interface Ocorrencia extends Registro {
  obra_id: string
  inspecao_id?: string | null
  numero: number | null
  titulo: string
  descricao: string
  tipo: string
  gravidade: 'baixa' | 'media' | 'alta' | 'critica'
  ocorrida_em: string
  local: string | null
  rdo_id: string | null
  os_id: string | null
  atividade_id: string | null
  responsavel_id: string | null
  acao_imediata: string | null
  causa: string | null
  acao_corretiva: string | null
  prazo_tratativa: string | null
  visivel_cliente: boolean
  status: StatusOcorrencia
  motivo_status: string | null
  historico: EventoHistorico[]
  resolvida_em?: string | null
  encerrada_em?: string | null
  latitude: number | null
  longitude: number | null
  arquivado_em: string | null
  motivo_arquivamento: string | null
  criado_por?: string | null
}

export const CATEGORIAS_DOC: Record<string, string> = {
  projeto: 'Projeto', contrato: 'Contrato', aditivo: 'Aditivo', art_rrt: 'ART / RRT', alvara_licenca: 'Alvará / licença',
  memorial: 'Memorial descritivo', orcamento: 'Orçamento', cronograma: 'Cronograma', laudo: 'Laudo', manual: 'Manual',
  seguranca: 'Segurança (PGR, PCMSO…)', nota_fiscal: 'Nota fiscal', outro: 'Outro',
}
export interface Documento extends Registro {
  obra_id: string
  titulo: string
  categoria: string
  descricao: string | null
  revisao: string | null
  versao_doc: number
  documento_origem_id: string | null
  substituido_por: string | null
  validade: string | null
  visivel_cliente: boolean
  arquivo_id: string
  arquivado_em: string | null
  motivo_arquivamento: string | null
  criado_em?: string
  criado_por?: string | null
}

// ------------------------------------------------------------------ Cronograma (Fase 3A)
export type TipoItemCronograma = 'grupo' | 'tarefa' | 'marco'
/** TI = término→início; II = início→início. Defasagem em dias corridos (negativa = antecipação). */
export interface Predecessora { id: string; tipo: 'TI' | 'II'; defasagem: number }
export interface PontoAvanco { data: string; pct: number; por?: string | null }
export interface CronogramaTarefa {
  id: string
  empresa_id: string
  obra_id: string
  parent_id: string | null
  ordem: number
  tipo: TipoItemCronograma
  nome: string
  descricao: string | null
  inicio: string | null
  fim: string | null
  peso: number
  percentual: number
  responsavel_id: string | null
  predecessoras: Predecessora[]
  historico_avanco?: PontoAvanco[]
  linha_base_inicio?: string | null
  linha_base_fim?: string | null
  linha_base_peso?: number | null
  arquivado_em: string | null
  motivo_arquivamento: string | null
  criado_em?: string
  criado_por?: string | null
  versao: number
  _sync?: EstadoSync
  _erro?: string | null
  _servidor?: Record<string, unknown> | null
}

// ------------------------------------------------------------------ Equipes, jornada e calendário (Fase 3B)
export interface Qualificacao { nome: string; numero?: string | null; validade?: string | null }
export type Vinculo = 'proprio' | 'terceiro' | 'autonomo' | 'empreiteiro'
export const VINCULOS: Record<Vinculo, string> = { proprio: 'Próprio (CLT)', terceiro: 'Terceirizado', autonomo: 'Autônomo', empreiteiro: 'Empreiteiro' }
interface Controle {
  arquivado_em: string | null
  motivo_arquivamento: string | null
  criado_em?: string
  criado_por?: string | null
  versao: number
  _sync?: EstadoSync
  _erro?: string | null
  _servidor?: Record<string, unknown> | null
}
export interface Colaborador extends Controle {
  id: string; empresa_id: string; nome: string; cpf: string | null; funcao: string | null; vinculo: Vinculo; empresa_terceira: string | null
  telefone: string | null; membro_id: string | null; qualificacoes: Qualificacao[]; ativo: boolean; observacoes: string | null
}
export interface Equipe extends Controle {
  id: string; empresa_id: string; nome: string; obra_id: string | null; encarregado_id: string | null; integrantes: string[]
}
export type TipoJornada = 'trabalho' | 'falta' | 'falta_justificada' | 'atestado' | 'folga'
export const TIPOS_JORNADA: Record<TipoJornada, string> = { trabalho: 'Trabalho', falta: 'Falta', falta_justificada: 'Falta justificada', atestado: 'Atestado', folga: 'Folga' }
export type StatusJornada = 'registrada' | 'aprovada' | 'reprovada'
export const STATUS_JORNADA: Record<StatusJornada, { rotulo: string; cor: string }> = {
  registrada: { rotulo: 'Registrada', cor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' },
  aprovada: { rotulo: 'Aprovada', cor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  reprovada: { rotulo: 'Reprovada', cor: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200' },
}
export interface Jornada extends Controle {
  id: string; empresa_id: string; obra_id: string; colaborador_id: string; data: string; tipo: TipoJornada
  entrada: string | null; saida: string | null; intervalo_min: number; horas?: number | null; horas_extras?: number | null
  atividade: string | null; observacao: string | null; status: StatusJornada; motivo_status: string | null
  aprovada_por?: string | null; aprovada_em?: string | null; latitude: number | null; longitude: number | null
}
export type TipoEvento = 'reuniao' | 'visita' | 'entrega' | 'inspecao' | 'feriado' | 'outro'
export const TIPOS_EVENTO: Record<TipoEvento, string> = { reuniao: 'Reunião', visita: 'Visita', entrega: 'Entrega', inspecao: 'Inspeção', feriado: 'Feriado local', outro: 'Outro' }
export interface EventoCalendario extends Controle {
  id: string; empresa_id: string; obra_id: string | null; titulo: string; tipo: TipoEvento; inicio: string; fim: string | null
  dia_inteiro: boolean; local: string | null; descricao: string | null; visivel_cliente: boolean
}

// ------------------------------------------------------------------ Suprimentos (Fase 3C)
interface Imutavel { id: string; empresa_id: string; criado_em?: string; criado_por?: string | null; versao?: number; _sync?: EstadoSync; _erro?: string | null; _servidor?: Record<string, unknown> | null }
export interface Fornecedor extends Controle {
  id: string; empresa_id: string; tipo_pessoa: 'PF' | 'PJ'; documento: string | null; nome: string; nome_fantasia: string | null; categorias: string[]
  contato: string | null; telefone: string | null; email: string | null; cidade: string | null; uf: string | null; avaliacao: number | null; ativo: boolean; observacoes: string | null
}
export interface ItemPlanoManutencao { descricao: string; intervalo_dias?: number | null; intervalo_leitura?: number | null; ultima_data?: string | null; ultima_leitura?: number | null }
export type SituacaoEquipamento = 'disponivel' | 'em_uso' | 'manutencao' | 'inativo'
export const SITUACOES_EQUIPAMENTO: Record<SituacaoEquipamento, { rotulo: string; cor: string }> = {
  disponivel: { rotulo: 'Disponível', cor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  em_uso: { rotulo: 'Em uso', cor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' },
  manutencao: { rotulo: 'Em manutenção', cor: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100' },
  inativo: { rotulo: 'Inativo', cor: 'bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-100' },
}
export interface Equipamento extends Controle {
  id: string; empresa_id: string; codigo?: string | null; nome: string; categoria: string | null; marca: string | null; modelo: string | null; identificacao: string | null
  propriedade: 'proprio' | 'locado'; fornecedor_id: string | null; obra_id: string | null; situacao: SituacaoEquipamento; controla: 'nenhum' | 'horimetro' | 'km'
  leitura_atual: number; plano_manutencao: ItemPlanoManutencao[]; observacoes: string | null
}
export type TipoEventoEquipamento = 'leitura' | 'preventiva' | 'corretiva' | 'alocacao' | 'devolucao' | 'abastecimento' | 'situacao'
export const TIPOS_EVENTO_EQUIPAMENTO: Record<TipoEventoEquipamento, string> = {
  alocacao: 'Alocar em obra', devolucao: 'Devolver ao pátio', leitura: 'Leitura de horímetro/km', preventiva: 'Manutenção preventiva', corretiva: 'Manutenção corretiva', abastecimento: 'Abastecimento', situacao: 'Mudar situação',
}
export interface EventoEquipamento extends Imutavel {
  equipamento_id: string; tipo: TipoEventoEquipamento; data: string; leitura: number | null; obra_id: string | null; plano_item: string | null; situacao: SituacaoEquipamento | null
  descricao: string | null; custo: number | null; litros: number | null; justificativa: string | null
}
export const UNIDADES = ['un', 'm', 'm²', 'm³', 'kg', 't', 'L', 'sc', 'cx', 'pç', 'rl', 'gl', 'lata', 'barra', 'par', 'jg', 'vb'] as const
export type Unidade = typeof UNIDADES[number]
export interface Material extends Controle {
  id: string; empresa_id: string; codigo: string | null; nome: string; unidade: Unidade; categoria: string | null; estoque_minimo: number; ativo: boolean
}
export type TipoMovimento = 'entrada' | 'saida' | 'transferencia_saida' | 'transferencia_entrada' | 'ajuste_entrada' | 'ajuste_saida' | 'estorno'
export const TIPOS_MOVIMENTO: Record<TipoMovimento, string> = {
  entrada: 'Entrada', saida: 'Saída (aplicação)', transferencia_saida: 'Transferência enviada', transferencia_entrada: 'Transferência recebida',
  ajuste_entrada: 'Ajuste de inventário (+)', ajuste_saida: 'Ajuste de inventário (−)', estorno: 'Estorno',
}
export interface MovimentoEstoque extends Imutavel {
  obra_id: string; material_id: string; tipo: TipoMovimento; quantidade: number; sinal?: number | null; data: string; valor_unitario: number | null
  obra_destino_id: string | null; pedido_id: string | null; pedido_item: string | null; solicitacao_id: string | null; os_id: string | null; rdo_id: string | null
  origem_id: string | null; documento: string | null; aplicacao: string | null; justificativa: string | null; saldo_negativo?: boolean
}
export interface ItemSolicitacao { material_id?: string | null; descricao: string; quantidade: number; unidade?: string | null }
export type StatusSolicitacao = 'aberta' | 'aprovada' | 'reprovada' | 'em_compra' | 'atendida' | 'cancelada'
export const STATUS_SOLICITACAO: Record<StatusSolicitacao, { rotulo: string; cor: string }> = {
  aberta: { rotulo: 'Aberta', cor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' },
  aprovada: { rotulo: 'Aprovada', cor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  reprovada: { rotulo: 'Reprovada', cor: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200' },
  em_compra: { rotulo: 'Em compra', cor: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200' },
  atendida: { rotulo: 'Atendida', cor: 'bg-stone-200 text-stone-800 dark:bg-stone-700 dark:text-stone-100' },
  cancelada: { rotulo: 'Cancelada', cor: 'bg-stone-200 text-stone-600 line-through dark:bg-stone-700' },
}
export const PRIORIDADES_SOLICITACAO = { baixa: 'Baixa', normal: 'Normal', alta: 'Alta', urgente: 'Urgente' } as const
export interface Solicitacao extends Controle {
  id: string; empresa_id: string; obra_id: string; numero?: number | null; tipo: 'material' | 'servico' | 'equipamento'; titulo: string; itens: ItemSolicitacao[]
  necessidade_em: string | null; prioridade: keyof typeof PRIORIDADES_SOLICITACAO; justificativa: string | null; status: StatusSolicitacao; motivo_status: string | null; historico?: EventoHistorico[]
}
export interface ItemPedido { id: string; material_id?: string | null; descricao: string; quantidade: number; unidade?: string | null; valor_unitario: number }
export interface Cotacao { fornecedor_id?: string | null; fornecedor?: string | null; valor_total: number; prazo_dias?: number | null; observacao?: string | null; escolhida?: boolean }
export type StatusPedido = 'rascunho' | 'aguardando_aprovacao' | 'aprovado' | 'reprovado' | 'recebido_parcial' | 'recebido' | 'cancelado'
export const STATUS_PEDIDO: Record<StatusPedido, { rotulo: string; cor: string }> = {
  rascunho: { rotulo: 'Rascunho', cor: 'bg-stone-200 text-stone-800 dark:bg-stone-700 dark:text-stone-100' },
  aguardando_aprovacao: { rotulo: 'Aguardando aprovação', cor: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100' },
  aprovado: { rotulo: 'Aprovado', cor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  reprovado: { rotulo: 'Reprovado', cor: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200' },
  recebido_parcial: { rotulo: 'Recebido em parte', cor: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200' },
  recebido: { rotulo: 'Recebido', cor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' },
  cancelado: { rotulo: 'Cancelado', cor: 'bg-stone-200 text-stone-600 line-through dark:bg-stone-700' },
}
export interface PedidoCompra extends Controle {
  id: string; empresa_id: string; codigo?: string | null; obra_id: string; fornecedor_id: string | null; solicitacao_id: string | null; itens: ItemPedido[]; cotacoes: Cotacao[]
  frete: number; valor_total?: number | null; condicao_pagamento: string | null; previsao_entrega: string | null; observacoes: string | null
  status: StatusPedido; motivo_status: string | null; aprovado_por?: string | null; aprovado_em?: string | null; historico?: EventoHistorico[]
}

// ------------------------------------------------------------------ Medições e financeiro (Fase 4A)
export interface ContratoItem extends Controle {
  id: string; empresa_id: string; obra_id: string; codigo: string | null; descricao: string; unidade: string; quantidade: number; preco_unitario: number; ordem: number; aditivo: boolean
}
export type StatusMedicao = 'rascunho' | 'enviada' | 'aprovada' | 'reprovada' | 'faturada' | 'cancelada'
export const STATUS_MEDICAO: Record<StatusMedicao, { rotulo: string; cor: string }> = {
  rascunho: { rotulo: 'Rascunho', cor: 'bg-stone-200 text-stone-800 dark:bg-stone-700 dark:text-stone-100' },
  enviada: { rotulo: 'Aguardando aprovação', cor: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100' },
  aprovada: { rotulo: 'Aprovada', cor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  reprovada: { rotulo: 'Reprovada', cor: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200' },
  faturada: { rotulo: 'Faturada', cor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' },
  cancelada: { rotulo: 'Cancelada', cor: 'bg-stone-200 text-stone-600 line-through dark:bg-stone-700' },
}
export interface Medicao extends Controle {
  id: string; empresa_id: string; obra_id: string; numero?: number | null; periodo_inicio: string; periodo_fim: string; retencao_percentual: number
  valor_bruto?: number; valor_retencao?: number; valor_liquido?: number; status: StatusMedicao; motivo_status: string | null
  enviada_em?: string | null; aprovada_por?: string | null; aprovada_em?: string | null; observacoes: string | null; historico?: EventoHistorico[]
}
export interface MedicaoItem { id: string; empresa_id: string; obra_id: string; medicao_id: string; contrato_item_id: string; quantidade: number; observacao: string | null; versao: number; criado_em?: string; _sync?: EstadoSync; _erro?: string | null; _servidor?: Record<string, unknown> | null }
export type NaturezaLancamento = 'pagar' | 'receber'
export type CategoriaLancamento = 'material' | 'mao_de_obra' | 'equipamento' | 'servico' | 'administrativo' | 'imposto' | 'medicao' | 'outros'
export const CATEGORIAS_LANCAMENTO: Record<CategoriaLancamento, string> = {
  material: 'Material', mao_de_obra: 'Mão de obra', equipamento: 'Equipamento', servico: 'Serviço de terceiros', administrativo: 'Administrativo', imposto: 'Impostos', medicao: 'Medição', outros: 'Outros',
}
export type SituacaoLancamento = 'previsto' | 'aberto' | 'liquidado' | 'cancelado'
export interface Lancamento extends Controle {
  id: string; empresa_id: string; obra_id: string; natureza: NaturezaLancamento; categoria: CategoriaLancamento; descricao: string; valor: number; competencia: string; vencimento: string | null
  situacao: SituacaoLancamento; data_liquidacao: string | null; valor_liquidado: number | null; documento: string | null; fornecedor_id: string | null
  origem_tipo: 'pedido' | 'medicao' | null; origem_id: string | null; motivo_status: string | null; observacoes: string | null
}

// ------------------------------------------------------------------ Segurança e qualidade (Fase 4B)
export interface Participante { colaborador_id?: string | null; nome: string }
export type StatusDds = 'rascunho' | 'realizado' | 'cancelado'
export interface Dds extends Controle {
  id: string; empresa_id: string; obra_id: string; numero?: number | null; data: string; tema: string; conteudo: string | null; ministrante: string; duracao_min: number | null
  participantes: Participante[]; status: StatusDds; motivo_status: string | null; historico?: EventoHistorico[]
}
export interface RiscoApr { id: string; etapa: string; perigo: string; risco: string; probabilidade: 1 | 2 | 3; severidade: 1 | 2 | 3; medidas: string }
export type StatusApr = 'rascunho' | 'aprovada' | 'encerrada' | 'cancelada'
export interface Apr extends Controle {
  id: string; empresa_id: string; obra_id: string; numero?: number | null; atividade: string; local: string | null; data: string; validade_ate: string | null
  riscos: RiscoApr[]; epis: string[]; equipe: string | null; status: StatusApr; motivo_status: string | null; aprovada_por?: string | null; aprovada_em?: string | null; historico?: EventoHistorico[]
}
export type TipoPt = 'altura' | 'quente' | 'confinado' | 'eletricidade' | 'escavacao' | 'icamento' | 'outro'
export type StatusPt = 'solicitada' | 'liberada' | 'encerrada' | 'cancelada'
export interface ItemChecklistPt { item: string; ok: boolean }
export interface PermissaoTrabalho extends Controle {
  id: string; empresa_id: string; obra_id: string; numero?: number | null; tipo: TipoPt; atividade: string; local: string; inicio: string; fim: string; apr_id: string | null
  executantes: Participante[]; checklist: ItemChecklistPt[]; status: StatusPt; motivo_status: string | null; liberada_por?: string | null; liberada_em?: string | null; encerrada_em?: string | null
  observacoes: string | null; historico?: EventoHistorico[]
}
export interface EntregaEpi {
  id: string; empresa_id: string; obra_id: string; colaborador_id: string; epi: string; ca: string | null; quantidade: number; data_entrega: string; troca_prevista: string | null
  motivo: 'primeira' | 'troca' | 'perda' | 'dano' | 'outro'; observacao: string | null; devolvido_em: string | null
  versao: number; criado_em?: string; criado_por?: string | null; _sync?: EstadoSync; _erro?: string | null; _servidor?: Record<string, unknown> | null
}
export type ResultadoItem = 'conforme' | 'nao_conforme' | 'na' | null
export interface ItemInspecao { id: string; criterio: string; resultado: ResultadoItem; observacao?: string | null }
export interface Inspecao extends Controle {
  id: string; empresa_id: string; obra_id: string; numero?: number | null; servico: string; local: string | null; data: string; itens: ItemInspecao[]; inspecao_origem_id: string | null
  status: 'em_andamento' | 'concluida' | 'cancelada'; resultado?: 'aprovada' | 'reprovada' | null; motivo_status: string | null; concluida_por?: string | null; concluida_em?: string | null
  observacoes: string | null; historico?: EventoHistorico[]
}

// ------------------------------------------------------------------ Formulários (Fase 4C)
export type TipoCampo = 'texto' | 'texto_longo' | 'numero' | 'data' | 'sim_nao' | 'escolha' | 'multipla' | 'secao'
export const TIPOS_CAMPO: Record<TipoCampo, string> = { secao: 'Título de seção', texto: 'Texto curto', texto_longo: 'Texto longo', numero: 'Número', data: 'Data', sim_nao: 'Sim / não', escolha: 'Escolha única', multipla: 'Múltipla escolha' }
export interface CampoFormulario { id: string; tipo: TipoCampo; rotulo: string; obrigatorio?: boolean; opcoes?: string[]; ajuda?: string | null }
export type CategoriaFormulario = 'checklist' | 'seguranca' | 'qualidade' | 'meio_ambiente' | 'vistoria' | 'outro'
export const CATEGORIAS_FORMULARIO: Record<CategoriaFormulario, string> = { checklist: 'Checklist', seguranca: 'Segurança', qualidade: 'Qualidade', meio_ambiente: 'Meio ambiente', vistoria: 'Vistoria', outro: 'Outro' }
export interface FormularioModelo extends Controle {
  id: string; empresa_id: string; nome: string; descricao: string | null; categoria: CategoriaFormulario; campos: CampoFormulario[]; versao_modelo?: number; ativo: boolean
}
export type ValorResposta = string | number | boolean | string[] | null
export interface FormularioResposta extends Controle {
  id: string; empresa_id: string; obra_id: string; modelo_id: string; numero?: number | null; modelo_nome?: string | null; modelo_versao?: number | null; campos: CampoFormulario[]
  respostas: Record<string, ValorResposta>; data: string; status: 'rascunho' | 'enviado' | 'cancelado'; motivo_status: string | null; enviado_em?: string | null
}

export interface Notificacao {
  id: string; empresa_id: string; membro_id: string; obra_id: string | null; tipo: string; titulo: string; texto: string | null
  rota: string | null; origem_tabela: string | null; origem_id: string | null; lida_em: string | null; criado_em: string; atualizado_em: string; versao: number
}
