// ─── RELATÓRIO DE RECEITAS (Contas a Receber · Sintético, pedido 12-07) ─────
// Imprime o que foi vendido, recebido, pendente e atrasado no período e na
// busca já aplicados na tela. Só consulta: não grava nada.
// Filtros: situação (tudo / recebido / em aberto / só pendente / só
// atrasado), por evento ou por parcela, com ou sem Fechamento.

var FIN_REL_KEY = 'finRelReceitasFiltro';

function _finRelModalEl() {
  var el = document.getElementById('mfinrel');
  if (el) return el;
  el = document.createElement('div');
  el.className = 'modal-overlay';
  el.id = 'mfinrel';
  el.innerHTML = '<div class="modal" style="max-width:460px;width:95%">' +
    '<div class="modal-head"><span class="modal-title">Relatório de receitas</span>' +
    '<button class="modal-close" onclick="closeM(\'mfinrel\')">×</button></div>' +
    '<div id="mfinrel-corpo" style="padding:14px 18px"></div></div>';
  document.body.appendChild(el);
  return el;
}

function finRelatorioAbrir() {
  _finRelModalEl();
  var cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(FIN_REL_KEY) || '{}') || {}; } catch (e) { cfg = {}; }
  var sit = cfg.situacao || 'tudo', nivel = cfg.nivel || 'evento', fch = cfg.fechamento !== false;
  var ini = (document.getElementById('fins-data-ini') || {}).value || '';
  var fim = (document.getElementById('fins-data-fim') || {}).value || '';
  var busca = ((document.getElementById('fin-busca') || {}).value || '').trim();
  var radio = function(nome, valor, atual, txt, sub) {
    return '<label style="display:flex;gap:8px;align-items:flex-start;padding:5px 0;cursor:pointer;font-size:13px;color:var(--text)">' +
      '<input type="radio" name="' + nome + '" value="' + valor + '"' + (valor === atual ? ' checked' : '') + ' style="margin-top:3px">' +
      '<span>' + txt + (sub ? '<div style="font-size:11px;color:var(--text3)">' + sub + '</div>' : '') + '</span></label>';
  };
  var tit = function(t) { return '<div style="font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin:12px 0 2px">' + t + '</div>'; };
  document.getElementById('mfinrel-corpo').innerHTML =
    '<div style="font-size:12px;color:var(--text2);background:var(--bg3);border-radius:var(--radius);padding:8px 10px">' +
      'Período da tela: <b>' + (ini || fim ? (ini ? fd(ini) : 'início') + ' até ' + (fim ? fd(fim) : 'hoje em diante') : 'todos os eventos') + '</b>' +
      (busca ? '<br>Busca: <b>' + _finRelEsc(busca) + '</b>' : '') +
      '<div style="font-size:11px;color:var(--text3);margin-top:2px">Pela data do evento. Para mudar, ajuste o filtro da tela antes.</div></div>' +
    tit('Mostrar') +
    radio('finrel-sit', 'tudo', sit, 'Tudo (vendido)', 'todos os eventos do período, com recebido, pendente e atrasado') +
    radio('finrel-sit', 'recebido', sit, 'Só o recebido') +
    radio('finrel-sit', 'aberto', sit, 'Só em aberto', 'pendente + atrasado') +
    radio('finrel-sit', 'pendente', sit, 'Só pendente', 'ainda dentro do vencimento') +
    radio('finrel-sit', 'atrasado', sit, 'Só atrasado') +
    tit('Detalhe') +
    radio('finrel-nivel', 'evento', nivel, 'Uma linha por evento') +
    radio('finrel-nivel', 'parcela', nivel, 'Uma linha por parcela', 'vencimento, valor, pago em e situação de cada parcela') +
    '<label style="display:flex;gap:8px;align-items:center;margin-top:10px;font-size:13px;color:var(--text);cursor:pointer">' +
      '<input type="checkbox" id="finrel-fch"' + (fch ? ' checked' : '') + '> Incluir o Fechamento</label>' +
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">' +
      '<button class="btn" onclick="closeM(\'mfinrel\')" style="background:var(--bg3)">Cancelar</button>' +
      '<button class="btn" onclick="finRelatorioGerar()" style="background:var(--blue);color:#fff">Gerar e imprimir</button>' +
    '</div>';
  openM('mfinrel');
}

function _finRelEsc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function _finRelR2(v) { return Math.round((Number(v) || 0) * 100) / 100; }

// Situação de uma parcela para o relatório: recebido / pendente / atrasado
// (aguardando aprovação conta como em aberto; sem cobrança fica de fora).
function _finRelParcela(p, hoje) {
  var s = _finSituacaoParcela(p, hoje).txt;
  if (s === 'Sem cobrança') return null;
  var recebido = 0, aberto = 0;
  if (p.status === 'pago') recebido = p.valorPago != null ? Number(p.valorPago) || 0 : Number(p.valorNum) || 0;
  else {
    recebido = Number(p.recebidoParcial) || 0;
    aberto = Math.max(0, (Number(p.valorNum) || 0) - recebido);
  }
  var v = _finVencimentoEfetivo(p);
  var atrasado = p.status !== 'pago' && v && v < hoje;
  return {
    p: p, situacao: p.status === 'pago' ? 'Recebido' : s === 'Aguardando aprovação' ? 'Aguardando aprovação' : atrasado ? 'Atrasado' : 'Pendente',
    previsto: p.isRecebidoAMais ? 0 : (p.valorOriginal !== undefined ? Number(p.valorOriginal) || 0 : Number(p.valorNum) || 0),
    recebido: _finRelR2(recebido),
    pendente: atrasado ? 0 : _finRelR2(aberto),
    atrasado: atrasado ? _finRelR2(aberto) : 0,
    venc: v,
  };
}

function _finRelDados(incluirFch) {
  var hoje = new Date().toISOString().slice(0, 10);
  var ini = (document.getElementById('fins-data-ini') || {}).value || '';
  var fim = (document.getElementById('fins-data-fim') || {}).value || '';
  var noPeriodo = function(d) { return (!ini || (d && d >= ini)) && (!fim || (d && d <= fim)); };
  var grupos = _finAgruparEventos((D.financeiro || []).filter(_finBateBusca).filter(function(f) { return noPeriodo(f.data); }));
  var semParc = {};
  var eventos = [];
  _finContratosSemParcelas().forEach(function(c) {
    if (!noPeriodo(c.data) || !_finBateBusca({ contratoId: c.id, contrato: c.nome, evento: c.nomeEvento || c.nome })) return;
    semParc[c.id] = true;
    var valor = _finValorDoContrato(c);
    var venc = _finVencIntegral(c);
    var atras = venc && venc < hoje;
    var linha = { situacao: atras ? 'Atrasado' : 'Pendente', previsto: valor, recebido: 0, pendente: atras ? 0 : valor, atrasado: atras ? valor : 0, venc: venc,
      p: { descricao: 'Valor integral do contrato (sem parcelas)' } };
    eventos.push({ data: c.data || '', nome: c.nomeEvento || c.nome || '—', vendido: valor, parcelas: [linha] });
  });
  Object.keys(grupos).forEach(function(k) {
    var g = grupos[k];
    var c = _finContratoDoGrupo(g);
    if (c && semParc[c.id]) return;
    var valorContrato = c ? _finValorDoContrato(c) : 0;
    var vendido = valorContrato || g.parcelas.reduce(function(s, p) { return s + _finValorNoContrato(p); }, 0);
    var lista = g.parcelas.slice();
    if (incluirFch && g.pFch) {
      var rec = _finFechamentoDoGrupo(g);
      vendido += (rec && rec.totalExtras) || Number(g.pFch.valorNum) || 0;
      lista.push(g.pFch);
    }
    var linhas = lista.map(function(p) { return _finRelParcela(p, hoje); }).filter(Boolean)
      .sort(function(a, b) { return (a.venc || '9999').localeCompare(b.venc || '9999'); });
    eventos.push({ data: g.data || '', nome: (c && (c.nomeEvento || c.nome)) || g.nome || '—', vendido: _finRelR2(vendido), parcelas: linhas });
  });
  eventos.forEach(function(ev) {
    ev.recebido = _finRelR2(ev.parcelas.reduce(function(s, l) { return s + l.recebido; }, 0));
    ev.pendente = _finRelR2(ev.parcelas.reduce(function(s, l) { return s + l.pendente; }, 0));
    ev.atrasado = _finRelR2(ev.parcelas.reduce(function(s, l) { return s + l.atrasado; }, 0));
  });
  eventos.sort(function(a, b) { return (a.data || '').localeCompare(b.data || '') || a.nome.localeCompare(b.nome); });
  return { eventos: eventos, ini: ini, fim: fim };
}

function finRelatorioGerar() {
  var sel = function(n) { var el = document.querySelector('input[name="' + n + '"]:checked'); return el ? el.value : ''; };
  var cfg = { situacao: sel('finrel-sit') || 'tudo', nivel: sel('finrel-nivel') || 'evento', fechamento: !!(document.getElementById('finrel-fch') || {}).checked };
  try { localStorage.setItem(FIN_REL_KEY, JSON.stringify(cfg)); } catch (e) {}
  // Abre já, dentro do clique (senão o navegador bloqueia a janela).
  var w = window.open('');
  if (!w) { alert2('Permita pop-ups para imprimir o relatório.', 'error'); return; }
  var dados = _finRelDados(cfg.fechamento);
  var passa = {
    tudo: function() { return true; },
    recebido: function(l) { return l.recebido > 0.009; },
    aberto: function(l) { return l.pendente + l.atrasado > 0.009; },
    pendente: function(l) { return l.pendente > 0.009; },
    atrasado: function(l) { return l.atrasado > 0.009; },
  }[cfg.situacao];
  var eventos = dados.eventos.map(function(ev) {
    var ls = ev.parcelas.filter(passa);
    return ls.length || cfg.situacao === 'tudo' ? Object.assign({}, ev, { filtradas: ls }) : null;
  }).filter(Boolean);
  closeM('mfinrel');
  w.document.open();
  w.document.write(_finRelHTML(eventos, dados, cfg));
  w.document.close();
}

function _finRelHTML(eventos, dados, cfg) {
  var R = function(v) { return v > 0.009 ? fR(v) : '—'; };
  var nomes = { tudo: 'Tudo (vendido)', recebido: 'Só o recebido', aberto: 'Só em aberto (pendente + atrasado)', pendente: 'Só pendente', atrasado: 'Só atrasado' };
  var periodo = dados.ini || dados.fim ? (dados.ini ? fd(dados.ini) : 'início') + ' a ' + (dados.fim ? fd(dados.fim) : 'em diante') : 'Todos os eventos';
  var busca = ((document.getElementById('fin-busca') || {}).value || '').trim();
  // Colunas de valor conforme o filtro: só faz sentido mostrar o que foi pedido.
  var cols = cfg.situacao === 'recebido' ? ['recebido'] : cfg.situacao === 'pendente' ? ['pendente'] : cfg.situacao === 'atrasado' ? ['atrasado']
    : cfg.situacao === 'aberto' ? ['pendente', 'atrasado'] : ['vendido', 'recebido', 'pendente', 'atrasado'];
  var rot = { vendido: 'Vendido', recebido: 'Recebido', pendente: 'Pendente', atrasado: 'Atrasado' };
  var tot = { vendido: 0, recebido: 0, pendente: 0, atrasado: 0 };
  var soma = function(ls, k) { return _finRelR2(ls.reduce(function(s, l) { return s + l[k]; }, 0)); };
  var corpo = '';
  if (cfg.nivel === 'evento') {
    corpo = '<table><thead><tr><th>Data</th><th>Evento</th>' + cols.map(function(c) { return '<th class="n">' + rot[c] + '</th>'; }).join('') + '</tr></thead><tbody>' +
      eventos.map(function(ev) {
        var v = { vendido: ev.vendido, recebido: soma(ev.filtradas, 'recebido'), pendente: soma(ev.filtradas, 'pendente'), atrasado: soma(ev.filtradas, 'atrasado') };
        Object.keys(tot).forEach(function(k) { tot[k] += v[k]; });
        return '<tr><td class="d">' + (fd(ev.data) || '—') + '</td><td>' + _finRelEsc(ev.nome) + '</td>' +
          cols.map(function(c) { return '<td class="n ' + c + '">' + R(v[c]) + '</td>'; }).join('') + '</tr>';
      }).join('') +
      '</tbody><tfoot><tr><td></td><td>Total (' + eventos.length + ' evento' + (eventos.length === 1 ? '' : 's') + ')</td>' +
      cols.map(function(c) { return '<td class="n">' + R(_finRelR2(tot[c])) + '</td>'; }).join('') + '</tr></tfoot></table>';
  } else {
    var colsP = cols.filter(function(c) { return c !== 'vendido'; });
    corpo = eventos.map(function(ev) {
      tot.vendido += ev.vendido;
      var ls = ev.filtradas;
      colsP.forEach(function(c) { tot[c] += soma(ls, c); });
      return '<div class="ev"><div class="evh"><span>' + (fd(ev.data) || '—') + ' · <b>' + _finRelEsc(ev.nome) + '</b></span>' +
          (cfg.situacao === 'tudo' ? '<span>Vendido ' + fR(ev.vendido) + '</span>' : '') + '</div>' +
        (ls.length ? '<table><thead><tr><th>Parcela</th><th>Vencimento</th><th class="n">Previsto</th><th>Pago em</th><th>Situação</th>' +
          colsP.map(function(c) { return '<th class="n">' + rot[c] + '</th>'; }).join('') + '</tr></thead><tbody>' +
          ls.map(function(l) {
            var p = l.p;
            var desc = p.isFechamento ? 'Fechamento' : (p.descricao || 'Parcela');
            var pagoEm = p.status === 'pago' && p.dataPagamento ? fd(p.dataPagamento) + (p.formaPagamento && typeof FORMAS_PAGAMENTO !== 'undefined' ? ' · ' + (FORMAS_PAGAMENTO[p.formaPagamento] || p.formaPagamento) : '') : '—';
            return '<tr><td>' + _finRelEsc(desc) + '</td><td class="d">' + (l.venc ? fd(l.venc) : '—') + '</td><td class="n">' + R(l.previsto) + '</td>' +
              '<td class="d">' + pagoEm + '</td><td class="s ' + l.situacao.split(' ')[0].toLowerCase() + '">' + l.situacao + '</td>' +
              colsP.map(function(c) { return '<td class="n ' + c + '">' + R(l[c]) + '</td>'; }).join('') + '</tr>';
          }).join('') + '</tbody></table>'
          : '<div class="vazio">Nenhuma parcela neste filtro.</div>') + '</div>';
    }).join('') +
    '<table class="tot"><tbody><tr><td>Total (' + eventos.length + ' evento' + (eventos.length === 1 ? '' : 's') + ')</td>' +
      (cfg.situacao === 'tudo' ? '<td class="n">Vendido ' + R(_finRelR2(tot.vendido)) + '</td>' : '') +
      colsP.map(function(c) { return '<td class="n">' + rot[c] + ' ' + R(_finRelR2(tot[c])) + '</td>'; }).join('') + '</tr></tbody></table>';
  }
  if (!eventos.length) corpo = '<div class="vazio">Nenhum evento neste período e filtro.</div>';
  var agora = new Date();
  return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório de receitas</title><style>' +
    'body{font-family:Arial,Helvetica,sans-serif;color:#222;margin:24px;font-size:12px}' +
    'h1{font-size:18px;margin:0 0 2px}.sub{color:#666;font-size:12px;margin-bottom:14px}' +
    'table{width:100%;border-collapse:collapse;margin-bottom:6px}th{text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.4px;color:#666;border-bottom:1.5px solid #999;padding:5px 6px}' +
    'td{padding:5px 6px;border-bottom:1px solid #e3e3e3;vertical-align:top}.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.d{white-space:nowrap}' +
    'tfoot td,.tot td{font-weight:700;border-top:1.5px solid #999;border-bottom:none}' +
    '.recebido{color:#2e7d32}.atrasado{color:#c62828}.pendente{color:#a66a00}' +
    '.s.recebido{color:#2e7d32}.s.atrasado{color:#c62828}.s.pendente,.s.aguardando{color:#a66a00}' +
    '.ev{margin-bottom:12px;page-break-inside:avoid}.evh{display:flex;justify-content:space-between;background:#f2f0ea;padding:5px 6px;font-size:12px}' +
    '.vazio{color:#888;padding:6px}.barra{margin-bottom:14px}.barra button{font-size:13px;padding:6px 14px;cursor:pointer}' +
    '@media print{.barra{display:none}body{margin:10mm}}' +
    '</style></head><body>' +
    '<div class="barra"><button onclick="window.print()">Imprimir</button></div>' +
    '<h1>Romero Coquetéis · Relatório de receitas</h1>' +
    '<div class="sub">Eventos: ' + periodo + ' · ' + nomes[cfg.situacao] + (cfg.fechamento ? ' · com Fechamento' : ' · sem Fechamento') +
      (busca ? ' · busca "' + _finRelEsc(busca) + '"' : '') + ' · gerado em ' + agora.toLocaleDateString('pt-BR') + ' ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '</div>' +
    corpo +
    '<script>setTimeout(function(){window.print()},300)<\/script>' +
    '</body></html>';
}
