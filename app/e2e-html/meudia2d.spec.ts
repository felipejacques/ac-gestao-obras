import { test, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'

// Etapa 2D no HTML de teste: portal do colaborador ("Meu dia") e tela de envios pendentes.
const ARQ = process.env.HTML_URL ?? 'file://' + resolve('dist-teste/index.html')
const SHOTS = 'e2e-capturas-html'
const ADMIN = { email: 'ana@exemplo.com', senha: 'SenhaForte123', nome: 'Ana Administradora' }
const COLAB = { email: 'carlos@exemplo.com', senha: 'SenhaForte123', nome: 'Carlos Colaborador' }
const ir = (p: Page, rota: string) => p.goto(`${ARQ}#${rota}`)
const pronto = (p: Page) => expect(p.getByText('Preparando o banco de dados de teste')).toHaveCount(0, { timeout: 90_000 })
const main = (p: Page) => p.getByRole('main')
const offline = async (p: Page, off: boolean) => { await p.context().setOffline(off); await p.evaluate((o) => window.dispatchEvent(new Event(o ? 'offline' : 'online')), off) }
const FOTO = resolve('public/brand/logo-completo.png')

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

test('2D: "Meu dia" do colaborador e envios pendentes com foto feita sem internet', async ({ page }) => {
  test.setTimeout(300_000)
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(e.message))

  // administrador: empresa, obra e convite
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
  await expect(page.getByText(/OB-\d{4}-0001/)).toBeVisible()
  const obraUrl = page.url()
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
  await expect(main(page).getByText('Nenhuma OS em aberto atribuída a você.')).toBeVisible()
  await sair(page)

  // administrador: equipe da obra, OS e atividade para o colaborador
  await entrar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Meu dia' })).toBeVisible()
  await page.goto(obraUrl)
  await page.getByRole('tab', { name: 'Equipe' }).click()
  await page.getByRole('combobox').filter({ hasText: 'Adicionar pessoa à equipe' }).selectOption({ label: COLAB.nome })
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click()
  await expect(main(page).getByText(COLAB.nome)).toBeVisible()
  await page.getByRole('tab', { name: 'Ordens de serviço' }).click()
  await page.getByRole('button', { name: 'Nova OS' }).click()
  await page.getByLabel('Serviço a executar').fill('Instalar quadro de distribuição')
  await page.getByLabel('Prioridade').selectOption('alta')
  await page.getByLabel('Responsável').selectOption({ label: COLAB.nome })
  await page.getByRole('button', { name: 'Abrir OS' }).click()
  await expect(page.getByText('OS nº 001', { exact: true })).toBeVisible({ timeout: 20_000 })
  await expect(main(page).getByText('Sincronizado').first()).toBeVisible()
  await page.goto(obraUrl)
  await page.getByRole('tab', { name: 'Atividades' }).click()
  await page.getByRole('button', { name: 'Nova atividade' }).click()
  await page.getByLabel('Título').fill('Chapisco da fachada')
  await page.getByLabel('Responsável').selectOption({ label: COLAB.nome })
  await page.getByRole('button', { name: 'Criar atividade' }).click()
  await expect(page.getByText('AT-001', { exact: true })).toBeVisible({ timeout: 20_000 })
  await expect(main(page).getByText('Sincronizado').first()).toBeVisible()
  // dashboard: painel de operação de campo
  await ir(page, '/')
  const campo = page.getByRole('region', { name: 'Operação de campo' })
  await expect(campo.getByRole('link', { name: /OS em aberto: 1\./ })).toBeVisible()
  await expect(campo.getByRole('link', { name: /Obras em andamento sem diário hoje: 0\./ })).toBeVisible()
  await sair(page)

  // colaborador: Meu dia
  await entrar(page, COLAB)
  await expect(page.getByText('Olá, Carlos')).toBeVisible()
  const os = main(page).getByRole('region', { name: 'Minhas ordens de serviço' })
  await expect(os.getByText('Instalar quadro de distribuição')).toBeVisible({ timeout: 30_000 })
  await expect(os.getByText('Alta')).toBeVisible()
  await expect(main(page).getByRole('region', { name: 'Minhas atividades' }).getByText('Chapisco da fachada')).toBeVisible()
  await expect(main(page).getByRole('region', { name: 'Minhas obras' }).getByText('Residencial Aurora')).toBeVisible()
  await expect(main(page).getByText('Tudo enviado')).toBeVisible()

  // sem internet: registra ocorrência com foto
  await offline(page, true)
  await main(page).getByRole('link', { name: 'Registrar ocorrência' }).click()
  await page.getByRole('combobox', { name: /^Obra/ }).selectOption({ label: 'Residencial Aurora' })
  await page.getByLabel('Título').fill('Escora deslocada')
  await page.getByLabel('Descrição', { exact: false }).first().fill('Escora do 2º pavimento deslocada após chuva.')
  await page.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(page.getByText('OC (nova)').first()).toBeVisible({ timeout: 20_000 })
  await page.getByLabel(/^Selecionar fotos/).first().setInputFiles(FOTO)
  await expect(main(page).getByText(/Fotos \(1\)/).first()).toBeVisible({ timeout: 20_000 })

  await ir(page, '/')
  await expect(main(page).getByText(/registro\(s\) deste aparelho ainda não enviados/)).toBeVisible()
  await main(page).getByRole('link', { name: /ainda não enviados/ }).click()
  await expect(page.getByRole('heading', { name: 'Envios pendentes' })).toBeVisible()
  const fila = page.getByRole('region', { name: 'Fila de envio' })
  await expect(fila.getByText('Escora deslocada', { exact: false }).first()).toBeVisible()
  await expect(fila.getByText(/^Foto/).first()).toBeVisible()
  await expect(page.getByText('Sem conexão. Continue trabalhando')).toBeVisible()
  await page.getByLabel(/Enviar fotos e vídeos somente no Wi-Fi/).check()
  await expect(page.getByText('Este navegador não informa o tipo de rede')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: `${SHOTS}/40-envios-pendentes-celular.png`, fullPage: true })

  // volta a internet: tudo sai (navegador sem tipo de rede não segura as fotos)
  await offline(page, false)
  await page.getByRole('button', { name: 'Sincronizar agora' }).click()
  await expect(page.getByText('Tudo enviado')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(/Cópias de fotos já enviadas/)).toBeVisible()
  await page.getByRole('button', { name: 'Liberar espaço (cópias já enviadas)' }).click()
  await expect(page.getByText(/cópia\(s\) removida\(s\)/)).toBeVisible()

  await ir(page, '/')
  await expect(main(page).getByText('Tudo enviado')).toBeVisible()
  await expect(main(page).getByRole('region', { name: 'Ocorrências em aberto' }).getByText('Escora deslocada')).toBeVisible()
  await page.screenshot({ path: `${SHOTS}/41-meu-dia-celular.png`, fullPage: true })
  expect(erros).toEqual([])
})
