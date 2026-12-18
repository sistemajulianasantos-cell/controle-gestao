// ─── LISTA DE COMPRAS DO MÊS (aba em Comprado x Utilizado) ──────────────────
// Pedido 11-26: depois de gerar as Folhas de Separação do mês, montar a lista
// de compras: soma o que as folhas pedem, desconta o estoque atual do Sistema
// Separação e mostra a diferença a comprar.
//
// Necessário = soma de sep.itens[cat][nome] (sempre em unidade solta — copo
// também, a folha grava convertido) das folhas com data no mês. Bebida marcada
// "Cliente" na folha não entra (não vamos levar).
// Comprar = necessário + estoque mínimo (opcional) − estoque atual.
// Item de caixa fechada (Cadastro de Insumos → tamanhoEmbalagem) mostra também
// em caixas, arredondando pra cima.
// Linhas = itens do Cadastro de Insumos (mesmo índice da tela, _cuCanon);
// nome fora do cadastro vai pra caixa à parte, nunca vira linha.
// Nada é gravado, a não ser as categorias que ela tira da lista
// (D.compraUso.listaCatsFora).

var _lcMes = null;            // 'AAAA-MM' — início do período
var _lcMesFim = null;         // 'AAAA-MM' — fim do período (12-17: período de vários meses)
var _lcComPassadas = false;   // incluir festas do mês que já passaram
var _lcComMinimo = true;      // somar estoque mínimo
var _lcSoComprar = true;      // mostrar só o que falta comprar
var _lcEstimar = true;       // estimar eventos sem folha pelo cardápio do contrato (12-17)
var _lcComparar = true;
var _lcPrevCompras = false;   // Previsão: linha "comprar até o mês" embaixo de cada item       // Previsão: comparar com o mesmo mês do ano anterior (12-17)
var _lcAgrupar = 'categoria';  // Sintético: agrupar por 'categoria' ou 'fornecedor' (12-17)
var _lcFolhasFora = {};       // id da folha -> true (tirada da conta, não salva)
var _lcUltima = null;         // última lista calculada (imprimir / copiar)

function _lcHoje() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function _lcTamCaixa(ins) {
  var m = ins ? (parseFloat(ins.tamanhoEmbalagem) || 0) : 0;
  return m > 1 ? m : 0;
}
function _lcQtdTxt(un, ins) {
  var m = _lcTamCaixa(ins);
  var n = Math.ceil(un - 1e-9);
  if (!m) return _cuNum(n);
  var cx = Math.ceil(n / m - 1e-9);
  return cx + ' cx <span style="font-size:10px;color:var(--text3)">(' + _cuNum(cx * m) + ' un)</span>';
}
// Quantidade em un, com o equivalente em caixas quando o item é de caixa.
function _lcQtdPlano(un, ins) {
  var n = Math.round(Number(un) || 0);
  var m = _lcTamCaixa(ins);
  if (!m || n <= 0) return _cuNum(n);
  var cx = Math.floor(n / m), sol = n - cx * m;
  return _cuNum(n) + ' <span style="font-size:10px;color:var(--text3)">(' + cx + ' cx' + (sol ? ' + ' + sol : '') + ')</span>';
}
function _lcQtdTxtSimples(un, ins) {
  var m = _lcTamCaixa(ins);
  var n = Math.ceil(un - 1e-9);
  if (!m) return _cuNum(n) + ' ' + (_cuUn({ ins: ins }) || 'un').toLowerCase();
  var cx = Math.ceil(n / m - 1e-9);
  return cx + ' cx (' + _cuNum(cx * m) + ' un)';
}

// Meses do período, em ordem ('AAAA-MM'). Máximo 24.
function _lcMesesDoPeriodo(ini, fim) {
  if (fim < ini) { var t = ini; ini = fim; fim = t; }
  var out = [], m = ini;
  while (m <= fim && out.length < 24) { out.push(m); m = _cuSomaMes(m, 1); }
  return out;
}
function _lcRotuloPeriodo(meses) {
  var nome = function(am) { var p = am.split('-'); return _CU_MESES[parseInt(p[1], 10) - 1] + ' ' + p[0]; };
  if (meses.length === 1) return nome(meses[0]);
  return _cuLabel(meses[0]) + ' a ' + _cuLabel(meses[meses.length - 1]) + ' (' + meses.length + ' meses)';
}

// Folhas do período (respeitando "incluir passadas") e eventos sem folha.
// "antes": folhas de hoje até o início do período — essas festas gastam o
// estoque antes, então entram na conta (12-17: lista "mais real").
function _lcFolhasDoMes(anoMes, anoMesFim) {
  var meses = _lcMesesDoPeriodo(anoMes, anoMesFim || anoMes);
  var ini = meses[0], fim = meses[meses.length - 1];
  var hoje = _lcHoje();
  var noPeriodo = function(d) { var m = d.slice(0, 7); return m >= ini && m <= fim; };
  var antesDoPeriodo = function(d) { return d >= hoje && d.slice(0, 7) < ini; };
  var porData = function(a, b) { return (a.data || '').localeCompare(b.data || ''); };
  var folhas = [], antes = [];
  (D.separacoes || []).forEach(function(s) {
    var d = s.data || '';
    if (noPeriodo(d)) { if (_lcComPassadas || d >= hoje) folhas.push(s); }
    else if (antesDoPeriodo(d)) antes.push(s);
  });
  var comFolha = {};
  (D.separacoes || []).forEach(function(s) { if (s.producaoId) comFolha[s.producaoId] = 1; });
  var semFolha = [], semFolhaAntes = [];
  (D.producoes || []).forEach(function(p) {
    var d = p.data || '';
    if (comFolha[p.id] || (p.status && /cancel/i.test(p.status))) return;
    if (noPeriodo(d)) { if (_lcComPassadas || d >= hoje) semFolha.push(p); }
    else if (antesDoPeriodo(d)) semFolhaAntes.push(p);
  });
  // Contrato fechado que ainda nem tem Produção (comum para o ano seguinte).
  (D.contratos || []).forEach(function(c) {
    var d = String(c.data || '').slice(0, 10);
    if (!d || /cancel/i.test(c.status || '')) return;
    var dentro = noPeriodo(d) && (_lcComPassadas || d >= hoje);
    var ant = !dentro && antesDoPeriodo(d);
    if (!dentro && !ant) return;
    if (typeof _prodDoContrato === 'function' && _prodDoContrato(c)) return;
    var ce = typeof _eqComEquipe === 'function' ? _eqComEquipe(c) : c;
    var pseudo = { id: 'ctr_' + c.id, data: d, cliente: c.nome, convidados: c.convidados, equipe: (ce && ce.equipe) || [],
      equipeTexto: c.equipeTexto || '', contratoId: c.id, cardapio: c.coqueteisTexto || c.cardapio || '', bebidasCliente: c.bebidasCliente || '', semProducao: true };
    (dentro ? semFolha : semFolhaAntes).push(pseudo);
  });
  return { folhas: folhas.sort(porData), antes: antes.sort(porData), semFolha: semFolha.sort(porData),
    semFolhaAntes: semFolhaAntes.sort(porData), meses: meses };
}

// Soma das folhas. Devolve { linhas: {chave: {...}}, semCad: {...}, nCliente }
function _lcSomar(folhas, meses) {
  var linhas = {}, nCliente = 0, clientes = {};
  meses = meses || [];
  folhas.forEach(function(s) {
    if (_lcFolhasFora[s.id]) return;
    var iMes = meses.indexOf(String(s.data || '').slice(0, 7)); // -1 = antes do período
    var itens = s.itens || {}, forn = s.fornecedores || {};
    Object.keys(itens).forEach(function(cat) {
      Object.keys(itens[cat] || {}).forEach(function(nome) {
        var q = parseFloat(itens[cat][nome]) || 0;
        var f = String(((forn[cat] || {})[nome]) || '').toLowerCase();
        if (q <= 0 && f === 'cliente') { nCliente++; return; }
        if (q <= 0) return;
        var k = _cuCanon(nome);
        if (!k) return;
        if (f === 'cliente') {
          nCliente++;
          var c = clientes[k] || (clientes[k] = { k: k, nomeFolha: nome, cat: cat, total: 0, festas: [] });
          c.total += q;
          c.festas.push({ sid: s.id, evento: s.cliente || s.evento || '—', data: s.data || '', qtd: q, conv: s.convidados, estimada: !!s.estimada, antes: iMes < 0 });
          return;
        }
        if (!linhas[k]) linhas[k] = _lcLinhaNova(k, nome, cat, meses.length);
        var l = linhas[k];
        l.total += q;
        if (iMes >= 0) l.porMes[iMes] += q; else l.antes += q;
        l.festas.push({ sid: s.id, evento: s.cliente || s.evento || '—', data: s.data || '', qtd: q, forn: f, conv: s.convidados, estimada: !!s.estimada, antes: iMes < 0 });
        if (f === 'consignado') l.consignado = true;
      });
    });
  });
  return { linhas: linhas, nCliente: nCliente, clientes: clientes };
}

// Evento sem folha: monta a folha "de cabeça" com a mesma conta da Folha de
// Separação — coquetéis do orçamento/contrato + regras de Cálculos pelos
// convidados e equipe. Sem troca de bebida/copo nem ajuste manual: é estimativa.
function _lcEstimarFolha(p) {
  if (typeof calcQtdItem !== 'function' || typeof getRegrasItens !== 'function') return null;
  var conv = parseInt(p.convidados, 10) || 0;
  var equipe = (p.equipe && p.equipe.length) ? p.equipe : (p.equipeTexto && typeof parseEquipeTexto === 'function' ? parseEquipeTexto(p.equipeTexto) : []);
  var bartenders = equipe.filter(function(e) { return String(e.cargo || '').toLowerCase().indexOf('bartender') >= 0; })
    .reduce(function(t, e) { return t + (parseInt(e.qtd, 10) || 0); }, 0) || Math.max(1, Math.ceil(conv / 30));
  var equipeTotal = equipe.reduce(function(t, e) { return t + (parseInt(e.qtd, 10) || 0); }, 0) || bartenders;
  var cargoCounts = equipe.length && typeof _sepCargoCounts === 'function' ? _sepCargoCounts(equipe) : null;
  var coq = typeof _sepCoqueteisDoContrato === 'function' ? _sepCoqueteisDoContrato(p) : null;
  var fichas = (coq ? coq.ids : []).map(function(id) { return (D.fichas || []).find(function(f) { return f.id === id; }); }).filter(Boolean);
  var itensCardapio = {};
  fichas.forEach(function(ficha) {
    (ficha.itens || []).forEach(function(item) {
      var cat = typeof catAtualFichaItem === 'function' ? catAtualFichaItem(item) : item.cat;
      if (!itensCardapio[cat]) itensCardapio[cat] = {};
      if (!itensCardapio[cat][item.nome]) itensCardapio[cat][item.nome] = { count: 0, coqueteis: [] };
      itensCardapio[cat][item.nome].count++;
    });
  });
  var todos = {};
  getRegrasItens().forEach(function(r) {
    if (r.opcional || r.base === 'associado') return;
    var noCard = typeof _sepEntradaCardapio === 'function' ? !!_sepEntradaCardapio(itensCardapio, r.item) : false;
    if (r.soSeCardapio && !noCard) return;
    var qtd = calcQtdItem(r, conv, bartenders, equipeTotal, cargoCounts, { semArredondarEmbalagem: true });
    (todos[r.cat] = todos[r.cat] || []).push({ item: r.item, qtd: qtd, coqueteis: [] });
  });
  try {
    if (typeof aplicarAssociacoesSeparacao === 'function') aplicarAssociacoesSeparacao(todos);
    if (typeof _sepArredondarPorCaixa === 'function') _sepArredondarPorCaixa(todos);
    if (typeof _sepCanonizarLinhas === 'function') _sepCanonizarLinhas(todos);
  } catch (e) { console.warn('[lista de compras] estimativa', e); }
  var itens = {}, forn = {};
  var ehDoCliente = _lcBebidaDoCliente(p.bebidasCliente);
  Object.keys(todos).forEach(function(cat) {
    if (cat === 'EQUIPE') return;
    (todos[cat] || []).forEach(function(l) {
      if (!l || !l.item || !(l.qtd > 0)) return;
      itens[cat] = itens[cat] || {};
      itens[cat][l.item] = (itens[cat][l.item] || 0) + l.qtd;
      if (ehDoCliente(cat, l.item)) { forn[cat] = forn[cat] || {}; forn[cat][l.item] = 'cliente'; }
    });
  });
  return { id: 'est_' + p.id, data: p.data || '', cliente: (p.cliente || p.nome || p.evento || '—'), convidados: conv,
    itens: itens, fornecedores: forn, estimada: true, fonte: p, nCoq: fichas.length, semProducao: !!p.semProducao };
}

// Campo "Bebidas do cliente" do contrato/produção → quais linhas da
// estimativa são do cliente. Texto genérico ("Bebidas fornecidas pelo
// cliente", "todas") = todas as alcoólicas; senão, item citado pelo nome/apelido.
function _lcBebidaDoCliente(texto) {
  var norm = function(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
  var t = norm(texto);
  if (!t || /^(nao|nenhum|nenhuma|sem|n a|0)\b/.test(t)) return function() { return false; };
  var alcoolica = function(cat) { var c = norm(cat); return /alcool/.test(c) && !/(nao|sem) alcool/.test(c); };
  var generico = /fornecidas pelo cliente|todas|todos os destilados|cliente fornece|bebidas (alcoolicas )?por conta|destilados por conta|bebidas do cliente/.test(t);
  var fn = function(cat, item) {
    if (generico) return alcoolica(cat);
    var ins = typeof buscarInsumoPorNome === 'function' ? buscarInsumoPorNome(item) : null;
    var nomes = [item].concat(ins ? [ins.nome].concat(ins.aliases || []) : []).map(norm).filter(function(n) { return n.length >= 4; });
    // Tipo da bebida = 1ª palavra do nome ("Vodka Absolut" → vodka; "Gin Beefeater" → gin).
    var tipo = norm(ins ? ins.nome : item).split(" ")[0];
    if (tipo && tipo.length >= 3) nomes.push(tipo);
    return nomes.some(function(n) { return (' ' + t + ' ').indexOf(' ' + n + ' ') >= 0; });
  };
  fn.generico = generico;
  return fn;
}

// Eventos do período em que o cliente traz bebida: marcada Cliente na folha
// e/ou campo "Bebidas do cliente" da produção/contrato preenchido.
function _lcTextoClienteValido(t) {
  var n = String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  return !!n && !/^(nao|nenhum|nenhuma|sem|-|—|0|n\/a)\b/.test(n);
}
function _lcEventosCliente(lista, iniPer) {
  var out = [];
  lista.forEach(function(s) {
    if (_lcFolhasFora[s.id]) return;
    var p = s.estimada ? s.fonte : (s.producaoId ? (D.producoes || []).find(function(x) { return x.id === s.producaoId; }) : null);
    var c = null;
    if (p && p.contratoId) c = (D.contratos || []).find(function(x) { return x.id === p.contratoId; }) || null;
    if (!c && p && !p.semProducao && typeof _sepContratoDaProducao === 'function') c = _sepContratoDaProducao(p);
    var texto = (p && p.bebidasCliente) || (c && c.bebidasCliente) || '';
    if (!_lcTextoClienteValido(texto)) texto = '';
    var itens = [], forn = s.fornecedores || {};
    Object.keys(forn).forEach(function(cat) {
      Object.keys(forn[cat] || {}).forEach(function(nome) {
        if (String(forn[cat][nome] || '').toLowerCase() !== 'cliente') return;
        var q = parseFloat(((s.itens || {})[cat] || {})[nome]) || 0;
        var ins = typeof buscarInsumoPorNome === 'function' ? buscarInsumoPorNome(nome) : null;
        itens.push({ nome: ins ? ins.nome : nome, qtd: q });
      });
    });
    if (!itens.length && !texto) return;
    var src = p || c || {};
    var hi = src.hrInicio || (c && c.hrInicio) || '', hf = src.hrFim || (c && c.hrFim) || '';
    var dur = (typeof prodDuracaoNum === 'function' ? prodDuracaoNum(src) : '') || src.duracao || (c && c.duracao) || '';
    out.push({ id: s.id, data: s.data || '', evento: s.cliente || s.evento || (p && (p.cliente || p.nome)) || '—',
      conv: Number(s.convidados || (p && p.convidados) || (c && c.convidados)) || 0,
      horario: hi ? hi + (hf ? '–' + hf : '') : '', duracao: dur, local: (p && p.local) || (c && c.local) || '',
      texto: texto, itens: itens.sort(function(a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); }),
      estimada: !!s.estimada, antes: String(s.data || '').slice(0, 7) < iniPer,
      confere: !!texto && !itens.length && !s.estimada });
  });
  return out.sort(function(a, b) { return (a.data || '').localeCompare(b.data || ''); });
}

// Consumo REAL do ano anterior pelo retorno do coordenador no Sistema
// Separação (qtdConsumida das festas com retorno feito). Lido 1x por período.
var _lcSepAnt = null, _lcSepAntChave = '', _lcSepAntCarregando = false, _lcSepCfg = null;
function _lcCarregarSepAnt(mesIni, mesFim) {
  var chave = mesIni + '|' + mesFim;
  if (_lcSepAntCarregando || _lcSepAntChave === chave) return;
  if (typeof window.buscarFestasSeparacaoPeriodo !== 'function' || !window.separacaoLogado || !window.separacaoLogado()) return;
  _lcSepAntCarregando = true;
  var p1 = mesIni.split('-'), p2 = mesFim.split('-');
  var ini = new Date(+p1[0], +p1[1] - 1, 1), fim = new Date(+p2[0], +p2[1], 1);
  Promise.all([window.buscarFestasSeparacaoPeriodo(ini, fim),
    _lcSepCfg ? null : (window.buscarItemConfigSeparacao ? window.buscarItemConfigSeparacao() : null)]).then(function(res) {
    _lcSepAntCarregando = false;
    if (res[1]) {
      _lcSepCfg = {};
      res[1].forEach(function(c) {
        var k = typeof _normalizarChaveEstoqueSep === 'function' ? _normalizarChaveEstoqueSep(c.nomeKey || c.nome || c.id) : _cuNorm(c.nome);
        if (k) _lcSepCfg[k] = c;
      });
    }
    if (!res[0]) return;
    _lcSepAnt = res[0]; _lcSepAntChave = chave;
    _cuRenderSeVisivel();
  }, function() { _lcSepAntCarregando = false; });
}
// { 'AAAA-MM': { festas: n, uso: { chave: qtd } } } só de festas com retorno feito.
function _lcUsoSepAnt() {
  var out = {};
  (_lcSepAnt || []).forEach(function(f) {
    var feito = typeof _reRetornoFeito === 'function' ? _reRetornoFeito(f) : !!f.retornoFim;
    if (!feito) return;
    var d = typeof _reDataISO === 'function' ? _reDataISO(f.data) : String(f.data || '').slice(0, 10);
    var m = d.slice(0, 7);
    if (!m) return;
    var o = out[m] || (out[m] = { festas: 0, uso: {} });
    o.festas++;
    (f.itens || []).forEach(function(it) {
      var cons = Number(it.qtdConsumida) || 0;
      if (cons <= 0) return;
      var forn = String(it.fornecimento || (typeof _reFornDoNome === 'function' ? _reFornDoNome(it.nome) : '') || '').toLowerCase();
      if (forn === 'cliente') return;
      var cfgK = typeof _normalizarChaveEstoqueSep === 'function' ? _normalizarChaveEstoqueSep(it.nome) : _cuNorm(it.nome);
      var cfg = _lcSepCfg ? _lcSepCfg[cfgK] : null;
      var fator = cfg ? (Number(cfg.unidadesPorEmbalagem) || 0) : 0;
      if (fator > 0 && /^(CX|CAIXA|FD|FARDO|PCT|PACOTE)/i.test(String(it.unidade || '').trim())) cons *= fator;
      var nome = typeof _reSemSufixo === 'function' ? _reSemSufixo(it.nome) : it.nome;
      var k = _cuCanon(nome);
      if (k) o.uso[k] = (o.uso[k] || 0) + cons;
    });
  });
  return out;
}

function _lcLinhaNova(k, nome, cat, nMeses) {
  var pm = []; for (var i = 0; i < nMeses; i++) pm.push(0);
  return { k: k, nomeFolha: nome, cat: cat, total: 0, festas: [], consignado: false, antes: 0, porMes: pm };
}
// Plano acumulado: quanto precisa ter comprado/produzido ANTES do período e
// antes de cada mês. Mesma conta da lista (necessário + mínimo − estoque),
// feita mês a mês; o mínimo entra no último mês. acaba = 1º mês em que o
// estoque de hoje não cobre (-1 = já antes do período; null = cobre tudo).
function _lcPlano(l, est, minimo) {
  est = Number(est) || 0;
  var cum = l.antes, ant = Math.max(0, Math.ceil(cum - est - 1e-9)), prev = ant, mes = [], acaba = l.antes > est + 1e-9 ? -1 : null;
  l.porMes.forEach(function(q, i) {
    cum += q;
    if (acaba === null && cum > est + 1e-9) acaba = i;
    var c = Math.max(0, Math.ceil(cum + (i === l.porMes.length - 1 ? minimo : 0) - est - 1e-9));
    mes.push(c - prev); prev = c;
  });
  return { antes: ant, mes: mes, total: prev, acaba: acaba };
}

// Preço para estimar o valor da compra: custo de reposição do Cadastro de
// Insumos; sem ele, o último custo lançado na Entrada de NF. O preço vale pela
// unidade de compra do insumo — se ela é caixa/fardo/pacote e o item tem
// "Qtd por embalagem", o valor é por caixa.
var _lcUltNF = null;
function _lcUltimoCustoNF(k) {
  if (!_lcUltNF) {
    _lcUltNF = {};
    (D.entradas || []).forEach(function(e) {
      var c = Number(e.custo) || 0;
      if (c <= 0) return;
      var kk = _cuCanon(e.prod);
      var d = String(e.data || '');
      if (kk && (!_lcUltNF[kk] || d >= _lcUltNF[kk].data)) _lcUltNF[kk] = { data: d, custo: c };
    });
    setTimeout(function() { _lcUltNF = null; }, 0);
  }
  return _lcUltNF[k] || null;
}
// Fornecedor do item = o da última Entrada de NF dele (D.entradas); sem NF,
// o último registrado no Cadastro de Insumos / Preços.
var _lcUltForn = null;
function _lcFornecedor(k, ins) {
  if (!_lcUltForn) {
    _lcUltForn = {};
    (D.entradas || []).forEach(function(e) {
      var f = String(e.forn || '').trim();
      var kk = _cuCanon(e.prod);
      var d = String(e.data || '');
      if (f && kk && (!_lcUltForn[kk] || d >= _lcUltForn[kk].data)) _lcUltForn[kk] = { nome: f, data: d };
    });
    setTimeout(function() { _lcUltForn = null; }, 0);
  }
  if (_lcUltForn[k]) return _lcUltForn[k];
  var p = ins && D.precos ? D.precos[ins.nome] : null;
  var f = (p && p.ultimoFornecedor) || (ins && ins.ultimoFornecedor) || '';
  return f ? { nome: f, data: (p && p.ultimaCompra) || (ins && ins.ultimaCompra) || '' } : null;
}
function _lcFornNome(l) { return l.forn ? l.forn.nome : ''; }
// Forma da bebida na festa: Romero / Consignado / Cliente.
function _lcForma(f) {
  if (f.forn === 'cliente') return 'Cliente';
  if (f.forn === 'consignado') return 'Consignado';
  if (f.forn === 'producao') return '';
  return 'Romero';
}
function _lcEhBebida(cat) { var c = _cuNorm(cat).toLowerCase(); return /alcool|bebida|destilad/.test(c) && !/(nao|sem) alcool/.test(c); }

function _lcPreco(k, ins) {
  var porCx = !!(_lcTamCaixa(ins) && /^(CX|CAIXA|FD|FARDO|PCT|PACOTE)/i.test(String((ins && ins.unidadeCompra) || '')));
  var v = ins ? Number(ins.custoReposicao) || 0 : 0;
  if (v > 0) return { valor: v, porCx: porCx, fonte: 'custo de reposição do Cadastro de Insumos' };
  var nf = _lcUltimoCustoNF(k);
  if (nf) return { valor: nf.custo, porCx: porCx, fonte: 'último custo na Entrada de NF (' + (fd(nf.data) || nf.data) + ')' };
  return { valor: 0, porCx: porCx, fonte: '' };
}
var _lcModo = 'sintetico';    // 'sintetico' | 'analitico'

// ─── RECEITA DO MIX (Fichas Técnicas do Sistema Separação) ──────────────────
// Pedido 11-26: mix é produzido, não comprado. A receita fica na Ficha Técnica
// de produção do Sistema Separação (rendimento + insumos por receita). Aqui o
// que falta do mix (precisa − estoque) vira necessidade dos insumos dele, na
// proporção da ficha. Ex.: MIX AURORA rende 1 garrafa com 0,5 de xarope de
// tangerina + 0,5 de maracujá → 16 garrafas a produzir = 8 + 8 de xarope.
// Só leitura; lido ao abrir a tela (e pelo botão Atualizar receitas).
var _lcFichas = null;          // null = não carregado; [] = carregado
var _lcFichasHora = '';
var _lcFichasCarregando = false;
function _lcCarregarFichas(forcar) {
  if (_lcFichasCarregando || (_lcFichas && !forcar)) return;
  if (typeof window.buscarFichasTecnicasSeparacao !== 'function' || !_cuEstoque) return;
  _lcFichasCarregando = true;
  window.buscarFichasTecnicasSeparacao().then(function(lista) {
    _lcFichasCarregando = false;
    if (!lista) return;
    _lcFichas = lista;
    _lcFichasHora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    _cuRenderSeVisivel();
  }, function() { _lcFichasCarregando = false; });
}
function lcAtualizarReceitas() { _lcCarregarFichas(true); }
// chave do produto (mesma do Cadastro de Insumos) → ficha
function _lcMapaFichas() {
  var m = {};
  // 1º a receita do Cadastro de Insumos do Gestão; a do Sistema Separação só
  // entra para o que não tem receita aqui.
  (D.insumos || []).forEach(function(ins) {
    var r = ins.receita;
    if (!r || !(Number(r.rendimento) > 0) || !(r.ingredientes || []).length) return;
    var k = _cuCanon(ins.nome);
    if (!k) return;
    m[k] = { nome: ins.nome, rendimento: Number(r.rendimento), unidadeRendimento: r.unidade || '', doGestao: true,
      ingredientes: r.ingredientes.map(function(x) {
        var atual = x.insumoId && typeof buscarInsumoPorId === 'function' ? buscarInsumoPorId(x.insumoId) : null;
        return { nome: atual ? atual.nome : x.nome, qtd: x.qtd };
      }) };
  });
  (_lcFichas || []).forEach(function(f) {
    var rend = Number(f.rendimento) || 0;
    if (!f.nome || rend <= 0 || !(f.ingredientes || []).length) return;
    var k = _cuCanon(f.nome);
    if (k && !m[k]) m[k] = f;
  });
  return m;
}

function _lcCalcular() {
  if (!_lcMes) _lcMes = _cuAnoMes(new Date());
  if (!_lcMesFim || _lcMesFim < _lcMes) _lcMesFim = _lcMes;
  var per = _lcFolhasDoMes(_lcMes, _lcMesFim);
  var ini = per.meses[0];
  per.estimadas = _lcEstimar ? per.semFolhaAntes.concat(per.semFolha).map(_lcEstimarFolha).filter(Boolean) : [];
  per.estAntes = per.estimadas.filter(function(s) { return String(s.data).slice(0, 7) < ini; });
  per.estNo = per.estimadas.filter(function(s) { return String(s.data).slice(0, 7) >= ini; });
  var soma = _lcSomar(per.antes.concat(per.estAntes, per.folhas, per.estNo), per.meses);
  var base = soma.linhas;
  var mapa = _cuMapaProdutos();
  var conectado = !!_cuEstoque;
  var fichas = _lcMapaFichas();

  var estDe = function(k, info) {
    if (conectado) { var e = _cuEstoqueDe(info); return e ? e.qtd : null; }
    return _cuTem(_cuEstoqueManual, k) ? _cuEstoqueManual[k] : null;
  };
  var minDe = function(info) { return _lcComMinimo && info.ins ? (Number(info.ins.estoqueMinimo) || 0) : 0; };

  // Ordem: um mix só é calculado depois de todo mix que o usa como insumo
  // (mix dentro de mix). Ciclo na receita é ignorado.
  var pais = {};
  Object.keys(fichas).forEach(function(mk) {
    (fichas[mk].ingredientes || []).forEach(function(ing) {
      var ik = _cuCanon(ing.nome || ing.nomeKey);
      if (ik) (pais[ik] = pais[ik] || []).push(mk);
    });
  });
  var produzir = {}, feito = {}, visitando = {};
  var processar = function(mk) {
    if (feito[mk] || visitando[mk]) return;
    visitando[mk] = true;
    (pais[mk] || []).forEach(processar);
    visitando[mk] = false;
    feito[mk] = true;
    var l = base[mk];
    if (!l || !(l.total > 0) || _cuSemCadastro(mk)) return;
    var info = _cuInfo(mapa, mk);
    var plano = _lcPlano(l, estDe(mk, info), minDe(info));
    var qtd = plano.total;
    produzir[mk] = qtd;
    if (!qtd) return;
    var f = fichas[mk];
    var fator = qtd / Number(f.rendimento);
    (f.ingredientes || []).forEach(function(ing) {
      var ik = _cuCanon(ing.nome || ing.nomeKey);
      var q = (Number(ing.qtd) || 0) * fator;
      if (!ik || q <= 0) return;
      var porRend = (Number(ing.qtd) || 0) / Number(f.rendimento);
      if (!base[ik]) base[ik] = _lcLinhaNova(ik, ing.nome, '', per.meses.length);
      base[ik].total += q;
      base[ik].antes += plano.antes * porRend;
      plano.mes.forEach(function(pq, i) { base[ik].porMes[i] += pq * porRend; });
      base[ik].festas.push({ evento: 'Para produzir ' + qtd + ' ' + (f.unidadeRendimento || 'un') + ' de ' + _cuInfo(mapa, mk).nome, data: '', qtd: q, forn: 'producao', mix: _cuInfo(mapa, mk).nome, qtdPer: plano.mes.reduce(function(t, pq) { return t + pq; }, 0) * porRend });
    });
  };
  Object.keys(fichas).forEach(processar);

  var semCad = {}, linhas = [];
  Object.keys(base).forEach(function(k) {
    var l = base[k];
    if (_cuSemCadastro(k)) { semCad[k] = { c: 0, u: l.total }; return; }
    var info = _cuInfo(mapa, k);
    var cat = _cuCatDe(info);
    var est = estDe(k, info);
    var minimo = minDe(info);
    var plano = _lcPlano(l, est, minimo);
    var falta = plano.total;
    var ehMix = !!fichas[k];
    var pr = _lcPreco(k, info.ins);
    // Só se compra caixa fechada: item de caixa cobra a caixa inteira.
    var tamCx = _lcTamCaixa(info.ins);
    var qtdCobrada = pr.porCx ? Math.ceil(falta / tamCx - 1e-9) : (tamCx ? Math.ceil(falta / tamCx - 1e-9) * tamCx : falta);
    linhas.push({ k: k, info: info, cat: cat, total: l.total, festas: l.festas, consignado: l.consignado,
      antes: l.antes, porMes: l.porMes, plano: plano,
      est: est, minimo: minimo, ficha: ehMix ? fichas[k] : null,
      produzir: ehMix ? falta : 0, comprar: ehMix ? 0 : falta,
      preco: pr, valor: (!ehMix && pr.valor) ? qtdCobrada * pr.valor : 0, forn: _lcFornecedor(k, info.ins) });
  });
  // Bebida do cliente: se ele desistir, quanto faltaria? Estoque que sobra
  // depois das festas da Romero (sem mínimo) contra o que o cliente traria.
  var porK = {}; linhas.forEach(function(l) { porK[l.k] = l; });
  var clientes = Object.keys(soma.clientes).filter(function(k) { return !_cuSemCadastro(k); }).map(function(k) {
    var c = soma.clientes[k];
    var info = _cuInfo(mapa, k);
    var est = estDe(k, info);
    var romero = porK[k] ? porK[k].total : 0;
    var sobra = Math.max(0, (est || 0) - romero);
    return { k: k, info: info, cat: _cuCatDe(info), total: c.total, festas: c.festas, est: est, romero: romero, sobra: sobra,
      faltaria: Math.max(0, Math.ceil(c.total - sobra - 1e-9)) };
  });
  // Mesmo mês do ano anterior: uso pelas folhas + eventos/convidados fechados.
  var menosAno = function(am) { return (parseInt(am.slice(0, 4), 10) - 1) + am.slice(4); };
  var mesesAnt = per.meses.map(menosAno);
  var folhasAnt = (D.separacoes || []).filter(function(s) { return mesesAnt.indexOf(String(s.data || '').slice(0, 7)) >= 0; });
  var somaAnt = _lcSomar(folhasAnt, mesesAnt);
  // Por mês: consumo real lançado na Estimativa de Bebidas (D.rcEventos) se
  // houver evento lançado naquele mês; senão, o que as folhas pediram.
  var usoAnt = {}, fonteAnt = [];
  if (_lcComparar) _lcCarregarSepAnt(mesesAnt[0], mesesAnt[mesesAnt.length - 1]);
  var sepAnt = _lcUsoSepAnt();
  mesesAnt.forEach(function(m, i) {
    var real = typeof _cuUsoMes === 'function' ? _cuUsoMes(m) : null;
    if (sepAnt[m] && sepAnt[m].festas > 0) {
      // 1º o retorno do coordenador (Sistema Separação), que é o consumo item a item.
      fonteAnt[i] = 'separacao';
      Object.keys(sepAnt[m].uso).forEach(function(k) {
        if (!usoAnt[k]) usoAnt[k] = mesesAnt.map(function() { return 0; });
        usoAnt[k][i] += sepAnt[m].uso[k];
      });
    } else if (real && real.eventos > 0) {
      fonteAnt[i] = 'consumo';
      Object.keys(real.uso).forEach(function(k) {
        if (!usoAnt[k]) usoAnt[k] = mesesAnt.map(function() { return 0; });
        usoAnt[k][i] += real.uso[k];
      });
    } else {
      fonteAnt[i] = folhasAnt.some(function(s) { return String(s.data || '').slice(0, 7) === m; }) ? 'folha' : '';
      Object.keys(somaAnt.linhas).forEach(function(k) {
        var v = somaAnt.linhas[k].porMes[i];
        if (!v) return;
        if (!usoAnt[k]) usoAnt[k] = mesesAnt.map(function() { return 0; });
        usoAnt[k][i] += v;
      });
    }
  });
  var evMes = function(lista) {
    var n = lista.map(function() { return 0; }), cv = lista.map(function() { return 0; });
    (D.contratos || []).forEach(function(c) {
      if (/cancel/i.test(c.status || '')) return;
      var i = lista.indexOf(String(c.data || '').slice(0, 7));
      if (i < 0) return;
      n[i]++; cv[i] += parseInt(c.convidados, 10) || 0;
    });
    return { n: n, conv: cv };
  };
  per.comparativo = { meses: mesesAnt, uso: usoAnt, fonte: fonteAnt, nFolhasAnt: folhasAnt.length, atual: evMes(per.meses), anterior: evMes(mesesAnt),
    anoAtual: per.meses[0].slice(0, 4), anoAnt: mesesAnt[0].slice(0, 4) };
  var eventosCliente = _lcEventosCliente(per.antes.concat(per.estAntes, per.folhas, per.estNo), ini);
  return { per: per, linhas: linhas, semCad: semCad, nCliente: soma.nCliente, clientes: clientes, eventosCliente: eventosCliente, conectado: conectado,
    nFichas: Object.keys(fichas).length,
    nFichasGestao: Object.keys(fichas).filter(function(k) { return fichas[k].doGestao; }).length };
}

function _lcRender(cont) {
  _lcCarregarFichas();
  var r = _lcCalcular();
  var fora = _cuCatsFora();
  var busca = _cuBusca();
  var mapa = _cuMapaProdutos();
  var ordemCat = _cuOrdemCategorias();

  var bk = _cuFiltraBusca(r.linhas.map(function(l) { return l.k; }), mapa, busca);
  var visiveis = r.linhas.filter(function(l) {
    if (fora[l.cat]) return false;
    if (bk.indexOf(l.k) < 0) return false;
    if (_lcSoComprar && l.comprar <= 0 && l.produzir <= 0) return false;
    return true;
  });
  visiveis.sort(function(a, b) { return ordemCat(a.cat, b.cat) || a.info.nome.localeCompare(b.info.nome, 'pt-BR'); });
  var rotuloPer = _lcRotuloPeriodo(r.per.meses);
  _lcUltima = { mes: _lcMes, rotulo: rotuloPer, meses: r.per.meses, modo: _lcModo, linhas: visiveis.filter(function(l) { return l.comprar > 0; }),
    produzir: visiveis.filter(function(l) { return l.produzir > 0; }), todas: visiveis,
    folhas: r.per.antes.concat(r.per.estAntes, r.per.folhas, r.per.estNo).filter(function(s) { return !_lcFolhasFora[s.id]; }),
    comparativo: r.per.comparativo,
    clientes: r.clientes.filter(function(c) { return !fora[c.cat] && (!busca || _cuFiltraBusca([c.k], mapa, busca).length); }),
    eventosCliente: r.eventosCliente.filter(function(e) { return !e.antes; }),
    antesRot: _lcAntesRot(r.per), temAntes: r.per.antes.length + r.per.estAntes.length > 0 };

  var aComprar = _lcUltima.linhas;
  var nComprar = aComprar.length;
  var valorTotal = aComprar.reduce(function(s, l) { return s + l.valor; }, 0);
  var semPreco = aComprar.filter(function(l) { return !l.preco.valor; }).length;
  var nFolhasConta = _lcUltima.folhas.length;
  var semEstoque = r.conectado ? visiveis.filter(function(l) { return l.est == null; }).length : 0;

  var nomeMes = rotuloPer;
  var anoAtual = new Date().getFullYear();
  var nSemFolha = r.per.semFolha.length + r.per.semFolhaAntes.length;
  var antesRot = _lcUltima.antesRot, temAntes = _lcUltima.temAntes;
  var nFolhasPer = r.per.folhas.filter(function(s) { return !_lcFolhasFora[s.id]; }).length;
  var nEstPer = r.per.estNo.filter(function(s) { return !_lcFolhasFora[s.id]; }).length;

  var html = '<div class="sec" style="padding:12px 14px">' +
    '<div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">' +
      _lcSeletorPeriodo(anoAtual) +
      '<label style="font-size:12px;display:flex;gap:5px;align-items:center"><input type="checkbox"' + (_lcComPassadas ? ' checked' : '') + ' onchange="_lcComPassadas=this.checked;rCompraUso()">Incluir festas que já passaram</label>' +
      '<label style="font-size:12px;display:flex;gap:5px;align-items:center"><input type="checkbox"' + (_lcComMinimo ? ' checked' : '') + ' onchange="_lcComMinimo=this.checked;rCompraUso()">Somar estoque mínimo</label>' +
      '<label style="font-size:12px;display:flex;gap:5px;align-items:center"><input type="checkbox"' + (_lcSoComprar ? ' checked' : '') + ' onchange="_lcSoComprar=this.checked;rCompraUso()">Só o que falta comprar</label>' +
      '<label style="font-size:12px;display:flex;gap:5px;align-items:center" title="Evento sem Folha de Separação entra calculado pelos coquetéis do orçamento/contrato e pelas regras de Cálculos (convidados e equipe)"><input type="checkbox"' + (_lcEstimar ? ' checked' : '') + ' onchange="_lcEstimar=this.checked;rCompraUso()">Estimar eventos sem folha</label>' +
      _cuCampoBusca(busca) +
    '</div>' +
    '<div style="font-size:11px;color:var(--text3);margin-top:8px">' + _cuStatusEstoque() + '</div>' +
    '<div style="font-size:11px;color:var(--text3);margin-top:4px">Receitas de mix: ' + r.nFichasGestao + ' no Cadastro de Insumos (seção Receita do insumo)' +
      (r.conectado ? (_lcFichas ? ' + ' + (r.nFichas - r.nFichasGestao) + ' só no Sistema Separação' + (_lcFichasHora ? ' (lidas às ' + _lcFichasHora + ')' : '') : ' + lendo as do Sistema Separação...') : '') +
      '. Mix que falta vira os insumos da receita.' +
      (r.conectado ? ' <button class="btn-sm" style="background:var(--bg3);border:1px solid var(--border2);margin-left:4px" onclick="lcAtualizarReceitas()">Atualizar receitas</button>' : '') + '</div>' +
    '<div style="font-size:11px;color:var(--text3);margin-top:4px">Como a conta é feita: <b>Necessário</b> = só as festas de ' + _cuEsc(nomeMes) + '. ' +
      (temAntes ? '<b>' + _cuEsc(antesRot) + '</b> = o que as festas de hoje até lá vão gastar do estoque (não entra na lista, só desconta do estoque). ' : '') +
      '<b>Comprar</b> = necessário' + (_lcComMinimo ? ' + estoque mínimo' : '') + ' − (estoque de hoje' + (temAntes ? ' − o que sai antes' : '') + '). Bebida marcada Cliente na folha não entra. Valor = custo de reposição do Cadastro de Insumos (sem ele, último custo da Entrada de NF).</div>' +
  '</div>';

  html += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">' +
    _cuCard('Festas no período', nFolhasPer + nEstPer, nFolhasPer + ' com folha' + (nEstPer ? ' + ' + nEstPer + ' estimada(s)' : '')) +
    (_lcEstimar
      ? _cuCard('Estimados (sem folha)', r.per.estimadas.length, r.per.estimadas.length ? 'pelo cardápio do contrato — gere a folha p/ conta exata' : 'todos com folha', r.per.estimadas.length ? 'var(--amber)' : 'var(--green)')
      : _cuCard('Eventos sem folha', nSemFolha, nSemFolha ? 'fora da conta — marque Estimar' : 'todos com folha', nSemFolha ? 'var(--amber)' : 'var(--green)')) +
    _cuCard('Itens a comprar', nComprar, '', nComprar ? 'var(--red)' : 'var(--green)') +
    (_lcUltima.produzir.length ? _cuCard('Mix a produzir', _lcUltima.produzir.length, 'insumos já somados na compra', 'var(--amber)') : '') +
    _cuCard('Valor estimado', fR(valorTotal), semPreco ? semPreco + ' item(ns) sem preço' : 'todos com preço', semPreco ? 'var(--amber)' : '') +
  '</div>';

  if (nSemFolha && !_lcEstimar) {
    html += '<div class="sec" style="padding:10px 14px;border-left:3px solid var(--amber)">' +
      '<div style="font-size:12px;font-weight:600;color:var(--amber);margin-bottom:4px">Eventos sem Folha de Separação fora da conta (a previsão fica menor que o real) — marque "Estimar eventos sem folha"</div>' +
      '<div style="font-size:12px;color:var(--text2)">' + r.per.semFolhaAntes.concat(r.per.semFolha).map(function(p) {
        return _cuEsc((fd(p.data) || '') + ' ' + (p.cliente || p.nome || p.evento || '—'));
      }).join(' · ') + '</div></div>';
  }
  var semCardapio = r.per.estimadas.filter(function(s) { return !s.nCoq; });
  if (semCardapio.length) {
    html += '<div class="sec" style="padding:10px 14px;border-left:3px solid var(--amber)">' +
      '<div style="font-size:12px;font-weight:600;color:var(--amber);margin-bottom:4px">Estimados sem coquetel achado (entram só com kit base, gelo, copos — sem as bebidas dos drinks)</div>' +
      '<div style="font-size:12px;color:var(--text2)">' + semCardapio.map(function(s) { return _cuEsc((fd(s.data) || '') + ' ' + s.cliente); }).join(' · ') +
      '</div><div style="font-size:11px;color:var(--text3);margin-top:4px">Preencha os coquetéis no orçamento (ou o cardápio no contrato) com o mesmo nome da Ficha.</div></div>';
  }

  // Folhas (dá pra tirar uma da conta)
  var folhasLista = r.per.antes.concat(r.per.estAntes, r.per.folhas, r.per.estNo);
  var grupoFolhas = function(lista, titulo) {
    if (!lista.length) return '';
    return '<div style="font-size:11px;font-weight:600;color:var(--text2);margin-top:10px">' + titulo + '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:4px">' + lista.map(function(s) {
        return '<label style="font-size:12px;display:flex;gap:5px;align-items:center"><input type="checkbox"' + (_lcFolhasFora[s.id] ? '' : ' checked') +
          ' onchange="_lcFolhaToggle(\'' + _cuJs(s.id) + '\',this.checked)">' + _cuEsc((fd(s.data) || '') + ' ' + (s.cliente || s.evento || '—')) +
          (s.estimada ? ' <span style="font-size:10px;color:var(--amber)">estimado' + (s.semProducao ? ', sem produção' : '') + '</span>' : '') +
          ' <span style="color:var(--text3)">' + (s.convidados || '—') + ' conv.</span></label>';
      }).join('') + '</div>';
  };
  html += '<details class="sec" style="padding:10px 14px"' + (folhasLista.length && folhasLista.length <= 6 ? ' open' : '') + '>' +
    '<summary style="cursor:pointer;font-size:12px;font-weight:600">Festas na conta (' + nFolhasConta + ' de ' + folhasLista.length + ') — desmarque para tirar uma</summary>' +
    (folhasLista.length
      ? grupoFolhas(r.per.folhas.concat(r.per.estNo), 'Festas de ' + nomeMes) +
        grupoFolhas(r.per.antes.concat(r.per.estAntes), antesRot + ' — só descontam do estoque, não entram no necessário')
      : '<div style="font-size:12px;color:var(--text3);margin-top:6px">Nenhuma festa em ' + nomeMes + '.</div>') +
  '</details>';

  // Cabeçalho da lista + Sintético / Analítico
  var btnModo = function(m, txt) {
    return '<button class="sort-btn' + (_lcModo === m ? ' active' : '') + '" onclick="_lcModo=\'' + m + '\';rCompraUso()">' + txt + '</button>';
  };
  html += '<div class="sec" style="padding:0;overflow-x:auto">' +
    '<div style="display:flex;gap:8px;padding:10px 14px;align-items:center;flex-wrap:wrap">' +
      '<span class="sec-title" style="font-size:13px">Lista de compras — ' + nomeMes + '</span>' +
      btnModo('sintetico', 'Sintético') + btnModo('analitico', 'Analítico') + btnModo('previsao', 'Previsão mês a mês') +
      (_lcModo === 'previsao' ? '<label style="font-size:12px;display:flex;gap:5px;align-items:center;margin-left:6px"><input type="checkbox"' + (_lcComparar ? ' checked' : '') + ' onchange="_lcComparar=this.checked;rCompraUso()">Comparar com o ano anterior</label>' +
        '<label style="font-size:12px;display:flex;gap:5px;align-items:center;margin-left:6px"><input type="checkbox"' + (_lcPrevCompras ? ' checked' : '') + ' onchange="_lcPrevCompras=this.checked;rCompraUso()">Mostrar quando comprar</label>' : '') + btnModo('clientes', 'Bebidas do cliente (' + _lcUltima.eventosCliente.length + ' evento' + (_lcUltima.eventosCliente.length === 1 ? '' : 's') + ')') +
      (semEstoque ? '<span style="font-size:11px;color:var(--amber)">' + semEstoque + ' item(ns) não achados no estoque (contam como 0)</span>' : '') +
      '<div style="margin-left:auto;display:flex;gap:6px">' +
        '<button class="btn-sm" style="background:var(--bg3);border:1px solid var(--border2)" onclick="lcCopiar()">Copiar lista</button>' +
        '<button class="btn-sm" style="background:var(--blue)" onclick="lcImprimir()">Imprimir lista</button>' +
      '</div>' +
    '</div>';

  if (_lcModo === 'clientes') {
    html += _lcHtmlEventosCliente(_lcUltima.eventosCliente, false) + (_lcUltima.clientes.length ? _lcHtmlClientes(_lcUltima.clientes, ordemCat) : '');
  } else if (!visiveis.length) {
    html += '<div style="padding:20px;text-align:center;color:var(--text3);font-size:13px">' +
      (r.linhas.length ? (_lcSoComprar ? 'O estoque cobre tudo o que as folhas pedem.' : 'Nada com esse filtro.') : 'Nenhum item nas folhas deste período.') + '</div>';
  } else if (_lcModo === 'previsao') {
    html += _lcHtmlPrevisao(visiveis, r.per.meses, temAntes, false, r.per.comparativo, antesRot);
  } else if (_lcModo === 'sintetico') {
    html += _lcHtmlSintetico(visiveis, valorTotal, temAntes ? antesRot : '');
  } else {
    html += _lcHtmlAnalitico(visiveis, r.conectado, temAntes ? antesRot : '', r.clientes, r.eventosCliente);
  }
  html += '</div>';

  if (_lcModo !== 'clientes' && _lcUltima.eventosCliente.length) {
    var nRisco = _lcUltima.clientes.filter(function(c) { return c.faltaria > 0; }).length;
    html += '<div style="font-size:12px;margin:8px 2px;color:var(--text2)">' + _lcUltima.eventosCliente.length + ' evento(s) com bebida do cliente — fora da compra' +
      (nRisco ? ', <span style="color:var(--red)">' + nRisco + ' sem estoque se o cliente desistir</span>' : '') +
      '. <a href="#" onclick="_lcModo=\'clientes\';rCompraUso();return false" style="color:var(--blue)">Ver Bebidas do cliente</a></div>';
  }
  html += _cuCaixaSemCadastro(r.semCad, 'folha');
  cont.innerHTML = html;
}

// "Antes de Jan/27" (festas de hoje até o início do período).
function _lcAntesRot(per) { return 'Sai antes de ' + _cuLabel(per.meses[0]); }
// Necessário só das festas do período (sem o que sai antes).
function _lcNoPer(l) { return Math.max(0, l.total - (l.antes || 0)); }

// Período: De / Até + atalhos.
function _lcSeletorPeriodo(anoAtual) {
  var opts = [];
  for (var a = anoAtual - 1; a <= anoAtual + 2; a++) for (var m = 1; m <= 12; m++) opts.push(a + '-' + String(m).padStart(2, '0'));
  var sel = function(id, valor, onch) {
    return '<select id="' + id + '" class="inp" style="width:120px" onchange="' + onch + '">' + opts.map(function(v) {
      return '<option value="' + v + '"' + (v === valor ? ' selected' : '') + '>' + _cuLabel(v) + '</option>';
    }).join('') + '</select>';
  };
  var hojeM = _cuAnoMes(new Date());
  var atalho = function(txt, ini, fim) {
    var ativo = _lcMes === ini && _lcMesFim === fim;
    return '<button class="sort-btn' + (ativo ? ' active' : '') + '" onclick="lcPeriodo(\'' + ini + '\',\'' + fim + '\')">' + txt + '</button>';
  };
  var prox = String(anoAtual + 1);
  return '<div><label class="lbl">De</label>' + sel('cu-lc-ini', _lcMes, 'lcPeriodo(this.value,null)') + '</div>' +
    '<div><label class="lbl">Até</label>' + sel('cu-lc-fim', _lcMesFim, 'lcPeriodo(null,this.value)') + '</div>' +
    '<div style="display:flex;gap:4px;flex-wrap:wrap;align-self:flex-end">' +
      atalho('Este mês', hojeM, hojeM) +
      atalho('Próximos 3 meses', hojeM, _cuSomaMes(hojeM, 2)) +
      atalho('Próximos 6 meses', hojeM, _cuSomaMes(hojeM, 5)) +
      atalho('Ano ' + prox, prox + '-01', prox + '-12') +
    '</div>';
}
function lcPeriodo(ini, fim) {
  if (ini) _lcMes = ini;
  if (fim) _lcMesFim = fim;
  if (_lcMesFim < _lcMes) { if (ini) _lcMesFim = _lcMes; else _lcMes = _lcMesFim; }
  if (_lcMesesDoPeriodo(_lcMes, _lcMesFim).length >= 24) _lcMesFim = _cuSomaMes(_lcMes, 23);
  rCompraUso();
}

// PREVISÃO MÊS A MÊS (12-17): quanto cada mês usa, quando o estoque de hoje
// acaba e quanto comprar ANTES de cada mês (o plano de antecipar compras).
function _lcHtmlPrevisao(linhas, meses, temAntes, impressao, comp, antesRot) {
  // Formato pedido por ela (12-17): mês do ano anterior ao lado do mesmo mês
  // do ano atual (Jan/26 | Jan/27 | Fev/26 | Fev/27...), convidados no topo,
  // depois cada item; no fim estoque, compra e valor.
  var cmp = _lcComparar && comp ? comp : null;
  var num = impressao ? ' class="n"' : ' style="text-align:right;font-family:var(--mono)"';
  var numAtu = impressao ? ' class="n atu"' : ' style="text-align:right;font-family:var(--mono);background:rgba(127,127,127,.08);font-weight:600"';
  var numAnt = impressao ? ' class="n ant"' : ' style="text-align:right;font-family:var(--mono);color:var(--text3)"';
  var numRed = impressao ? ' class="n falta"' : ' style="text-align:right;font-family:var(--mono);color:var(--red);font-weight:700;background:rgba(127,127,127,.08)"';
  var q = function(v) { return v > 0.009 ? _cuNum(Math.ceil(v - 1e-9)) : ''; };
  var soma = function(arr) { return (arr || []).reduce(function(t, v) { return t + (v || 0); }, 0); };
  var acabaTxt = function(l) {
    if (l.plano.acaba === null) return 'cobre';
    if (l.plano.acaba === -1) return 'antes de ' + _cuLabel(meses[0]);
    return _cuLabel(meses[l.plano.acaba]);
  };
  // colunas por mês
  var q0 = function(v) { return v > 0.009 ? _cuNum(Math.ceil(v - 1e-9)) : "0"; }; // mês sem consumo = 0
  var celMes = function(vAnt, vAtu) {
    return (cmp ? '<td' + numAnt + '>' + q0(vAnt) + '</td>' : '') + '<td' + numAtu + '>' + q0(vAtu) + '</td>';
  };
  var porMesCols = cmp ? 2 : 1;
  var nCol = 1 + meses.length * porMesCols + (cmp ? 2 : 1) + 3;
  var html = '<table' + (impressao ? ' class="prev"' : ' class="tbl" style="width:100%;font-size:12px"') + '><thead><tr>' +
    '<th style="text-align:left">Item</th>' +
    meses.map(function(m, i) {
      var fnt = cmp ? cmp.fonte[i] : '';
      return (cmp ? '<th' + numAnt + ' title="' + (fnt === 'separacao' ? 'Consumo real do retorno das festas no Sistema Separação' : fnt === 'consumo' ? 'Consumo real lançado na Estimativa de Bebidas' : fnt === 'folha' ? 'Folhas de Separação' : 'Sem consumo lançado nem folha neste mês') + '">' + _cuLabel(cmp.meses[i]) + (fnt === 'folha' ? '*' : (fnt ? '' : '°')) + '</th>' : '') + '<th' + numAtu + '>' + _cuLabel(m) + '</th>';
    }).join('') +
    (cmp ? '<th' + numAnt + '>Total ' + cmp.anoAnt + '</th>' : '') + '<th' + numAtu + '>Total ' + (cmp ? cmp.anoAtual : '') + '</th>' +
    '<th' + num + '>Estoque hoje</th><th' + num + '>Comprar</th><th' + num + '>Valor</th></tr></thead><tbody>';
  // convidados / eventos (contratos fechados)
  if (comp) {
    var ln = function(rot, ant, atu) {
      return '<tr' + (impressao ? ' class="item"' : ' style="font-weight:600"') + '><td>' + rot + '</td>' +
        meses.map(function(m, i) { return celMes(ant[i], atu[i]); }).join('') +
        (cmp ? '<td' + numAnt + '>' + q0(soma(ant)) + '</td>' : '') + '<td' + numAtu + '>' + q0(soma(atu)) + '</td>' +
        '<td colspan="3"></td></tr>';
    };
    html += ln('Convidados', comp.anterior.conv, comp.atual.conv) + ln('Eventos', comp.anterior.n, comp.atual.n);
  }
  var catAtual = null;
  linhas.forEach(function(l) {
    if (l.cat !== catAtual) {
      catAtual = l.cat;
      html += '<tr><td colspan="' + nCol + '"' + (impressao ? ' class="grupo"' : ' style="background:var(--bg3);font-weight:600;font-size:11px;text-transform:uppercase;color:var(--text2)"') + '>' + _cuEsc(l.cat) + '</td></tr>';
    }
    var ehMix = !!l.ficha;
    var ant = cmp ? (cmp.uso[l.k] || []) : [];
    var comprarTxt = l.comprar > 0 ? (impressao ? _lcQtdTxtSimples(l.comprar, l.info.ins) : _lcQtdTxt(l.comprar, l.info.ins)) : (l.produzir > 0 ? 'produzir ' + _cuNum(l.produzir) : 'ok');
    html += '<tr' + (impressao ? '' : '') + '><td>' + _cuEsc(l.info.nome) + (ehMix ? ' <span style="font-size:10px;color:var(--amber)">mix</span>' : '') + '</td>' +
      meses.map(function(m, i) { return celMes(ant[i], l.porMes[i]); }).join('') +
      (cmp ? '<td' + numAnt + '>' + q0(soma(ant)) + '</td>' : '') + '<td' + numAtu + '>' + q0(soma(l.porMes)) + '</td>' +
      '<td' + num + '>' + (l.est != null ? _cuNum(l.est) : '0') + '</td>' +
      '<td' + (l.comprar > 0 ? numRed.replace(';background:rgba(127,127,127,.08)', '') : num) + '>' + comprarTxt + '</td>' +
      '<td' + num + '>' + (l.valor ? fR(l.valor) : '') + '</td></tr>';
    if (_lcPrevCompras && (l.plano.antes > 0 || l.plano.mes.some(function(v) { return v > 0; }))) {
      html += '<tr><td style="padding-left:16px;font-size:10px;color:var(--red)">' + (ehMix ? 'produzir' : 'comprar') + ' até o mês</td>' +
        meses.map(function(m, i) { return (cmp ? '<td></td>' : '') + '<td' + numRed + '>' + q(l.plano.mes[i]) + '</td>'; }).join('') +
        (cmp ? '<td></td>' : '') + '<td></td><td></td>' +
        '<td' + numRed + ' title="Precisa chegar antes de ' + _cuLabel(meses[0]) + '">' + (l.plano.antes > 0 ? 'antes de ' + _cuLabel(meses[0]) + ': ' + q(l.plano.antes) : '') + '</td><td></td></tr>';
    }
  });
  html += '</tbody></table>';
  if (!impressao) html += '<div style="font-size:11px;color:var(--text3);padding:8px 14px">' +
    (cmp ? 'Em cinza, o mesmo mês de ' + cmp.anoAnt + ': consumo real (retorno das festas no Sistema Separação; sem retorno, o lançado na Estimativa de Bebidas); mês com * = sem consumo lançado, usa o que as Folhas de Separação pediram; mês com ° = sem consumo e sem folha (fica vazio). Ao lado, ' + cmp.anoAtual + ' (folhas + estimados). Convidados e eventos = contratos fechados. ' : '') +
    'Comprar = total do período − estoque de hoje (já descontado o que as festas até o início do período gastam)' + (_lcComMinimo ? ' + estoque mínimo' : '') + ', arredondado para caixa fechada.</div>';
  return html;
}
function _lcMesAnterior(am) {
  var a = parseInt(am.slice(0, 4), 10), m = parseInt(am.slice(5, 7), 10) - 1;
  if (m < 1) { m = 12; a--; }
  return a + '-' + String(m).padStart(2, '0');
}

function _lcCorComprar(l) { return l.comprar > 0 ? 'var(--red)' : (l.produzir > 0 ? 'var(--amber)' : 'var(--green)'); }
function _lcTxtComprar(l) {
  if (l.comprar > 0) return _lcQtdTxt(l.comprar, l.info.ins);
  if (l.produzir > 0) return 'produzir ' + _cuNum(l.produzir) + ' <span style="font-size:10px;color:var(--text3)">(receita)</span>';
  return 'ok';
}
function _lcValorTxt(l) {
  if (l.comprar <= 0) return '—';
  if (!l.preco.valor) return '<span style="font-size:10px;color:var(--amber)">sem preço</span>';
  return fR(l.valor);
}

// SINTÉTICO: resumo por categoria + uma linha por item (o que comprar e quanto custa).
var _LC_SEM_FORN = 'Sem fornecedor registrado';
function _lcGrupoDe(l) { return _lcAgrupar === 'fornecedor' ? (_lcFornNome(l) || _LC_SEM_FORN) : l.cat; }
// Itens na ordem do agrupamento escolhido (por fornecedor: A-Z, sem fornecedor no fim).
function _lcOrdenarGrupo(linhas) {
  if (_lcAgrupar !== 'fornecedor') return linhas;
  return linhas.slice().sort(function(a, b) {
    var fa = _lcFornNome(a), fb = _lcFornNome(b);
    if (!fa !== !fb) return fa ? -1 : 1;
    return fa.localeCompare(fb, 'pt-BR') || a.info.nome.localeCompare(b.info.nome, 'pt-BR');
  });
}
// "inclui 15 p/ Negroni Engarrafado" — parte do item que vai para mix (receita).
function _lcParaMix(l) {
  var por = {};
  (l.festas || []).forEach(function(f) { if (f.forn === 'producao' && f.mix) por[f.mix] = (por[f.mix] || 0) + (f.qtdPer != null ? f.qtdPer : f.qtd); });
  return Object.keys(por).filter(function(m) { return por[m] > 0.009; }).map(function(m) { return 'inclui ' + _cuNum(Math.ceil(por[m] - 1e-9)) + ' p/ produzir ' + m; }).join(' · ');
}
function _lcHtmlSintetico(linhas, valorTotal, antesRot) {
  // Mix não aparece como linha: os insumos da receita já estão na lista.
  linhas = _lcOrdenarGrupo(linhas.filter(function(l) { return !l.ficha; }));
  var porFornecedor = _lcAgrupar === 'fornecedor';
  var porCat = {}, ordem = [];
  linhas.forEach(function(l) {
    var g = _lcGrupoDe(l);
    if (!porCat[g]) { porCat[g] = { itens: [], comprar: 0, valor: 0, semPreco: 0 }; ordem.push(g); }
    var c = porCat[g];
    c.itens.push(l);
    if (l.comprar > 0) { c.comprar++; c.valor += l.valor; if (!l.preco.valor) c.semPreco++; }
  });
  var btnAg = function(v, txt) {
    return '<button class="sort-btn' + (_lcAgrupar === v ? ' active' : '') + '" onclick="_lcAgrupar=\'' + v + '\';rCompraUso()">' + txt + '</button>';
  };
  var html = '<div style="display:flex;gap:6px;align-items:center;padding:6px 14px;font-size:12px;color:var(--text3)">Agrupar por ' + btnAg('categoria', 'Categoria') + btnAg('fornecedor', 'Fornecedor') +
    '<span style="font-size:11px">Fornecedor = o da última Entrada de NF do item.</span></div>' +
    '<table class="tbl" style="width:100%;font-size:12px;margin-bottom:6px"><thead><tr>' +
    '<th style="text-align:left">' + (porFornecedor ? 'Fornecedor' : 'Categoria') + '</th><th style="text-align:right">Itens a comprar</th><th style="text-align:right">Valor estimado</th><th style="text-align:right">% do total</th></tr></thead><tbody>' +
    ordem.map(function(cat) {
      var c = porCat[cat];
      return '<tr><td>' + _cuEsc(cat) + '</td><td style="text-align:right;font-family:var(--mono)">' + c.comprar + '</td>' +
        '<td style="text-align:right;font-family:var(--mono)">' + fR(c.valor) + (c.semPreco ? ' <span style="font-size:10px;color:var(--amber)">+' + c.semPreco + ' sem preço</span>' : '') + '</td>' +
        '<td style="text-align:right;font-family:var(--mono);color:var(--text3)">' + (valorTotal ? Math.round(c.valor / valorTotal * 100) + '%' : '—') + '</td></tr>';
    }).join('') +
    '<tr style="font-weight:700"><td>Total</td><td style="text-align:right;font-family:var(--mono)">' +
      ordem.reduce(function(s, cat) { return s + porCat[cat].comprar; }, 0) + '</td><td style="text-align:right;font-family:var(--mono)">' + fR(valorTotal) + '</td><td></td></tr>' +
    '</tbody></table>';

  html += '<table class="tbl" style="width:100%;font-size:12px"><thead><tr>' +
    '<th style="text-align:left">Item</th><th style="text-align:left">' + (porFornecedor ? 'Categoria' : 'Fornecedor') + '</th><th style="text-align:right">Precisa no período</th><th style="text-align:right">Tem em estoque</th>' +
    (antesRot ? '<th style="text-align:right">' + _cuEsc(antesRot) + '</th>' : '') +
    '<th style="text-align:right">Falta comprar</th><th style="text-align:right">Valor estimado</th></tr></thead><tbody>';
  ordem.forEach(function(cat) {
    html += '<tr><td colspan="' + (antesRot ? 7 : 6) + '" style="background:var(--bg3);font-weight:600;font-size:11px;text-transform:uppercase;color:var(--text2)">' + _cuEsc(cat) + '</td></tr>';
    porCat[cat].itens.forEach(function(l) {
      var pm = _lcParaMix(l);
      html += '<tr><td>' + _cuEsc(l.info.nome) + (pm ? '<div style="font-size:10px;color:var(--amber)">' + _cuEsc(pm) + '</div>' : '') + '</td>' +
        '<td style="font-size:11px;color:var(--text2)"' + (!porFornecedor && l.forn && l.forn.data ? ' title="Última NF: ' + _cuEsc(fd(l.forn.data) || l.forn.data) + '"' : '') + '>' +
          (porFornecedor ? _cuEsc(l.cat) : (_lcFornNome(l) ? _cuEsc(_lcFornNome(l)) : '<span style="color:var(--text3)">—</span>')) + '</td>' +
        '<td style="text-align:right;font-family:var(--mono)" title="' + (l.minimo ? 'Festas: ' + _cuDec(_lcNoPer(l)) + ' + mínimo ' + _cuDec(l.minimo) : 'Soma das festas do período') + '">' + _lcQtdPlano(_lcNoPer(l) + l.minimo, l.info.ins) + '</td>' +
        '<td style="text-align:right;font-family:var(--mono)">' + (l.est != null ? _lcQtdPlano(l.est, l.info.ins) : '<span style="font-size:10px;color:var(--amber)">não achado</span>') + '</td>' +
        (antesRot ? '<td style="text-align:right;font-family:var(--mono);color:var(--text3)">' + (l.antes > 0.009 ? _lcQtdPlano(l.antes, l.info.ins) : '—') + '</td>' : '') +
        '<td style="text-align:right;font-family:var(--mono);font-weight:700;color:' + _lcCorComprar(l) + '">' + _lcTxtComprar(l) + '</td>' +
        '<td style="text-align:right;font-family:var(--mono)">' + _lcValorTxt(l) + '</td></tr>';
    });
  });
  return html + '</tbody></table>';
}

// ANALÍTICO: cada item com a conta inteira e quanto cada festa pede.
function _lcHtmlAnalitico(linhas, conectado, antesRot, clientes, eventosCliente) {
  var cliPorK = {};
  (clientes || []).forEach(function(c) { cliPorK[c.k] = c; });
  // Eventos com "Bebidas do cliente" no contrato (do período).
  var evCli = (eventosCliente || []).filter(function(e) { return e.texto && !e.antes; }).map(function(e) {
    return Object.assign({ cobre: _lcBebidaDoCliente(e.texto) }, e);
  });
  var evPorSid = {};
  evCli.forEach(function(e) { evPorSid[e.id] = e; });
  var catsVistas = {};
  var nCol = (_lcComMinimo ? 9 : 8) + (antesRot ? 1 : 0);
  var html = '<table class="tbl" style="width:100%;font-size:12px"><thead><tr>' +
    '<th style="text-align:left">Item / festa</th><th style="text-align:right">Convidados</th><th style="text-align:left">Bebidas</th><th style="text-align:right">Necessário</th><th style="text-align:right">Estoque hoje</th>' +
    (antesRot ? '<th style="text-align:right">' + _cuEsc(antesRot) + '</th>' : '') +
    (_lcComMinimo ? '<th style="text-align:right">Mínimo</th>' : '') +
    '<th style="text-align:right">Comprar</th><th style="text-align:right">Preço</th><th style="text-align:right">Valor estimado</th></tr></thead><tbody>';
  var catAtual = null;
  linhas.forEach(function(l) {
    if (l.cat !== catAtual) {
      catAtual = l.cat;
      html += '<tr><td colspan="' + nCol + '" style="background:var(--bg3);font-weight:600;font-size:11px;text-transform:uppercase;color:var(--text2)">' + _cuEsc(l.cat) + '</td></tr>';
      // Contrato diz que o cliente traz todas as bebidas, e a folha não marca
      // nenhuma como Cliente: lista esses eventos no topo da categoria.
      if (_lcEhBebida(l.cat) && !catsVistas[l.cat]) {
        catsVistas[l.cat] = 1;
        var gerais = evCli.filter(function(e) { return e.cobre.generico && !e.itens.length && e.cobre(l.cat, ''); });
        gerais.forEach(function(e) {
          html += '<tr style="font-size:11px;color:var(--text3)"><td style="padding-left:10px">' + _cuEsc((fd(e.data) || '') + ' ' + e.evento) +
            ' <span style="color:var(--text3)">— contrato: ' + _cuEsc(e.texto) + '</span></td>' +
            '<td style="text-align:right;font-family:var(--mono);color:var(--text2)">' + (e.conv || '—') + '</td>' +
            '<td style="font-weight:600;color:var(--amber)">Cliente</td><td style="text-align:right;font-family:var(--mono)">—</td><td colspan="' + (nCol - 4) + '"></td></tr>';
        });
      }
    }
    var estTxt;
    if (l.est != null) estTxt = _cuNum(l.est);
    else if (conectado) estTxt = '<span style="font-size:10px;color:var(--amber)" title="Nome e apelidos do insumo não encontrados no estoque do Sistema Separação">não achado</span>';
    else estTxt = '<input class="inp" type="number" min="0" style="width:70px;text-align:right;padding:2px 4px" value="' + (_cuTem(_cuEstoqueManual, l.k) ? _cuEstoqueManual[l.k] : '') + '" placeholder="0" onchange="cuEstoqueManual(\'' + _cuJs(l.k) + '\',this.value)">';
    var precoTxt = l.preco.valor
      ? '<span title="' + _cuEsc(l.preco.fonte) + '">' + fR(l.preco.valor) + (l.preco.porCx ? '/cx' : '') + '</span>'
      : '<span style="font-size:10px;color:var(--amber)">sem preço</span>';
    html += '<tr style="border-top:2px solid var(--border2)">' +
      '<td style="font-weight:600">' + _cuEsc(l.info.nome) + '</td><td></td><td></td>' +
      '<td style="text-align:right;font-family:var(--mono);font-weight:600">' + _cuNum(Math.ceil(_lcNoPer(l) - 1e-9)) + '</td>' +
      '<td style="text-align:right;font-family:var(--mono)">' + estTxt + '</td>' +
      (antesRot ? '<td style="text-align:right;font-family:var(--mono);color:var(--text3)">' + (l.antes > 0.009 ? _cuNum(Math.ceil(l.antes - 1e-9)) : '—') + '</td>' : '') +
      (_lcComMinimo ? '<td style="text-align:right;font-family:var(--mono);color:var(--text3)">' + (l.minimo ? _cuNum(l.minimo) : '—') + '</td>' : '') +
      '<td style="text-align:right;font-family:var(--mono);font-weight:700;color:' + _lcCorComprar(l) + '">' + _lcTxtComprar(l) + '</td>' +
      '<td style="text-align:right;font-family:var(--mono);color:var(--text3)">' + precoTxt + '</td>' +
      '<td style="text-align:right;font-family:var(--mono)">' + _lcValorTxt(l) + '</td>' +
    '</tr>';
    var ehBeb = _lcEhBebida(l.cat);
    var cli = cliPorK[l.k] ? cliPorK[l.k].festas.filter(function(f) { return !f.antes; }).map(function(f) { return Object.assign({}, f, { forn: 'cliente' }); }) : [];
    if (ehBeb) {
      var sids = {};
      l.festas.concat(cli).forEach(function(f) { sids[f.sid] = 1; });
      evCli.forEach(function(e) {
        if (sids[e.id] || e.cobre.generico || !e.cobre(l.cat, l.info.nome)) return;
        cli.push({ sid: e.id, evento: e.evento, data: e.data, qtd: null, conv: e.conv, forn: 'cliente', estimada: e.estimada, contrato: e.texto });
      });
    }
    // Uma linha por festa, cada número na sua coluna: festa do período em
    // Necessário; festa antes do período em "Sai antes"; produção de mix por último.
    var ordem = function(f) { return f.forn === 'producao' ? 2 : (f.antes ? 0 : 1); };
    var num = function(q, riscado) {
      return '<td style="text-align:right;font-family:var(--mono)' + (riscado ? ';text-decoration:line-through' : '') + '">' + (q == null ? '—' : (q > 0.009 ? _cuDec(q) : '')) + '</td>';
    };
    // Festas antes do período não aparecem (12-17: ela filtra 2027 e não quer ver 2026); o que elas gastam fica só na coluna "Sai antes" da linha do item.
    l.festas.filter(function(f) { return !f.antes; }).concat(cli).sort(function(a, b) { return ordem(a) - ordem(b) || (a.data || '').localeCompare(b.data || ''); }).forEach(function(f) {
      var prod = f.forn === 'producao';
      var forma = prod ? 'Produção' : (ehBeb ? _lcForma(f) : '');
      var corForma = forma === 'Cliente' ? 'var(--amber)' : forma === 'Consignado' ? 'var(--purple)' : forma === 'Produção' ? 'var(--amber)' : 'var(--text2)';
      var ev = evPorSid[f.sid];
      var tituloForma = forma === 'Cliente' ? (f.contrato ? 'Contrato: ' + f.contrato : 'O cliente traz — não entra na compra') : (prod ? f.evento : '');
      if (!prod && ehBeb && f.forn !== 'cliente' && ev && ev.cobre(l.cat, l.info.nome)) {
        forma = 'Cliente no contrato'; corForma = 'var(--red)';
        tituloForma = 'Contrato: ' + ev.texto + ' — mas a folha marca ' + _lcForma(f) + ', então está entrando na compra. Confira a folha.';
      }
      var qPer, qAntes;
      if (prod) { qPer = f.qtdPer != null ? f.qtdPer : f.qtd; qAntes = Math.max(0, f.qtd - qPer); }
      else if (f.antes) { qPer = 0; qAntes = f.qtd; }
      else { qPer = f.qtd; qAntes = 0; }
      var nome = prod ? (f.mix || f.evento) : (fd(f.data) || '') + ' ' + f.evento;
      html += '<tr style="color:var(--text3);font-size:11px' + (f.antes ? ';opacity:.75' : '') + '">' +
        '<td style="padding-left:22px"' + (prod ? ' title="' + _cuEsc(f.evento) + '"' : '') + '>' + _cuEsc(nome) +
          (f.estimada ? ' <span style="color:var(--amber)">· estimado</span>' : '') + '</td>' +
        '<td style="text-align:right;font-family:var(--mono);color:var(--text2)">' + (Number(f.conv) > 0 ? _cuNum(Number(f.conv)) : '') + '</td>' +
        '<td style="font-weight:600;color:' + corForma + '"' + (tituloForma ? ' title="' + _cuEsc(tituloForma) + '"' : '') + '>' + (forma || '') + '</td>' +
        num(f.qtd == null ? null : qPer, f.forn === 'cliente') + '<td></td>' +
        (antesRot ? num(qAntes, false) : '') +
        '<td colspan="' + (nCol - 5 - (antesRot ? 1 : 0)) + '"></td></tr>';
    });
  });
  return html + '</tbody></table>';
}

// Bebidas que o cliente traz (marcadas Cliente na folha, ou "Bebidas do
// cliente" do contrato nos estimados): não entram na compra, mas se o cliente
// mudar de ideia a Romero precisa ter. Mostra quanto faltaria.
// Tabela por evento: data, horário, convidados, local e o que o cliente traz.
function _lcHtmlEventosCliente(evs, impressao) {
  if (!evs.length) {
    return impressao ? '' : '<div style="padding:20px;font-size:12px;color:var(--text3)">Nenhum evento do período com bebida do cliente.<br>Entra aqui o evento que tem bebida marcada como <b>Cliente</b> na Folha de Separação ou o campo <b>Bebidas do cliente</b> preenchido na Produção/Contrato.</div>';
  }
  var nConf = evs.filter(function(e) { return e.confere; }).length;
  var bebTxt = function(e) {
    var h = e.itens.map(function(i) { return _cuEsc(i.nome) + (i.qtd > 0 ? ' <b>' + _cuDec(i.qtd) + '</b>' : ''); }).join('<br>');
    if (e.texto) h += (h ? '<div style="margin-top:3px;color:' + (impressao ? '#666' : 'var(--text3)') + '">' : '<div>') + 'Contrato: ' + _cuEsc(e.texto).replace(/\n/g, '<br>') + '</div>';
    return h;
  };
  var linhas = evs.map(function(e) {
    var obs = [];
    if (e.antes) obs.push('antes do período');
    if (e.estimada) obs.push('sem folha (estimado)');
    if (e.confere) obs.push('folha sem bebida marcada Cliente — confira a folha');
    return '<tr' + (impressao ? ' class="item"' : '') + '>' +
      '<td' + (impressao ? '' : ' style="white-space:nowrap"') + '>' + _cuEsc(fd(e.data) || e.data) + '</td>' +
      '<td>' + _cuEsc(e.evento) + (e.local ? '<div style="font-size:10px;color:' + (impressao ? '#666' : 'var(--text3)') + '">' + _cuEsc(e.local) + '</div>' : '') + '</td>' +
      '<td' + (impressao ? ' class="n"' : ' style="text-align:right;font-family:var(--mono)"') + '>' + (e.conv || '—') + '</td>' +
      '<td' + (impressao ? '' : ' style="white-space:nowrap"') + '>' + (_cuEsc(e.horario) || '—') + (e.duracao ? '<div style="font-size:10px;color:' + (impressao ? '#666' : 'var(--text3)') + '">' + _cuEsc(String(e.duracao)) + (/^\d+([.,]\d+)?$/.test(String(e.duracao)) ? ' h' : '') + '</div>' : '') + '</td>' +
      '<td>' + bebTxt(e) + '</td>' +
      '<td style="font-size:11px;color:' + (e.confere ? (impressao ? '#a33' : 'var(--red)') : (impressao ? '#666' : 'var(--text3)')) + '">' + _cuEsc(obs.join(' · ')) + '</td></tr>';
  }).join('');
  var cab = '<tr><th style="text-align:left">Data</th><th style="text-align:left">Cliente</th><th' + (impressao ? ' class="n"' : ' style="text-align:right"') + '>Convidados</th><th style="text-align:left">Horário</th><th style="text-align:left">Bebidas do cliente</th><th style="text-align:left">Obs.</th></tr>';
  if (impressao) return '<h2>Eventos com bebida do cliente</h2><table><thead>' + cab + '</thead><tbody>' + linhas + '</tbody></table>';
  return '<div class="sec" style="padding:0;overflow-x:auto;border-left:3px solid var(--purple)">' +
    '<div style="padding:10px 14px"><div style="font-size:13px;font-weight:600">Eventos com bebida do cliente — ' + evs.length +
      (nConf ? ' <span style="color:var(--red);font-size:12px">' + nConf + ' com folha sem bebida marcada Cliente</span>' : '') + '</div>' +
      '<div style="font-size:11px;color:var(--text3);margin-top:2px">Quantidade = o que está na Folha de Separação marcado Cliente. "Contrato" = texto do campo Bebidas do cliente. Embaixo: quanto faltaria em estoque se o cliente desistir.</div></div>' +
    '<table class="tbl" style="width:100%;font-size:12px"><thead>' + cab + '</thead><tbody>' + linhas + '</tbody></table></div>';
}

function _lcHtmlClientes(lista, ordemCat, impressao) {
  if (!lista.length) return impressao ? '' : '<div style="padding:20px;font-size:12px;color:var(--text3)">Nenhuma bebida do cliente nas festas do período.<br>Para aparecer aqui: na Folha de Separação, marque a bebida como <b>Cliente</b>; nos eventos ainda sem folha, preencha <b>Bebidas do cliente</b> no contrato (texto geral como "Bebidas fornecidas pelo cliente" vale para todas as alcoólicas, ou cite as marcas).</div>';
  lista = lista.slice().sort(function(a, b) { return (b.faltaria > 0) - (a.faltaria > 0) || ordemCat(a.cat, b.cat) || a.info.nome.localeCompare(b.info.nome, 'pt-BR'); });
  var nRisco = lista.filter(function(c) { return c.faltaria > 0; }).length;
  if (impressao) {
    return '<h2>Bebidas do cliente</h2><div class="nota">Não entram na compra. Se o cliente desistir de trazer, a coluna Faltaria mostra o que a Romero teria que comprar (estoque de hoje, já descontadas as festas da Romero).</div>' +
      '<table><thead><tr><th>Bebida</th><th>Clientes</th><th class="n">Cliente traz</th><th class="n">Sobra no estoque</th><th class="n">Faltaria</th></tr></thead><tbody>' +
      lista.map(function(c) {
        return '<tr class="item"><td>' + _cuEsc(c.info.nome) + '</td><td class="leve">' + _cuEsc(c.festas.map(_lcTxtFesta).join('; ')) + '</td>' +
          '<td class="n leve">' + _cuDec(c.total) + '</td><td class="n leve">' + _cuNum(Math.floor(c.sobra + 1e-9)) + '</td>' +
          '<td class="n">' + (c.faltaria > 0 ? '<b class="falta">' + _cuNum(c.faltaria) + '</b>' : 'cobre') + '</td></tr>';
      }).join('') + '</tbody></table>';
  }
  return '<div class="sec" style="padding:0;overflow-x:auto;border-left:3px solid var(--purple)">' +
    '<div style="padding:10px 14px">' +
      '<div style="font-size:13px;font-weight:600">Bebidas do cliente — ' + lista.length + ' bebida(s)' +
        (nRisco ? ' <span style="color:var(--red);font-size:12px">' + nRisco + ' sem estoque se o cliente desistir</span>' : ' <span style="color:var(--green);font-size:12px">o estoque cobre se o cliente desistir</span>') + '</div>' +
      '<div style="font-size:11px;color:var(--text3);margin-top:2px">Não entram na lista de compras. "Sobra no estoque" = estoque de hoje menos o que as festas da Romero já usam. "Faltaria" = quanto comprar se o cliente mudar de ideia e a Romero tiver que levar.</div>' +
    '</div>' +
    '<table class="tbl" style="width:100%;font-size:12px"><thead><tr>' +
      '<th style="text-align:left">Bebida / cliente</th><th style="text-align:right">Cliente traz</th><th style="text-align:right">Estoque hoje</th><th style="text-align:right">Festas Romero usam</th><th style="text-align:right">Sobra no estoque</th><th style="text-align:right">Faltaria</th></tr></thead><tbody>' +
    lista.map(function(c) {
      return '<tr style="border-top:2px solid var(--border2)"><td style="font-weight:600">' + _cuEsc(c.info.nome) + '</td>' +
        '<td style="text-align:right;font-family:var(--mono);font-weight:600">' + _cuNum(Math.ceil(c.total - 1e-9)) + '</td>' +
        '<td style="text-align:right;font-family:var(--mono)">' + (c.est != null ? _cuNum(c.est) : '<span style="font-size:10px;color:var(--amber)">não achado</span>') + '</td>' +
        '<td style="text-align:right;font-family:var(--mono);color:var(--text3)">' + (c.romero > 0.009 ? _cuNum(Math.ceil(c.romero - 1e-9)) : '—') + '</td>' +
        '<td style="text-align:right;font-family:var(--mono)">' + _cuNum(Math.floor(c.sobra + 1e-9)) + '</td>' +
        '<td style="text-align:right;font-family:var(--mono);font-weight:700;color:' + (c.faltaria > 0 ? 'var(--red)' : 'var(--green)') + '">' + (c.faltaria > 0 ? _lcQtdTxt(c.faltaria, c.info.ins) : 'cobre') + '</td></tr>' +
        c.festas.slice().sort(function(a, b) { return (a.data || '').localeCompare(b.data || ''); }).map(function(f) {
          return '<tr style="color:var(--text3);font-size:11px"><td style="padding-left:22px">' + _cuEsc((fd(f.data) || '') + ' ' + f.evento) +
            (f.estimada ? ' <span style="color:var(--amber)">estimado</span>' : '') + (f.antes ? ' <span style="color:var(--text3)">(antes do período)</span>' : '') + '</td>' +
            '<td style="text-align:right;font-family:var(--mono)">' + _cuDec(f.qtd) + '</td><td colspan="4"></td></tr>';
        }).join('');
    }).join('') + '</tbody></table></div>';
}

function _lcFolhaToggle(id, dentro) {
  if (dentro) delete _lcFolhasFora[id]; else _lcFolhasFora[id] = true;
  rCompraUso();
}

function lcDetalhe(k) {
  var r = _lcCalcular();
  var l = r.linhas.find(function(x) { return x.k === k; });
  if (!l) return;
  var txt = l.info.nome + '\n\n' + l.festas.map(function(f) {
    return (fd(f.data) || '') + '  ' + f.evento + ': ' + _cuDec(f.qtd) + (f.forn === 'consignado' ? ' (consignado)' : '');
  }).join('\n') + '\n\nTotal: ' + _cuDec(l.total) +
    '\nEstoque: ' + (l.est != null ? _cuDec(l.est) : 'não achado (0)') +
    (_lcComMinimo ? '\nMínimo: ' + _cuDec(l.minimo) : '') +
    (l.ficha ? '\nProduzir: ' + _cuNum(l.produzir) + ' (receita: rende ' + _cuDec(l.ficha.rendimento) + ' ' + (l.ficha.unidadeRendimento || '') + ' com ' +
      (l.ficha.ingredientes || []).map(function(i) { return _cuDec(i.qtd) + ' ' + (i.unidade || '') + ' ' + i.nome; }).join(' + ') + ')'
      : '\nComprar: ' + (l.comprar > 0 ? _lcQtdTxtSimples(l.comprar, l.info.ins) : 'nada'));
  sisDialogo(txt, function() {}, { ok: 'Fechar' });
}

function _lcTextoLista() {
  var u = _lcUltima;
  if (!u) return '';
  var linhas = ['LISTA DE COMPRAS - ' + String(u.rotulo || u.mes).toUpperCase(), ''];
  var cat = null;
  var agForn = _lcAgrupar === 'fornecedor';
  (agForn ? _lcOrdenarGrupo(u.linhas) : u.linhas).forEach(function(l) {
    var g = agForn ? _lcGrupoDe(l) : l.cat;
    if (g !== cat) { if (cat !== null) linhas.push(''); cat = g; linhas.push(String(cat).toUpperCase()); }
    var quando = u.meses && u.meses.length > 1 && l.plano ? [].concat(l.plano.antes ? ['antes: ' + _cuNum(l.plano.antes)] : [], l.plano.mes.map(function(q, i) { return q > 0 ? 'até ' + _cuLabel(u.meses[i]) + ': ' + _cuNum(q) : ''; }).filter(Boolean)) : [];
    linhas.push('- ' + l.info.nome + ': comprar ' + _lcQtdTxtSimples(l.comprar, l.info.ins) + ' (precisa ' + _cuNum(Math.ceil(_lcNoPer(l) + l.minimo - 1e-9)) + ', tem ' + (l.est != null ? _cuNum(l.est) : '0') + (l.antes > 0.009 ? ', sai antes ' + _cuNum(Math.ceil(l.antes - 1e-9)) : '') + ')' +
      (quando.length > 1 ? ' — ' + quando.join(' · ') : '') + (_lcParaMix(l) ? ' [' + _lcParaMix(l) + ']' : ''));
  });
  return linhas.join('\n');
}

function lcCopiar() {
  if (!_lcUltima || (!_lcUltima.linhas.length && !_lcUltima.produzir.length)) { alert('Nada a comprar na lista.'); return; }
  var txt = _lcTextoLista();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(function() { alert('Lista copiada — cole onde quiser.'); },
      function() { sisDialogo('Não consegui copiar. Copie o texto abaixo:', function() {}, { campo: '', valor: txt, ok: 'Fechar' }); });
  } else {
    sisDialogo('Copie o texto abaixo:', function() {}, { campo: '', valor: txt, ok: 'Fechar' });
  }
}

// ─── IMPRESSÃO (11-26: mesmo visual da Lista de Produção do Sistema Separação) ──
var _LC_MESES_ABR = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
function _lcDataCurta(d) {
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || ''));
  return m ? m[3] + ' ' + _LC_MESES_ABR[parseInt(m[2], 10) - 1] : '';
}
// "05 Dez — YPO Capítulo · 150 convidados" (data pode faltar: linha de receita do mix)
function _lcTxtFesta(f) {
  var dt = _lcDataCurta(f.data);
  var conv = Number(f.conv) > 0 ? ' · ' + Number(f.conv) + ' convidado' + (Number(f.conv) === 1 ? '' : 's') : '';
  var forma = f.ehBeb ? _lcForma(f) : '';
  if (f.semExtras) return (dt ? dt + ' — ' : '') + f.evento + (f.estimada ? ' (estimado)' : '');
  return (dt ? dt + ' — ' : '') + f.evento + conv + (forma ? ' · ' + forma : '') + (f.estimada ? ' (estimado)' : '');
}
// Linhas de "quanto cada festa pede" (impressão do analítico).
// pulo = colunas vazias entre o nome e Convidados; resto = colunas depois da qtd.
function _lcLinhasFestasImpressao(l, pulo, resto) {
  var ehBeb = _lcEhBebida(l.cat);
  var vazio = ''; for (var i = 0; i < pulo; i++) vazio += '<td></td>';
  return l.festas.filter(function(f) { return !f.antes; }).map(function(f) { return Object.assign({ ehBeb: ehBeb, semExtras: true }, f); }).sort(function(a, b) { return (a.data || '9999').localeCompare(b.data || '9999'); }).map(function(f) {
    return '<tr class="festa"><td></td><td>' + _cuEsc(_lcTxtFesta(f)) + '</td>' + vazio +
      '<td class="n">' + (Number(f.conv) > 0 ? Number(f.conv) : '') + '</td><td>' + (ehBeb ? _lcForma(f) : '') + '</td>' +
      '<td class="n">' + _cuDec(f.qtd) + '</td><td colspan="' + resto + '"></td></tr>';
  }).join('');
}

function lcImprimir() {
  var u = _lcUltima;
  var soClientes = u && u.modo === 'clientes';
  if (soClientes && !(u.eventosCliente || []).length) { alert('Nenhum evento com bebida do cliente no período.'); return; }
  var previsao0 = u && u.modo === 'previsao';
  if (!u || (!soClientes && !(previsao0 && u.todas.length) && !u.linhas.length && !u.produzir.length)) { alert('Nada a comprar na lista.'); return; }
  var analitico = u.modo === 'analitico';
  var previsao = u.modo === 'previsao';
  var nomeMes = u.rotulo || u.mes;
  var titulo = soClientes ? 'Bebidas do cliente — se o cliente desistir' : previsao ? 'Previsão de Compras — mês a mês' : 'Lista de Compras — ' + (analitico ? 'Analítico' : 'Sintético');
  var logo = new URL('icons/folha-logo-topo.png', location.href).href;
  var valorTotal = u.linhas.reduce(function(s, l) { return s + l.valor; }, 0);

  // Agrupa por categoria, na ordem da tela.
  var grupos = [], porCat = {};
  var agForn = !analitico && _lcAgrupar === 'fornecedor';
  (agForn ? _lcOrdenarGrupo(u.linhas) : u.linhas).forEach(function(l) {
    var g = agForn ? _lcGrupoDe(l) : l.cat;
    if (!porCat[g]) { porCat[g] = []; grupos.push(g); }
    porCat[g].push(l);
  });
  var corpo = '';
  grupos.forEach(function(cat) {
    var itens = porCat[cat];
    corpo += '<tr><td colspan="' + (analitico ? 9 : 7) + '" class="grupo">' + _cuEsc(cat) + ' <span>(' + itens.length + ' ' + (itens.length === 1 ? 'item' : 'itens') + ')</span></td></tr>';
    itens.forEach(function(l) {
      var pm = _lcParaMix(l);
      corpo += '<tr class="item"><td class="ck"></td><td>' + _cuEsc(l.info.nome) + (pm ? '<div style="font-size:9px;font-weight:normal;color:#8a5a00">' + _cuEsc(pm) + '</div>' : '') + '</td>' +
        '<td class="leve">' + _cuEsc(agForn ? l.cat : (_lcFornNome(l) || '—')) + '</td>' + (analitico ? '<td></td><td></td>' : '') +
        '<td class="n leve">' + _cuNum(Math.ceil(_lcNoPer(l) + l.minimo - 1e-9)) + '</td>' +
        '<td class="n leve">' + (l.est != null ? _cuNum(l.est) : '0') + (l.antes > 0.009 ? ' <span style="color:#888">(−' + _cuNum(Math.ceil(l.antes - 1e-9)) + ' antes)</span>' : '') + '</td>' +
        '<td class="n"><b class="falta">' + _lcQtdTxtSimples(l.comprar, l.info.ins) + '</b></td>' +
        '<td class="n leve">' + (l.preco.valor ? fR(l.valor) : '—') + '</td></tr>';
      if (analitico) corpo += _lcLinhasFestasImpressao(l, 1, 3);
    });
  });

  var blocoProd = '';
  if (analitico && u.produzir.length) {
    blocoProd = '<h2>Mix a produzir</h2><div class="nota">Os insumos destes mix já estão somados na lista acima, pela receita do mix.</div>' +
      '<table><thead><tr><th></th><th>Mix</th>' + (analitico ? '<th class="n">Convidados</th><th>Bebidas</th>' : '') + '<th class="n">Precisa</th><th class="n">Estoque</th><th class="n">Produzir</th></tr></thead><tbody>' +
      u.produzir.map(function(l) {
        return '<tr class="item"><td class="ck"></td><td>' + _cuEsc(l.info.nome) + '</td>' + (analitico ? '<td></td><td></td>' : '') + '<td class="n leve">' + _cuNum(Math.ceil(_lcNoPer(l) + l.minimo - 1e-9)) + '</td>' +
          '<td class="n leve">' + (l.est != null ? _cuNum(l.est) : '0') + '</td><td class="n"><b class="falta">Produzir ' + _cuNum(l.produzir) + '</b></td></tr>' +
          (analitico ? _lcLinhasFestasImpressao(l, 0, 2) : '');
      }).join('') + '</tbody></table>';
  }

  var w = window.open('', '_blank');
  if (!w) { alert('O navegador bloqueou a janela de impressão. Libere pop-ups para este site.'); return; }
  w.document.write('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + _cuEsc(titulo + ' — ' + nomeMes) + '</title><style>' +
    (previsao ? '@page{size:A4 landscape;margin:8mm}.prev{font-size:8px;width:auto}.prev td,.prev th{white-space:nowrap}.prev td:first-child{white-space:normal;min-width:110px;max-width:150px}.prev td,.prev th{padding:2px 3px}.prev tr.item td{border-top:1.2px solid #999}.prev .ant{color:#888}.prev .atu{background:#f1ede4;font-weight:bold}' : '@page{size:A4;margin:12mm}') +
    'body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#222;margin:0}' +
    '.topo{display:flex;align-items:center;gap:14px;margin-bottom:10px}.topo img{width:90px}' +
    'h1{font-size:16px;margin:0;color:#2b3b2a}.sub{color:#555;font-size:11px;margin-top:2px}' +
    'h2{font-size:14px;margin:18px 0 2px;color:#2b3b2a}.nota{color:#666;font-size:10px;margin-bottom:6px}' +
    'table{width:100%;border-collapse:collapse}' +
    'th{text-align:left;font-size:10px;color:#555;border-bottom:1.5px solid #333;padding:4px}' +
    'td{padding:4px;border-bottom:1px solid #ddd;vertical-align:top}' +
    '.grupo{background:#e9e4da;font-weight:bold;text-transform:uppercase;font-size:11px;border-bottom:1px solid #999}' +
    '.grupo span{font-weight:normal;text-transform:none;color:#666}' +
    'tr.item td{font-weight:bold}tr.item td.leve{font-weight:normal}' +
    'tr.festa td{color:#555;font-size:10px;border-bottom:1px dotted #ddd;padding-top:2px;padding-bottom:2px}' +
    'tr.festa td:nth-child(2){padding-left:16px}' +
    '.n{text-align:right;white-space:nowrap}.falta{color:#a33}' +
    '.ck{width:14px}tr.item .ck:before{content:"";display:inline-block;width:10px;height:10px;border:1px solid #555}' +
    'tr{page-break-inside:avoid}' +
    '.total td{font-weight:bold;border-top:1.5px solid #333;border-bottom:none}' +
    '.rodape{margin-top:12px;font-size:10px;color:#777;line-height:1.5}' +
    '</style></head><body>' +
    '<div class="topo"><div><h1>' + _cuEsc(titulo) + '</h1>' +
      '<div class="sub">' + _cuEsc(nomeMes) + ' · ' + u.folhas.length + ' festa' + (u.folhas.length === 1 ? '' : 's') +
      ' · ' + u.linhas.length + ' ' + (u.linhas.length === 1 ? 'item' : 'itens') + ' a comprar · impresso em ' + new Date().toLocaleString('pt-BR') + '</div></div></div>' +
    (soClientes ? _lcHtmlEventosCliente(u.eventosCliente, true).replace(/^<h2>[^<]*<\/h2>/, '') + _lcHtmlClientes(u.clientes, _cuOrdemCategorias(), true) : previsao ? _lcHtmlPrevisao(u.todas, u.meses, u.temAntes, true, u.comparativo, u.antesRot) +
      '<div class="rodape">' + (u.comparativo && _lcComparar ? 'Em cinza, o mesmo mês do ano anterior (consumo real lançado; * = pelas folhas; ° = sem dado); ao lado, a previsão (folhas + estimados). Convidados e eventos = contratos fechados. ' : '') + 'Comprar = total do período − estoque de hoje, em caixa fechada. Total estimado: ' + fR(valorTotal) + '</div>' :
    '<table><thead><tr><th></th><th>Item</th><th>' + (agForn ? 'Categoria' : 'Fornecedor') + '</th>' + (analitico ? '<th class="n">Convidados</th><th>Bebidas</th>' : '') + '<th class="n">Precisa</th><th class="n">Estoque</th><th class="n">Comprar</th><th class="n">Valor estimado</th></tr></thead><tbody>' +
      corpo +
      '<tr class="total"><td></td><td>Total estimado</td><td></td>' + (analitico ? '<td></td><td></td>' : '') + '<td></td><td></td><td></td><td class="n">' + fR(valorTotal) + '</td></tr>' +
    '</tbody></table>' + blocoProd) +
    '<script>window.onload=function(){setTimeout(function(){var t=document.querySelector("table.prev");if(t){var a=1040,l=t.scrollWidth;if(l>a)document.body.style.zoom=(a/l).toFixed(3);}window.print()},300)}<\/script></body></html>');
  w.document.close();
  if (typeof timbrarJanela === 'function') timbrarJanela(w);
}
