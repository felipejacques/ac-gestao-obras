/**
 * A&C Gestão de Obras — servidor no Google Apps Script.
 *
 * Os dados ficam numa planilha (uma aba por tipo de registro) e as fotos/arquivos numa pasta do Drive,
 * ambas na conta de quem implantou. As regras (permissões, fluxo do RDO, assinaturas, arquivamento)
 * estão em Nucleo.gs, gerado a partir de app/src/servidor (não edite Nucleo.gs à mão).
 *
 * Instalação: rode a função `configurar` uma vez (cria a planilha e a pasta e guarda o seu e-mail como
 * administrador principal) e implante como App da Web: executar como "Eu", acesso "Qualquer pessoa".
 */

/** Client ID do login com Google do aplicativo (público; não é segredo). */
var CLIENT_ID = '103591012509-4206sv5qd3m0ddugk9huj2bab9rtscjd.apps.googleusercontent.com';
var LIMITE_CELULA = 45000;
var MARCA = '\u200B';

function configurar() {
  var props = PropertiesService.getScriptProperties();
  var email = Session.getEffectiveUser().getEmail();
  if (!props.getProperty('ADMIN_EMAIL')) props.setProperty('ADMIN_EMAIL', email);
  if (!props.getProperty('PLANILHA_ID')) {
    var ss = SpreadsheetApp.create('A&C Gestão de Obras - dados');
    props.setProperty('PLANILHA_ID', ss.getId());
  }
  if (!props.getProperty('PASTA_ID')) {
    var pasta = DriveApp.createFolder('A&C Gestão de Obras - arquivos');
    props.setProperty('PASTA_ID', pasta.getId());
  }
  Logger.log('Administrador principal: ' + props.getProperty('ADMIN_EMAIL'));
  Logger.log('Planilha: https://docs.google.com/spreadsheets/d/' + props.getProperty('PLANILHA_ID'));
  Logger.log('Pasta: https://drive.google.com/drive/folders/' + props.getProperty('PASTA_ID'));
}

function doGet() {
  return json_({ ok: true, dados: { app: 'A&C Gestão de Obras', versao: Nucleo.VERSAO_SERVIDOR } });
}

function doPost(e) {
  var req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (erro) {
    return json_({ ok: false, erro: { code: '22P02', message: 'Requisição inválida' } });
  }
  var leitura = Nucleo.SOMENTE_LEITURA.has(req.acao);
  var trava = null;
  if (!leitura) {
    trava = LockService.getScriptLock();
    if (!trava.tryLock(30000)) return json_({ ok: false, erro: { code: '55P03', message: 'Servidor ocupado. Tente novamente em instantes.' } });
  }
  try {
    var props = PropertiesService.getScriptProperties();
    var armazem = new ArmazemPlanilha_(props.getProperty('PLANILHA_ID'), props.getProperty('PASTA_ID'));
    var amb = {
      agora: function () { return new Date(); },
      uuid: function () { return Utilities.getUuid(); },
      segredo: function () { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); },
      verificarTokenGoogle: verificarTokenGoogle_,
      emailAdministrador: props.getProperty('ADMIN_EMAIL') || ''
    };
    var r = Nucleo.executar(armazem, amb, { acao: req.acao, token: req.token, dados: req.dados, userAgent: req.userAgent });
    if (!r.ok && r.erro.code === 'XX000') console.error(r.erro.message);
    return json_(r);
  } finally {
    if (trava) trava.releaseLock();
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** Confere o token do Google: assinatura (pelo próprio Google), destinatário, emissor e validade. */
function verificarTokenGoogle_(idToken) {
  var r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('token inválido ou expirado');
  var p = JSON.parse(r.getContentText());
  if (p.aud !== CLIENT_ID) throw new Error('token emitido para outro aplicativo');
  if (p.iss !== 'accounts.google.com' && p.iss !== 'https://accounts.google.com') throw new Error('emissor desconhecido');
  if (Number(p.exp) * 1000 < Date.now()) throw new Error('token expirado');
  return { email: String(p.email || ''), nome: p.name || null, email_verificado: p.email_verified === true || p.email_verified === 'true' };
}

// -----------------------------------------------------------------------------
// Armazém: planilha (uma aba por tabela, tudo como texto) + pasta do Drive para os arquivos
// -----------------------------------------------------------------------------
function ArmazemPlanilha_(planilhaId, pastaId) {
  if (!planilhaId || !pastaId) throw new Error('Servidor não configurado: rode a função configurar.');
  this.ss = SpreadsheetApp.openById(planilhaId);
  this.pastaId = pastaId;
  this.indiceArquivos = null;
}

/** Texto gravado na célula: marca invisível evita que o Planilhas interprete fórmulas (=, +, -, @). */
function celula_(v) {
  if (v === '') return '';
  return /^[=+\-@\u200B]/.test(v) ? MARCA + v : v;
}
function deCelula_(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString();
  var s = String(v);
  return s.charAt(0) === MARCA ? s.slice(1) : s;
}

ArmazemPlanilha_.prototype.aba_ = function (t, criar) {
  var aba = this.ss.getSheetByName(t);
  if (!aba && criar) {
    aba = this.ss.insertSheet(t);
    aba.getRange(1, 1, aba.getMaxRows(), aba.getMaxColumns()).setNumberFormat('@');
    aba.setFrozenRows(1);
  }
  return aba;
};

ArmazemPlanilha_.prototype.ler = function (t) {
  var aba = this.aba_(t, false);
  if (!aba || aba.getLastRow() < 2) return [];
  var v = aba.getRange(1, 1, aba.getLastRow(), aba.getLastColumn()).getValues();
  var cab = v[0].map(String);
  var linhas = [];
  for (var i = 1; i < v.length; i++) {
    var l = {};
    for (var j = 0; j < cab.length; j++) {
      var nome = cab[j];
      if (!nome) continue;
      var texto = deCelula_(v[i][j]);
      var partes = nome.split('#');
      if (partes.length === 2) l[partes[0]] = (l[partes[0]] || '') + texto; // continuação de texto longo
      else l[nome] = (l[nome] || '') + texto;
    }
    linhas.push(l);
  }
  return linhas;
};

/** Divide textos acima do limite da célula em colunas de continuação (campo#2, campo#3...). */
function partes_(l) {
  var r = {};
  Object.keys(l).forEach(function (k) {
    var s = l[k] || '';
    if (s.length <= LIMITE_CELULA) { r[k] = s; return; }
    for (var i = 0, n = 1; i < s.length; i += LIMITE_CELULA, n++) r[n === 1 ? k : k + '#' + n] = s.slice(i, i + LIMITE_CELULA);
  });
  return r;
}

ArmazemPlanilha_.prototype.gravar = function (t, chave, novas, alteradas) {
  var aba = this.aba_(t, true);
  var todas = novas.concat(alteradas).map(partes_);
  var cab = aba.getLastColumn() > 0 ? aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0].map(String) : [];
  var mudouCab = false;
  todas.forEach(function (l) {
    Object.keys(l).forEach(function (k) { if (cab.indexOf(k) < 0) { cab.push(k); mudouCab = true; } });
  });
  if (mudouCab) {
    if (aba.getMaxColumns() < cab.length) aba.insertColumnsAfter(aba.getMaxColumns(), cab.length - aba.getMaxColumns());
    aba.getRange(1, 1, aba.getMaxRows(), cab.length).setNumberFormat('@');
    aba.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
  }
  var paraLinha = function (l) { return cab.map(function (k) { return celula_(l[k] || ''); }); };
  if (alteradas.length) {
    var col = cab.indexOf(chave) + 1;
    var n = aba.getLastRow() - 1;
    var ids = n > 0 ? aba.getRange(2, col, n, 1).getValues().map(function (x) { return deCelula_(x[0]); }) : [];
    var self = this;
    alteradas.map(partes_).forEach(function (l) {
      var i = ids.indexOf(l[chave]);
      if (i < 0) throw new Error('Registro ' + l[chave] + ' não encontrado na aba ' + t);
      aba.getRange(i + 2, 1, 1, cab.length).setNumberFormat('@').setValues([paraLinha(l)]);
    });
    void self;
  }
  if (novas.length) {
    var inicio = aba.getLastRow() + 1;
    var linhas = novas.map(partes_).map(paraLinha);
    if (aba.getMaxRows() < inicio + linhas.length - 1) aba.insertRowsAfter(aba.getMaxRows(), inicio + linhas.length - 1 - aba.getMaxRows() + 100);
    aba.getRange(inicio, 1, linhas.length, cab.length).setNumberFormat('@').setValues(linhas);
  }
};

// Arquivos: um arquivo do Drive por caminho; o índice (aba _arquivos) liga caminho → id do Drive
ArmazemPlanilha_.prototype.indice_ = function () {
  if (this.indiceArquivos) return this.indiceArquivos;
  var m = {};
  this.ler('_arquivos').forEach(function (l) { m[l.caminho] = l; });
  this.indiceArquivos = m;
  return m;
};
ArmazemPlanilha_.prototype.existeArquivo = function (caminho) { return !!this.indice_()[caminho]; };
ArmazemPlanilha_.prototype.salvarArquivo = function (caminho, base64, mime) {
  var nome = caminho.split('/').pop();
  var blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, nome);
  var f = DriveApp.getFolderById(this.pastaId).createFile(blob);
  f.setDescription(caminho);
  var l = { caminho: caminho, drive_id: f.getId(), mime: mime, tamanho: String(blob.getBytes().length), criado_em: new Date().toISOString() };
  this.gravar('_arquivos', 'caminho', [l], []);
  this.indice_()[caminho] = l;
};
ArmazemPlanilha_.prototype.lerArquivo = function (caminho) {
  var l = this.indice_()[caminho];
  if (!l) return null;
  var blob = DriveApp.getFileById(l.drive_id).getBlob();
  return { base64: Utilities.base64Encode(blob.getBytes()), mime: l.mime || blob.getContentType() };
};
