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
// periodo = { ini, fim }: outro período no lugar do filtro de datas da tela.
function _finRelDados(incluirFch, todos, periodo) {
  var hoje = new Date().toISOString().slice(0, 10);
  var ini = todos ? '' : (document.getElementById('fins-data-ini') || {}).value || '';
  var fim = todos ? '' : (document.getElementById('fins-data-fim') || {}).value || '';
  if (periodo) { ini = periodo.ini; fim = periodo.fim; }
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
  var ant = cfg.graficos && cfg.situacao === 'tudo' ? _finRelPeriodoAnterior(dados.ini, dados.fim) : null;
  if (cfg.graficos && (cfg.situacao === 'tudo' || cfg.situacao === 'recebido')) dados.pagamentos = _finRelPagamentos(_finRelDados(cfg.fechamento, false, { ini: '', fim: '' }).eventos);
  if (ant) dados.anterior = { rot: ant.rot, vendido: _finRelDados(cfg.fechamento, false, ant).eventos.reduce(function(s, ev) { return s + ev.vendido; }, 0) };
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
// Topo do relatório, com o filtro escolhido. Ela gosta de gráfico bonito mas
// SEM repetir informação: cada quadro responde uma pergunta só —
//   cartões: quanto; colunas: quando o dinheiro entrou; rosca: em que proporção;
//   barras: quem falta pagar.
// Cores conferidas para daltonismo; o amarelo é claro, por isso os valores
// sempre vêm escritos (nunca só a cor).
var FIN_REL_COR = { recebido: '#3d8b57', pendente: '#e0a030', atrasado: '#cc4b37', vendido: '#8d857a' };
var FIN_REL_ROT = { recebido: 'Recebido', pendente: 'Pendente no prazo', atrasado: 'Atrasado', vendido: 'Vendido' };

function _finRelCompacto(v) {
  if (v >= 1000000) return 'R$ ' + (v / 1000000).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi';
  if (v >= 1000) return 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
  return 'R$ ' + Math.round(v).toLocaleString('pt-BR');
}
function _finRelAttr(v) { return _finRelEsc(v).replace(/"/g, '&quot;'); }

// Período anterior do mesmo tamanho: meses cheios comparam com meses cheios.
function _finRelPeriodoAnterior(ini, fim) {
  if (!ini || !fim || ini > fim) return null;
  var iso = function(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  var a = new Date(ini + 'T12:00:00'), b = new Date(fim + 'T12:00:00');
  var fimMes = new Date(b.getFullYear(), b.getMonth() + 1, 0, 12).getDate() === b.getDate();
  if (a.getDate() === 1 && fimMes) {
    var n = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
    return { ini: iso(new Date(a.getFullYear(), a.getMonth() - n, 1, 12)), fim: iso(new Date(a.getFullYear(), a.getMonth(), 0, 12)), rot: n === 1 ? 'mês anterior' : n === 12 ? '12 meses anteriores' : n + ' meses anteriores' };
  }
  var dias = Math.round((b - a) / 86400000) + 1;
  return { ini: iso(new Date(a.getFullYear(), a.getMonth(), a.getDate() - dias, 12)), fim: iso(new Date(a.getFullYear(), a.getMonth(), a.getDate() - 1, 12)), rot: dias === 1 ? 'dia anterior' : dias + ' dias anteriores' };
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
    return { titulo: 'semana', faixas: faixas };
  }
  var MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var ano = Number(a.slice(0, 4)), mes = Number(a.slice(5, 7)), ano2 = Number(b.slice(0, 4)), mes2 = Number(b.slice(5, 7));
  if ((ano2 - ano) * 12 + mes2 - mes < 12) {
    for (i = 0; i <= (ano2 - ano) * 12 + mes2 - mes; i++) {
      var m = (mes - 1 + i) % 12, an = ano + Math.floor((mes - 1 + i) / 12), pre = an + '-' + (m < 9 ? '0' : '') + (m + 1);
      faixas.push({ rot: MES[m] + '/' + String(an).slice(2), de: pre + '-01', ate: pre + '-31' });
    }
    return { titulo: 'mês', faixas: faixas };
  }
  for (i = ano; i <= ano2; i++) faixas.push({ rot: String(i), de: i + '-01-01', ate: i + '-12-31' });
  return { titulo: 'ano', faixas: faixas };
}

function _finRelLegenda(ks) {
  return ks.length < 2 ? '' : '<div class="leg">' + ks.map(function(k) { return '<span><i style="background:' + FIN_REL_COR[k] + '"></i>' + FIN_REL_ROT[k] + '</span>'; }).join('') + '</div>';
}

// Dinheiro que entrou, na data em que entrou. Parcela paga em vários PIX conta
// cada PIX no seu dia.
function _finRelPagamentos(eventos) {
  var lista = [];
  eventos.forEach(function(ev) {
    ev.parcelas.forEach(function(l) {
      if (!(l.recebido > 0.009)) return;
      var pix = (l.p.extratoParciais || []).map(function(id) { return (D.extratoBancario || []).find(function(e) { return e.id === id; }); }).filter(Boolean)
        .map(function(e) { return { data: e.data, recebido: _finRelR2(e.distribuicao && e.distribuicao[l.p.id] != null ? e.distribuicao[l.p.id] : e.valor), nome: ev.nome }; });
      var soma = pix.reduce(function(s, x) { return s + x.recebido; }, 0);
      if (pix.length && Math.abs(soma - l.recebido) < 0.02) lista = lista.concat(pix);
      else lista.push({ data: l.p.dataPagamento || (pix[0] || {}).data || '', recebido: l.recebido, nome: ev.nome });
    });
  });
  return lista;
}

// Colunas por semana / mês / ano (ela prefere a coluna à curva, 12-30).
// Cor lisa e sem recorte: degradê com transparência sumia no PDF dela.
// itens = [{ data, nome, <chave>: valor }]; ini/fim = período do relatório.
function _finRelGrafColunas(itens, chaves, titulo, sub, ini, fim) {
  var dentro = itens.filter(function(l) { return l.data && (!ini || l.data >= ini) && (!fim || l.data <= fim); });
  if (!dentro.length) return '';
  var fx = _finRelFaixas(dentro.concat([{ data: ini }, { data: fim }]));
  fx.faixas.forEach(function(f) {
    f.ls = dentro.filter(function(l) { return l.data >= f.de && l.data <= f.ate; });
    f.total = 0;
    chaves.forEach(function(k) { f[k] = _finRelR2(f.ls.reduce(function(s, l) { return s + (l[k] || 0); }, 0)); f.total = _finRelR2(f.total + f[k]); });
  });
  var max = Math.max.apply(null, fx.faixas.map(function(f) { return f.total; }).concat(0)), muitas = fx.faixas.length > 6;
  if (fx.faixas.length < 2 || !(max > 0)) return '';
  return '<div class="graf"><div class="gt">' + titulo + ' por ' + fx.titulo + '</div><div class="gs">' + sub + '</div>' + _finRelLegenda(chaves) + '<div class="cols">' + fx.faixas.map(function(f) {
    var ks = chaves.filter(function(k) { return f[k] > 0.009; });
    var maiores = f.ls.map(function(l) { return { n: l.nome, v: chaves.reduce(function(s, k) { return s + (l[k] || 0); }, 0) }; }).sort(function(a, b) { return b.v - a.v; });
    var t = f.rot + ks.map(function(k) { return '\n' + FIN_REL_ROT[k] + ': ' + fR(f[k]); }).join('') +
      maiores.slice(0, 5).map(function(m) { return '\n· ' + m.n + ' ' + fR(m.v); }).join('') + (maiores.length > 5 ? '\n· e mais ' + (maiores.length - 5) : '');
    var rot = f.total > 0.009 ? _finRelCompacto(f.total) : '—';
    return '<div class="col" data-t="' + _finRelAttr(t) + '"><div class="ca"><div class="cv">' + (muitas ? rot.replace('R$ ', '') : rot) + '</div>' +
      (ks.length ? '<div class="cb" style="height:' + Math.max(3, f.total / max * 82).toFixed(1) + '%">' + ks.slice().reverse().map(function(k) {
        return '<div style="flex:' + f[k] + ' 1 0;background:' + FIN_REL_COR[k] + '"></div>';
      }).join('') + '</div>' : '') + '</div><div class="cr">' + f.rot + '</div></div>';
  }).join('') + '</div></div>';
}

function _finRelGrafRosca(T, chaves, titulo, centro, rotCentro) {
  var ks = chaves.filter(function(k) { return T[k] > 0.009; });
  if (ks.length < 2) return '';
  var R = 40, C = 2 * Math.PI * R, pos = 0;
  var pct = function(v) { var p = v / T.total * 100; return (p < 1 ? 'menos de 1' : p > 99 ? '99' : Math.round(p)) + '%'; };
  var arcos = ks.map(function(k) {
    var tam = T[k] / T.total * C, s = '<circle cx="50" cy="50" r="' + R + '" fill="none" stroke="' + FIN_REL_COR[k] + '" stroke-width="15" stroke-dasharray="' + Math.max(0.6, tam - 1.2).toFixed(2) + ' ' + C.toFixed(2) + '" stroke-dashoffset="' + (-pos).toFixed(2) + '" transform="rotate(-90 50 50)" data-t="' + _finRelAttr(FIN_REL_ROT[k] + '\n' + fR(T[k]) + ' (' + pct(T[k]) + ')') + '"/>';
    pos += tam;
    return s;
  }).join('');
  return '<div class="graf"><div class="gt">' + titulo + '</div><div class="rosca"><div class="rs"><svg viewBox="0 0 100 100" aria-hidden="true">' + arcos + '</svg><div class="rc"><b>' + centro + '</b><span>' + rotCentro + '</span></div></div>' +
    '<div class="rl">' + ks.map(function(k) { return '<div><i style="background:' + FIN_REL_COR[k] + '"></i><span>' + FIN_REL_ROT[k] + '</span><b>' + pct(T[k]) + '</b></div>'; }).join('') + '</div></div></div>';
}

function _finRelGrafQuem(evs, ks, titulo) {
  var rank = evs.map(function(l) { return { l: l, v: _finRelR2(ks.reduce(function(s, k) { return s + l[k]; }, 0)) }; })
    .filter(function(x) { return x.v > 0.009; }).sort(function(a, b) { return b.v - a.v; });
  if (rank.length < 2) return ''; // um só: a tabela já mostra
  var top = rank.slice(0, 5), resto = rank.slice(5);
  return '<div class="graf"><div class="gt">' + titulo + '</div>' + _finRelLegenda(ks) + top.map(function(x) {
    return '<div class="hb" data-t="' + _finRelAttr(x.l.nome + ' · ' + (fd(x.l.data) || 'sem data') + '\n' + ks.filter(function(k) { return x.l[k] > 0.009; }).map(function(k) { return FIN_REL_ROT[k] + ': ' + fR(x.l[k]); }).join('\n')) + '">' +
      '<div class="hn">' + _finRelEsc(x.l.nome) + '</div><div class="ht"><div class="hs" style="width:' + Math.max(1.5, x.v / top[0].v * 100).toFixed(1) + '%">' +
      ks.filter(function(k) { return x.l[k] > 0.009; }).map(function(k) { return '<div style="flex:' + x.l[k] + ' 1 0;background:' + FIN_REL_COR[k] + '"></div>'; }).join('') +
      '</div></div><div class="hv">' + fR(x.v) + '</div></div>';
  }).join('') + (resto.length ? '<div class="ks">e mais ' + resto.length + (resto.length === 1 ? ' evento' : ' eventos') + ', somando ' + fR(resto.reduce(function(s, x) { return s + x.v; }, 0)) + '</div>' : '') + '</div>';
}

// dados.anterior = { vendido, rot } do período anterior (ou nada);
// dados.pagamentos = o que entrou no período, de eventos de qualquer data.
function _finRelPainel(eventos, cfg, dados) {
  if (!eventos.length) return '';
  var sit = cfg.situacao, ant = dados.anterior;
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
  var T = {};
  chaves.concat(['vendido', 'iss', 'total']).forEach(function(k) { T[k] = _finRelR2(evs.reduce(function(s, l) { return s + (l[k] || 0); }, 0)); });
  var qtd = function(k) { return evs.filter(function(l) { return l[k] > 0.009; }).length; };
  var nEv = function(n) { return n + (n === 1 ? ' evento' : ' eventos'); };

  var claro = function(cor) { return 'rgb(' + [1, 3, 5].map(function(i) { return Math.round(255 - (255 - parseInt(cor.substr(i, 2), 16)) * 0.11); }).join(',') + ')'; };
  var tile = function(k, rot, valor, sub) {
    return '<div class="kpi" style="background:linear-gradient(135deg,' + claro(FIN_REL_COR[k]) + ',#fff 70%)"><div class="kr">' + rot + '</div><div class="kv">' + fR(valor) + '</div><div class="ks">' + sub + '</div></div>';
  };
  var tiles = '';
  if (sit === 'tudo') {
    var comp = '';
    if (ant && ant.vendido > 0.009) {
      var p = Math.round((T.vendido - ant.vendido) / ant.vendido * 100);
      comp = '<br>' + (p === 0 ? 'igual ao ' : '<b class="' + (p > 0 ? 'sobe' : 'desce') + '">' + Math.abs(p) + '% ' + (p > 0 ? 'a mais' : 'a menos') + '</b> que ' + (/^\d/.test(ant.rot) ? 'os ' : 'o ')) + ant.rot;
      if (p === 0 && /^\d/.test(ant.rot)) comp = '<br>igual aos ' + ant.rot;
    }
    tiles += tile('vendido', 'Vendido', T.vendido, nEv(evs.length) + ' · média ' + fR(T.vendido / (qtd('vendido') || 1)).replace(/,\d\d$/, '') + comp);
  }
  chaves.forEach(function(k) { tiles += tile(k, FIN_REL_ROT[k], T[k], nEv(qtd(k)) + (k === 'recebido' && T.iss > 0.009 ? '<br>+ ISS retido ' + fR(T.iss) : '')); });
  if (chaves.length === 1) tiles += tile(sit, 'Média por evento', qtd(sit) ? T[sit] / qtd(sit) : 0, 'entre os que têm valor');

  var falta = _finRelR2((T.pendente || 0) + (T.atrasado || 0));
  // Recebido: pela data do pagamento (12-30: por data da festa parecia errado,
  // um PIX de 30/12 aparecia em outra semana). Em aberto: pelo vencimento.
  var colunas = '';
  if (sit === 'tudo' || sit === 'recebido') {
    colunas = _finRelGrafColunas(dados.pagamentos || [], ['recebido'], 'Recebido', 'Pela data do pagamento, de festas de qualquer data', dados.ini, dados.fim);
  } else {
    var abertos = [];
    eventos.forEach(function(ev) { ev.filtradas.forEach(function(l) { abertos.push({ data: l.venc, nome: ev.nome, pendente: l.pendente, atrasado: l.atrasado }); }); });
    colunas = _finRelGrafColunas(abertos, chaves, 'A receber', 'Pela data de vencimento', '', '');
  }
  var rosca = _finRelGrafRosca(T, chaves, sit === 'tudo' ? 'Quanto já entrou' : 'Do que falta entrar', _finRelCompacto(falta), 'a receber');
  var quem = _finRelGrafQuem(evs, sit === 'recebido' ? ['recebido'] : ['atrasado', 'pendente'].filter(function(k) { return chaves.indexOf(k) !== -1; }), sit === 'recebido' ? 'Maiores recebimentos' : 'Quem falta pagar');

  // Vendido nem sempre fecha com recebido + a receber: diz por quê.
  var dif = sit === 'tudo' ? _finRelR2(T.vendido - T.total) : 0;
  var nota = Math.abs(dif) >= 1 ? '<div class="ks">Recebido + a receber dá ' + fR(Math.abs(dif)) + (dif > 0 ? ' a menos' : ' a mais') + ' que o vendido (ISS retido, desconto ou pagamento a mais, por exemplo).</div>' : '';
  // Uma faixa só, baixa (ela achou grande quando cada gráfico tinha a sua linha).
  var quadros = [colunas, rosca, quem].filter(Boolean);
  var faixa = quadros.length ? '<div class="grafs g' + quadros.length + '">' + quadros.join('') + '</div>' : '';
  return '<div class="painel"><div class="kpis">' + tiles + '</div>' + faixa + nota + '</div>';
}

// Balão com o valor exato (roda dentro da janela do relatório).
function _finRelBalao() {
  var b = document.createElement('div');
  b.className = 'balao';
  document.body.appendChild(b);
  var mostra = function(el, x, y) {
    b.textContent = el.getAttribute('data-t');
    b.style.display = 'block';
    b.style.left = Math.max(8, Math.min(x + 14, innerWidth - b.offsetWidth - 8)) + 'px';
    b.style.top = Math.max(8, y - b.offsetHeight - 12) + 'px';
  };
  document.addEventListener('mousemove', function(e) {
    var el = e.target.closest && e.target.closest('[data-t]');
    if (el) mostra(el, e.clientX, e.clientY); else b.style.display = 'none';
  });
  document.addEventListener('focusin', function(e) {
    if (!e.target.hasAttribute('data-t')) return;
    var r = e.target.getBoundingClientRect();
    mostra(e.target, r.left + r.width / 2, r.top + 40);
  });
}

// Caber em 1 folha sem espremer (roda dentro da janela do relatório): ao
// imprimir, mede no tamanho da folha e reduz no máximo até 85%. Se nem assim
// couber, imprime no tamanho normal em mais folhas.
function _finRelFolha() {
  var mm = 96 / 25.4, alvo = null;
  var volta = function() { document.body.classList.remove('imp'); if (alvo) { alvo.style.zoom = ''; alvo.style.width = ''; } };
  window.addEventListener('beforeprint', function() {
    alvo = document.querySelector('.folha');
    if (!alvo) return;
    volta();
    document.body.classList.add('imp');
    // A4 com margem de 8 mm, menos o espaço das logos do papel timbrado.
    var alt = (297 - 16 - 43 - 3) * mm, larg = 194 * mm;
    for (var z = 100; z >= 85; z -= 1) {
      alvo.style.zoom = z / 100;
      alvo.style.width = larg / (z / 100) + 'px';
      if (alvo.offsetHeight * z / 100 <= alt) return;
    }
    alvo.style.zoom = ''; alvo.style.width = '';
  });
  window.addEventListener('afterprint', volta);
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
    var grupos = [['ct', 'Contrato']].concat(cfg.fechamento ? [['fch', 'Fechamento']] : [], dados.temServico && sit !== 'pendente' && sit !== 'atrasado' && sit !== 'aberto' ? [['srv', 'Pedido / Degust.']] : []);
    // Pedido / Degustação só existe quando o PIX entrou: uma coluna basta.
    // "A receber" do Fechamento sem nada em aberto, e Total igual a uma coluna
    // só, também não entram: sobra largura e o nome cabe em uma linha.
    var temAberto = function(origem) { return eventos.some(function(ev) { return ev.filtradas.some(function(l) { return l.origem === origem && l.pendente + l.atrasado > 0.009; }); }); };
    var colsDe = function(g) { return g[0] === 'srv' ? ['recebido'] : g[0] === 'fch' && colsG.length > 1 && !temAberto('fch') ? ['vendido', 'recebido'] : colsG; };
    var temTotal = grupos.length > 1 && (sit === 'recebido' || temAberto('fch'));
    var N = function(v) { return R(v).replace(/^R\$\s*/, ''); }; // o R$ vai uma vez só, no cabeçalho
    var totCol = sit === 'tudo' || sit === 'aberto' ? 'aberto' : sit;
    var T = {};
    var val = function(ev, origem, k) {
      var ls = ev.filtradas.filter(function(l) { return !origem || l.origem === origem; });
      if (k === 'vendido') return origem === 'fch' ? ev.vendidoFch : origem === 'ct' ? ev.vendidoCt : origem === 'srv' ? (ev.vendidoSrv || 0) : ev.vendido;
      if (k === 'aberto') return _finRelR2(soma(ls, 'pendente') + soma(ls, 'atrasado'));
      return soma(ls, k);
    };
    // Total: quanto está atrasado e quanto está pendente (com gráficos, os cartões já dizem).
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
      var cls = k === 'aberto' ? (at > 0.009 ? 'atrasado' : 'pendente') : k;
      return '<td class="n ' + cls + '">' + N(v) + '</td>';
    };
    var celTot = function(origem, k) {
      var chave = (origem || 'tot') + '|' + k;
      var v = _finRelR2(T[chave] || 0), at = _finRelR2(T[chave + '|at'] || 0), pe = _finRelR2(T[chave + '|pe'] || 0);
      return '<td class="n">' + N(v) + (k === 'aberto' && cfg.graficos === false && (temTotal ? !origem : origem === 'ct') ? resumo(at, pe) : '') + '</td>';
    };
    // Parcelas em aberto embaixo do evento: cada uma é uma linha da tabela, com
    // o valor na própria coluna "A receber" (12-30: fora da coluna ficava torto).
    // Com uma parcela só, o valor já está na linha do evento.
    var abertas = function(ev) {
      if (sit === 'recebido') return '';
      var ls = ev.filtradas.filter(function(l) { return l.pendente + l.atrasado > 0.009; });
      return ls.map(function(l, i) {
        var nome = l.p.isFechamento ? 'Fechamento' : String(l.p.descricao || 'Parcela').split(' — ')[0], at = l.atrasado > 0.009, cls = at ? 'atrasado' : 'pendente';
        var quando = l.venc ? (at ? 'atrasado desde ' : 'vence em ') + fd(l.venc) : cls;
        return '<tr class="sub2' + (i === ls.length - 1 ? ' ult' : '') + '"><td></td><td>' + _finRelEsc(nome) + ' · <span class="' + cls + '">' + quando + '</span></td>' +
          grupos.map(function(g) { return colsDe(g).map(function(k) {
            var aqui = ls.length > 1 && l.origem === g[0] && (k === 'aberto' || k === 'pendente' || k === 'atrasado');
            return '<td class="n ' + cls + '">' + (aqui ? N(k === 'aberto' ? _finRelR2(l.pendente + l.atrasado) : l[k]) : '') + '</td>';
          }).join(''); }).join('') + (temTotal ? '<td></td>' : '') + '</tr>';
      }).join('');
    };
    corpo = '<table class="grade"><thead>' +
      '<tr><th rowspan="2">Data</th><th rowspan="2">Evento</th>' +
        grupos.map(function(g) { return '<th class="g" colspan="' + colsDe(g).length + '">' + g[1] + '</th>'; }).join('') +
        (temTotal ? '<th class="g">Total</th>' : '') + '</tr>' +
      '<tr>' + grupos.map(function(g) { return colsDe(g).map(function(k) { return '<th class="n">' + rotG[k] + '</th>'; }).join(''); }).join('') +
        (temTotal ? '<th class="n">' + rotG[totCol] + '</th>' : '') + '</tr></thead>' +
      eventos.map(function(ev) {
        var ab = abertas(ev);
        return '<tbody class="' + (ab ? 'cab' : '') + '"><tr><td class="d">' + (fd(ev.data) || '—') + '</td><td>' + _finRelEsc(ev.nome) + '</td>' +
          grupos.map(function(g) { return colsDe(g).map(function(k) { return cel(ev, g[0], k); }).join(''); }).join('') +
          (temTotal ? cel(ev, '', totCol) : '') + '</tr>' + ab + '</tbody>';
      }).join('') +
      '<tfoot><tr><td></td><td>Total (' + eventos.length + ' evento' + (eventos.length === 1 ? '' : 's') + ')</td>' +
        grupos.map(function(g) { return colsDe(g).map(function(k) { return celTot(g[0], k); }).join(''); }).join('') +
        (temTotal ? celTot('', totCol) : '') + '</tr></tfoot></table>';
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
  // Título = nome sugerido do arquivo em "Salvar como PDF" (sem barra nas datas).
  var arquivo = ('Relatório de receitas - ' + periodo + (cfg.situacao === 'tudo' ? '' : ' - ' + nomes[cfg.situacao])).replace(/\//g, '-').replace(/[\\:*?"<>|]/g, '');
  return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + _finRelEsc(arquivo) + '</title><style>' +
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
    'body.cg{background:#f4f1eb}.cg .corpo{background:#fff;border-radius:16px;padding:10px 14px;box-shadow:0 6px 20px rgba(60,50,35,.07)}' +
    '.painel{margin-bottom:14px}.painel i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px;flex:none}' +
    '.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:10px}' +
    '.kpi,.graf{background:#fff;border:1px solid #ebe6dc;border-radius:12px;padding:10px 14px;box-shadow:0 3px 12px rgba(60,50,35,.06);page-break-inside:avoid;break-inside:avoid;min-width:0;box-sizing:border-box}' +
    '.kr{font-size:11px;color:#555}.kv{font-size:18px;font-weight:700;margin:2px 0;white-space:nowrap;letter-spacing:-.3px}.ks{font-size:11px;color:#666;line-height:1.45}.sobe{color:#2c6e43}.desce{color:#b03a28}' +
    '.gt{font-size:12px;font-weight:700}.gs{font-size:10px;color:#666;margin-top:1px}.leg{font-size:10px;color:#555;display:flex;gap:12px;flex-wrap:wrap;margin:4px 0 6px}' +
    '.grafs{display:grid;gap:10px;margin-bottom:10px}.g1{max-width:560px}.g2{grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);max-width:1000px}.g3{grid-template-columns:minmax(0,1.25fr) minmax(0,.85fr) minmax(0,1.25fr)}@media (max-width:1000px){.g3{grid-template-columns:minmax(0,1.4fr) minmax(0,1fr)}.g3>:last-child{grid-column:1/-1}}' +
    '.cols{display:flex;gap:6px;border-bottom:1px solid #d6cfc5}.col{flex:1;min-width:0;text-align:center;position:relative;padding-bottom:18px;margin-bottom:-18px}.ca{height:104px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center}.cv{font-size:11px;font-weight:700;margin-bottom:4px;white-space:nowrap}.cr{position:absolute;left:0;right:0;bottom:0;font-size:10px;color:#666;white-space:nowrap}' +
    '.cols{margin-top:8px;margin-bottom:18px}.cb{width:62%;max-width:52px;display:flex;flex-direction:column;gap:2px}.cb>div:first-child{border-radius:9px 9px 0 0}' +
    '.grade tbody.cab tr:first-child td{border-bottom:none;padding-bottom:1px}.grade .sub2 td{padding-top:1px;padding-bottom:1px;border-bottom:none;font-size:11px;color:#555}.grade .sub2 td.atrasado{color:#c62828}.grade .sub2 td.pendente{color:#a66a00}.grade .sub2 td:nth-child(2){padding-left:16px}.grade .sub2.ult td{border-bottom:1px solid #e3e3e3;padding-bottom:6px}.grade tbody{page-break-inside:avoid;break-inside:avoid}' +
    '.rosca{display:flex;align-items:center;gap:16px;margin-top:8px}.rs{position:relative;width:116px;height:116px;flex:none}.rs svg{width:100%;height:100%}.rc{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none}.rc b{font-size:12px;white-space:nowrap}.rc span{font-size:9px;color:#666}' +
    '.rl{flex:1;min-width:0;font-size:11px}.rl>div{display:flex;align-items:center;padding:3px 0}.rl span{flex:1}' +
    '.hb{display:grid;grid-template-columns:minmax(0,34%) 1fr 78px;gap:10px;align-items:center;padding:2px 0;font-size:11px}.gt+.hb{margin-top:8px}.hn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ht{background:#f4f1eb;border-radius:0 7px 7px 0}.hs{display:flex;gap:2px;height:10px;border-radius:0 7px 7px 0;overflow:hidden}.hv{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;font-weight:700}' +
    '.balao{display:none;position:fixed;z-index:9;background:#fff;border:1px solid #ebe6dc;border-radius:10px;box-shadow:0 8px 24px rgba(60,50,35,.18);padding:8px 12px;font-size:12px;line-height:1.5;white-space:pre-line;pointer-events:none;max-width:300px}' +
    // Medidas da folha: classe posta ao imprimir (_finRelFolha), para poder medir antes.
    '.imp .kpi,.imp .graf,.cg.imp .corpo{box-shadow:none}.cg.imp .corpo{padding:0;border-radius:0}.imp .painel{padding-right:2px;margin-bottom:8px}.imp .kpis,.imp .grafs{gap:8px;margin-bottom:8px}.imp .kpis{grid-template-columns:repeat(auto-fit,minmax(110px,1fr))}.imp .kpi{padding:7px 10px}.imp .kv{font-size:15px}.imp .graf{padding:8px 11px}.imp .g3{grid-template-columns:minmax(0,1.4fr) minmax(0,1fr)}.imp .g3>:last-child{grid-column:1/-1}.imp .ca{height:88px}.imp .rs{width:100px;height:100px}.imp .rc b{font-size:11px}.imp .rosca{gap:10px}.imp .rl{font-size:10px}.imp .hb{padding:1px 0}.imp .grade td{padding-top:4px;padding-bottom:4px}.imp .grade tbody.cab tr:first-child td{padding-bottom:0}.imp .grade .sub2 td{padding-top:1px;padding-bottom:1px}.imp .grade .sub2.ult td{padding-bottom:4px}.imp .grade th{padding:3px 6px}.imp .grade td.n{padding-left:4px}.imp .grade{margin-bottom:0}.imp .grade th.g{white-space:nowrap}.imp .ks{font-size:10px}.imp .kpi .ks{white-space:nowrap}' +
    '@page{size:A4;margin:8mm}@media print{.sub{font-size:11px;margin:0}body .rt-esp-topo{height:25mm}.barra,.balao{display:none!important}body,body.cg{margin:0;background:#fff}.painel,.painel *{-webkit-print-color-adjust:exact;print-color-adjust:exact}}' +
    '</style></head><body' + (cfg.graficos !== false ? ' class="cg"' : '') + '>' +
    '<div class="barra"><button onclick="window.print()">Imprimir</button></div>' +
    '<h1>Relatório de receitas</h1>' +
    '<div class="sub">Eventos: ' + periodo + ' · ' + nomes[cfg.situacao] + (cfg.fechamento ? ' · com Fechamento' : ' · sem Fechamento') +
      (busca ? ' · busca "' + _finRelEsc(busca) + '"' : '') + (cfg.nivel === 'evento' ? ' · valores em R$' : '') + ' · gerado em ' + agora.toLocaleDateString('pt-BR') + ' ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '</div>' +
    '<div class="folha">' +
    (cfg.graficos !== false ? _finRelPainel(eventos, cfg, dados) : '') +
    '<div class="corpo">' + corpo + '</div></div>' +
    '<script>(' + _finRelFolha.toString() + ')()<\/script>' +
    (cfg.graficos !== false ? '<script>(' + _finRelBalao.toString() + ')()<\/script>' : '') +
    '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script>' +
    '</body></html>';
}
