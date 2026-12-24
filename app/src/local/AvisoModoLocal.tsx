import { useState } from 'react'
import { Database } from 'lucide-react'
import { Alerta, Botao, Modal } from '../components/ui'
import { apagarDadosDeTeste, semPersistencia } from './simulador'

/** Selo fixo que identifica o HTML de teste e permite apagar os dados de teste. */
export default function AvisoModoLocal() {
  const [aberto, setAberto] = useState(false)
  const [apagando, setApagando] = useState(false)

  async function apagar() {
    setApagando(true)
    await apagarDadosDeTeste()
    location.replace(location.href.split('#')[0])
  }

  return (
    <>
      <button type="button" onClick={() => setAberto(true)}
        className="fixed bottom-20 right-3 z-30 flex items-center gap-1.5 rounded-full border border-amber-400 bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-950 shadow-lg md:bottom-3">
        <Database className="size-3.5" />
        Modo de teste local
      </button>
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo="Modo de teste local"
        rodape={<>
          <Botao variante="secundario" onClick={() => setAberto(false)}>Fechar</Botao>
          <Botao variante="perigo" carregando={apagando} onClick={apagar}>Apagar todos os dados de teste</Botao>
        </>}>
        <div className="grid gap-3 text-sm">
          {semPersistencia && <Alerta tipo="aviso">Este navegador não permitiu guardar dados nesta página: tudo o que você cadastrar some ao fechar ou recarregar.</Alerta>}
          <p>Este arquivo é uma versão de <strong>teste</strong> do sistema. O servidor (o mesmo código da versão oficial no Google Apps Script, com as mesmas regras de permissão, do RDO e da auditoria) roda dentro deste navegador.</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Os dados ficam <strong>somente neste navegador, neste computador</strong>. Nada é enviado para a internet.</li>
            <li>Aqui não há login com Google: você entra digitando um e-mail de teste. O primeiro e-mail vira o administrador.</li>
            <li>Para testar sócio e cliente, cadastre o e-mail em Usuários, saia e entre com esse e-mail.</li>
            <li>Para testar sem internet, use o modo offline do navegador (F12 › Rede › Offline).</li>
            <li>Não use para dados reais da empresa: limpar os dados do navegador apaga tudo.</li>
          </ul>
          <p>“Apagar todos os dados de teste” remove usuários, obras, clientes, RDOs e fotos criados neste navegador. Não pode ser desfeito.</p>
        </div>
      </Modal>
    </>
  )
}
