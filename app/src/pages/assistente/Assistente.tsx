import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, ClipboardCopy, FileDown, Lightbulb, Share2, ShieldCheck } from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from '../../auth/AuthProvider'
import { Alerta, Botao, Cabecalho, Cartao, Carregando, Selecao, Vazio } from '../../components/ui'
import { inicioDaSemana, pontosDeAtencao, resumoSemana, type Gravidade } from '../../lib/assistente'
import { hojeISO } from '../../lib/format'
import type { Obra } from '../../lib/types'

const COR: Record<Gravidade, string> = {
  alta: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
  media: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  baixa: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-200',
}
const ROTULO: Record<Gravidade, string> = { alta: 'Alta', media: 'Média', baixa: 'Baixa' }
const somarDias = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const br = (iso: string) => iso.split('-').reverse().join('/')

export function AssistentePagina() {
  const { db, membro, empresa, logoUrl } = useAuth()
  const empresaId = membro?.empresa_id
  const [params, setParams] = useSearchParams()
  const hoje = hojeISO()
  const obras = useLiveQuery(async () => (db && empresaId ? (await db.obras.where('empresa_id').equals(empresaId).toArray()).filter((o) => !o.arquivado_em) : []), [db, empresaId])
  const ordenadas = useMemo(() => [...(obras ?? [])].sort((a, b) => Number(b.status === 'em_andamento') - Number(a.status === 'em_andamento') || a.nome.localeCompare(b.nome)), [obras])
  const obraId = params.get('obra') ?? ordenadas[0]?.id ?? ''
  const semana = params.get('semana') ?? inicioDaSemana(somarDias(hoje, -1))
  const [msg, setMsg] = useState<string | null>(null)

  const dados = useLiveQuery(async () => {
    if (!db || !obraId) return null
    const obra = (await db.obras.get(obraId)) as Obra | undefined
    if (!obra) return null
    const porEmpresa = async <T extends { obra_id?: string | null },>(t: { where(i: string): { equals(v: string): { toArray(): Promise<T[]> } } }) =>
      (await t.where('empresa_id').equals(obra.empresa_id).toArray()).filter((x) => x.obra_id === obraId)
    const [rdos, ocorrencias, os, cronograma, documentos, epis, pts, medicoes, itens, lancamentos] = await Promise.all([
      porEmpresa(db.rdos as never), porEmpresa(db.ocorrencias as never), porEmpresa(db.os as never), porEmpresa(db.cronograma as never),
      porEmpresa(db.documentos as never), porEmpresa(db.epis as never), porEmpresa(db.pts as never), porEmpresa(db.medicoes as never),
      porEmpresa(db.contratoItens as never), porEmpresa(db.lancamentos as never),
    ])
    return { obra, rdos, ocorrencias, os, cronograma, documentos, epis, pts, medicoes, itens, lancamentos } as never
  }, [db, obraId])

  const pontos = useMemo(() => (dados ? pontosDeAtencao(dados, hoje) : []), [dados, hoje])
  const resumo = useMemo(() => (dados ? resumoSemana((dados as { obra: Obra }).obra, (dados as { rdos: never[] }).rdos, (dados as { ocorrencias: never[] }).ocorrencias, semana) : null), [dados, semana])
  const obra = (dados as { obra?: Obra } | null)?.obra

  const mudar = (k: string, v: string) => { const p = new URLSearchParams(params); p.set(k, v); setParams(p, { replace: true }) }
  const copiar = async () => { await navigator.clipboard.writeText(resumo!.texto); setMsg('Texto copiado.') }
  const compartilhar = async () => {
    const texto = resumo!.texto
    if (navigator.share) { try { await navigator.share({ title: `Resumo semanal — ${obra?.nome ?? ''}`, text: texto }); return } catch { return } }
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener')
  }
  const pdf = async () => {
    const [{ gerarPdfResumoSemana }, { baixarArquivo }] = await Promise.all([import('../../lib/pdfResumoSemana'), import('../../lib/baixar')])
    await baixarArquivo(await gerarPdfResumoSemana({ obra: obra!, s: resumo!, empresa, logo: logoUrl, geradoPor: membro?.nome ?? '' }), `resumo-semanal-${obra!.codigo ?? 'obra'}-${semana}.pdf`)
  }

  if (!obras) return <Carregando />
  return (
    <div className="space-y-4">
      <Cabecalho titulo="Assistente da obra" subtitulo="Pontos de atenção e resumo semanal calculados a partir dos registros" />
      <Alerta tipo="info"><span className="inline-flex items-start gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />Tudo aqui é calculado a partir do que foi registrado e sincronizado neste aparelho, dentro do que o seu perfil pode ver. Nada é estimado ou inventado: cada ponto cita o dado que o originou.</span></Alerta>
      {ordenadas.length === 0 ? <Vazio titulo="Nenhuma obra disponível" /> : (
        <>
          <div className="max-w-md">
            <label className="rotulo" htmlFor="assist-obra">Obra</label>
            <Selecao id="assist-obra" value={obraId} onChange={(e) => mudar('obra', e.target.value)}>
              {ordenadas.map((o) => <option key={o.id} value={o.id}>{o.nome}{o.status !== 'em_andamento' ? ` (${o.status.replace('_', ' ')})` : ''}</option>)}
            </Selecao>
          </div>

          <Cartao titulo={<span className="inline-flex items-center gap-2"><Lightbulb className="size-4 text-destaque" aria-hidden />Pontos de atenção ({pontos.length})</span>}>
            {!dados ? <Carregando /> : pontos.length === 0 ? <p className="p-4 text-sm text-suave">Nenhuma inconsistência encontrada nos registros desta obra.</p> : (
              <ul className="divide-y divide-borda" aria-label="Pontos de atenção">
                {pontos.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                    <span className={clsx('shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold', COR[p.gravidade])}>{ROTULO[p.gravidade]}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{p.titulo}</p>
                      <p className="text-sm text-suave">{p.area} · {p.detalhe}</p>
                    </div>
                    <Link to={p.rota} className="shrink-0 text-sm font-medium text-destaque underline-offset-2 hover:underline">Abrir</Link>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>

          {resumo && (
            <Cartao titulo="Resumo da semana" acoes={
              <div className="flex items-center gap-1">
                <button className="grid size-11 place-items-center rounded-lg hover:bg-superficie-2" aria-label="Semana anterior" onClick={() => mudar('semana', somarDias(semana, -7))}><ChevronLeft className="size-5" /></button>
                <span className="text-sm">{br(resumo.inicio)} a {br(resumo.fim)}</span>
                <button className="grid size-11 place-items-center rounded-lg hover:bg-superficie-2 disabled:opacity-40" aria-label="Próxima semana" disabled={somarDias(semana, 7) > hoje} onClick={() => mudar('semana', somarDias(semana, 7))}><ChevronRight className="size-5" /></button>
              </div>}>
              <div className="space-y-3 p-4">
                <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                  {[['Diários', resumo.diarios], ['Efetivo médio', resumo.efetivoMedio.toLocaleString('pt-BR')], ['Homem-hora', resumo.hh.toLocaleString('pt-BR')], ['Dias impraticáveis', resumo.diasImpraticaveis]].map(([r, v]) => (
                    <div key={String(r)} className="rounded-lg border border-borda p-2"><dt className="text-xs text-suave">{r}</dt><dd className="text-lg font-semibold">{v}</dd></div>
                  ))}
                </dl>
                <p className="whitespace-pre-wrap rounded-lg bg-superficie-2 p-3 text-sm" aria-label="Texto do resumo">{resumo.texto}</p>
                <div className="flex flex-wrap gap-2">
                  <Botao variante="secundario" icone={<Share2 className="size-4" />} onClick={compartilhar}>Compartilhar (WhatsApp, e-mail…)</Botao>
                  <Botao variante="secundario" icone={<ClipboardCopy className="size-4" />} onClick={copiar}>Copiar texto</Botao>
                  <Botao variante="secundario" icone={<FileDown className="size-4" />} onClick={pdf}>Baixar PDF</Botao>
                </div>
                {msg && <p className="text-sm text-suave" role="status">{msg}</p>}
              </div>
            </Cartao>
          )}
        </>
      )}
    </div>
  )
}
