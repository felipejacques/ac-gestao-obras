// Ditado por voz com o reconhecimento de fala do próprio navegador (Web Speech API).
// O texto reconhecido vai para o campo para revisão; nada é enviado sem o usuário salvar.

const TROCAS: [RegExp, string][] = [
  [/\s*\b(v[ií]rgula)\b\s*/gi, ', '],
  [/\s*\b(ponto final|ponto)\b\s*/gi, '. '],
  [/\s*\b(dois pontos)\b\s*/gi, ': '],
  [/\s*\b(ponto e v[ií]rgula)\b\s*/gi, '; '],
  [/\s*\b(nova linha|pr[oó]xima linha|par[aá]grafo)\b\s*/gi, '\n'],
  [/\bmetros? quadrados?\b/gi, 'm²'],
  [/\bmetros? c[uú]bicos?\b/gi, 'm³'],
  [/\bmetros? lineares?\b/gi, 'm'],
  [/\bcent[ií]metros?\b/gi, 'cm'],
  [/\bmil[ií]metros?\b/gi, 'mm'],
  [/\bquilos?\b|\bquilogramas?\b/gi, 'kg'],
  [/\btoneladas?\b/gi, 't'],
  [/\bpor cento\b/gi, '%'],
  [/\bsacos?\b/gi, 'sc'],
]

/** Converte pontuação falada e unidades por extenso em notação técnica (SI) e ajusta maiúsculas. */
export function padronizarDitado(texto: string): string {
  let t = ` ${texto} `
  // "ponto e vírgula" antes de "ponto" e "vírgula"
  t = t.replace(TROCAS[3][0], TROCAS[3][1])
  for (const [i, [re, por]] of TROCAS.entries()) if (i !== 3) t = t.replace(re, por)
  t = t.replace(/(\d)\s+(%)/g, '$1$2')
    .replace(/[ \t]+([,.;:%])/g, '$1')
    .replace(/([,.;:])(?=[^\s\d])/g, '$1 ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim()
  // maiúscula no início e depois de ponto final ou quebra de linha
  t = t.replace(/(^|[.!?]\s+|\n)([a-záéíóúâêôãõç])/g, (_m, a: string, b: string) => a + b.toUpperCase())
  return t
}

/** Junta o trecho ditado ao texto existente, com espaço ou quebra de linha. */
export function juntarTexto(atual: string, novo: string) {
  if (!novo) return atual
  if (!atual.trim()) return novo
  return /[\n]$/.test(atual) ? atual + novo : `${atual.replace(/\s+$/, '')} ${novo}`
}

type Reconhecimento = {
  lang: string; continuous: boolean; interimResults: boolean
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null
  start(): void; stop(): void
}

export function ditadoDisponivel() {
  const w = globalThis as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition)
}

export const MENSAGEM_ERRO_DITADO: Record<string, string> = {
  'not-allowed': 'O acesso ao microfone foi negado. Libere o microfone nas configurações do site.',
  'service-not-allowed': 'O navegador não permite o ditado neste aparelho.',
  'no-speech': 'Nenhuma fala detectada. Tente de novo, mais perto do microfone.',
  network: 'O ditado do navegador precisa de internet. Digite o texto ou tente quando houver sinal.',
  'audio-capture': 'Nenhum microfone encontrado.',
}

/** Inicia o ditado; devolve uma função para parar. */
export function iniciarDitado(aoTexto: (t: string) => void, aoErro: (m: string) => void, aoFim: () => void) {
  const w = globalThis as unknown as { SpeechRecognition?: new () => Reconhecimento; webkitSpeechRecognition?: new () => Reconhecimento }
  const Classe = w.SpeechRecognition ?? w.webkitSpeechRecognition
  if (!Classe) { aoErro('Este navegador não oferece ditado por voz.'); aoFim(); return () => undefined }
  const r = new Classe()
  r.lang = 'pt-BR'; r.continuous = true; r.interimResults = false
  r.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) aoTexto(padronizarDitado(e.results[i][0].transcript))
  }
  r.onerror = (e) => { if (e.error !== 'aborted') aoErro(MENSAGEM_ERRO_DITADO[e.error] ?? `Falha no ditado (${e.error}).`) }
  r.onend = aoFim
  r.start()
  return () => r.stop()
}
