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
  // Selects simples (pedido 12-07): rádio + label herdavam o estilo geral de
  // label/input do sistema e a janela ficava desalinhada.
  var campo = function(titulo, id, opcoes, atual) {
    return '<div style="display:grid;grid-template-columns:90px 1fr;gap:10px;align-items:center;margin-top:10px">' +
      '<div style="font-size:12px;color:var(--text2)">' + titulo + '</div>' +
      '<select id="' + id + '" class="inp" style="width:100%">' + opcoes.map(function(o) {
        return '<option value="' + o[0] + '"' + (o[0] === atual ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></div>';
  };
  document.getElementById('mfinrel-corpo').innerHTML =
    '<div style="font-size:12px;color:var(--text2);background:var(--bg3);border-radius:var(--radius);padding:8px 10px">' +
      'Período: <b>' + (ini || fim ? (ini ? fd(ini) : 'início') + ' até ' + (fim ? fd(fim) : 'em diante') : 'todos os eventos') + '</b>' +
      (busca ? ' · busca: <b>' + _finRelEsc(busca) + '</b>' : '') +
      '<div style="font-size:11px;color:var(--text3);margin-top:2px">Usa o filtro de datas da tela (data do evento).</div></div>' +
    campo('Mostrar', 'finrel-sit', [['tudo', 'Tudo (vendido, recebido, pendente e atrasado)'], ['recebido', 'Só o recebido'], ['aberto', 'Só em aberto (pendente + atrasado)'], ['pendente', 'Só pendente (dentro do vencimento)'], ['atrasado', 'Só atrasado']], sit) +
    campo('Detalhe', 'finrel-nivel', [['evento', 'Uma linha por evento'], ['parcela', 'Uma linha por parcela']], nivel) +
    campo('Fechamento', 'finrel-fch', [['sim', 'Incluir'], ['nao', 'Não incluir']], fch ? 'sim' : 'nao') +
    campo('Gráficos', 'finrel-graf', [['sim', 'Mostrar'], ['nao', 'Só a tabela']], cfg.graficos === false ? 'nao' : 'sim') +
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">' +
      '<button class="btn" onclick="closeM(\'mfinrel\')" style="background:var(--bg3)">Cancelar</button>' +
      '<button class="btn" onclick="finRelatorioGerar()" style="background:var(--blue-solid);color:#fff">Gerar e imprimir</button>' +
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
    origem: p.isFechamento ? 'fch' : 'ct',
    p: p, situacao: p.status === 'pago' ? 'Recebido' : s === 'Aguardando aprovação' ? 'Aguardando aprovação' : atrasado ? 'Atrasado' : 'Pendente',
    previsto: p.isRecebidoAMais ? 0 : (p.valorOriginal !== undefined ? Number(p.valorOriginal) || 0 : Number(p.valorNum) || 0),
    recebido: _finRelR2(recebido),
    pendente: atrasado ? 0 : _finRelR2(aberto),
    atrasado: atrasado ? _finRelR2(aberto) : 0,
    venc: v,
  };
}

// todos = true (Previsão de recebimentos, js/finPrevisao.js): ignora o filtro
// de datas e a busca da tela, pra pegar todas as parcelas de todos os eventos.
function _finRelDados(incluirFch, todos) {
  var hoje = new Date().toISOString().slice(0, 10);
  var ini = todos ? '' : (document.getElementById('fins-data-ini') || {}).value || '';
  var fim = todos ? '' : (document.getElementById('fins-data-fim') || {}).value || '';
  var _finBateBusca = todos ? function() { return true; } : window._finBateBusca;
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
    var linha = { origem: 'ct', situacao: atras ? 'Atrasado' : 'Pendente', previsto: valor, recebido: 0, pendente: atras ? 0 : valor, atrasado: atras ? valor : 0, venc: venc,
      p: { descricao: 'Valor integral do contrato (sem parcelas)' } };
    eventos.push({ data: c.data || '', nome: c.nomeEvento || c.nome || '—', vendido: valor, vendidoCt: valor, vendidoFch: 0, parcelas: [linha],
      ref: { id: '', contratoId: c.id, contrato: c.nome || '', evento: c.nomeEvento || c.nome || '', data: c.data || '' } });
  });
  Object.keys(grupos).forEach(function(k) {
    var g = grupos[k];
    var c = _finContratoDoGrupo(g);
    if (c && semParc[c.id]) return;
    var valorContrato = c ? _finValorDoContrato(c) : 0;
    var vendidoCt = valorContrato || g.parcelas.reduce(function(s, p) { return s + _finValorNoContrato(p); }, 0);
    var vendidoFch = 0;
    var lista = g.parcelas.slice();
    if (incluirFch && g.pFch) {
      var rec = _finFechamentoDoGrupo(g);
      vendidoFch = (rec && rec.totalExtras) || Number(g.pFch.valorNum) || 0;
      lista.push(g.pFch);
    }
    var linhas = lista.map(function(p) { return _finRelParcela(p, hoje); }).filter(Boolean)
      .sort(function(a, b) { return (a.venc || '9999').localeCompare(b.venc || '9999'); });
    eventos.push({ data: g.data || '', nome: (c && (c.nomeEvento || c.nome)) || g.nome || '—', vendido: _finRelR2(vendidoCt + vendidoFch),
      vendidoCt: _finRelR2(vendidoCt), vendidoFch: _finRelR2(vendidoFch), parcelas: linhas,
      ref: g.parcelas.find(function(p) { return !p.isFechamento; }) || g.parcelas[0] || g.pFch });
  });
  // Pedidos / Degustações (pedido 12-08): PIX do cliente ligado a serviço fora
  // do contrato na Conciliação — entra como recebido, no evento do cliente.
  var temServico = false;
  var usados = {};
  var linhaServ = function(e) {
    temServico = true; usados[e.id] = true;
    return { origem: 'srv', situacao: 'Recebido', previsto: e.valor, recebido: _finRelR2(e.valor), pendente: 0, atrasado: 0, venc: e.data,
      p: { descricao: _concServicoRotulo(e.servico) + ' (PIX ' + fd(e.data) + ')', status: 'pago', dataPagamento: e.data, formaPagamento: 'pix' } };
  };
  if (typeof concServicosDaParcela === 'function') {
    eventos.forEach(function(ev) {
      ev.vendidoSrv = 0;
      if (!ev.ref) return;
      concServicosDaParcela(ev.ref).forEach(function(e) {
        if (usados[e.id]) return;
        ev.parcelas.push(linhaServ(e));
        ev.vendidoSrv = _finRelR2(ev.vendidoSrv + e.valor);
      });
      ev.vendido = _finRelR2(ev.vendido + ev.vendidoSrv);
    });
    // Serviço de cliente sem parcela no período: linha própria.
    (D.extratoBancario || []).forEach(function(e) {
      if (!e.servico || usados[e.id] || !noPeriodo(e.servico.dataEvento || e.data)) return;
      if (!_finBateBusca({ contratoId: e.servico.contratoId, contrato: e.servico.cliente, evento: e.servico.cliente })) return;
      eventos.push({ data: e.servico.dataEvento || '', nome: e.servico.cliente || '—', vendido: _finRelR2(e.valor), vendidoCt: 0, vendidoFch: 0, vendidoSrv: _finRelR2(e.valor), parcelas: [linhaServ(e)] });
    });
  }
  eventos.forEach(function(ev) {
    ev.recebido = _finRelR2(ev.parcelas.reduce(function(s, l) { return s + l.recebido; }, 0));
    ev.pendente = _finRelR2(ev.parcelas.reduce(function(s, l) { return s + l.pendente; }, 0));
    ev.atrasado = _finRelR2(ev.parcelas.reduce(function(s, l) { return s + l.atrasado; }, 0));
  });
  eventos.sort(function(a, b) { return (a.data || '').localeCompare(b.data || '') || a.nome.localeCompare(b.nome); });
  return { eventos: eventos, ini: ini, fim: fim, temServico: temServico };
}

function finRelatorioGerar() {
  var sel = function(id) { var el = document.getElementById(id); return el ? el.value : ''; };
  var cfg = { situacao: sel('finrel-sit') || 'tudo', nivel: sel('finrel-nivel') || 'evento', fechamento: sel('finrel-fch') !== 'nao', graficos: sel('finrel-graf') !== 'nao' };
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
  if (typeof timbrarJanela === 'function') timbrarJanela(w);
}

// ─── INDICADORES E GRÁFICOS (pedido 12-30) ──────────────────────────────────
// Topo do relatório: mesmos números da tabela, já com o filtro escolhido.
// Cores conferidas para daltonismo; o amarelo é claro, por isso os valores
// sempre vêm escritos ao lado (nunca só a cor).
var FIN_REL_COR = { recebido: '#2e7d32', pendente: '#e0a030', atrasado: '#c62828' };
var FIN_REL_ROT = { recebido: 'Recebido', pendente: 'Pendente no prazo', atrasado: 'Atrasado' };

function _finRelCompacto(v) {
  if (v >= 1000000) return 'R$ ' + (v / 1000000).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi';
  if (v >= 1000) return 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
  return 'R$ ' + Math.round(v).toLocaleString('pt-BR');
}

// Colunas do gráfico de período: semanas se tudo cai num mês só, senão meses
// (ou anos, quando passa de 12 meses).
function _finRelFaixas(linhas) {
  var datas = linhas.map(function(l) { return l.data; }).filter(Boolean).sort();
  if (!datas.length) return { titulo: '', faixas: [] };
  var a = datas[0], b = datas[datas.length - 1], faixas = [], i;
  if (a.slice(0, 7) === b.slice(0, 7)) {
    var ult = new Date(Number(a.slice(0, 4)), Number(a.slice(5, 7)), 0).getDate(), dois = function(n) { return (n < 10 ? '0' : '') + n; };
    [[1, 7], [8, 14], [15, 21], [22, ult]].forEach(function(f) {
      faixas.push({ rot: dois(f[0]) + ' a ' + dois(f[1]) + '/' + a.slice(5, 7), de: a.slice(0, 8) + dois(f[0]), ate: a.slice(0, 8) + dois(f[1]) });
    });
    return { titulo: 'Por semana do evento', faixas: faixas };
  }
  var MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var ano = Number(a.slice(0, 4)), mes = Number(a.slice(5, 7)), ano2 = Number(b.slice(0, 4)), mes2 = Number(b.slice(5, 7));
  if ((ano2 - ano) * 12 + mes2 - mes < 12) {
    for (i = 0; i <= (ano2 - ano) * 12 + mes2 - mes; i++) {
      var m = (mes - 1 + i) % 12, an = ano + Math.floor((mes - 1 + i) / 12), pre = an + '-' + (m < 9 ? '0' : '') + (m + 1);
      faixas.push({ rot: MES[m] + '/' + String(an).slice(2), de: pre + '-01', ate: pre + '-31' });
    }
    return { titulo: 'Por mês do evento', faixas: faixas };
  }
  for (i = ano; i <= ano2; i++) faixas.push({ rot: String(i), de: i + '-01-01', ate: i + '-12-31' });
  return { titulo: 'Por ano do evento', faixas: faixas };
}

function _finRelPainel(eventos, cfg) {
  if (!eventos.length) return '';
  var sit = cfg.situacao;
  var chaves = sit === 'tudo' ? ['recebido', 'pendente', 'atrasado'] : sit === 'aberto' ? ['pendente', 'atrasado'] : [sit];
  var evs = eventos.map(function(ev) {
    var l = { nome: ev.nome, data: ev.data, vendido: ev.vendido, iss: 0, total: 0 };
    chaves.forEach(function(k) {
      l[k] = _finRelR2(ev.filtradas.reduce(function(s, x) { return s + x[k]; }, 0));
      l.total = _finRelR2(l.total + l[k]);
    });
    ev.filtradas.forEach(function(x) { l.iss += typeof _finIss === 'function' ? _finIss(x.p) : 0; });
    return l;
  });
  var T = {}, som = function(k) { return _finRelR2(evs.reduce(function(s, l) { return s + (l[k] || 0); }, 0)); };
  chaves.concat(['vendido', 'iss', 'total']).forEach(function(k) { T[k] = som(k); });
  var qtd = function(k) { return evs.filter(function(l) { return l[k] > 0.009; }).length; };
  var nEv = function(n) { return n + (n === 1 ? ' evento' : ' eventos'); };
  var pct = function(v) {
    var p = T.total > 0 ? v / T.total * 100 : 0;
    return (p > 0 && p < 1 ? 'menos de 1' : p < 100 && p > 99 ? '99' : Math.round(p)) + '%';
  };

  // Indicadores
  var tile = function(rot, valor, sub, k) {
    return '<div class="kpi"><div class="kr">' + (k ? '<i style="background:' + FIN_REL_COR[k] + '"></i>' : '') + rot + '</div><div class="kv">' + fR(valor) + '</div><div class="ks">' + sub + '</div></div>';
  };
  var tiles = '';
  if (sit === 'tudo') {
    var comVenda = evs.filter(function(l) { return l.vendido > 0.009; }).length;
    tiles += tile('Vendido', T.vendido, nEv(evs.length) + (comVenda ? ' · média ' + fR(T.vendido / comVenda) : ''));
  }
  chaves.forEach(function(k) {
    tiles += tile(FIN_REL_ROT[k], T[k], (chaves.length > 1 ? pct(T[k]) + ' · ' : '') + nEv(qtd(k)) + (k === 'recebido' && T.iss > 0.009 ? '<br>+ ISS retido ' + fR(T.iss) : ''), k);
  });
  if (sit === 'recebido' || sit === 'pendente' || sit === 'atrasado') tiles += tile('Média por evento', qtd(sit) ? T[sit] / qtd(sit) : 0, nEv(qtd(sit)) + ' com valor');

  var legenda = chaves.length > 1 ? '<div class="leg">' + chaves.map(function(k) { return '<span><i style="background:' + FIN_REL_COR[k] + '"></i>' + FIN_REL_ROT[k] + '</span>'; }).join('') + '</div>' : '';
  var dica = function(l) { return chaves.filter(function(k) { return l[k] > 0.009; }).map(function(k) { return FIN_REL_ROT[k] + ': ' + fR(l[k]); }).join(' · '); };

  // 1) Barra única: quanto já entrou e quanto falta
  var barra = '';
  if (chaves.length > 1 && T.total > 0.009) {
    barra = '<div class="graf larga"><div class="gt">' + (sit === 'tudo' ? 'Quanto já entrou e quanto falta' : 'Do que falta entrar') + '</div>' + legenda + '<div class="seg">' + chaves.filter(function(k) { return T[k] > 0.009; }).map(function(k) {
      return '<div style="flex:' + T[k] + ' 1 0;background:' + FIN_REL_COR[k] + ';color:' + (k === 'pendente' ? '#222' : '#fff') + '" title="' + FIN_REL_ROT[k] + ': ' + fR(T[k]) + '">' + (T[k] / T.total >= 0.07 ? pct(T[k]) : '') + '</div>';
    }).join('') + '</div></div>';
  }

  // 2) Por período do evento
  var fx = _finRelFaixas(evs), colunas = '';
  fx.faixas.forEach(function(f) {
    chaves.concat('total').forEach(function(k) { f[k] = _finRelR2(evs.reduce(function(s, l) { return s + (l.data >= f.de && l.data <= f.ate ? l[k] : 0); }, 0)); });
  });
  var maxF = Math.max.apply(null, fx.faixas.map(function(f) { return f.total; }).concat(0));
  if (fx.faixas.length > 1 && maxF > 0) {
    colunas = '<div class="graf"><div class="gt">' + fx.titulo + '</div>' + legenda + '<div class="cols">' + fx.faixas.map(function(f) {
      var ks = chaves.filter(function(k) { return f[k] > 0.009; });
      return '<div class="col" title="' + f.rot + ' · ' + dica(f) + '"><div class="cv">' + (f.total > 0.009 ? _finRelCompacto(f.total) : '—') + '</div>' +
        '<div class="cb" style="height:' + (f.total > 0.009 ? Math.max(3, Math.round(f.total / maxF * 110)) : 0) + 'px">' +
          ks.slice().reverse().map(function(k) { return '<div style="flex:' + f[k] + ' 1 0;background:' + FIN_REL_COR[k] + '"></div>'; }).join('') + '</div>' +
        '<div class="cr">' + f.rot + '</div></div>';
    }).join('') + '</div></div>';
  }

  // 3) Maiores: quem mais deve (ou quem mais pagou, no filtro "só o recebido")
  var ksR = sit === 'recebido' ? ['recebido'] : ['atrasado', 'pendente'].filter(function(k) { return chaves.indexOf(k) !== -1; });
  var rank = evs.map(function(l) { return { l: l, v: _finRelR2(ksR.reduce(function(s, k) { return s + l[k]; }, 0)) }; })
    .filter(function(x) { return x.v > 0.009; }).sort(function(a, b) { return b.v - a.v; });
  var top = rank.slice(0, 8), resto = rank.slice(8), ranking = '';
  if (top.length) {
    ranking = '<div class="graf"><div class="gt">' + (sit === 'recebido' ? 'Maiores recebimentos' : 'Quem falta pagar') + '</div>' +
      (ksR.length > 1 ? '<div class="leg">' + ksR.map(function(k) { return '<span><i style="background:' + FIN_REL_COR[k] + '"></i>' + FIN_REL_ROT[k] + '</span>'; }).join('') + '</div>' : '') +
      top.map(function(x) {
        return '<div class="hb" title="' + _finRelEsc(x.l.nome).replace(/"/g, '&quot;') + ' · ' + dica(x.l) + '"><div class="hn">' + _finRelEsc(x.l.nome) + '</div><div class="ht"><div class="hs" style="width:' + Math.max(1, x.v / top[0].v * 100).toFixed(1) + '%">' +
          ksR.filter(function(k) { return x.l[k] > 0.009; }).map(function(k) { return '<div style="flex:' + x.l[k] + ' 1 0;background:' + FIN_REL_COR[k] + '"></div>'; }).join('') +
          '</div></div><div class="hv">' + fR(x.v) + '</div></div>';
      }).join('') +
      (resto.length ? '<div class="ks">+ ' + nEv(resto.length) + ': ' + fR(resto.reduce(function(s, x) { return s + x.v; }, 0)) + '</div>' : '') + '</div>';
  }

  // Vendido nem sempre fecha com recebido + a receber: diz por quê.
  var dif = sit === 'tudo' ? _finRelR2(T.vendido - T.total) : 0;
  var nota = Math.abs(dif) >= 1 ? '<div class="ks">Recebido + a receber dá ' + fR(T.total) + ', ' + fR(Math.abs(dif)) + (dif > 0 ? ' a menos' : ' a mais') + ' que o vendido (ISS retido, desconto ou pagamento a mais, por exemplo). As porcentagens são sobre recebido + a receber.</div>' : '';
  return '<div class="painel"><div class="kpis">' + tiles + '</div>' + barra + (colunas || ranking ? '<div class="grafs">' + colunas + ranking + '</div>' : '') + nota + '</div>';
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
    // Contrato e Fechamento em colunas separadas (pedido 12-07): mostra de
    // onde vem o valor em aberto. Embaixo do nome, as parcelas em aberto.
    var sit = cfg.situacao;
    var colsG = sit === 'tudo' ? ['vendido', 'recebido', 'aberto'] : sit === 'aberto' ? ['aberto'] : [sit];
    var rotG = { vendido: 'Valor', recebido: 'Recebido', aberto: 'A receber', pendente: 'Pendente', atrasado: 'Atrasado' };
    var grupos = [['ct', 'Contrato']].concat(cfg.fechamento ? [['fch', 'Fechamento']] : [], dados.temServico && sit !== 'pendente' && sit !== 'atrasado' && sit !== 'aberto' ? [['srv', 'Pedido / Degustação']] : []);
    var totCol = sit === 'tudo' || sit === 'aberto' ? 'aberto' : sit;
    var T = {};
    var val = function(ev, origem, k) {
      var ls = ev.filtradas.filter(function(l) { return !origem || l.origem === origem; });
      if (k === 'vendido') return origem === 'fch' ? ev.vendidoFch : origem === 'ct' ? ev.vendidoCt : origem === 'srv' ? (ev.vendidoSrv || 0) : ev.vendido;
      if (k === 'aberto') return _finRelR2(soma(ls, 'pendente') + soma(ls, 'atrasado'));
      return soma(ls, k);
    };
    // Célula "A receber": vermelho se tem atrasado; se só parte está atrasada, mostra quanto.
    // Embaixo do valor em aberto: situação e vencimento de cada parcela
    // ("pendente · venc. 18/12/2026", "atrasado · venc. 17/11/2026") — pedido
    // 12-07. Com mais de uma parcela, cada linha leva o valor dela.
    var notas = function(ev, origem) {
      var ls = ev.filtradas.filter(function(l) { return (!origem || l.origem === origem) && (sit === 'atrasado' ? l.atrasado : sit === 'pendente' ? l.pendente : l.pendente + l.atrasado) > 0.009; });
      return ls.map(function(l) {
        var at = l.atrasado > 0.009;
        return '<div class="mini ' + (at ? 'atrasado' : 'pendente') + '">' + (ls.length > 1 ? fR(l.pendente + l.atrasado) + ' ' : '') +
          (at ? 'atrasado' : 'pendente') + (l.venc ? ' · venc. ' + fd(l.venc) : '') + '</div>';
      }).join('');
    };
    // Total: quanto está atrasado e quanto está pendente.
    var resumo = function(at, pe) {
      return (at > 0.009 ? '<div class="mini atrasado">atrasado ' + fR(at) + '</div>' : '') + (pe > 0.009 ? '<div class="mini pendente">pendente ' + fR(pe) + '</div>' : '');
    };
    var cel = function(ev, origem, k) {
      var v = val(ev, origem, k);
      var chave = (origem || 'tot') + '|' + k;
      T[chave] = (T[chave] || 0) + v;
      var at = val(ev, origem, 'atrasado'), pe = val(ev, origem, 'pendente');
      T[chave + '|at'] = (T[chave + '|at'] || 0) + at;
      T[chave + '|pe'] = (T[chave + '|pe'] || 0) + pe;
      var aberto = k === 'aberto' || k === 'pendente' || k === 'atrasado';
      var cls = k === 'aberto' ? (at > 0.009 ? 'atrasado' : 'pendente') : k;
      return '<td class="n ' + cls + '">' + R(v) + (aberto && v > 0.009 ? (origem ? notas(ev, origem) : (k === 'aberto' ? resumo(at, pe) : '')) : '') + '</td>';
    };
    var celTot = function(origem, k) {
      var chave = (origem || 'tot') + '|' + k;
      var v = _finRelR2(T[chave] || 0), at = _finRelR2(T[chave + '|at'] || 0), pe = _finRelR2(T[chave + '|pe'] || 0);
      return '<td class="n">' + R(v) + (k === 'aberto' ? resumo(at, pe) : '') + '</td>';
    };
    var abertas = function(ev) {
      if (sit === 'recebido') return '';
      var ls = ev.filtradas.filter(function(l) { return l.pendente + l.atrasado > 0.009; });
      if (!ls.length) return '';
      return '<div class="mini">' + ls.map(function(l) {
        var nome = l.p.isFechamento ? 'Fechamento' : (l.p.descricao || 'Parcela');
        return _finRelEsc(nome) + ' ' + fR(l.pendente + l.atrasado) + (l.venc ? ' · venc. ' + fd(l.venc) : '') + (l.atrasado > 0.009 ? ' <span class="atrasado">atrasado</span>' : '');
      }).join('<br>') + '</div>';
    };
    corpo = '<table class="grade"><thead>' +
      '<tr><th rowspan="2">Data</th><th rowspan="2">Evento</th>' +
        grupos.map(function(g) { return '<th class="g" colspan="' + colsG.length + '">' + g[1] + '</th>'; }).join('') +
        '<th class="g">Total</th></tr>' +
      '<tr>' + grupos.map(function() { return colsG.map(function(k) { return '<th class="n">' + rotG[k] + '</th>'; }).join(''); }).join('') +
        '<th class="n">' + rotG[totCol] + '</th></tr></thead><tbody>' +
      eventos.map(function(ev) {
        return '<tr><td class="d">' + (fd(ev.data) || '—') + '</td><td>' + _finRelEsc(ev.nome) + abertas(ev) + '</td>' +
          grupos.map(function(g) { return colsG.map(function(k) { return cel(ev, g[0], k); }).join(''); }).join('') +
          cel(ev, '', totCol) + '</tr>';
      }).join('') +
      '</tbody><tfoot><tr><td></td><td>Total (' + eventos.length + ' evento' + (eventos.length === 1 ? '' : 's') + ')</td>' +
        grupos.map(function(g) { return colsG.map(function(k) { return celTot(g[0], k); }).join(''); }).join('') +
        celTot('', totCol) + '</tr></tfoot></table>';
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
    '.mini{font-size:10px;color:#666;font-weight:400;margin-top:2px;line-height:1.4}.mini .atrasado,.mini.atrasado{color:#c62828}' +
    'table.grade th.g{text-align:center;border-bottom:1px solid #bbb;color:#2b3b2a;font-size:11px}' +
    'table.grade th.g+th.g,table.grade tr td:nth-child(n+3){border-left:1px solid #eee}' +
    'tr{page-break-inside:avoid}' +
    '.painel{margin-bottom:18px;padding-right:2px}.painel i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px}' +
    '.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:12px}' +
    '.kpi,.graf{border:1px solid #dedbd2;border-radius:6px;padding:10px 12px;page-break-inside:avoid;break-inside:avoid}' +
    '.kr{font-size:11px;color:#555}.kv{font-size:19px;font-weight:700;margin:3px 0 2px;white-space:nowrap}.ks{font-size:10px;color:#666;line-height:1.4}' +
    '.gt{font-size:12px;font-weight:700;margin-bottom:6px}.leg{font-size:10px;color:#555;display:flex;gap:12px;flex-wrap:wrap;margin-bottom:8px}' +
    '.larga{margin-bottom:12px}.grafs{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start;margin-bottom:8px}.grafs>:only-child{grid-column:1/-1}' +
    '.seg{display:flex;gap:2px;height:28px}.seg>div{border-radius:4px;font-size:11px;font-weight:700;line-height:28px;padding-left:8px;box-sizing:border-box;min-width:3px}.seg>div:empty{padding:0}' +
    '.cols{display:flex;gap:4px;align-items:flex-end}.col{flex:1;min-width:0;text-align:center}.cv{font-size:10px;margin-bottom:3px}.cr{font-size:10px;color:#555;border-top:1px solid #bbb;padding-top:4px;white-space:nowrap}' +
    '.cb{width:24px;max-width:80%;margin:0 auto;display:flex;flex-direction:column;gap:2px;border-radius:4px 4px 0 0;overflow:hidden}' +
    '.hb{display:grid;grid-template-columns:minmax(0,34%) 1fr auto;gap:8px;align-items:center;margin-bottom:6px;font-size:11px}.hn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hs{display:flex;gap:2px;height:14px;border-radius:0 4px 4px 0;overflow:hidden}.hv{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}' +
    '@page{size:A4;margin:10mm}@media print{.barra{display:none}body{margin:0}.painel,.painel *{-webkit-print-color-adjust:exact;print-color-adjust:exact}}' +
    '</style></head><body>' +
    '<div class="barra"><button onclick="window.print()">Imprimir</button></div>' +
    '<h1>Relatório de receitas</h1>' +
    '<div class="sub">Eventos: ' + periodo + ' · ' + nomes[cfg.situacao] + (cfg.fechamento ? ' · com Fechamento' : ' · sem Fechamento') +
      (busca ? ' · busca "' + _finRelEsc(busca) + '"' : '') + ' · gerado em ' + agora.toLocaleDateString('pt-BR') + ' ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '</div>' +
    (cfg.graficos !== false ? _finRelPainel(eventos, cfg) : '') +
    corpo +
    '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script>' +
    '</body></html>';
}
