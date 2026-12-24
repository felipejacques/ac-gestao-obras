import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, Building, Plus, Star } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { mensagemErro } from '../../lib/erros'
import { cnpjValido, cpfValido, formatarDocumento } from '../../lib/documentos'
import type { Fornecedor } from '../../lib/types'
import { Alerta, AreaTexto, Botao, Cabecalho, Campo, Entrada, Modal, Selecao, Selo, SeloSync, Vazio } from '../../components/ui'
import { useContextoModulo } from '../atividades/Atividades'
import { BlocoArquivar } from './comum'

export function FornecedoresPagina() {
  const { db, empresa } = useAuth()
  const ctx = useContextoModulo('fornecedores')
  const [busca, setBusca] = useState('')
  const [editar, setEditar] = useState<{ f: Fornecedor; novo: boolean } | null>(null)
  const eid = empresa?.id ?? ''
  const lista = useLiveQuery(() => (db && eid ? db.fornecedores.where('empresa_id').equals(eid).sortBy('nome') : []), [db, eid])
  const filtrados = useMemo(() => (lista ?? []).filter((f) => !f.arquivado_em && (!busca || `${f.nome} ${f.nome_fantasia ?? ''} ${f.categorias.join(' ')} ${f.cidade ?? ''} ${f.documento ?? ''}`.toLowerCase().includes(busca.toLowerCase()))), [lista, busca])
  if (!lista) return null
  const novo = (): Fornecedor => ({ id: crypto.randomUUID(), empresa_id: eid, tipo_pessoa: 'PJ', documento: null, nome: '', nome_fantasia: null, categorias: [], contato: null, telefone: null, email: null, cidade: null, uf: null, avaliacao: null, ativo: true, observacoes: null, arquivado_em: null, motivo_arquivamento: null, versao: 0 })
  const podeCriar = ctx.podeCriar && ctx.tipoPerfil === 'interno'
  return (
    <div className="space-y-4">
      <Cabecalho titulo="Fornecedores" subtitulo="Fornecedores de materiais e serviços, locadoras e empreiteiras."
        acoes={podeCriar && <Botao icone={<Plus className="size-4" />} onClick={() => setEditar({ f: novo(), novo: true })}>Novo fornecedor</Botao>} />
      <Entrada type="search" placeholder="Buscar por nome, categoria, cidade ou CNPJ" aria-label="Buscar fornecedor" value={busca} onChange={(e) => setBusca(e.target.value)} className="max-w-sm" />
      {filtrados.length === 0 ? <Vazio icone={<Building className="size-8" />} titulo="Nenhum fornecedor cadastrado" texto="Cadastre fornecedores para emitir pedidos de compra e registrar locações." /> : (
        <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3" aria-label="Fornecedores">
          {filtrados.map((f) => (
            <li key={f.id}><button className="w-full rounded-xl border border-borda bg-superficie p-3 text-left hover:border-primaria" disabled={!ctx.podeEditar} onClick={() => setEditar({ f, novo: false })}>
              <div className="flex justify-between gap-2"><p className="font-medium">{f.nome}</p><div className="flex gap-1">{!f.ativo && <Selo className="bg-stone-200 text-stone-700">Inativo</Selo>}<SeloSync estado={f._sync} compacto /></div></div>
              <p className="text-sm text-suave">{f.documento ? formatarDocumento(f.documento) : 'Sem documento'}{f.cidade ? ` · ${f.cidade}/${f.uf ?? ''}` : ''}</p>
              {f.categorias.length > 0 && <p className="mt-1 text-xs">{f.categorias.join(', ')}</p>}
              {f.avaliacao && <p className="mt-1 text-xs text-suave" aria-label={`Avaliação ${f.avaliacao} de 5`}>{'★'.repeat(f.avaliacao)}{'☆'.repeat(5 - f.avaliacao)}</p>}
            </button></li>))}
        </ul>)}
      {editar && <FornecedorForm inicial={editar.f} novo={editar.novo} outros={lista} podeArquivar={ctx.podeArquivar} aoFechar={() => setEditar(null)} />}
    </div>
  )
}

function FornecedorForm({ inicial, novo, outros, podeArquivar, aoFechar }: { inicial: Fornecedor; novo: boolean; outros: Fornecedor[]; podeArquivar: boolean; aoFechar: () => void }) {
  const { motor, online, sincronizarAgora } = useAuth()
  const [f, setF] = useState({ ...inicial, documento: inicial.documento ? formatarDocumento(inicial.documento) : '', cat: inicial.categorias.join(', ') })
  const [erro, setErro] = useState<string | null>(null)
  const [arquivar, setArquivar] = useState<string | null>(null)
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  async function salvar(motivo?: string) {
    setErro(null)
    const doc = (f.documento ?? '').replace(/\D/g, '') || null
    if (f.nome.trim().length < 2) return setErro('Informe o nome ou a razão social.')
    if (doc && (f.tipo_pessoa === 'PJ' ? !cnpjValido(doc) : !cpfValido(doc))) return setErro(`${f.tipo_pessoa === 'PJ' ? 'CNPJ' : 'CPF'} inválido.`)
    if (doc && outros.some((o) => o.id !== f.id && !o.arquivado_em && o.documento === doc)) return setErro('Já existe fornecedor com este documento.')
    const { cat, ...resto } = f
    const reg: Fornecedor = { ...resto, documento: doc, nome: f.nome.trim(), categorias: cat.split(',').map((c) => c.trim()).filter(Boolean).slice(0, 20), uf: f.uf?.trim().toUpperCase().slice(0, 2) || null,
      nome_fantasia: f.nome_fantasia?.trim() || null, contato: f.contato?.trim() || null, telefone: f.telefone?.trim() || null, email: f.email?.trim() || null, cidade: f.cidade?.trim() || null, observacoes: f.observacoes?.trim() || null,
      ...(motivo ? { arquivado_em: new Date().toISOString(), motivo_arquivamento: motivo } : {}) }
    try {
      if (novo) await motor!.criar('fornecedores', reg as never); else await motor!.editar('fornecedores', inicial as never, reg as never)
      if (online) void sincronizarAgora()
      aoFechar()
    } catch (e) { setErro(mensagemErro(e)) }
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo={novo ? 'Novo fornecedor' : 'Editar fornecedor'}
      rodape={<>{!novo && podeArquivar && arquivar === null && <Botao variante="secundario" icone={<Archive className="size-4" />} onClick={() => setArquivar('')}>Arquivar</Botao>}<Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={() => salvar()}>Salvar</Botao></>}>
      <div className="space-y-3">
        {erro && <Alerta tipo="erro">{erro}</Alerta>}
        <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
          <Campo rotulo="Pessoa">{(i) => <Selecao id={i} value={f.tipo_pessoa} onChange={(e) => set({ tipo_pessoa: e.target.value as 'PF' | 'PJ' })}><option value="PJ">Jurídica</option><option value="PF">Física</option></Selecao>}</Campo>
          <Campo rotulo={f.tipo_pessoa === 'PJ' ? 'CNPJ' : 'CPF'}>{(i) => <Entrada id={i} inputMode="numeric" value={f.documento ?? ''} onChange={(e) => set({ documento: e.target.value })} maxLength={18} />}</Campo>
        </div>
        <Campo rotulo={f.tipo_pessoa === 'PJ' ? 'Razão social' : 'Nome'} obrigatorio>{(i) => <Entrada id={i} value={f.nome} onChange={(e) => set({ nome: e.target.value })} maxLength={150} />}</Campo>
        <Campo rotulo="Nome fantasia">{(i) => <Entrada id={i} value={f.nome_fantasia ?? ''} onChange={(e) => set({ nome_fantasia: e.target.value })} maxLength={150} />}</Campo>
        <Campo rotulo="Categorias" ajuda="Separe por vírgula. Ex.: cimento, aço, locação">{(i) => <Entrada id={i} value={f.cat} onChange={(e) => set({ cat: e.target.value })} />}</Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Contato">{(i) => <Entrada id={i} value={f.contato ?? ''} onChange={(e) => set({ contato: e.target.value })} maxLength={100} />}</Campo>
          <Campo rotulo="Telefone">{(i) => <Entrada id={i} type="tel" value={f.telefone ?? ''} onChange={(e) => set({ telefone: e.target.value })} maxLength={20} />}</Campo>
          <Campo rotulo="E-mail">{(i) => <Entrada id={i} type="email" value={f.email ?? ''} onChange={(e) => set({ email: e.target.value })} maxLength={150} />}</Campo>
          <div className="grid grid-cols-[1fr_4rem] gap-2">
            <Campo rotulo="Cidade">{(i) => <Entrada id={i} value={f.cidade ?? ''} onChange={(e) => set({ cidade: e.target.value })} maxLength={100} />}</Campo>
            <Campo rotulo="UF">{(i) => <Entrada id={i} value={f.uf ?? ''} onChange={(e) => set({ uf: e.target.value })} maxLength={2} />}</Campo>
          </div>
        </div>
        <fieldset><legend className="rotulo">Avaliação interna</legend>
          <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={`${n} estrela(s)`} aria-pressed={f.avaliacao === n} onClick={() => set({ avaliacao: f.avaliacao === n ? null : n })}>
              <Star className={f.avaliacao && n <= f.avaliacao ? 'size-6 fill-primaria text-primaria' : 'size-6 text-suave'} /></button>))}</div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.ativo} onChange={(e) => set({ ativo: e.target.checked })} /> Ativo</label>
        <Campo rotulo="Observações">{(i) => <AreaTexto id={i} rows={2} value={f.observacoes ?? ''} onChange={(e) => set({ observacoes: e.target.value })} maxLength={2000} />}</Campo>
        {arquivar !== null && <BlocoArquivar valor={arquivar} aoMudar={setArquivar} aoConfirmar={() => salvar(arquivar.trim())} aviso="Pedidos e locações já feitos continuam com este fornecedor." />}
      </div>
    </Modal>
  )
}
