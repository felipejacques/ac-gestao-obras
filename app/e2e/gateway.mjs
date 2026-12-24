// Gateway mínimo que imita o roteamento do Supabase para testes locais ponta a ponta:
//   /auth/v1/*  -> GoTrue (Supabase Auth)    /rest/v1/* -> PostgREST
// Uso: node e2e/gateway.mjs  (portas por variáveis AUTH_PORT, REST_PORT, PORT)
import http from 'node:http'
const AUTH = Number(process.env.AUTH_PORT ?? 9999)
const REST = Number(process.env.REST_PORT ?? 3000)
const PORTA = Number(process.env.PORT ?? 54321)
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type, prefer, range, accept-profile, content-profile, x-supabase-api-version',
  'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
  'access-control-expose-headers': 'content-range, x-total-count',
}
http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end() }
  let alvo = null, caminho = req.url
  if (req.url.startsWith('/auth/v1')) { alvo = AUTH; caminho = req.url.slice(8) || '/' }
  else if (req.url.startsWith('/rest/v1')) { alvo = REST; caminho = req.url.slice(8) || '/' }
  if (!alvo) { res.writeHead(404, { ...CORS, 'content-type': 'application/json' }); return res.end('{"message":"não disponível no ambiente de teste"}') }
  const p = http.request({ host: '127.0.0.1', port: alvo, path: caminho, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${alvo}` } }, (r) => {
    const h = { ...r.headers, ...CORS }
    res.writeHead(r.statusCode ?? 502, h); r.pipe(res)
  })
  p.on('error', (e) => { res.writeHead(502, CORS); res.end(String(e)) })
  req.pipe(p)
}).listen(PORTA, '127.0.0.1', () => console.log(`gateway em http://127.0.0.1:${PORTA}`))
