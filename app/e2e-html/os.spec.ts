import { test, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'

// Fluxo das ordens de serviço (Fase 2B) no HTML de teste.
const ARQ = process.env.HTML_URL ?? 'file://' + resolve('dist-teste/index.html')
const SHOTS = 'e2e-capturas-html'
const ir = (p: Page, rota: string) => p.goto(`${ARQ}#${rota}`)
const pronto = (p: Page) => expect(p.getByText('Preparando o banco de dados de teste')).toHaveCount(0, { timeout: 90_000 })
const main = (p: Page) => p.getByRole('main')
const offline = async (p: Page, off: boolean) => { await p.context().setOffline(off); await p.evaluate((o) => window.dispatchEvent(new Event(o ? 'offline' : 'online')), off) }

async function acao(p: Page, nome: string, motivo?: string) {
  await p.getByRole('button', { name: nome, exact: true }).click()
  const dlg = p.getByRole('dialog')
  if (motivo) await dlg.getByLabel('Motivo').fill(motivo)
  await dlg.getByRole('button', { name: 'Confirmar' }).click()
  await expect(dlg).toBeHidden()
}

test('OS: abertura, execução offline (iniciar/pausar/retomar/finalizar), assinatura, aprovação, PDF e importação no RDO', async ({ page }) => {
  test.setTimeout(240_000)
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(e.message))

  await ir(page, '/cadastro'); await pronto(page)
  await page.getByLabel('Nome completo').fill('Ana Administradora')
  await page.getByRole('textbox', { name: /^E-mail/ }).fill('ana@exemplo.com')
  await page.getByRole('textbox', { name: 'Senha', exact: true }).fill('SenhaForte123')
  await page.getByLabel('Confirme a senha').fill('SenhaForte123')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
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
  await page.getByLabel('Nome da obra').fill('Galpão de envase')
  await page.getByLabel('Cliente').selectOption({ index: 1 })
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText(/OB-\d{4}-0001/)).toBeVisible()
  await expect(main(page).getByText('Sincronizado')).toBeVisible()

  // abrir OS pela aba da obra
  await page.getByRole('tab', { name: 'Ordens de serviço' }).click()
  await page.getByRole('button', { name: 'Nova OS' }).click()
  await page.getByLabel('Serviço a executar').fill('Instalar quadro de distribuição')
  await page.getByLabel('Prioridade').selectOption('alta')
  await page.getByLabel('Local na obra').fill('Bloco B, térreo')
  await page.getByLabel('Responsável').selectOption({ index: 1 })
  await page.getByRole('button', { name: 'Adicionar item' }).click()
  await page.getByLabel('Item 1 do checklist').fill('Fixar quadro')
  await page.getByRole('button', { name: 'Adicionar item' }).click()
  await page.getByLabel('Item 2 do checklist').fill('Testar disjuntores')
  await page.getByRole('button', { name: 'Abrir OS' }).click()
  await expect(page.getByText('OS nº 001', { exact: true })).toBeVisible({ timeout: 20_000 })
  await expect(main(page).getByText('Sincronizado').first()).toBeVisible()

  // execução sem internet
  await offline(page, true)
  await acao(page, 'Iniciar execução')
  await expect(main(page).getByText('Em execução').first()).toBeVisible()
  await page.getByRole('button', { name: 'Fixar quadro' }).click()
  await expect(page.getByRole('heading', { name: 'Checklist (1/2)' })).toBeVisible()
  await acao(page, 'Pausar', 'Aguardando material')
  await acao(page, 'Retomar execução')
  await page.getByLabel('Selecionar fotos').setInputFiles(resolve('public/brand/logo-completo.png'))
  await expect(page.getByRole('heading', { name: 'Fotos (1)' })).toBeVisible()
  // finalizar exige relato e pendências (checklist incompleto)
  await page.getByRole('button', { name: 'Finalizar', exact: true }).click()
  await expect(page.getByText(/Descreva o que foi executado/).first()).toBeVisible()
  await page.getByLabel('O que foi executado').fill('Quadro fixado e energizado.')
  await page.getByLabel('Pendências').fill('Teste dos disjuntores fica para amanhã.')
  await page.getByRole('button', { name: 'Adicionar material' }).click()
  await page.getByLabel('Material 1').fill('Disjuntor 20 A')
  await page.getByLabel('Quantidade 1').fill('4')
  await page.getByRole('button', { name: 'Salvar registro' }).click()
  await acao(page, 'Finalizar')
  await expect(main(page).getByText('Finalizada').first()).toBeVisible()
  await expect(main(page).getByText('Aguardando sincronização').first()).toBeVisible()
  await expect(page.getByText('(aguardando sincronização)')).toHaveCount(4)

  await offline(page, false)
  await expect(main(page).getByText('Sincronizado').first()).toBeVisible({ timeout: 40_000 })
  await expect(page.getByText('(aguardando sincronização)')).toHaveCount(0)
  await expect(page.getByText(/Retomada ·/)).toBeVisible()
  await expect(page.getByText('Aguardando material')).toBeVisible()
  await expect(page.getByText(/Finalizada · .* · Ana Administradora/)).toBeVisible()
  await expect(page.getByText('Disjuntor 20 A: 4 un')).toBeVisible()
  await page.screenshot({ path: `${SHOTS}/20-os-finalizada.png`, fullPage: true })

  // aprovação exige assinatura
  await expect(page.getByRole('button', { name: 'Aprovar', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Assinar' }).click()
  const dlg = page.getByRole('dialog')
  const c = dlg.getByRole('img', { name: 'Área de assinatura' })
  const b = (await c.boundingBox())!
  await page.mouse.move(b.x + 30, b.y + 80); await page.mouse.down()
  for (let i = 1; i <= 15; i++) await page.mouse.move(b.x + 30 + i * 15, b.y + 80 - 30 * Math.sin(i / 2))
  await page.mouse.up()
  await dlg.getByRole('checkbox').check()
  await dlg.getByRole('button', { name: 'Confirmar assinatura' }).click()
  await expect(page.getByText(/SHA-256: [0-9a-f]{64}/)).toBeVisible({ timeout: 20_000 })
  await acao(page, 'Aprovar')
  await expect(main(page).getByText('Aprovada').first()).toBeVisible()
  await expect(main(page).getByText('Sincronizado').first()).toBeVisible({ timeout: 20_000 })

  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'PDF' }).click()
  const arq = await dl
  expect(arq.suggestedFilename()).toMatch(/^OS-OB-\d{4}-0001-n1\.pdf$/)
  const fs = await import('node:fs')
  const bytes = fs.readFileSync(await arq.path())
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
  fs.copyFileSync(await arq.path(), `${SHOTS}/os-exemplo.pdf`)

  // importar no RDO do dia
  await ir(page, '/rdos/novo')
  await page.getByLabel('Obra').selectOption({ index: 1 })
  await page.getByRole('tab', { name: 'Atividades' }).click()
  await page.getByRole('button', { name: 'Importar OS do dia (1)' }).click()
  await expect(page.getByLabel('Atividade 1')).toHaveValue('OS nº 001 — Instalar quadro de distribuição: Quadro fixado e energizado.')
  await expect(page.getByRole('button', { name: 'Importar OS do dia (0)' })).toBeDisabled()

  // lista no celular
  await ir(page, '/os?status=todas')
  await expect(page.getByRole('link', { name: /OS nº 001/ })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: `${SHOTS}/21-os-lista-celular.png`, fullPage: true })
  expect(erros).toEqual([])
})
