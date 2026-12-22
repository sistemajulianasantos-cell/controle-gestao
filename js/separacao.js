// ─── SEPARAÇÃO ─────────────────────────────────────────

function initSeparacao() {
  if (!D.separacoes) D.separacoes = [];
  if (!D.sepCalculos) D.sepCalculos = [];
  if (typeof migrarRegrasBaseCalculo === 'function') migrarRegrasBaseCalculo();
  if (typeof migrarInsumosDoKitBase === 'function') migrarInsumosDoKitBase();
  if (typeof sincronizarCategoriasRegras === 'function') sincronizarCategoriasRegras();
  setSepView('lista');
}

function setSepView(v) {
  ['lista','nova','calculos'].forEach(function(x) {
    var el = document.getElementById('sep-view-'+x);
    if (el) el.style.display = x===v ? '' : 'none';
    var btn = document.getElementById('sep-tab-'+x);
    if (btn) btn.classList.toggle('active', x===v);
  });
  if (v==='lista')    rSeparacoes();
  if (v==='nova')     rSepNova();
  if (v==='calculos') rSepCalculos();
}

// Conta itens da folha do MESMO jeito que o Sistema Separação conta ao puxar
// (toda linha cat→nome com quantidade > 0, equipe incluída). Serve pra ela
// bater o número: folha aqui = "N itens" deve casar com o "Itens (N)" da festa
// lá (lá pode ter MAIS se ela adicionou algo à mão, nunca menos se entrou tudo).
function _sepContaItensFolha(s) {
  var n = 0;
  var itens = (s && s.itens) || {};
  Object.keys(itens).forEach(function(cat) {
    Object.keys(itens[cat] || {}).forEach(function(nome) {
      if ((parseFloat(itens[cat][nome]) || 0) > 0) n++;
    });
  });
  return n;
}

// Busca e filtros da lista de folhas (pedido 11-18).
var _sepFiltro = { busca: '', periodo: '', de: '', ate: '', ordem: 'recentes' };

function _sepFiltroNorm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }

function sepSetFiltro(campo, valor) {
  _sepFiltro[campo] = valor;
  rSeparacoes();
}

function sepLimparFiltros() {
  _sepFiltro = { busca: '', periodo: '', de: '', ate: '', ordem: 'recentes' };
  var cont = document.getElementById('sep-lista-body');
  if (cont) cont.innerHTML = '';   // recria a barra com os campos limpos
  rSeparacoes();
}

function _sepBarraFiltrosHtml() {
  var f = _sepFiltro;
  var st = 'font-size:12px;padding:6px 8px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius)';
  var opt = function(v, t, atual) { return '<option value="' + v + '"' + (v === atual ? ' selected' : '') + '>' + t + '</option>'; };
  return '<div id="sep-filtros" style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin:4px 0 12px">' +
    '<div style="flex:1;min-width:220px"><label class="lbl">Buscar</label>' +
      '<input id="sep-f-busca" type="text" value="' + String(f.busca).replace(/"/g, '&quot;') + '" placeholder="Cliente, local ou data (ex.: 21/11)" oninput="sepSetFiltro(\'busca\',this.value)" style="' + st + ';width:100%;box-sizing:border-box"></div>' +
    '<div><label class="lbl">Período</label><select onchange="sepSetFiltro(\'periodo\',this.value)" style="' + st + '">' +
      opt('', 'Todas', f.periodo) + opt('proximas', 'Próximas (hoje em diante)', f.periodo) + opt('passadas', 'Já passaram', f.periodo) + '</select></div>' +
    '<div><label class="lbl">De</label><input type="date" value="' + f.de + '" onchange="sepSetFiltro(\'de\',this.value)" style="' + st + '"></div>' +
    '<div><label class="lbl">Até</label><input type="date" value="' + f.ate + '" onchange="sepSetFiltro(\'ate\',this.value)" style="' + st + '"></div>' +
    '<div><label class="lbl">Ordem</label><select onchange="sepSetFiltro(\'ordem\',this.value)" style="' + st + '">' +
      opt('recentes', 'Data mais distante primeiro', f.ordem) + opt('proximas', 'Data mais próxima primeiro', f.ordem) + opt('nome', 'Nome (A-Z)', f.ordem) + '</select></div>' +
    '<button class="btn-sm" onclick="sepLimparFiltros()" style="background:var(--bg3);height:30px">Limpar filtros</button>' +
  '</div>' +
  '<div id="sep-f-info" style="font-size:11px;color:var(--text3);margin-bottom:8px"></div>' +
  '<div id="sep-lista-itens"></div>';
}

function rSeparacoes() {
  var raiz = document.getElementById('sep-lista-body');
  if (!raiz) return;
  var todas = D.separacoes || [];
  if (!todas.length) {
    raiz.innerHTML = '<div style="text-align:center;color:var(--text3);padding:32px;font-size:13px">Nenhuma folha gerada. Clique em "+ Nova Folha".</div>';
    return;
  }
  // A barra é criada uma vez só — redesenhar a cada letra tirava o foco da busca.
  if (!document.getElementById('sep-filtros')) raiz.innerHTML = _sepBarraFiltrosHtml();
  var cont = document.getElementById('sep-lista-itens');

  var f = _sepFiltro, hoje = _sepHojeStr();
  var palavras = _sepFiltroNorm(f.busca).trim().split(/\s+/).filter(Boolean);
  var lista = todas.filter(function(s) {
    var d = s.data || '';
    if (f.periodo === 'proximas' && d && d < hoje) return false;
    if (f.periodo === 'passadas' && (!d || d >= hoje)) return false;
    if (f.de && (!d || d < f.de)) return false;
    if (f.ate && (!d || d > f.ate)) return false;
    if (palavras.length) {
      var txt = _sepFiltroNorm([s.evento, s.local, s.cliente, d, fd(d)].join(' '));
      if (!palavras.every(function(p) { return txt.indexOf(p) !== -1; })) return false;
    }
    return true;
  });
  lista.sort(function(a, b) {
    if (f.ordem === 'nome') return (a.cliente || a.evento || '').localeCompare(b.cliente || b.evento || '', 'pt-BR');
    if (f.ordem === 'proximas') return (a.data || '9999').localeCompare(b.data || '9999');
    return (b.data || '').localeCompare(a.data || '');
  });

  var info = document.getElementById('sep-f-info');
  var filtrando = f.busca || f.periodo || f.de || f.ate;
  if (info) info.textContent = filtrando ? lista.length + ' de ' + todas.length + ' folha(s)' : todas.length + ' folha(s)';
  if (!lista.length) {
    cont.innerHTML = '<div style="text-align:center;color:var(--text3);padding:24px;font-size:13px">Nenhuma folha com esses filtros.</div>';
    return;
  }
  cont.innerHTML = lista.map(function(s) {
    return '<div class="sec" style="margin-bottom:10px">' +
      '<div class="sec-head" style="display:flex;align-items:center;gap:10px">' +
        '<span class="sec-title">📋 ' + (s.cliente||s.evento||'—') + '</span>' +
        '<span style="color:var(--text3);font-size:12px">' + (fd(s.data)||'') + '</span>' +
        '<span style="color:var(--text3);font-size:11px">' + (s.convidados||'—') + ' convidados</span>' +
        '<div style="margin-left:auto;display:flex;gap:6px">' +
          '<button class="btn-sm" style="background:var(--blue)" onclick="editarSeparacao(\'' + s.id + '\')">✏️ Ver / Editar</button>' +
          '<button class="btn-sm" style="background:var(--purple)" onclick="imprimirSeparacao(\'' + s.id + '\')">🖨️ Separação</button>' +
          '<button class="btn-sm" style="background:var(--purple)" onclick="imprimirFichaTecnica(\'' + s.id + '\')">🖨️ Ficha Técnica</button>' +
          '<button class="btn-sm btn-red" onclick="excluirSeparacao(\'' + s.id + '\')">Excluir</button>' +
        '</div>' +
      '</div>' +
      '<div style="padding:6px 16px;font-size:11px;color:var(--text3)">' + (s.local||'') + ' · Equipe: ' + (s.totalEquipe||'—') + ' · Bartenders: ' + (s.bartenders||'—') + ' · <strong>' + _sepContaItensFolha(s) + ' itens</strong></div>' +
    '</div>';
  }).join('');
}

function _sepHojeStr() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function rSepNova() {
  var cont = document.getElementById('sep-nova-body');
  if (!cont) return;
  // Entrou de novo na tela: edições não salvas da vez anterior não voltam.
  window._sepEditadosMap = {};
  var hoje = _sepHojeStr();
  // Só eventos de hoje em diante (ou sem data) que ainda NÃO têm folha —
  // evento passado não precisa de folha nova, e evento que já tem folha se
  // edita pela aba Folhas (não se cria de novo). Editar sempre funciona:
  // editarSeparacao injeta a opção que não estiver na lista.
  var producoes = (D.producoes||[])
    .filter(function(p){ return !p.data || p.data >= hoje; })
    .filter(function(p){ return !(D.separacoes||[]).some(function(s){ return s.producaoId === p.id; }); })
    .sort(function(a,b){ return (a.data||'').localeCompare(b.data||''); });
  var opts = producoes.map(function(p){
    return '<option value="' + p.id + '">' + (p.cliente||p.nome||p.evento||'—') + ' · ' + (fd(p.data)||'') + '</option>';
  }).join('');
  cont.innerHTML = '<div style="padding:16px">' +
    '<label class="lbl" style="display:block;margin-bottom:6px">Selecionar evento *</label>' +
    '<select id="sep-prod-sel" class="inp" onchange="sepCarregarProducao(this.value)" style="width:100%;max-width:480px">' +
      '<option value="">— Selecione o evento —</option>' + opts +
    '</select>' +
    '<div style="font-size:10px;color:var(--text3);margin-top:4px">Mostra só eventos de hoje em diante que ainda não têm folha. Pra ver ou editar uma folha já criada, use a aba <strong>Folhas</strong>.</div>' +
    '<div id="sep-form-campos" style="display:none;margin-top:16px"></div>' +
  '</div>';
}

// Ver categoriaAtualDoInsumo (js/insumos.js) — resolve a categoria atual do
// Cadastro de Insumos por nome, em vez da guardada na ficha.
function catAtualFichaItem(item) {
  return (typeof categoriaAtualDoInsumo === 'function') ? categoriaAtualDoInsumo(item.nome, item.cat) : item.cat;
}

// Normaliza nome de item pra comparação: sem acento, sem caixa, espaço único.
function _sepNormNome(s) {
  return (s || '').normalize('NFD').replace(/\p{Mn}/gu, '').trim().toUpperCase().replace(/\s+/g, ' ');
}

// Casa dois nomes de item: iguais (ignorando acento/caixa), o mesmo insumo no
// Cadastro (apelido / nome renomeado), ou um nome contido no outro como
// pedaço inteiro (ex: a ficha tem "ESPUMANTE LE BLANC" e o insumo hoje é
// "ESPUMANTE LE BLANC - 660ML"). Usado pra cruzar regra de Cálculo × item de
// ficha sem depender de a categoria — nem o texto exato — baterem.
function _sepMesmoItem(a, b) {
  var A = _sepNormNome(a), B = _sepNormNome(b);
  if (!A || !B) return false;
  if (A === B) return true;   // ignora acento: "LIMÃO DESIDRATADO" == "LIMAO DESIDRATADO"

  var ia = (typeof buscarInsumoPorNome === 'function') ? buscarInsumoPorNome(a) : null;
  var ib = (typeof buscarInsumoPorNome === 'function') ? buscarInsumoPorNome(b) : null;
  if (ia && ib) return ia.id === ib.id;   // ambos conhecidos: decide pelo id

  // No máximo um dos dois é insumo conhecido: aceita se um nome contém o
  // outro inteiro, com fronteira de espaço/traço/parêntese (evita casar
  // "GIN" com tudo — por isso o mínimo de 8 caracteres).
  var curto = A.length <= B.length ? A : B;
  var longo = A.length <= B.length ? B : A;
  if (curto.length >= 8) {
    var p = longo.indexOf(curto);
    if (p !== -1) {
      var antesOk = p === 0 || /[\s\-–—(]/.test(longo.charAt(p - 1));
      var fim = p + curto.length;
      var depoisOk = fim === longo.length || /[\s\-–—)]/.test(longo.charAt(fim));
      if (antesOk && depoisOk) return true;
    }
  }
  return false;
}

// Entrada {count, coqueteis} do itensCardapio pra um nome, em qualquer
// categoria. A categoria da regra e a categoria atual do insumo podem
// divergir — e essa divergência não pode fazer a regra "não achar" o
// coquetel e a quantidade final zerar.
function _sepEntradaCardapio(itensCardapio, nome) {
  var achou = null;
  Object.keys(itensCardapio || {}).forEach(function(c) {
    Object.keys(itensCardapio[c]).forEach(function(n) {
      if (_sepMesmoItem(n, nome)) achou = itensCardapio[c][n];
    });
  });
  return achou;
}

// Acha o insumo de um item da folha por nome — tolerante a acento/caixa e
// apelido (o nome na regra/ficha pode não bater exato com o do Cadastro).
function _sepInsumoDoItem(nome) {
  var ins = (typeof buscarInsumoPorNome === 'function') ? buscarInsumoPorNome(nome) : null;
  if (ins) return ins;
  var k = _sepNormNome(nome);
  if (!k) return null;
  return (D.insumos || []).find(function(i) {
    if (_sepNormNome(i.nome) === k) return true;
    return (i.aliases || []).some(function(a) { return _sepNormNome(a) === k; });
  }) || null;
}

// ── Nome da folha = nome do Cadastro de Insumos (2026-09-30) ────────────────
// A folha montava os nomes a partir das regras/fichas — se alguma guardou
// nome antigo, apelido ou grafia sem acento, saía esse texto (ex.: "ÁGUA
// TÔNICA" em vez do nome cadastrado) e o import no Sistema Separação não
// batia. Agora todo nome que casa com um insumo (nome, acento/caixa ou
// apelido — _sepInsumoDoItem) vira o nome oficial do Cadastro, na tela, ao
// salvar e na impressão. Nome que não casa com nada fica como está.
function _sepNomeCadastro(nome) {
  var ins = _sepInsumoDoItem(nome);
  return (ins && ins.nome) ? ins.nome : nome;
}

// Linhas montadas ({cat: [{item, qtd, coqueteis, doCardapio...}]}): renomeia
// pro nome do Cadastro e junta duas linhas que eram o mesmo insumo.
function _sepCanonizarLinhas(todosItens) {
  if (!todosItens) return;
  Object.keys(todosItens).forEach(function(cat) {
    if (cat === 'EQUIPE') return;
    var porNome = {};
    todosItens[cat] = (todosItens[cat] || []).filter(function(l) {
      if (!l || !l.item) return true;
      l.item = _sepNomeCadastro(l.item);
      var k = _sepNormNome(l.item);
      var ja = porNome[k];
      if (!ja) { porNome[k] = l; return true; }
      // Linha somada de duas origens deixa de ser "só da regra de equipe".
      if (!ja.regraId && !(ja.qtd > 0) && l.regraId) ja.regraId = l.regraId;
      else if (l.regraId || l.qtd > 0) ja.regraId = null;
      ja.qtd = (ja.qtd || 0) + (l.qtd || 0);
      (l.coqueteis || []).forEach(function(c) { if (!ja.coqueteis) ja.coqueteis = []; if (ja.coqueteis.indexOf(c) === -1) ja.coqueteis.push(c); });
      if (l.doCardapio) ja.doCardapio = true;
      return false;
    });
  });
}

// Aviso na linha cujo nome não casa com nenhum insumo — é o que ainda daria
// divergência no import do Sistema Separação (corrigir o nome na regra/ficha
// ou cadastrar o insumo).
function _sepBadgeSemCadastro(nome) {
  if (_sepInsumoDoItem(nome)) return '';
  return ' <span title="Esse nome não bate com nenhum insumo do Cadastro de Insumos — vai divergir no import do Sistema Separação. Corrija o nome na regra/ficha ou cadastre o insumo." ' +
    'style="font-size:9px;font-weight:700;color:var(--amber);border:1px solid var(--amber);border-radius:3px;padding:0 4px;margin-left:4px">fora do Cadastro</span>';
}

// Folha salva ({cat: {nome: qtd}}): mesma coisa, devolve um objeto novo.
function _sepCanonizarItensObj(itens) {
  var out = {};
  Object.keys(itens || {}).forEach(function(cat) {
    out[cat] = {};
    Object.keys(itens[cat] || {}).forEach(function(nome) {
      var n = cat === 'EQUIPE' ? nome : _sepNomeCadastro(nome);
      var v = itens[cat][nome];
      out[cat][n] = (typeof v === 'number' && typeof out[cat][n] === 'number') ? out[cat][n] + v : v;
    });
  });
  return out;
}

// Tamanho da caixa/fardo de um item — a "Qtd por embalagem (caixa/fardo)" do
// Cadastro de Insumos. > 1 = sai em caixa fechada; 0/1 = sai avulso.
function _sepTamCaixa(nome) {
  var insumo = _sepInsumoDoItem(nome);
  var m = insumo ? (parseFloat(insumo.tamanhoEmbalagem) || 0) : 0;
  return m > 1 ? m : 0;
}

// Arredonda uma quantidade pro múltiplo MAIS PRÓXIMO do tamanho da caixa
// (mínimo 1 caixa se precisa de alguma unidade). Sem caixa, devolve igual.
function _sepArredondaCaixa(nome, qtd) {
  var m = _sepTamCaixa(nome);
  if (!m || !(qtd > 0)) return qtd;
  return Math.max(m, Math.round(qtd / m) * m);
}

// Aplica o arredondamento por caixa em todos os itens já montados. Não mexe
// em EQUIPE nem em item travado (acessório que segue outro).
function _sepArredondarPorCaixa(todosItens) {
  if (!todosItens) return;
  Object.keys(todosItens).forEach(function(cat) {
    if (cat === 'EQUIPE') return;
    (todosItens[cat] || []).forEach(function(it) {
      if (it.travado) return;
      var m = _sepTamCaixa(it.item);
      if (m && it.qtd > 0) {
        it.qtd = _sepArredondaCaixa(it.item, it.qtd);
        it.multCaixa = m;
      }
    });
  });
}

// Troca a IDENTIDADE de uma linha já calculada (de → para), preservando
// tudo que já foi calculado (qtd, coquetéis, badges). Se já existe uma linha
// com o nome novo (outro coquetel deste evento já usa essa marca), soma nela
// em vez de duplicar.
function _sepRenomeiaLinha(todosItens, de, para) {
  if (!todosItens || !de || !para || _sepNormNome(de) === _sepNormNome(para)) return;
  var origem = _sepLinhaMontada(todosItens, de);
  if (!origem) return;
  var destino = _sepLinhaMontada(todosItens, para);
  if (destino && destino !== origem) {
    if (origem.regraId || origem.qtd > 0) destino.regraId = null;
    destino.qtd = (destino.qtd || 0) + (origem.qtd || 0);
    (origem.coqueteis || []).forEach(function(c) { if (destino.coqueteis.indexOf(c) === -1) destino.coqueteis.push(c); });
    if (origem.doCardapio) destino.doCardapio = true;
    Object.keys(todosItens).forEach(function(c) {
      todosItens[c] = (todosItens[c] || []).filter(function(x) { return x !== origem; });
    });
  } else {
    origem.item = para;
  }
}

// Aplica as trocas de bebida/destilado do evento (window._sepBebidasOverrideMap)
// nas linhas já calculadas. Roda por último — a quantidade vem da regra do
// item original, só o rótulo muda pro item escolhido no evento.
function _sepAplicarBebidasOverride(todosItens, bebOv) {
  if (!todosItens || !bebOv) return;
  // A linha de um item é única pra festa toda, mas cada coquetel pode trocar o
  // item original por uma marca diferente (ex: Aurora e Fitzgerald usam gin;
  // uma troca por vodka e a outra por outro gin). Agrupa as trocas pelo item
  // original: a linha original fica com quem NÃO trocou; se todos trocaram, ela
  // vira a linha da primeira troca (mantém a quantidade calculada). As demais
  // marcas ganham linha própria com quantidade 0, pra ela preencher à mão —
  // antes só a primeira troca aparecia e as outras sumiam da folha.
  var grupos = {};
  Object.keys(bebOv).forEach(function(k) {
    var novo = bebOv[k];
    if (!novo) return;
    var i = k.indexOf('|');
    var ficha = (D.fichas || []).find(function(f) { return f.id === k.slice(0, i); });
    var o = k.slice(i + 1);
    if (!ficha || _sepNormNome(o) === _sepNormNome(novo)) return;
    if (!grupos[o]) grupos[o] = [];
    grupos[o].push({ nome: ficha.nome, novo: novo });
  });
  Object.keys(grupos).forEach(function(o) {
    var origem = _sepLinhaMontada(todosItens, o);
    if (!origem) return;
    var trocas = grupos[o];
    var catOrigem = Object.keys(todosItens).filter(function(c) { return (todosItens[c] || []).indexOf(origem) !== -1; })[0];
    var nomesTroca = trocas.map(function(t) { return t.nome; });
    origem.coqueteis = (origem.coqueteis || []).filter(function(c) { return nomesTroca.indexOf(c) === -1; });
    var pendentes = trocas.slice();
    if (!origem.coqueteis.length) {
      // Ninguém mais usa o original: a linha dele é reaproveitada pra 1ª troca.
      var primeira = pendentes.shift();
      var destino = _sepLinhaMontada(todosItens, primeira.novo);
      if (destino && destino !== origem) {
        destino.qtd = (destino.qtd || 0) + (origem.qtd || 0);
        if (destino.coqueteis.indexOf(primeira.nome) === -1) destino.coqueteis.push(primeira.nome);
        destino.doCardapio = true;
        todosItens[catOrigem] = todosItens[catOrigem].filter(function(x) { return x !== origem; });
      } else {
        origem.item = primeira.novo;
        origem.coqueteis = [primeira.nome];
      }
    }
    pendentes.forEach(function(t) {
      var linha = _sepLinhaMontada(todosItens, t.novo);
      if (linha) {
        if (linha.coqueteis.indexOf(t.nome) === -1) linha.coqueteis.push(t.nome);
        linha.doCardapio = true;
        return;
      }
      todosItens[catOrigem].push({
        item: t.novo, qtd: 0, doCardapio: true, coqueteis: [t.nome],
        soSeCardapio: false, obs: '', semFicha: false
      });
    });
  });
}

// Linha já montada em todosItens pra um nome, em qualquer categoria.
function _sepLinhaMontada(todosItens, nome) {
  var achou = null;
  Object.keys(todosItens || {}).forEach(function(c) {
    (todosItens[c] || []).forEach(function(x) {
      if (_sepMesmoItem(x.item, nome)) achou = x;
    });
  });
  return achou;
}

// Célula de quantidade de um item na folha. Item normal = input editável.
// Item travado (acessório de uma associação) = valor só-leitura que segue o
// principal, com um input escondido pra ser salvo por salvarSeparacao().
// `valor` chega SEMPRE em unidade solta. Item de caixa fechada é editado em
// CAIXAS (com data-cxsize pra o salvarSeparacao converter de volta pra un).
function _sepQtdCell(it, catAttr, itemAttr, valor, corTexto) {
  if (it.travado) {
    return '<div style="text-align:right" data-assoc-principal="' + (it.associadoA || '').replace(/"/g, '') + '" ' +
      'data-assoc-quantos="' + (it.assocQuantos || 1) + '" data-assoc-acada="' + (it.assocACada || 1) + '" data-assoc-min="' + (it.assocMin || 0) + '">' +
      '<span class="assoc-val" style="font-family:var(--mono);font-size:12px;font-weight:600;color:' + (corTexto || 'var(--text)') + '">' + valor + '</span>' +
      '<input type="hidden" data-item="' + itemAttr + '" data-cat="' + catAttr + '" value="' + valor + '">' +
    '</div>';
  }
  var m = _sepTamCaixa(it.item);
  var emCaixa = m > 1;
  var valMostrado = emCaixa ? _sepUnParaCaixa(valor, m) : valor;
  return '<input type="number" value="' + valMostrado + '" min="0" step="1" data-item="' + itemAttr + '" data-cat="' + catAttr + '"' +
    (it.regraId ? ' data-regra="' + String(it.regraId).replace(/"/g, '') + '"' : '') +
    (emCaixa ? ' data-cxsize="' + m + '" title="Em caixas (cada caixa = ' + m + ' un)"' : '') +
    ' style="font-size:12px;font-weight:600;padding:4px 8px;border-radius:4px;border:1px solid var(--border2);background:var(--bg);color:' + (corTexto || 'var(--text)') + ';text-align:center;font-family:var(--mono)">';
}

function _sepBadgeAssoc(it) {
  return it.associadoA
    ? '<span style="font-size:9px;background:var(--bg4);color:var(--text3);border:1px solid var(--border2);padding:1px 6px;border-radius:10px;margin-left:6px">segue ' + it.associadoA + '</span>'
    : '';
}

// Badge com o tamanho da caixa do item (Cadastro de Insumos → "Qtd por
// embalagem"). Aparece em TODO item que sai em caixa fechada, tenha ou não
// quantidade calculada neste evento.
function _sepBadgeCaixa(it) {
  var m = it.multCaixa || _sepTamCaixa(it.item);
  return m > 1
    ? '<span style="font-size:9px;background:var(--bg4);color:var(--text3);border:1px solid var(--border2);padding:1px 6px;border-radius:10px;margin-left:6px" title="Sai em caixa fechada de ' + m + ' un">cx ' + m + '</span>'
    : '';
}

// Converte unidade solta -> nº de caixas pra MOSTRAR/EDITAR no campo. Item de
// caixa fechada é preenchido em CAIXAS na folha (pedido da Juliana: "a
// quantidade de cx que vamos levar"). Mantém decimal só se não fechar caixa.
function _sepUnParaCaixa(un, m) {
  var q = parseFloat(un) || 0;
  if (!(m > 1) || q <= 0) return q;
  var cx = q / m;
  return Number.isInteger(cx) ? cx : Math.round(cx * 100) / 100;
}

// Leitura auxiliar em unidade solta ("= 45 un") ao lado do campo em caixas.
// Recebe a quantidade em UNIDADE SOLTA. Vazio pra item que não é de caixa.
function _sepUnReadoutSpan(nome, qtdUn) {
  var m = _sepTamCaixa(nome);
  if (!(m > 1)) return '';
  var q = parseFloat(qtdUn) || 0;
  return '<span class="sep-cxconv" data-cxsize="' + m + '" ' +
    'style="font-size:10px;color:var(--text3);margin-left:6px">' + (q > 0 ? '= ' + Math.round(q) + ' un' : '') + '</span>';
}

// Atualiza a leitura "= N un" ao vivo quando ela digita caixas no campo.
function _sepSyncConvCaixa(inp) {
  var grid = inp.closest && inp.closest('[style*="grid-template-columns"]');
  if (!grid) return;
  var span = grid.querySelector('.sep-cxconv');
  if (!span) return;
  var size = parseFloat(inp.dataset.cxsize) || parseFloat(span.dataset.cxsize) || 0;
  var cx = parseFloat(inp.value) || 0;
  span.textContent = (size > 1 && cx > 0) ? ('= ' + Math.round(cx * size) + ' un') : '';
}

// Recalcula, ao vivo, os acessórios quando a quantidade do principal muda na
// tela (a Juliana pediu que o acessório acompanhe na hora). Roda 2x pra
// cobrir uma associação que aponte pra outro acessório.
function _sepRecalcAssociacoes() {
  var wrap = document.getElementById('sep-form-campos');
  if (!wrap) return;
  function valorDoItem(nome) {
    var alvo = (nome || '').toUpperCase();
    var achou = null;
    wrap.querySelectorAll('[data-item]').forEach(function(el) {
      if ((el.dataset.item || '').toUpperCase() === alvo) {
        var v = parseFloat(el.value != null ? el.value : el.textContent) || 0;
        var size = parseFloat(el.dataset.cxsize) || 0;
        achou = size > 1 ? v * size : v; // associação sempre calcula em unidade solta
      }
    });
    return achou;
  }
  for (var passo = 0; passo < 2; passo++) {
    wrap.querySelectorAll('[data-assoc-principal]').forEach(function(box) {
      var quantos = parseFloat(box.dataset.assocQuantos) || 1;
      var aCada = parseFloat(box.dataset.assocAcada) || 1;
      var min = parseFloat(box.dataset.assocMin) || 0;
      var qp = valorDoItem(box.dataset.assocPrincipal);
      var qtd = Math.max(min, qp == null ? 0 : Math.ceil(qp * quantos / aCada));
      var span = box.querySelector('.assoc-val');
      var hidden = box.querySelector('input[type="hidden"]');
      if (span) span.textContent = qtd;
      if (hidden) hidden.value = qtd;
    });
  }
}

function sepCarregarProducao(prodId) {
  if (!prodId) return;
  var p = (D.producoes||[]).find(function(x){return x.id===prodId;});
  if (!p) return;

  var conv = parseInt(p.convidados)||0;
  var equipe = p.equipe||[];
  var bartenders = equipe.filter(function(e){return (e.cargo||'').toLowerCase().includes('bartender');})
    .reduce(function(s,e){return s+(parseInt(e.qtd)||0);},0) || Math.max(1,Math.ceil(conv/30));
  var equipeTotal = equipe.reduce(function(s,e){return s+(parseInt(e.qtd)||0);},0) || bartenders;
  var cargoCounts = equipe.length ? _sepCargoCounts(equipe) : null;

  // Se já existe uma folha gerada pra este evento, editar reabre essa mesma
  // tela (não uma tela separada só de leitura). A FOLHA GERADA É A FONTE DA
  // VERDADE: toda quantidade já salva tem prioridade sobre o cálculo — mudar
  // Cálculos, Cadastro de Insumos ou tamanho de embalagem DEPOIS não altera
  // o que já foi salvo. Só item que nunca esteve na folha entra calculado.
  var sepExistente = (D.separacoes||[]).find(function(s){return s.producaoId===prodId;});

  // Índice das quantidades salvas por nome de item normalizado — usado como
  // fallback quando a categoria do insumo mudou no Cadastro depois de a
  // folha ter sido gerada (aí o par cat+item não bate mais, mas o nome sim).
  var _sepSalvoPorNome = {};
  if (sepExistente && sepExistente.itens) {
    Object.keys(sepExistente.itens).forEach(function(c) {
      if (c === 'EQUIPE') return;
      Object.keys(sepExistente.itens[c]).forEach(function(n) {
        var v = sepExistente.itens[c][n];
        // Chave = nome do Cadastro: folha salva antes da correção de nomes
        // (nome antigo/apelido) continua achando a quantidade na linha que
        // agora aparece com o nome do Cadastro, e vice-versa.
        if (v != null) _sepSalvoPorNome[_sepNormNome(_sepNomeCadastro(n))] = v;
      });
    });
  }
  function qtdSalva(cat, item) {
    if (!sepExistente) return null;
    if (sepExistente.itens && sepExistente.itens[cat] && sepExistente.itens[cat][item] != null) {
      return sepExistente.itens[cat][item];
    }
    if (cat !== 'EQUIPE') {
      var byName = _sepSalvoPorNome[_sepNormNome(_sepNomeCadastro(item))];
      if (byName != null) return byName;
    }
    return null;
  }
  function fornecedorSalvo(cat, item) {
    var fornCanon = sepExistente && sepExistente.fornecedores ? _sepCanonizarItensObj(sepExistente.fornecedores) : null;
    if (fornCanon && fornCanon[cat] && fornCanon[cat][_sepNomeCadastro(item)] != null) {
      return fornCanon[cat][_sepNomeCadastro(item)];
    }
    if (sepExistente && sepExistente.fornecedores && sepExistente.fornecedores[cat] && sepExistente.fornecedores[cat][item] != null) {
      return sepExistente.fornecedores[cat][item];
    }
    return '';
  }

  // Coquetéis deste evento: ela escolhe direto da lista de Fichas cadastradas
  // — não tenta mais adivinhar a partir do texto do cardápio (nome parecido
  // gerava falso positivo, como "Mix Frutas Vermelhas" entrando num evento
  // que não usa nenhum coquetel com esse ingrediente). Seleção fica em
  // memória (window._sepCoqueteisMap) até "Gerar Folha", quando é salva na
  // separação; reabrir uma separação já gerada recupera a seleção anterior.
  if (!window._sepCoqueteisMap) window._sepCoqueteisMap = {};
  // Coquetéis do contrato/orçamento: folha nova (ou sem coquetel salvo) já
  // abre com eles marcados — ela só confere e ajusta.
  var _coqContrato = _sepCoqueteisDoContrato(p);
  if (!window._sepCoqueteisMap[prodId]) {
    var _salvos = (sepExistente && sepExistente.coqueteisIds) ? sepExistente.coqueteisIds.slice() : [];
    if (!sepExistente && _coqContrato) _salvos = _coqContrato.ids.slice();
    window._sepCoqueteisMap[prodId] = _salvos;
  }
  var coqueteisSelecionadosIds = window._sepCoqueteisMap[prodId];
  var coqueteisCardapio = coqueteisSelecionadosIds
    .map(function(fid){ return (D.fichas||[]).find(function(f){return f.id===fid;}); })
    .filter(Boolean)
    .map(function(ficha){ return { nome: ficha.nome, ficha: ficha }; });

  // Bebidas/destilados da ficha trocados só pra este evento (cliente pediu
  // outra marca) — mesmo padrão do override de copo, mas por par
  // ficha+ingrediente (uma ficha pode ter mais de uma bebida alcoólica). A
  // troca é aplicada DEPOIS de calcular tudo (_sepAplicarBebidasOverride,
  // mais abaixo) — assim a quantidade calculada pro item original (regra de
  // proporção etc.) é preservada, só a identidade/rótulo da linha muda.
  // itensEfetivos (nome já trocado) serve só pra exibição por coquetel
  // (SEÇÃO 1), pra mostrar/consultar a linha pelo nome que já foi trocado.
  if (!window._sepBebidasOverrideMap) window._sepBebidasOverrideMap = {};
  if (!window._sepBebidasOverrideMap[prodId]) {
    window._sepBebidasOverrideMap[prodId] = Object.assign({}, (sepExistente && sepExistente.bebidasOverride) || {});
  }
  var _bebOv = window._sepBebidasOverrideMap[prodId];
  // O copo trocado por evento ("Copos da Ficha Técnica") entra no mesmo
  // mecanismo de troca: o copo da ficha é um item dela (categoria COPOS E
  // TAÇAS), então a linha dele em Conferência passa a ter o nome do copo
  // escolhido, pra ela colocar a quantidade nele.
  if (!window._sepCoposOverrideMap) window._sepCoposOverrideMap = {};
  if (!window._sepCoposOverrideMap[prodId]) {
    window._sepCoposOverrideMap[prodId] = Object.assign({}, (sepExistente && sepExistente.coposOverride) || {});
  }
  var _copoOv = window._sepCoposOverrideMap[prodId];
  var _trocasItens = Object.assign({}, _bebOv);
  coqueteisCardapio.forEach(function(coq) {
    var copoNovo = _copoOv[coq.ficha.id];
    var copoPadrao = (typeof nomeCopoDaFicha === 'function') ? nomeCopoDaFicha(coq.ficha) : (coq.ficha.copo || '');
    if (copoNovo && copoPadrao) _trocasItens[coq.ficha.id + '|' + _sepNormNome(copoPadrao)] = copoNovo;
  });
  coqueteisCardapio.forEach(function(coq) {
    coq.itensEfetivos = (coq.ficha.itens || []).map(function(item) {
      var novoNome = _trocasItens[coq.ficha.id + '|' + _sepNormNome(item.nome)];
      return novoNome ? Object.assign({}, item, { nome: novoNome }) : item;
    });
  });

  // Monta itensCardapio (cat -> item -> {count, coqueteis}) direto das
  // fichas selecionadas, sem depender de casamento de texto. Usa o nome
  // ORIGINAL (não o trocado) — a troca de bebida entra só depois de tudo
  // calculado, pra herdar a quantidade da regra do item original.
  var itensCardapio = {};
  coqueteisCardapio.forEach(function(coq) {
    var vistos = new Set();
    (coq.ficha.itens||[]).forEach(function(item) {
      var cat = catAtualFichaItem(item);
      var key = cat + '|' + item.nome;
      if (vistos.has(key)) return;
      vistos.add(key);
      if (!itensCardapio[cat]) itensCardapio[cat] = {};
      if (!itensCardapio[cat][item.nome]) itensCardapio[cat][item.nome] = { count: 0, coqueteis: [] };
      itensCardapio[cat][item.nome].count++;
      if (itensCardapio[cat][item.nome].coqueteis.indexOf(coq.ficha.nome) === -1) {
        itensCardapio[cat][item.nome].coqueteis.push(coq.ficha.nome);
      }
    });
  });

  var regras = getRegrasItens();
  var cont = document.getElementById('sep-form-campos');
  if (!cont) return;
  cont.style.display = '';

  // Classificar categorias por seção
  var CATS_KIT_BASE = ['MATERIAL','DESCARTÁVEIS','ESPECIARIAS','KIT BARTENDER'];
  var CATS_CONFERENCIA = ['BEBIDAS ALCOÓLICAS','BEBIDAS SEM ÁLCOOL','GELO','COPOS E TAÇAS','PRODUÇÃO','XAROPES'];

  // Calcular todos os itens
  var todosItens = {}; // cat -> [item]
  regras.forEach(function(r) {
    // Itens opcionais não entram sozinhos — só quando ela marca, na seção
    // "Opcionais" abaixo, que o cliente incluiu neste evento.
    if (r.opcional) return;
    // "Segue outro item": a linha é criada só por aplicarAssociacoesSeparacao,
    // e só quando o item principal está de fato no evento. Sem esse return, o
    // acessório caía direto no Kit Base com a quantidade mínima, mesmo sem o
    // principal (ex: bico da angostura aparecendo sem nenhum coquetel usar
    // angostura).
    if (r.base === 'associado') return;
    // Casa por nome em qualquer categoria: antes exigia que r.cat fosse
    // idêntico à categoria atual do insumo na ficha — quando divergiam, a
    // regra "não via" o coquetel, e (com "só c/ coquetel") a quantidade
    // final vinha 0 mesmo com o coquetel na folha (ex: 12 Beefeater/100
    // convidados retornando 0).
    var entradaCardapio = _sepEntradaCardapio(itensCardapio, r.item);
    var itensDoCardapio = !!entradaCardapio;
    var coquetelDoItem = entradaCardapio ? entradaCardapio.coqueteis : [];
    // "Só se cardápio" precisa valer de verdade: antes, um item com mínimo >
    // 0 aparecia sempre (com aviso ⚠️), mesmo sem estar em nenhum coquetel
    // do cardápio deste evento — ex: Mix Frutas Vermelhas somando quantidade
    // num evento que não usa nenhum coquetel com esse ingrediente (08-26).
    if (r.soSeCardapio && !itensDoCardapio) return;
    if (!todosItens[r.cat]) todosItens[r.cat] = [];
    var qtd = calcQtdItem(r, conv, bartenders, equipeTotal, cargoCounts, { semArredondarEmbalagem: true });
    var baseEf = _regraBaseEfetiva(r).base;
    todosItens[r.cat].push({
      item: r.item, qtd: qtd,
      // Regra por equipe/cargo: a linha acompanha ao vivo a EQUIPE da folha
      // (_sepRecalcPorEquipe) quando ela muda a quantidade de pessoas.
      regraId: (baseEf === 'equipe' || baseEf === 'cargo') ? r.id : null,
      calcInfo: _sepExplicaRegra(r, conv, equipe, bartenders, equipeTotal, cargoCounts),
      doCardapio: !!itensDoCardapio,
      coqueteis: coquetelDoItem || [],
      soSeCardapio: r.soSeCardapio, obs: r.obs||'',
      semFicha: false
    });
  });

  // Garante uma linha agregada única por item de ficha, mesmo sem regra de
  // proporção nem entrada em Cálculos (ex: Mix Penicillin, exclusivo de um
  // coquetel). Sem isso, um item usado por dois coquetéis (ex: Pink Mandarim
  // e Gin Tônica no mesmo copo, ou dois coquetéis com Gin) apareceria como
  // campo editável separado em cada um, e a soma dava quantidade maior do
  // que ela realmente precisa levar pra festa toda (pedido 08-26). Precisa
  // rodar ANTES do merge de Cálculos abaixo, pra esse merge só atualizar
  // item que já está de fato associado a um coquetel deste evento.
  coqueteisCardapio.forEach(function(coq) {
    (coq.ficha.itens||[]).forEach(function(item) {
      // Procura a linha já montada pelo NOME (em qualquer categoria) — assim
      // a linha da regra de Cálculo, mesmo numa categoria diferente da que o
      // insumo tem hoje, recebe o coquetel e mantém a quantidade calculada,
      // em vez de nascer uma segunda linha zerada.
      var existente = _sepLinhaMontada(todosItens, item.nome);
      if (existente) {
        if (existente.coqueteis.indexOf(coq.nome) === -1) existente.coqueteis.push(coq.nome);
        existente.doCardapio = true;
      } else {
        var cat = catAtualFichaItem(item);
        if (!todosItens[cat]) todosItens[cat] = [];
        todosItens[cat].push({
          item: item.nome, qtd: 0,
          doCardapio: true,
          coqueteis: [coq.nome],
          soSeCardapio: false, obs: '',
          semFicha: false
        });
      }
    });
  });

  // Acessórios com base "Segue outro item" — roda por último, quando a
  // quantidade dos itens principais já está resolvida.
  if (typeof aplicarAssociacoesSeparacao === 'function') aplicarAssociacoesSeparacao(todosItens);

  // Itens que saem em caixa fechada — arredonda pro múltiplo mais próximo
  // (Cadastro de Insumos → "Qtd por embalagem"). Só na folha NOVA: numa
  // folha já gerada, mudar o tamanho da embalagem no Cadastro depois não
  // pode alterar (nem re-arredondar) a quantidade que já foi salva.
  if (!sepExistente) _sepArredondarPorCaixa(todosItens);

  // Troca de bebida/destilado por evento — aplicada por último: a linha já
  // tem a quantidade calculada (pela regra do item ORIGINAL), aqui só muda
  // a identidade/rótulo dela pro item escolhido no evento.
  _sepAplicarBebidasOverride(todosItens, _trocasItens);

  // Nome de cada linha = nome do Cadastro de Insumos (junta duplicata)
  _sepCanonizarLinhas(todosItens);

  var equipeHtml = equipe.length
    ? equipe.map(function(e){return '<span style="margin-right:10px">'+e.qtd+' '+e.cargo+'</span>';}).join('')
    : (p.equipeTexto||'—');

  // ── Cabeçalho do evento
  var html = '<div style="background:var(--bg3);border-radius:var(--radius);padding:10px 14px;margin-bottom:14px;border:1px solid var(--border);font-size:12px">' +
    '<strong>' + (p.cliente||p.nome||p.evento||'—') + '</strong> · ' + (fd(p.data)||'—') + ' · ' + (p.hrInicio||'—') + '–' + (p.hrFim||'—') + '<br>' +
    '<span style="color:var(--text3)">' + conv + ' convidados · ' + (p.local||'—') + '</span><br>' +
    '<span style="color:var(--text3)">Equipe: ' + equipeHtml + '</span>' +
  '</div>';

  if (sepExistente) {
    html += '<div style="background:var(--bg3);border:1px solid var(--border2);border-left:3px solid var(--blue-dim);border-radius:var(--radius);padding:8px 12px;margin-bottom:14px;font-size:11px;color:var(--text3)">' +
      'Folha já gerada. As quantidades são as que ficaram salvas — mudança posterior em Cálculos, Cadastro de Insumos ou embalagem não altera elas. Ajuste à mão o que precisar e clique em <strong>Gerar Folha</strong> pra salvar.' +
    '</div>';
  }

  html += '<div style="display:grid;gap:16px">';

  // ══════════════════════════════════════════════════════
  // SELEÇÃO DE COQUETÉIS — ela escolhe, não é automático
  // ══════════════════════════════════════════════════════
  var fichasOrdenadas = (D.fichas||[]).slice().sort(function(a,b){return a.nome.localeCompare(b.nome,'pt-BR');});
  html += '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius-lg);overflow:hidden">' +
    '<div style="padding:10px 14px;background:var(--bg3);border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
      '<span style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.8px">Coquetéis deste evento</span>' +
      '<span style="font-size:11px;color:var(--text3)">Marque os coquetéis do cardápio — a separação calcula só a partir do que estiver marcado aqui</span>' +
      '<a href="#" onclick="irParaCadastroFicha();return false" style="font-size:11px;color:var(--blue);margin-left:auto;white-space:nowrap">+ Cadastrar nova ficha</a>' +
    '</div>' +
    '<div style="padding:10px 14px">' +
      (_coqContrato ? (function() {
        var faltamMarcar = _coqContrato.ids.filter(function(id) { return coqueteisSelecionadosIds.indexOf(id) === -1; }).length;
        return '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:11px;color:var(--text3);margin-bottom:8px">' +
          '<span>Do ' + _coqContrato.origem + ': ' + _coqContrato.ids.length + ' coquetel(is)' +
            (faltamMarcar ? ' — ' + faltamMarcar + ' ainda não marcado(s)' : ' — todos marcados') + '</span>' +
          (faltamMarcar ? '<button class="btn-sm" onclick="sepPuxarCoqueteisContrato(\'' + prodId + '\')" style="background:var(--blue-solid);color:#fff">Puxar do contrato</button>' : '') +
          (_coqContrato.faltando.length ? '<span style="color:var(--red,#c0392b);width:100%">Sem ficha com esse nome (marque à mão): ' + _coqContrato.faltando.join(', ') + '</span>' : '') +
        '</div>';
      })() : '') +
      '<input class="inp" id="sep-coq-busca" type="text" placeholder="Digite o nome do coquetel para buscar..." oninput="filtrarCoqueteisSeparacao(this.value)" style="width:100%;max-width:280px;margin-bottom:10px">' +
      '<div id="sep-coq-lista" style="display:flex;flex-wrap:wrap;gap:6px">' +
        (fichasOrdenadas.length ? fichasOrdenadas.map(function(f) {
          var marcado = coqueteisSelecionadosIds.indexOf(f.id) !== -1;
          return '<label class="sep-coq-item" data-busca="' + f.nome.toLowerCase() + '" data-marcado="' + (marcado?'1':'0') + '" style="display:' + (marcado?'flex':'none') + ';align-items:center;gap:5px;font-size:11px;cursor:pointer;background:' + (marcado?'var(--green-bg)':'var(--bg3)') + ';padding:4px 10px;border-radius:var(--radius);border:1px solid ' + (marcado?'var(--green-dim)':'var(--border)') + '">' +
            '<input type="checkbox" ' + (marcado?'checked':'') + ' data-fichaid="' + f.id + '" data-prodid="' + prodId + '" onchange="sepToggleCoquetel(this.dataset.prodid,this.dataset.fichaid,this.checked)"> ' + f.nome + '</label>';
        }).join('') : '<span style="font-size:11px;color:var(--text3)">Nenhuma ficha cadastrada ainda.</span>') +
        '<span id="sep-coq-vazio" style="font-size:11px;color:var(--text3)">' + (coqueteisSelecionadosIds.length ? 'Digite acima para adicionar mais coquetéis.' : 'Nenhum coquetel marcado ainda — digite acima para buscar.') + '</span>' +
      '</div>' +
    '</div>' +
  '</div>';

  // ── Copos da Ficha Técnica (troca por evento) ──────────────────────────
  // Seleção fica em window._sepCoposOverrideMap[prodId] até "Gerar Folha"
  // (mesmo padrão dos coquetéis) pra não perder a troca a cada re-render.
  if (!window._sepCoposOverrideMap) window._sepCoposOverrideMap = {};
  if (!window._sepCoposOverrideMap[prodId]) {
    window._sepCoposOverrideMap[prodId] = Object.assign({}, (sepExistente && sepExistente.coposOverride) || {});
  }
  if (coqueteisCardapio.length) {
    var _coposLib = (typeof getCopos === 'function') ? getCopos().slice().sort(function(a,b){return (a.nome||'').localeCompare(b.nome||'');}) : [];
    var _ovSalvo = window._sepCoposOverrideMap[prodId];
    html += '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius-lg);overflow:hidden">' +
      '<div style="padding:10px 14px;background:var(--bg3);border-bottom:1px solid var(--border)">' +
        '<span style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.8px">Copos da Ficha Técnica</span>' +
        '<span style="font-size:11px;color:var(--text3);margin-left:8px">Vem o copo padrão de cada ficha — troque aqui se este evento usa outro. Vale só pra este evento.</span>' +
      '</div>' +
      '<div style="padding:8px 14px;display:grid;gap:6px">' +
      coqueteisCardapio.map(function(coq){
        var fid = coq.ficha.id;
        // Override guarda o NOME do copo (insumo COPOS E TAÇAS), não mais id.
        var atualNome = _ovSalvo[fid] || '';
        var padraoNome = (typeof nomeCopoDaFicha === 'function') ? nomeCopoDaFicha(coq.ficha) : (coq.ficha.copo || '');
        return '<div style="display:grid;grid-template-columns:1fr 220px;gap:8px;align-items:center">' +
          '<span style="font-size:12px;color:var(--text)">' + coq.ficha.nome + (padraoNome ? ' <span style="font-size:10px;color:var(--text3)">(padrão: ' + padraoNome + ')</span>' : '') + '</span>' +
          '<select data-copo-override="' + fid + '" onchange="sepSetCopoOverride(\'' + prodId + '\',\'' + fid + '\',this.value)" style="font-size:11px;padding:4px 6px;border-radius:4px;border:1px solid var(--border2);background:var(--bg);color:var(--text)">' +
            '<option value="">— copo padrão da ficha —</option>' +
            _coposLib.map(function(c){ var n = (c.nome||'').replace(/"/g,'&quot;'); return '<option value="' + n + '"' + (atualNome===c.nome?' selected':'') + '>' + c.nome + '</option>'; }).join('') +
          '</select>' +
        '</div>';
      }).join('') +
      '</div>' +
    '</div>';
  }

  // ── Bebidas da Ficha Técnica (troca de destilado por evento) ───────────
  // Mesmo padrão dos copos, mas por par ficha+ingrediente — uma ficha pode
  // ter mais de uma bebida alcoólica (ex: Negroni: gin + campari + vermute).
  var _linhasBebidas = [];
  coqueteisCardapio.forEach(function(coq) {
    (coq.ficha.itens || []).forEach(function(item) {
      if (_sepNormNome(catAtualFichaItem(item)) !== _sepNormNome('BEBIDAS ALCOÓLICAS')) return;
      _linhasBebidas.push({ coq: coq, item: item });
    });
  });
  if (_linhasBebidas.length) {
    var _alcoolicos = (D.insumos || [])
      .filter(function(i) { return _sepNormNome(i.categoria) === _sepNormNome('BEBIDAS ALCOÓLICAS'); })
      .map(function(i) { return i.nome; })
      .sort(function(a, b) { return a.localeCompare(b, 'pt-BR'); });
    html += '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius-lg);overflow:hidden">' +
      '<div style="padding:10px 14px;background:var(--bg3);border-bottom:1px solid var(--border)">' +
        '<span style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.8px">Bebidas da Ficha Técnica</span>' +
        '<span style="font-size:11px;color:var(--text3);margin-left:8px">Vem o destilado padrão de cada ficha — troque aqui se o cliente pediu outra marca. Vale só pra este evento.</span>' +
      '</div>' +
      '<div style="padding:8px 14px;display:grid;gap:6px">' +
      _linhasBebidas.map(function(l) {
        var k = l.coq.ficha.id + '|' + _sepNormNome(l.item.nome);
        var atual = _bebOv[k] || '';
        return '<div style="display:grid;grid-template-columns:1fr 220px;gap:8px;align-items:center">' +
          '<span style="font-size:12px;color:var(--text)">' + l.coq.nome + ' <span style="font-size:10px;color:var(--text3)">(padrão: ' + l.item.nome + ')</span></span>' +
          '<select data-beb-override="' + k.replace(/"/g, '&quot;') + '" onchange="sepSetBebidaOverride(\'' + prodId + '\',\'' + l.coq.ficha.id + '\',\'' + l.item.nome.replace(/'/g, "\\'") + '\',this.value)" style="font-size:11px;padding:4px 6px;border-radius:4px;border:1px solid var(--border2);background:var(--bg);color:var(--text)">' +
            '<option value="">— destilado padrão da ficha —</option>' +
            _alcoolicos.map(function(n) { var ne = n.replace(/"/g, '&quot;'); return '<option value="' + ne + '"' + (atual === n ? ' selected' : '') + '>' + n + '</option>'; }).join('') +
          '</select>' +
        '</div>';
      }).join('') +
      '</div>' +
    '</div>';
  }

  // ══════════════════════════════════════════════════════
  // SEÇÃO 1 — COQUETÉIS
  // ══════════════════════════════════════════════════════
  html += '<div style="background:var(--bg2);border:2px solid var(--blue-dim);border-radius:var(--radius-lg);overflow:hidden">' +
    '<div style="padding:10px 14px;background:var(--blue-bg);border-bottom:1px solid var(--blue-dim);display:flex;align-items:center;gap:8px">' +
      '<span style="font-size:12px;font-weight:700;color:var(--blue);text-transform:uppercase;letter-spacing:.8px">🍹 Coquetéis</span>' +
      '<span style="font-size:11px;color:var(--text3)">Confira quais itens cada coquetel usa — a quantidade final (somada pra festa toda) fica em Conferência / Kit Base</span>' +
    '</div>';

  if (coqueteisCardapio.length === 0) {
    html += '<div style="padding:14px;font-size:12px;color:var(--text3)">Nenhum coquetel marcado ainda — selecione acima.</div>';
  } else {
    coqueteisCardapio.forEach(function(coq) {
      html += '<div style="border-bottom:1px solid var(--border);padding:0">';
      html += '<div style="padding:8px 14px;background:var(--green-bg);border-left:3px solid var(--green-dim)">' +
        '<span style="font-size:12px;font-weight:600;color:var(--green)">' + coq.nome + '</span>' +
      '</div>';

      // Dedupe defensivo: ficha com o mesmo item gravado 2x (grafia/acento
      // ou categoria diferente — ex: "LIMÃO DESIDRATADO" e "LIMAO
      // DESIDRATADO") aparecia duas vezes na folha.
      var _vistosCoq = {};
      var itensCoquetel = (coq.itensEfetivos || []).filter(function(item) {
        var kk = _sepNormNome(item.nome);
        if (!kk || _vistosCoq[kk]) return false;
        _vistosCoq[kk] = 1;
        return true;
      });
      if (itensCoquetel.length) {
        html += '<div style="padding:6px 0">';
        itensCoquetel.forEach(function(item) {
          // Só leitura — a quantidade é sempre a soma agregada pra festa
          // toda (calculada/editada em Conferência ou Kit Base), nunca por
          // coquetel isolado. Sem isso, um item usado por 2+ coquetéis (ex:
          // mesmo copo do Pink Mandarim e do Gin Tônica, ou Gin em dois
          // drinks) virava campo editável separado em cada um, e a soma
          // dava quantidade maior do que ela realmente precisa levar
          // (pedido 08-26).
          var catItem = catAtualFichaItem(item);
          var found = _sepLinhaMontada(todosItens, item.nome);
          var qtdAgregada = found ? found.qtd : 0;
          var salvoAgg = qtdSalva(catItem, item.nome);
          if (salvoAgg != null) qtdAgregada = salvoAgg;
          html += '<div style="display:grid;grid-template-columns:1fr 100px;gap:8px;align-items:center;padding:4px 14px;border-bottom:1px solid var(--border)">' +
            '<div style="font-size:12px;color:var(--text3)">' +
              '<span style="font-size:10px;margin-right:6px">' + catItem + '</span>' + item.nome +
            '</div>' +
            '<span style="display:block;font-size:12px;font-weight:600;padding:4px 8px;text-align:center;font-family:var(--mono);color:var(--text3)">' + qtdAgregada + '</span>' +
          '</div>';
        });
        html += '</div>';
      } else {
        html += '<div style="padding:8px 14px;font-size:11px;color:var(--text3)">Ficha sem itens cadastrados.</div>';
      }

      html += '</div>';
    });
  }

  html += '</div>'; // fim seção coquetéis

  // ══════════════════════════════════════════════════════
  // SEÇÃO 2 — CONFERÊNCIA
  // ══════════════════════════════════════════════════════
  html += '<div style="background:var(--bg2);border:2px solid var(--border2);border-radius:var(--radius-lg);overflow:hidden">' +
    '<div style="padding:10px 14px;background:var(--bg3);border-bottom:1px solid var(--border2);display:flex;align-items:center;gap:8px">' +
      '<span style="font-size:12px;font-weight:700;color:var(--text);text-transform:uppercase;letter-spacing:.8px">📋 Conferência</span>' +
      '<span style="font-size:11px;color:var(--text3)">Bebidas, gelo, copos, produção, equipe — item com <strong>cx</strong> é preenchido em CAIXAS (a leitura em unidades fica ao lado)</span>' +
    '</div>';

  // Equipe
  html += '<div style="border-bottom:1px solid var(--border)">' +
    '<div style="padding:6px 14px;font-size:10px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;background:var(--bg3)">EQUIPE</div>';
  equipe.forEach(function(e) {
    var qtdEquipe = e.qtd;
    var salvoEquipe = qtdSalva('EQUIPE', e.cargo);
    if (salvoEquipe != null) qtdEquipe = salvoEquipe;
    html += '<div style="display:grid;grid-template-columns:1fr 100px;gap:8px;align-items:center;padding:4px 14px;border-bottom:1px solid var(--border)">' +
      '<span style="font-size:12px;color:var(--text)">' + e.cargo + '</span>' +
      '<input type="number" value="' + qtdEquipe + '" min="0" data-item="' + e.cargo + '" data-cat="EQUIPE" ' +
        'style="font-size:12px;font-weight:600;padding:4px 8px;border-radius:4px;border:1px solid var(--border2);background:var(--bg);color:var(--text);text-align:center;font-family:var(--mono)">' +
    '</div>';
  });
  html += '</div>';

  // Colunas Estimativa / Sugestão (pedido 11-02, igual ao Orçamento): consumo
  // real lançado na Estimativa de Bebidas, eventos do mesmo tipo e faixa de
  // convidados. Clicar no número põe a quantidade no campo da linha.
  var _prev = _sepPrevisao(p, conv);
  html += _sepPrevLegenda(_prev);

  // Categorias de conferência calculadas
  var FORN_OPCOES = [['', 'Fornecedor…'], ['romero', 'Romero'], ['consignado', 'Consignado'], ['cliente', 'Cliente']];

  // Nenhum item de ficha pode sumir por ter uma categoria fora das listas
  // fixas acima (ex: insumo cadastrado como "OUTROS" ou "MIX ARTESANAL" no
  // Cadastro de Insumos) — categoria não prevista cai aqui, dentro de
  // Conferência, em vez de nunca aparecer em lugar nenhum (pedido 08-26).
  var catsConhecidas = CATS_KIT_BASE.concat(CATS_CONFERENCIA);
  var catsExtras = Object.keys(todosItens).filter(function(c){ return c !== 'EQUIPE' && catsConhecidas.indexOf(c) === -1; });

  // Item de Kit Base (ex: ESPECIARIAS) que veio de um coquetel deste evento —
  // como Sal de Páprica ou Angostura usados numa receita — fica visível aqui
  // em Conferência em vez de só dentro do Kit Base colapsado ("▼ Ver itens"):
  // é ingrediente de receita, ela precisa ver sem precisar abrir nada
  // (pedido 08-26: pareciam não aparecer). Kit Base continua só com o que
  // não está ligado a nenhum coquetel selecionado.
  var catsKitBaseComCardapio = CATS_KIT_BASE.filter(function(cat) {
    return (todosItens[cat]||[]).some(function(it){ return it.doCardapio; });
  });

  CATS_CONFERENCIA.concat(catsExtras).concat(catsKitBaseComCardapio).forEach(function(cat) {
    var todos = todosItens[cat];
    if (!todos || !todos.length) return;
    var itens = catsKitBaseComCardapio.indexOf(cat) !== -1 ? todos.filter(function(it){ return it.doCardapio; }) : todos;
    if (!itens.length) return;
    // Comparação tolerante a acento/caixa — categoria duplicada (ex:
    // "BEBIDAS ALCOOLICAS" sem acento) fazia o seletor de fornecedor sumir
    // só nessas linhas, mesmo sendo bebida alcoólica de verdade.
    var isAlcoolica = _sepNormNome(cat) === _sepNormNome('BEBIDAS ALCOÓLICAS');
    var cols = isAlcoolica ? '1fr 64px 64px 130px 100px' : '1fr 64px 64px 100px';
    html += '<div style="border-bottom:1px solid var(--border)">' +
      '<div style="padding:6px 14px;font-size:10px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;background:var(--bg3)">' + cat + '</div>';
    itens.forEach(function(it) {
      var badge = it.doCardapio
        ? '<span style="font-size:9px;background:var(--green-bg);color:var(--green);border:1px solid var(--green-dim);padding:1px 6px;border-radius:10px;margin-left:6px">' + it.coqueteis.join(', ') + '</span>'
        : it.semFicha ? '<span style="font-size:9px;background:var(--amber-bg);color:var(--amber);border:1px solid var(--amber-dim);padding:1px 6px;border-radius:10px;margin-left:6px">⚠️</span>' : '';
      var qtdConf = it.qtd;
      var salvoConf = qtdSalva(cat, it.item);
      if (salvoConf != null && !it.travado) qtdConf = salvoConf;
      var itemAttr = it.item.replace(/"/g,'');
      var catAttr = cat.replace(/"/g,'');
      var fornHtml = '';
      if (isAlcoolica) {
        var fornAtual = fornecedorSalvo(cat, it.item);
        fornHtml = '<select data-forn-item="' + itemAttr + '" data-forn-cat="' + catAttr + '" ' +
          'style="font-size:11px;font-weight:600;padding:4px 6px;border-radius:4px;border:1px solid var(--border2);background:var(--bg);color:var(--text)">' +
          FORN_OPCOES.map(function(o){ return '<option value="' + o[0] + '"' + (fornAtual===o[0]?' selected':'') + '>' + o[1] + '</option>'; }).join('') +
        '</select>';
      }
      html += '<div style="display:grid;grid-template-columns:' + cols + ';gap:8px;align-items:center;padding:4px 14px;border-bottom:1px solid var(--border)">' +
        '<div style="font-size:12px;color:var(--text)">' + it.item + _sepBadgeSemCadastro(it.item) + badge + _sepBadgeAssoc(it) + _sepBadgeCaixa(it) + _sepUnReadoutSpan(it.item, qtdConf) +
          (it.obs ? '<span style="font-size:10px;color:var(--text3);margin-left:6px">' + it.obs + '</span>' : '') +
        '</div>' +
        _sepPrevCelulas(_prev, it.item) +
        fornHtml +
        _sepQtdCell(it, catAttr, itemAttr, qtdConf, 'var(--text)') +
      '</div>';
    });
    html += '</div>';
  });

  html += '</div>'; // fim seção conferência

  // ══════════════════════════════════════════════════════
  // SEÇÃO 3 — KIT BASE
  // ══════════════════════════════════════════════════════
  html += '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius-lg);overflow:hidden">' +
    '<div style="padding:10px 14px;background:var(--bg3);border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between">' +
      '<div>' +
        '<span style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.8px">🔧 Kit Base</span>' +
        '<span style="font-size:11px;color:var(--text3);margin-left:8px">Calculado automaticamente — menos conferência</span>' +
      '</div>' +
      '<button onclick="toggleKitBase(this)" style="font-size:10px;background:none;border:1px solid var(--border2);color:var(--text3);padding:3px 8px;border-radius:4px;cursor:pointer">▼ Ver itens</button>' +
    '</div>' +
    '<div id="sep-kit-base" style="display:none">';

  CATS_KIT_BASE.forEach(function(cat) {
    // O que já foi mostrado em Conferência (por vir de um coquetel) não se
    // repete aqui — ver comentário em catsKitBaseComCardapio acima.
    var itens = (todosItens[cat]||[]).filter(function(it){ return !it.doCardapio; });
    if (!itens.length) return;
    html += '<div style="border-bottom:1px solid var(--border)">' +
      '<div style="padding:6px 14px;font-size:10px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;background:var(--bg3)">' + cat + '</div>';
    itens.forEach(function(it) {
      var qtdKit = it.qtd;
      var salvoKit = qtdSalva(cat, it.item);
      if (salvoKit != null && !it.travado) qtdKit = salvoKit;
      html += '<div style="display:grid;grid-template-columns:1fr 64px 64px 100px;gap:8px;align-items:center;padding:4px 14px;border-bottom:1px solid var(--border)">' +
        '<span style="font-size:12px;color:var(--text2)">' + it.item + _sepBadgeSemCadastro(it.item) + _sepBadgeAssoc(it) + _sepBadgeCaixa(it) + _sepUnReadoutSpan(it.item, qtdKit) +
          (it.obs ? '<span style="font-size:10px;color:var(--text3);margin-left:6px">' + it.obs + '</span>' : '') +
          (it.calcInfo ? '<div style="font-size:10px;color:var(--text3);margin-top:1px">' + it.calcInfo + '</div>' : '') +
          // Folha já salva guarda a quantidade antiga — avisa quando a regra
          // de hoje daria outro número.
          (salvoKit != null && it.calcInfo && Number(salvoKit) !== Number(it.qtd) && !it.travado
            ? '<div style="font-size:10px;color:var(--amber);margin-top:1px">salvo nesta folha: ' + salvoKit + ' — pela regra de hoje seria ' + it.qtd + '</div>' : '') +
        '</span>' +
        _sepPrevCelulas(_prev, it.item) +
        _sepQtdCell(it, cat.replace(/"/g,''), it.item.replace(/"/g,''), qtdKit, 'var(--text2)') +
      '</div>';
    });
    html += '</div>';
  });

  html += '</div></div>'; // fim kit base

  // ══════════════════════════════════════════════════════
  // SEÇÃO 4 — OPCIONAIS (serviços que o cliente pode incluir)
  // ══════════════════════════════════════════════════════
  // Cadastro em Regras e Cálculos → Opcionais (js/opcionais.js). Cada opcional
  // traz uma lista de insumos; aqui ela marca os incluídos, ajusta as linhas
  // por evento (adiciona/remove) e digita as quantidades à mão — não há
  // cálculo automático. As quantidades seguem o fluxo normal de salvamento
  // (inputs data-item/data-cat → sep.itens). A lista de linhas por evento fica
  // em _sepOpcionalItensMap e é persistida em sep.opcionaisItens.
  var opcionaisCad = (typeof getOpcionais === 'function') ? getOpcionais() : [];
  if (!window._sepOpcionaisMap) window._sepOpcionaisMap = {};
  if (!window._sepOpcionaisMap[prodId]) {
    // Filtra ids que ainda casam com um opcional cadastrado — folha antiga
    // guardava id de regra aqui (modelo antigo), não deve reaparecer marcado.
    var _opcIdsCad = opcionaisCad.map(function(o){ return o.id; });
    window._sepOpcionaisMap[prodId] = (sepExistente && sepExistente.opcionais)
      ? sepExistente.opcionais.filter(function(id){ return _opcIdsCad.indexOf(id) !== -1; })
      : [];
  }
  if (!window._sepOpcionalItensMap) window._sepOpcionalItensMap = {};
  if (!window._sepOpcionalItensMap[prodId]) {
    window._sepOpcionalItensMap[prodId] = (sepExistente && sepExistente.opcionaisItens)
      ? JSON.parse(JSON.stringify(sepExistente.opcionaisItens)) : {};
  }
  if (opcionaisCad.length) {
    var opcOn = window._sepOpcionaisMap[prodId];
    var opcItensMap = window._sepOpcionalItensMap[prodId];
    var opcScratch = (window._sepQtdScratch && window._sepQtdScratch[prodId]) || {};
    html += '<div id="sep-opcionais-box" style="background:var(--bg2);border:2px dashed var(--border2);border-radius:var(--radius-lg);overflow:hidden">' +
      '<div style="padding:10px 14px;background:var(--bg3);border-bottom:1px solid var(--border2)">' +
        '<span style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.8px">➕ Opcionais</span>' +
        '<span style="font-size:11px;color:var(--text3);margin-left:8px">Marque o que o cliente incluiu — ajuste os itens e digite as quantidades</span>' +
      '</div>';
    opcionaisCad.forEach(function(o) {
      var marcado = opcOn.indexOf(o.id) !== -1;
      html += '<div style="border-bottom:1px solid var(--border)">' +
        '<label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:var(--text);cursor:pointer;padding:8px 14px;background:var(--bg3)">' +
          '<input type="checkbox" ' + (marcado ? 'checked' : '') + ' onchange="sepToggleOpcional(\'' + prodId + '\',\'' + o.id + '\',this.checked)"> ' +
          (o.nome || 'Opcional') +
        '</label>';
      if (marcado) {
        var linhas = opcItensMap[o.id] || [];
        html += '<div style="padding:4px 0 8px">';
        if (linhas.length) {
          linhas.forEach(function(it, idx) {
            var scrKey = it.cat + '||' + it.nome;
            var salvoOpc = qtdSalva(it.cat, it.nome);
            var val = (scrKey in opcScratch) ? opcScratch[scrKey] : (salvoOpc != null ? salvoOpc : '');
            html += '<div style="display:grid;grid-template-columns:1fr 100px 30px;gap:8px;align-items:center;padding:4px 14px;border-bottom:1px solid var(--border)">' +
              '<div style="font-size:12px;color:var(--text)">' +
                '<span style="font-size:10px;color:var(--text3);margin-right:6px">' + it.cat + '</span>' + it.nome +
              '</div>' +
              '<input type="number" value="' + val + '" min="0" data-item="' + String(it.nome).replace(/"/g,'') + '" data-cat="' + String(it.cat).replace(/"/g,'') + '" ' +
                'style="font-size:12px;font-weight:600;padding:4px 8px;border-radius:4px;border:1px solid var(--border2);background:var(--bg);color:var(--text);text-align:center;font-family:var(--mono)">' +
              '<button onclick="sepOpcionalRemoveItem(\'' + prodId + '\',\'' + o.id + '\',' + idx + ')" title="Remover linha" style="font-size:11px;background:none;border:1px solid var(--border2);color:var(--red);border-radius:4px;cursor:pointer;padding:3px 0">×</button>' +
            '</div>';
          });
        } else {
          html += '<div style="padding:4px 14px;font-size:11px;color:var(--text3)">Nenhum item — adicione abaixo.</div>';
        }
        html += '<div style="padding:6px 14px">' +
          '<select onchange="if(this.value){sepOpcionalAddItem(\'' + prodId + '\',\'' + o.id + '\',this.value);this.value=\'\'}" ' +
            'style="font-size:11px;padding:4px 6px;border-radius:4px;border:1px solid var(--border2);background:var(--bg);color:var(--text);max-width:260px">' +
            '<option value="">+ adicionar item…</option>' +
            (typeof _opcOpcoesInsumo === 'function' ? _opcOpcoesInsumo(linhas.map(function(l){ return l.nome; })) : '') +
          '</select>' +
        '</div>';
        html += '</div>';
      }
      html += '</div>';
    });
    html += '</div>';
  }

  // Coquetéis (campo oculto para impressão) — vem dos coquetéis marcados
  // acima, não mais do texto bruto do cardápio.
  var textoCoqueteis = coqueteisCardapio.map(function(c){ return c.nome; }).join('\n');
  html += '<input type="hidden" id="sep-coqueteis" value="' + textoCoqueteis.replace(/"/g,'&quot;') + '">';

  // Campos ocultos
  html += '<input type="hidden" id="sep-prod-id" value="' + prodId + '">' +
    '<input type="hidden" id="sep-conv" value="' + conv + '">' +
    '<input type="hidden" id="sep-bt" value="' + bartenders + '">' +
    '<input type="hidden" id="sep-total-equipe" value="' + equipeTotal + '">';

  html += '</div>'; // fim grid

  html += '<div style="display:flex;gap:8px;margin-top:14px">' +
    '<button class="btn" onclick="salvarSeparacao()" style="background:var(--green)">💾 Gerar Folha</button>' +
    '<button class="btn" onclick="setSepView(\'lista\')" style="background:var(--bg3);color:var(--text)">Cancelar</button>' +
  '</div>';

  cont.innerHTML = html;

  // Acessórios (associações) seguem o principal ao vivo: qualquer mudança
  // numa quantidade recalcula os campos travados. O listener fica no
  // container (que persiste entre recargas), registrado uma vez só.
  if (!cont._assocListener) {
    cont._assocListener = true;
    cont.addEventListener('input', function(e) {
      if (e.target && e.target.matches && e.target.matches('[data-item]')) {
        if (e.target.dataset.cat === 'EQUIPE') _sepRecalcPorEquipe();
        _sepRecalcAssociacoes();
        _sepSyncConvCaixa(e.target);
      }
      _sepMarcarEditado(window._sepProdAberta, e.target);
    });
    cont.addEventListener('change', function(e) {
      _sepMarcarEditado(window._sepProdAberta, e.target);
      // Bebida da Cliente = não vamos levar: zera a quantidade do item (ela
      // ainda pode digitar outra). O item continua na folha e vai zerado pro
      // Sistema Separação, marcado como Cliente (11-26).
      var t = e.target;
      if (t && t.dataset && t.dataset.fornItem != null && t.value === 'cliente') {
        cont.querySelectorAll('input[data-item][data-cat]').forEach(function(inp) {
          if (inp.type === 'hidden' || inp.dataset.item !== t.dataset.fornItem || inp.dataset.cat !== t.dataset.fornCat) return;
          inp.value = 0;
          _sepSyncConvCaixa(inp);
          _sepMarcarEditado(window._sepProdAberta, inp);
        });
        _sepRecalcAssociacoes();
      }
    });
  }
  window._sepProdAberta = prodId;
  _sepRestaurarEditados(prodId);
  // EQUIPE mexida antes de um redesenho (marcar coquetel, opcional…): o
  // cálculo acima usou a equipe do evento, refaz com a que está na folha.
  var _edit = window._sepEditadosMap && window._sepEditadosMap[prodId];
  if (_edit && Object.keys(_edit.qtd).some(function(k){ return k.indexOf('EQUIPE||') === 0; })) _sepRecalcPorEquipe();
  _sepRecalcAssociacoes();
}

// Ela muda a EQUIPE na folha (ex: 2 → 3 Bartenders): as linhas calculadas por
// equipe/cargo acompanham na hora — e, via _sepRecalcAssociacoes, os itens que
// seguem essas linhas. Linha que ela digitou à mão nesta sessão não é mexida.
function _sepRecalcPorEquipe() {
  var wrap = document.getElementById('sep-form-campos');
  if (!wrap) return;
  var equipe = [];
  wrap.querySelectorAll('input[data-cat="EQUIPE"][data-item]').forEach(function(inp) {
    equipe.push({ cargo: inp.dataset.item, qtd: parseInt(inp.value) || 0 });
  });
  var conv = parseInt(document.getElementById('sep-conv')?.value) || 0;
  var bartenders = equipe.filter(function(e){ return (e.cargo || '').toLowerCase().includes('bartender'); })
    .reduce(function(s, e){ return s + e.qtd; }, 0) || Math.max(1, Math.ceil(conv / 30));
  var equipeTotal = equipe.reduce(function(s, e){ return s + e.qtd; }, 0) || bartenders;
  var cargoCounts = equipe.length ? _sepCargoCounts(equipe) : null;
  var bt = document.getElementById('sep-bt'); if (bt) bt.value = bartenders;
  var te = document.getElementById('sep-total-equipe'); if (te) te.value = equipeTotal;

  var editados = (window._sepEditadosMap && window._sepEditadosMap[window._sepProdAberta]) || { qtd: {} };
  var regras = getRegrasItens();
  wrap.querySelectorAll('input[data-regra]').forEach(function(inp) {
    if (Object.prototype.hasOwnProperty.call(editados.qtd, inp.dataset.cat + '||' + inp.dataset.item)) return;
    var r = regras.find(function(x){ return x.id === inp.dataset.regra; });
    if (!r) return;
    var qtd = calcQtdItem(r, conv, bartenders, equipeTotal, cargoCounts, { semArredondarEmbalagem: true });
    var m = parseFloat(inp.dataset.cxsize) || 0;
    if (m > 1) qtd = _sepUnParaCaixa(_sepArredondaCaixa(inp.dataset.item, qtd), m);
    inp.value = qtd;
    _sepSyncConvCaixa(inp);
  });
}

// Tudo que ela digitou/escolheu à mão na folha e ainda não salvou. Marcar um
// opcional, coquetel, copo etc. redesenha a tela inteira — sem isso, as
// quantidades editadas voltavam pro valor calculado. Só guarda o campo que
// ela mexeu, então o resto continua acompanhando o cálculo.
function _sepMarcarEditado(prodId, el) {
  if (!prodId || !el || !el.dataset) return;
  if (!window._sepEditadosMap) window._sepEditadosMap = {};
  var m = window._sepEditadosMap[prodId] = window._sepEditadosMap[prodId] || { qtd: {}, forn: {} };
  if (el.dataset.item != null && el.dataset.cat != null && el.type !== 'hidden') {
    m.qtd[el.dataset.cat + '||' + el.dataset.item] = el.value;
  } else if (el.dataset.fornItem != null && el.dataset.fornCat != null) {
    m.forn[el.dataset.fornCat + '||' + el.dataset.fornItem] = el.value;
  }
}

function _sepRestaurarEditados(prodId) {
  var m = window._sepEditadosMap && window._sepEditadosMap[prodId];
  if (!m) return;
  document.querySelectorAll('#sep-form-campos [data-item][data-cat]').forEach(function(inp) {
    if (inp.type === 'hidden') return;
    var k = inp.dataset.cat + '||' + inp.dataset.item;
    if (Object.prototype.hasOwnProperty.call(m.qtd, k)) {
      inp.value = m.qtd[k];
      _sepSyncConvCaixa(inp);
    }
  });
  document.querySelectorAll('#sep-form-campos [data-forn-item][data-forn-cat]').forEach(function(sel) {
    var k = sel.dataset.fornCat + '||' + sel.dataset.fornItem;
    if (Object.prototype.hasOwnProperty.call(m.forn, k)) sel.value = m.forn[k];
  });
}


function sepSetCopoOverride(prodId, fichaId, copoId) {
  if (!window._sepCoposOverrideMap) window._sepCoposOverrideMap = {};
  if (!window._sepCoposOverrideMap[prodId]) window._sepCoposOverrideMap[prodId] = {};
  if (copoId) window._sepCoposOverrideMap[prodId][fichaId] = copoId;
  else delete window._sepCoposOverrideMap[prodId][fichaId];
  sepCarregarProducao(prodId);
}

// Troca de bebida/destilado de uma ficha, só pra este evento. Chave por
// ficha+ingrediente normalizado (uma ficha pode ter mais de uma bebida
// alcoólica). Redesenha a tela pra recalcular tudo com o item trocado.
function sepSetBebidaOverride(prodId, fichaId, itemNomeOriginal, novoNome) {
  if (!window._sepBebidasOverrideMap) window._sepBebidasOverrideMap = {};
  if (!window._sepBebidasOverrideMap[prodId]) window._sepBebidasOverrideMap[prodId] = {};
  var k = fichaId + '|' + _sepNormNome(itemNomeOriginal);
  if (novoNome) window._sepBebidasOverrideMap[prodId][k] = novoNome;
  else delete window._sepBebidasOverrideMap[prodId][k];
  sepCarregarProducao(prodId);
}

// Coquetéis que vêm do contrato/orçamento do evento (Produção → Contrato →
// Orçamento). O orçamento guarda o nome da ficha de cada coquetel, então o
// casamento é por nome inteiro (sem acento/caixa) — nada de "nome parecido".
// Sem orçamento, tenta o texto do cardápio do contrato/produção, mas só linha
// (ou item separado por vírgula) que seja exatamente o nome de uma ficha.
// Devolve { ids, faltando, origem } ou null se não achou nada.
// Produção antiga não guarda contratoId (12-17): acha o contrato pelo mesmo
// dia + nome do cliente (sem acento/maiúscula; um começa com o outro).
function _sepContratoDaProducao(p) {
  if (!p) return null;
  if (p.contratoId) return (D.contratos || []).find(function(x) { return x.id === p.contratoId; }) || null;
  var norm = function(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
  var dia = String(p.data || '').slice(0, 10);
  var tipo = norm(p.tipo);
  var pn = [p.cliente, p.nome, p.evento].map(norm).filter(function(n) { return n.length >= 4 && n !== tipo; });
  if (!dia || !pn.length) return null;
  var achados = (D.contratos || []).filter(function(c) {
    if (c.status === 'cancelado' || String(c.data || '').slice(0, 10) !== dia) return false;
    var cn = norm(c.nome);
    return cn.length >= 4 && pn.some(function(a) { return a === cn || a.indexOf(cn) === 0 || cn.indexOf(a) === 0; });
  });
  return achados.length === 1 ? achados[0] : null;
}

// Linha do cardápio → nome do coquetel: "- Aperol Spritz (Aperol, espumante)"
// → "Aperol Spritz". Linha de título ("Coquetéis:") fica de fora.
function _sepNomesDoCardapio(txt) {
  return String(txt || '').split(/\n|;/).map(function(l) {
    l = l.replace(/^[\s\-•*\d.)]+/, '').trim();
    if (!l || /:\s*$/.test(l)) return '';
    return l.replace(/\s*[(\[].*$/, '').replace(/\s+[–—-]\s+.*$/, '').trim();
  }).filter(Boolean);
}

function _sepCoqueteisDoContrato(p) {
  if (!p) return null;
  var c = _sepContratoDaProducao(p);
  var cid = c ? c.id : '';
  var orc = null;
  if (c && c.orcamentoId) orc = (D.orcamentos || []).find(function(o) { return o.id === c.orcamentoId; }) || null;
  if (!orc && cid) orc = (D.orcamentos || []).find(function(o) { return o.contratoId === cid; }) || null;
  var nomes = [];
  var origem = '';
  if (orc && typeof _orcCoqueteisOrdem === 'function') {
    nomes = _orcCoqueteisOrdem(orc);
    if (nomes.length) origem = 'orçamento' + (orc.numeroProposta ? ' ' + orc.numeroProposta : '');
  }
  if (!nomes.length) {
    nomes = _sepNomesDoCardapio(c && (c.coqueteisTexto || c.cardapio));
    if (!nomes.length) nomes = _sepNomesDoCardapio(p.cardapio);
    if (nomes.length) origem = 'cardápio do contrato';
  }
  if (!nomes.length) return null;
  var porNome = {};
  (D.fichas || []).forEach(function(f) { porNome[_sepNormNome(f.nome)] = f.id; });
  var ids = [], faltando = [];
  // Sem nome exato: a ficha de nome mais longo com que a linha começa
  // ("Caipivodka de limões com rapadura" → ficha "Caipivodka de limões").
  var chavesFicha = Object.keys(porNome).filter(Boolean).sort(function(a, b) { return b.length - a.length; });
  nomes.forEach(function(n) {
    var nk = _sepNormNome(n);
    var id = porNome[nk];
    if (!id) { var k = chavesFicha.find(function(fk) { return fk.length >= 4 && nk.indexOf(fk) === 0 && /^[\s\/,-]?/.test(nk.charAt(fk.length)) && (nk.length === fk.length || /[^a-z0-9]/i.test(nk.charAt(fk.length))); }); if (k) id = porNome[k]; }
    if (id) { if (ids.indexOf(id) === -1) ids.push(id); }
    else if (origem.indexOf('orçamento') === 0) faltando.push(n); // texto livre: não acusa linha que não é coquetel
  });
  if (!ids.length && !faltando.length) return null;
  return { ids: ids, faltando: faltando, origem: origem };
}

// Botão "Puxar do contrato": junta os coquetéis do contrato aos já marcados.
function sepPuxarCoqueteisContrato(prodId) {
  var p = (D.producoes || []).find(function(x) { return x.id === prodId; });
  var r = _sepCoqueteisDoContrato(p);
  if (!r || !r.ids.length) { if (typeof alert2 === 'function') alert2('Nenhum coquetel do contrato bate com as Fichas cadastradas.', 'error'); return; }
  if (!window._sepCoqueteisMap) window._sepCoqueteisMap = {};
  var lst = window._sepCoqueteisMap[prodId] || (window._sepCoqueteisMap[prodId] = []);
  r.ids.forEach(function(id) { if (lst.indexOf(id) === -1) lst.push(id); });
  sepCarregarProducao(prodId);
}

function sepToggleCoquetel(prodId, fichaId, marcado) {
  if (!window._sepCoqueteisMap) window._sepCoqueteisMap = {};
  if (!window._sepCoqueteisMap[prodId]) window._sepCoqueteisMap[prodId] = [];
  var lst = window._sepCoqueteisMap[prodId];
  var idx = lst.indexOf(fichaId);
  if (marcado && idx === -1) lst.push(fichaId);
  if (!marcado && idx !== -1) lst.splice(idx, 1);
  sepCarregarProducao(prodId);
}

// Categoria atual de um insumo do opcional (acompanha o Cadastro de Insumos);
// cai em OUTROS se o insumo não tiver categoria — pra nunca gerar linha com
// categoria vazia em sep.itens.
function _sepOpcResolveCat(nome) {
  var c = (typeof categoriaAtualDoInsumo === 'function') ? categoriaAtualDoInsumo(nome, '') : '';
  return c || 'OUTROS';
}

// Guarda as quantidades já digitadas nas linhas de opcional antes de um
// re-render (marcar outro opcional, adicionar/remover linha) — sem isso, o
// número digitado e ainda não salvo se perde. Chave cat||item.
function _sepHarvestOpcionalQtd(prodId) {
  if (!window._sepQtdScratch) window._sepQtdScratch = {};
  var m = window._sepQtdScratch[prodId] = window._sepQtdScratch[prodId] || {};
  document.querySelectorAll('#sep-opcionais-box [data-item][data-cat]').forEach(function(inp) {
    m[inp.dataset.cat + '||' + inp.dataset.item] = inp.value;
  });
}

function sepToggleOpcional(prodId, opcId, marcado) {
  if (!window._sepOpcionaisMap) window._sepOpcionaisMap = {};
  if (!window._sepOpcionaisMap[prodId]) window._sepOpcionaisMap[prodId] = [];
  if (!window._sepOpcionalItensMap) window._sepOpcionalItensMap = {};
  if (!window._sepOpcionalItensMap[prodId]) window._sepOpcionalItensMap[prodId] = {};
  _sepHarvestOpcionalQtd(prodId);
  var lst = window._sepOpcionaisMap[prodId];
  var idx = lst.indexOf(opcId);
  if (marcado && idx === -1) {
    lst.push(opcId);
    // Primeira marcação: clona os itens do cadastro do opcional (resolvendo a
    // categoria atual). Re-marcar depois preserva os ajustes já feitos.
    if (!window._sepOpcionalItensMap[prodId][opcId]) {
      var o = (typeof buscarOpcionalPorId === 'function') ? buscarOpcionalPorId(opcId) : null;
      window._sepOpcionalItensMap[prodId][opcId] = ((o && o.itens) || []).map(function(it) {
        return { nome: it.nome, cat: _sepOpcResolveCat(it.nome) };
      });
    }
  }
  if (!marcado && idx !== -1) lst.splice(idx, 1);
  sepCarregarProducao(prodId);
}

function sepOpcionalAddItem(prodId, opcId, nome) {
  if (!nome) return;
  if (!window._sepOpcionalItensMap) window._sepOpcionalItensMap = {};
  if (!window._sepOpcionalItensMap[prodId]) window._sepOpcionalItensMap[prodId] = {};
  _sepHarvestOpcionalQtd(prodId);
  var arr = window._sepOpcionalItensMap[prodId][opcId] || (window._sepOpcionalItensMap[prodId][opcId] = []);
  if (arr.some(function(it) { return _sepNormNome(it.nome) === _sepNormNome(nome); })) return;
  arr.push({ nome: nome, cat: _sepOpcResolveCat(nome) });
  sepCarregarProducao(prodId);
}

function sepOpcionalRemoveItem(prodId, opcId, idx) {
  var arr = window._sepOpcionalItensMap && window._sepOpcionalItensMap[prodId] && window._sepOpcionalItensMap[prodId][opcId];
  if (!arr) return;
  _sepHarvestOpcionalQtd(prodId);
  arr.splice(idx, 1);
  sepCarregarProducao(prodId);
}

function filtrarCoqueteisSeparacao(v) {
  var termo = (v||'').trim().toLowerCase();
  document.querySelectorAll('#sep-coq-lista .sep-coq-item').forEach(function(label) {
    // Marcados ficam sempre visíveis; os demais só aparecem ao digitar e casar a busca.
    var mostra = label.dataset.marcado === '1' || (!!termo && label.dataset.busca.indexOf(termo) !== -1);
    label.style.display = mostra ? 'flex' : 'none';
  });
  var vazio = document.getElementById('sep-coq-vazio');
  if (vazio) vazio.style.display = termo ? 'none' : '';
}

function irParaCadastroFicha() {
  setSepView('lista');
  setTimeout(function(){ go('regras'); setRegrasView('nova-ficha'); }, 100);
}

function toggleKitBase(btn) {
  var el = document.getElementById('sep-kit-base');
  if (!el) return;
  if (el.style.display === 'none') {
    el.style.display = '';
    btn.textContent = '▲ Ocultar itens';
  } else {
    el.style.display = 'none';
    btn.textContent = '▼ Ver itens';
  }
}


function salvarSeparacao() {
  var prodId = document.getElementById('sep-prod-id')?.value;
  if (!prodId) { alert('Selecione um evento primeiro.'); return; }
  var p = (D.producoes||[]).find(function(x){return x.id===prodId;});
  if (!p) return;

  var conv = parseInt(document.getElementById('sep-conv')?.value)||0;
  var bt   = parseInt(document.getElementById('sep-bt')?.value)||0;
  var teq  = parseInt(document.getElementById('sep-total-equipe')?.value)||0;

  // Coletar todos os itens com quantidades editadas
  var itensFinais = {};
  document.querySelectorAll('[data-item][data-cat]').forEach(function(input) {
    var cat = input.dataset.cat;
    var item = input.dataset.item;
    // Item de caixa fechada é editado em CAIXAS na tela — volta pra unidade
    // solta aqui (é assim que sep.itens é lido pela Separação e pelo estoque).
    var size = parseFloat(input.dataset.cxsize) || 0;
    var qtd = size > 1
      ? Math.round((parseFloat(input.value) || 0) * size)
      : (parseInt(input.value) || 0);
    if (!itensFinais[cat]) itensFinais[cat] = {};
    itensFinais[cat][item] = qtd;
  });

  // Fornecedor por item (hoje só existe o seletor em Bebidas Alcoólicas)
  var fornecedoresFinais = {};
  document.querySelectorAll('[data-forn-item][data-forn-cat]').forEach(function(sel) {
    if (!sel.value) return;
    var cat = sel.dataset.fornCat;
    var item = sel.dataset.fornItem;
    if (!fornecedoresFinais[cat]) fornecedoresFinais[cat] = {};
    fornecedoresFinais[cat][item] = sel.value;
  });

  // Troca de copo por evento (Ficha Técnica) — só guarda quem foi trocado.
  var coposOverride = Object.assign({}, (window._sepCoposOverrideMap && window._sepCoposOverrideMap[prodId]) || {});
  document.querySelectorAll('[data-copo-override]').forEach(function(sel) {
    if (sel.value) coposOverride[sel.dataset.copoOverride] = sel.value;
    else delete coposOverride[sel.dataset.copoOverride];
  });

  // Troca de bebida/destilado por evento — idem.
  var bebidasOverride = Object.assign({}, (window._sepBebidasOverrideMap && window._sepBebidasOverrideMap[prodId]) || {});
  document.querySelectorAll('[data-beb-override]').forEach(function(sel) {
    if (sel.value) bebidasOverride[sel.dataset.bebOverride] = sel.value;
    else delete bebidasOverride[sel.dataset.bebOverride];
  });

  var sep = {
    id: 'SEP'+Date.now(),
    producaoId: prodId,
    evento: p.evento||p.cliente||'',
    cliente: p.cliente||'',
    data: p.data||'',
    convidados: conv,
    local: p.local||'',
    hrInicio: p.hrInicio||'',
    hrFim: p.hrFim||'',
    equipe: p.equipe||[],
    equipeTexto: p.equipeTexto||'',
    bartenders: bt,
    totalEquipe: teq,
    // Nome do Cadastro de Insumos — é isso que o Sistema Separação importa
    itens: _sepCanonizarItensObj(itensFinais),
    fornecedores: _sepCanonizarItensObj(fornecedoresFinais),
    coqueteis: document.getElementById('sep-coqueteis')?.value||'',
    coqueteisIds: (window._sepCoqueteisMap && window._sepCoqueteisMap[prodId]) ? window._sepCoqueteisMap[prodId].slice() : [],
    opcionais: (window._sepOpcionaisMap && window._sepOpcionaisMap[prodId]) ? window._sepOpcionaisMap[prodId].slice() : [],
    opcionaisItens: _sepColetarOpcionaisItens(prodId),
    coposOverride: coposOverride,
    bebidasOverride: bebidasOverride,
    criadoEm: new Date().toISOString()
  };

  if (!D.separacoes) D.separacoes = [];
  var idx = D.separacoes.findIndex(function(s){return s.producaoId===prodId;});
  if (idx>=0) {
    if (!confirm('Já existe folha para este evento. Substituir?')) return;
    D.separacoes[idx] = sep;
  } else {
    D.separacoes.push(sep);
  }
  sv('separacoes');
  if (window._sepQtdScratch) delete window._sepQtdScratch[prodId];
  if (window._sepEditadosMap) delete window._sepEditadosMap[prodId];
  alert('Folha de separação gerada!');
  setSepView('lista');
}

// Lista de linhas de insumo por opcional MARCADO neste evento — o que a folha
// vai lembrar ao reabrir (as quantidades continuam em sep.itens).
function _sepColetarOpcionaisItens(prodId) {
  var marcados = (window._sepOpcionaisMap && window._sepOpcionaisMap[prodId]) || [];
  var mapa = (window._sepOpcionalItensMap && window._sepOpcionalItensMap[prodId]) || {};
  var out = {};
  marcados.forEach(function(opcId) {
    if (mapa[opcId]) out[opcId] = mapa[opcId].map(function(it) { return { nome: it.nome, cat: it.cat }; });
  });
  return out;
}

function editarSeparacao(id) {
  var s = (D.separacoes||[]).find(function(x){return x.id===id;});
  if (!s) return;
  setSepView('nova');
  setTimeout(function(){
    var sel = document.getElementById('sep-prod-sel');
    if (sel) {
      // rSepNova só lista eventos futuros que ainda não têm folha — se esta
      // folha é de um evento passado, ou de um evento que já tem folha,
      // injeta a opção pra ela conseguir abrir/editar.
      var temOpcao = Array.prototype.some.call(sel.options, function(o){ return o.value === s.producaoId; });
      if (s.producaoId && !temOpcao) {
        var p = (D.producoes||[]).find(function(x){ return x.id === s.producaoId; });
        var pdata = (p && p.data) || s.data;
        var op = document.createElement('option');
        op.value = s.producaoId;
        op.textContent = ((p && (p.cliente||p.nome||p.evento)) || s.cliente || s.evento || '—') + ' · ' + ((typeof fd === 'function' && fd(pdata)) || '') +
          (pdata && pdata < _sepHojeStr() ? ' (passado)' : '');
        sel.appendChild(op);
      }
      sel.value = s.producaoId;
    }
    sepCarregarProducao(s.producaoId);
  }, 50);
}

function imprimirSeparacao(id) {
  var s = (D.separacoes||[]).find(function(x){return x.id===id;});
  if (!s) return;
  var dataFmt = s.data ? s.data.split('-').reverse().join('/') : '—';
  var col = '<colgroup><col style="width:46%"><col style="width:16%"><col style="width:19%"><col style="width:19%"></colgroup>';
  var thead = '<thead><tr><th>Item</th><th>Qtd</th><th>Saída</th><th>Volta</th></tr></thead>';
  var w = window.open('','_blank');
  var grupos = '';

  var FORN_LABEL = { romero: 'Romero', consignado: 'Consignado', cliente: 'Cliente' };
  if (s.itens) {
    // Folha salva antes da correção de nomes (2026-09-30) ainda pode ter
    // nome antigo — imprime já com o nome do Cadastro.
    var itensImp = _sepCanonizarItensObj(s.itens);
    var fornImp  = _sepCanonizarItensObj(s.fornecedores || {});
    Object.entries(itensImp).forEach(function(entry) {
      var cat = entry[0]; var itens = entry[1];
      var fornMap = fornImp[cat] || {};
      // Bebida da Cliente sai na folha mesmo zerada (não vamos levar).
      var linhas = Object.entries(itens).filter(function(e){return e[1]>0 || fornMap[e[0]] === 'cliente';});
      if (!linhas.length) return;
      grupos += '<div class="grp"><div class="st">' + cat + '</div>' +
        '<table>' + col + thead + '<tbody>' +
        linhas.map(function(e){
          var nomeItem = e[0];
          var forn = fornMap[nomeItem];
          if (forn) nomeItem += ' <span style="color:#888;font-size:9px">(' + (FORN_LABEL[forn]||forn) + ')</span>';
          // Item de caixa fechada sai em CAIXAS, com a unidade solta entre parênteses.
          var m = _sepTamCaixa(e[0]);
          var qcell = (m > 1)
            ? _sepUnParaCaixa(e[1], m) + ' CX <span style="color:#888;font-size:9px">(' + e[1] + ' un)</span>'
            : e[1] + ' UN';
          return '<tr><td>'+nomeItem+'</td><td>'+qcell+'</td><td></td><td></td></tr>';
        }).join('') +
        '</tbody></table></div>';
    });
  }

  if (s.bebidasAlc) {
    grupos += '<div class="grp"><div class="st">BEBIDAS ALCOÓLICAS</div>' +
      '<table>' + col + thead + '<tbody>' +
      s.bebidasAlc.split('\n').filter(Boolean).map(function(l){return '<tr><td colspan="2">'+l+'</td><td></td><td></td></tr>';}).join('') +
      '</tbody></table></div>';
  }

  var rodape = '';
  if (s.coqueteis) {
    rodape += '<div class="full"><div class="st">COQUETÉIS</div><div style="white-space:pre-wrap;font-size:10px;padding:2px 0;column-count:2;column-gap:14px">' + s.coqueteis + '</div></div>';
  }

  // Opcionais incluídos — bloco de referência (nomes, sem quantidade; os
  // números saem nos grupos por categoria acima, igual ao bloco COQUETÉIS).
  var opcIncluidos = (s.opcionais || [])
    .map(function(opcId) {
      var o = (typeof buscarOpcionalPorId === 'function') ? buscarOpcionalPorId(opcId) : null;
      var itensSalvos = s.opcionaisItens && s.opcionaisItens[opcId];
      // Folha antiga guardava id de regra em s.opcionais — sem opcional
      // correspondente e sem opcionaisItens, ignora (não imprime bloco vazio).
      if (!o && !itensSalvos) return null;
      var itens = itensSalvos || (o && o.itens) || [];
      var nomes = itens.map(function(it) { return it.nome; }).filter(Boolean);
      var titulo = (o && o.nome) || 'Opcional';
      return nomes.length ? ('<strong>' + titulo + ':</strong> ' + nomes.join(', ')) : ('<strong>' + titulo + '</strong>');
    })
    .filter(Boolean);
  if (opcIncluidos.length) {
    rodape += '<div class="full"><div class="st">OPCIONAIS</div><div style="font-size:10px;padding:2px 0;line-height:1.5">' + opcIncluidos.join('<br>') + '</div></div>';
  }

  w.document.write('<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Separação — '+(s.cliente||s.evento||'')+'</title>' +
    '<style>' +
    'body{font-family:Arial,sans-serif;font-size:10px;margin:10mm 12mm;color:#111}' +
    'h2{font-size:13px;margin:0 0 2px}' +
    '.sub{font-size:10px;color:#555;margin-bottom:8px}' +
    '.cols{column-count:2;column-gap:14px;column-fill:balance}' +
    '.grp{break-inside:avoid;page-break-inside:avoid;-webkit-column-break-inside:avoid;margin-bottom:7px}' +
    'table{width:100%;border-collapse:collapse;table-layout:fixed}' +
    'th{background:#111;color:#fff;padding:2px 5px;text-align:left;font-size:8px;text-transform:uppercase}' +
    'td{padding:2px 5px;border-bottom:1px solid #e0e0e0;word-break:break-word}' +
    'tr:nth-child(even) td{background:#f7f7f7}' +
    '.st{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;color:#222;margin:0 0 2px;border-bottom:1px solid #bbb;padding-bottom:2px}' +
    '.full{margin-top:10px}' +
    '@media print{body{margin:8mm 10mm}}' +
    '</style>' +
    '</head><body>' +
    '<h2>FOLHA DE SEPARAÇÃO — ' + (s.cliente||s.evento||'').toUpperCase() + '</h2>' +
    '<div class="sub">Data: ' + dataFmt + ' | Local: ' + (s.local||'—') + ' | Horário: ' + (s.hrInicio||'—') + ' às ' + (s.hrFim||'—') + '<br>' +
    'Convidados: ' + s.convidados + ' | Equipe: ' + s.totalEquipe + ' | Bartenders: ' + s.bartenders + ' | Itens: ' + _sepContaItensFolha(s) + '</div>' +
    '<div class="cols">' + grupos + '</div>' +
    rodape +
    '<div class="full" style="margin-top:14px;font-size:10px;color:#888">Quebras no transporte: ___________________________________</div>' +
    '<div style="font-size:9px;color:#999;margin-top:6px">Impresso em: ' + new Date().toLocaleDateString('pt-BR') + ' ' + new Date().toLocaleTimeString('pt-BR') + '</div>' +
    '<script>window.onload=function(){window.print()};<\/script></body></html>');
  w.document.close();
  if (typeof timbrarJanela === 'function') timbrarJanela(w);
}

function excluirSeparacao(id) {
  if (!confirm('Excluir esta folha?')) return;
  D.separacoes = (D.separacoes||[]).filter(function(s){return s.id!==id;});
  sv('separacoes'); rSeparacoes();
}

// ─── CÁLCULOS — tabela única de regras de cada item (não é por evento) ─────
// Junta o que antes eram 3 telas: Proporções (Kit Base), Associações e a
// "tabela de estimativa". Cada item tem UMA linha com a base de cálculo:
// Fixo · Por convidado · Por equipe · Por cargo · Segue outro item.
function rSepCalculos() {
  var cont = document.getElementById('sep-calc-body');
  if (!cont) return;

  var html = '<div style="padding:12px 16px 0">' +
    _sepAlertaInsumosPendentes() +
    '<div id="sep-kitbase-body"></div>' +
  '</div>';

  cont.innerHTML = html;
  rRegrasKitBase('sep-kitbase-body', 'separacao');
}

function _sepAlertaInsumosPendentes() {
  var pend = (typeof kitBaseInsumosPendentes === 'function') ? kitBaseInsumosPendentes() : [];
  if (!pend.length) return '';
  var nomes = pend.map(function(i){ return i.nome; }).sort();
  return '<div style="background:rgba(247,195,90,.10);border:1px solid rgba(247,195,90,.4);border-radius:var(--radius);padding:10px 14px;margin-bottom:12px">' +
    '<div style="font-size:11px;font-weight:700;color:var(--amber);text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px">' +
      pend.length + ' item(ns) do Kit Base sem categoria</div>' +
    '<div style="font-size:11px;color:var(--text3);margin-bottom:6px">Foram criados no Cadastro de Insumos e precisam de uma categoria pra aparecerem certinho nas listas: <strong>' + nomes.join(', ') + '</strong></div>' +
    '<a href="#" onclick="go(\'cadastro\');return false" style="font-size:11px;color:var(--blue)">Abrir Cadastro de Insumos</a>' +
  '</div>';
}

// Texto curto com a conta que gerou a quantidade de uma regra de Cálculo
// (ex: "por cargo: Head Bartender 1 + Bartender 3 = 4 pessoas") — mostrado
// no Kit Base pra ela conferir de onde veio cada número.
function _sepExplicaRegra(r, conv, equipe, bartenders, equipeTotal, cargoCounts) {
  var ef = _regraBaseEfetiva(r);
  var min = parseFloat(r.min) || 0;
  var prop = (ef.valor || 1) + ' a cada ' + (ef.ref || 1);
  var txtMin = min ? ', mín. ' + min : '';
  if (ef.base === 'convidado') return 'por convidado: ' + (conv || 0) + ' convidados, ' + prop + txtMin;
  if (ef.base === 'equipe')    return 'por equipe: ' + (equipeTotal || 0) + ' pessoas' + (equipe.length ? '' : ' (festa sem equipe — estimativa)') + ', ' + prop + txtMin;
  if (ef.base === 'cargo') {
    var nomeCargo = function(k) { var c = (typeof buscarCargoPorKey === 'function') ? buscarCargoPorKey(k) : null; return c ? c.nome : k; };
    var n = _contarPessoasNosCargos(ef.cargos, cargoCounts, bartenders, equipeTotal);
    if (!cargoCounts) return 'por cargo: festa sem equipe — estimativa de ' + n + ' pessoas, ' + prop + txtMin;
    var partes = (ef.cargos || []).filter(function(k) { return cargoCounts[k]; })
      .map(function(k) { return nomeCargo(k) + ' ' + cargoCounts[k]; });
    var foraCadastro = Object.keys(cargoCounts).filter(function(k) { return k.indexOf('x_') === 0; })
      .map(function(k) { return k.slice(2).replace(/_/g, ' ').toUpperCase(); });
    return 'por cargo: ' + (partes.length ? partes.join(' + ') : 'nenhum dos cargos marcados') + ' = ' + n + ' pessoas, ' + prop + txtMin +
      (foraCadastro.length ? ' — cargo da equipe fora do Cadastro: ' + foraCadastro.join(', ') : '');
  }
  if (ef.base === 'associado') return '';
  return 'fixo: ' + (ef.valor || 1) + ' por evento' + txtMin;
}

// Conta as pessoas da equipe do evento por cargo do Cadastro Central → Cargos.
function _sepCargoCounts(equipe) {
  var counts = {};
  var cargosCad = (typeof getCargos === 'function') ? getCargos() : [];
  // Compara sem espaço/acento/caixa: "BARBACK" (como vem da Produção) = "Bar Back".
  var norm = function(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''); };
  (equipe || []).forEach(function(e) {
    var nome = (e.cargo || '').trim().toLowerCase();
    var q = parseInt(e.qtd) || 0;
    if (!nome || !q) return;
    var nn = norm(nome);
    var match = cargosCad.find(function(c) {
      var cn = norm(c.nome);
      return cn && (cn === nn || nn.indexOf(cn) === 0);
    });
    var key = match ? match.key : ('x_' + nome.replace(/\s+/g, '_'));
    counts[key] = (counts[key] || 0) + q;
  });
  return counts;
}

// (A antiga "tabela de estimativa" — D.sepCalculos, funções sepCalc* — foi
// absorvida pela tabela única de Cálculo em 2026-08-28. Ver
// migrarRegrasBaseCalculo em js/regras.js.)

// ─── ESTIMATIVA / SUGESTÃO NA FOLHA (pedido 11-02, igual ao Orçamento) ──────
// Base: consumo real lançado na Estimativa de Bebidas, eventos do mesmo tipo
// (p.tipo → grupo da Estimativa) e com convidados na faixa ±faixaPct%.
//   Estimativa = _rcEstimativaOrc (mesma do Orçamento: últimos N meses + margem).
//   Sugestão   = todo o histórico da mesma faixa, ceil((médio + máximo) ÷ 2), sem margem.
// Só leitura: nada muda na folha até ela clicar no número (sepUsarPrevisao).
function _sepPrevisao(p, conv) {
  if (typeof _rcEstimativaOrc !== 'function' || !(conv > 0)) return null;
  var tipo = p.tipo || '';
  var grupo = ((typeof _rcNormalizarTipo === 'function' && _rcNormalizarTipo(tipo)) || tipo).toUpperCase();
  var est = _rcEstimativaOrc(grupo, conv);
  var faixaPct = est.faixaPct;
  var de = Math.floor(conv * (1 - faixaPct / 100)), ate = Math.ceil(conv * (1 + faixaPct / 100));
  var eventos = _rcGetEventosDasFestas().concat(_rcGetEventos()).filter(function(e) {
    if (grupo && (e.grupo || '').toUpperCase() !== grupo) return false;
    var cv = parseFloat(e.convidados) || 0;
    return cv >= de && cv <= ate;
  });
  var qtys = {};
  eventos.forEach(function(e) {
    Object.keys(e.consumo || {}).forEach(function(nome) {
      var q = parseFloat(e.consumo[nome]) || 0;
      if (q <= 0) return;
      var k = _rcNormEst(nome);
      (qtys[k] || (qtys[k] = [])).push(q);
    });
  });
  var porItem = {};
  Object.keys(qtys).forEach(function(k) {
    var l = qtys[k], mn = Math.min.apply(null, l), mx = Math.max.apply(null, l);
    porItem[k] = { sug: _rcSugestao((mn + mx) / 2, mx), n: l.length, mn: mn, mx: mx };
  });
  return { grupo: grupo, conv: conv, de: de, ate: ate, est: est, sug: { porItem: porItem }, nSug: eventos.length };
}

function _sepPrevLegenda(prev) {
  var box = function(t) {
    return '<div style="padding:8px 14px;font-size:11px;color:var(--text3);border-bottom:1px solid var(--border);background:var(--bg3);line-height:1.5">' + t + '</div>';
  };
  if (!prev) return box('Estimativa / Sugestão: informe os convidados do evento para comparar com o consumo real da Estimativa de Bebidas.');
  return box(
    '<span style="color:var(--green);font-weight:700">Estimativa</span> = mesma do Orçamento: ' + prev.est.nEventos + ' evento(s) ' + _escSep(prev.grupo || 'de qualquer tipo') +
      ' de ' + prev.de + ' a ' + prev.ate + ' convidados nos últimos ' + prev.est.meses + ' meses, + ' + prev.est.margem + '% de margem. ' +
    '<span style="color:var(--blue);font-weight:700">Sugestão</span> = todo o histórico da mesma faixa (' + prev.nSug + ' evento(s)), (médio + máximo) ÷ 2. ' +
    'Clique no número para usar na folha. "—" = item sem consumo lançado nesses eventos.'
  );
}
function _escSep(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }

function _sepPrevCelulas(prev, nome) {
  var cel = function(item, cor, bg, rotulo) {
    if (!item) return '<div style="text-align:center;font-size:11px;color:var(--text3)" title="' + rotulo + ': sem consumo lançado deste item nos eventos da base">—</div>';
    var tit = rotulo + ' — ' + item.n + ' evento(s) · mín. ' + item.mn + ' · máx. ' + item.mx + '. Clique para usar na folha.';
    return '<button type="button" onclick="sepUsarPrevisao(this,' + item.sug + ')" title="' + _escSep(tit) + '" ' +
      'style="width:100%;font-family:var(--mono);font-size:12px;font-weight:700;padding:3px 4px;border-radius:4px;cursor:pointer;border:1px solid ' + cor + ';background:' + bg + ';color:' + cor + '">' + item.sug + '</button>';
  };
  if (!prev) return cel(null, '', '', 'Estimativa') + cel(null, '', '', 'Sugestão');
  return cel(_rcEstimativaDoItem(prev.est, nome), 'var(--green)', 'rgba(60,140,90,.14)', 'Estimativa') +
    cel(_rcEstimativaDoItem(prev.sug, nome), 'var(--blue)', 'rgba(196,98,45,.14)', 'Sugestão');
}

// Põe o valor (em unidades) no campo da linha; item de caixa vira nº de caixas.
function sepUsarPrevisao(btn, valorUn) {
  var linha = btn.parentElement;
  var inp = linha && linha.querySelector('input[data-item]:not([type="hidden"])');
  if (!inp) { if (typeof alert2 === 'function') alert2('Este item segue outro (associação) — a quantidade não é digitada.', 'error'); return; }
  var m = parseInt(inp.getAttribute('data-cxsize'), 10) || 1;
  inp.value = m > 1 ? Math.ceil(valorUn / m) : valorUn;
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.style.borderColor = 'var(--blue)';
}
