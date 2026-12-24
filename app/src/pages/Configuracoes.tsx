import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Save, Upload, Plus, FlaskConical, RotateCcw } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { mensagemErro } from '../lib/erros'
import { cnpjValido, formatarDocumento, somenteDigitos, UFS } from '../lib/documentos'
import type { Empresa } from '../lib/types'
import { Abas, Alerta, Botao, Cabecalho, Campo, Cartao, Entrada, Selecao, SemConexao } from '../components/ui'

type Aba = 'empresa' | 'visual' | 'numeracao' | 'categorias' | 'demonstracao'

export function Configuracoes() {
  const { empresa, online, pode, recarregarSessao, logoUrl, db, sincronizarAgora, trocarEmpresa } = useAuth()
  const nav = useNavigate()
  const [aba, setAba] = useState<Aba>('empresa')
  const [f, setF] = useState<Empresa | null>(empresa)
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'sucesso'; texto: string } | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [novaCat, setNovaCat] = useState('')
  const editavel = pode('configuracoes', 'editar')
  const categorias = useLiveQuery(() => (db && empresa ? db.categorias.where('empresa_id').equals(empresa.id).sortBy('ordem') : []), [db, empresa?.id]) ?? []

  useEffect(() => { setF(empresa ? { ...empresa, cnpj: formatarDocumento(empresa.cnpj) } : null) }, [empresa])
  // prévia ao vivo das cores
  useEffect(() => {
    if (!f) return
    document.documentElement.style.setProperty('--cor-primaria', /^#[0-9a-f]{6}$/i.test(f.cor_primaria) ? f.cor_primaria : empresa?.cor_primaria ?? '#C9A44C')
    return () => { document.documentElement.style.setProperty('--cor-primaria', empresa?.cor_primaria ?? '#C9A44C') }
  }, [f?.cor_primaria, empresa?.cor_primaria]) // eslint-disable-line

  if (!online) return <><Cabecalho titulo="Configurações" /><SemConexao /></>
  if (!f || !empresa) return null

  async function salvar(campos: Partial<Empresa>, e?: FormEvent) {
    e?.preventDefault(); setMsg(null)
    if (campos.cnpj !== undefined) {
      const d = somenteDigitos(campos.cnpj)
      if (d && !cnpjValido(d)) return setMsg({ tipo: 'erro', texto: 'CNPJ inválido.' })
      campos.cnpj = d || null
    }
    setSalvando(true)
    const { data, error } = await supabase.from('empresas').update(campos).eq('id', empresa!.id).eq('versao', empresa!.versao).select()
    setSalvando(false)
    if (error) return setMsg({ tipo: 'erro', texto: mensagemErro(error) })
    if (!data?.length) return setMsg({ tipo: 'erro', texto: 'Os dados foram alterados por outra pessoa. Recarregue a página e tente novamente.' })
    setMsg({ tipo: 'sucesso', texto: 'Configurações salvas.' })
    await recarregarSessao()
  }

  async function enviarLogo(arq: File) {
    setMsg(null)
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(arq.type)) return setMsg({ tipo: 'erro', texto: 'Use uma imagem PNG, JPG, WEBP ou SVG.' })
    if (arq.size > 5 * 1024 * 1024) return setMsg({ tipo: 'erro', texto: 'A imagem deve ter no máximo 5 MB.' })
    setSalvando(true)
    const ext = arq.name.split('.').pop()?.toLowerCase() ?? 'png'
    const caminho = `${empresa!.id}/logo/logo-${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('empresa').upload(caminho, arq, { contentType: arq.type, upsert: false })
    setSalvando(false)
    if (error) return setMsg({ tipo: 'erro', texto: mensagemErro(error) })
    await salvar({ logo_path: caminho })
  }

  async function criarDemonstracao() {
    if (!confirm('Criar uma EMPRESA DE DEMONSTRAÇÃO separada, com clientes e obras fictícias? Seus dados reais não são alterados.')) return
    setSalvando(true)
    const { data, error } = await supabase.rpc('fn_criar_empresa_demonstracao')
    setSalvando(false)
    if (error) return setMsg({ tipo: 'erro', texto: mensagemErro(error) })
    await recarregarSessao()
    trocarEmpresa(String(data))
    nav('/')
  }

  async function addCategoria() {
    if (novaCat.trim().length < 2) return
    const { error } = await supabase.from('categorias_obra').insert({ empresa_id: empresa!.id, nome: novaCat.trim(), ordem: categorias.length + 1 })
    if (error) return setMsg({ tipo: 'erro', texto: mensagemErro(error) })
    setNovaCat(''); sincronizarAgora()
  }
  async function alternarCategoria(id: string, ativo: boolean) {
    const { error } = await supabase.from('categorias_obra').update({ ativo }).eq('id', id)
    if (error) setMsg({ tipo: 'erro', texto: mensagemErro(error) }); else sincronizarAgora()
  }

  const txt = (k: keyof Empresa) => ({ value: (f[k] as string | null) ?? '', disabled: !editavel, onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value || null }) })

  return (
    <div>
      <Cabecalho titulo="Configurações" subtitulo="Personalize o sistema sem alterar o código." />
      {!editavel && <div className="mb-3"><Alerta tipo="info">Seu perfil permite apenas visualizar as configurações.</Alerta></div>}
      <Abas abas={[{ id: 'empresa', rotulo: 'Empresa' }, { id: 'visual', rotulo: 'Identidade visual' }, { id: 'numeracao', rotulo: 'Numeração' }, { id: 'categorias', rotulo: 'Tipos de serviço' }, { id: 'demonstracao', rotulo: 'Demonstração' }]}
        ativa={aba} aoMudar={(a) => { setAba(a); setMsg(null) }} />
      <div className="mt-4 max-w-3xl">
        {msg && <div className="mb-3"><Alerta tipo={msg.tipo}>{msg.texto}</Alerta></div>}

        {aba === 'empresa' && (
          <form onSubmit={(e) => salvar({ razao_social: f.razao_social, nome_fantasia: f.nome_fantasia, cnpj: f.cnpj, email: f.email, telefone: f.telefone, endereco: f.endereco, cidade: f.cidade, estado: f.estado }, e)}>
            <Cartao>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo="Razão social" obrigatorio className="sm:col-span-2">{(i) => <Entrada id={i} required {...txt('razao_social')} />}</Campo>
                <Campo rotulo="Nome fantasia">{(i) => <Entrada id={i} {...txt('nome_fantasia')} />}</Campo>
                <Campo rotulo="CNPJ">{(i) => <Entrada id={i} inputMode="numeric" {...txt('cnpj')} />}</Campo>
                <Campo rotulo="E-mail">{(i) => <Entrada id={i} type="email" {...txt('email')} />}</Campo>
                <Campo rotulo="Telefone">{(i) => <Entrada id={i} {...txt('telefone')} />}</Campo>
                <Campo rotulo="Endereço" className="sm:col-span-2">{(i) => <Entrada id={i} {...txt('endereco')} />}</Campo>
                <Campo rotulo="Cidade">{(i) => <Entrada id={i} {...txt('cidade')} />}</Campo>
                <Campo rotulo="UF">{(i) => <Selecao id={i} disabled={!editavel} value={f.estado ?? ''} onChange={(e) => setF({ ...f, estado: e.target.value || null })}><option value="">—</option>{UFS.map((u) => <option key={u}>{u}</option>)}</Selecao>}</Campo>
              </div>
              {editavel && <div className="mt-4 flex justify-end"><Botao type="submit" carregando={salvando} icone={<Save className="size-4" />}>Salvar</Botao></div>}
            </Cartao>
          </form>
        )}

        {aba === 'visual' && (
          <div className="grid gap-4">
            <Cartao titulo="Logomarca">
              <div className="flex flex-wrap items-center gap-4">
                <div className="grid h-28 w-56 place-items-center rounded-lg bg-[#1F1F1F] p-2"><img src={logoUrl} alt="Logo atual" className="max-h-24 object-contain" /></div>
                {editavel && <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-borda px-4 text-sm font-semibold hover:bg-superficie-2">
                  <Upload className="size-4" /> Enviar nova logo
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => e.target.files?.[0] && enviarLogo(e.target.files[0])} />
                </label>}
              </div>
              <p className="mt-2 text-xs text-suave">A logo aparece no menu, nos relatórios em PDF e no portal do cliente. Fundo escuro recomendado.</p>
            </Cartao>
            <Cartao titulo="Cores">
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo="Cor primária (destaques e botões)">{(i) => (
                  <div className="flex gap-2"><input id={i} type="color" disabled={!editavel} value={f.cor_primaria} onChange={(e) => setF({ ...f, cor_primaria: e.target.value.toUpperCase() })} className="h-11 w-14 cursor-pointer rounded border border-borda" />
                    <Entrada value={f.cor_primaria} disabled={!editavel} onChange={(e) => setF({ ...f, cor_primaria: e.target.value })} aria-label="Código da cor primária" /></div>)}</Campo>
                <Campo rotulo="Cor secundária (cabeçalhos de relatório)">{(i) => (
                  <div className="flex gap-2"><input id={i} type="color" disabled={!editavel} value={f.cor_secundaria} onChange={(e) => setF({ ...f, cor_secundaria: e.target.value.toUpperCase() })} className="h-11 w-14 cursor-pointer rounded border border-borda" />
                    <Entrada value={f.cor_secundaria} disabled={!editavel} onChange={(e) => setF({ ...f, cor_secundaria: e.target.value })} aria-label="Código da cor secundária" /></div>)}</Campo>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><span className="text-suave">Prévia:</span><Botao type="button">Botão primário</Botao><span className="font-semibold text-destaque">Texto de destaque</span></div>
              {editavel && <div className="mt-4 flex flex-wrap justify-end gap-2">
                <Botao variante="secundario" icone={<RotateCcw className="size-4" />} onClick={() => setF({ ...f, cor_primaria: '#C9A44C', cor_secundaria: '#1F1F1F' })}>Cores da logo A&amp;C</Botao>
                <Botao carregando={salvando} icone={<Save className="size-4" />} onClick={() => {
                  if (!/^#[0-9a-f]{6}$/i.test(f.cor_primaria) || !/^#[0-9a-f]{6}$/i.test(f.cor_secundaria)) return setMsg({ tipo: 'erro', texto: 'Use cores no formato #RRGGBB.' })
                  salvar({ cor_primaria: f.cor_primaria.toUpperCase(), cor_secundaria: f.cor_secundaria.toUpperCase() })
                }}>Salvar cores</Botao></div>}
            </Cartao>
          </div>
        )}

        {aba === 'numeracao' && (
          <Cartao>
            <p className="mb-3 text-sm text-suave">Códigos gerados automaticamente no servidor, sequenciais por ano e sem repetição. Exemplo: <code>{f.prefixo_obra}-{new Date().getFullYear()}-0001</code>. Alterar o prefixo vale só para novos registros.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Prefixo de obras" ajuda="1 a 6 letras/números maiúsculos">{(i) => <Entrada id={i} maxLength={6} {...txt('prefixo_obra')} onChange={(e) => setF({ ...f, prefixo_obra: e.target.value.toUpperCase() })} />}</Campo>
              <Campo rotulo="Prefixo de clientes">{(i) => <Entrada id={i} maxLength={6} {...txt('prefixo_cliente')} onChange={(e) => setF({ ...f, prefixo_cliente: e.target.value.toUpperCase() })} />}</Campo>
            </div>
            <p className="mt-2 text-xs text-suave">Prefixos de RDO, OS e demais documentos serão configurados aqui nas próximas fases.</p>
            {editavel && <div className="mt-4 flex justify-end"><Botao carregando={salvando} icone={<Save className="size-4" />} onClick={() => salvar({ prefixo_obra: f.prefixo_obra, prefixo_cliente: f.prefixo_cliente })}>Salvar</Botao></div>}
          </Cartao>
        )}

        {aba === 'categorias' && (
          <Cartao>
            {editavel && <div className="mb-3 flex gap-2"><Entrada placeholder="Novo tipo de serviço" value={novaCat} onChange={(e) => setNovaCat(e.target.value)} aria-label="Novo tipo de serviço" />
              <Botao icone={<Plus className="size-4" />} onClick={addCategoria} disabled={novaCat.trim().length < 2}>Adicionar</Botao></div>}
            <ul className="divide-y divide-borda">
              {categorias.map((c) => (
                <li key={c.id} className="flex min-h-11 items-center justify-between gap-2 py-1.5 text-sm">
                  <span className={c.ativo ? '' : 'text-suave line-through'}>{c.nome}</span>
                  {editavel && <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" className="size-4 accent-[var(--cor-primaria)]" checked={c.ativo} onChange={(e) => alternarCategoria(c.id, e.target.checked)} />Ativo</label>}
                </li>
              ))}
            </ul>
          </Cartao>
        )}

        {aba === 'demonstracao' && (
          <Cartao>
            <p className="text-sm">Para conhecer o sistema sem misturar dados fictícios com dados reais, crie uma <strong>empresa de demonstração</strong> separada. Ela recebe 4 clientes e 7 obras fictícias em situações variadas (em andamento, atrasada, paralisada, concluída) e fica identificada como demonstração em todas as telas.</p>
            <p className="mt-2 text-sm text-suave">Você poderá alternar entre a empresa real e a de demonstração pelo menu da sua conta.</p>
            {empresa.demonstracao ? <div className="mt-3"><Alerta tipo="info">Você já está na empresa de demonstração.</Alerta></div>
              : <Botao className="mt-4" variante="secundario" carregando={salvando} icone={<FlaskConical className="size-4" />} onClick={criarDemonstracao}>Criar empresa de demonstração</Botao>}
          </Cartao>
        )}
      </div>
    </div>
  )
}
