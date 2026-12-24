import { test, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'

// Fase 5A no HTML de teste: notificações geradas pelo servidor, sino com contador e retorno ao autor.
const ARQ = process.env.HTML_URL ?? 'file://' + resolve('dist-teste/index.html')
const SHOTS = 'e2e-capturas-html'
const ADMIN = { email: 'ana@exemplo.com', senha: 'SenhaForte123', nome: 'Ana Administradora' }
const CLI = { email: 'marta@cliente.com', senha: 'SenhaForte123', nome: 'Marta Cliente' }
const ir = (p: Page, rota: string) => p.goto(`${ARQ}#${rota}`)
const pronto = (p: Page) => expect(p.getByText('Preparando o banco de dados de teste')).toHaveCount(0, { timeout: 90_000 })
const main = (p: Page) => p.getByRole('main')
const dlg = (p: Page) => p.getByRole('dialog')
const tudoSync = (p: Page) => expect(p.getByRole('button', { name: 'Status de sincronização: Sincronizado' })).toBeVisible({ timeout: 30_000 })
const menu = (p: Page, nome: string) => p.getByRole('navigation').getByRole('link', { name: nome, exact: true }).click()

async function criarConta(p: Page, u: typeof ADMIN) {
  await ir(p, '/cadastro'); await pronto(p)
  await p.getByLabel('Nome completo').fill(u.nome)
  await p.getByRole('textbox', { name: /^E-mail/ }).fill(u.email)
  await p.getByRole('textbox', { name: 'Senha', exact: true }).fill(u.senha)
  await p.getByLabel('Confirme a senha').fill(u.senha)
  await p.getByRole('checkbox').check()
  await p.getByRole('button', { name: 'Criar conta' }).click()
}
async function entrar(p: Page, u: typeof ADMIN) {
  await ir(p, '/entrar'); await pronto(p)
  await p.getByRole('textbox', { name: /^E-mail/ }).fill(u.email)
  await p.getByLabel('Senha').fill(u.senha)
  await p.getByRole('button', { name: 'Entrar' }).click()
}
async function sair(p: Page) {
  await p.evaluate(async () => { localStorage.removeItem(Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))!) })
  await ir(p, '/entrar'); await p.reload(); await pronto(p)
}

test('5A: notificações de aprovação para o cliente e retorno ao autor', async ({ page }) => {
  test.setTimeout(300_000)
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(e.message))
  await criarConta(page, ADMIN)
  await page.getByLabel('Razão social').fill('Araújo & Cézar Construções Ltda')
  await page.getByLabel('CNPJ').fill('11.444.777/0001-61')
  await page.getByRole('button', { name: 'Criar empresa' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await ir(page, '/clientes/novo')
  await page.getByLabel('CNPJ').fill('04.252.011/0001-10')
  await page.getByLabel('Razão social').fill('Indústria Exemplo S.A.')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(main(page).getByText('Sincronizado')).toBeVisible()
  await ir(page, '/obras/nova')
  await page.getByLabel('Nome da obra').fill('Residencial Aurora')
  await page.getByLabel('Cliente').selectOption({ index: 1 })
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText(/OB-\d{4}-\d{4}/)).toBeVisible()
  await tudoSync(page)
  await ir(page, '/usuarios')
  await page.getByRole('tab', { name: 'Convites' }).click()
  await page.getByRole('button', { name: 'Convidar usuário' }).click()
  await dlg(page).getByLabel('Nome').fill(CLI.nome)
  await dlg(page).getByLabel('E-mail').fill(CLI.email)
  await dlg(page).getByLabel('Perfil').selectOption({ label: 'Cliente' })
  await dlg(page).getByRole('combobox', { name: 'Cliente', exact: true }).selectOption({ index: 1 })
  await dlg(page).getByRole('button', { name: 'Registrar convite' }).click()
  await expect(page.getByText(/Convite registrado/)).toBeVisible()
  await sair(page)
  await criarConta(page, CLI)
  await expect(page.getByText('Olá, Marta')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('link', { name: 'Notificações', exact: true })).toBeVisible()
  await sair(page)

  // Admin envia a medição
  await entrar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({ timeout: 30_000 })
  await menu(page, 'Medições')
  await main(page).getByRole('tab', { name: /Planilha contratual/ }).click()
  await main(page).getByRole('button', { name: 'Colar do Excel' }).click()
  await dlg(page).getByLabel('Linhas copiadas').fill('1.1\tAlvenaria de vedação\tm²\t1.000\t85,50')
  await dlg(page).getByRole('button', { name: 'Importar 1 item(ns)' }).click()
  await tudoSync(page)
  await main(page).getByRole('tab', { name: /Medições/ }).click()
  await main(page).getByRole('button', { name: 'Nova medição' }).click()
  await dlg(page).getByLabel('Início do período').fill('2026-11-01')
  await dlg(page).getByLabel('Fim do período').fill('2026-11-30')
  await dlg(page).getByRole('button', { name: 'Criar rascunho' }).click()
  await dlg(page).getByLabel(/Quantidade do período: 1.1/).fill('400')
  await dlg(page).getByRole('button', { name: 'Enviar para aprovação' }).click()
  await tudoSync(page)
  await dlg(page).getByRole('button', { name: 'Fechar' }).click()
  // quem enviou não é notificado
  await expect(page.getByRole('link', { name: 'Notificações', exact: true })).toBeVisible()
  await sair(page)

  // Cliente vê o sino com 1 e abre a medição pela notificação
  await entrar(page, CLI)
  const sino = page.getByRole('link', { name: 'Notificações: 1 não lida' })
  await expect(sino).toBeVisible({ timeout: 30_000 })
  await sino.click()
  await expect(main(page).getByRole('heading', { name: 'Notificações' })).toBeVisible()
  await expect(main(page).getByText('Medição nº 1 aguardando aprovação')).toBeVisible()
  await expect(main(page).getByText('Residencial Aurora')).toBeVisible()
  await page.screenshot({ path: `${SHOTS}/97-notificacoes.png`, fullPage: true })
  await main(page).getByText('Medição nº 1 aguardando aprovação').click()
  await expect(page).toHaveURL(/#\/medicoes/)
  await expect(page.getByRole('link', { name: 'Notificações', exact: true })).toBeVisible()
  await main(page).getByText(/Medição 1 ·/).click()
  await dlg(page).getByRole('button', { name: 'Aprovar medição' }).click()
  await expect(dlg(page).getByText('Aprovada', { exact: true })).toBeVisible()
  await tudoSync(page)
  await dlg(page).getByRole('button', { name: 'Fechar' }).click()
  await sair(page)

  // Autor recebe o retorno
  await entrar(page, ADMIN)
  await expect(page.getByRole('link', { name: 'Notificações: 1 não lida' })).toBeVisible({ timeout: 30_000 })
  await ir(page, '/notificacoes')
  await expect(main(page).getByText('Medição nº 1 aprovada')).toBeVisible()
  await main(page).getByRole('button', { name: 'Marcar todas como lidas' }).click()
  await expect(main(page).getByText('Tudo lido')).toBeVisible()
  await tudoSync(page)
  await expect(page.getByRole('link', { name: 'Notificações', exact: true })).toBeVisible()
  expect(erros).toEqual([])
})
