import { test, expect, type Page, type Browser } from '@playwright/test'

// Cada execução usa e-mails únicos para não depender do estado do banco.
const run = Date.now().toString(36)
const ADMIN = { email: `admin.${run}@exemplo.com`, senha: 'SenhaForte123', nome: 'Ana Administradora' }
const COLAB = { email: `colab.${run}@exemplo.com`, senha: 'SenhaForte123', nome: 'Carlos Colaborador' }
const SHOTS = 'e2e-capturas'

async function criarConta(page: Page, u: { email: string; senha: string; nome: string }) {
  await page.goto('/cadastro')
  await page.getByLabel('Nome completo').fill(u.nome)
  await page.getByRole('textbox', { name: /^E-mail/ }).fill(u.email)
  await page.getByRole('textbox', { name: 'Senha', exact: true }).fill(u.senha)
  await page.getByLabel('Confirme a senha').fill(u.senha)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
}

async function entrar(page: Page, u: { email: string; senha: string }) {
  await page.goto('/entrar')
  await page.getByRole('textbox', { name: /^E-mail/ }).fill(u.email)
  await page.getByLabel('Senha').fill(u.senha)
  await page.getByRole('button', { name: 'Entrar' }).click()
}

async function novaSessao(browser: Browser, u: { email: string; senha: string }, opts = {}) {
  const ctx = await browser.newContext(opts)
  const page = await ctx.newPage()
  await entrar(page, u)
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  return { ctx, page }
}

test.describe.serial('Fase 1 — fluxo completo', () => {
  let admin: Page

  test('F1-01/02 cadastro, primeiro acesso e criação da empresa', async ({ browser }) => {
    const ctx = await browser.newContext()
    admin = await ctx.newPage()
    await admin.goto('/entrar')
    await admin.screenshot({ path: `${SHOTS}/01-login.png` })
    await criarConta(admin, ADMIN)
    await expect(admin.getByRole('heading', { name: 'Primeiro acesso' })).toBeVisible()
    await admin.getByLabel('Razão social').fill('Araújo & Cézar Construções Ltda')
    await admin.getByLabel('Nome fantasia').fill('Araújo & Cézar')
    await admin.getByLabel('CNPJ').fill('11.444.777/0001-61')
    await admin.getByRole('button', { name: 'Criar empresa' }).click()
    await expect(admin.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
    await expect(admin.getByText('Nenhuma obra cadastrada ainda')).toBeVisible()
    // menu do administrador
    for (const m of ['Obras e projetos', 'Clientes', 'Usuários e permissões', 'Auditoria', 'Configurações'])
      await expect(admin.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: m })).toBeVisible()
  })

  test('F1-12 cliente: CNPJ inválido é recusado; válido é salvo com código automático', async () => {
    await admin.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Clientes' }).click()
    await admin.getByRole('button', { name: 'Novo cliente' }).click()
    await admin.getByLabel('CNPJ').fill('11.111.111/1111-11')
    await admin.getByLabel('Razão social').fill('Indústria Exemplo S.A.')
    await admin.getByRole('button', { name: 'Salvar' }).click()
    await expect(admin.getByText('CNPJ inválido.')).toBeVisible()
    await admin.getByLabel('CNPJ').fill('04.252.011/0001-10')
    await admin.getByLabel('Pessoa de contato').fill('Fernanda Lima')
    await admin.getByLabel('Cidade').fill('Campinas')
    await admin.getByRole('button', { name: 'Salvar' }).click()
    await expect(admin.getByRole('heading', { name: 'Indústria Exemplo S.A.' })).toBeVisible()
    await expect(admin.getByText(/CL-\d{4}-0001/)).toBeVisible()
    await expect(admin.getByRole('main').getByText('Sincronizado')).toBeVisible()
  })

  test('F1 obra: validações, criação com valores e página com abas', async () => {
    await admin.goto('/obras/nova')
    await admin.getByLabel('Nome da obra').fill('Ampliação do galpão de envase')
    await admin.getByLabel('Cliente').selectOption({ index: 1 })
    await admin.getByLabel('Status', { exact: true }).selectOption('em_andamento')
    await admin.getByRole('button', { name: 'Salvar', exact: true }).click()
    await expect(admin.getByText('Obra em andamento exige a data real de início.')).toBeVisible()
    await admin.getByLabel('Início previsto').fill('2026-10-01')
    await admin.getByLabel('Início real').fill('2026-10-05')
    await admin.getByLabel('Conclusão prevista').fill('2027-03-30')
    await admin.getByLabel('Percentual de conclusão (%)').fill('35')
    await admin.getByLabel('Tipo de serviço').selectOption({ label: 'Construção civil' })
    await admin.getByLabel('Valor contratado (R$)').fill('1.850.000,00')
    await admin.getByLabel('Orçamento previsto (R$)').fill('1.520.000,00')
    await admin.getByLabel('Cidade').fill('Jundiaí')
    await admin.getByLabel('UF', { exact: true }).selectOption('SP')
    await admin.getByRole('button', { name: 'Salvar', exact: true }).click()
    await expect(admin.getByRole('heading', { name: 'Ampliação do galpão de envase' })).toBeVisible()
    await expect(admin.getByText(/OB-\d{4}-0001/)).toBeVisible()
    await expect(admin.getByRole('main').getByText('Sincronizado')).toBeVisible({ timeout: 20_000 })
    await expect(admin.getByText('R$ 1.850.000,00')).toBeVisible()
    await admin.screenshot({ path: `${SHOTS}/04-obra-detalhe.png`, fullPage: true })
    await admin.getByRole('tab', { name: 'Histórico' }).click()
    await expect(admin.getByText('Criação · Obra')).toBeVisible()
  })

  test('F1-13 dashboard reflete dados e cards levam à lista filtrada', async () => {
    await admin.goto('/')
    await expect(admin.getByRole('link', { name: /Em andamento: 1/ })).toBeVisible()
    await expect(admin.getByText('R$ 1,9 mi')).toBeVisible()
    await admin.screenshot({ path: `${SHOTS}/03-dashboard.png`, fullPage: true })
    await admin.getByRole('link', { name: /Em andamento: 1/ }).click()
    await expect(admin).toHaveURL(/\/obras\?status=em_andamento/)
    await expect(admin.getByText('1 obra(s)')).toBeVisible()
    await admin.screenshot({ path: `${SHOTS}/05-obras-lista.png` })
  })

  test('F1-14 obra criada offline fica pendente e sincroniza sem duplicar', async () => {
    await admin.goto('/obras')
    await admin.context().setOffline(true)
    await admin.evaluate(() => window.dispatchEvent(new Event('offline')))
    // navegação dentro do app (em produção o service worker também serve o app offline)
    await admin.getByRole('button', { name: 'Nova obra' }).click()
    await admin.getByLabel('Nome da obra').fill('Montagem de transportadores (offline)')
    await admin.getByLabel('Cliente').selectOption({ index: 1 })
    await admin.getByRole('button', { name: 'Salvar', exact: true }).click()
    await expect(admin.getByText('Aguardando sincronização')).toBeVisible()
    await expect(admin.getByText('código gerado ao sincronizar')).toBeVisible()
    await admin.screenshot({ path: `${SHOTS}/06-offline-pendente.png` })
    await admin.context().setOffline(false)
    await admin.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect(admin.getByRole('main').getByText('Sincronizado')).toBeVisible({ timeout: 30_000 })
    await expect(admin.getByText(/OB-\d{4}-0002/)).toBeVisible()
    await admin.goto('/obras')
    await expect(admin.getByText('2 obra(s)')).toBeVisible()
  })

  test('F1-15 edição concorrente gera conflito e nada é sobrescrito sem decisão', async ({ browser }) => {
    await admin.goto('/obras')
    await admin.getByRole('link', { name: 'Ampliação do galpão de envase' }).click()
    await admin.getByRole('button', { name: 'Editar' }).click()
    // outra sessão altera a mesma obra
    const outra = await novaSessao(browser, ADMIN)
    await outra.page.goto('/obras')
    await outra.page.getByRole('link', { name: 'Ampliação do galpão de envase' }).click()
    await outra.page.getByRole('button', { name: 'Editar' }).click()
    await outra.page.getByLabel('Percentual de conclusão (%)').fill('40')
    await outra.page.getByRole('button', { name: 'Salvar', exact: true }).click()
    await expect(outra.page.getByRole('main').getByText('Sincronizado')).toBeVisible({ timeout: 20_000 })
    await outra.ctx.close()
    // primeira sessão salva a partir da versão antiga
    await admin.getByLabel('Percentual de conclusão (%)').fill('45')
    await admin.getByRole('button', { name: 'Salvar', exact: true }).click()
    await expect(admin.getByText(/Conflito: esta obra foi alterada/)).toBeVisible({ timeout: 20_000 })
    await admin.screenshot({ path: `${SHOTS}/07-conflito.png` })
    await admin.getByRole('button', { name: 'Manter minhas alterações' }).click()
    await expect(admin.getByRole('main').getByText('Sincronizado')).toBeVisible({ timeout: 20_000 })
    await expect(admin.getByText('45,0%').first()).toBeVisible()
  })

  test('F1-03/05/18 convite de colaborador e escopo de acesso', async ({ browser }) => {
    await admin.goto('/usuarios')
    await admin.getByRole('tab', { name: 'Convites' }).click()
    await admin.getByRole('button', { name: 'Convidar usuário' }).click()
    const dlg = admin.getByRole('dialog')
    await dlg.getByLabel('Nome').fill(COLAB.nome)
    await dlg.getByLabel('E-mail').fill(COLAB.email)
    await dlg.getByLabel('Cargo').fill('Montador')
    await dlg.getByLabel('Perfil').selectOption({ label: 'Colaborador' })
    await dlg.getByRole('button', { name: 'Registrar convite' }).click()
    await expect(admin.getByText(/Convite registrado/)).toBeVisible()

    const ctx = await browser.newContext()
    const colab = await ctx.newPage()
    await criarConta(colab, COLAB)
    await expect(colab.getByText(`Olá, Carlos`)).toBeVisible()
    await expect(colab.getByRole('region', { name: 'Minhas obras' }).getByText('Quando você for incluído na equipe de uma obra')).toBeVisible()
    const menu = colab.getByRole('navigation', { name: 'Menu principal' })
    await expect(menu.getByRole('link', { name: 'Clientes' })).toHaveCount(0)
    await expect(menu.getByRole('link', { name: 'Usuários e permissões' })).toHaveCount(0)
    await expect(menu.getByRole('link', { name: 'Dashboard' })).toHaveCount(0)
    await colab.goto('/clientes')
    await expect(colab.getByText('Acesso não permitido')).toBeVisible()

    // admin vincula o colaborador à obra 1
    await admin.reload()
    await admin.goto('/obras')
    await admin.getByRole('link', { name: 'Ampliação do galpão de envase' }).click()
    await admin.getByRole('tab', { name: 'Equipe' }).click()
    await admin.getByRole('combobox', { name: 'Pessoa' }).selectOption({ label: 'Carlos Colaborador — Montador' })
    await admin.getByRole('button', { name: 'Adicionar' }).click()
    await expect(admin.getByText('Carlos Colaborador').first()).toBeVisible()

    await colab.goto('/')
    await colab.getByRole('button', { name: /Status de sincronização/ }).click()
    await colab.getByRole('button', { name: 'Sincronizar agora' }).click()
    await colab.keyboard.press('Escape')
    await expect(colab.getByText('Ampliação do galpão de envase')).toBeVisible({ timeout: 20_000 })
    await expect(colab.getByText('Montagem de transportadores (offline)')).toHaveCount(0)
    await colab.getByText('Ampliação do galpão de envase').click()
    await expect(colab.getByRole('button', { name: 'Editar' })).toHaveCount(0)
    await expect(colab.getByText('Valor contratado')).toHaveCount(0)
    await colab.screenshot({ path: `${SHOTS}/08-colaborador-obra.png` })

    // tentativa direta pela API com o token do colaborador: valores protegidos no servidor
    const token = await colab.evaluate(() => {
      const k = Object.keys(localStorage).find((x) => x.endsWith('-auth-token'))!
      return JSON.parse(localStorage.getItem(k)!).access_token as string
    })
    const api = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321'
    const anon = process.env.VITE_SUPABASE_ANON_KEY!
    const r = await colab.request.get(`${api}/rest/v1/obra_financeiro?select=*`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } })
    expect(await r.json()).toEqual([])
    const r2 = await colab.request.get(`${api}/rest/v1/clientes?select=*`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } })
    expect(await r2.json()).toEqual([])
    const r3 = await colab.request.delete(`${api}/rest/v1/obras?id=not.is.null`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } })
    expect(r3.status()).toBe(403)
    await ctx.close()
  })

  test('F1-09 arquivamento exige justificativa e sai da lista', async () => {
    await admin.goto('/obras')
    await admin.getByRole('link', { name: 'Montagem de transportadores (offline)' }).click()
    await admin.getByRole('button', { name: 'Arquivar' }).click()
    await admin.getByRole('dialog').getByRole('button', { name: 'Arquivar' }).click()
    await expect(admin.getByText('Informe a justificativa (mínimo 5 caracteres).')).toBeVisible()
    await admin.getByRole('dialog').getByLabel('Justificativa').fill('Cadastro de teste de sincronização')
    await admin.getByRole('dialog').getByRole('button', { name: 'Arquivar' }).click()
    await expect(admin.getByText(/Obra arquivada em/)).toBeVisible()
    await admin.goto('/obras')
    await expect(admin.getByText('1 obra(s)')).toBeVisible()
  })

  test('F1-16 identidade visual: cores, modo escuro e perfis', async () => {
    await admin.goto('/configuracoes')
    await admin.getByRole('tab', { name: 'Identidade visual' }).click()
    await admin.screenshot({ path: `${SHOTS}/09-configuracoes.png` })
    await admin.getByRole('button', { name: 'Usar modo escuro' }).click()
    await admin.goto('/')
    await expect(admin.getByRole('link', { name: /Em andamento: 1/ })).toBeVisible()
    await admin.screenshot({ path: `${SHOTS}/10-dashboard-escuro.png`, fullPage: true })
    await admin.getByRole('button', { name: 'Usar modo claro' }).click()
    await admin.goto('/usuarios')
    await admin.getByRole('tab', { name: 'Perfis e permissões' }).click()
    await expect(admin.getByRole('checkbox', { name: 'Obras e projetos — Visualizar' })).toBeVisible()
    await admin.screenshot({ path: `${SHOTS}/11-permissoes.png` })
  })

  test('F1-17 celular: navegação inferior e cards', async ({ browser }) => {
    const { ctx, page } = await novaSessao(browser, ADMIN, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
    await expect(page.getByRole('navigation', { name: 'Navegação rápida' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Em andamento: 1/ })).toBeVisible()
    await page.screenshot({ path: `${SHOTS}/12-celular-dashboard.png` })
    await page.getByRole('navigation', { name: 'Navegação rápida' }).getByRole('link', { name: 'Obras' }).click()
    await page.screenshot({ path: `${SHOTS}/13-celular-obras.png` })
    await page.getByRole('button', { name: 'Ações rápidas' }).click()
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Nova obra' })).toBeVisible()
    await page.screenshot({ path: `${SHOTS}/14-celular-acoes.png` })
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Abrir menu' }).click()
    await page.screenshot({ path: `${SHOTS}/15-celular-menu.png` })
    await ctx.close()
  })

  test('F1-17 tablet', async ({ browser }) => {
    const { ctx, page } = await novaSessao(browser, ADMIN, { viewport: { width: 820, height: 1180 }, hasTouch: true })
    await expect(page.getByRole('link', { name: /Em andamento: 1/ })).toBeVisible()
    await page.screenshot({ path: `${SHOTS}/16-tablet.png`, fullPage: true })
    await ctx.close()
  })

  test('F1-20 empresa de demonstração separada', async () => {
    await admin.goto('/configuracoes')
    admin.once('dialog', (d) => d.accept())
    await admin.getByRole('tab', { name: 'Demonstração' }).click()
    await admin.getByRole('button', { name: 'Criar empresa de demonstração' }).click()
    await expect(admin.getByText('Empresa de demonstração — dados fictícios')).toBeVisible({ timeout: 20_000 })
    await expect(admin.getByRole('link', { name: /Obras cadastradas: 7/ })).toBeVisible({ timeout: 20_000 })
    await admin.screenshot({ path: `${SHOTS}/17-demonstracao.png`, fullPage: true })
  })
})
