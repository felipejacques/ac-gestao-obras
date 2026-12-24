import { test, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'

// V1 no HTML de teste: o mesmo núcleo do servidor do Apps Script roda no navegador.
// Dono entra (vira administrador), libera sócio e cliente, o sócio faz o RDO e o cliente aprova pelo app.
const ARQ = process.env.HTML_URL ?? 'file://' + resolve('dist-teste/index.html')
const SHOTS = 'e2e-capturas-html'
const ir = (p: Page, rota: string) => p.goto(`${ARQ}#${rota}`)
const main = (p: Page) => p.getByRole('main')
const dlg = (p: Page) => p.getByRole('dialog')

async function entrar(p: Page, email: string, nome: string) {
  await ir(p, '/entrar')
  await p.getByLabel('E-mail').fill(email)
  await p.getByLabel('Seu nome').fill(nome)
  await p.getByRole('button', { name: 'Entrar' }).click()
}
async function sair(p: Page) {
  await p.evaluate(() => localStorage.removeItem('ac-sessao-teste'))
  await ir(p, '/entrar'); await p.reload()
  await expect(p.getByRole('heading', { name: 'Entrar' })).toBeVisible()
}
async function assinar(p: Page, papel?: string) {
  const d = dlg(p)
  if (papel) await d.getByLabel('Papel').fill(papel).catch(() => undefined)
  const c = d.getByRole('img', { name: 'Área de assinatura' })
  const b = (await c.boundingBox())!
  await p.mouse.move(b.x + 30, b.y + b.height * 0.6); await p.mouse.down()
  for (let i = 1; i <= 20; i++) await p.mouse.move(b.x + 30 + i * 12, b.y + b.height * (0.6 - 0.25 * Math.sin(i / 3)))
  await p.mouse.up()
  await d.getByRole('checkbox').check()
  await d.getByRole('button', { name: 'Confirmar assinatura' }).click()
}
const confirmar = (p: Page) => dlg(p).getByRole('button', { name: 'Confirmar' }).click()
// espera a fila de envio do aparelho esvaziar (o indicador "Sincronizado" pode aparecer antes de a ação entrar na fila)
async function aguardarEnvio(p: Page) {
  await p.waitForTimeout(500)
  await expect.poll(() => p.evaluate(async () => {
    let total = 0
    for (const b of await indexedDB.databases()) {
      if (!b.name?.startsWith('obras-')) continue
      const d: IDBDatabase = await new Promise((ok) => { const r = indexedDB.open(b.name!); r.onsuccess = () => ok(r.result) })
      if ([...d.objectStoreNames].includes('fila')) total += await new Promise<number>((ok) => { const r = d.transaction('fila').objectStore('fila').count(); r.onsuccess = () => ok(r.result) })
      d.close()
    }
    return total
  }), { timeout: 30_000 }).toBe(0)
}

test('V1: usuários por e-mail, RDO do sócio e aprovação do cliente pelo app', async ({ page }) => {
  test.setTimeout(300_000)
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(e.message))
  await page.route(/api\.open-meteo\.com/, (r) => r.abort())

  // 1. primeiro acesso: quem entra primeiro é o administrador; empresa criada pelo servidor
  await entrar(page, 'dono@exemplo.com', 'Dono da Empresa')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  // módulos fora da V1 não aparecem no menu
  const nav = page.getByRole('navigation').first()
  await expect(nav.getByRole('link', { name: 'Ordens de serviço' })).toHaveCount(0)
  await expect(nav.getByRole('link', { name: 'Compras' })).toHaveCount(0)

  // 2. cliente e obra
  await ir(page, '/clientes/novo')
  await page.getByLabel('CNPJ').fill('04.252.011/0001-10')
  await page.getByLabel('Razão social').fill('Condomínio Exemplo')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(main(page).getByText('Sincronizado')).toBeVisible({ timeout: 30_000 })
  await ir(page, '/obras/nova')
  await page.getByLabel('Nome da obra').fill('Reforma da fachada')
  await page.getByLabel('Cliente').selectOption({ index: 1 })
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText(/OB-\d{4}-0001/)).toBeVisible({ timeout: 30_000 })
  // foto de capa da obra: aparece no topo e no card da lista
  await page.getByLabel('Escolher foto de capa da obra').setInputFiles(resolve('public/brand/logo-completo.png'))
  await expect(page.getByRole('img', { name: 'Foto da obra Reforma da fachada' }).first()).toBeVisible({ timeout: 30_000 })
  await aguardarEnvio(page)
  await ir(page, '/obras')
  await expect(page.getByRole('img', { name: 'Foto da obra Reforma da fachada' }).first()).toBeVisible({ timeout: 30_000 })
  const tela = page.viewportSize()!
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400)
  await page.screenshot({ path: `${SHOTS}/v1-obras-celular.png` })
  await page.setViewportSize(tela)

  // 3. controle de usuários: sócio e cliente pelo e-mail
  await ir(page, '/usuarios')
  await page.getByRole('button', { name: 'Novo usuário' }).click()
  await dlg(page).getByLabel('E-mail da conta Google').fill('socio@exemplo.com')
  await dlg(page).getByLabel('Nome').fill('Sócio Um')
  await dlg(page).getByLabel('Perfil').selectOption('socio')
  await dlg(page).getByRole('button', { name: 'Salvar' }).click()
  await expect(main(page).getByText('socio@exemplo.com')).toBeVisible()
  await page.getByRole('button', { name: 'Novo usuário' }).click()
  await dlg(page).getByLabel('E-mail da conta Google').fill('cliente@exemplo.com')
  await dlg(page).getByLabel('Nome').fill('Cliente do Condomínio')
  await dlg(page).getByLabel('Perfil').selectOption('cliente')
  await dlg(page).getByRole('combobox', { name: /^Cliente/ }).selectOption({ index: 1 })
  await dlg(page).getByRole('button', { name: 'Salvar' }).click()
  await expect(main(page).getByText('cliente@exemplo.com')).toBeVisible()
  await page.screenshot({ path: `${SHOTS}/v1-01-usuarios.png`, fullPage: true })

  // e-mail não cadastrado não entra
  await sair(page)
  await entrar(page, 'estranho@exemplo.com', 'Estranho')
  await expect(page.getByText(/não tem acesso/)).toBeVisible()

  // 4. sócio faz o RDO com foto, envia, revisa, assina e manda para o cliente
  await entrar(page, 'socio@exemplo.com', 'Sócio Um')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await ir(page, '/rdos/novo')
  await page.getByLabel('Obra').selectOption({ index: 1 })
  await page.getByLabel('Tempo — Manhã').selectOption('ensolarado')
  await page.getByRole('tab', { name: 'Mão de obra' }).click()
  await page.getByRole('button', { name: 'Adicionar pessoa ou função' }).click()
  await page.getByLabel('Função 1').fill('Servente')
  await page.getByLabel('Qtd.').first().fill('3')
  await page.getByRole('button', { name: 'Adicionar pessoa ou função' }).click()
  await page.getByLabel('Nome 2').fill('João Silva')
  await page.getByLabel('Função 2').fill('Pedreiro')
  await page.getByLabel('Entrada').nth(1).fill('07:00')
  await page.getByLabel('Saída').nth(1).fill('16:00')
  await page.getByLabel('Intervalo').nth(1).fill('01:00')
  await expect(page.getByText('08:00', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Materiais' }).click()
  await page.getByRole('button', { name: 'Adicionar material' }).click()
  await page.getByLabel('Material 1').fill('Cimento CP II')
  await page.getByLabel('Movimento').first().selectOption('utilizado')
  await page.getByRole('tab', { name: 'Ocorrências' }).click()
  await page.getByRole('button', { name: 'Adicionar ocorrência' }).click()
  await page.getByLabel('Ocorrência 1', { exact: true }).fill('Visita do engenheiro fiscal')
  await page.getByLabel('Etiquetas da ocorrência 1').getByRole('button', { name: 'Visita do fiscal' }).click()
  await page.getByRole('tab', { name: 'Atividades' }).click()
  await page.getByRole('button', { name: 'Adicionar atividade' }).click()
  await page.getByLabel('Atividade 1').fill('Reboco da fachada norte')
  // foto escolhida no próprio formulário, antes de salvar
  await page.getByRole('tab', { name: 'Fotos e vídeos' }).click()
  await page.getByLabel('Escolher fotos da galeria').setInputFiles(resolve('public/brand/icone-192.png'))
  await expect(page.getByRole('img', { name: 'Foto 1 a enviar' })).toBeVisible()
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByRole('heading', { name: /RDO nº 001/ })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('heading', { name: 'Fotos e vídeos (1)' })).toBeVisible()
  await expect(main(page).getByText('João Silva')).toBeVisible()
  await expect(page.getByRole('heading', { name: /Materiais utilizados \(1\)/ })).toBeVisible()
  await expect(main(page).getByText('Visita do fiscal')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Câmera (foto/vídeo)' })).toBeVisible()
  await expect(page.getByLabel('Tirar foto com a câmera')).toHaveAttribute('capture', 'environment')
  await page.getByLabel('Escolher fotos da galeria').setInputFiles([resolve('public/brand/logo-completo.png'), resolve('public/brand/icone-512.png')])
  await expect(page.getByRole('heading', { name: 'Fotos e vídeos (3)' })).toBeVisible()
  // câmera dentro do app (não depende do app de câmera do Android)
  await page.getByRole('button', { name: 'Câmera (foto/vídeo)' }).click()
  await page.getByRole('button', { name: 'Capturar foto' }).click()
  await expect(page.getByText('1 foto(s) registrado(s)')).toBeVisible()
  // vídeo gravado dentro do app
  await page.getByRole('button', { name: 'Vídeo', exact: true }).click()
  await page.getByRole('button', { name: 'Gravar vídeo' }).click()
  await expect(page.getByText(/Gravando 0:0[1-9]/)).toBeVisible({ timeout: 10_000 })
  await page.getByRole('button', { name: 'Parar gravação' }).click()
  await expect(page.getByText('2 arquivo(s) registrado(s)')).toBeVisible({ timeout: 10_000 })
  await page.getByRole('button', { name: 'Concluir' }).click()
  await expect(page.getByRole('heading', { name: 'Fotos e vídeos (5)' })).toBeVisible()
  // a primeira foto é a capa até alguém escolher outra
  await expect(main(page).getByText('Capa', { exact: true })).toHaveCount(1)
  await expect(page.getByRole('img', { name: 'Foto de capa do RDO' })).toBeVisible()
  await page.getByRole('button', { name: /^Abrir foto/ }).nth(1).click()
  await dlg(page).getByRole('button', { name: 'Usar como capa' }).click()
  await expect(page.getByRole('button', { name: /^Abrir foto/ }).nth(1).locator('xpath=..').getByText('Capa', { exact: true })).toBeVisible()
  await expect(main(page).getByText('Sincronizado').first()).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Enviar para revisão' }).click(); await confirmar(page)
  await expect(main(page).getByText('Aguardando revisão').first()).toBeVisible()
  await page.getByRole('button', { name: 'Revisado: liberar para assinatura' }).click(); await confirmar(page)
  await expect(main(page).getByText('Aguardando assinatura').first()).toBeVisible()
  await expect(main(page).getByText('Sincronizado').first()).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Assinar' }).click()
  await assinar(page)
  await expect(page.getByText(/SHA-256: [0-9a-f]{64}/)).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Enviar para aprovação do cliente' }).click(); await confirmar(page)
  await expect(main(page).getByText('Aguardando aprovação do cliente').first()).toBeVisible()
  await aguardarEnvio(page)
  // sócio não mexe em usuários
  await ir(page, '/usuarios')
  await expect(page.getByText('Somente o administrador cadastra e altera usuários.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Novo usuário' })).toHaveCount(0)

  // 5. cliente: vê só a própria obra, o RDO liberado e a foto; assina e aprova
  await sair(page)
  await entrar(page, 'cliente@exemplo.com', 'Cliente do Condomínio')
  await expect(main(page).getByText('Reforma da fachada').first()).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('img', { name: 'Foto da obra Reforma da fachada' }).first()).toBeVisible({ timeout: 30_000 })
  await ir(page, '/rdos')
  await page.getByRole('link', { name: /RDO nº 001/ }).click({ timeout: 30_000 })
  await expect(page.getByRole('heading', { name: 'Fotos e vídeos (5)' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('img', { name: 'Foto de capa do RDO' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Assinar' }).click()
  await assinar(page)
  await expect(page.getByRole('heading', { name: 'Assinaturas (2)' })).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Aprovar', exact: true }).click(); await confirmar(page)
  await expect(main(page).getByText('Aprovado', { exact: true }).first()).toBeVisible()
  await aguardarEnvio(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: `${SHOTS}/v1-02-cliente-aprovou.png`, fullPage: true })

  // 6. PDF do RDO aprovado
  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'PDF' }).click()
  const arq = await dl
  const fs = await import('node:fs')
  expect(fs.readFileSync(await arq.path()).subarray(0, 5).toString()).toBe('%PDF-')
  fs.copyFileSync(await arq.path(), `${SHOTS}/v1-rdo.pdf`)

  // 7. administrador desativa o sócio: o acesso cai na hora
  await sair(page)
  await entrar(page, 'dono@exemplo.com', 'Dono da Empresa')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /RDOs por situação/ })).toBeVisible({ timeout: 30_000 })
  await page.setViewportSize({ width: 390, height: 2600 })
  await page.screenshot({ path: `${SHOTS}/v1-03-dashboard-celular.png` })
  await ir(page, '/obras')
  await main(page).getByText('Reforma da fachada').first().click()
  await expect(page.getByRole('heading', { name: 'Painel da obra' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('heading', { name: 'Fotos e vídeos recentes' })).toBeVisible({ timeout: 30_000 })
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${SHOTS}/v1-04-obra-painel-celular.png` })
  await page.getByRole('button', { name: 'Ver galeria' }).click()
  await expect(page.getByRole('heading', { name: /RDO nº 001/ })).toBeVisible({ timeout: 30_000 })
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${SHOTS}/v1-05-galeria-por-rdo-celular.png` })
  await page.setViewportSize(tela)
  await ir(page, '/usuarios')
  await page.getByRole('button', { name: 'Editar Sócio Um' }).click({ timeout: 30_000 })
  await dlg(page).getByRole('checkbox').uncheck()
  await dlg(page).getByRole('button', { name: 'Salvar' }).click()
  await expect(main(page).getByText('Desativado')).toBeVisible()
  await ir(page, '/auditoria')
  await expect(main(page).getByText('Aguardando aprovação do cliente → Aprovado')).toBeVisible()
  await expect(main(page).getByText('Sim → Não')).toBeVisible()
  await sair(page)
  await entrar(page, 'socio@exemplo.com', 'Sócio Um')
  await expect(page.getByText(/desativado/)).toBeVisible()
  expect(erros).toEqual([])
})
