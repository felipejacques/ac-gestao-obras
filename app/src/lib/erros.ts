// Traduz os erros do servidor (códigos no padrão do PostgreSQL) para mensagens claras em português.

interface ErroLike { code?: string; message?: string; details?: string; status?: number }

export function ehErroDeRede(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true
  const msg = String((e as ErroLike)?.message ?? e ?? '')
  return /Failed to fetch|NetworkError|Load failed|network|ERR_INTERNET|fetch failed|timeout/i.test(msg)
}

export function mensagemErro(e: unknown): string {
  if (!e) return 'Erro desconhecido'
  if (ehErroDeRede(e)) return 'Sem conexão com o servidor. Os dados ficam salvos no dispositivo.'
  const err = e as ErroLike
  const msg = err.message ?? String(e)
  switch (err.code) {
    case '42501':
      // mensagens das nossas regras já vêm em português
      return /[áéíóúãõç]/i.test(msg) || /Sem permissão|não pode/i.test(msg) ? msg : 'Você não tem permissão para esta ação.'
    case '23505':
      if (/rdos_obra_data_vigente/.test(msg)) return 'Já existe um RDO desta obra nesta data.'
      if (/assinaturas_entidade/.test(msg)) return 'Você já assinou este documento.'
      if (/documento/.test(msg)) return 'Já existe um cliente com este CPF/CNPJ.'
      if (/convites_abertos/.test(msg)) return 'Já existe um convite pendente para este e-mail.'
      if (/nome/.test(msg)) return 'Já existe um registro com este nome.'
      return 'Registro duplicado.'
    case '23503':
      return /[áéíóúãõç]/i.test(msg) ? msg : 'Referência inválida (registro relacionado não encontrado).'
    case '23514':
      if (/data_conclusao_real/.test(msg)) return 'Para concluir a obra, informe a data real de conclusão.'
      if (/data_inicio_real/.test(msg)) return 'Para iniciar a obra, informe a data real de início.'
      if (/data_conclusao_prevista/.test(msg)) return 'A conclusão prevista deve ser posterior ao início previsto.'
      if (/documento|tipo_pessoa/.test(msg)) return 'CPF/CNPJ inválido para o tipo de pessoa.'
      return /[áéíóúãõç]/i.test(msg) ? msg : 'Dados inválidos: verifique os campos.'
    case 'P0002':
      return /[áéíóúãõç]/i.test(msg) ? msg : 'Registro não encontrado.'
    case 'PGRST116':
      return 'Registro não encontrado ou sem permissão de acesso.'
  }
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.'
  if (/Email not confirmed/i.test(msg)) return 'Confirme seu e-mail antes de entrar (verifique sua caixa de entrada).'
  if (/User already registered/i.test(msg)) return 'Este e-mail já possui cadastro.'
  if (/Password should be at least/i.test(msg)) return 'A senha deve ter pelo menos 8 caracteres.'
  if (/rate limit/i.test(msg)) return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'
  if (/JWT expired/i.test(msg)) return 'Sua sessão expirou. Entre novamente.'
  return msg
}
