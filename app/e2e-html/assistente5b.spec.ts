import { test, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'

// Fase 5B no HTML de teste: assistente da obra (pontos de atenção e resumo semanal sem dados inventados).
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

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

test('5B: assistente aponta inconsistências reais e consolida a semana', async ({ page }) => {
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
  const inicio = new Date(); inicio.setDate(inicio.getDate() - 14)
  await ir(page, '/obras/nova')
  await page.getByLabel('Nome da obra').fill('Residencial Aurora')
  await page.getByLabel('Cliente').selectOption({ index: 1 })
  await page.getByLabel('Status', { exact: true }).selectOption('em_andamento')
  await page.getByLabel('Início real').fill(iso(inicio))
  await page.getByLabel('Percentual de conclusão (%)').fill('10')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText(/OB-\d{4}-\d{4}/)).toBeVisible()
  await tudoSync(page)

  // Medição de 40% do contrato com avanço físico de 10%
  await menu(page, 'Medições')
  await main(page).getByRole('tab', { name: /Planilha contratual/ }).click()
  await main(page).getByRole('button', { name: 'Colar do Excel' }).click()
  await dlg(page).getByLabel('Linhas copiadas').fill('1.1\tAlvenaria de vedação\tm²\t1.000\t85,50')
  await dlg(page).getByRole('button', { name: 'Importar 1 item(ns)' }).click()
  await tudoSync(page)
  await main(page).getByRole('tab', { name: /Medições/ }).click()
  await main(page).getByRole('button', { name: 'Nova medição' }).click()
  const fimPeriodo = new Date(); fimPeriodo.setDate(fimPeriodo.getDate() - 1)
  await dlg(page).getByLabel('Início do período').fill(iso(inicio))
  await dlg(page).getByLabel('Fim do período').fill(iso(fimPeriodo))
  await dlg(page).getByRole('button', { name: 'Criar rascunho' }).click()
  await dlg(page).getByLabel(/Quantidade do período: 1.1/).fill('400')
  await dlg(page).getByRole('button', { name: 'Enviar para aprovação' }).click()
  await tudoSync(page)
  await dlg(page).getByRole('button', { name: 'Fechar' }).click()

  await menu(page, 'Assistente da obra')
  const pontos = main(page).getByRole('list', { name: 'Pontos de atenção' })
  await expect(pontos.getByText(/dia\(s\) útil\(eis\) sem diário nos últimos 30 dias/)).toBeVisible()
  await expect(pontos.getByText('Medição financeira à frente do avanço físico (40% × 10%)')).toBeVisible()
  await expect(main(page).getByLabel('Texto do resumo')).toContainText('Nenhum diário de obra registrado no período.')
  await page.screenshot({ path: `${SHOTS}/98-assistente.png`, fullPage: true })
  const dl = page.waitForEvent('download')
  await main(page).getByRole('button', { name: 'Baixar PDF' }).click()
  expect((await dl).suggestedFilename()).toMatch(/^resumo-semanal-OB-\d{4}-\d{4}-\d{4}-\d{2}-\d{2}\.pdf$/)
  // o link do ponto leva ao registro de origem
  await pontos.getByRole('listitem').filter({ hasText: 'Medição financeira' }).getByRole('link', { name: 'Abrir' }).click()
  await expect(page).toHaveURL(/#\/medicoes/)
  expect(erros).toEqual([])
})
