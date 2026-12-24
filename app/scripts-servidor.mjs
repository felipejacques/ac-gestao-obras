// Gera apps-script/Nucleo.gs a partir de src/servidor (mesmo código testado no Vitest).
import { build } from 'rolldown'
import { readFileSync, writeFileSync } from 'node:fs'
const saida = new URL('../apps-script/Nucleo.gs', import.meta.url).pathname
await build({
  input: new URL('./src/servidor/gas.ts', import.meta.url).pathname,
  cwd: process.cwd(),
  platform: 'neutral',
  transform: { target: 'es2019' },
  output: { file: saida, format: 'iife', name: 'Nucleo' },
  write: true,
})
const corpo = readFileSync(saida, 'utf8')
writeFileSync(saida, `// GERADO AUTOMATICAMENTE por app/scripts-servidor.mjs a partir de app/src/servidor. Não edite à mão.\n${corpo}`)
console.log('Nucleo.gs gerado:', corpo.length, 'caracteres')
