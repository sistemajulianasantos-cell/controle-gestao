// ─── FOLHA DE PRODUÇÃO EM WORD (MODELO DELA) — 12-14 ────────────────────────
// Ela importa o "MODELO PRODUÇÃO.docx" (rótulos em negrito: PROPOSTA:,
// OCASIÃO:, CLIENTE:, … CARDAPIO:) e o sistema escreve o valor de cada campo
// logo depois do rótulo, sem negrito. Não precisa de marcação no modelo.
// Modelo em D.producaoTemplateDocx (fatiado no Firestore como os outros).

var _PWORD_CAMPOS = [
  // [regex do rótulo, chave do valor, manter negrito do rótulo]
  [/PROPOSTA/, 'proposta', true],
  [/OCASI[AÃ]O/, 'ocasiao', true],
  [/CLIENTE/, 'cliente'],
  [/DIA/, 'dia'],
  [/CONVIDADOS/, 'convidados'],
  [/LOCAL/, 'local'],
  [/TRANSPORTE/, 'transporte'],
  [/PE[CÇ]AS/, 'pecas'],
  [/CERIMONIAL/, 'cerimonial'],
  [/DECORADOR/, 'decorador'],
  [/BUFFET/, 'buffet'],
  [/LAYOUT/, 'layout'],
  [/PONTO DE ENERGIA/, 'energia'],
  [/HOR[AÁ]RIO DE CHEGADA( DA EQUIPE)?/, 'chegada'],
  [/HOR[AÁ]RIO (DA )?FESTA/, 'horario'],
  [/HORA EXTRA/, 'horaExtra'],
  [/EQUIPE/, 'equipe'],
  [/BEBIDAS ROMERO/, 'bebRomero'],
  [/BEBIDAS (DO )?CLIENTE/, 'bebCliente'],
  [/BEBIDAS CONSIGNADAS?/, 'bebCons'],
  [/BEBIDAS/, 'bebidas'],
  [/CARD[AÁ]PIO/, 'cardapio'],
];

function _pwordValores(p) {
  var M = function(v) { return String(v || '').toLocaleUpperCase('pt-BR'); };
  var c = p.contratoId ? (D.contratos || []).find(function(x) { return x.id === p.contratoId; }) : null;
  var frase = c && c.eventoFrase ? String(c.eventoFrase).replace(/^(no|na|nos|nas|em uma?)\s+/i, '') : '';
  var hora = function(h) { var m = /^(\d{1,2}):(\d{2})/.exec(h || ''); return m ? m[1].padStart(2, '0') + 'H' + m[2] : M(h); };
  var dur = typeof prodDuracaoNum === 'function' ? prodDuracaoNum(p) : '';
  var horario = p.hrInicio ? hora(p.hrInicio) + (p.hrFim ? ' ÀS ' + hora(p.hrFim) : '') + (dur ? ' (' + dur.replace('.', ',') + 'H DE FESTA)' : '') : '';
  var he = String(p.horaExtra || '').replace(/^R\$\s*/, '').trim();
  var equipe = Array.isArray(p.equipe) && p.equipe.length
    ? p.equipe.map(function(e) { return String(e.qtd).padStart(2, '0') + ' ' + M(e.cargo); })
    : String(p.equipeTexto || '').split(/·|\n/).map(function(l) { return M(l.trim()); }).filter(Boolean);
  var bebidas = [];
  if (p.bebidasRomero) bebidas.push('ROMERO: ' + M(p.bebidasRomero));
  if (p.bebidasConsignadas) bebidas.push('CONSIGNADAS: ' + M(p.bebidasConsignadas));
  if (p.bebidasCliente) bebidas.push('CLIENTE: ' + M(p.bebidasCliente));
  var energia = M(p.pontoEnergia === 'NAO' ? 'NÃO' : p.pontoEnergia) || 'NÃO';
  return {
    proposta: M(p.proposta),
    ocasiao: M(frase || p.tipo || p.evento),
    cliente: M(p.cliente || p.nome),
    dia: p.data ? fd(p.data) : '',
    convidados: String(p.convidados || ''),
    local: M(p.local),
    transporte: M(p.transporte) || 'POR CONTA DO COLABORADOR',
    pecas: M(p.pecas), cerimonial: M(p.cerimonial), decorador: M(p.decorador), buffet: M(p.buffet), layout: M(p.layout),
    energia: energia,
    chegada: typeof prodChegada === 'function' ? hora(prodChegada(p)) : hora(p.hrChegadaEquipe),
    horario: horario,
    horaExtra: he ? 'R$ ' + he : '',
    // listas: uma por linha, começando na linha de baixo do rótulo
    equipe: equipe.length ? equipe : '',
    bebidas: bebidas.length ? bebidas : '',
    bebRomero: M(p.bebidasRomero), bebCliente: M(p.bebidasCliente), bebCons: M(p.bebidasConsignadas),
    cardapio: String(p.cardapio || '').split('\n').map(function(l) { return M(l.trim()); }).filter(Boolean), // tudo maiúsculo (12-14)
  };
}

// Escreve os valores depois dos rótulos, parágrafo por parágrafo. Cada
// rótulo vale do ":" até a próxima quebra de linha (o que já estava ali,
// tipo "POR CONTA DO COLABORADOR" ou "NAO", sai).
function _pwordPreencher(xml, vals) {
  var esc = function(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var feitos = {};
  return xml.replace(/<w:p[ >][\s\S]*?<\/w:p>/g, function(p) {
    // Texto do parágrafo com as quebras (<w:br/> = "\n") e onde cada letra está no XML.
    var mapa = [], t = '';
    for (var j = 0; j < p.length; j++) {
      if (p.charAt(j) === '<') {
        var fim = p.indexOf('>', j);
        var tag = p.slice(j, fim + 1);
        if (/^<w:(br|cr)\b[^>]*\/>$/.test(tag) && !/w:type="page"/.test(tag)) { mapa.push({ pos: j, len: tag.length }); t += '\n'; }
        else if (/^<w:tab\/>$/.test(tag)) { mapa.push({ pos: j, len: tag.length }); t += '\t'; }
        j = fim; continue;
      }
      if (p.charAt(j) === '&') { var f2 = p.indexOf(';', j); mapa.push({ pos: j, len: f2 + 1 - j }); t += '?'; j = f2; continue; }
      mapa.push({ pos: j, len: 1 }); t += p.charAt(j);
    }
    var achados = [];
    _PWORD_CAMPOS.forEach(function(cp) {
      if (feitos[cp[1]]) return;
      var re = new RegExp('(^|\\n)[ \\t]*(' + cp[0].source + ')[ \\t]*:', 'g'), m;
      while ((m = re.exec(t))) {
        var dois = m.index + m[0].length - 1; // posição do ":"
        if (achados.some(function(a) { return a.dois === dois; })) continue;
        var fimReg = t.indexOf('\n', dois + 1);
        if (fimReg === -1) fimReg = t.length;
        achados.push({ dois: dois, fimReg: fimReg, chave: cp[1], negrito: !!cp[2] });
        feitos[cp[1]] = true;
        break;
      }
    });
    if (!achados.length) return p;
    // Rótulo mais longo ganha ("HORA EXTRA" x "HORARIO FESTA" não colidem; DIA
    // só no começo da linha). De trás pra frente, pra não mexer nas posições.
    achados.sort(function(a, b) { return b.dois - a.dois; });
    var np = p;
    achados.forEach(function(a) {
      var v = vals[a.chave];
      // Apaga o que havia depois do ":" até o fim da linha.
      for (var k = a.fimReg - 1; k > a.dois; k--) { var mm = mapa[k]; np = np.slice(0, mm.pos) + np.slice(mm.pos + mm.len); }
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return;
      // Formatação do run do rótulo (sem negrito pro valor).
      var posDois = mapa[a.dois].pos;
      var iniRun = Math.max(np.lastIndexOf('<w:r>', posDois), np.lastIndexOf('<w:r ', posDois));
      var runIni = np.slice(iniRun, posDois);
      var rpr = (/<w:rPr>[\s\S]*?<\/w:rPr>/.exec(runIni) || [''])[0];
      if (!a.negrito) rpr = rpr.replace(/<w:b\/>|<w:bCs\/>|<w:b w:val="[^"]*"\/>|<w:bCs w:val="[^"]*"\/>/g, '');
      var linhas = Array.isArray(v) ? v : [v];
      var corpo = (Array.isArray(v) ? '<w:br/>' : '<w:t xml:space="preserve"> </w:t>') +
        linhas.map(function(l) { return '<w:t xml:space="preserve">' + esc(l) + '</w:t>'; }).join('<w:br/>');
      var ins = '</w:t></w:r><w:r>' + rpr + corpo + '</w:r><w:r>' + (/<w:rPr>[\s\S]*?<\/w:rPr>/.exec(runIni) || [''])[0] + '<w:t xml:space="preserve">';
      var depois = posDois + mapa[a.dois].len;
      np = np.slice(0, depois) + ins + np.slice(depois);
    });
    return np;
  });
}

function importarModeloProducaoWord(inputEl, depois) {
  var file = inputEl.files && inputEl.files[0];
  if (!file) return;
  if (file.size > 15 * 1024 * 1024) { alert2('Arquivo grande demais para o modelo.', 'error'); inputEl.value = ''; return; }
  var reader = new FileReader();
  reader.onload = function(e) {
    var bytes = new Uint8Array(e.target.result);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    D.producaoTemplateDocx = { base64: btoa(bin), nome: file.name, tamanho: file.size, importadoEm: new Date().toISOString() };
    alert2('Salvando o modelo da Produção...');
    Promise.resolve(window.svFirebase ? window.svFirebase('producaoTemplateDocx') : null).then(function() {
      alert2('Modelo da Produção salvo no sistema: ' + file.name);
      if (typeof rProducoes === 'function') rProducoes();
    });
    if (typeof rProducoes === 'function') rProducoes();
    if (depois) gerarWordProducao(depois);
  };
  reader.onerror = function() { alert2('Erro ao ler o arquivo.', 'error'); };
  reader.readAsArrayBuffer(file);
  inputEl.value = '';
}

// Barra no topo da lista: modelo em uso + importar/substituir.
function producaoModeloBarraHTML() {
  var tpl = D.producaoTemplateDocx;
  return '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:10px 14px;margin-bottom:12px">' +
    '<span style="font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px">Modelo Word da Produção</span>' +
    (tpl ? '<span style="font-size:12px;color:var(--green)">' + String(tpl.nome || 'modelo.docx').replace(/</g, '&lt;') + '</span>'
         : '<span style="font-size:12px;color:var(--text3)">Nenhum modelo importado.</span>') +
    '<label class="btn-sm" style="background:var(--bg3);cursor:pointer;margin-left:auto">' + (tpl ? 'Substituir modelo' : 'Importar modelo') +
      '<input type="file" accept=".docx" onchange="importarModeloProducaoWord(this)" style="display:none"></label>' +
  '</div>';
}

function gerarWordProducao(id) {
  var p = (D.producoes || []).find(function(x) { return x.id === id; });
  if (!p) return;
  var tpl = D.producaoTemplateDocx;
  if (!tpl || !tpl.base64) {
    // Sem modelo: pede o arquivo e já gera em seguida.
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.docx';
    inp.onchange = function() { importarModeloProducaoWord(inp, id); };
    alert2('Escolha o modelo Word da Produção (ex.: MODELO PRODUÇÃO.docx) — ele fica salvo para as próximas.');
    inp.click();
    return;
  }
  if (!window.PizZip) { alert2('Biblioteca de Word ainda não carregou — aguarde e tente de novo.', 'error'); return; }
  try {
    var zip = new PizZip(Uint8Array.from(atob(tpl.base64), function(c) { return c.charCodeAt(0); }));
    var f = zip.file('word/document.xml');
    zip.file('word/document.xml', _pwordPreencher(f.asText(), _pwordValores(p)));
    var nome = nomeArquivoPadrao(p.proposta, 'PRODUCAO ' + (p.cliente || p.evento || ''), p.data);
    if (typeof docxDefinirTitulo === 'function') docxDefinirTitulo(zip, nome);
    var blob = new Blob([zip.generate({ type: 'arraybuffer' })], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function() { URL.revokeObjectURL(a.href); }, 60000);
    alert2('Produção em Word gerada!');
  } catch (e) {
    console.error(e);
    alert2('Erro ao gerar a Produção em Word: ' + (e && e.message || e), 'error');
  }
}
