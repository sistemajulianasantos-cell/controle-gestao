// ─── RESULTADO POR EVENTO (menu Financeiro, pedido 12-07) ───────────────────
// Lucro ou prejuízo de cada evento: o que o Orçamento previu x o que a festa
// consumiu de verdade no Sistema Separação (retorno do coordenador).
//
// Ligações: contrato.orcamentoId → orçamento (previsto, via _orcCalcResumo, o
// mesmo cálculo da Calculadora); festa da Separação.contratoOrigemId (ou
// nome+data) → consumo, quebras, convidados na portaria. Equipe real =
// Pagamentos da Equipe lançados para o contrato (sem eles, fica o previsto e
// avisa). Cobranças extras = Fechamentos do contrato.
//
// Regras do real (escolhidas para não esconder custo):
// • Item do orçamento sem registro de consumo na festa → mantém o previsto.
// • Copos/taças voltam: custo de uso = o previsto; quebra soma à parte.
// • Fornecido pelo cliente (ou Pacote Essencial nas bebidas alcoólicas) → 0.
// • Categoria cobrada por fator no orçamento (ex.: Descartáveis por
//   convidado): se a festa registrou consumo dela, o consumo substitui o fator.
// • Preço: o mesmo do orçamento; item fora do orçamento, o do Cadastro.
// Só leitura: nada aqui grava, nem na Gestão nem na Separação.

var _reMes = null;              // 'AAAA-MM'
var _reFestas = null;           // festas do mês lidas da Separação (null = não lidas)
var _reFestasMes = '';
var _reCarregando = false;
var _reErro = '';
var _reCfgSep = null;           // item_config da Separação, por chave normalizada
var _reAberto = '';             // contrato aberto no detalhe
var _RE_MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
var _RE_EQUIPE_IDS = { 'auto-bt': 1, 'auto-bb': 1, 'auto-hb': 1, 'auto-cd': 1, 'auto-cp': 1, 'auto-bonus-head': 1 };

function _reEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function _reR(n) {
  var v = Number(n) || 0;
  return (v < 0 ? '- ' : '') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function _reQ(n) {
  var v = Math.round((Number(n) || 0) * 100) / 100;
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}
function _rePct(n) { return (Math.round((Number(n) || 0) * 10) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'; }
function _reNorm(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
}
function _reCor(v) { return v < -0.005 ? 'var(--red)' : (v > 0.005 ? 'var(--green)' : 'var(--text2)'); }

// Nome da Separação sem o sufixo de fornecimento ("VODKA X CONSIGNADO" → "VODKA X").
function _reSemSufixo(nome) {
  var n = String(nome || '').trim();
  var suf = (typeof _SUFIXOS_FORNECIMENTO_SEP !== 'undefined') ? _SUFIXOS_FORNECIMENTO_SEP : [];
  var semAc = _reNorm(n);
  for (var i = 0; i < suf.length; i++) {
    var s = ' ' + suf[i].toUpperCase();
    if (semAc.slice(-s.length) === s) return n.slice(0, n.length - s.length).trim();
  }
  return n;
}
function _reFornDoNome(nome) {
  var semAc = _reNorm(nome);
  var suf = (typeof _SUFIXOS_FORNECIMENTO_SEP !== 'undefined') ? _SUFIXOS_FORNECIMENTO_SEP : [];
  for (var i = 0; i < suf.length; i++) {
    if (semAc.slice(-(suf[i].length + 1)) === ' ' + suf[i].toUpperCase()) return suf[i];
  }
  return '';
}
// Chave do item: id do insumo do Cadastro (nome + apelidos); fora dele, o nome.
function _reChave(nome) {
  var limpo = _reSemSufixo(nome);
  var ins = typeof buscarInsumoPorNome === 'function' ? buscarInsumoPorNome(limpo) : null;
  return ins && ins.id ? 'id:' + ins.id : 'n:' + _reNorm(limpo);
}
function _reCatDe(nome, catFallback) {
  var ins = typeof buscarInsumoPorNome === 'function' ? buscarInsumoPorNome(_reSemSufixo(nome)) : null;
  return (ins && ins.categoria) || catFallback || 'OUTROS';
}
function _reEhAlc(cat) { return _reNorm(cat) === _reNorm('BEBIDAS ALCOÓLICAS'); }
function _reEhCopo(cat) { return _reNorm(cat).indexOf('COPO') !== -1; }
function _rePrecoCadastro(nome) {
  return typeof _orcPrecoInsumo === 'function' ? (Number(_orcPrecoInsumo(_reSemSufixo(nome))) || 0) : 0;
}
// Unidades por caixa no Cadastro de itens da Separação (copos chegam lá em cx).
function _reFatorSep(nome) {
  if (!_reCfgSep) return 0;
  var k = typeof _normalizarChaveEstoqueSep === 'function' ? _normalizarChaveEstoqueSep(nome) : _reNorm(nome);
  var c = _reCfgSep[k];
  return c ? (Number(c.unidadesPorEmbalagem) || 0) : 0;
}
function _reUnidadeCaixa(un) { return /^(CX|CAIXA|FD|FARDO|PCT|PACOTE)/i.test(String(un || '').trim()); }

function _reDataISO(d) {
  if (!d) return '';
  if (typeof d === 'string') return d.slice(0, 10);
  if (d.toDate) d = d.toDate();
  else if (d.seconds != null) d = new Date(d.seconds * 1000);
  if (!(d instanceof Date) || isNaN(d)) return '';
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function _reDataHora(d) {
  if (!d) return '';
  if (d.toDate) d = d.toDate(); else if (d.seconds != null) d = new Date(d.seconds * 1000);
  return d instanceof Date && !isNaN(d) ? d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
}

// ─── DADOS ──────────────────────────────────────────────────────────────────
function _reContratosDoMes(mes) {
  return (D.contratos || []).filter(function(c) {
    return c.status !== 'cancelado' && String(c.data || '').slice(0, 7) === mes;
  }).sort(function(a, b) { return String(a.data).localeCompare(String(b.data)); });
}
function _reOrcDo(c) {
  var lista = D.orcamentos || [];
  return (c.orcamentoId && lista.find(function(o) { return o.id === c.orcamentoId; })) ||
    lista.find(function(o) { return o.contratoId === c.id; }) || null;
}
function _reFestaDo(c) {
  if (!_reFestas) return null;
  var porId = _reFestas.find(function(f) { return f.contratoOrigemId === c.id; });
  if (porId) return porId;
  var nome = _reNorm(c.nomeEvento || c.nome);
  return _reFestas.find(function(f) {
    return _reDataISO(f.data) === c.data && (_reNorm(f.nome) === nome || _reNorm(f.nome) === _reNorm(c.nome));
  }) || null;
}
function _reRetornoFeito(f) {
  return !!f && (f.status === 'galpao' || f.status === 'concluida' || !!f.retornoFim);
}

async function _reCarregarFestas(forcar) {
  var mes = _reMes;
  if (_reCarregando || (!forcar && _reFestas && _reFestasMes === mes)) return;
  if (typeof window.buscarFestasSeparacaoPeriodo !== 'function') return;
  _reCarregando = true; _reErro = '';
  try {
    if (window.separacaoAuthReady) await window.separacaoAuthReady;
    if (!window.separacaoLogado || !window.separacaoLogado()) { _reFestas = null; return; }
    var p = mes.split('-');
    var ini = new Date(+p[0], +p[1] - 1, 1), fim = new Date(+p[0], +p[1], 1);
    var res = await Promise.all([
      window.buscarFestasSeparacaoPeriodo(ini, fim),
      _reCfgSep ? null : (window.buscarItemConfigSeparacao ? window.buscarItemConfigSeparacao() : null),
    ]);
    if (res[1]) {
      _reCfgSep = {};
      res[1].forEach(function(c) {
        var k = typeof _normalizarChaveEstoqueSep === 'function' ? _normalizarChaveEstoqueSep(c.nomeKey || c.nome || c.id) : _reNorm(c.nome);
        if (k) _reCfgSep[k] = c;
      });
    }
    if (mes !== _reMes) return; // trocou de mês no meio da leitura
    if (!res[0]) { _reErro = 'Não consegui ler as festas do Sistema Separação.'; _reFestas = null; return; }
    _reFestas = res[0];
    _reFestasMes = mes;
  } catch (e) {
    console.error('[Resultado por Evento] leitura das festas:', e);
    _reErro = 'Não consegui ler as festas do Sistema Separação.';
  } finally {
    _reCarregando = false;
    _reRenderSeVisivel();
  }
}
function reAtualizar() { _reCfgSep = null; _reCarregarFestas(true); rResultadoEvento(); }

// ─── CÁLCULO ────────────────────────────────────────────────────────────────
function _reCalcular(c) {
  var orc = _reOrcDo(c);
  var festa = _reFestaDo(c);
  var retornoFeito = _reRetornoFeito(festa);
  var pacote = c.pacote || (orc && orc.pacoteFechado) || 'completo';
  var semBebAlc = pacote === 'essencial' || c.bebidasPor === 'cliente';
  var avisos = [];

  // Receita
  var valorContrato = Number(c.valorNum) || 0;
  var extras = (D.fechamentos || []).filter(function(f) { return f.contratoId === c.id; })
    .reduce(function(s, f) { return s + (Number(f.totalExtras) || 0); }, 0);

  // Previsto (orçamento)
  var r = null;
  if (orc && typeof _orcCalcResumo === 'function') {
    try { r = _orcCalcResumo(orc); } catch (e) { console.error('[Resultado por Evento] resumo do orçamento', e); }
  }
  if (!orc) avisos.push('Contrato sem orçamento ligado: não há previsto para comparar.');

  var linhas = {}; // chave → linha de insumo
  var ordem = [];
  var linha = function(chave, nome, cat) {
    if (!linhas[chave]) { linhas[chave] = { chave: chave, nome: nome, cat: cat, prevQtd: 0, prevCusto: 0, preco: 0, temPrev: false,
      festa: null, consUn: 0, quebraUn: 0, unidade: '', forn: '', registrado: false, realCusto: 0, quebraCusto: 0, nota: '' }; ordem.push(chave); }
    return linhas[chave];
  };

  var equipePrev = 0, outrosPrev = [], adic = null;
  if (r) {
    r.itens.forEach(function(it) {
      if (_RE_EQUIPE_IDS[it.id]) equipePrev += Number(it.total) || 0;
      else outrosPrev.push({ id: it.id, nome: it.nome || it.descricao || 'Item', total: Number(it.total) || 0 });
    });
    (r.insumos || []).forEach(function(i) {
      if (typeof _orcInsumoSemValor === 'function' && _orcInsumoSemValor(i)) return;
      var cat = typeof _orcCatDoInsumo === 'function' ? _orcCatDoInsumo(i) : (i.cat || 'OUTROS');
      if (semBebAlc && (_reEhAlc(cat) || _reEhAlc(i.cat))) return;
      var preco = i.viaRevenda ? _rePrecoCadastro(i.nome) : (Number(i.custoGarrafa) || 0);
      var l = linha(_reChave(i.nome), i.nome, cat);
      l.prevQtd += Number(i.qtdGarrafas) || 0;
      l.prevCusto += (Number(i.qtdGarrafas) || 0) * preco;
      if (!l.preco) l.preco = preco;
      l.temPrev = true;
    });
    adic = typeof _orcGetAdic === 'function' ? _orcGetAdic(orc) : null;
  }
  var impPct = adic && adic.imposto.inclui ? adic.imposto.pct : 0;
  var comPct = adic && adic.comissao.inclui ? adic.comissao.pct : 0;

  // Real (festa da Separação)
  var tetoReal = {}; // fatorId → custo consumido das categorias cobradas por fator
  var tetoSemPreco = {};
  if (festa) {
    (festa.itens || []).forEach(function(it) {
      var enviado = (Number(it.qtdConferida) || Number(it.qtdSeparada) || 0) + (Number(it.qtdReposta) || 0);
      var temConsumo = it.qtdConsumida !== undefined && it.qtdConsumida !== null;
      if (!enviado && !temConsumo && !(Number(it.qtdDanificada) > 0)) return;
      var nomeLimpo = _reSemSufixo(it.nome);
      var cat = _reCatDe(it.nome, it.categoria);
      var l = linha(_reChave(it.nome), nomeLimpo, cat);
      var fator = _reFatorSep(it.nome);
      var cons = Number(it.qtdConsumida) || 0;
      if (fator > 0 && _reUnidadeCaixa(it.unidade)) cons = cons * fator;
      l.festa = true;
      l.consUn += cons;
      l.quebraUn += Number(it.qtdDanificada) || 0;
      l.unidade = l.unidade || ((fator > 0 && _reUnidadeCaixa(it.unidade)) ? 'un' : (it.unidade || 'un'));
      l.forn = l.forn || it.fornecimento || _reFornDoNome(it.nome);
      if (temConsumo || retornoFeito) l.registrado = true;
    });
  } else {
    avisos.push(_reFestas ? 'Festa não encontrada no Sistema Separação: o consumo real ficou igual ao previsto.' : 'Sistema Separação não conectado: o consumo real ficou igual ao previsto.');
  }
  if (festa && !retornoFeito) avisos.push('Retorno da festa ainda não concluído: itens sem consumo registrado ficaram com o previsto.');

  var custoInsumosPrev = 0, custoInsumosReal = 0, custoQuebras = 0;
  ordem.forEach(function(k) {
    var l = linhas[k];
    if (!l.preco) l.preco = _rePrecoCadastro(l.nome);
    var cfgCat = typeof _orcCfgCat === 'function' ? _orcCfgCat(l.cat) : { modo: 'cardapio', fator: '' };
    var teto = cfgCat.modo === 'teto' && !l.temPrev;
    var doCliente = l.forn === 'cliente' || (semBebAlc && _reEhAlc(l.cat));
    if (doCliente) { l.realCusto = 0; l.nota = 'Fornecido pelo cliente'; }
    else if (_reEhCopo(l.cat)) { l.realCusto = l.prevCusto; l.nota = l.temPrev ? 'Copo volta: custo de uso igual ao previsto' : ''; }
    else if (l.festa && l.registrado) { l.realCusto = l.consUn * l.preco; }
    else if (l.temPrev) { l.realCusto = l.prevCusto; l.nota = 'Sem registro de consumo: mantido o previsto'; }
    if (teto) {
      // Categoria que o orçamento cobra por fator (ou só consulta, como Material):
      // consumo vai para o fator, não vira linha de insumo.
      // Item consumido sem preço deixa o fator com o previsto (zerar esconderia custo).
      if (cfgCat.fator && l.festa && l.registrado && !doCliente && l.consUn > 0) {
        if (!l.preco) { tetoSemPreco[cfgCat.fator] = 1; avisos.push('Consumo sem preço no Cadastro: ' + l.nome + ' (mantido o previsto do item por fator).'); }
        tetoReal[cfgCat.fator] = (tetoReal[cfgCat.fator] || 0) + l.consUn * l.preco;
      }
      l.realCusto = 0;
      l.nota = cfgCat.fator ? 'Somado no item por fator do orçamento' : 'Não é consumo (material)';
    }
    l.quebraCusto = doCliente ? 0 : l.quebraUn * l.preco;
    if (l.quebraUn > 0 && !l.preco) avisos.push('Quebra sem preço no Cadastro: ' + l.nome + '.');
    if (l.festa && l.registrado && l.consUn > 0 && !l.preco && !doCliente && !teto) avisos.push('Consumo sem preço no Cadastro: ' + l.nome + '.');
    custoInsumosPrev += l.prevCusto;
    custoInsumosReal += l.realCusto;
    custoQuebras += l.quebraCusto;
  });

  // Outros custos do orçamento (frete, alimentação, descartáveis por convidado...)
  var outrosReal = outrosPrev.map(function(o) {
    var fid = String(o.id || '').indexOf('auto-') === 0 ? o.id.slice(5) : '';
    var real = (fid && tetoReal[fid] > 0 && !tetoSemPreco[fid]) ? tetoReal[fid] : o.total;
    return { nome: o.nome, prev: o.total, real: real, trocado: real !== o.total };
  });
  var outrosPrevTot = outrosPrev.reduce(function(s, o) { return s + o.total; }, 0);
  var outrosRealTot = outrosReal.reduce(function(s, o) { return s + o.real; }, 0);

  // Equipe real
  var pags = (D.pagamentosEquipe || []).filter(function(p) { return p.contratoId === c.id; });
  var equipeReal = pags.length ? pags.reduce(function(s, p) { return s + (Number(p.total) || 0); }, 0) : equipePrev;
  if (!pags.length && orc) avisos.push('Pagamentos da Equipe ainda não lançados: equipe real ficou igual à prevista.');

  var receitaPrev = valorContrato, receitaReal = valorContrato + extras;
  var impPrev = receitaPrev * (impPct + comPct) / 100, impReal = receitaReal * (impPct + comPct) / 100;
  var custoPrev = custoInsumosPrev + equipePrev + outrosPrevTot + impPrev;
  var custoReal = custoInsumosReal + custoQuebras + equipeReal + outrosRealTot + impReal;
  var lucroPrev = receitaPrev - custoPrev, lucroReal = receitaReal - custoReal;

  return {
    c: c, orc: orc, festa: festa, retornoFeito: retornoFeito, pacote: pacote, avisos: avisos,
    valorContrato: valorContrato, extras: extras, receitaPrev: receitaPrev, receitaReal: receitaReal,
    linhas: ordem.map(function(k) { return linhas[k]; }),
    custoInsumosPrev: custoInsumosPrev, custoInsumosReal: custoInsumosReal, custoQuebras: custoQuebras,
    equipePrev: equipePrev, equipeReal: equipeReal, pags: pags,
    outros: outrosReal, outrosPrevTot: outrosPrevTot, outrosRealTot: outrosRealTot,
    impPct: impPct, comPct: comPct, impPrev: impPrev, impReal: impReal,
    custoPrev: custoPrev, custoReal: custoReal, lucroPrev: lucroPrev, lucroReal: lucroReal,
    margemPrev: receitaPrev ? lucroPrev / receitaPrev * 100 : 0,
    margemReal: receitaReal ? lucroReal / receitaReal * 100 : 0,
    convPrev: orc ? (orc.convidados || 0) : (parseInt(c.convidados, 10) || 0),
    convPortaria: festa && festa.convidadosPortaria != null ? festa.convidadosPortaria : null,
  };
}

function _reSituacao(x) {
  if (!x.orc) return { txt: 'Sem orçamento', cor: 'var(--amber)' };
  if (!x.festa) return { txt: _reFestas ? 'Sem festa na Separação' : 'Separação não conectada', cor: 'var(--amber)' };
  if (!x.retornoFeito) return { txt: 'Aguardando retorno', cor: 'var(--amber)' };
  if (!x.pags.length) return { txt: 'Falta pagamento da equipe', cor: 'var(--amber)' };
  return { txt: 'Completo', cor: 'var(--green)' };
}

// ─── TELA ───────────────────────────────────────────────────────────────────
function _reRenderSeVisivel() {
  var pg = document.getElementById('page-resultado-evento');
  if (pg && pg.classList.contains('active')) rResultadoEvento();
}

function reSetMes() {
  var m = document.getElementById('re-mes'), a = document.getElementById('re-ano');
  if (!m || !a) return;
  _reMes = a.value + '-' + m.value;
  _reAberto = '';
  _reCarregarFestas();
  rResultadoEvento();
}
function reAbrir(id) { _reAberto = _reAberto === id ? '' : id; rResultadoEvento(); }

function _reStatusSep() {
  var logado = window.separacaoLogado && window.separacaoLogado();
  if (_reCarregando) return '<span style="color:var(--text3)">Lendo as festas do Sistema Separação...</span>';
  if (_reErro) return '<span style="color:var(--amber)">' + _reEsc(_reErro) + '</span> <button class="btn-sm" onclick="reAtualizar()">Tentar de novo</button>';
  if (!logado) return 'Sistema Separação não conectado: sem ele o consumo real fica igual ao previsto. <button class="btn-sm" style="background:var(--bg3);border:1px solid var(--border2);margin-left:4px" onclick="abrirLoginEstoqueSeparacao()">Conectar Sistema Separação</button>';
  return '<span style="color:var(--green)">Festas do mês lidas do Sistema Separação</span> (' + (_reFestas ? _reFestas.length : 0) + '). <button class="btn-sm" onclick="reAtualizar()">Atualizar</button>';
}

function rResultadoEvento() {
  var cont = document.getElementById('re-body');
  if (!cont) return;
  if (!_reMes) {
    var h = new Date();
    _reMes = h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0');
  }
  if (!_reFestas || _reFestasMes !== _reMes) _reCarregarFestas();
  var p = _reMes.split('-');
  var anoAtual = new Date().getFullYear();
  var anos = [];
  for (var y = anoAtual + 1; y >= 2025; y--) anos.push(y);

  var contratos = _reContratosDoMes(_reMes);
  var calc = contratos.map(_reCalcular);
  var tot = calc.reduce(function(s, x) {
    s.receita += x.receitaReal; s.custo += x.custoReal; s.lucro += x.lucroReal; s.lucroPrev += x.lucroPrev; return s;
  }, { receita: 0, custo: 0, lucro: 0, lucroPrev: 0 });

  var html = '<div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:12px">' +
    '<div><label class="lbl">Mês</label><select id="re-mes" class="inp" style="width:120px" onchange="reSetMes()">' +
      _RE_MESES.map(function(n, i) { var v = String(i + 1).padStart(2, '0'); return '<option value="' + v + '"' + (v === p[1] ? ' selected' : '') + '>' + n + '</option>'; }).join('') +
    '</select></div>' +
    '<div><label class="lbl">Ano</label><select id="re-ano" class="inp" style="width:90px" onchange="reSetMes()">' +
      anos.map(function(a) { return '<option' + (String(a) === p[0] ? ' selected' : '') + '>' + a + '</option>'; }).join('') +
    '</select></div>' +
    '<div style="font-size:11px;color:var(--text2);flex:1;min-width:260px">' + _reStatusSep() + '</div></div>';

  html += '<div class="kpi-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:14px">' +
    _reKpi('Eventos no mês', String(calc.length), '') +
    _reKpi('Receita', _reR(tot.receita), '') +
    _reKpi('Custo real', _reR(tot.custo), '') +
    _reKpi('Lucro real', _reR(tot.lucro), _reCor(tot.lucro), 'Previsto: ' + _reR(tot.lucroPrev)) +
    '</div>';

  if (!calc.length) {
    html += '<div class="sec" style="padding:16px;font-size:12px;color:var(--text3)">Nenhum contrato com evento em ' + _RE_MESES[+p[1] - 1] + ' de ' + p[0] + '.</div>';
    cont.innerHTML = html;
    return;
  }

  html += '<div class="sec"><div style="overflow-x:auto"><table class="tbl" style="width:100%"><thead><tr>' +
    '<th>Data</th><th>Evento</th><th style="text-align:right">Receita</th><th style="text-align:right">Custo real</th>' +
    '<th style="text-align:right">Lucro previsto</th><th style="text-align:right">Lucro real</th><th style="text-align:right">Margem</th><th>Situação</th><th></th></tr></thead><tbody>';
  calc.forEach(function(x) {
    var s = _reSituacao(x);
    var aberto = _reAberto === x.c.id;
    html += '<tr style="cursor:pointer' + (aberto ? ';background:var(--bg3)' : '') + '" onclick="reAbrir(\'' + _reEsc(x.c.id) + '\')">' +
      '<td style="white-space:nowrap">' + _reEsc(fd(x.c.data)) + '</td>' +
      '<td><b>' + _reEsc(x.c.nomeEvento || x.c.nome || '—') + '</b>' + (x.c.nomeEvento && x.c.nome ? '<div style="font-size:10px;color:var(--text3)">' + _reEsc(x.c.nome) + '</div>' : '') + '</td>' +
      '<td style="text-align:right;font-family:var(--mono)">' + _reR(x.receitaReal) + '</td>' +
      '<td style="text-align:right;font-family:var(--mono)">' + _reR(x.custoReal) + '</td>' +
      '<td style="text-align:right;font-family:var(--mono);color:var(--text2)">' + _reR(x.lucroPrev) + '</td>' +
      '<td style="text-align:right;font-family:var(--mono);font-weight:700;color:' + _reCor(x.lucroReal) + '">' + _reR(x.lucroReal) + '</td>' +
      '<td style="text-align:right;font-family:var(--mono);color:' + _reCor(x.lucroReal) + '">' + _rePct(x.margemReal) + '</td>' +
      '<td style="font-size:11px;color:' + s.cor + '">' + s.txt +
        (!x.orc ? ' <button class="btn-sm" style="margin-left:4px" onclick="event.stopPropagation();reAbrirVinculo(\'' + _reEsc(x.c.id) + '\')">Vincular orçamento</button>' : '') + '</td>' +
      '<td style="font-size:11px;color:var(--text3);white-space:nowrap">' + (aberto ? 'Fechar' : 'Ver') + '</td></tr>';
    if (aberto) html += '<tr><td colspan="9" style="padding:0;background:var(--bg2)">' + _reDetalheHtml(x) + '</td></tr>';
  });
  html += '</tbody></table></div></div>';
  cont.innerHTML = html;
}

function _reKpi(titulo, valor, cor, sub) {
  return '<div class="sec" style="padding:12px 14px;margin:0"><div style="font-size:11px;color:var(--text3)">' + titulo + '</div>' +
    '<div style="font-size:18px;font-weight:700;font-family:var(--mono);margin-top:2px' + (cor ? ';color:' + cor : '') + '">' + valor + '</div>' +
    (sub ? '<div style="font-size:10px;color:var(--text3);margin-top:2px">' + sub + '</div>' : '') + '</div>';
}

// Linhas do quadro Previsto x Real (a tela e o PDF usam as mesmas).
function _reQuadro(x) {
  var L = [];
  L.push({ grupo: 'Receita' });
  L.push({ nome: 'Valor do contrato' + (x.pacote ? ' (Pacote ' + (x.pacote === 'essencial' ? 'Essencial' : 'Completo') + ')' : ''), prev: x.valorContrato, real: x.valorContrato });
  L.push({ nome: 'Cobranças extras (Fechamentos)', prev: 0, real: x.extras });
  L.push({ nome: 'Receita total', prev: x.receitaPrev, real: x.receitaReal, total: true });
  L.push({ grupo: 'Custos' });
  L.push({ nome: 'Bebidas e insumos consumidos', prev: x.custoInsumosPrev, real: x.custoInsumosReal, custo: true });
  L.push({ nome: 'Quebras e perdas', prev: 0, real: x.custoQuebras, custo: true });
  L.push({ nome: 'Equipe' + (x.pags.length ? '' : ' (pagamentos não lançados)'), prev: x.equipePrev, real: x.equipeReal, custo: true });
  L.push({ nome: 'Frete, alimentação e demais itens do orçamento', prev: x.outrosPrevTot, real: x.outrosRealTot, custo: true });
  if (x.impPct || x.comPct) L.push({ nome: 'Imposto/NF e comissão (' + _rePct(x.impPct + x.comPct) + ' da receita)', prev: x.impPrev, real: x.impReal, custo: true });
  L.push({ nome: 'Custo total', prev: x.custoPrev, real: x.custoReal, total: true, custo: true });
  L.push({ grupo: 'Resultado' });
  L.push({ nome: x.lucroReal >= 0 ? 'Lucro' : 'Prejuízo', prev: x.lucroPrev, real: x.lucroReal, total: true, resultado: true });
  L.push({ nome: 'Margem', prevTxt: _rePct(x.margemPrev), realTxt: _rePct(x.margemReal), resultado: true });
  return L;
}

function _reDetalheHtml(x) {
  var td = 'padding:5px 8px;border-bottom:1px solid var(--border)';
  var num = td + ';text-align:right;font-family:var(--mono);white-space:nowrap';
  var html = '<div style="padding:14px 16px">';

  var info = [
    ['Cliente', x.c.nome], ['Local', x.c.local], ['Convidados', x.convPrev + ' previstos' + (x.convPortaria != null ? ' · ' + x.convPortaria + ' na portaria' : '')],
    ['Hora extra', x.festa && x.festa.horaExtra === 'sim' ? 'Sim' + (x.festa.horaExtraHoras ? ' — ' + _reQ(x.festa.horaExtraHoras) + ' h' : '') : (x.festa && x.festa.horaExtra === 'nao' ? 'Não' : '')],
    ['Orçamento', x.orc ? (x.orc.numeroProposta || x.orc.nome || x.orc.id) : 'não ligado'],
  ].filter(function(r) { return r[1]; });
  html += '<div style="display:flex;gap:18px;flex-wrap:wrap;font-size:11px;color:var(--text2);margin-bottom:10px">' +
    info.map(function(r) { return '<span>' + r[0] + ': <b style="color:var(--text)">' + _reEsc(r[1]) + '</b></span>'; }).join('') + '</div>';

  if (x.avisos.length) {
    html += '<div style="border-left:3px solid var(--amber);background:var(--bg3);padding:8px 10px;font-size:11px;margin-bottom:12px">' +
      x.avisos.map(function(a) { return '<div>' + _reEsc(a) + '</div>'; }).join('') + '</div>';
  }

  html += '<div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:8px">' +
    '<button class="btn" style="background:var(--bg3);border:1px solid var(--border2)" onclick="event.stopPropagation();reAbrirVinculo(\'' + _reEsc(x.c.id) + '\')">' + (x.orc ? 'Trocar orçamento' : 'Vincular orçamento') + '</button>' +
    '<button class="btn btn-primary" onclick="event.stopPropagation();reGerarPdf(\'' + _reEsc(x.c.id) + '\')">Gerar PDF do resultado</button></div>';

  html += '<table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:16px"><thead><tr>' +
    '<th style="' + td + ';text-align:left"></th><th style="' + num + '">Previsto</th><th style="' + num + '">Real</th><th style="' + num + '">Diferença</th></tr></thead><tbody>';
  _reQuadro(x).forEach(function(l) {
    if (l.grupo) { html += '<tr><td colspan="4" style="' + td + ';font-weight:700;background:var(--bg3);text-transform:uppercase;font-size:11px">' + l.grupo + '</td></tr>'; return; }
    var dif = l.prevTxt ? null : (l.real - l.prev);
    var corDif = dif == null ? '' : _reCor(l.custo ? -dif : dif);
    html += '<tr' + (l.total ? ' style="font-weight:700"' : '') + '><td style="' + td + '">' + _reEsc(l.nome) + '</td>' +
      '<td style="' + num + '">' + (l.prevTxt || _reR(l.prev)) + '</td>' +
      '<td style="' + num + (l.resultado ? ';color:' + _reCor(l.real != null ? l.real : x.lucroReal) : '') + '">' + (l.realTxt || _reR(l.real)) + '</td>' +
      '<td style="' + num + ';color:' + corDif + '">' + (dif == null ? '' : (Math.abs(dif) < 0.005 ? '—' : _reR(dif))) + '</td></tr>';
  });
  html += '</tbody></table>';

  // Insumos item a item
  var itens = x.linhas.filter(function(l) { return l.prevCusto || l.realCusto || l.quebraCusto || l.consUn || l.quebraUn; });
  if (itens.length) {
    html += '<div style="font-weight:700;font-size:12px;margin-bottom:4px">Bebidas e insumos: previsto x consumido</div>' +
      '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:11px;margin-bottom:16px"><thead><tr>' +
      ['Item', 'Previsto', 'Consumido', 'Quebra', 'Preço un.', 'Custo previsto', 'Custo real', 'Quebras', 'Obs.'].map(function(h, i) {
        return '<th style="' + (i === 0 || i === 8 ? td + ';text-align:left' : num) + '">' + h + '</th>';
      }).join('') + '</tr></thead><tbody>';
    var cats = {}, ordemCats = [];
    itens.forEach(function(l) { if (!cats[l.cat]) { cats[l.cat] = []; ordemCats.push(l.cat); } cats[l.cat].push(l); });
    ordemCats = typeof _orcOrdenarCats === 'function' ? _orcOrdenarCats(ordemCats) : ordemCats;
    ordemCats.forEach(function(cat) {
      html += '<tr><td colspan="9" style="' + td + ';font-weight:700;background:var(--bg3);font-size:10px;text-transform:uppercase">' + _reEsc(cat) + '</td></tr>';
      cats[cat].forEach(function(l) {
        var difC = l.realCusto - l.prevCusto;
        html += '<tr><td style="' + td + '">' + _reEsc(l.nome) + '</td>' +
          '<td style="' + num + '">' + (l.temPrev ? _reQ(l.prevQtd) : '—') + '</td>' +
          '<td style="' + num + '">' + (l.festa && l.registrado ? _reQ(l.consUn) + ' ' + _reEsc(l.unidade) : '—') + '</td>' +
          '<td style="' + num + '">' + (l.quebraUn ? _reQ(l.quebraUn) : '—') + '</td>' +
          '<td style="' + num + '">' + (l.preco ? _reR(l.preco) : '<span style="color:var(--amber)">sem preço</span>') + '</td>' +
          '<td style="' + num + '">' + _reR(l.prevCusto) + '</td>' +
          '<td style="' + num + ';color:' + _reCor(-difC) + '">' + _reR(l.realCusto) + '</td>' +
          '<td style="' + num + (l.quebraCusto ? ';color:var(--red)' : '') + '">' + (l.quebraCusto ? _reR(l.quebraCusto) : '—') + '</td>' +
          '<td style="' + td + ';color:var(--text3)">' + _reEsc(l.nota) + '</td></tr>';
      });
    });
    html += '</tbody></table></div>';
  }

  if (x.pags.length) {
    html += '<div style="font-weight:700;font-size:12px;margin-bottom:4px">Equipe paga</div><table style="width:100%;border-collapse:collapse;font-size:11px;margin-bottom:16px"><tbody>' +
      x.pags.map(function(pg) {
        return '<tr><td style="' + td + '">' + _reEsc(pg.nomeColab) + '</td><td style="' + td + ';color:var(--text2)">' + _reEsc(pg.cargo) + '</td><td style="' + num + '">' + _reR(pg.total) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }
  var outrosVis = x.outros.filter(function(o) { return o.prev || o.real; });
  if (outrosVis.length) {
    html += '<div style="font-weight:700;font-size:12px;margin-bottom:4px">Frete, alimentação e demais itens do orçamento</div><table style="width:100%;border-collapse:collapse;font-size:11px"><tbody>' +
      outrosVis.map(function(o) {
        return '<tr><td style="' + td + '">' + _reEsc(o.nome) + (o.trocado ? ' <span style="color:var(--text3)">(real = consumo registrado na festa)</span>' : '') + '</td><td style="' + num + '">' + _reR(o.prev) + '</td><td style="' + num + '">' + _reR(o.real) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }
  return html + '</div>';
}

// ─── VINCULAR ORÇAMENTO À MÃO (pedido 12-07) ────────────────────────────────
// Contrato feito fora do "Gerar contrato" não tem orcamentoId. Aqui ela
// escolhe o orçamento; grava só contrato.orcamentoId (o mesmo campo que o
// Gerar contrato grava). O orçamento não é alterado.
var _reVincId = '';
function reAbrirVinculo(contratoId) {
  _reVincId = contratoId;
  var el = document.getElementById('mre-vinculo');
  if (!el) {
    el = document.createElement('div');
    el.className = 'modal-overlay';
    el.id = 'mre-vinculo';
    el.innerHTML = '<div class="modal" style="max-width:640px;width:95%"><div id="mre-vinculo-corpo" style="padding:16px 18px"></div></div>';
    document.body.appendChild(el);
  }
  var c = (D.contratos || []).find(function(k) { return k.id === contratoId; });
  if (!c) return;
  document.getElementById('mre-vinculo-corpo').innerHTML =
    '<div style="font-size:14px;font-weight:700">Vincular orçamento</div>' +
    '<div style="font-size:12px;color:var(--text2);margin:4px 0 10px">Contrato: <b>' + _reEsc(c.nomeEvento || c.nome) + '</b> · ' + _reEsc(fd(c.data)) + (c.nome && c.nomeEvento ? ' · ' + _reEsc(c.nome) : '') + '</div>' +
    '<input id="mre-vinculo-busca" class="inp" type="text" placeholder="Buscar por cliente, nº da proposta ou data" oninput="_reListaVinculo()" style="width:100%;box-sizing:border-box">' +
    '<div id="mre-vinculo-lista" style="max-height:380px;overflow-y:auto;margin-top:8px"></div>' +
    '<div style="display:flex;gap:8px;justify-content:space-between;margin-top:12px">' +
      (c.orcamentoId ? '<button class="btn" style="background:var(--bg3);color:var(--red)" onclick="reVincular(\'\')">Desvincular</button>' : '<span></span>') +
      '<button class="btn" style="background:var(--bg3)" onclick="closeM(\'mre-vinculo\')">Fechar</button></div>';
  openM('mre-vinculo');
  _reListaVinculo();
  var b = document.getElementById('mre-vinculo-busca'); if (b) b.focus();
}

function _reListaVinculo() {
  var cont = document.getElementById('mre-vinculo-lista');
  var c = (D.contratos || []).find(function(k) { return k.id === _reVincId; });
  if (!cont || !c) return;
  var busca = _reNorm((document.getElementById('mre-vinculo-busca') || {}).value);
  var tc = c.data ? new Date(c.data + 'T12:00:00').getTime() : 0;
  var nomeC = _reNorm(c.nome), nomeE = _reNorm(c.nomeEvento);
  var usados = {};
  (D.contratos || []).forEach(function(k) { if (k.orcamentoId && k.id !== c.id && k.status !== 'cancelado') usados[k.orcamentoId] = k; });
  var lista = (D.orcamentos || []).map(function(o) {
    var sol = typeof _orcNomeSolicitante === 'function' ? _orcNomeSolicitante(o) : '';
    var to = o.dataEvento ? new Date(o.dataEvento + 'T12:00:00').getTime() : 0;
    var dias = tc && to ? Math.abs(tc - to) / 86400000 : 9999;
    var nomeO = _reNorm(o.nomeCliente), nomeS = _reNorm(sol);
    var mesmoNome = !!(nomeO && (nomeO === nomeC || nomeO === nomeE)) || !!(nomeS && (nomeS === nomeC || nomeS === nomeE));
    return { o: o, sol: sol, dias: dias, nota: (dias < 0.5 ? 0 : dias) - (mesmoNome ? 1000 : 0),
      texto: _reNorm([o.numeroProposta, o.nomeCliente, sol, fd(o.dataEvento), o.dataEvento].join(' ')) };
  }).filter(function(x) { return !busca || x.texto.indexOf(busca) !== -1; })
    .sort(function(a, b) { return a.nota - b.nota; }).slice(0, 60);
  if (!lista.length) { cont.innerHTML = '<div style="font-size:12px;color:var(--text3);padding:10px">Nenhum orçamento encontrado.</div>'; return; }
  cont.innerHTML = lista.map(function(x) {
    var o = x.o, atual = c.orcamentoId === o.id, outro = usados[o.id];
    var valor = 0;
    try { var r = _orcCalcResumo(o); valor = (c.pacote || o.pacoteFechado) === 'essencial' ? r.valorTotalEssencial : r.valorTotal; } catch (e) {}
    return '<div style="display:flex;align-items:center;gap:10px;padding:8px 6px;border-bottom:1px solid var(--border)' + (atual ? ';background:var(--bg3)' : '') + '">' +
      '<div style="flex:1;font-size:12px"><b>' + _reEsc(o.nomeCliente || 'Sem nome') + '</b>' +
        (x.sol && x.sol !== o.nomeCliente ? ' <span style="color:var(--text2)">· ' + _reEsc(x.sol) + '</span>' : '') +
        '<div style="font-size:11px;color:var(--text3)">' + (o.numeroProposta ? _reEsc(o.numeroProposta) + ' · ' : '') + _reEsc(fd(o.dataEvento) || 'sem data') +
        ' · ' + (o.convidados || 0) + ' convidados' + (valor ? ' · ' + _reR(valor) : '') +
        (x.dias < 0.5 ? ' · <b style="color:var(--green)">mesma data</b>' : '') +
        (outro ? ' · <span style="color:var(--amber)">já ligado a ' + _reEsc(outro.nomeEvento || outro.nome) + '</span>' : '') + '</div></div>' +
      (atual ? '<span style="font-size:11px;color:var(--green)">Vinculado</span>'
        : '<button class="btn-sm" onclick="reVincular(\'' + _reEsc(o.id) + '\')">Vincular</button>') + '</div>';
  }).join('');
}

function reVincular(orcId) {
  var c = (D.contratos || []).find(function(k) { return k.id === _reVincId; });
  if (!c) return;
  var outro = orcId && (D.contratos || []).find(function(k) { return k.id !== c.id && k.orcamentoId === orcId && k.status !== 'cancelado'; });
  var gravar = function() {
    if (orcId) c.orcamentoId = orcId; else delete c.orcamentoId;
    sv('contratos');
    closeM('mre-vinculo');
    _reAberto = c.id;
    rResultadoEvento();
    alert2(orcId ? 'Orçamento vinculado ao contrato.' : 'Orçamento desvinculado.');
  };
  if (outro && typeof sisDialogo === 'function') {
    sisDialogo('Este orçamento já está ligado ao contrato "' + (outro.nomeEvento || outro.nome) + '" (' + fd(outro.data) + ').\nLigar também a este contrato?', gravar, { ok: 'Vincular mesmo assim' });
    return;
  }
  gravar();
}

// ─── PDF (janela de impressão → Salvar como PDF) ────────────────────────────
function reGerarPdf(contratoId) {
  var c = (D.contratos || []).find(function(k) { return k.id === contratoId; });
  if (!c) return;
  var x = _reCalcular(c);
  var w = window.open('', '_blank');
  if (!w) { alert2('O navegador bloqueou a janela do PDF. Libere pop-ups para este site.', 'error'); return; }
  var logo = new URL('icons/folha-logo-topo.png', location.href).href;
  var nomeEv = x.c.nomeEvento || x.c.nome || 'Evento';
  var titulo = 'Resultado do evento — ' + nomeEv + ' — ' + fd(x.c.data);

  var quadro = _reQuadro(x).map(function(l) {
    if (l.grupo) return '<tr><td colspan="4" class="grupo">' + l.grupo + '</td></tr>';
    var dif = l.prevTxt ? null : (l.real - l.prev);
    var cls = dif == null ? '' : ((l.custo ? -dif : dif) < -0.005 ? 'neg' : ((l.custo ? -dif : dif) > 0.005 ? 'pos' : ''));
    var clsRes = l.resultado ? (x.lucroReal < 0 ? ' neg' : ' pos') : '';
    return '<tr' + (l.total ? ' class="tot"' : '') + '><td>' + _reEsc(l.nome) + '</td><td class="n">' + (l.prevTxt || _reR(l.prev)) + '</td>' +
      '<td class="n' + clsRes + '">' + (l.realTxt || _reR(l.real)) + '</td><td class="n ' + cls + '">' + (dif == null ? '' : (Math.abs(dif) < 0.005 ? '—' : _reR(dif))) + '</td></tr>';
  }).join('');

  var itens = x.linhas.filter(function(l) { return l.prevCusto || l.realCusto || l.quebraCusto; });
  var linhasItens = itens.map(function(l) {
    return '<tr><td>' + _reEsc(l.nome) + '</td><td class="n">' + (l.temPrev ? _reQ(l.prevQtd) : '—') + '</td>' +
      '<td class="n">' + (l.festa && l.registrado ? _reQ(l.consUn) : '—') + '</td><td class="n">' + (l.quebraUn ? _reQ(l.quebraUn) : '—') + '</td>' +
      '<td class="n">' + _reR(l.prevCusto) + '</td><td class="n">' + _reR(l.realCusto + l.quebraCusto) + '</td></tr>';
  }).join('');

  var info = [
    ['Data', fd(x.c.data)], ['Cliente', x.c.nome], ['Local', x.c.local],
    ['Convidados', x.convPrev + ' previstos' + (x.convPortaria != null ? ' · ' + x.convPortaria + ' na portaria' : '')],
  ].filter(function(r) { return r[1]; }).map(function(r) { return '<span><b>' + r[0] + ':</b> ' + _reEsc(r[1]) + '</span>'; }).join('');

  var resumo = x.lucroReal >= 0
    ? 'O evento deu <b class="pos">lucro de ' + _reR(x.lucroReal) + '</b> (' + _rePct(x.margemReal) + ' da receita)'
    : 'O evento deu <b class="neg">prejuízo de ' + _reR(-x.lucroReal) + '</b>';
  var dPrev = x.lucroReal - x.lucroPrev;
  resumo += Math.abs(dPrev) < 0.005 ? ', igual ao previsto.' : ', ' + _reR(Math.abs(dPrev)) + (dPrev > 0 ? ' acima' : ' abaixo') + ' do previsto no orçamento (' + _reR(x.lucroPrev) + ').';

  w.document.write('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + _reEsc(titulo) + '</title><style>' +
    '@page{size:A4;margin:12mm}' +
    'body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#222;margin:0}' +
    '.topo{display:flex;align-items:center;gap:14px;margin-bottom:8px}.topo img{width:90px}' +
    'h1{font-size:16px;margin:0;color:#2b3b2a}.sub{color:#555;font-size:11px;margin-top:2px}' +
    '.info{display:flex;flex-wrap:wrap;gap:4px 16px;margin:6px 0 10px;font-size:11px}' +
    '.resumo{border:1.5px solid #2b3b2a;border-radius:6px;padding:10px 12px;font-size:13px;margin-bottom:12px}' +
    'h2{font-size:13px;margin:16px 0 4px;color:#2b3b2a}' +
    'table{width:100%;border-collapse:collapse}' +
    'th{text-align:left;font-size:10px;color:#555;border-bottom:1.5px solid #333;padding:4px}' +
    'td{padding:4px;border-bottom:1px solid #ddd}' +
    '.grupo{background:#e9e4da;font-weight:bold;text-transform:uppercase;font-size:10px}' +
    'tr.tot td{font-weight:bold;border-top:1.5px solid #333}' +
    '.n{text-align:right;white-space:nowrap}th.n{text-align:right}' +
    '.pos{color:#2e6b2e}.neg{color:#a33}' +
    '.avisos{font-size:10px;color:#7a5a12;border-left:3px solid #c9a227;padding:4px 8px;margin-bottom:10px}' +
    '.rodape{margin-top:14px;font-size:9px;color:#777;line-height:1.5}' +
    'tr{page-break-inside:avoid}' +
    '</style></head><body>' +
    '<div class="topo"><div><h1>Resultado do evento</h1><div class="sub">' + _reEsc(nomeEv) + ' · gerado em ' + new Date().toLocaleString('pt-BR') + '</div></div></div>' +
    '<div class="info">' + info + '</div>' +
    '<div class="resumo">' + resumo + '</div>' +
    (x.avisos.length ? '<div class="avisos">' + x.avisos.map(_reEsc).join('<br>') + '</div>' : '') +
    '<table><thead><tr><th></th><th class="n">Previsto</th><th class="n">Real</th><th class="n">Diferença</th></tr></thead><tbody>' + quadro + '</tbody></table>' +
    (linhasItens ? '<h2>Bebidas e insumos</h2><table><thead><tr><th>Item</th><th class="n">Previsto</th><th class="n">Consumido</th><th class="n">Quebra</th><th class="n">Custo previsto</th><th class="n">Custo real</th></tr></thead><tbody>' + linhasItens + '</tbody></table>' : '') +
    '<div class="rodape">Previsto = orçamento' + (x.orc && x.orc.numeroProposta ? ' ' + _reEsc(x.orc.numeroProposta) : '') + '. Real = consumo e quebras do retorno no Sistema Separação, equipe dos Pagamentos lançados e cobranças extras dos Fechamentos. ' +
      'Custo real inclui quebras. Preços: os do orçamento; item fora dele, o do Cadastro de Insumos.</div>' +
    '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>');
  w.document.close();
  if (typeof timbrarJanela === 'function') timbrarJanela(w);
}
