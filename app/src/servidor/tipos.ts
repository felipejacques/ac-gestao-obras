// Tipos do servidor (núcleo). Sem dependências do Apps Script nem do navegador.

export type Linha = Record<string, unknown>
/** Linha como fica gravada na planilha: só textos (vazio = nulo). */
export type LinhaTexto = Record<string, string>

/** Erro com código no padrão usado pelo aplicativo (o mesmo do PostgreSQL, para reaproveitar as mensagens). */
export class ErroApi extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

/** 42501 = sem permissão; 23514 = dado inválido; 23503 = referência inválida; 23505 = duplicado; P0002 = não encontrado. */
export const negar = (msg: string): never => { throw new ErroApi('42501', msg) }
export const invalido = (msg: string): never => { throw new ErroApi('23514', msg) }
export const referencia = (msg: string): never => { throw new ErroApi('23503', msg) }
export const duplicado = (msg: string): never => { throw new ErroApi('23505', msg) }
export const naoEncontrado = (msg: string): never => { throw new ErroApi('P0002', msg) }

/**
 * Onde os dados ficam guardados. Implementações: memória (testes e simulador) e Google Planilhas + Drive.
 * Tudo síncrono, como no Apps Script.
 */
export interface Armazem {
  /** Todas as linhas de uma aba (ordem de gravação). */
  ler(tabela: string): LinhaTexto[]
  /** Grava de uma vez as linhas novas e as alteradas (identificadas pela chave da tabela). */
  gravar(tabela: string, chave: string, novas: LinhaTexto[], alteradas: LinhaTexto[]): void
  salvarArquivo(caminho: string, base64: string, mime: string): void
  lerArquivo(caminho: string): { base64: string; mime: string } | null
  existeArquivo(caminho: string): boolean
}

export interface TokenGoogle { email: string; nome: string | null; email_verificado: boolean }

/** O que o núcleo precisa do ambiente onde roda. */
export interface Ambiente {
  agora(): Date
  uuid(): string
  /** Texto aleatório e imprevisível (token de sessão). */
  segredo(): string
  /** Confere o token de login do Google (assinatura, destinatário = nosso Client ID e validade). */
  verificarTokenGoogle(idToken: string): TokenGoogle
  /** E-mail do administrador principal: só ele cria a empresa no primeiro acesso. */
  emailAdministrador: string
}
