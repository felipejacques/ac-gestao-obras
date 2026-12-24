import { test, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'

// Fluxo completo do RDO (Fase 2A) no HTML de teste, com o banco local e as migrações reais.
const ARQ = process.env.HTML_URL ?? 'file://' + resolve('dist-teste/index.html')
const SHOTS = 'e2e-capturas-html'
const ir = (p: Page, rota: string) => p.goto(`${ARQ}#${rota}`)
const pronto = (p: Page) => expect(p.getByText('Preparando o banco de dados de teste')).toHaveCount(0, { timeout: 90_000 })
const main = (p: Page) => p.getByRole('main')

function hojeSP() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
}

async function assinar(p: Page) {
  const dlg = p.getByRole('dialog')
  const c = dlg.getByRole('img', { name: 'Área de assinatura' })
  const b = (await c.boundingBox())!
  await p.mouse.move(b.x + 30, b.y + b.height * 0.6); await p.mouse.down()
  for (let i = 1; i <= 20; i++) await p.mouse.move(b.x + 30 + i * 12, b.y + b.height * (0.6 - 0.25 * Math.sin(i / 3)))
  await p.mouse.up()
  await dlg.getByRole('checkbox').check()
  await dlg.getByRole('button', { name: 'Confirmar assinatura' }).click()
}

test('RDO: criação, clima, fotos, fluxo de aprovação, assinatura, PDF, revisão e offline', async ({ page }) => {
  test.setTimeout(240_000)
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(e.message))
  // clima: resposta no formato da Open-Meteo (o serviço real não é acessado no teste)
  let consultasClima = 0
  await page.route(/api\.open-meteo\.com/, async (rota) => {
    consultasClima++
    const dia = new URL(rota.request().url()).searchParams.get('start_date')!
    const time = Array.from({ length: 24 }, (_, h) => `${dia}T${String(h).padStart(2, '0')}:00`)
    await rota.fulfill({ json: { hourly: { time, weather_code: time.map((_, h) => (h >= 13 && h < 16 ? 63 : h < 12 ? 1 : 3)), temperature_2m: time.map((_, h) => 19 + h / 3), precipitation: time.map((_, h) => (h >= 13 && h < 16 ? 4 : 0)) } } })
  })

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
  await page.getByLabel('Latitude').fill('-23.55052')
  await page.getByLabel('Longitude').fill('-46.633308')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText(/OB-\d{4}-0001/)).toBeVisible()
  await expect(main(page).getByText('Sincronizado')).toBeVisible()

  // novo RDO pela aba da obra
  await page.getByRole('tab', { name: 'Diário (RDO)' }).click()
  await expect(page.getByText('Nenhum RDO encontrado')).toBeVisible()
  await page.getByRole('button', { name: 'Novo RDO' }).click()
  await expect(page.getByRole('heading', { name: 'Novo RDO' })).toBeVisible()
  await page.getByRole('button', { name: 'Buscar clima' }).click()
  await expect(page.getByText(/Clima preenchido com dados da Open-Meteo/)).toBeVisible()
  expect(consultasClima).toBe(1)
  await expect(page.getByLabel('Tempo — Tarde')).toHaveValue('chuvoso')
  await expect(page.getByLabel('Tempo — Manhã')).toHaveValue('ensolarado')
  await page.getByRole('radiogroup', { name: 'Condição de trabalho — Tarde' }).getByLabel('Impraticável').check()
  await page.getByRole('radiogroup', { name: 'Condição de trabalho — Manhã' }).getByLabel('Praticável', { exact: true }).check()

  await page.getByRole('tab', { name: 'Mão de obra' }).click()
  await page.getByRole('button', { name: 'Adicionar função' }).click()
  await page.getByLabel('Função 1').fill('Pedreiro')
  await page.getByLabel('Qtd.').first().fill('4')
  await page.getByRole('button', { name: 'Adicionar função' }).click()
  await page.getByLabel('Função 2').fill('Servente')
  await page.getByLabel('Qtd.').nth(1).fill('2')
  await expect(page.getByText('6 pessoas · 54 homem-hora')).toBeVisible()

  await page.getByRole('tab', { name: 'Atividades' }).click()
  await page.getByRole('button', { name: 'Adicionar atividade' }).click()
  await page.getByLabel('Atividade 1').fill('Alvenaria de vedação — eixo A')
  await page.getByRole('tab', { name: 'Ocorrências' }).click()
  await page.getByRole('button', { name: 'Adicionar ocorrência' }).click()
  await page.getByLabel('Ocorrência 1').fill('Chuva forte à tarde paralisou a concretagem')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()

  // detalhe: número gerado pelo servidor
  await expect(page.getByRole('heading', { name: /RDO nº 001/ })).toBeVisible({ timeout: 20_000 })
  await expect(main(page).getByText('Sincronizado').first()).toBeVisible()
  await expect(page.getByText('6 · 54 HH')).toBeVisible()

  // foto
  await page.getByLabel('Selecionar fotos').setInputFiles(resolve('public/brand/logo-completo.png'))
  await expect(page.getByRole('heading', { name: 'Fotos (1)' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Abrir foto/ }).locator('img')).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: /Abrir foto/ }).click()
  await page.getByRole('dialog').getByLabel('Legenda').fill('Fachada norte após a chuva')
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar legenda' }).click()
  await expect(page.getByText('Fachada norte após a chuva')).toBeVisible()
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${SHOTS}/10-rdo-detalhe.png`, fullPage: true })

  // RDO duplicado na mesma data é recusado
  await ir(page, '/rdos/novo')
  await page.getByLabel('Obra').selectOption({ label: 'Galpão de envase (OB-' + new Date().getFullYear() + '-0001)' }).catch(async () => page.getByLabel('Obra').selectOption({ index: 1 }))
  await expect(page.getByText('Já existe um RDO desta obra nesta data.')).toBeVisible()
  await page.goBack()

  // fluxo: revisão → assinatura → cliente → aprovado
  await ir(page, '/rdos')
  await page.getByRole('link', { name: /RDO nº 001/ }).click()
  await page.getByRole('button', { name: 'Enviar para revisão' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click()
  await expect(main(page).getByText('Aguardando revisão').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Revisado: liberar para assinatura' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click()
  await expect(main(page).getByText('Aguardando assinatura').first()).toBeVisible()
  await expect(main(page).getByText('Sincronizado').first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Enviar para aprovação do cliente' })).toHaveCount(0) // sem assinatura
  await page.getByRole('button', { name: 'Assinar' }).click()
  await assinar(page)
  await expect(page.getByText(/SHA-256: [0-9a-f]{64}/)).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Assinar' })).toHaveCount(0) // não assina duas vezes
  await page.getByRole('button', { name: 'Enviar para aprovação do cliente' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click()
  await expect(main(page).getByText('Aguardando aprovação do cliente').first()).toBeVisible()
  await page.getByRole('button', { name: 'Aprovar', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click()
  await expect(main(page).getByText('Aprovado', { exact: true }).first()).toBeVisible()
  await expect(main(page).getByText('Sincronizado').first()).toBeVisible({ timeout: 20_000 })
  await page.screenshot({ path: `${SHOTS}/11-rdo-aprovado.png`, fullPage: true })

  // PDF
  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'PDF' }).click()
  const arq = await dl
  expect(arq.suggestedFilename()).toMatch(/^RDO-OB-\d{4}-0001-\d{4}-\d{2}-\d{2}-n1\.pdf$/)
  const caminho = await arq.path()
  const fs = await import('node:fs')
  const bytes = fs.readFileSync(caminho)
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
  expect(bytes.length).toBeGreaterThan(20_000) // logo, foto e assinatura embutidas
  fs.copyFileSync(caminho, `${SHOTS}/rdo-exemplo.pdf`)

  // nova revisão: preserva a aprovada e copia as fotos
  await page.getByRole('button', { name: 'Gerar nova revisão' }).click()
  await page.getByRole('dialog').getByLabel('Motivo da revisão').fill('Corrigir quantidade de serventes')
  await page.getByRole('dialog').getByRole('button', { name: 'Gerar revisão' }).click()
  await expect(page.getByRole('heading', { name: /RDO nº 001 — revisão 1/ })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Revisão 1. Motivo: Corrigir quantidade de serventes')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Fotos (1)' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('heading', { name: 'Assinaturas (0)' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Revisão 0' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Editar' })).toBeVisible()

  // offline: RDO de outra data fica no aparelho e é enviado depois
  await page.context().setOffline(true)
  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  const ontem = new Date(Date.parse(hojeSP()) - 86_400_000).toISOString().slice(0, 10)
  await ir(page, `/rdos/novo?data=${ontem}`)
  await page.getByLabel('Obra').selectOption({ index: 1 })
  await expect(page.getByText('Sem internet: preencha o clima manualmente.')).toBeVisible()
  await page.getByLabel('Tempo — Manhã').selectOption('nublado')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByRole('heading', { name: /número gerado ao sincronizar/ })).toBeVisible()
  await expect(main(page).getByText('Aguardando sincronização').first()).toBeVisible()
  await page.context().setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByRole('heading', { name: /RDO nº 002/ })).toBeVisible({ timeout: 40_000 })

  await ir(page, '/rdos')
  await expect(page.getByRole('link', { name: /RDO nº/ })).toHaveCount(2)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: `${SHOTS}/12-rdo-lista-celular.png`, fullPage: true })
  expect(erros).toEqual([])
})
