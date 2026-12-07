// ─── PAPEL TIMBRADO DA ROMERO (pedido 12-07) ────────────────────────────────
// "Tudo o que for impresso precisa estar no papel timbrado da Romero."
// Mesmo desenho das folhas do Sistema Separação: logo verde "romero." no
// canto superior esquerdo e a marca "romero. coquetéis exclusivos" no rodapé,
// em TODAS as páginas.
//
// Uso: depois de escrever o documento na janela de impressão,
//   w.document.write(html); w.document.close(); timbrarJanela(w);
// Funciona com qualquer documento: embrulha o corpo numa tabela cujo
// cabeçalho/rodapé (thead/tfoot) se repetem em cada página — é esse espaço
// reservado que impede o texto de passar por baixo das logos fixas.

(function() {
  var TOPO = 'icons/folha-logo-topo.png';
  var RODAPE = 'icons/folha-logo-rodape.png';
  var url = function(p) { try { return new URL(p, location.href).href; } catch (e) { return p; } };
  // Deixa as logos no cache: a janela de impressão abre e imprime na hora.
  [TOPO, RODAPE].forEach(function(p) { var i = new Image(); i.src = url(p); });

  var CSS =
    '.rt-topo{display:flex;align-items:center;gap:6mm;margin:0 0 10px}' +
    '.rt-topo img{width:18mm;height:auto;display:block;flex:0 0 auto}' +
    '.rt-titulo{flex:1;min-width:0}.rt-titulo h1,.rt-titulo h2{margin:0 0 2px}' +
    '.rt-rodape{display:none}' +
    'table.rt-pag{width:100%!important;border-collapse:collapse!important;border:none!important;margin:0!important;background:none!important}' +
    'table.rt-pag>thead>tr>td,table.rt-pag>tbody>tr>td,table.rt-pag>tfoot>tr>td{padding:0!important;border:none!important;background:none!important;vertical-align:top!important}' +
    'table.rt-pag>tbody>tr{page-break-inside:auto!important;break-inside:auto!important}' +
    'table.rt-pag>thead,table.rt-pag>tfoot{display:none}' +
    '@media print{' +
      'html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '.rt-topo{position:fixed;top:0;left:0;right:0;margin:0;z-index:5}' +
      '.rt-rodape{display:block;position:fixed;bottom:0;right:0;z-index:5}' +
      '.rt-rodape img{width:30mm;height:auto;display:block}' +
      'table.rt-pag>thead{display:table-header-group}' +
      'table.rt-pag>tfoot{display:table-footer-group}' +
      '.rt-esp-topo{height:30mm}' +
      '.rt-esp-rodape{height:18mm}' +
    '}';

  // Recebe a janela (window.open) já com o documento escrito.
  window.timbrarJanela = function(w) {
    try {
      var d = w && w.document;
      if (!d || !d.body || d.querySelector('.rt-topo')) return;
      var st = d.createElement('style');
      st.textContent = CSS;
      (d.head || d.documentElement).appendChild(st);
      var tabela = d.createElement('table');
      tabela.className = 'rt-pag';
      tabela.innerHTML = '<thead><tr><td><div class="rt-esp-topo"></div></td></tr></thead>' +
        '<tbody><tr><td class="rt-conteudo"></td></tr></tbody>' +
        '<tfoot><tr><td><div class="rt-esp-rodape"></div></td></tr></tfoot>';
      var alvo = tabela.querySelector('.rt-conteudo');
      // Move o conteúdo (scripts já rodaram; mover não roda de novo).
      while (d.body.firstChild) alvo.appendChild(d.body.firstChild);
      var topo = d.createElement('div');
      topo.className = 'rt-topo';
      topo.innerHTML = '<img src="' + url(TOPO) + '" alt="romero."><div class="rt-titulo"></div>';
      // Título do documento ao lado da logo (pedido 12-07): o 1º título
      // (h1/h2/.print-title/.ft-head) e a linha de subtítulo logo abaixo dele.
      var tit = alvo.querySelector('h1, h2, .print-title, .ft-head');
      if (tit) {
        var sub = tit.nextElementSibling;
        var caixa = topo.querySelector('.rt-titulo');
        caixa.appendChild(tit);
        if (sub && /(^|\s)(sub|print-sub|ft-sub)(\s|$)/.test(sub.className || '')) caixa.appendChild(sub);
      }
      var rod = d.createElement('div');
      rod.className = 'rt-rodape';
      rod.innerHTML = '<img src="' + url(RODAPE) + '" alt="romero. coquetéis exclusivos">';
      d.body.appendChild(topo);
      d.body.appendChild(rod);
      d.body.appendChild(tabela);
    } catch (e) { console.warn('Papel timbrado:', e); }
  };
})();
