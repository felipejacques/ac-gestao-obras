import { supabase } from '../lib/supabase'
import type { Remoto } from './sync'
import type { TabelaLocal } from './db'

const SERVIDOR: Record<TabelaLocal, { escrita: string; leitura: string; chave: string }> = {
  obras: { escrita: 'obras', leitura: 'v_obras', chave: 'id' },
  clientes: { escrita: 'clientes', leitura: 'clientes', chave: 'id' },
  financeiro: { escrita: 'obra_financeiro', leitura: 'obra_financeiro', chave: 'obra_id' },
  rdos: { escrita: 'rdos', leitura: 'rdos', chave: 'id' },
  arquivos: { escrita: 'arquivos', leitura: 'arquivos', chave: 'id' },
  assinaturas: { escrita: 'assinaturas', leitura: 'assinaturas', chave: 'id' },
  os: { escrita: 'ordens_servico', leitura: 'ordens_servico', chave: 'id' },
  atividades: { escrita: 'atividades', leitura: 'atividades', chave: 'id' },
  ocorrencias: { escrita: 'ocorrencias', leitura: 'ocorrencias', chave: 'id' },
  documentos: { escrita: 'documentos', leitura: 'documentos', chave: 'id' },
  cronograma: { escrita: 'cronograma_tarefas', leitura: 'cronograma_tarefas', chave: 'id' },
  colaboradores: { escrita: 'colaboradores', leitura: 'colaboradores', chave: 'id' },
  equipes: { escrita: 'equipes', leitura: 'equipes', chave: 'id' },
  jornadas: { escrita: 'jornadas', leitura: 'jornadas', chave: 'id' },
  eventos: { escrita: 'calendario_eventos', leitura: 'calendario_eventos', chave: 'id' },
  fornecedores: { escrita: 'fornecedores', leitura: 'fornecedores', chave: 'id' },
  equipamentos: { escrita: 'equipamentos', leitura: 'equipamentos', chave: 'id' },
  eventosEquipamento: { escrita: 'equipamento_eventos', leitura: 'equipamento_eventos', chave: 'id' },
  materiais: { escrita: 'materiais', leitura: 'materiais', chave: 'id' },
  movimentos: { escrita: 'estoque_movimentos', leitura: 'estoque_movimentos', chave: 'id' },
  solicitacoes: { escrita: 'solicitacoes', leitura: 'solicitacoes', chave: 'id' },
  pedidos: { escrita: 'pedidos_compra', leitura: 'pedidos_compra', chave: 'id' },
  contratoItens: { escrita: 'contrato_itens', leitura: 'contrato_itens', chave: 'id' },
  medicoes: { escrita: 'medicoes', leitura: 'medicoes', chave: 'id' },
  medicaoItens: { escrita: 'medicao_itens', leitura: 'medicao_itens', chave: 'id' },
  lancamentos: { escrita: 'lancamentos', leitura: 'lancamentos', chave: 'id' },
  dds: { escrita: 'dds', leitura: 'dds', chave: 'id' },
  aprs: { escrita: 'aprs', leitura: 'aprs', chave: 'id' },
  pts: { escrita: 'permissoes_trabalho', leitura: 'permissoes_trabalho', chave: 'id' },
  epis: { escrita: 'epi_entregas', leitura: 'epi_entregas', chave: 'id' },
  inspecoes: { escrita: 'inspecoes', leitura: 'inspecoes', chave: 'id' },
  formModelos: { escrita: 'formularios_modelos', leitura: 'formularios_modelos', chave: 'id' },
  formRespostas: { escrita: 'formularios_respostas', leitura: 'formularios_respostas', chave: 'id' },
  notificacoes: { escrita: 'notificacoes', leitura: 'notificacoes', chave: 'id' },
}

/** Implementação do acesso remoto com Supabase (respeita a RLS do usuário). */
export const remotoSupabase: Remoto = {
  async inserir(t, dados) {
    const { error } = await supabase.from(SERVIDOR[t].escrita).insert(dados)
    return { data: null, error }
  },
  async atualizar(t, id, baseVersao, patch) {
    const c = SERVIDOR[t]
    const { data, error } = await supabase.from(c.escrita).update(patch).eq(c.chave, id).eq('versao', baseVersao).select()
    return { data: data as Record<string, unknown>[] | null, error }
  },
  async buscar(t, id) {
    const c = SERVIDOR[t]
    const { data, error } = await supabase.from(c.leitura).select('*').eq(c.chave, id).maybeSingle()
    return { data: data as Record<string, unknown> | null, error }
  },
  async enviarArquivo(caminho, blob) {
    const { error } = await supabase.storage.from('empresa').upload(caminho, blob, { contentType: blob.type, upsert: false })
    // já enviado numa tentativa anterior: segue como sucesso
    if (error && /already exists|Duplicate|409/i.test(`${error.message} ${(error as { statusCode?: string }).statusCode ?? ''}`)) return { data: null, error: null }
    return { data: null, error: error ? { message: error.message, code: (error as { statusCode?: string }).statusCode } : null }
  },
  async listar(t, empresaId, desde) {
    const c = SERVIDOR[t]
    const todas: Record<string, unknown>[] = []
    const passo = 1000
    for (let de = 0; ; de += passo) {
      let q = supabase.from(c.leitura).select('*').eq('empresa_id', empresaId)
      if (desde) q = q.gte(desde.campo, desde.valor)
      const { data, error } = await q.order(c.chave).range(de, de + passo - 1)
      if (error) return { data: null, error }
      todas.push(...((data ?? []) as Record<string, unknown>[]))
      if (!data || data.length < passo) break
    }
    return { data: todas, error: null }
  },
}
