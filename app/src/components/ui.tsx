import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import clsx from 'clsx'
import { Loader2, X, CloudOff, CloudUpload, Cloud, AlertTriangle, GitMerge, RefreshCw, HardDrive } from 'lucide-react'
import type { EstadoSync } from '../lib/types'

type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo'

export function Botao({ variante = 'primario', carregando, className, children, icone, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; carregando?: boolean; icone?: ReactNode }) {
  return (
    <button
      {...props}
      disabled={props.disabled || carregando}
      className={clsx(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition select-none',
        'disabled:cursor-not-allowed disabled:opacity-60',
        variante === 'primario' && 'bg-primaria text-[#1F1F1F] shadow-sm hover:brightness-95 active:brightness-90',
        variante === 'secundario' && 'border border-borda bg-superficie text-texto hover:bg-superficie-2',
        variante === 'fantasma' && 'text-texto hover:bg-primaria-clara',
        variante === 'perigo' && 'bg-rose-600 text-white hover:bg-rose-700',
        className,
      )}
    >
      {carregando ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icone}
      {children}
    </button>
  )
}

export function Campo({ rotulo, erro, ajuda, obrigatorio, children, className }:
  { rotulo: string; erro?: string | null; ajuda?: string; obrigatorio?: boolean; children: (id: string) => ReactNode; className?: string }) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="rotulo">{rotulo}{obrigatorio && <span className="text-rose-600" aria-hidden="true"> *</span>}</label>
      {children(id)}
      {ajuda && !erro && <p className="mt-1 text-xs text-suave">{ajuda}</p>}
      {erro && <p className="mt-1 text-xs font-medium text-rose-600" role="alert">{erro}</p>}
    </div>
  )
}

export function Entrada(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={clsx('campo', props.className)} />
}
export function Selecao(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={clsx('campo pr-8', props.className)} />
}
export function AreaTexto(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className={clsx('campo', props.className)} />
}

export function Cartao({ children, className, titulo, acoes }: { children: ReactNode; className?: string; titulo?: ReactNode; acoes?: ReactNode }) {
  return (
    <section className={clsx('min-w-0 rounded-xl border border-borda bg-superficie shadow-sm', className)}>
      {(titulo || acoes) && (
        <div className="flex items-center justify-between gap-2 border-b border-borda px-4 py-3">
          <h2 className="text-sm font-semibold">{titulo}</h2>
          <div className="flex items-center gap-2">{acoes}</div>
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  )
}

export function Selo({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', className)}>{children}</span>
}

export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 p-10 text-suave" role="status">
      <Loader2 className="size-5 animate-spin" aria-hidden /> {texto}
    </div>
  )
}

export function Vazio({ titulo, texto, acao, icone }: { titulo: string; texto?: string; acao?: ReactNode; icone?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-borda p-10 text-center">
      {icone && <div className="text-destaque">{icone}</div>}
      <p className="font-semibold">{titulo}</p>
      {texto && <p className="max-w-md text-sm text-suave">{texto}</p>}
      {acao && <div className="mt-2">{acao}</div>}
    </div>
  )
}

export function Alerta({ tipo = 'info', children }: { tipo?: 'info' | 'erro' | 'aviso' | 'sucesso'; children: ReactNode }) {
  return (
    <div role={tipo === 'erro' ? 'alert' : 'status'} className={clsx('rounded-lg border px-3 py-2 text-sm',
      tipo === 'info' && 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-100',
      tipo === 'erro' && 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-100',
      tipo === 'aviso' && 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-100',
      tipo === 'sucesso' && 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100',
    )}>{children}</div>
  )
}

export function Modal({ aberto, aoFechar, titulo, children, rodape, largo }:
  { aberto: boolean; aoFechar: () => void; titulo: string; children: ReactNode; rodape?: ReactNode; largo?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const idTitulo = useId()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (aberto && !d.open) d.showModal()
    if (!aberto && d.open) d.close()
  }, [aberto])
  return (
    <dialog ref={ref} onClose={aoFechar} onCancel={aoFechar} aria-labelledby={idTitulo}
      className={`m-auto w-[calc(100%-1.5rem)] ${largo ? 'max-w-4xl' : 'max-w-lg'} rounded-xl border border-borda bg-superficie p-0 text-texto shadow-2xl backdrop:bg-black/50`}>
      <div className="flex items-center justify-between border-b border-borda px-4 py-3">
        <h2 id={idTitulo} className="font-semibold">{titulo}</h2>
        <button onClick={aoFechar} className="rounded p-1 hover:bg-superficie-2" aria-label="Fechar"><X className="size-5" /></button>
      </div>
      <div className="max-h-[70vh] overflow-y-auto p-4">{children}</div>
      {rodape && <div className="flex flex-wrap justify-end gap-2 border-t border-borda px-4 py-3">{rodape}</div>}
    </dialog>
  )
}

export function Abas<T extends string>({ abas, ativa, aoMudar }: { abas: { id: T; rotulo: string }[]; ativa: T; aoMudar: (id: T) => void }) {
  return (
    <div role="tablist" className="-mx-1 flex gap-1 overflow-x-auto border-b border-borda px-1">
      {abas.map((a) => (
        <button key={a.id} role="tab" aria-selected={ativa === a.id} onClick={() => aoMudar(a.id)}
          className={clsx('min-h-11 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition',
            ativa === a.id ? 'border-primaria text-destaque' : 'border-transparent text-suave hover:text-texto')}>
          {a.rotulo}
        </button>
      ))}
    </div>
  )
}

const SYNC: Record<EstadoSync, { rotulo: string; cls: string; Icone: typeof Cloud }> = {
  local: { rotulo: 'Salvo no dispositivo', cls: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-200', Icone: HardDrive },
  pendente: { rotulo: 'Aguardando sincronização', cls: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100', Icone: CloudUpload },
  sincronizando: { rotulo: 'Sincronizando', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-100', Icone: RefreshCw },
  sincronizado: { rotulo: 'Sincronizado', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-100', Icone: Cloud },
  falha: { rotulo: 'Falha de sincronização', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-100', Icone: AlertTriangle },
  conflito: { rotulo: 'Conflito de informações', cls: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-100', Icone: GitMerge },
}

export function SeloSync({ estado, compacto }: { estado?: EstadoSync; compacto?: boolean }) {
  if (!estado || (compacto && estado === 'sincronizado')) return null
  const s = SYNC[estado] ?? SYNC.local
  return (
    <Selo className={s.cls}>
      <s.Icone className={clsx('size-3.5', estado === 'sincronizando' && 'animate-spin')} aria-hidden />
      {(!compacto || estado !== 'pendente') ? s.rotulo : 'Pendente'}
    </Selo>
  )
}

export function SemConexao({ texto = 'Esta função precisa de conexão com a internet.' }: { texto?: string }) {
  return <Vazio icone={<CloudOff className="size-8" />} titulo="Sem conexão" texto={texto} />
}

export function Cabecalho({ titulo, subtitulo, acoes, voltar }: { titulo: ReactNode; subtitulo?: ReactNode; acoes?: ReactNode; voltar?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {voltar}
        <h1 className="truncate text-xl font-bold md:text-2xl">{titulo}</h1>
        {subtitulo && <div className="mt-0.5 text-sm text-suave">{subtitulo}</div>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  )
}
