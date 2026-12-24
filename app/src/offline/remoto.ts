import { apiResultado, enviarArquivo } from '../lib/api'
import type { Remoto } from './sync'
import type { TabelaLocal } from './db'

/** Nome de cada tabela local no servidor (somente as da V1). */
const SERVIDOR: Partial<Record<TabelaLocal, string>> = {
  obras: 'obras', clientes: 'clientes', financeiro: 'obra_financeiro', rdos: 'rdos', arquivos: 'arquivos',
  assinaturas: 'assinaturas', ocorrencias: 'ocorrencias', documentos: 'documentos',
}
const tabela = (t: TabelaLocal) => {
  const n = SERVIDOR[t]
  if (!n) throw new Error(`O módulo "${t}" ainda não está disponível nesta versão`)
  return n
}

/** Acesso remoto pelo servidor do Apps Script (as permissões são conferidas lá). */
export const remotoAppsScript: Remoto = {
  async inserir(t, dados) {
    const { error } = await apiResultado('inserir', { tabela: tabela(t), dados })
    return { data: null, error }
  },
  async atualizar(t, id, baseVersao, patch) {
    return apiResultado<Record<string, unknown>[]>('atualizar', { tabela: tabela(t), id, base_versao: baseVersao, patch })
  },
  async buscar(t, id) {
    return apiResultado<Record<string, unknown> | null>('buscar', { tabela: tabela(t), id })
  },
  async enviarArquivo(caminho, blob) {
    const r = await enviarArquivo(caminho, blob)
    return { data: null, error: r.error }
  },
  async listar(t, empresaId, desde) {
    return apiResultado<Record<string, unknown>[]>('listar', { tabela: tabela(t), empresa_id: empresaId, desde: desde ?? null })
  },
}
