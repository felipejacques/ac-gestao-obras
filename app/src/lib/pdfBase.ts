// Layout comum dos PDFs (RDO, OS…): cabeçalho com a marca, seções, tabelas, fotos, assinaturas e rodapé.
// Gerado no próprio aparelho (funciona sem internet). jsPDF é carregado só quando usado.

import type { Arquivo, Assinatura, Empresa } from './types'
import { dataHora } from './format'

/** A fonte padrão do PDF só tem o alfabeto latino básico: troca o que ficaria ilegível. */
export const txt = (s: unknown) => String(s ?? '').replace(/[—–]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...')
  .replace(/[^\x20-\xFF\n]/g, '')

/** Converte qualquer imagem (inclusive WebP) para JPEG/PNG que o jsPDF aceita. */
export async function paraImagemPdf(url: string, formato: 'JPEG' | 'PNG' = 'JPEG', maxLado = 1000): Promise<{ dados: string; l: number; a: number } | null> {
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const f = Math.min(1, maxLado / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * f); c.height = Math.round(img.naturalHeight * f)
    const ctx = c.getContext('2d')!
    if (formato === 'JPEG') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height) }
    ctx.drawImage(img, 0, 0, c.width, c.height)
    return { dados: c.toDataURL(formato === 'JPEG' ? 'image/jpeg' : 'image/png', 0.85), l: c.width, a: c.height }
  } catch { return null }
}

export interface FotoPdf { arquivo: Arquivo; url: string | null }

export async function criarPdf(o: { titulo: string; linhas: string[]; empresa: Empresa | null; logo: string | null }) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const L = 210, M = 12, W = L - 2 * M, ALT = 297
  const OURO: [number, number, number] = [201, 164, 76]
  const GRAFITE: [number, number, number] = [31, 31, 31]
  let y = M
  const novaPagina = () => { doc.addPage(); y = M }
  const espaco = (h: number) => { if (y + h > ALT - 16) novaPagina() }

  doc.setFillColor(...GRAFITE); doc.rect(0, 0, L, 28, 'F')
  if (o.logo) {
    const lg = await paraImagemPdf(o.logo, 'PNG', 400)
    if (lg) { const h = 20, w = Math.min(60, (lg.l / lg.a) * h); doc.addImage(lg.dados, 'PNG', M, 4, w, h) }
  }
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(14)
  doc.text(txt(o.titulo), L - M, 12, { align: 'right' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
  doc.text(txt(o.empresa?.nome_fantasia || o.empresa?.razao_social || ''), L - M, 18, { align: 'right' })
  o.linhas.slice(0, 1).forEach((l) => doc.text(txt(l), L - M, 23, { align: 'right' }))
  doc.setDrawColor(...OURO); doc.setLineWidth(1); doc.line(0, 28, L, 28)
  y = 34
  doc.setTextColor(...GRAFITE)

  const p = {
    doc, M, W,
    get y() { return y }, set y(v: number) { y = v },
    espaco,
    secao(t: string) {
      espaco(12)
      doc.setFillColor(245, 240, 225); doc.rect(M, y, W, 7, 'F')
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(138, 106, 46)
      doc.text(txt(t.toUpperCase()), M + 2, y + 5)
      doc.setTextColor(...GRAFITE); doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
      y += 10
    },
    pares(itens: [string, string][], colunas = 2) {
      const cw = W / colunas
      for (let i = 0; i < itens.length; i += colunas) {
        const linha = itens.slice(i, i + colunas)
        const h = Math.max(...linha.map(([, v]) => doc.splitTextToSize(txt(v || '-'), cw - 4).length)) * 4 + 5
        espaco(h)
        linha.forEach(([k, v], j) => {
          doc.setFontSize(7.5); doc.setTextColor(110, 110, 110); doc.text(txt(k), M + j * cw, y)
          doc.setFontSize(9); doc.setTextColor(...GRAFITE); doc.text(doc.splitTextToSize(txt(v || '-'), cw - 4), M + j * cw, y + 4)
        })
        y += h
      }
    },
    tabela(cab: string[], larg: number[], linhas: string[][]) {
      const total = larg.reduce((a, b) => a + b, 0)
      const ws = larg.map((x) => (x / total) * W)
      const cabecalho = () => {
        doc.setFillColor(...GRAFITE); doc.rect(M, y, W, 6, 'F')
        doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(8)
        let x = M; cab.forEach((c, i) => { doc.text(txt(c), x + 1.5, y + 4.2); x += ws[i] })
        doc.setTextColor(...GRAFITE); doc.setFont('helvetica', 'normal'); y += 6
      }
      espaco(14); cabecalho()
      linhas.forEach((ln, n) => {
        const partes = ln.map((c, i) => doc.splitTextToSize(txt(c || '-'), ws[i] - 3))
        const h = Math.max(...partes.map((q) => q.length)) * 3.6 + 2.4
        if (y + h > ALT - 16) { novaPagina(); cabecalho() }
        if (n % 2) { doc.setFillColor(248, 246, 240); doc.rect(M, y, W, h, 'F') }
        doc.setFontSize(8)
        let x = M; partes.forEach((q, i) => { doc.text(q, x + 1.5, y + 3.6); x += ws[i] })
        y += h
      })
      y += 3
    },
    vazio() { espaco(6); doc.setFontSize(9); doc.text('Nenhum registro.', M, y); y += 6 },
    texto(t: string) {
      for (const ln of doc.splitTextToSize(txt(t), W)) { espaco(4.5); doc.text(ln, M, y); y += 4.2 }
      y += 2
    },
    /** Foto de capa grande, logo abaixo do cabeçalho */
    async capa(f: FotoPdf | null | undefined) {
      if (!f?.url) return
      const im = await paraImagemPdf(f.url, 'JPEG', 1400)
      if (!im) return
      const lw = W, lh = 95
      espaco(lh + 8)
      const esc = Math.min(lw / im.l, lh / im.a)
      doc.addImage(im.dados, 'JPEG', M + (lw - im.l * esc) / 2, y, im.l * esc, im.a * esc)
      y += im.a * esc + 3
      if (f.arquivo.legenda) { doc.setFontSize(8); doc.text(doc.splitTextToSize(txt(f.arquivo.legenda), W).slice(0, 2), M, y + 3); y += 7 }
      y += 3
    },
    async fotos(lista: FotoPdf[]) {
      if (!lista.length) return
      const comImagem = lista.filter((f) => f.url)
      espaco(comImagem.length ? 62 + 26 : 20)
      p.secao(`Galeria de fotos (${lista.length})`)
      const COLS = 3, gap = 4, cw = (W - gap * (COLS - 1)) / COLS, ch = 44
      let col = 0
      for (const f of comImagem) {
        const im = await paraImagemPdf(f.url!, 'JPEG', 800)
        if (col === 0) espaco(ch + 14)
        const x = M + col * (cw + gap)
        if (im) {
          const esc = Math.min(cw / im.l, ch / im.a)
          doc.addImage(im.dados, 'JPEG', x + (cw - im.l * esc) / 2, y + (ch - im.a * esc) / 2, im.l * esc, im.a * esc)
        }
        doc.setFontSize(7.5)
        const leg = [f.arquivo.legenda, f.arquivo.capturado_em && dataHora(f.arquivo.capturado_em),
          f.arquivo.latitude != null && `${Number(f.arquivo.latitude).toFixed(5)}, ${Number(f.arquivo.longitude).toFixed(5)}`].filter(Boolean).join(' · ')
        doc.text(doc.splitTextToSize(txt(leg), cw).slice(0, 2), x, y + ch + 4)
        col = (col + 1) % COLS
        if (col === 0) y += ch + 12
      }
      if (col !== 0) y += ch + 12
      if (comImagem.length < lista.length) { espaco(6); doc.setFontSize(8); doc.text(txt(`${lista.length - comImagem.length} foto(s) não disponível(is) neste aparelho no momento da geração.`), M, y); y += 6 }
    },
    async assinaturas(lista: Assinatura[], oQue: string) {
      espaco(lista.length ? 56 : 20)
      p.secao('Assinaturas')
      if (!lista.length) p.vazio()
      const cw = (W - 6) / 2
      let col = 0
      for (const a of lista) {
        if (col === 0) espaco(46)
        const x = M + col * (cw + 6)
        const im = await paraImagemPdf(a.imagem, 'PNG', 600)
        if (im) { const h = 18, w = Math.min(cw, (im.l / im.a) * h); doc.addImage(im.dados, 'PNG', x, y, w, h) }
        doc.setDrawColor(150, 150, 150); doc.setLineWidth(0.2); doc.line(x, y + 19, x + cw, y + 19)
        doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.text(txt(a.nome), x, y + 23)
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5)
        const info = [`${a.papel}${a.documento ? ` - ${a.documento}` : ''}`,
          `Assinado em ${dataHora(a.registrado_em ?? a.assinado_no_dispositivo_em)}${a.registrado_em ? '' : ' (no aparelho; aguardando sincronização)'}`,
          a.latitude != null ? `Local: ${Number(a.latitude).toFixed(5)}, ${Number(a.longitude).toFixed(5)}` : '',
          a.hash_conteudo ? `SHA-256 do conteúdo: ${a.hash_conteudo}` : '']
          .filter(Boolean).flatMap((s) => doc.splitTextToSize(txt(s), cw))
        doc.text(info, x, y + 27)
        col = (col + 1) % 2
        if (col === 0) y += 46
      }
      if (col === 1) y += 46
      espaco(12)
      doc.setFontSize(7); doc.setTextColor(110, 110, 110)
      doc.text(doc.splitTextToSize(txt(`Assinaturas eletrônicas simples registradas no sistema com data, hora, usuário, IP e o resumo SHA-256 do conteúdo ${oQue} no momento da assinatura. Não se trata de assinatura com certificado digital ICP-Brasil.`), W), M, y)
      doc.setTextColor(...GRAFITE)
      y += 8
    },
    finalizar(rodape: string, geradoPor: string): Blob {
      const total = doc.getNumberOfPages()
      for (let n = 1; n <= total; n++) {
        doc.setPage(n)
        doc.setDrawColor(...OURO); doc.setLineWidth(0.4); doc.line(M, ALT - 11, L - M, ALT - 11)
        doc.setFontSize(7); doc.setTextColor(110, 110, 110)
        doc.text(txt(rodape), M, ALT - 7)
        doc.text(txt(`Gerado em ${dataHora(new Date().toISOString())} por ${geradoPor} - página ${n} de ${total}`), L - M, ALT - 7, { align: 'right' })
      }
      return doc.output('blob')
    },
  }
  return p
}
