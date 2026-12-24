// Quem está chamando e o que pode fazer (equivale a fn_tem_permissao, fn_tipo_perfil e fn_pode_ver_obra).
import type { Banco } from './banco'
import { perfilPorId, permissoesDoPerfil } from './perfis'
import type { Ambiente, Linha } from './tipos'

export interface Usuario { id: string; email: string; nome: string | null }

export interface Ctx {
  banco: Banco
  amb: Ambiente
  usuario: Usuario | null
  /** Data/hora do servidor nesta operação (ISO). */
  agora: string
  userAgent: string | null
}

export function membroDe(ctx: Ctx, empresaId: unknown): Linha | null {
  if (!ctx.usuario || !empresaId) return null
  return ctx.banco.onde('membros', (m) => m.empresa_id === empresaId && m.user_id === ctx.usuario!.id && m.ativo === true)[0] ?? null
}

export function tem(ctx: Ctx, empresaId: unknown, modulo: string, acao: string): boolean {
  const m = membroDe(ctx, empresaId)
  return !!m && permissoesDoPerfil(m.perfil_id).has(`${modulo}:${acao}`)
}

export function tipoPerfil(ctx: Ctx, empresaId: unknown): 'interno' | 'cliente' | null {
  const m = membroDe(ctx, empresaId)
  return m ? perfilPorId(m.perfil_id)?.tipo ?? null : null
}

export const ehCliente = (ctx: Ctx, empresaId: unknown) => tipoPerfil(ctx, empresaId) === 'cliente'

export function podeVerObra(ctx: Ctx, obra: Linha | null): boolean {
  if (!obra) return false
  const m = membroDe(ctx, obra.empresa_id)
  if (!m) return false
  if (!tem(ctx, obra.empresa_id, 'obras', 'ver')) return false
  const p = perfilPorId(m.perfil_id)
  if (!p) return false
  if (p.tipo === 'cliente') return !!m.cliente_id && m.cliente_id === obra.cliente_id
  // na V1 os perfis internos veem todas as obras (não há equipe por obra)
  return p.administrador || p.todas_obras
}

export const podeVerObraId = (ctx: Ctx, obraId: unknown) => podeVerObra(ctx, ctx.banco.achar('obras', obraId))
export const uid = (ctx: Ctx) => ctx.usuario?.id ?? null

/** Data de hoje em Brasília (sem horário de verão desde 2019: UTC−3). */
export function hojeBrasilia(agora: string): string {
  return new Date(Date.parse(agora) - 3 * 3600_000).toISOString().slice(0, 10)
}
