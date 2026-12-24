import {
  LayoutDashboard, Building2, GanttChartSquare, NotebookPen, ClipboardList, KanbanSquare, AlertOctagon, Images, FileText, Users2, HardHat, Clock, CalendarDays, Truck, Boxes, ClipboardCheck, ShoppingCart, Building, Ruler, Wallet, ShieldAlert, BadgeCheck, ListChecks, Lightbulb, ShieldCheck, Settings, History, type LucideIcon,
} from 'lucide-react'

export type Acao = 'ver' | 'criar' | 'editar' | 'aprovar' | 'assinar' | 'exportar' | 'cancelar' | 'arquivar'

export const ACOES: { codigo: Acao; nome: string; letra: string }[] = [
  { codigo: 'ver', nome: 'Visualizar', letra: 'V' },
  { codigo: 'criar', nome: 'Criar', letra: 'C' },
  { codigo: 'editar', nome: 'Editar', letra: 'E' },
  { codigo: 'aprovar', nome: 'Aprovar', letra: 'A' },
  { codigo: 'assinar', nome: 'Assinar', letra: 'S' },
  { codigo: 'exportar', nome: 'Exportar', letra: 'X' },
  { codigo: 'cancelar', nome: 'Cancelar', letra: 'K' },
  { codigo: 'arquivar', nome: 'Arquivar', letra: 'R' },
]

export interface ItemMenu {
  modulo: string
  rotulo: string
  rota: string
  icone: LucideIcon
}

/**
 * Módulos já implementados. Só eles aparecem no menu (sem botões fictícios).
 * Cada fase acrescenta seus módulos aqui.
 */
export const MENU: ItemMenu[] = [
  { modulo: 'dashboard', rotulo: 'Dashboard', rota: '/', icone: LayoutDashboard },
  { modulo: 'obras', rotulo: 'Obras e projetos', rota: '/obras', icone: Building2 },
  { modulo: 'planejamento', rotulo: 'Planejamento e cronograma', rota: '/planejamento', icone: GanttChartSquare },
  { modulo: 'rdo', rotulo: 'Diário de obras (RDO)', rota: '/rdos', icone: NotebookPen },
  { modulo: 'os', rotulo: 'Ordens de serviço', rota: '/os', icone: ClipboardList },
  { modulo: 'atividades', rotulo: 'Atividades (Kanban)', rota: '/atividades', icone: KanbanSquare },
  { modulo: 'ocorrencias', rotulo: 'Ocorrências', rota: '/ocorrencias', icone: AlertOctagon },
  { modulo: 'galeria', rotulo: 'Galeria de fotos', rota: '/galeria', icone: Images },
  { modulo: 'documentos', rotulo: 'Documentos', rota: '/documentos', icone: FileText },
  { modulo: 'equipes', rotulo: 'Equipes e colaboradores', rota: '/equipes', icone: HardHat },
  { modulo: 'jornada', rotulo: 'Jornada e apontamento', rota: '/jornada', icone: Clock },
  { modulo: 'calendario', rotulo: 'Calendário', rota: '/calendario', icone: CalendarDays },
  { modulo: 'solicitacoes', rotulo: 'Solicitações', rota: '/solicitacoes', icone: ClipboardCheck },
  { modulo: 'estoque', rotulo: 'Materiais e estoque', rota: '/estoque', icone: Boxes },
  { modulo: 'compras', rotulo: 'Compras', rota: '/compras', icone: ShoppingCart },
  { modulo: 'seguranca', rotulo: 'Segurança do trabalho', rota: '/seguranca', icone: ShieldAlert },
  { modulo: 'qualidade', rotulo: 'Qualidade', rota: '/qualidade', icone: BadgeCheck },
  { modulo: 'formularios', rotulo: 'Formulários', rota: '/formularios', icone: ListChecks },
  { modulo: 'relatorios', rotulo: 'Assistente da obra', rota: '/assistente', icone: Lightbulb },
  { modulo: 'medicoes', rotulo: 'Medições', rota: '/medicoes', icone: Ruler },
  { modulo: 'financeiro', rotulo: 'Financeiro', rota: '/financeiro', icone: Wallet },
  { modulo: 'equipamentos', rotulo: 'Equipamentos', rota: '/equipamentos', icone: Truck },
  { modulo: 'fornecedores', rotulo: 'Fornecedores', rota: '/fornecedores', icone: Building },
  { modulo: 'clientes', rotulo: 'Clientes', rota: '/clientes', icone: Users2 },
  { modulo: 'usuarios', rotulo: 'Usuários e permissões', rota: '/usuarios', icone: ShieldCheck },
  { modulo: 'auditoria', rotulo: 'Auditoria', rota: '/auditoria', icone: History },
  { modulo: 'configuracoes', rotulo: 'Configurações', rota: '/configuracoes', icone: Settings },
]

export type Permissoes = Set<string>

export const chave = (modulo: string, acao: Acao) => `${modulo}:${acao}`

export function pode(p: Permissoes | null | undefined, modulo: string, acao: Acao = 'ver'): boolean {
  return Boolean(p?.has(chave(modulo, acao)))
}

export function menuVisivel(p: Permissoes | null | undefined): ItemMenu[] {
  return MENU.filter((m) => pode(p, m.modulo, 'ver'))
}
