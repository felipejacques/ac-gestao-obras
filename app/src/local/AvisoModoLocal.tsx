import { useEffect, useState, useSyncExternalStore } from 'react'
import { Database, Loader2, TriangleAlert } from 'lucide-react'
import { Alerta, Botao, Modal } from '../components/ui'
import { aoMudarEstado, apagarDadosDeTeste, estadoBanco, iniciarBanco, semPersistencia } from './servidorLocal'

/** Selo fixo que identifica o HTML de teste e permite apagar os dados de teste. */
export default function AvisoModoLocal() {
  const est = useSyncExternalStore(aoMudarEstado, () => estadoBanco().estado)
  const [aberto, setAberto] = useState(false)
  const [apagando, setApagando] = useState(false)
  useEffect(() => { iniciarBanco().catch(() => { /* mostrado no selo */ }) }, [])

  async function apagar() {
    setApagando(true)
    await apagarDadosDeTeste()
    location.replace(location.href.split('#')[0])
  }

  return (
    <>
      {est === 'iniciando' && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="status">
          <div className="flex max-w-sm items-center gap-3 rounded-xl bg-superficie p-5 text-texto shadow-2xl">
            <Loader2 className="size-6 shrink-0 animate-spin text-destaque" />
            <p className="text-sm">Preparando o banco de dados de teste neste navegador… Na primeira vez pode levar até 30 segundos.</p>
          </div>
        </div>
      )}
      {est === 'erro' && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="alert">
          <div className="grid max-w-md gap-3 rounded-xl bg-superficie p-5 text-texto shadow-2xl">
            <p className="flex items-center gap-2 font-semibold"><TriangleAlert className="size-5 text-red-600" /> Não foi possível abrir o banco de teste</p>
            <p className="text-sm">{estadoBanco().erro}</p>
            <Botao onClick={() => location.reload()}>Recarregar</Botao>
          </div>
        </div>
      )}
      <button type="button" onClick={() => setAberto(true)}
        className="fixed bottom-20 right-3 z-30 flex items-center gap-1.5 rounded-full border border-amber-400 bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-950 shadow-lg md:bottom-3">
        {est === 'erro' ? <TriangleAlert className="size-3.5" /> : <Database className="size-3.5" />}
        Modo de teste local
      </button>
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo="Modo de teste local"
        rodape={<>
          <Botao variante="secundario" onClick={() => setAberto(false)}>Fechar</Botao>
          <Botao variante="perigo" carregando={apagando} onClick={apagar}>Apagar todos os dados de teste</Botao>
        </>}>
        <div className="grid gap-3 text-sm">
          {est === 'pronto' && semPersistencia && <Alerta tipo="aviso">Este navegador não permitiu guardar dados nesta página: tudo o que você cadastrar some ao fechar ou recarregar.</Alerta>}
          {est === 'erro' && <Alerta tipo="erro">Não foi possível iniciar o banco local: {estadoBanco().erro}</Alerta>}
          <p>Este arquivo é uma versão de <strong>teste</strong> do sistema. O banco de dados (o mesmo da versão oficial, com as mesmas regras de permissão e auditoria) roda dentro deste navegador.</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Os dados ficam <strong>somente neste navegador, neste computador</strong>. Nada é enviado para a internet.</li>
            <li>Não há envio de e-mail: as contas já são criadas confirmadas e a recuperação de senha não funciona aqui.</li>
            <li>Para testar convites, cadastre o convite, saia e crie uma conta com o e-mail convidado.</li>
            <li>Para testar sem internet, use o modo offline do navegador (F12 › Rede › Offline).</li>
            <li>Não use para dados reais da empresa: limpar os dados do navegador apaga tudo.</li>
          </ul>
          <p>“Apagar todos os dados de teste” remove contas, empresas, obras e clientes criados neste navegador. Não pode ser desfeito.</p>
        </div>
      </Modal>
    </>
  )
}
