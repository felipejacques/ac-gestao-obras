import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Search, Building2, Users2 } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { somenteDigitos } from '../lib/documentos'

const normalizar = (s: string | null | undefined) =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Busca global em obras e clientes (funciona offline: consulta a cópia local). */
export function BuscaGlobal() {
  const { db, empresa } = useAuth()
  const [termo, setTermo] = useState('')
  const [aberto, setAberto] = useState(false)
  const [sel, setSel] = useState(0)
  const ref = useRef<HTMLInputElement>(null)
  const nav = useNavigate()

  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ref.current?.focus() }
    }
    window.addEventListener('keydown', atalho)
    return () => window.removeEventListener('keydown', atalho)
  }, [])

  const resultados = useLiveQuery(async () => {
    const t = normalizar(termo.trim())
    if (!db || !empresa || t.length < 2) return []
    const dig = somenteDigitos(termo)
    const obras = await db.obras.where('empresa_id').equals(empresa.id)
      .filter((o) => [o.nome, o.codigo, o.cidade, o.cliente_nome, o.numero_contrato].some((c) => normalizar(c).includes(t))).limit(6).toArray()
    const clientes = await db.clientes.where('empresa_id').equals(empresa.id)
      .filter((c) => [c.nome, c.codigo, c.nome_fantasia, c.cidade].some((x) => normalizar(x).includes(t)) || (dig.length >= 3 && (c.documento ?? '').includes(dig)))
      .limit(5).toArray()
    return [
      ...obras.map((o) => ({ tipo: 'Obra', id: o.id, titulo: o.nome, sub: [o.codigo, o.cliente_nome].filter(Boolean).join(' · '), rota: `/obras/${o.id}` })),
      ...clientes.map((c) => ({ tipo: 'Cliente', id: c.id, titulo: c.nome, sub: [c.codigo, c.cidade].filter(Boolean).join(' · '), rota: `/clientes/${c.id}` })),
    ]
  }, [termo, db, empresa?.id]) ?? []

  const ir = (rota: string) => { setTermo(''); setAberto(false); ref.current?.blur(); nav(rota) }

  return (
    <div className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-suave" aria-hidden />
      <input ref={ref} value={termo} type="search" placeholder="Buscar obras e clientes…  (Ctrl+K)"
        aria-label="Busca global" role="combobox" aria-expanded={aberto && resultados.length > 0} aria-controls="busca-resultados"
        onChange={(e) => { setTermo(e.target.value); setAberto(true); setSel(0) }}
        onFocus={() => setAberto(true)}
        onBlur={() => setTimeout(() => setAberto(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, resultados.length - 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
          if (e.key === 'Enter' && resultados[sel]) ir(resultados[sel].rota)
          if (e.key === 'Escape') { setTermo(''); ref.current?.blur() }
        }}
        className="h-10 w-full rounded-lg border border-borda bg-superficie-2 pl-9 pr-3 text-sm focus:border-primaria focus:outline-none" />
      {aberto && termo.trim().length >= 2 && (
        <ul id="busca-resultados" role="listbox" className="absolute left-0 right-0 top-12 z-30 max-h-96 overflow-y-auto rounded-xl border border-borda bg-superficie p-1 shadow-xl">
          {resultados.length === 0 && <li className="p-3 text-sm text-suave">Nenhum resultado.</li>}
          {resultados.map((r, i) => (
            <li key={r.tipo + r.id} role="option" aria-selected={i === sel}>
              <button onMouseDown={(e) => e.preventDefault()} onClick={() => ir(r.rota)}
                className={`flex w-full items-center gap-3 rounded-lg p-2 text-left ${i === sel ? 'bg-primaria-clara' : 'hover:bg-superficie-2'}`}>
                {r.tipo === 'Obra' ? <Building2 className="size-5 text-destaque" /> : <Users2 className="size-5 text-destaque" />}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{r.titulo}</span>
                  <span className="block truncate text-xs text-suave">{r.tipo} · {r.sub}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
