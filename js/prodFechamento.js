// ─── FOLHA DE FECHAMENTO (papel) A PARTIR DA PRODUÇÃO — 12-14 ───────────────
// Mesmo modelo da tela "Folhas para imprimir" do Sistema Separação (MODELO
// FECHAMENTO): cabeçalho + Folha do Coordenador (Bebidas Romero, Fechamento
// interno) e Folha do Cliente (Bebidas cliente/consignadas, Copos e
// decoração, hora extra). Itens = Folha de Separação desta produção;
// consumo/quebras/retorno ficam em branco pro coordenador preencher na festa.
// A folha é editável na tela (texto, linhas); nada disso é gravado.

var _pfechProdId = null;
var _pfechPreencher = true; // quantidade inicial = qtd da Folha de Separação

var _PFECH_CSS =
  '.fimp-pagina{background:#fff;color:#000;font-family:Calibri,Arial,sans-serif;max-width:794px;margin:0 auto 24px;padding:28px 32px;box-shadow:0 1px 4px rgba(0,0,0,.15);box-sizing:border-box}' +
  '.fimp-topo{display:flex;gap:14px;align-items:flex-start;margin-bottom:26px}' +
  '.fimp-logo{width:96px;flex-shrink:0}' +
  '.fimp-quadro,.fimp-tabela{border-collapse:collapse;width:100%}' +
  '.fimp-quadro td{border:1px solid #000;padding:3px 6px;font-size:13px}' +
  '.fimp-quadro td:first-child:not([colspan]){width:64%}' +
  '.fimp-titulo{text-align:center;font-weight:700;font-size:13px;margin:22px 0 8px}' +
  '.fimp-tabela th,.fimp-tabela td{border:1px solid #000;padding:2px 6px;font-size:12px;text-align:center;height:18px}' +
  '.fimp-tabela th{font-weight:700}' +
  '.fimp-tabela td:first-child{position:relative}' +
  '.fimp-linha{display:inline-block;flex:1;border-bottom:1px solid #000;min-width:60%;height:14px;vertical-align:bottom}' +
  '.fimp-obs{display:flex;gap:4px;align-items:flex-end;margin-top:18px;font-size:12px}' +
  '.fimp-he{margin-top:24px;font-size:12px}' +
  '.fimp-he-op{margin:4px 0 0 60px;font-weight:700}' +
  '.fimp-he .fimp-linha{min-width:30%;margin-left:6px}' +
  '.fimp-assinaturas{display:flex;gap:40px;justify-content:center;margin-top:50px;font-size:12px;font-weight:700;text-align:center}' +
  '.fimp-assinaturas>div{flex:1;max-width:260px}' +
  '.fimp-assinaturas .fimp-linha{display:block;width:100%;margin-bottom:6px}' +
  '.fimp-pagina[contenteditable]:focus{outline:2px dashed #888;outline-offset:4px}' +
  '.fimp-x{position:absolute;left:-26px;top:50%;transform:translateY(-50%);width:20px;height:20px;padding:0;border:none;border-radius:50%;background:#e5e7eb;color:#374151;font-size:14px;line-height:20px;cursor:pointer}' +
  '.fimp-acoes{display:flex;gap:8px;margin-top:6px}' +
  '@media print{@page{size:A4;margin:10mm}body{margin:0}.no-print{display:none!important}' +
  '.fimp-pagina{box-shadow:none;margin:0;padding:0;max-width:none;page-break-after:always;break-after:page}' +
  '.fimp-pagina:last-child{page-break-after:auto;break-after:auto}}';

function _pfechNorm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); }
function _pfechMai(v) { return (v === undefined || v === null ? '' : String(v)).toLocaleUpperCase('pt-BR'); }
function _pfechEsc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function _pfechHora(h) { return _pfechMai(h).replace(':', 'H'); }

function _pfechContrato(p) {
  return p && p.contratoId ? (D.contratos || []).find(function(c) { return c.id === p.contratoId; }) || null : null;
}

// "no aniversário de 70 anos de William" → "ANIVERSÁRIO DE 70 ANOS DE WILLIAM"
function _pfechEvento(p, c) {
  var f = c && c.eventoFrase ? String(c.eventoFrase).replace(/^(no|na|nos|nas|em uma?)\s+/i, '') : '';
  return f || p.tipo || p.evento || '';
}

// Grupo do item na folha (mesma regra do Sistema Separação, _grupoFolhaItem).
function _pfechGrupo(nome, catFolha, forn, bebidasPor) {
  var cat = _pfechNorm(typeof categoriaAtualDoInsumo === 'function' ? categoriaAtualDoInsumo(nome, catFolha) : catFolha);
  if (cat.indexOf('copo') !== -1 || cat.indexOf('decor') !== -1) return 'copos';
  if (forn === 'cliente' || forn === 'terceiro') return 'cliente';
  if (forn === 'consignado') return 'consignado';
  if (forn) return 'romero';
  if (/destilad|bebidas? alcoo|vinho|espumante|cerveja|licor|aperitiv/.test(cat) && !/sem alcool|nao alcoo/.test(cat)) {
    return bebidasPor === 'cliente' ? 'cliente' : bebidasPor === 'consignadas' ? 'consignado' : 'romero';
  }
  return 'insumos';
}

// "VODKA ABSOLUT 1000ML" → { nome: 'VODKA', marca: 'ABSOLUT 1000ML' } só
// para bebidas; o resto fica com o nome inteiro.
function _pfechNomeMarca(nome) {
  var ins = typeof buscarInsumoPorNome === 'function' ? buscarInsumoPorNome(nome) : null;
  var marca = ins && ins.marca ? String(ins.marca) : '';
  if (marca) return { nome: nome.replace(new RegExp('\\s*' + marca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*', 'i'), ' ').trim() || nome, marca: marca };
  var m = /^(VODKA|GIN|GIM|WHISKY|WHISKEY|RUM|TEQUILA|CACHA[CÇ]A|ESPUMANTE|VINHO|CERVEJA|LICOR|APEROL|CAMPARI|VERMUTE?|SAQU[EÊ])\s+(.+)$/i.exec(String(nome).trim());
  return m ? { nome: m[1], marca: m[2] } : { nome: nome, marca: '' };
}

function _pfechUnidade(nome) {
  var ins = typeof buscarInsumoPorNome === 'function' ? buscarInsumoPorNome(nome) : null;
  var u = String((ins && (ins.unidadeCompra || ins.unidade)) || '').toUpperCase();
  return /^(KG|G|L|LT|ML)$/.test(u) ? u : 'UN';
}

// Itens da Folha de Separação desta produção, por grupo.
function _pfechItens(p) {
  var sep = (D.separacoes || []).find(function(s) { return s.producaoId === p.id; });
  var c = _pfechContrato(p);
  var bebidasPor = (c && c.bebidasPor) || '';
  var grupos = { romero: [], insumos: [], cliente: [], consignado: [], copos: [] };
  if (!sep) return { sep: null, grupos: grupos };
  Object.keys(sep.itens || {}).forEach(function(cat) {
    if (/hortifrut/.test(_pfechNorm(cat))) return; // hortifruti não entra na folha de papel
    Object.keys(sep.itens[cat] || {}).forEach(function(nome) {
      var catAtual = typeof categoriaAtualDoInsumo === 'function' ? categoriaAtualDoInsumo(nome, cat) : cat;
      if (/hortifrut/.test(_pfechNorm(catAtual))) return;
      var qtd = Number(sep.itens[cat][nome]) || 0;
      var forn = ((sep.fornecedores || {})[cat] || {})[nome] || '';
      var g = _pfechGrupo(nome, cat, forn, bebidasPor);
      var nm = _pfechNomeMarca(nome);
      grupos[g].push({
        nome: g === 'insumos' || g === 'copos' ? nome : nm.nome,
        marca: nm.marca,
        inicial: qtd ? String(qtd).replace('.', ',') + ' ' + _pfechUnidade(nome) : '',
      });
    });
  });
  Object.keys(grupos).forEach(function(k) { grupos[k].sort(function(a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); }); });
  return { sep: sep, grupos: grupos };
}

// Botão na lista de produções.
function abrirFechamentoProducao(prodId) {
  _pfechProdId = prodId;
  setProdView('fechamento');
}

function rFechamentoProducao() {
  var el = document.getElementById('prodview-fechamento');
  if (!el) return;
  var p = (D.producoes || []).find(function(x) { return x.id === _pfechProdId; });
  if (!p) { el.innerHTML = '<div class="sec" style="padding:16px">Produção não encontrada.</div>'; return; }
  var dados = _pfechItens(p);
  var aviso = dados.sep ? '' :
    '<div style="background:var(--bg3);border:1px solid var(--amber);border-radius:var(--radius);padding:10px 12px;font-size:12px;color:var(--text2);margin-bottom:12px">' +
    'Esta produção ainda não tem Folha de Separação — as tabelas saem com linhas em branco. Gere a folha em Produção → Separação para os itens entrarem sozinhos.</div>';
  el.innerHTML =
    '<div class="no-print" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">' +
      '<button class="btn" onclick="setProdView(\'lista\')" style="background:var(--bg3)">Voltar</button>' +
      '<div><div style="font-size:14px;font-weight:600">Folha de Fechamento</div>' +
      '<div style="font-size:11px;color:var(--text3)">' + _pfechEsc((p.cliente || p.nome || p.evento || '') + ' · ' + (fd(p.data) || '')) + ' · clique no texto para ajustar antes de imprimir</div></div>' +
      '<label style="display:flex;gap:6px;align-items:center;font-size:12px;margin-left:auto;cursor:pointer">' +
        '<input type="checkbox" style="width:auto;margin:0" ' + (_pfechPreencher ? 'checked' : '') + ' onchange="_pfechPreencher=this.checked;rFechamentoProducao()"> Preencher quantidade inicial</label>' +
      '<button class="btn" onclick="rFechamentoProducao()" style="background:var(--bg3)" title="Desfaz o que foi editado na tela">Refazer</button>' +
      '<button class="btn" onclick="imprimirFechamentoProducao()" style="background:var(--blue-solid);color:#fff">Imprimir</button>' +
    '</div>' + aviso +
    '<style>' + _PFECH_CSS + '</style>' +
    '<div id="pfech-folhas">' + _pfechPaginasHTML(p, dados.grupos, true) + '</div>';
}

function _pfechPaginasHTML(p, grupos, naTela) {
  var e = function(v) { return _pfechEsc(_pfechMai(v)); };
  var c = _pfechContrato(p);
  var hora = [p.hrInicio && _pfechHora(p.hrInicio), p.hrFim && _pfechHora(p.hrFim)].filter(Boolean).join(' ÀS ');
  var logo = new URL('icons/folha-logo-topo.png', location.href).href;
  var cabecalho =
    '<div class="fimp-topo">' +
      '<img class="fimp-logo" src="' + logo + '" alt="">' +
      '<table class="fimp-quadro">' +
        '<tr><td>CLIENTE: ' + e(p.cliente || p.nome) + '</td><td>DATA: ' + e(p.data ? fd(p.data) : '') + '</td></tr>' +
        '<tr><td>EVENTO: ' + e(_pfechEvento(p, c)) + '</td><td>CONTRATO: ' + e(p.proposta || (c && c.proposta)) + '</td></tr>' +
        '<tr><td colspan="2">LOCAL: ' + e(p.local) + '</td></tr>' +
        '<tr><td colspan="2">HORA INÍCIO: ' + e(hora) + '</td></tr>' +
        '<tr><td>CONVIDADOS PORTARIA: ' + e(p.convidados) + '</td><td>CONVIDADOS FINAL: </td></tr>' +
      '</table>' +
    '</div>';
  var xLinha = naTela ? '<button class="fimp-x no-print" contenteditable="false" title="Remover linha" onclick="_pfechRemover(this,\'tr\')">&times;</button>' : '';
  var tabela = function(titulo, cols, linhas, celulas) {
    var corpo = (linhas.length ? linhas.map(celulas) : [0, 1, 2].map(function() { return cols.map(function() { return ''; }); }));
    return '<div class="fimp-bloco">' +
      '<div class="fimp-titulo">' + _pfechEsc(titulo.toUpperCase()) + '</div>' +
      '<table class="fimp-tabela"><tr>' + cols.map(function(x) { return '<th>' + _pfechEsc(x) + '</th>'; }).join('') + '</tr>' +
      corpo.map(function(cs) {
        return '<tr>' + cs.map(function(v, k) { return '<td>' + (k === 0 ? xLinha : '') + e(v) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</table>' +
      (naTela ? '<div class="fimp-acoes no-print" contenteditable="false">' +
        '<button class="btn-sm" onclick="_pfechAdicionarLinha(this)">+ Linha</button>' +
        '<button class="btn-sm" onclick="_pfechRemover(this,\'.fimp-bloco\')">Remover tabela</button></div>' : '') +
      '</div>';
  };
  var ini = function(l) { return _pfechPreencher ? l.inicial : ''; };
  var bebidas = function(l) { return [l.nome, l.marca, ini(l), '']; };
  var obs = '<div class="fimp-obs"><strong>OBSERVAÇÕES:</strong><span class="fimp-linha"></span></div>' +
    '<div class="fimp-obs"><span class="fimp-linha"></span></div>';
  var he = String(p.horaExtra || (c && c.horaExtra) || '').replace(/^R\$\s*/, '');
  var valorHE = he ? ' (VALOR DE CADA HORA EXTRA R$ ' + _pfechEsc(he) + ')' : '';
  var edit = naTela ? ' contenteditable="true" spellcheck="false"' : '';
  return '<div class="fimp-pagina"' + edit + '>' + cabecalho +
      tabela('Bebidas Romero', ['BEBIDAS', 'MARCAS', 'QUANTIDADE INICIAL', 'CONSUMO'], grupos.romero, bebidas) +
      tabela('Fechamento interno', ['PRODUTO', 'QUANTIDADE INICIAL', 'CONSUMO', 'RETORNO'], grupos.insumos, function(l) { return [l.nome, ini(l), '', '']; }) +
      obs +
      '<div class="fimp-assinaturas"><div><span class="fimp-linha"></span>Assinatura Coordenação</div></div>' +
    '</div>' +
    '<div class="fimp-pagina"' + edit + '>' + cabecalho +
      (grupos.cliente.length ? tabela('Bebidas cliente', ['BEBIDAS', 'MARCAS', 'QUANTIDADE INICIAL', 'CONSUMO'], grupos.cliente, bebidas) : '') +
      (grupos.consignado.length ? tabela('Bebidas consignadas', ['BEBIDAS', 'MARCAS', 'QUANTIDADE INICIAL', 'CONSUMO'], grupos.consignado, bebidas) : '') +
      tabela('Copos e decoração', ['MODELO', 'QUANTIDADE INICIAL', 'QUEBRAS'], grupos.copos, function(l) { return [l.nome, ini(l), '']; }) +
      '<div class="fimp-he">' +
        '<strong>O EVENTO TEVE HORA EXTRA?</strong>' +
        '<div class="fimp-he-op">&#9675; NÃO</div>' +
        '<div class="fimp-he-op">&#9675; SIM</div>' +
        '<div style="margin-top:14px"><strong>HORA EXTRA' + valorHE + ':</strong><span class="fimp-linha"></span></div>' +
      '</div>' + obs +
      '<div class="fimp-assinaturas">' +
        '<div><span class="fimp-linha"></span>Assinatura Coordenação</div>' +
        '<div><span class="fimp-linha"></span>Assinatura Cerimonial / Cliente</div>' +
      '</div>' +
    '</div>';
}

function _pfechRemover(btn, seletor) {
  var alvo = btn.closest(seletor);
  if (alvo) alvo.remove();
}
function _pfechAdicionarLinha(btn) {
  var bloco = btn.closest('.fimp-bloco');
  var tab = bloco && bloco.querySelector('.fimp-tabela');
  if (!tab) return;
  var n = tab.rows[0] ? tab.rows[0].cells.length : 1;
  var tr = tab.insertRow(-1);
  for (var i = 0; i < n; i++) {
    var td = tr.insertCell(-1);
    if (i === 0) td.innerHTML = '<button class="fimp-x no-print" contenteditable="false" title="Remover linha" onclick="_pfechRemover(this,\'tr\')">&times;</button>';
  }
}

// Imprime o que está na tela (com o que ela ajustou), sem os botões.
function imprimirFechamentoProducao() {
  var cont = document.getElementById('pfech-folhas');
  if (!cont) return;
  var copia = cont.cloneNode(true);
  copia.querySelectorAll('.no-print').forEach(function(x) { x.remove(); });
  copia.querySelectorAll('[contenteditable]').forEach(function(x) { x.removeAttribute('contenteditable'); x.removeAttribute('spellcheck'); });
  var p = (D.producoes || []).find(function(x) { return x.id === _pfechProdId; }) || {};
  var w = window.open('', '_blank');
  if (!w) { alert2('O navegador bloqueou a janela de impressão — libere pop-ups para este site.', 'error'); return; }
  w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' +
    _pfechEsc('Fechamento - ' + (p.cliente || p.nome || p.evento || '') + ' - ' + (fd(p.data) || '')) + '</title>' +
    '<style>body{background:#fff;margin:0;padding:16px}' + _PFECH_CSS + '</style></head><body>' + copia.innerHTML +
    '<script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script></body></html>');
  w.document.close();
}
