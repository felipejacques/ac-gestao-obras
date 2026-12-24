import { test, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'

// Fase 3A no HTML de teste: EAP, Gantt, dependências, caminho crítico, linha de base, curva S e % da obra.
const ARQ = process.env.HTML_URL ?? 'file://' + resolve('dist-teste/index.html')
const SHOTS = 'e2e-capturas-html'
const ir = (p: Page, rota: string) => p.goto(`${ARQ}#${rota}`)
const pronto = (p: Page) => expect(p.getByText('Preparando o banco de dados de teste')).toHaveCount(0, { timeout: 90_000 })
const main = (p: Page) => p.getByRole('main')
const offline = async (p: Page, off: boolean) => { await p.context().setOffline(off); await p.evaluate((o) => window.dispatchEvent(new Event(o ? 'offline' : 'online')), off) }
const tudoSync = (p: Page) => expect(p.getByRole('button', { name: 'Status de sincronização: Sincronizado' })).toBeVisible({ timeout: 30_000 })
const dlg = (p: Page) => p.getByRole('dialog')

async function item(p: Page, botao: string, nome: string, extra?: () => Promise<void>) {
  await main(p).getByRole('button', { name: botao }).click()
  await dlg(p).getByLabel('Nome').fill(nome)
  if (extra) await extra()
  await dlg(p).getByRole('button', { name: 'Incluir' }).click()
  await expect(dlg(p)).toHaveCount(0)
}
const abrir = (p: Page, nome: string) => main(p).getByRole('button', { name: new RegExp(`^[\\d.]+ ${nome}: abrir$`) }).click()

test('3A: cronograma com EAP, dependências, linha de base e curva S', async ({ page }) => {
  test.setTimeout(300_000)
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
  await page.getByLabel('Nome da obra').fill('Residencial Aurora')
  await page.getByLabel('Cliente').selectOption({ index: 1 })
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText(/OB-\d{4}-0001/)).toBeVisible()
  await tudoSync(page)
  const obraUrl = page.url()

  await page.getByRole('tab', { name: 'Cronograma' }).click()
  await expect(main(page).getByText('Cronograma ainda não montado')).toBeVisible()

  // EAP: grupo, tarefas e marco
  await item(page, 'Novo grupo', 'Fundações')
  await abrir(page, 'Fundações')
  await dlg(page).getByRole('button', { name: 'Incluir tarefa no grupo' }).click()
  await dlg(page).getByLabel('Nome').fill('Escavação')
  await dlg(page).getByLabel('Início').fill('2026-12-14')
  await dlg(page).getByLabel('Duração (dias corridos)').fill('5')
  await expect(dlg(page).getByLabel('Término')).toHaveValue('2026-12-18')
  await dlg(page).getByRole('button', { name: 'Incluir' }).click()
  await item(page, 'Nova tarefa', 'Sapatas', async () => {
    await dlg(page).getByLabel('Dentro do grupo').selectOption({ label: '1 Fundações' })
    await dlg(page).getByLabel('Início').fill('2026-12-15')
    await dlg(page).getByLabel('Término').fill('2026-12-24')
    await dlg(page).getByLabel('Peso no avanço').fill('3')
    await dlg(page).getByRole('button', { name: 'Adicionar predecessora' }).click()
    await dlg(page).getByLabel('Predecessora 1', { exact: true }).selectOption({ label: '1.1 Escavação' })
  })
  await item(page, 'Novo marco', 'Fundação concluída', async () => {
    await dlg(page).getByLabel('Data').fill('2027-01-15')
    await dlg(page).getByRole('button', { name: 'Adicionar predecessora' }).click()
    await dlg(page).getByLabel('Predecessora 1', { exact: true }).selectOption({ label: '1.2 Sapatas' })
  })
  await tudoSync(page)
  await expect(main(page).getByRole('grid', { name: 'Cronograma da obra' }).getByText('Sapatas')).toBeVisible()

  // dependência circular é recusada na tela
  await abrir(page, 'Escavação')
  await dlg(page).getByRole('button', { name: 'Adicionar predecessora' }).click()
  await dlg(page).getByLabel('Predecessora 1', { exact: true }).selectOption({ label: '2 Fundação concluída' })
  await dlg(page).getByRole('button', { name: 'Salvar' }).click()
  await expect(dlg(page).getByText('Dependência circular')).toBeVisible()
  await dlg(page).getByRole('button', { name: 'Cancelar' }).click()

  // aplicar dependências: Sapatas passa a começar depois da escavação; o marco segue
  await main(page).getByRole('button', { name: /Aplicar dependências \(2\)/ }).click()
  await expect(dlg(page).getByText('19/12/2026 – 28/12/2026')).toBeVisible()
  await dlg(page).getByRole('button', { name: /Reprogramar 2 item/ }).click()
  await tudoSync(page)
  await expect(main(page).getByRole('button', { name: /Aplicar dependências/ })).toHaveCount(0)
  await expect(main(page).getByText('29/12/2026').first()).toBeVisible() // término previsto = marco

  // avanço físico e % da obra calculado pelo cronograma (1×100 + 3×50 + 1×0) / 5 = 50
  await abrir(page, 'Escavação')
  await dlg(page).getByRole('slider').fill('100')
  await dlg(page).getByRole('button', { name: 'Salvar' }).click()
  await abrir(page, 'Sapatas')
  await dlg(page).getByRole('slider').fill('50')
  await dlg(page).getByRole('button', { name: 'Salvar' }).click()
  await tudoSync(page)
  await expect(main(page).getByText('Avanço realizado').locator('..').getByText('50,0%')).toBeVisible()

  // linha de base e curva S
  await main(page).getByRole('button', { name: 'Salvar linha de base' }).click()
  await dlg(page).getByLabel('Descrição').fill('Cronograma contratual')
  await dlg(page).getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(main(page).getByText('Linha de base salva.')).toBeVisible()
  await tudoSync(page)
  await expect(main(page).getByText('Linha de base: 29/12/2026')).toBeVisible({ timeout: 20_000 })
  await page.setViewportSize({ width: 1366, height: 860 })
  await page.screenshot({ path: `${SHOTS}/50-gantt.png` })
  await main(page).getByRole('button', { name: 'Curva S' }).click()
  await expect(main(page).getByText('Curva S: avanço físico acumulado (%)')).toBeVisible()
  await page.screenshot({ path: `${SHOTS}/51-curva-s.png` })
  await main(page).getByRole('button', { name: 'Tabela' }).click()
  await expect(main(page).getByRole('columnheader', { name: 'Linha de base' })).toBeVisible()

  // offline: atualiza avanço e envia depois
  await main(page).getByRole('button', { name: 'Gantt' }).click()
  await offline(page, true)
  await abrir(page, 'Sapatas')
  await dlg(page).getByRole('slider').fill('100')
  await dlg(page).getByRole('button', { name: 'Salvar' }).click()
  await expect(main(page).getByText('1 item(ns) aguardando envio ao servidor.')).toBeVisible()
  await offline(page, false)
  await page.getByRole('button', { name: /Status de sincronização/ }).click()
  await dlg(page).getByRole('button', { name: 'Sincronizar agora' }).click()
  await page.keyboard.press('Escape')
  await tudoSync(page)
  await expect(main(page).getByText('Avanço realizado').locator('..').getByText('80,0%')).toBeVisible()

  // percentual da obra protegido no formulário
  await ir(page, `/obras/${obraUrl.match(/#\/obras\/([^/?#]+)/)![1]}/editar`)
  await expect(page.getByLabel('Percentual de conclusão (%)')).toBeDisabled()
  await expect(page.getByLabel('Percentual de conclusão (%)')).toHaveValue('80')

  // resumo de todas as obras e celular
  await ir(page, '/planejamento')
  await expect(main(page).getByRole('cell', { name: '80,0%' })).toBeVisible()
  await ir(page, '/planejamento')
  await main(page).getByRole('combobox', { name: 'Obra' }).selectOption({ label: 'Residencial Aurora' })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(main(page).getByRole('grid', { name: 'Cronograma da obra' })).toBeVisible()
  await page.screenshot({ path: `${SHOTS}/52-gantt-celular.png` })
  expect(erros).toEqual([])
})
