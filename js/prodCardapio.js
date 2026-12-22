// ─── CARDÁPIO DO EVENTO A PARTIR DA PRODUÇÃO — 12-14 ────────────────────────
// Ela importa o modelo (.docx) aqui mesmo, com marcações, e o sistema preenche
// com os dados da Produção (coquetéis do campo Cardápio, cliente, evento…).
// Mesmo jeito do contrato: o texto e o desenho ficam no modelo dela.
// Modelo guardado em D.cardapioTemplateDocx (fatiado no Firestore como os
// modelos do contrato — ver svFirebase/carregarDados no index.html).

var _pcardProdId = null;

var PCARD_MARCACOES = [
  ['{{CLIENTE}}', 'nome do cliente'],
  ['{{EVENTO}}', 'ex.: Aniversário de 20 anos de Luiza (do contrato) ou o tipo do evento'],
  ['{{DATA_EVENTO}}', '14/12/2028'],
  ['{{DATA_EVENTO_EXTENSO}}', '14 de dezembro de 2028'],
  ['{{CONVIDADOS}}', 'nº de convidados'],
  ['{{LOCAL}}', 'local do evento'],
  ['{{HORARIO_INICIO}} / {{HORARIO_FIM}}', '19h00 / 23h00'],
  ['{{PROPOSTA}}', 'nº da proposta'],
  ['{{#COQUETEIS}}{{NOME}} {{DESCRICAO}}{{/COQUETEIS}}', 'repete o trecho para cada coquetel (nome e descrição)'],
  ['{{NOME_MAIUSCULO}}', 'dentro da lista: nome em maiúsculas'],
  ['{{COQUETEIS_TEXTO}}', 'todos os coquetéis, um por linha, como no campo abaixo'],
  ['{{BEBIDAS}}', 'destilados (Bebidas Romero da produção)'],
];

function _pcardEsc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

function abrirCardapioProducao(prodId) {
  _pcardProdId = prodId;
  setProdView('cardapio');
}

// "- Moscow Mule (Vodka, ginger ale…)" → { NOME, DESCRICAO }
function _pcardCoqueteis(texto) {
  return String(texto || '').split('\n').map(function(l) { return l.trim().replace(/^[-•*]\s*/, ''); }).filter(Boolean).map(function(l) {
    var m = /^(.*?)\s*\((.*)\)\s*$/.exec(l);
    var nome = (m ? m[1] : l).trim();
    var desc = m ? m[2].trim() : '';
    if (!desc && typeof _propostaFichaDoCoquetel === 'function') {
      var f = _propostaFichaDoCoquetel(nome);
      if (f && f.descricao) desc = String(f.descricao).split('\n')[0].trim();
    }
    // 12-14: nome só com a 1ª letra maiúscula ("Moscow mule"), descrição toda minúscula.
    var baixa = nome.toLocaleLowerCase('pt-BR');
    var nomeFrase = baixa.charAt(0).toLocaleUpperCase('pt-BR') + baixa.slice(1);
    return { NOME: nomeFrase, NOME_MAIUSCULO: nome.toLocaleUpperCase('pt-BR'), DESCRICAO: desc.toLocaleLowerCase('pt-BR') };
  });
}

function rCardapioProducao() {
  var el = document.getElementById('prodview-cardapio');
  if (!el) return;
  var p = (D.producoes || []).find(function(x) { return x.id === _pcardProdId; });
  if (!p) { el.innerHTML = '<div class="sec" style="padding:16px">Produção não encontrada.</div>'; return; }
  var tpl = D.cardapioTemplateDocx;
  el.innerHTML =
    '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">' +
      '<button class="btn" onclick="setProdView(\'lista\')" style="background:var(--bg3)">Voltar</button>' +
      '<div><div style="font-size:14px;font-weight:600">Cardápio</div>' +
      '<div style="font-size:11px;color:var(--text3)">' + _pcardEsc((p.cliente || p.nome || p.evento || '') + ' · ' + (fd(p.data) || '')) + '</div></div>' +
    '</div>' +
    '<div class="sec" style="padding:14px 16px;margin-bottom:14px">' +
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">' +
        '<span style="font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px">Modelo do cardápio (.docx)</span>' +
        (tpl ? '<span style="font-size:12px;color:var(--green)">' + _pcardEsc(tpl.nome || 'modelo.docx') + (tpl.importadoEm ? ' · ' + new Date(tpl.importadoEm).toLocaleDateString('pt-BR') : '') + '</span>'
             : '<span style="font-size:12px;color:var(--text3)">Nenhum modelo importado.</span>') +
        (tpl ? '<button class="btn-sm" onclick="baixarModeloCardapio()" style="background:var(--bg3);margin-left:auto">Baixar modelo</button>' : '') +
        '<label class="btn-sm" style="background:var(--bg3);cursor:pointer' + (tpl ? '' : ';margin-left:auto') + '">' + (tpl ? 'Substituir modelo' : 'Importar modelo') +
          '<input type="file" accept=".docx" onchange="importarModeloCardapio(this)" style="display:none"></label>' +
      '</div>' +
      '<details style="margin-top:10px"><summary style="font-size:12px;color:var(--text2);cursor:pointer">Marcações que dá pra usar no modelo</summary>' +
        '<table style="font-size:12px;margin-top:8px;border-collapse:collapse">' +
        PCARD_MARCACOES.map(function(m) {
          return '<tr><td style="padding:3px 12px 3px 0;font-family:var(--mono);color:var(--text);white-space:nowrap">' + _pcardEsc(m[0]) + '</td><td style="padding:3px 0;color:var(--text3)">' + _pcardEsc(m[1]) + '</td></tr>';
        }).join('') +
        '</table>' +
        '<div style="font-size:11px;color:var(--text3);margin-top:6px">Para a lista de coquetéis, escreva no Word uma vez o trecho de um coquetel entre {{#COQUETEIS}} e {{/COQUETEIS}} — o sistema repete para cada um.</div>' +
      '</details>' +
    '</div>' +
    '<div class="sec" style="padding:14px 16px">' +
      '<label class="lbl">Coquetéis (um por linha: Nome (descrição))</label>' +
      '<textarea id="pcard-coqueteis" class="inp" rows="8" style="width:100%;box-sizing:border-box;resize:vertical">' + _pcardEsc(p.cardapio || '') + '</textarea>' +
      '<div style="font-size:10px;color:var(--text3);margin-top:2px">Vem do campo Cardápio da Produção. Sem descrição entre parênteses, usa a descrição da Ficha do coquetel. O que mudar aqui vale só para este cardápio.</div>' +
      '<div style="display:flex;justify-content:flex-end;margin-top:12px">' +
        '<button class="btn" onclick="gerarCardapioProducao()" style="background:var(--blue-solid);color:#fff"' + (tpl ? '' : ' disabled title="Importe o modelo primeiro"') + '>Gerar cardápio (.docx)</button>' +
      '</div>' +
    '</div>';
}

function importarModeloCardapio(inputEl) {
  var file = inputEl.files && inputEl.files[0];
  if (!file) return;
  if (file.size > 15 * 1024 * 1024) {
    alert2('Esse arquivo tem ' + (file.size / 1024 / 1024).toFixed(1) + 'MB — grande demais para o modelo.', 'error');
    inputEl.value = '';
    return;
  }
  var reader = new FileReader();
  reader.onload = function(e) {
    var bytes = new Uint8Array(e.target.result);
    var binario = '';
    for (var i = 0; i < bytes.length; i++) binario += String.fromCharCode(bytes[i]);
    D.cardapioTemplateDocx = { base64: btoa(binario), nome: file.name, tamanho: file.size, importadoEm: new Date().toISOString() };
    sv('cardapioTemplateDocx');
    alert2('Modelo do cardápio importado!');
    rCardapioProducao();
  };
  reader.onerror = function() { alert2('Erro ao ler o arquivo.', 'error'); };
  reader.readAsArrayBuffer(file);
  inputEl.value = '';
}

function baixarModeloCardapio() {
  var tpl = D.cardapioTemplateDocx;
  if (!tpl || !tpl.base64) return;
  var bytes = Uint8Array.from(atob(tpl.base64), function(c) { return c.charCodeAt(0); });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
  a.download = /\.docx$/i.test(tpl.nome || '') ? tpl.nome : 'Modelo cardapio.docx';
  a.click();
  URL.revokeObjectURL(a.href);
}

function _pcardMarcacoes(p, coqTexto) {
  var c = p.contratoId ? (D.contratos || []).find(function(x) { return x.id === p.contratoId; }) : null;
  var frase = c && c.eventoFrase ? String(c.eventoFrase).replace(/^(no|na|nos|nas|em uma?)\s+/i, '') : '';
  var evento = frase ? frase.charAt(0).toUpperCase() + frase.slice(1) : (p.tipo || p.evento || '');
  var dt = p.data ? new Date(p.data + 'T12:00:00') : null;
  var hora = function(h) { var m = /^(\d{1,2}):(\d{2})/.exec(h || ''); return m ? m[1].padStart(2, '0') + 'h' + m[2] : (h || ''); };
  var lista = _pcardCoqueteis(coqTexto);
  return {
    CLIENTE: p.cliente || p.nome || '', NOME_CLIENTE: p.cliente || p.nome || '',
    EVENTO: evento, TIPO_EVENTO: p.tipo || '',
    DATA_EVENTO: fd(p.data) || '', DATA: fd(p.data) || '',
    DATA_EVENTO_EXTENSO: dt ? dt.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }) : '',
    CONVIDADOS: String(p.convidados || ''),
    LOCAL: p.local || '', LOCAL_EVENTO: p.local || '',
    HORARIO_INICIO: hora(p.hrInicio), HORARIO_FIM: hora(p.hrFim),
    PROPOSTA: p.proposta || '', NUMERO_PROPOSTA: p.proposta || '',
    COQUETEIS: lista, COQUETEIS_LISTA: lista,
    COQUETEIS_TEXTO: lista.map(function(x) { return x.NOME + (x.DESCRICAO ? ' (' + x.DESCRICAO + ')' : ''); }).join('\n'),
    BEBIDAS: p.bebidasRomero || '', DESTILADOS: p.bebidasRomero || '',
  };
}

// Modelo SEM marcação de coquetéis (o dela, 12-14): o fim do documento tem
// parágrafos vazios já formatados — nome (negrito) e descrição embaixo.
// Usa esses parágrafos como molde e escreve um par nome/descrição por
// coquetel no lugar deles. Devolve true se preencheu.
function _pcardPreencherSemMarcacao(zip, lista) {
  var f = zip.file('word/document.xml');
  if (!f) return false;
  var x = f.asText();
  var txt = function(p) { return p.replace(/<[^>]+>/g, '').trim(); };
  var corpoFim = x.lastIndexOf('<w:sectPr');
  if (corpoFim === -1) corpoFim = x.indexOf('</w:body>');
  // Só parágrafos de 1º nível (fora de tabela/caixa de texto) antes do fim.
  var antes = x.slice(0, corpoFim);
  var re = /<w:p[ >][\s\S]*?<\/w:p>/g, m, paras = [];
  while ((m = re.exec(antes))) paras.push({ ini: m.index, fim: m.index + m[0].length, xml: m[0] });
  // Vazios do final (depois do último parágrafo com texto).
  var k = paras.length - 1;
  while (k >= 0 && !txt(paras[k].xml) && paras[k].xml.indexOf('<w:drawing') === -1 && paras[k].xml.indexOf('<w:pict') === -1) k--;
  var vazios = paras.slice(k + 1);
  if (vazios.length < 2) return false;
  var negrito = function(p) { return /<w:pPr>[\s\S]*<w:rPr>[\s\S]*<w:b\/>[\s\S]*<\/w:rPr>[\s\S]*<\/w:pPr>/.test(p.xml) || /<w:pStyle w:val="(Ttulo|Titulo|Heading)/i.test(p.xml); };
  var titulo = function(p) { return /<w:pStyle w:val="(Ttulo|Titulo|Heading)/i.test(p.xml); };
  var moldeNome, moldeDesc, moldeEspaco = '';
  // 1º: parágrafo com estilo de Título = nome (cor/tamanho do modelo);
  // descrição = último vazio sem negrito; espaço = vazio sem negrito entre eles.
  var iT = vazios.findIndex(titulo);
  var semNeg = vazios.map(function(p, i) { return i; }).filter(function(i) { return i > iT && !negrito(vazios[i]); });
  if (iT !== -1 && semNeg.length) {
    moldeNome = vazios[iT].xml;
    moldeDesc = vazios[semNeg[semNeg.length - 1]].xml;
    if (semNeg.length > 1) moldeEspaco = vazios[semNeg[0]].xml;
    else if (iT > 0) moldeEspaco = vazios[iT - 1].xml;
  } else {
    var iNome = -1;
    for (var i = vazios.length - 2; i >= 0; i--) { if (negrito(vazios[i]) && !negrito(vazios[i + 1])) { iNome = i; break; } }
    if (iNome === -1) iNome = vazios.length - 2;
    moldeNome = vazios[iNome].xml; moldeDesc = vazios[iNome + 1].xml;
    moldeEspaco = iNome > 0 ? vazios[iNome - 1].xml : '';
  }
  var esc = function(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var comTexto = function(p, t) {
    p = p.replace(/\s+w14:(paraId|textId)="[^"]*"/g, '');
    var rpr = (/<w:pPr>[\s\S]*?(<w:rPr>[\s\S]*?<\/w:rPr>)[\s\S]*?<\/w:pPr>/.exec(p) || [])[1] || '';
    return t ? p.replace(/<\/w:p>$/, '<w:r>' + rpr + '<w:t xml:space="preserve">' + esc(t) + '</w:t></w:r></w:p>') : p;
  };
  var novo = lista.map(function(c, n) {
    return (n > 0 && moldeEspaco ? comTexto(moldeEspaco, '') : '') + comTexto(moldeNome, c.NOME) + (c.DESCRICAO ? comTexto(moldeDesc, c.DESCRICAO) : '');
  }).join('');
  // Fica o 1º vazio (espaço depois do título); o resto vira a lista.
  var de = vazios[0].fim, ate = vazios[vazios.length - 1].fim;
  zip.file('word/document.xml', x.slice(0, de) + novo + x.slice(ate));
  return true;
}

function gerarCardapioProducao() {
  var p = (D.producoes || []).find(function(x) { return x.id === _pcardProdId; });
  var tpl = D.cardapioTemplateDocx;
  if (!p) return;
  if (!tpl || !tpl.base64) { alert2('Importe o modelo do cardápio primeiro.', 'error'); return; }
  if (!window.PizZip || !window.Docxtemplater) { alert2('Bibliotecas de geração de Word ainda não carregaram — aguarde e tente novamente.', 'error'); return; }
  var coq = ((document.getElementById('pcard-coqueteis') || {}).value || '').trim();
  if (!coq) { alert2('Preencha os coquetéis.', 'error'); return; }
  try {
    var zip = new PizZip(Uint8Array.from(atob(tpl.base64), function(c) { return c.charCodeAt(0); }));
    var docXml = (zip.file('word/document.xml') || { asText: function() { return ''; } }).asText().replace(/<[^>]+>/g, '');
    // Só marcação de verdade ({{#COQUETEIS}}, {COQUETEIS_TEXTO}…) — a palavra
    // solta aparece no e-mail do modelo (romerocoqueteis.com) e enganava (12-14).
    if (!/\{\{?\s*[#^\/]?\s*COQUETEIS(_LISTA|_TEXTO)?\s*\}/.test(docXml)) {
      if (!_pcardPreencherSemMarcacao(zip, _pcardCoqueteis(coq))) {
        alert2('Não achei no modelo onde entram os coquetéis. Deixe linhas vazias formatadas no fim do modelo (nome em negrito e descrição embaixo) ou use {{#COQUETEIS}}{{NOME}} {{DESCRICAO}}{{/COQUETEIS}}.', 'error');
        return;
      }
      docXml = zip.file('word/document.xml').asText().replace(/<[^>]+>/g, '');
    }
    var opts = { paragraphLoop: true, linebreaks: true, nullGetter: function(part) {
      return part && !part.module && part.value ? '[' + part.value + '?]' : '';
    } };
    if (docXml.indexOf('{{') !== -1) opts.delimiters = { start: '{{', end: '}}' };
    opts.parser = function(tag) {
      var chave = (typeof _propostaNormTag === 'function') ? _propostaNormTag(tag) : tag;
      return { get: function(scope) {
        if (tag === '.') return scope;
        if (scope == null || typeof scope !== 'object') return undefined;
        return scope[tag] !== undefined ? scope[tag] : scope[chave];
      } };
    };
    var docx = new Docxtemplater(zip, opts);
    docx.render(_pcardMarcacoes(p, coq));
    var nomeArq = nomeArquivoPadrao(p.proposta, 'CARDAPIO ' + (p.cliente || p.evento || ''), p.data);
    if (typeof docxDefinirTitulo === 'function') docxDefinirTitulo(docx.getZip(), nomeArq);
    var blob = new Blob([docx.getZip().generate({ type: 'arraybuffer' })],
      { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nomeArq;
    a.click();
    URL.revokeObjectURL(a.href);
    alert2('Cardápio gerado!');
  } catch (e) {
    console.error(e);
    var lista = (e && e.properties && e.properties.errors) || (e && e.properties && e.properties.id ? [e] : []);
    var det = lista.length ? lista.slice(0, 5).map(function(err) {
      var pr = err.properties || {};
      var onde = pr.context || pr.xtag || '';
      var msg = { unclosed_tag: 'abre a marcação e não fecha', unopened_tag: 'fecha a marcação sem abrir',
        duplicate_open_tag: 'chave de abertura a mais', duplicate_close_tag: 'chave de fechamento a mais',
        unbalanced_loop_tags: 'lista {{#...}} sem o {{/...}} de fechamento' }[pr.id] || pr.explanation || err.message;
      return (onde ? 'em "' + onde + '": ' : '') + msg;
    }).join(' | ') : ((e && e.message) || String(e));
    alert2('Erro no modelo do cardápio: ' + det + '. Corrija no Word e importe o modelo de novo.', 'error');
  }
}
