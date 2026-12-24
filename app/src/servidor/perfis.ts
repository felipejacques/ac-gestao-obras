// Perfis fixos da V1 e suas permissões (módulo:ação). Valem no servidor; a tela só usa a lista para mostrar/esconder.

export type Acao = 'ver' | 'criar' | 'editar' | 'aprovar' | 'assinar' | 'exportar' | 'cancelar' | 'arquivar'
const LETRAS: Record<string, Acao> = { V: 'ver', C: 'criar', E: 'editar', A: 'aprovar', S: 'assinar', X: 'exportar', K: 'cancelar', R: 'arquivar' }

/** Módulos que existem na V1. Os demais ficam fora do menu e do servidor até as próximas versões. */
export const MODULOS_V1 = ['dashboard', 'obras', 'rdo', 'ocorrencias', 'galeria', 'documentos', 'clientes',
  'financeiro', 'usuarios', 'configuracoes', 'auditoria'] as const
/** Entram no curinga '*' (os administrativos e o financeiro não). */
const OPERACIONAIS = ['dashboard', 'obras', 'rdo', 'ocorrencias', 'galeria', 'documentos', 'clientes']

export interface PerfilFixo {
  id: 'administrador' | 'socio' | 'cliente'
  empresa_id?: string
  nome: string
  descricao: string
  tipo: 'interno' | 'cliente'
  administrador: boolean
  todas_obras: boolean
  sistema: true
  versao: 1
  matriz: string[]
}

export const PERFIS: PerfilFixo[] = [
  { id: 'administrador', nome: 'Administrador', descricao: 'Acesso total, inclusive usuários e configurações', tipo: 'interno',
    administrador: true, todas_obras: true, sistema: true, versao: 1, matriz: [] },
  { id: 'socio', nome: 'Sócio', descricao: 'Opera todas as obras: RDO, ocorrências, fotos e documentos', tipo: 'interno',
    administrador: false, todas_obras: true, sistema: true, versao: 1,
    matriz: ['*=VCEASKRX', 'financeiro=VCEX', 'usuarios=V', 'configuracoes=V', 'auditoria=V'] },
  { id: 'cliente', nome: 'Cliente', descricao: 'Acompanha só as obras do próprio cliente e aprova ou devolve o RDO', tipo: 'cliente',
    administrador: false, todas_obras: false, sistema: true, versao: 1,
    matriz: ['obras=V', 'rdo=VASX', 'galeria=V', 'documentos=VX', 'ocorrencias=V'] },
]

export const perfilPorId = (id: unknown) => PERFIS.find((p) => p.id === id) ?? null

function expandir(matriz: string[]): Set<string> {
  const itens = matriz.map((i) => i.split('='))
  const explicitos = new Set(itens.map(([m]) => m).filter((m) => m !== '*'))
  const r = new Set<string>()
  for (const [mod, letras] of itens) {
    const mods = mod === '*' ? OPERACIONAIS.filter((m) => !explicitos.has(m)) : [mod]
    for (const m of mods) for (const l of letras) if (LETRAS[l]) r.add(`${m}:${LETRAS[l]}`)
  }
  return r
}

const CACHE = new Map<string, Set<string>>()
/** Permissões efetivas de um perfil ("modulo:acao"). Administrador = todas as ações dos módulos da V1. */
export function permissoesDoPerfil(perfilId: unknown): Set<string> {
  const p = perfilPorId(perfilId)
  if (!p) return new Set()
  let s = CACHE.get(p.id)
  if (!s) {
    s = p.administrador
      ? new Set(MODULOS_V1.flatMap((m) => Object.values(LETRAS).map((a) => `${m}:${a}`)))
      : expandir(p.matriz)
    CACHE.set(p.id, s)
  }
  return s
}

/** Perfil como o aplicativo espera (sem a matriz interna). */
export function perfilPublico(p: PerfilFixo, empresaId: string) {
  const { matriz: _m, ...resto } = p
  return { ...resto, empresa_id: empresaId }
}
