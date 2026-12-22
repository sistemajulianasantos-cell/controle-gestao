// ─── FECHAMENTO CLIENTE (pedido 12-14) ──────────────────────────────────────
// Depois que o coordenador faz o fechamento dele no Sistema Separação
// (retorno: consumo, quebras, hora extra, convidados na portaria), monta o
// relatório do que o CLIENTE precisa pagar, no modelo dela ("Dados do
// orçamento" + tabela Fechamento e Quebras + dados bancários).
//
// O que entra (tudo editável na janela antes de imprimir/lançar):
// • Bebidas consignadas consumidas × valor da tabela do contrato
//   (consignadasTexto) ou, sem ela, a revenda do Cadastro de Insumos.
// • Quebras de copos/decoração × reposição do contrato (coposTexto) ou a
//   regra dela (copo 40, caneca 55, porta retrato 80).
// • Hora extra: horas marcadas pelo coordenador × hora extra do contrato.
// • Convidados extras: portaria − contratados × convidado extra do contrato.
// Bebidas do cliente e da Romero não entram (não são cobradas).
//
// Nada é gravado sozinho: "Lançar no Fechamento" abre a janela de Fechamento
// já preenchida e ela confere e salva (regra: sem lançamento automático).

var _fcliContratoId = null;
var _fcliLinhas = [];          // { tipo, item, un, qtd, vunit }
var _fcliFestas = {};          // mês 'AAAA-MM' → festas da Separação
var _fcliMes = null;

var FCLI_TIPOS = [
  ['consignada', 'Bebida consignada', 'produto'],
  ['quebra',     'Quebra',            'peca'],
  ['horaExtra',  'Hora extra',        'servico'],
  ['convExtra',  'Convidado extra',   'servico'],
  ['outro',      'Outro',             'servico'],
];

var FCLI_PAGAMENTO_PADRAO =
  'PIX 14.582.786/0001-07\n\n' +
  'Dados Bancários:\nBanco: Itau\nAgência: 3039\nConta Corrente: 07979-7\nRomero Coquetéis e Eventos\nCNPJ 14.582.786/0001-07\n\n' +
  'Gentileza enviar comprovante de depósito para facilitar a identificação do pagamento.';

var FCLI_MARCACOES = [
  ['{{PROPOSTA}}', 'nº da proposta'],
  ['{{CLIENTE}}', 'nome do cliente'],
  ['{{EMAIL}} / {{TELEFONE}}', 'contato do orçamento'],
  ['{{EVENTO}}', 'ex.: Aniversário 07 anos'],
  ['{{CONVIDADOS}}', 'convidados do contrato'],
  ['{{DATA_EVENTO}}', '07/11/2026'],
  ['{{LOCAL}}', 'local do evento'],
  ['{{#ITENS}}{{ITEM}} {{UNIDADES}} {{VALOR_UNITARIO}} {{VALOR_TOTAL}}{{/ITENS}}', 'uma linha da tabela por item (ponha as 4 marcações na mesma linha da tabela do Word)'],
  ['{{TOTAL}}', 'total a pagar'],
  ['{{VENCIMENTO}}', 'vencimento do fechamento'],
];

function _fcliEsc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function _fcliNorm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim(); }
function _fcliNum(v) { return typeof parseValorBR === 'function' ? (parseValorBR(String(v == null ? '' : v)) || 0) : (parseFloat(String(v).replace(/\./g, '').replace(',', '.')) || 0); }
function _fcliRedondo(n) { return Math.round((Number(n) || 0) * 100) / 100; }
function _fcliQtdTxt(n) { n = Number(n) || 0; return String(Math.round(n * 100) / 100).replace('.', ','); }
function _fcliDataISO(d) { return typeof _reDataISO === 'function' ? _reDataISO(d) : String(d || '').slice(0, 10); }

function _fcliOrcDo(c) {
  var lista = D.orcamentos || [];
  return (c.orcamentoId && lista.find(function(o) { return o.id === c.orcamentoId; })) ||
    lista.find(function(o) { return o.contratoId === c.id; }) || null;
}

// ─── Festas da Separação (só leitura) ───────────────────────────────────────
async function _fcliCarregarMes(mes, forcar) {
  if (!forcar && _fcliFestas[mes]) return _fcliFestas[mes];
  if (typeof window.buscarFestasSeparacaoPeriodo !== 'function') return null;
  if (window.separacaoAuthReady) await window.separacaoAuthReady;
  if (!window.separacaoLogado || !window.separacaoLogado()) return null;
  var p = mes.split('-');
  var res = await window.buscarFestasSeparacaoPeriodo(new Date(+p[0], +p[1] - 1, 1), new Date(+p[0], +p[1], 1));
  if (res) _fcliFestas[mes] = res;
  return res;
}

function _fcliFestaDo(c, festas) {
  if (!festas) return null;
  var porId = festas.find(function(f) { return f.contratoOrigemId === c.id; });
  if (porId) return porId;
  var nome = _fcliNorm(c.nomeEvento || c.nome);
  return festas.find(function(f) {
    return _fcliDataISO(f.data) === c.data && (_fcliNorm(f.nome) === nome || _fcliNorm(f.nome) === _fcliNorm(c.nome));
  }) || null;
}

function _fcliRetornoFeito(f) { return !!f && (f.status === 'galpao' || f.status === 'concluida' || !!f.retornoFim); }

// ─── Preços ─────────────────────────────────────────────────────────────────
function _fcliSemSufixo(nome) { return typeof _reSemSufixo === 'function' ? _reSemSufixo(nome) : String(nome || ''); }
function _fcliForn(item) {
  var f = String(item.fornecimento || '').toLowerCase();
  if (f) return f;
  return typeof _reFornDoNome === 'function' ? _reFornDoNome(item.nome) : '';
}
function _fcliEhCopoOuDecor(item) {
  var ins = typeof buscarInsumoPorNome === 'function' ? buscarInsumoPorNome(_fcliSemSufixo(item.nome)) : null;
  var cat = _fcliNorm((ins && ins.categoria) || item.categoria || '');
  return cat.indexOf('COPO') !== -1 || cat.indexOf('DECOR') !== -1 || /PORTA.?RETRATO|CANECA|TACA|COPO/.test(_fcliNorm(item.nome));
}

// Palavras do nome que importam pra casar "VODKA ABSOLUT 1000ML" com
// "Vodka Absolut – 1000ml" (linha do contrato).
function _fcliPalavras(s) {
  return _fcliNorm(s).replace(/[^A-Z0-9 ]/g, ' ').split(' ').filter(function(w) { return w.length > 1; });
}
function _fcliCasaNome(a, b) {
  var pa = _fcliPalavras(a), pb = _fcliPalavras(b);
  if (!pa.length || !pb.length) return false;
  var menor = pa.length <= pb.length ? pa : pb, maior = menor === pa ? pb : pa;
  return menor.every(function(w) { return maior.indexOf(w) !== -1; });
}

function _fcliPrecoConsignada(c, orc, nome) {
  var limpo = _fcliSemSufixo(nome);
  var linhas = String(c.consignadasTexto || '').split('\n');
  for (var i = 0; i < linhas.length; i++) {
    var p = linhas[i].split('|').map(function(s) { return s.trim(); });
    if (p[0] && p[2] && _fcliCasaNome(p[0], limpo)) { var v = _fcliNum(p[2]); if (v) return v; }
  }
  var ins = typeof buscarInsumoPorNome === 'function' ? buscarInsumoPorNome(limpo) : null;
  var temporada = (orc && orc.calcParams && orc.calcParams.temporada) || 'baixa';
  return ins ? Number(temporada === 'alta' ? ins.revendaAltaTemporada : ins.revendaBaixaTemporada) || 0 : 0;
}

function _fcliPrecoReposicao(c, nome) {
  var limpo = _fcliSemSufixo(nome);
  var linhas = String(c.coposTexto || '').split('\n');
  for (var i = 0; i < linhas.length; i++) {
    var m = /^\s*[-•*]?\s*(.*?)\.?\s*Reposi[çc][ãa]o:\s*(R\$\s*)?([\d.,]+)/i.exec(linhas[i]);
    if (m && _fcliCasaNome(m[1], limpo)) return _fcliNum(m[3]);
  }
  if (typeof _orcContratoValorReposicao === 'function') return _orcContratoValorReposicao(limpo);
  return 40;
}

// ─── Linhas sugeridas a partir do retorno do coordenador ────────────────────
function _fcliLinhasSugeridas(c, festa) {
  var orc = _fcliOrcDo(c);
  var linhas = [];
  var rotulo = function(n) {
    var limpo = _fcliSemSufixo(n);
    return typeof _orcContratoRotuloBebida === 'function' ? _orcContratoRotuloBebida(limpo) : limpo;
  };
  (festa && festa.itens || []).forEach(function(item) {
    var forn = _fcliForn(item);
    var cons = Number(item.qtdConsumida) || 0;
    var queb = Number(item.qtdDanificada) || 0;
    if (forn === 'consignado' && cons > 0) {
      linhas.push({ tipo: 'consignada', item: rotulo(item.nome), un: item.unidade || 'un', qtd: cons, vunit: _fcliPrecoConsignada(c, orc, item.nome) });
    }
    if (queb > 0 && _fcliEhCopoOuDecor(item)) {
      var nome = typeof _propostaNomeProprio === 'function' ? _propostaNomeProprio(_fcliSemSufixo(item.nome)) : _fcliSemSufixo(item.nome);
      linhas.push({ tipo: 'quebra', item: 'Quebra — ' + nome, un: 'un', qtd: queb, vunit: _fcliPrecoReposicao(c, item.nome) });
    }
  });
  if (festa && festa.horaExtra === 'sim') {
    var h = Number(festa.horaExtraHoras) || 0;
    linhas.push({ tipo: 'horaExtra', item: 'Hora extra', un: 'h', qtd: h || 1, vunit: Number(c.horaExtraNum) || _fcliNum(c.horaExtra) });
  }
  var portaria = Number(festa && festa.convidadosPortaria) || 0;
  var contratados = parseInt(c.convidados, 10) || 0;
  if (portaria > contratados && contratados > 0) {
    linhas.push({ tipo: 'convExtra', item: 'Convidados extras (' + portaria + ' na portaria, ' + contratados + ' contratados)', un: 'conv.', qtd: portaria - contratados, vunit: Number(c.convExtra) || 0 });
  }
  return linhas;
}

// ─── Lista (aba "Fechamento cliente" em Festas/Fechamento) ──────────────────
function rFechamentoCliente() {
  var el = document.getElementById('fview-cliente');
  if (!el) return;
  if (!_fcliMes) { var h = new Date(); _fcliMes = h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0'); }
  var festas = _fcliFestas[_fcliMes];
  var hoje = new Date().toISOString().slice(0, 10);
  var contratos = (D.contratos || []).filter(function(c) {
    return c.status !== 'cancelado' && String(c.data || '').slice(0, 7) === _fcliMes && c.data <= hoje;
  }).sort(function(a, b) { return String(a.data).localeCompare(String(b.data)); });
  var fchDe = function(c) { return (D.fechamentos || []).find(function(f) { return f.contratoId === c.id; }); };
  var linhas = contratos.map(function(c) {
    var festa = _fcliFestaDo(c, festas);
    var feito = _fcliRetornoFeito(festa);
    var fch = fchDe(c);
    var sit = !festas ? '<span style="color:var(--text3)">lendo...</span>'
      : !festa ? '<span style="color:var(--text3)">festa não achada na Separação</span>'
      : feito ? '<span style="color:var(--green)">coordenador já fechou</span>'
      : '<span style="color:var(--amber)">coordenador ainda não fechou</span>';
    var fchTxt = fch ? (fch.totalExtras ? fR(fch.totalExtras) + ' · ' + (fch.status === 'pago' ? 'pago' : 'a receber') : 'sem cobrança') : '—';
    return '<tr>' +
      '<td style="padding:10px 12px;font-size:11px;color:var(--text3);white-space:nowrap">' + (fd(c.data) || '—') + '</td>' +
      '<td style="padding:10px 12px"><strong>' + _fcliEsc(c.nomeEvento || c.nome) + '</strong><div style="font-size:10px;color:var(--text3)">' + _fcliEsc(c.nome) + (c.proposta ? ' · ' + _fcliEsc(c.proposta) : '') + '</div></td>' +
      '<td style="padding:10px 12px;font-size:11px">' + sit + '</td>' +
      '<td style="padding:10px 12px;font-size:11px;font-family:var(--mono)">' + fchTxt + '</td>' +
      '<td style="padding:10px 12px"><button class="btn-sm" onclick="fcliAbrir(\'' + c.id + '\')" style="border-color:var(--blue-bg);color:var(--blue)">' + (fch ? 'Abrir fechamento' : 'Montar fechamento') + '</button></td>' +
    '</tr>';
  }).join('');
  var p = _fcliMes.split('-');
  var nomeMes = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'][+p[1] - 1] + ' ' + p[0];
  el.innerHTML = '<div class="sec">' +
    '<div class="sec-head" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
      '<span class="sec-title">Fechamento cliente</span>' +
      '<button class="btn-sm" onclick="fcliMudarMes(-1)" style="background:var(--bg3)">‹</button>' +
      '<strong style="font-size:13px">' + nomeMes + '</strong>' +
      '<button class="btn-sm" onclick="fcliMudarMes(1)" style="background:var(--bg3)">›</button>' +
      '<span style="font-size:11px;color:var(--text3)">O que o cliente paga depois da festa: bebidas consignadas, quebras, hora extra e convidados extras — a partir do fechamento do coordenador.</span>' +
      '<button class="btn-sm" onclick="fcliRecarregar()" style="margin-left:auto;background:var(--bg3)">Atualizar</button>' +
    '</div>' +
    (contratos.length ? '<div style="overflow-x:auto"><table class="table"><thead><tr>' +
      '<th style="padding:10px 12px">Data</th><th style="padding:10px 12px">Evento / Cliente</th><th style="padding:10px 12px">Separação</th><th style="padding:10px 12px">Fechamento</th><th style="padding:10px 12px"></th>' +
      '</tr></thead><tbody>' + linhas + '</tbody></table></div>'
      : '<div style="padding:24px;text-align:center;color:var(--text3)">Nenhum evento até hoje neste mês.</div>') +
  '</div>';
  if (!festas) {
    _fcliCarregarMes(_fcliMes).then(function(r) {
      if (!r) { _fcliFestas[_fcliMes] = []; alert2('Não consegui ler as festas do Sistema Separação — dá pra montar o fechamento à mão.', 'error'); }
      rFechamentoCliente();
    });
  }
}

function fcliMudarMes(d) {
  var p = _fcliMes.split('-');
  var dt = new Date(+p[0], +p[1] - 1 + d, 1);
  _fcliMes = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
  rFechamentoCliente();
}
function fcliRecarregar() { delete _fcliFestas[_fcliMes]; rFechamentoCliente(); }

// ─── Janela do fechamento ───────────────────────────────────────────────────
function _fcliModalEl() {
  var el = document.getElementById('mfch-cliente');
  if (el) return el;
  el = document.createElement('div');
  el.className = 'modal-overlay';
  el.id = 'mfch-cliente';
  el.innerHTML = '<div class="modal" style="max-width:820px;width:96%">' +
    '<div class="modal-head"><span class="modal-title">Fechamento cliente</span>' +
    '<button class="modal-close" onclick="closeM(\'mfch-cliente\')">×</button></div>' +
    '<div id="mfch-cliente-corpo" style="padding:14px 18px;max-height:82vh;overflow:auto"></div></div>';
  document.body.appendChild(el);
  return el;
}

async function fcliAbrir(contratoId) {
  var c = (D.contratos || []).find(function(x) { return x.id === contratoId; });
  if (!c) return;
  _fcliContratoId = contratoId;
  _fcliModalEl();
  var corpo = document.getElementById('mfch-cliente-corpo');
  corpo.innerHTML = '<div style="padding:20px;color:var(--text3)">Lendo o fechamento do coordenador no Sistema Separação...</div>';
  openM('mfch-cliente');
  var festas = null;
  try { festas = await _fcliCarregarMes(String(c.data || '').slice(0, 7)); } catch (e) { console.error(e); }
  var festa = _fcliFestaDo(c, festas);
  var fch = (D.fechamentos || []).find(function(f) { return f.contratoId === c.id; });
  // Fechamento já lançado: abre com os itens dele (o que foi cobrado).
  if (fch && (fch.itens || []).length) {
    var porTipo = { produto: 'consignada', bebida_extra: 'consignada', peca: 'quebra', quebra: 'quebra' };
    _fcliLinhas = fch.itens.map(function(it) {
      var p = typeof _fchParseItem === 'function' ? _fchParseItem(it) : { produto: it.descricao, qtd: 1, valorUnit: it.valor };
      return { tipo: porTipo[it.tipo] || 'outro', item: p.produto, un: it.un || 'un', qtd: p.qtd != null ? p.qtd : 1, vunit: p.valorUnit != null ? p.valorUnit : it.valor };
    });
  } else {
    _fcliLinhas = _fcliLinhasSugeridas(c, festa);
  }
  _fcliRender(c, festa, festas, fch);
}

function _fcliCabecalho(c) {
  var orc = _fcliOrcDo(c);
  var info = function(campo) { return orc && typeof _orcInfo === 'function' ? _orcInfo(orc, campo) : ''; };
  var frase = c.eventoFrase ? String(c.eventoFrase).replace(/^(no|na|nos|nas|em uma?)\s+/i, '') : '';
  var evento = frase ? frase.charAt(0).toUpperCase() + frase.slice(1) : (c.tipo || c.nomeEvento || '');
  // 12-14: padrão de maiúsculas — nome próprio (só a 1ª letra de cada nome);
  // texto digitado todo em MAIÚSCULAS vira nome próprio também.
  var prop = function(s) { return typeof _propostaNomeProprio === 'function' ? _propostaNomeProprio(s) : s; };
  var semGrito = function(s) { s = String(s || ''); return /[a-zà-ú]/.test(s) ? s : prop(s); };
  return {
    proposta: c.proposta || (orc && orc.numeroProposta) || '',
    cliente: prop(c.nome || ''),
    email: info('email') || (orc && orc.email) || '',
    telefone: info('contato') || '',
    evento: semGrito(evento),
    convidados: String(c.convidados || ''),
    data: fd(c.data) || '',
    local: semGrito(c.local || c.enderecoEvento || ''),
  };
}

function _fcliRender(c, festa, festas, fch) {
  var corpo = document.getElementById('mfch-cliente-corpo');
  if (!corpo) return;
  var cab = _fcliCabecalho(c);
  var aviso = !festas ? 'Não consegui ler o Sistema Separação — preencha os itens à mão.'
    : !festa ? 'Não achei a festa deste contrato no Sistema Separação — preencha os itens à mão.'
    : !_fcliRetornoFeito(festa) ? 'O coordenador ainda não concluiu o fechamento desta festa — o que aparece abaixo pode estar incompleto.'
    : '';
  var venc = (fch && fch.vencimento) || (function() { if (!c.data) return ''; var d = new Date(c.data + 'T12:00:00'); d.setDate(d.getDate() + 3); return d.toISOString().slice(0, 10); })();
  var campo = function(id, rot, val) {
    return '<div><label class="lbl">' + rot + '</label><input id="fcli-' + id + '" class="inp" value="' + _fcliEsc(val) + '"></div>';
  };
  var tpl = D.fechamentoClienteTemplateDocx;
  corpo.innerHTML =
    (fch ? '<div style="font-size:11px;color:var(--text3);margin-bottom:10px">Este evento já tem fechamento lançado — os itens abaixo são os dele. <a href="#" onclick="fcliRecalcular();return false" style="color:var(--blue)">Refazer pelo retorno do coordenador</a></div>' : '') +
    (aviso ? '<div style="background:var(--bg3);border-left:3px solid var(--amber);padding:8px 12px;font-size:12px;margin-bottom:12px">' + aviso + '</div>' : '') +
    '<div style="font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">Dados do orçamento</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;margin-bottom:14px">' +
      campo('proposta', 'Proposta', cab.proposta) + campo('evento', 'Evento', cab.evento) +
      campo('cliente', 'Cliente', cab.cliente) + campo('convidados', 'Convidados', cab.convidados) +
      campo('email', 'E-mail', cab.email) + campo('data', 'Data', cab.data) +
      campo('telefone', 'Telefone', cab.telefone) + campo('local', 'Local', cab.local) +
    '</div>' +
    '<div style="font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">Fechamento e quebras</div>' +
    '<div id="fcli-linhas"></div>' +
    '<div style="display:flex;gap:8px;align-items:center;margin:8px 0 14px">' +
      '<button class="btn-sm" onclick="fcliAddLinha()" style="background:var(--bg3)">+ Linha</button>' +
      '<span style="font-size:11px;color:var(--text3)">Preço: consignada = tabela do contrato (ou revenda do Cadastro); quebra = reposição do contrato; hora extra e convidado extra = valores do contrato.</span>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 180px;gap:12px;margin-bottom:14px">' +
      '<div><label class="lbl">Pagamento (sai no fim do documento)</label><textarea id="fcli-pagamento" class="inp" rows="7" style="width:100%;box-sizing:border-box;resize:vertical">' + _fcliEsc(FCLI_PAGAMENTO_PADRAO) + '</textarea></div>' +
      '<div><label class="lbl">Vencimento</label><input id="fcli-venc" class="inp" type="date" value="' + _fcliEsc(venc) + '"></div>' +
    '</div>' +
    '<details style="margin-bottom:14px"><summary style="font-size:12px;color:var(--text2);cursor:pointer">Modelo em Word (opcional)' + (tpl ? ' — ' + _fcliEsc(tpl.nome || 'modelo.docx') : '') + '</summary>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0">' +
        '<label class="btn-sm" style="background:var(--bg3);cursor:pointer">' + (tpl ? 'Substituir modelo' : 'Importar modelo (.docx)') + '<input type="file" accept=".docx" onchange="fcliImportarModelo(this)" style="display:none"></label>' +
        (tpl ? '<button class="btn-sm" onclick="fcliBaixarModelo()" style="background:var(--bg3)">Baixar modelo</button>' : '') +
      '</div>' +
      '<table style="font-size:12px;border-collapse:collapse">' + FCLI_MARCACOES.map(function(m) {
        return '<tr><td style="padding:3px 12px 3px 0;font-family:var(--mono);color:var(--text)">' + _fcliEsc(m[0]) + '</td><td style="padding:3px 0;color:var(--text3)">' + _fcliEsc(m[1]) + '</td></tr>';
      }).join('') + '</table>' +
    '</details>' +
    '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">' +
      '<button class="btn" onclick="fcliImprimir()" style="background:var(--bg3)">Imprimir / PDF</button>' +
      '<button class="btn" onclick="fcliGerarWord()" style="background:var(--green-solid);color:#fff" title="' + (tpl ? 'Usa o modelo Word importado' : 'Word no papel timbrado da Romero') + '">Gerar Word</button>' +
      '<button class="btn" onclick="fcliLancar()" style="background:var(--blue-solid);color:#fff" title="Abre a janela de Fechamento já preenchida — você confere e salva">' + (fch ? 'Atualizar no Fechamento' : 'Lançar no Fechamento') + '</button>' +
    '</div>';
  corpo._festa = festa; corpo._festas = festas;
  _fcliRenderLinhas();
}

function fcliRecalcular() {
  var c = (D.contratos || []).find(function(x) { return x.id === _fcliContratoId; });
  var corpo = document.getElementById('mfch-cliente-corpo');
  if (!c || !corpo) return;
  _fcliLerLinhas();
  _fcliLinhas = _fcliLinhasSugeridas(c, corpo._festa);
  _fcliRenderLinhas();
}

function _fcliRenderLinhas() {
  var el = document.getElementById('fcli-linhas');
  if (!el) return;
  var grid = 'display:grid;grid-template-columns:150px 1fr 70px 60px 100px 100px 24px;gap:6px;align-items:center';
  var total = 0;
  el.innerHTML =
    '<div style="' + grid + ';font-size:10px;font-weight:700;color:var(--text3);text-transform:uppercase;padding:0 0 4px">' +
      '<span>Tipo</span><span>Item</span><span style="text-align:right">Unidades</span><span>Un.</span><span style="text-align:right">Valor unit.</span><span style="text-align:right">Total</span><span></span></div>' +
    (_fcliLinhas.length ? _fcliLinhas.map(function(l, i) {
      var t = _fcliRedondo((Number(l.qtd) || 0) * (Number(l.vunit) || 0));
      total += t;
      return '<div style="' + grid + ';padding:3px 0;border-top:1px solid var(--border)">' +
        '<select class="inp" data-fcli="tipo" data-i="' + i + '" style="font-size:11px;padding:4px">' + FCLI_TIPOS.map(function(tp) {
          return '<option value="' + tp[0] + '"' + (tp[0] === l.tipo ? ' selected' : '') + '>' + tp[1] + '</option>';
        }).join('') + '</select>' +
        '<input class="inp" data-fcli="item" data-i="' + i + '" value="' + _fcliEsc(l.item) + '" style="font-size:12px;padding:4px 6px">' +
        '<input class="inp" data-fcli="qtd" data-i="' + i + '" value="' + _fcliEsc(_fcliQtdTxt(l.qtd)) + '" oninput="fcliAtualizarTotal()" style="font-size:12px;padding:4px 6px;text-align:right">' +
        '<input class="inp" data-fcli="un" data-i="' + i + '" value="' + _fcliEsc(l.un) + '" style="font-size:12px;padding:4px 6px">' +
        '<input class="inp" data-fcli="vunit" data-i="' + i + '" value="' + _fcliEsc((Number(l.vunit) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) + '" oninput="fcliAtualizarTotal()" style="font-size:12px;padding:4px 6px;text-align:right">' +
        '<span data-fcli-total="' + i + '" style="font-family:var(--mono);font-size:12px;text-align:right">' + fR(t) + '</span>' +
        '<span onclick="fcliRemoverLinha(' + i + ')" style="cursor:pointer;color:var(--red);font-size:16px;text-align:center" title="Remover">×</span>' +
      '</div>';
    }).join('') : '<div style="font-size:12px;color:var(--text3);padding:8px 0">Nada a cobrar encontrado no retorno do coordenador. Use + Linha para incluir algo.</div>') +
    '<div style="display:flex;justify-content:flex-end;gap:12px;padding-top:8px;border-top:1px solid var(--border2);font-size:13px">' +
      '<strong>TOTAL</strong><strong id="fcli-total" style="font-family:var(--mono);min-width:100px;text-align:right">' + fR(total) + '</strong></div>';
}

function _fcliLerLinhas() {
  document.querySelectorAll('#fcli-linhas [data-fcli]').forEach(function(inp) {
    var i = +inp.dataset.i, k = inp.dataset.fcli;
    if (!_fcliLinhas[i]) return;
    _fcliLinhas[i][k] = (k === 'qtd' || k === 'vunit') ? _fcliNum(inp.value) : inp.value;
  });
}

function fcliAtualizarTotal() {
  _fcliLerLinhas();
  var total = 0;
  _fcliLinhas.forEach(function(l, i) {
    var t = _fcliRedondo((Number(l.qtd) || 0) * (Number(l.vunit) || 0));
    total += t;
    var el = document.querySelector('[data-fcli-total="' + i + '"]');
    if (el) el.textContent = fR(t);
  });
  var tot = document.getElementById('fcli-total');
  if (tot) tot.textContent = fR(total);
}

function fcliAddLinha() { _fcliLerLinhas(); _fcliLinhas.push({ tipo: 'outro', item: '', un: 'un', qtd: 1, vunit: 0 }); _fcliRenderLinhas(); }
function fcliRemoverLinha(i) { _fcliLerLinhas(); _fcliLinhas.splice(i, 1); _fcliRenderLinhas(); }

function _fcliDados() {
  _fcliLerLinhas();
  var v = function(id) { return ((document.getElementById('fcli-' + id) || {}).value || '').trim(); };
  var itens = _fcliLinhas.filter(function(l) { return String(l.item || '').trim(); }).map(function(l) {
    return { tipo: l.tipo, item: String(l.item).trim(), un: l.un, qtd: Number(l.qtd) || 0, vunit: Number(l.vunit) || 0, total: _fcliRedondo((Number(l.qtd) || 0) * (Number(l.vunit) || 0)) };
  });
  return {
    proposta: v('proposta'), cliente: v('cliente'), email: v('email'), telefone: v('telefone'),
    evento: v('evento'), convidados: v('convidados'), data: v('data'), local: v('local'),
    pagamento: ((document.getElementById('fcli-pagamento') || {}).value || ''),
    vencimento: v('venc'),
    itens: itens,
    total: _fcliRedondo(itens.reduce(function(s, l) { return s + l.total; }, 0)),
  };
}

// ─── Imprimir (modelo dela, papel timbrado) ─────────────────────────────────
function fcliImprimir() {
  var d = _fcliDados();
  var w = window.open('', '_blank');
  if (!w) { alert2('O navegador bloqueou a janela. Permita pop-ups para imprimir.', 'error'); return; }
  var e = _fcliEsc;
  var qtd = function(l) { return _fcliQtdTxt(l.qtd) + (l.un && l.un !== 'un' ? ' ' + e(l.un) : ''); };
  var linhas = d.itens.map(function(l, i) {
    var cls = i % 2 ? 'b' : 'a';
    return '<tr><td class="it">' + e(l.item) + '</td><td class="' + cls + ' c">' + qtd(l) + '</td><td class="' + cls + ' r">' + fR(l.vunit) + '</td><td class="' + cls + ' r">' + fR(l.total) + '</td></tr>';
  }).join('') || '<tr><td class="it">&nbsp;</td><td class="a"></td><td class="a r">R$</td><td class="a r">R$</td></tr>';
  var titulo = nomeArquivoPadrao(d.proposta, 'FECHAMENTO ' + (d.cliente || ''), ((D.contratos || []).find(function(x) { return x.id === _fcliContratoId; }) || {}).data).replace(/\.docx$/, '');
  var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + e(String(titulo).replace(/\.$/, '')) + '</title><style>' +
    '@page{size:A4;margin:14mm 16mm}' +
    'body{font-family:Arial,Helvetica,sans-serif;color:#222;font-size:12px}' +
    'h1{font-family:Georgia,"Times New Roman",serif;font-size:19px;margin:0 0 12px;color:#333}' +
    '.dados{border-collapse:collapse;width:100%;margin:0 0 28px;font-size:11px}' +
    '.dados td{border:1px dashed #666;padding:5px 7px;width:50%;vertical-align:top}' +
    '.fch{margin:0 0 16px 18px;line-height:1.05}' +
    '.fch .l1{font-size:24px;letter-spacing:1px;color:#555;font-weight:300}' +
    '.fch .l2{font-size:24px;letter-spacing:1px;color:#333;font-weight:700}' +
    '.fch .tri{display:inline-block;width:0;height:0;border-left:10px solid transparent;border-right:10px solid transparent;border-top:12px solid #e8791e;margin-left:10px;vertical-align:middle}' +
    'table.t{border-collapse:collapse;margin:0 0 0 30px;width:calc(100% - 30px)}' +
    'table.t th{font-family:"Times New Roman",serif;font-size:12px;border:1px solid #333;padding:4px 6px;background:#eceeea}' +
    'table.t th.it{border:1px dashed #555;background:#fff;vertical-align:top}' +
    'table.t td{border:1px solid #333;padding:3px 6px;height:15px}' +
    'table.t td.it{border:1px dashed #555;background:#fff}' +
    'td.a{background:#a3b19a}td.b{background:#cfd8cb}td.c{text-align:center}td.r{text-align:right}' +
    'td.tl{border:none!important;text-align:right;font-family:"Times New Roman",serif;font-weight:700}' +
    '.pag{white-space:pre-wrap;margin:60px 0 0 40px;font-size:12px;line-height:1.35}' +
    '</style></head><body>' +
    '<h1>DADOS DO ORÇAMENTO</h1>' +
    '<table class="dados">' + // 12-15: quadro tracejado, igual ao modelo dela
      '<tr><td><b>Proposta:</b> ' + e(d.proposta) + '</td>' + '<td><b>Evento:</b> ' + e(d.evento) + '</td></tr>' +
      '<tr><td><b>Cliente:</b> ' + e(d.cliente) + '</td>' + '<td><b>Convidados:</b> ' + e(d.convidados) + '</td></tr>' +
      '<tr><td><b>E-mail:</b> ' + e(d.email) + '</td>' + '<td><b>Data:</b> ' + e(d.data) + '</td></tr>' +
      '<tr><td><b>Telefone:</b> ' + e(d.telefone) + '</td>' + '<td><b>Local:</b> ' + e(d.local) + '</td></tr>' +
    '</table>' +
    '<div class="fch"><div class="l1">FECHAMENTO</div><div class="l2">E QUEBRAS<span class="tri"></span></div></div>' +
    '<table class="t"><tr><th class="it">ITENS</th><th>UNIDADES</th><th>VALOR UNITÁRIO</th><th>VALOR TOTAL</th></tr>' + linhas +
      '<tr><td class="tl" colspan="3">TOTAL</td><td class="a r"><strong>' + fR(d.total) + '</strong></td></tr></table>' +
    (d.vencimento ? '<div style="margin:14px 0 0 30px">Vencimento: <strong>' + e(fd(d.vencimento)) + '</strong></div>' : '') +
    '<div class="pag">' + e(d.pagamento) + '</div>' +
    '<script>window.onload=function(){setTimeout(function(){window.print()},400)}<\/script>' +
    '</body></html>';
  w.document.write(html);
  w.document.close();
  if (typeof timbrarJanela === 'function') timbrarJanela(w);
}

// ─── Modelo Word (opcional) ─────────────────────────────────────────────────
function fcliImportarModelo(inputEl) {
  var file = inputEl.files && inputEl.files[0];
  if (!file) return;
  if (file.size > 15 * 1024 * 1024) { alert2('Arquivo grande demais para o modelo.', 'error'); inputEl.value = ''; return; }
  var reader = new FileReader();
  reader.onload = function(ev) {
    var bytes = new Uint8Array(ev.target.result), bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    D.fechamentoClienteTemplateDocx = { base64: btoa(bin), nome: file.name, tamanho: file.size, importadoEm: new Date().toISOString() };
    sv('fechamentoClienteTemplateDocx');
    alert2('Modelo do fechamento importado!');
    _fcliLerLinhas();
    var corpo = document.getElementById('mfch-cliente-corpo');
    var c = (D.contratos || []).find(function(x) { return x.id === _fcliContratoId; });
    var linhas = _fcliLinhas.slice();
    if (c && corpo) { _fcliRender(c, corpo._festa, corpo._festas, (D.fechamentos || []).find(function(f) { return f.contratoId === c.id; })); _fcliLinhas = linhas; _fcliRenderLinhas(); }
  };
  reader.onerror = function() { alert2('Erro ao ler o arquivo.', 'error'); };
  reader.readAsArrayBuffer(file);
  inputEl.value = '';
}

function fcliBaixarModelo() {
  var tpl = D.fechamentoClienteTemplateDocx;
  if (!tpl || !tpl.base64) return;
  var bytes = Uint8Array.from(atob(tpl.base64), function(ch) { return ch.charCodeAt(0); });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
  a.download = /\.docx$/i.test(tpl.nome || '') ? tpl.nome : 'Modelo fechamento.docx';
  a.click();
  URL.revokeObjectURL(a.href);
}

async function fcliGerarWord() {
  var tpl = D.fechamentoClienteTemplateDocx;
  if (!window.PizZip || (tpl && !window.Docxtemplater)) { alert2('Bibliotecas de geração de Word ainda não carregaram — aguarde e tente novamente.', 'error'); return; }
  var d = _fcliDados();
  var c = (D.contratos || []).find(function(x) { return x.id === _fcliContratoId; }) || {};
  if (!tpl || !tpl.base64) {
    try {
      var z = await _fcliDocxPadrao(d);
      var nome = nomeArquivoPadrao(d.proposta, 'FECHAMENTO ' + (d.cliente || ''), c.data);
      if (typeof docxDefinirTitulo === 'function') docxDefinirTitulo(z, nome);
      var bl = new Blob([z.generate({ type: 'arraybuffer' })], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
      var lk = document.createElement('a');
      lk.href = URL.createObjectURL(bl); lk.download = nome; lk.click(); URL.revokeObjectURL(lk.href);
    } catch (e) { console.error(e); alert2('Erro ao gerar o Word: ' + ((e && e.message) || e), 'error'); }
    return;
  }
  try {
    var zip = new PizZip(Uint8Array.from(atob(tpl.base64), function(ch) { return ch.charCodeAt(0); }));
    var texto = (zip.file('word/document.xml') || { asText: function() { return ''; } }).asText().replace(/<[^>]+>/g, '');
    var opts = { paragraphLoop: true, linebreaks: true, nullGetter: function(part) { return part && !part.module && part.value ? '[' + part.value + '?]' : ''; } };
    if (texto.indexOf('{{') !== -1) opts.delimiters = { start: '{{', end: '}}' };
    opts.parser = function(tag) {
      var chave = typeof _propostaNormTag === 'function' ? _propostaNormTag(tag) : tag;
      return { get: function(scope) {
        if (tag === '.') return scope;
        if (scope == null || typeof scope !== 'object') return undefined;
        return scope[tag] !== undefined ? scope[tag] : scope[chave];
      } };
    };
    var itens = d.itens.map(function(l) {
      return { ITEM: l.item, UNIDADES: _fcliQtdTxt(l.qtd) + (l.un && l.un !== 'un' ? ' ' + l.un : ''), VALOR_UNITARIO: fR(l.vunit), VALOR_TOTAL: fR(l.total) };
    });
    var docx = new Docxtemplater(zip, opts);
    docx.render({
      PROPOSTA: d.proposta, NUMERO_PROPOSTA: d.proposta, CLIENTE: d.cliente, NOME_CLIENTE: d.cliente,
      EMAIL: d.email, TELEFONE: d.telefone, CONTATO: d.telefone, EVENTO: d.evento,
      CONVIDADOS: d.convidados, DATA_EVENTO: d.data, DATA: d.data, LOCAL: d.local, LOCAL_EVENTO: d.local,
      ITENS: itens, ITENS_LISTA: itens, TOTAL: fR(d.total), VALOR_TOTAL_GERAL: fR(d.total),
      VENCIMENTO: d.vencimento ? fd(d.vencimento) : '', PAGAMENTO: d.pagamento,
    });
    var nomeArq = nomeArquivoPadrao(d.proposta, 'FECHAMENTO ' + (d.cliente || ''), c.data);
    if (typeof docxDefinirTitulo === 'function') docxDefinirTitulo(docx.getZip(), nomeArq);
    var blob = new Blob([docx.getZip().generate({ type: 'arraybuffer' })], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nomeArq;
    a.click();
    URL.revokeObjectURL(a.href);
  } catch (e) {
    console.error(e);
    alert2('Erro no modelo do fechamento: ' + ((e && e.message) || e) + '. Confira as marcações no Word e importe de novo.', 'error');
  }
}

// ─── Lançar no Fechamento (ela confere e salva na janela de sempre) ─────────
function fcliLancar() {
  var d = _fcliDados();
  var c = (D.contratos || []).find(function(x) { return x.id === _fcliContratoId; });
  if (!c) return;
  if (d.itens.some(function(l) { return !(l.vunit > 0) || !(l.qtd > 0); })) {
    alert2('Tem linha sem quantidade ou sem valor unitário — preencha ou remova antes de lançar.', 'error');
    return;
  }
  var tipoFch = {};
  FCLI_TIPOS.forEach(function(t) { tipoFch[t[0]] = t[2]; });
  var itens = d.itens.map(function(l) {
    return { tipo: tipoFch[l.tipo] || 'servico', descricao: l.item, qtd: l.qtd, valorUnit: l.vunit, valor: l.total, un: l.un };
  });
  var fch = (D.fechamentos || []).find(function(f) { return f.contratoId === c.id; });
  closeM('mfch-cliente');
  if (fch) editarFechamento(fch.id); else novoFechamento(c.id);
  _fchItens = itens;
  var venc = document.getElementById('fch-modal-venc');
  if (venc && d.vencimento) venc.value = d.vencimento;
  if (!itens.length) {
    var sem = document.getElementById('fch-sem-cobranca');
    if (sem) { sem.checked = true; if (typeof fchToggleSemCobranca === 'function') fchToggleSemCobranca(); }
  }
  _rFchItens();
}

// ─── Word padrão (sem modelo importado) — pedido 12-14 ──────────────────────
// Monta o .docx do zero no desenho do modelo dela: logo do papel timbrado no
// cabeçalho e no rodapé de toda página, Dados do orçamento em 2 colunas,
// "FECHAMENTO / E QUEBRAS", tabela com linhas alternadas e o pagamento.
function _fcliX(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

async function _fcliImagem(caminho) {
  try {
    var r = await fetch(caminho);
    if (!r.ok) return null;
    var buf = await r.arrayBuffer();
    var url = URL.createObjectURL(new Blob([buf]));
    var dim = await new Promise(function(ok) {
      var im = new Image();
      im.onload = function() { ok({ w: im.naturalWidth, h: im.naturalHeight }); };
      im.onerror = function() { ok(null); };
      im.src = url;
    });
    URL.revokeObjectURL(url);
    return dim ? { buf: buf, w: dim.w, h: dim.h } : null;
  } catch (e) { return null; }
}

function _fcliDrawing(rid, id, larguraMm, img) {
  var cx = Math.round(larguraMm * 36000), cy = Math.round(cx * img.h / img.w);
  return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/>' +
    '<wp:docPr id="' + id + '" name="Logo ' + id + '"/>' +
    '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
    '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="' + id + '" name="logo' + id + '.png"/><pic:cNvPicPr/></pic:nvPicPr>' +
    '<pic:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
    '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>' +
    '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
}

async function _fcliDocxPadrao(d) {
  var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  var X = _fcliX;
  // run: texto com formatação
  var run = function(t, o) {
    o = o || {};
    var rpr = (o.font ? '<w:rFonts w:ascii="' + o.font + '" w:hAnsi="' + o.font + '" w:cs="' + o.font + '"/>' : '') +
      (o.b ? '<w:b/>' : '') + (o.cor ? '<w:color w:val="' + o.cor + '"/>' : '') +
      (o.sz ? '<w:sz w:val="' + o.sz + '"/><w:szCs w:val="' + o.sz + '"/>' : '') + (o.esp ? '<w:spacing w:val="' + o.esp + '"/>' : '');
    return '<w:r>' + (rpr ? '<w:rPr>' + rpr + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + X(t) + '</w:t></w:r>';
  };
  var par = function(runs, o) {
    o = o || {};
    var ppr = '<w:spacing w:before="' + (o.antes || 0) + '" w:after="' + (o.depois || 0) + '" w:line="' + (o.linha || 260) + '" w:lineRule="auto"/>' +
      (o.ind ? '<w:ind w:left="' + o.ind + '"/>' : '') + (o.al ? '<w:jc w:val="' + o.al + '"/>' : '') + (o.junto ? '<w:keepNext/>' : '');
    return '<w:p><w:pPr>' + ppr + '</w:pPr>' + (runs || '') + '</w:p>';
  };
  var borda = function(tipo) {
    var b = function(lado) {
      return tipo === 'none' ? '<w:' + lado + ' w:val="nil"/>' : '<w:' + lado + ' w:val="' + (tipo === 'dash' ? 'dashed' : 'single') + '" w:sz="6" w:space="0" w:color="' + (tipo === 'dash' ? '666666' : '333333') + '"/>';
    };
    return '<w:tcBorders>' + b('top') + b('left') + b('bottom') + b('right') + '</w:tcBorders>';
  };
  var cel = function(w, conteudo, o) {
    o = o || {};
    return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + borda(o.borda || 'single') +
      (o.fundo ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.fundo + '"/>' : '') +
      '<w:tcMar><w:top w:w="50" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar>' +
      '<w:vAlign w:val="center"/></w:tcPr>' + conteudo + '</w:tc>';
  };
  var tabela = function(larguras, linhas, ind) {
    return '<w:tbl><w:tblPr><w:tblW w:w="' + larguras.reduce(function(s, x) { return s + x; }, 0) + '" w:type="dxa"/>' +
      (ind ? '<w:tblInd w:w="' + ind + '" w:type="dxa"/>' : '') + '<w:tblLayout w:type="fixed"/></w:tblPr>' +
      '<w:tblGrid>' + larguras.map(function(x) { return '<w:gridCol w:w="' + x + '"/>'; }).join('') + '</w:tblGrid>' +
      linhas.map(function(l) { return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + l + '</w:tr>'; }).join('') + '</w:tbl>';
  };
  var TXT = 9638; // A4 − margens de 2 cm

  // Dados do orçamento: 2 colunas sem borda, rótulo em negrito.
  var dado = function(rot, val) { return par(run(rot + ': ', { b: true, sz: 18 }) + run(val || '', { sz: 18 }), { antes: 40, depois: 40 }); };
  var pares = [['Proposta', d.proposta, 'Evento', d.evento], ['Cliente', d.cliente, 'Convidados', d.convidados],
    ['E-mail', d.email, 'Data', d.data], ['Telefone', d.telefone, 'Local', d.local]];
  var dados = tabela([4700, TXT - 4700], pares.map(function(p) {
    return cel(4700, dado(p[0], p[1]), { borda: 'dash' }) + cel(TXT - 4700, dado(p[2], p[3]), { borda: 'dash' }); // 12-15: quadro tracejado, igual ao modelo dela
  }));

  // Tabela de itens (larguras do modelo: item largo, 3 colunas de número).
  var W = [4238, 1500, 1900, 2000];
  var th = function(w, t, dash) { return cel(w, par(run(t, { b: true, font: 'Times New Roman', sz: 20 }), { al: 'center' }), { borda: dash ? 'dash' : 'single', fundo: dash ? null : 'ECEEEA' }); };
  var linhasItens = [th(W[0], 'ITENS', true) + th(W[1], 'UNIDADES') + th(W[2], 'VALOR UNITÁRIO') + th(W[3], 'VALOR TOTAL')];
  var itens = d.itens.length ? d.itens : [{ item: '', qtd: '', un: '', vunit: null, total: null }];
  itens.forEach(function(l, i) {
    var fundo = i % 2 ? 'CFD8CB' : 'A3B19A';
    var qtd = l.qtd === '' ? '' : _fcliQtdTxt(l.qtd) + (l.un && l.un !== 'un' ? ' ' + l.un : '');
    linhasItens.push(
      cel(W[0], par(run(l.item)), { borda: 'dash' }) +
      cel(W[1], par(run(qtd), { al: 'center' }), { fundo: fundo }) +
      cel(W[2], par(run(l.vunit == null ? 'R$' : fR(l.vunit)), { al: 'right' }), { fundo: fundo }) +
      cel(W[3], par(run(l.total == null ? 'R$' : fR(l.total)), { al: 'right' }), { fundo: fundo }));
  });
  linhasItens.push(
    '<w:tc><w:tcPr><w:tcW w:w="' + (W[0] + W[1] + W[2]) + '" w:type="dxa"/><w:gridSpan w:val="3"/>' + borda('none') + '<w:vAlign w:val="center"/></w:tcPr>' +
      par(run('TOTAL', { b: true, font: 'Times New Roman', sz: 20 }), { al: 'right' }) + '</w:tc>' +
    cel(W[3], par(run(fR(d.total), { b: true }), { al: 'right' }), { fundo: 'A3B19A' }));

  var corpo =
    par(run('DADOS DO ORÇAMENTO', { b: true, font: 'Georgia', sz: 30, cor: '333333' }), { depois: 160 }) +
    dados +
    par(run('FECHAMENTO', { font: 'Arial', sz: 44, cor: '555555', esp: 10 }), { antes: 480, linha: 240, junto: true }) +
    par(run('E QUEBRAS', { b: true, font: 'Arial', sz: 44, cor: '333333', esp: 10 }) + run('  ▼', { sz: 26, cor: 'E8791E' }), { depois: 200, linha: 240, junto: true }) +
    tabela(W, linhasItens) +
    (d.vencimento ? par(run('Vencimento: ', { b: true }) + run(fd(d.vencimento)), { antes: 200 }) : '') +
    par('', { antes: 300 }) +
    String(d.pagamento || '').split('\n').map(function(l) { return par(run(l), { depois: 20 }); }).join('');

  var topo = await _fcliImagem('icons/folha-logo-topo.png');
  var rodape = await _fcliImagem('icons/folha-logo-rodape.png');
  var zip = new PizZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
    '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
  zip.file('docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Fechamento</dc:title><dc:creator>Romero Coquetéis</dc:creator></cp:coreProperties>');
  zip.file('word/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:color w:val="222222"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="260" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>');
  zip.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rIdSt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '<Relationship Id="rIdHd" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' +
    '<Relationship Id="rIdFt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>');
  var relImg = function(nome) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      (nome ? '<Relationship Id="rIdImg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + nome + '"/>' : '') + '</Relationships>';
  };
  if (topo) zip.file('word/media/logo-topo.png', topo.buf);
  if (rodape) zip.file('word/media/logo-rodape.png', rodape.buf);
  zip.file('word/_rels/header1.xml.rels', relImg(topo ? 'logo-topo.png' : ''));
  zip.file('word/_rels/footer1.xml.rels', relImg(rodape ? 'logo-rodape.png' : ''));
  zip.file('word/header1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ' + NS + '>' +
    '<w:p><w:pPr><w:spacing w:after="0"/></w:pPr>' + (topo ? _fcliDrawing('rIdImg', 1, 20, topo) : '') + '</w:p></w:hdr>');
  zip.file('word/footer1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ' + NS + '>' +
    '<w:p><w:pPr><w:spacing w:after="0"/><w:jc w:val="right"/></w:pPr>' + (rodape ? _fcliDrawing('rIdImg', 2, 34, rodape) : '') + '</w:p></w:ftr>');
  zip.file('word/document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + NS + '><w:body>' + corpo +
    '<w:sectPr><w:headerReference w:type="default" r:id="rIdHd"/><w:footerReference w:type="default" r:id="rIdFt"/>' +
    '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="2250" w:right="1134" w:bottom="1700" w:left="1134" w:header="567" w:footer="500" w:gutter="0"/></w:sectPr>' +
    '</w:body></w:document>');
  return zip;
}
