import { test, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'

const ARQ = process.env.HTML_URL ?? 'file://' + resolve('dist-teste/index.html')
const ADMIN = { email: 'ana@exemplo.com', senha: 'SenhaForte123', nome: 'Ana Administradora' }
const COLAB = { email: 'carlos@exemplo.com', senha: 'SenhaForte123', nome: 'Carlos Colaborador' }
const SHOTS = 'e2e-capturas-html'
const ir = (p: Page, rota: string) => p.goto(`${ARQ}#${rota}`)

async function pronto(p: Page) {
  await expect(p.getByText('Preparando o banco de dados de teste')).toHaveCount(0, { timeout: 90_000 })
}
async function criarConta(p: Page, u: typeof ADMIN) {
  await ir(p, '/cadastro'); await pronto(p)
  await p.getByLabel('Nome completo').fill(u.nome)
  await p.getByRole('textbox', { name: /^E-mail/ }).fill(u.email)
  await p.getByRole('textbox', { name: 'Senha', exact: true }).fill(u.senha)
  await p.getByLabel('Confirme a senha').fill(u.senha)
  await p.getByRole('checkbox').check()
  await p.getByRole('button', { name: 'Criar conta' }).click()
}
async function sair(p: Page) {
  await p.evaluate(async () => { localStorage.removeItem(Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))!) })
  await ir(p, '/entrar'); await p.reload(); await pronto(p)
}
async function entrar(p: Page, u: typeof ADMIN) {
  await ir(p, '/entrar'); await pronto(p)
  await p.getByRole('textbox', { name: /^E-mail/ }).fill(u.email)
  await p.getByLabel('Senha').fill(u.senha)
  await p.getByRole('button', { name: 'Entrar' }).click()
}

test('HTML de teste: fluxo completo da Fase 1 com banco local', async ({ page }) => {
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(e.message))
  page.on('console', (m) => { if (/error|warn/i.test(m.type())) console.log('console:', m.text().slice(0, 300), m.location().url.slice(0, 120)) })
  const t0 = Date.now()
  await ir(page, '/entrar'); await pronto(page)
  if (process.env.DEPURAR) { await page.evaluate(() => localStorage.setItem('depurar-local', '1')); page.on('console', (m) => { if (m.text().startsWith('[local]')) console.log(m.text()) }) }
  console.log('primeira carga (s):', (Date.now() - t0) / 1000)
  await expect(page.getByRole('button', { name: 'Modo de teste local' })).toBeVisible()
  await page.screenshot({ path: `${SHOTS}/01-login.png` })

  // conta + empresa
  await criarConta(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Primeiro acesso' })).toBeVisible()
  await page.getByLabel('Razão social').fill('Araújo & Cézar Construções Ltda')
  await page.getByLabel('Nome fantasia').fill('Araújo & Cézar')
  await page.getByLabel('CNPJ').fill('11.444.777/0001-61')
  await page.getByRole('button', { name: 'Criar empresa' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()

  // cliente
  await ir(page, '/clientes')
  await page.getByRole('button', { name: 'Novo cliente' }).click()
  await page.getByLabel('CNPJ').fill('04.252.011/0001-10')
  await page.getByLabel('Razão social').fill('Indústria Exemplo S.A.')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText(/CL-\d{4}-0001/)).toBeVisible()
  await expect(page.getByRole('main').getByText('Sincronizado')).toBeVisible()

  // obra
  await ir(page, '/obras/nova')
  await page.getByLabel('Nome da obra').fill('Ampliação do galpão de envase')
  await page.getByLabel('Cliente').selectOption({ index: 1 })
  await page.getByLabel('Status', { exact: true }).selectOption('em_andamento')
  await page.getByLabel('Início previsto').fill('2026-10-01')
  await page.getByLabel('Início real').fill('2026-10-05')
  await page.getByLabel('Conclusão prevista').fill('2027-03-30')
  await page.getByLabel('Percentual de conclusão (%)').fill('35')
  await page.getByLabel('Tipo de serviço').selectOption({ label: 'Construção civil' })
  await page.getByLabel('Valor contratado (R$)').fill('1.850.000,00')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText(/OB-\d{4}-0001/)).toBeVisible()
  await expect(page.getByRole('main').getByText('Sincronizado')).toBeVisible()
  await page.getByRole('tab', { name: 'Histórico' }).click()
  await expect(page.getByText('Criação · Obra')).toBeVisible()

  // dashboard
  await ir(page, '/')
  await expect(page.getByRole('link', { name: /Em andamento: 1/ })).toBeVisible()
  await page.screenshot({ path: `${SHOTS}/02-dashboard.png`, fullPage: true })

  // offline
  await ir(page, '/obras')
  await page.context().setOffline(true)
  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  await page.getByRole('button', { name: 'Nova obra' }).click()
  await page.getByLabel('Nome da obra').fill('Obra criada sem internet')
  await page.getByLabel('Cliente').selectOption({ index: 1 })
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText('Aguardando sincronização')).toBeVisible()
  await page.context().setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByRole('main').getByText('Sincronizado')).toBeVisible({ timeout: 40_000 })
  await expect(page.getByText(/OB-\d{4}-0002/)).toBeVisible()

  // logo
  await ir(page, '/configuracoes')
  await page.getByRole('tab', { name: 'Identidade visual' }).click()
  await page.locator('input[type=file]').setInputFiles(resolve('public/brand/icone-192.png'))
  await expect(page.getByText(/salv/i).first()).toBeVisible()

  // convite e colaborador
  await ir(page, '/usuarios')
  await page.getByRole('tab', { name: 'Convites' }).click()
  await page.getByRole('button', { name: 'Convidar usuário' }).click()
  const dlg = page.getByRole('dialog')
  await dlg.getByLabel('Nome').fill(COLAB.nome)
  await dlg.getByLabel('E-mail').fill(COLAB.email)
  await dlg.getByLabel('Perfil').selectOption({ label: 'Colaborador' })
  await dlg.getByRole('button', { name: 'Registrar convite' }).click()
  await expect(page.getByText(/Convite registrado/)).toBeVisible()
  await sair(page)
  await criarConta(page, COLAB)
  await expect(page.getByText('Olá, Carlos')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Clientes' })).toHaveCount(0)
  await sair(page)

  // persistência: recarregar e entrar de novo
  await entrar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Obras cadastradas: 2/ })).toBeVisible()

  // arquivar
  await ir(page, '/obras')
  await page.getByRole('link', { name: 'Obra criada sem internet' }).click()
  await page.getByRole('button', { name: 'Arquivar' }).click()
  await page.getByRole('dialog').getByLabel('Justificativa').fill('Obra cadastrada para teste')
  await page.getByRole('dialog').getByRole('button', { name: 'Arquivar' }).click()
  await expect(page.getByText(/Obra arquivada em/)).toBeVisible()

  // demonstração
  await ir(page, '/configuracoes')
  page.once('dialog', (d) => d.accept())
  await page.getByRole('tab', { name: 'Demonstração' }).click()
  await page.getByRole('button', { name: 'Criar empresa de demonstração' }).click()
  await expect(page.getByRole('link', { name: /Obras cadastradas: 7/ })).toBeVisible({ timeout: 30_000 })
  await page.screenshot({ path: `${SHOTS}/03-demonstracao.png`, fullPage: true })

  // aviso do modo local
  await page.getByRole('button', { name: 'Modo de teste local' }).click()
  await expect(page.getByRole('dialog').getByText('somente neste navegador, neste computador')).toBeVisible()
  await page.screenshot({ path: `${SHOTS}/04-aviso.png` })
  expect(erros).toEqual([])
})

test('segunda aba é bloqueada para não corromper o banco', async ({ context }) => {
  const a = await context.newPage(); await ir(a, '/entrar'); await pronto(a)
  const b = await context.newPage(); await ir(b, '/entrar')
  await expect(b.getByRole('alert').getByText('já está aberto em outra aba').first()).toBeVisible({ timeout: 60_000 })
})
