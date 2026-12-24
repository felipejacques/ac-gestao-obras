// Simula a hospedagem do Apps Script: página externa + iframe em sandbox de outra origem,
// com google.script.run falso que executa o Codigo.gs real contra um "Drive" falso.
import http from 'node:http'
import fs from 'node:fs'
import vm from 'node:vm'
const [, , HTML, P1 = '8181', P2 = '8182'] = process.argv
const arquivo = { nome: 'AC-Gestao-Obras-TESTE.html', caminho: HTML }
const ctx = {
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
  DriveApp: { getFilesByName: (n) => { const l = n === arquivo.nome ? [arquivo] : []; let i = 0; return { hasNext: () => i < l.length, next: () => f(l[i++]) } } },
  HtmlService: {},
}
const f = (a) => ({ isTrashed: () => false, getId: () => 'x', getLastUpdated: () => fs.statSync(a.caminho).mtime,
  getBlob: () => ({ getDataAsString: () => fs.readFileSync(a.caminho, 'utf8') }) })
vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../Codigo.gs', import.meta.url), 'utf8'), ctx)
let chamadas = 0
const mock = `<script>window.google={script:{get run(){let ok,er;const r=new Proxy({},{get(_,k){if(k==='withSuccessHandler')return f=>{ok=f;return r};if(k==='withFailureHandler')return f=>{er=f;return r};return(...a)=>fetch('/api/'+k,{method:'POST',body:JSON.stringify(a)}).then(x=>x.ok?x.json():x.text().then(t=>{throw new Error(t)})).then(ok,er)}});return r}}}</script>`
http.createServer((q, s) => {
  s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  s.end(`<!doctype html><meta name=viewport content="width=device-width, initial-scale=1"><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style>
<iframe src="http://127.0.0.1:${P2}/frame" sandbox="allow-same-origin allow-forms allow-scripts allow-popups allow-downloads allow-modals allow-popups-to-escape-sandbox"></iframe>`)
}).listen(+P1)
http.createServer((q, s) => {
  if (q.url === '/frame') {
    const h = fs.readFileSync(new URL('../Carregador.html', import.meta.url), 'utf8').replace('<head>', '<head>' + mock)
    s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return s.end(h)
  }
  if (q.url.startsWith('/api/')) {
    let b = ''; q.on('data', (c) => (b += c)); q.on('end', () => {
      chamadas++
      try { const r = ctx[q.url.slice(5)](...JSON.parse(b)); s.writeHead(200, { 'content-type': 'application/json' }); s.end(JSON.stringify(r)) }
      catch (e) { s.writeHead(500); s.end(String(e.message)) }
    }); return
  }
  if (q.url === '/chamadas') { s.writeHead(200); return s.end(String(chamadas)) }
  s.writeHead(404); s.end()
}).listen(+P2)
console.log('pronto')
