import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Bell, BellRing, CheckCheck } from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from '../../auth/AuthProvider'
import { Alerta, Botao, Cabecalho, Vazio } from '../../components/ui'
import { avisosDisponiveis, grupoDoDia, naoLidas, ordenarNotificacoes } from '../../lib/notificacoes'
import { dataHora } from '../../lib/format'
import type { Notificacao } from '../../lib/types'

export function useNotificacoes() {
  const { db, membro } = useAuth()
  const empresaId = membro?.empresa_id
  return useLiveQuery(async () => {
    if (!db || !empresaId || !membro) return []
    return (await db.notificacoes.where('empresa_id').equals(empresaId).toArray()).filter((n) => n.membro_id === membro.id)
  }, [db, empresaId, membro?.id]) ?? []
}

export function useMarcarLida() {
  const { motor, online, sincronizarAgora } = useAuth()
  return async (lista: Notificacao[]) => {
    const pendentes = lista.filter((n) => !n.lida_em)
    if (!motor || !pendentes.length) return
    const agora = new Date().toISOString()
    for (const n of pendentes) await motor.editar('notificacoes', n as never, { ...n, lida_em: agora } as never)
    if (online) void sincronizarAgora()
  }
}

/** Sino do cabeçalho com o número de não lidas. */
export function SinoNotificacoes() {
  const { pode } = useAuth()
  const lista = useNotificacoes()
  if (!pode('notificacoes')) return null
  const n = naoLidas(lista)
  return (
    <Link to="/notificacoes" className="relative grid size-11 place-items-center rounded-lg hover:bg-superficie-2"
      aria-label={n ? `Notificações: ${n} não lida${n > 1 ? 's' : ''}` : 'Notificações'}>
      <Bell className="size-5" />
      {n > 0 && <span className="absolute right-1 top-1 grid min-w-5 place-items-center rounded-full bg-destaque px-1 text-[11px] font-bold leading-5 text-white">{n > 99 ? '99+' : n}</span>}
    </Link>
  )
}

export function NotificacoesPagina() {
  const lista = ordenarNotificacoes(useNotificacoes())
  const marcar = useMarcarLida()
  const navegar = useNavigate()
  const [permissao, setPermissao] = useState(avisosDisponiveis() ? Notification.permission : 'unsupported')
  const total = naoLidas(lista)

  const abrir = async (n: Notificacao) => {
    await marcar([n])
    if (n.rota) navegar(n.rota)
  }
  const ativar = async () => setPermissao(await Notification.requestPermission())

  let grupoAnterior = ''
  return (
    <div className="space-y-4">
      <Cabecalho titulo="Notificações" subtitulo={total ? `${total} não lida${total > 1 ? 's' : ''}` : 'Tudo lido'}
        acoes={total > 0 && <Botao variante="secundario" icone={<CheckCheck className="size-4" />} onClick={() => marcar(lista)}>Marcar todas como lidas</Botao>} />

      {permissao === 'default' && (
        <Alerta tipo="info">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>Quer receber avisos no aparelho quando algo precisar de você? Eles aparecem enquanto o app estiver aberto ou em segundo plano.</span>
            <Botao variante="secundario" icone={<BellRing className="size-4" />} onClick={ativar}>Ativar avisos</Botao>
          </div>
        </Alerta>
      )}
      {permissao === 'denied' && <Alerta tipo="aviso">Os avisos do aparelho estão bloqueados no navegador. Para ativar, libere as notificações nas configurações do site.</Alerta>}

      {lista.length === 0 ? (
        <Vazio icone={<Bell className="size-8" />} titulo="Nenhuma notificação" texto="Aqui aparecem aprovações pendentes, tarefas atribuídas a você e respostas aos seus envios." />
      ) : (
        <ul className="space-y-1">
          {lista.map((n) => {
            const grupo = n.lida_em ? 'Lidas' : grupoDoDia(n.criado_em)
            const cab = grupo !== grupoAnterior ? <li key={'g' + n.id} className="px-1 pt-3 text-xs font-semibold uppercase tracking-wide text-suave">{grupo}</li> : null
            grupoAnterior = grupo
            return [cab, (
              <li key={n.id}>
                <button onClick={() => abrir(n)} className={clsx('flex w-full items-start gap-3 rounded-xl border p-3 text-left hover:bg-superficie-2',
                  n.lida_em ? 'border-borda bg-superficie text-suave' : 'border-destaque/40 bg-superficie')}>
                  <span className={clsx('mt-1.5 size-2.5 shrink-0 rounded-full', n.lida_em ? 'bg-transparent' : 'bg-destaque')} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className={clsx('block', !n.lida_em && 'font-semibold')}>{n.titulo}</span>
                    {n.texto && <span className="block truncate text-sm text-suave">{n.texto}</span>}
                    <span className="block text-xs text-suave">{dataHora(n.criado_em)}{n.lida_em ? ` · lida em ${dataHora(n.lida_em)}` : ''}</span>
                  </span>
                </button>
              </li>
            )]
          })}
        </ul>
      )}
    </div>
  )
}
