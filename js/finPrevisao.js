// ─── PREVISÃO DE RECEBIMENTOS (Contas a Receber, pedido 12-09) ─────────────
// Regime de caixa olhando pra frente: parcelas em aberto agrupadas pela data
// de VENCIMENTO (não pela data do evento) — quanto deve entrar por dia e por
// semana, e qual dia tem a maior entrada. Só consulta: não grava nada.
// Usa as mesmas regras do Relatório de receitas (_finRelDados com todos=true:
// ignora o filtro de datas e a busca da tela).
// Fica de fora: parcela "Aguardando aprovação" (o dinheiro já entrou, só falta
// o admin liberar) e o que já foi recebido. Atrasado (venceu e não entrou)
// aparece numa lista à parte, fora do total do período.

var FIN_PREV_KEY = 'finPrevisaoFiltro';

function _finPrevISO(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function _finPrevData(iso) { return new Date(iso + 'T12:00:00'); }
function _finPrevSomaDias(iso, n) { var d = _finPrevData(iso); d.setDate(d.getDate() + n); return _finPrevISO(d); }
var _FIN_PREV_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
function _finPrevDiaSemana(iso) { return _FIN_PREV_SEMANA[_finPrevData(iso).getDay()]; }
// Segunda-feira da semana da data.
function _finPrevInicioSemana(iso) {
  var d = _finPrevData(iso);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return _finPrevISO(d);
}

// Período escolhido → { ini, fim }.
function _finPrevPeriodo(cfg) {
  var hoje = _finPrevISO(new Date());
  var d = new Date();
  if (cfg.periodo === 'mes') {
    return { ini: hoje, fim: _finPrevISO(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
  }
  if (cfg.periodo === 'proxmes') {
    return { ini: _finPrevISO(new Date(d.getFullYear(), d.getMonth() + 1, 1)), fim: _finPrevISO(new Date(d.getFullYear(), d.getMonth() + 2, 0)) };
  }
  if (cfg.periodo === 'pers') {
    return { ini: cfg.ini || hoje, fim: cfg.fim || cfg.ini || hoje };
  }
  var n = parseInt(cfg.periodo, 10) || 30;
  return { ini: hoje, fim: _finPrevSomaDias(hoje, n - 1) };
}

function _finPrevModalEl() {
  var el = document.getElementById('mfinprev');
  if (el) return el;
  el = document.createElement('div');
  el.className = 'modal-overlay';
  el.id = 'mfinprev';
  el.innerHTML = '<div class="modal" style="max-width:460px;width:95%">' +
    '<div class="modal-head"><span class="modal-title">Previsão de recebimentos</span>' +
    '<button class="modal-close" onclick="closeM(\'mfinprev\')">×</button></div>' +
    '<div id="mfinprev-corpo" style="padding:14px 18px"></div></div>';
  document.body.appendChild(el);
  return el;
}

function finPrevisaoAbrir() {
  _finPrevModalEl();
  var cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(FIN_PREV_KEY) || '{}') || {}; } catch (e) { cfg = {}; }
  var per = cfg.periodo || '30';
  var campo = function(titulo, id, opcoes, atual, extra) {
    return '<div style="display:grid;grid-template-columns:90px 1fr;gap:10px;align-items:center;margin-top:10px">' +
      '<div style="font-size:12px;color:var(--text2)">' + titulo + '</div>' +
      '<select id="' + id + '" class="inp" style="width:100%"' + (extra || '') + '>' + opcoes.map(function(o) {
        return '<option value="' + o[0] + '"' + (o[0] === atual ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></div>';
  };
  document.getElementById('mfinprev-corpo').innerHTML =
    '<div style="font-size:12px;color:var(--text2);background:var(--bg3);border-radius:var(--radius);padding:8px 10px">' +
      'Parcelas em aberto pela <b>data de vencimento</b>: quanto deve entrar em cada dia e qual dia tem a maior entrada. ' +
      'Considera todos os eventos (não usa o filtro de datas nem a busca da tela).</div>' +
    campo('Período', 'finprev-per', [['7', 'Próximos 7 dias'], ['15', 'Próximos 15 dias'], ['30', 'Próximos 30 dias'], ['60', 'Próximos 60 dias'], ['90', 'Próximos 90 dias'],
      ['mes', 'Até o fim deste mês'], ['proxmes', 'Próximo mês inteiro'], ['pers', 'Escolher as datas']], per,
      ' onchange="document.getElementById(\'finprev-datas\').style.display=this.value===\'pers\'?\'grid\':\'none\'"') +
    '<div id="finprev-datas" style="display:' + (per === 'pers' ? 'grid' : 'none') + ';grid-template-columns:90px 1fr 1fr;gap:10px;align-items:center;margin-top:10px">' +
      '<div style="font-size:12px;color:var(--text2)">De / até</div>' +
      '<input id="finprev-ini" class="inp" type="date" value="' + (cfg.ini || '') + '">' +
      '<input id="finprev-fim" class="inp" type="date" value="' + (cfg.fim || '') + '"></div>' +
    campo('Fechamento', 'finprev-fch', [['sim', 'Incluir'], ['nao', 'Não incluir']], cfg.fechamento === false ? 'nao' : 'sim') +
    campo('Atrasados', 'finprev-atr', [['sim', 'Mostrar à parte'], ['nao', 'Não mostrar']], cfg.atrasados === false ? 'nao' : 'sim') +
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">' +
      '<button class="btn" onclick="closeM(\'mfinprev\')" style="background:var(--bg3)">Cancelar</button>' +
      '<button class="btn" onclick="finPrevisaoGerar()" style="background:var(--blue-solid);color:#fff">Gerar</button>' +
    '</div>';
  openM('mfinprev');
}

function finPrevisaoGerar() {
  var sel = function(id) { var el = document.getElementById(id); return el ? el.value : ''; };
  var cfg = { periodo: sel('finprev-per') || '30', ini: sel('finprev-ini'), fim: sel('finprev-fim'),
    fechamento: sel('finprev-fch') !== 'nao', atrasados: sel('finprev-atr') !== 'nao' };
  if (cfg.periodo === 'pers') {
    if (!cfg.ini || !cfg.fim) { alert2('Escolha as duas datas do período.', 'error'); return; }
    if (cfg.fim < cfg.ini) { alert2('A data final é antes da inicial.', 'error'); return; }
  }
  try { localStorage.setItem(FIN_PREV_KEY, JSON.stringify(cfg)); } catch (e) {}
  // Abre já, dentro do clique (senão o navegador bloqueia a janela).
  var w = window.open('');
  if (!w) { alert2('Permita pop-ups para abrir a previsão.', 'error'); return; }
  var per = _finPrevPeriodo(cfg);
  var dados = _finPrevDados(cfg.fechamento, per);
  closeM('mfinprev');
  w.document.open();
  w.document.write(_finPrevHTML(dados, per, cfg));
  w.document.close();
  if (typeof timbrarJanela === 'function') timbrarJanela(w);
}

// Linhas a receber no período (por vencimento) + atrasadas.
function _finPrevDados(incluirFch, per) {
  var base = _finRelDados(incluirFch, true);
  var noPeriodo = [], atrasadas = [];
  base.eventos.forEach(function(ev) {
    ev.parcelas.forEach(function(l) {
      if (l.situacao === 'Aguardando aprovação') return;
      var item = {
        venc: l.venc || '', evento: ev.nome, dataEvento: ev.data,
        parcela: l.p.isFechamento ? 'Fechamento' : (l.p.descricao || 'Parcela'),
        valor: _finRelR2(l.pendente + l.atrasado),
      };
      if (item.valor <= 0.009) return;
      if (l.atrasado > 0.009) atrasadas.push(item);
      else if (item.venc && item.venc >= per.ini && item.venc <= per.fim) noPeriodo.push(item);
    });
  });
  var ord = function(a, b) { return a.venc.localeCompare(b.venc) || a.evento.localeCompare(b.evento); };
  noPeriodo.sort(ord);
  atrasadas.sort(ord);

  var dias = {};
  noPeriodo.forEach(function(i) {
    var d = dias[i.venc] || (dias[i.venc] = { data: i.venc, total: 0, itens: [] });
    d.total = _finRelR2(d.total + i.valor);
    d.itens.push(i);
  });
  var listaDias = Object.keys(dias).sort().map(function(k) { return dias[k]; });

  // Todas as semanas do período, inclusive as sem entrada (aparecem zeradas).
  var semanas = {};
  for (var k0 = _finPrevInicioSemana(per.ini); k0 <= per.fim; k0 = _finPrevSomaDias(k0, 7)) semanas[k0] = { ini: k0, total: 0, qtd: 0 };
  listaDias.forEach(function(d) {
    var k = _finPrevInicioSemana(d.data);
    var s = semanas[k] || (semanas[k] = { ini: k, total: 0, qtd: 0 });
    s.total = _finRelR2(s.total + d.total);
    s.qtd += d.itens.length;
  });
  var listaSemanas = Object.keys(semanas).sort().map(function(k) { return semanas[k]; });

  return {
    itens: noPeriodo, atrasadas: atrasadas, dias: listaDias, semanas: listaSemanas,
    total: _finRelR2(noPeriodo.reduce(function(s, i) { return s + i.valor; }, 0)),
    totalAtrasado: _finRelR2(atrasadas.reduce(function(s, i) { return s + i.valor; }, 0)),
  };
}

function _finPrevHTML(dados, per, cfg) {
  var E = _finRelEsc;
  var diaRot = function(iso) { return fd(iso) + ' · ' + _finPrevDiaSemana(iso); };
  var rank = dados.dias.slice().sort(function(a, b) { return b.total - a.total || a.data.localeCompare(b.data); });
  var maiorDia = rank[0];
  var maiorSemana = dados.semanas.filter(function(s) { return s.total > 0.009; }).sort(function(a, b) { return b.total - a.total || a.ini.localeCompare(b.ini); })[0];
  var maxDia = maiorDia ? maiorDia.total : 0;
  var maxSem = maiorSemana ? maiorSemana.total : 0;
  var barra = function(v, max, titulo) {
    var pct = max > 0 ? Math.max(1, Math.round(v / max * 100)) : 0;
    return '<div class="trilho" title="' + E(titulo) + '"><div class="barra-v" style="width:' + pct + '%"></div></div>';
  };
  var semanaRot = function(ini) { return fd(ini).slice(0, 5) + ' a ' + fd(_finPrevSomaDias(ini, 6)).slice(0, 5); };

  var cards = '<div class="cards">' +
    '<div class="card"><div class="cl">Previsto no período</div><div class="cv">' + fR(dados.total) + '</div>' +
      '<div class="cs">' + dados.itens.length + ' parcela' + (dados.itens.length === 1 ? '' : 's') + ' em ' + dados.dias.length + ' dia' + (dados.dias.length === 1 ? '' : 's') + '</div></div>' +
    '<div class="card"><div class="cl">Dia de maior entrada</div><div class="cv">' + (maiorDia ? fR(maiorDia.total) : '—') + '</div>' +
      '<div class="cs">' + (maiorDia ? diaRot(maiorDia.data) + ' · ' + maiorDia.itens.length + ' parcela' + (maiorDia.itens.length === 1 ? '' : 's') : 'nenhuma parcela') + '</div></div>' +
    '<div class="card"><div class="cl">Semana de maior entrada</div><div class="cv">' + (maiorSemana ? fR(maiorSemana.total) : '—') + '</div>' +
      '<div class="cs">' + (maiorSemana ? 'semana de ' + semanaRot(maiorSemana.ini) : '—') + '</div></div>' +
    (cfg.atrasados ? '<div class="card"><div class="cl">Atrasado (fora do total)</div><div class="cv atrasado">' + (dados.totalAtrasado > 0.009 ? fR(dados.totalAtrasado) : '—') + '</div>' +
      '<div class="cs">' + dados.atrasadas.length + ' parcela' + (dados.atrasadas.length === 1 ? '' : 's') + ' vencida' + (dados.atrasadas.length === 1 ? '' : 's') + '</div></div>' : '') +
    '</div>';

  var top = rank.slice(0, 5);
  var topHtml = top.length > 1 ? '<h2>Os ' + top.length + ' dias de maior entrada</h2><table><thead><tr><th>Dia</th><th class="n">Parcelas</th><th class="n">Valor</th><th class="bcol"></th></tr></thead><tbody>' +
    top.map(function(d) {
      return '<tr><td class="d">' + diaRot(d.data) + '</td><td class="n">' + d.itens.length + '</td><td class="n">' + fR(d.total) + '</td><td class="bcol">' + barra(d.total, maxDia, diaRot(d.data) + ': ' + fR(d.total)) + '</td></tr>';
    }).join('') + '</tbody></table>' : '';

  var semHtml = dados.semanas.length > 1 ? '<h2>Por semana (segunda a domingo)</h2><table><thead><tr><th>Semana</th><th class="n">Parcelas</th><th class="n">Valor</th><th class="bcol"></th></tr></thead><tbody>' +
    dados.semanas.map(function(s) {
      var maior = maiorSemana && s.ini === maiorSemana.ini;
      return '<tr' + (maior ? ' class="maior"' : '') + '><td class="d">' + semanaRot(s.ini) + (maior ? ' <span class="tag">maior semana</span>' : '') + '</td><td class="n">' + (s.qtd || '—') + '</td><td class="n">' + (s.total > 0.009 ? fR(s.total) : '—') + '</td>' +
        '<td class="bcol">' + (s.total <= 0.009 ? '' : barra(s.total, maxSem, 'Semana de ' + semanaRot(s.ini) + ': ' + fR(s.total))) + '</td></tr>';
    }).join('') + '</tbody></table>' : '';

  var diasHtml = '<h2>Dia a dia</h2>' + (dados.dias.length ? '<table><thead><tr><th>Vencimento</th><th>Evento</th><th>Parcela</th><th class="n">Valor</th><th class="n">Total do dia</th><th class="bcol"></th></tr></thead><tbody>' +
    dados.dias.map(function(d) {
      var maior = maiorDia && d.data === maiorDia.data && dados.dias.length > 1;
      return d.itens.map(function(i, idx) {
        var primeira = idx === 0;
        return '<tr class="' + (primeira ? 'dia' : 'cont') + (maior ? ' maior' : '') + '">' +
          (primeira ? '<td class="d" rowspan="' + d.itens.length + '">' + diaRot(d.data) + (maior ? '<div><span class="tag">maior dia</span></div>' : '') + '</td>' : '') +
          '<td>' + E(i.evento) + (i.dataEvento ? '<div class="mini">evento ' + fd(i.dataEvento) + '</div>' : '') + '</td>' +
          '<td>' + E(i.parcela) + '</td><td class="n">' + fR(i.valor) + '</td>' +
          (primeira ? '<td class="n forte" rowspan="' + d.itens.length + '">' + fR(d.total) + '</td><td class="bcol" rowspan="' + d.itens.length + '">' + barra(d.total, maxDia, diaRot(d.data) + ': ' + fR(d.total)) + '</td>' : '') +
          '</tr>';
      }).join('');
    }).join('') +
    '</tbody><tfoot><tr><td colspan="4">Total do período</td><td class="n">' + fR(dados.total) + '</td><td></td></tr></tfoot></table>'
    : '<div class="vazio">Nenhuma parcela em aberto vence neste período.</div>');

  var atrHtml = cfg.atrasados && dados.atrasadas.length ? '<h2 class="atrasado">Atrasados: venceram e não entraram (fora do total acima)</h2>' +
    '<table><thead><tr><th>Venceu em</th><th>Evento</th><th>Parcela</th><th class="n">Valor</th></tr></thead><tbody>' +
    dados.atrasadas.map(function(i) {
      return '<tr><td class="d">' + (i.venc ? fd(i.venc) : '—') + '</td><td>' + E(i.evento) + (i.dataEvento ? '<div class="mini">evento ' + fd(i.dataEvento) + '</div>' : '') + '</td><td>' + E(i.parcela) + '</td><td class="n atrasado">' + fR(i.valor) + '</td></tr>';
    }).join('') + '</tbody><tfoot><tr><td colspan="3">Total atrasado</td><td class="n">' + fR(dados.totalAtrasado) + '</td></tr></tfoot></table>' : '';

  var agora = new Date();
  return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Previsão de recebimentos</title><style>' +
    'body{font-family:Arial,Helvetica,sans-serif;color:#222;margin:24px;font-size:12px}' +
    'h1{font-size:18px;margin:0 0 2px}h2{font-size:13px;margin:18px 0 6px;color:#2b3b2a}.sub{color:#666;font-size:12px;margin-bottom:14px}' +
    '.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:6px}' +
    '.card{border:1px solid #ddd;border-radius:6px;padding:8px 10px;page-break-inside:avoid}.cl{font-size:10px;text-transform:uppercase;letter-spacing:.4px;color:#666}' +
    '.cv{font-size:17px;font-weight:700;margin:3px 0 2px;font-variant-numeric:tabular-nums}.cs{font-size:11px;color:#666}' +
    'table{width:100%;border-collapse:collapse;margin-bottom:6px}th{text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.4px;color:#666;border-bottom:1.5px solid #999;padding:5px 6px}' +
    'td{padding:5px 6px;border-bottom:1px solid #e3e3e3;vertical-align:top}.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.d{white-space:nowrap}' +
    'tr.cont td{border-top:none}tr.dia td{border-top:1px solid #cfcfcf}.forte{font-weight:700}' +
    'tr.maior td{background:#f2f0ea}.tag{display:inline-block;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;border:1px solid #2b3b2a;color:#2b3b2a;border-radius:3px;padding:0 4px;margin-top:2px}' +
    'tfoot td{font-weight:700;border-top:1.5px solid #999;border-bottom:none}' +
    '.bcol{width:22%}.trilho{height:8px;margin-top:4px}.barra-v{height:8px;background:#4f6b4a;border-radius:0 4px 4px 0;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    '.atrasado{color:#c62828}.mini{font-size:10px;color:#777;margin-top:1px}.vazio{color:#888;padding:6px}' +
    '.barra{margin-bottom:14px}.barra button{font-size:13px;padding:6px 14px;cursor:pointer}.nota{font-size:10px;color:#777;margin-top:14px}' +
    'tr{page-break-inside:avoid}@page{size:A4;margin:10mm}@media print{.barra{display:none}body{margin:0}}' +
    '</style></head><body>' +
    '<div class="barra"><button onclick="window.print()">Imprimir</button></div>' +
    '<h1>Previsão de recebimentos</h1>' +
    '<div class="sub">Vencimentos de ' + fd(per.ini) + ' a ' + fd(per.fim) + (cfg.fechamento ? ' · com Fechamento' : ' · sem Fechamento') +
      ' · gerado em ' + agora.toLocaleDateString('pt-BR') + ' ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '</div>' +
    cards + topHtml + semHtml + diasHtml + atrHtml +
    '<div class="nota">Regime de caixa: cada parcela entra no dia do vencimento. Parcela sem vencimento cadastrado usa 7 dias antes do evento (mesma regra do Contas a Receber). ' +
      'Pagamento parcial entra só com o que falta. Pagamento aguardando aprovação do administrador não entra (o dinheiro já foi recebido).</div>' +
    '</body></html>';
}
