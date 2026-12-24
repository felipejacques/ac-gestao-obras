import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

// "npm run build:teste" gera um único HTML de teste com banco de dados local (PGlite).
function ativosPglite(): Plugin {
  const id = 'virtual:pglite-ativos'
  return {
    name: 'pglite-ativos',
    enforce: 'pre',
    // os binários são entregues já comprimidos pelo módulo virtual; evita embuti-los de novo
    transform(code, arq) {
      if (!arq.includes('@electric-sql/pglite')) return null
      return code.replace(/new URL\(\s*["'](?:\.\/)?(?:pglite\.wasm|pglite\.data|initdb\.wasm)["']\s*,\s*import\.meta\.url\s*\)/g, 'new URL("about:blank")')
    },
    resolveId: (x) => (x === id ? '\0' + id : null),
    load(x) {
      if (x !== '\0' + id) return null
      const ler = (f: string) => gzipSync(readFileSync(`node_modules/@electric-sql/pglite/dist/${f}`), { level: 9 }).toString('base64')
      return `export const wasm = ${JSON.stringify(ler('pglite.wasm'))}; export const dados = ${JSON.stringify(ler('pglite.data'))}; export const initdb = ${JSON.stringify(ler('initdb.wasm'))};`
    },
  }
}
// Os módulos do modo local só entram no HTML de teste; na versão oficial viram módulos vazios.
function modoLocal(ativo: boolean): Plugin {
  const reais: Record<string, string> = { 'modo-local:servidor': '/src/local/servidorLocal.ts', 'modo-local:aviso': '/src/local/AvisoModoLocal.tsx' }
  return {
    name: 'modo-local',
    enforce: 'pre',
    resolveId(x) {
      if (!(x in reais)) return null
      return ativo ? this.resolve(new URL('.' + reais[x], import.meta.url).pathname) : '\0' + x
    },
    load(x) {
      if (x === '\0modo-local:servidor') return 'export function fetchLocal() { throw new Error("Modo local indisponível") }'
      if (x === '\0modo-local:aviso') return 'export default function AvisoModoLocal() { return null }'
      return null
    },
  }
}
function iconeEmbutido(): Plugin {
  const favicon = 'data:image/png;base64,' + readFileSync('public/favicon.png').toString('base64')
  return {
    name: 'icone-embutido',
    transformIndexHtml: (html) => html.replace(/href="\.?\/favicon\.png"/, `href="${favicon}"`).replace(/\s*<link rel="apple-touch-icon"[^>]*>/, '')
      .replace(/(<\/title>)/, '$1\n    <meta name="claude:search" content="Versão de teste de um sistema de diário de obras e gestão operacional para construtoras, com painel de indicadores, obras, clientes, usuários e permissões. Funciona como um aplicativo completo dentro do navegador, com banco de dados local e visual grafite e dourado." />'),
  }
}

// BASE_PATH: subpasta onde o site é publicado (ex.: /ac-gestao-obras/ no GitHub Pages)
const BASE = process.env.BASE_PATH || '/'

export default defineConfig(({ mode }) => ({
  base: mode === 'teste' ? './' : BASE,
  build: mode === 'teste' ? { outDir: 'dist-teste', copyPublicDir: false, chunkSizeWarningLimit: 100000 } : undefined,
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  plugins: [
    react(),
    tailwindcss(),
    modoLocal(mode === 'teste'),
    ...(mode === 'teste' ? [ativosPglite(), iconeEmbutido(), viteSingleFile()] : []),
    VitePWA({
      disable: mode === 'teste',
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'apple-touch-icon.png', 'brand/*'],
      manifest: {
        name: 'A&C Gestão de Obras',
        short_name: 'A&C Obras',
        description: 'Diário de obras e gestão operacional — Araújo & Cézar Construções',
        lang: 'pt-BR',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'any',
        background_color: '#1F1F1F',
        theme_color: '#1F1F1F',
        icons: [
          { src: BASE + 'brand/icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: BASE + 'brand/icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: BASE + 'brand/icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: BASE + 'index.html',
        globPatterns: ['**/*.{js,css,html,png,webp,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        importScripts: ['sw-notificacoes.js'],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
}) as any)
