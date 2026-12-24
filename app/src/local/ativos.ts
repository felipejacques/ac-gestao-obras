// Arquivos do PostgreSQL em WebAssembly, embutidos (comprimidos) no HTML de teste.
import { wasm, dados, initdb } from 'virtual:pglite-ativos'

// decodifica sem fetch(data:...), que algumas páginas hospedadas bloqueiam
function base64(b64: string): Uint8Array {
  const bin = atob(b64); const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
async function descompactar(b64: string): Promise<ArrayBuffer> {
  const fluxo = new Blob([base64(b64) as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(fluxo).arrayBuffer()
}

export async function carregarAtivos() {
  const [w, d, i] = await Promise.all([descompactar(wasm), descompactar(dados), descompactar(initdb)])
  return {
    pgliteWasmModule: await WebAssembly.compile(w),
    initdbWasmModule: await WebAssembly.compile(i),
    fsBundle: new Blob([d]),
  }
}
