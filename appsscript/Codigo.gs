/**
 * AC Gestão de Obras — hospedagem da VERSÃO DE TESTE no Google Apps Script.
 *
 * O que faz: entrega um carregador leve e, em seguida, o arquivo
 * "AC-Gestao-Obras-TESTE.html" guardado no seu Google Drive, em partes.
 * O app roda inteiro no navegador (banco PGlite local, no próprio aparelho).
 * Nada é gravado em Planilhas nem no Drive: os dados de teste ficam no navegador.
 *
 * Para atualizar a versão de teste: envie o novo HTML ao Drive com o mesmo nome
 * (ou use "Gerenciar versões" no arquivo). O carregador sempre usa o mais recente.
 */

var NOME_ARQUIVO = 'AC-Gestao-Obras-TESTE.html';
var TAMANHO_PARTE = 2 * 1024 * 1024; // 2 milhões de caracteres por chamada

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Carregador')
    .setTitle('AC Gestão de Obras (teste)')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

function arquivoMaisRecente_() {
  var id = PropertiesService.getScriptProperties().getProperty('ARQUIVO_ID');
  if (id) return DriveApp.getFileById(id);
  var it = DriveApp.getFilesByName(NOME_ARQUIVO), maisNovo = null;
  while (it.hasNext()) {
    var f = it.next();
    if (f.isTrashed()) continue;
    if (!maisNovo || f.getLastUpdated() > maisNovo.getLastUpdated()) maisNovo = f;
  }
  if (!maisNovo) throw new Error('Arquivo "' + NOME_ARQUIVO + '" não encontrado no Google Drive de quem implantou o app.');
  return maisNovo;
}

function conteudo_() {
  return arquivoMaisRecente_().getBlob().getDataAsString('UTF-8');
}

/** Divide o texto sem quebrar pares de caracteres especiais (emoji etc.). */
function limites_(texto) {
  var lim = [0], i = 0;
  while (i < texto.length) {
    var fim = Math.min(i + TAMANHO_PARTE, texto.length);
    var c = texto.charCodeAt(fim - 1);
    if (fim < texto.length && c >= 0xD800 && c <= 0xDBFF) fim -= 1;
    lim.push(fim); i = fim;
  }
  return lim;
}

/** Chamado pelo carregador: quantas partes existem e a versão do arquivo. */
function infoArquivo() {
  var f = arquivoMaisRecente_();
  var texto = f.getBlob().getDataAsString('UTF-8');
  return { partes: limites_(texto).length - 1, versao: String(f.getLastUpdated().getTime()), id: f.getId() };
}

/** Chamado pelo carregador: devolve a parte n (0, 1, 2...). */
function parteArquivo(n) {
  var texto = conteudo_();
  var lim = limites_(texto);
  if (n < 0 || n >= lim.length - 1) throw new Error('Parte inexistente: ' + n);
  return texto.substring(lim[n], lim[n + 1]);
}
