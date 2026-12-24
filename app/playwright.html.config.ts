import { defineConfig, devices } from '@playwright/test'

// Testa o HTML de teste (dist-teste/index.html) aberto direto do disco (file://).
// Gere antes com: npm run build:teste
export default defineConfig({
  testDir: './e2e-html',
  // testes da arquitetura anterior (Supabase, cadastro com senha) e de módulos que ficam para depois da V1
  testIgnore: ['fora-da-v1/**'],
  timeout: 180_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: [['list']],
  use: { actionTimeout: 20_000,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
    ...devices['Desktop Chrome'], viewport: { width: 1366, height: 860 },
  },
})
