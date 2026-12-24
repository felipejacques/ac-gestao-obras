import type { ReactNode } from 'react'
import { Archive } from 'lucide-react'
import { Botao, Campo, Entrada } from '../../components/ui'

export const moeda = (v: number | null | undefined) => (v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
export const qtd = (v: number | null | undefined, casas = 3) => (v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: casas }))

/** Bloco de arquivamento com justificativa (nada é excluído). */
export function BlocoArquivar({ valor, aoMudar, aoConfirmar, rotulo = 'Motivo do arquivamento', botao = 'Confirmar arquivamento', aviso }: { valor: string; aoMudar: (v: string) => void; aoConfirmar: () => void; rotulo?: string; botao?: string; aviso?: ReactNode }) {
  return (
    <div className="space-y-2 rounded-lg border border-amber-300 p-3">
      <Campo rotulo={rotulo} obrigatorio>{(i) => <Entrada id={i} value={valor} onChange={(e) => aoMudar(e.target.value)} />}</Campo>
      <Botao variante="perigo" icone={<Archive className="size-4" />} disabled={valor.trim().length < 5} onClick={aoConfirmar}>{botao}</Botao>
      {aviso && <p className="text-xs text-suave">{aviso}</p>}
    </div>
  )
}
