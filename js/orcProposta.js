// ─── PROPOSTA EM PDF (aba do Orçamento) ──────────────────────────────────────
// Gera um documento de proposta comercial pra enviar ao cliente, a partir dos
// dados já preenchidos no orçamento. Ela escolhe quais campos/páginas
// aparecem (padrão + ajuste por orçamento) e o PDF sai pela tela de impressão
// do navegador — mesmo padrão já usado em Equipe/Despesas/Nav (window.print).

var PROPOSTA_CAMPOS = [
  { id: 'capa_numero',      grupo: 'Capa',         label: 'Número da proposta',              default: true },
  { id: 'capa_telefone',    grupo: 'Capa',         label: 'Telefone do cliente',             default: true },
  { id: 'capa_tipoEvento',  grupo: 'Capa',         label: 'Tipo de evento',                  default: true },
  { id: 'capa_local',       grupo: 'Capa',         label: 'Local do evento',                 default: true },
  { id: 'capa_convidados',  grupo: 'Capa',         label: 'Número de convidados',            default: true },
  { id: 'pag_institucional',grupo: 'Páginas',      label: 'Página institucional (sobre a Romero)', default: true },
  { id: 'pag_cardapio',     grupo: 'Páginas',      label: 'Sugestão de cardápio',            default: true },
  { id: 'pag_equipe',       grupo: 'Páginas',      label: 'Página da equipe',                default: true },
  { id: 'pag_complementos', grupo: 'Páginas',      label: 'Complementos (upsells)',          default: true },
  { id: 'pag_contato',      grupo: 'Páginas',      label: 'Página de contato',               default: true },
  { id: 'inv_essencial',    grupo: 'Investimento', label: 'Valor — Pacote Essencial',        default: true },
  { id: 'inv_completo',     grupo: 'Investimento', label: 'Valor — Pacote Completo',         default: true },
  { id: 'inv_destilados',   grupo: 'Investimento', label: 'Lista de destilados (só no Completo)', default: true },
  { id: 'inv_pagamento',    grupo: 'Investimento', label: 'Forma de pagamento',              default: true },
  { id: 'inv_tempoFesta',   grupo: 'Investimento', label: 'Tempo de festa / hora extra',     default: true },
];

function _propostaValor(orc, id) {
  var campo   = PROPOSTA_CAMPOS.find(function(c) { return c.id === id; });
  var def     = campo ? campo.default : true;
  var padrao  = (D.orcPrecos && D.orcPrecos.propostaConfigPadrao) || {};
  var overrid = (orc && orc.propostaConfig) || {};
  if (overrid[id] != null) return !!overrid[id];
  if (padrao[id]  != null) return !!padrao[id];
  return def;
}

function _propostaEsc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function _propostaLocalLabel(p) {
  var localKey = (typeof _migrarLocalOrcamento === 'function') ? _migrarLocalOrcamento(p) : (p.local || 'area_central');
  var LOCAIS = (typeof REGIOES_LOCAL !== 'undefined')
    ? Object.fromEntries(REGIOES_LOCAL.map(function(r) { return [r.key, r.label]; }))
    : { area_central: 'Área Central BH', jardim_canada: 'Jardim Canadá / C. Nova', reg_metro: 'Região Metropolitana' };
  return LOCAIS[localKey] || localKey;
}

function _propostaTipoLabel(p) {
  var t = (typeof buscarTipoEventoPorId === 'function') ? buscarTipoEventoPorId(p.tipoEvento || 'outros') : null;
  return (t && t.nome) || (p.tipoEvento || 'Evento');
}

// Campos do cabeçalho do orçamento (Solicitado por, Contato, Local do evento,
// Hora…) — mesma leitura da tela (_orcInfo, js/orcamento.js), que busca na
// Solicitação vinculada. Antes a proposta lia a região de preço como "Local"
// e um telefone separado digitado só na aba Proposta.
function _propostaInfo(orc, campo) {
  return (typeof _orcInfo === 'function') ? _orcInfo(orc, campo) : (orc[campo] || '');
}

function _propostaLocalEvento(orc) {
  return _propostaFrase(_propostaInfo(orc, 'localEvento') || _propostaLocalLabel(orc.calcParams || {}));
}

// Número inteiro por extenso: 6 → "seis", 12500 → "doze mil e quinhentos".
function _propostaNumExtenso(n) {
  var UN = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze',
    'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
  var DZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
  var CT = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
  function ate999(n) {
    if (n === 100) return 'cem';
    var partes = [], c = Math.floor(n / 100), r = n % 100;
    if (c) partes.push(CT[c]);
    if (r) partes.push(r < 20 ? UN[r] : DZ[Math.floor(r / 10)] + (r % 10 ? ' e ' + UN[r % 10] : ''));
    return partes.join(' e ');
  }
  function inteiro(n) {
    var mi = Math.floor(n / 1e6), mil = Math.floor(n / 1000) % 1000, resto = n % 1000;
    var grupos = [];
    if (mi)  grupos.push(mi === 1 ? 'um milhão' : ate999(mi) + ' milhões');
    if (mil) grupos.push(mil === 1 ? 'mil' : ate999(mil) + ' mil');
    if (resto) grupos.push(ate999(resto));
    if (grupos.length < 2) return grupos[0] || 'zero';
    // "e" antes do último grupo quando ele é redondo ou < 100
    // (doze mil e quinhentos / doze mil trezentos e cinquenta).
    var ultimo = grupos.pop();
    var ultimoN = resto || mil;
    var usaE = ultimoN < 100 || ultimoN % 100 === 0;
    return grupos.join(' ') + (usaE ? ' e ' : ' ') + ultimo;
  }
  return inteiro(Math.floor(Number(n) || 0));
}

// Valor por extenso em reais: 12500 → "doze mil e quinhentos reais".
function _propostaExtenso(valor) {
  var cents = Math.round((Number(valor) || 0) * 100);
  var reais = Math.floor(cents / 100), cent = cents % 100;
  var txtReais = '';
  if (reais) txtReais = _propostaNumExtenso(reais) + (reais % 1e6 === 0 ? ' de reais' : (reais === 1 ? ' real' : ' reais'));
  var txtCent = cent ? _propostaNumExtenso(cent) + (cent === 1 ? ' centavo' : ' centavos') : '';
  return [txtReais, txtCent].filter(Boolean).join(' e ') || 'zero reais';
}

function _propostaValorTexto(v) {
  return fR(v) + ' (' + _propostaExtenso(v) + ')';
}

// Campo "Hora" do cabeçalho = duração da festa (ex: 06:00 = 6 horas). Chega
// em vários formatos (digitado "06:00", "6", ou da planilha "6:00:00 AM").
function _propostaHoraCabecalho(orc) {
  var t = String(_propostaInfo(orc, 'hora') || '').trim();
  var m = /(\d{1,2})(?:\s*[:hH]\s*(\d{2}))?(?::\d{2})?\s*(AM|PM)?/i.exec(t);
  if (!m) return null;
  var h = parseInt(m[1], 10), min = parseInt(m[2] || '0', 10);
  if (m[3] && /pm/i.test(m[3]) && h < 12) h += 12;
  if (m[3] && /am/i.test(m[3]) && h === 12) h = 0;
  return { h: h, min: min, texto: String(h).padStart(2, '0') + ':' + String(min).padStart(2, '0') };
}

// Tempo de festa: a Hora do cabeçalho, quando preenchida (é o que o cliente
// pediu); senão a duração prevista + horas extras da Calculadora → Taxas e
// adicionais.
function _propostaTempoFesta(orc) {
  var he = (typeof _orcGetAdic === 'function') ? _orcGetAdic(orc).horaExtra : { duracao: 7, horas: 0 };
  var extras = Number(he.horas) || 0;
  var cab = _propostaHoraCabecalho(orc);
  var total, min = 0, extrasTxt = extras;
  if (cab && (cab.h || cab.min)) { total = cab.h; min = cab.min; extras = 0; }
  else total = (Number(he.duracao) || 0) + extras;
  // "hora" é feminino: uma/duas (e vinte e uma, vinte e duas…)
  var ext = _propostaNumExtenso(total).replace(/\bum$/, 'uma').replace(/\bdois$/, 'duas');
  var palavra = total === 1 ? 'hora' : 'horas';
  var txtMin = min ? ' e ' + min + ' minutos' : '';
  return {
    total: total, extras: extras, extrasCalc: extrasTxt,
    numero: String(total), extenso: ext,
    texto: total + ' ' + palavra + txtMin,                               // "6 horas"
    completo: total + ' (' + ext + ') ' + palavra + txtMin,              // "6 (seis) horas"
  };
}

// Destilados/rótulos: sem a medida e cada palavra com inicial maiúscula —
// "GIN BEEFEATER - 750ML" → "Gin Beefeater", "APEROL - 750ML" → "Aperol".
// Duas medidas do mesmo rótulo viram um só.
function _propostaRotulos(lista) {
  return Array.from(new Set((lista || []).map(function(n) {
    var semMedida = String(n || '').replace(/\s*[-–]?\s*\d+(?:[.,]\d+)?\s*(?:ML|L|LT|LTS|LITROS?|CL)\s*$/i, '').trim();
    return _propostaNomeProprio(semMedida);
  }).filter(Boolean)));
}

// Tipo de evento da proposta: tipo da Solicitação (ex: "Aniversário") + o
// nome do evento do cabeçalho (ex: "16 ANOS") → "Aniversário 16 ANOS". Sem
// solicitação, cai no tipo da Calculadora.
function _propostaTipoEvento(orc) {
  var tipo = _propostaInfo(orc, 'tipoEvento') || _propostaTipoLabel(orc.calcParams || {});
  var nome = String(orc.nomeCliente || '').trim();
  var norm = function(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); };
  var solicitante = _propostaInfo(orc, 'solicitadoPor');
  // Nome gerado da Solicitação sem cliente vem "TIPO - SOLICITANTE"
  // ("CASAMENTO - ANA FLAVIA CERIMONIAL") — tira o pedaço de quem solicitou,
  // que já sai em Cliente; senão o Evento repetia o nome.
  if (solicitante) {
    nome = nome.split(/\s+[-–\/|]\s+/).filter(function(parte) { return norm(parte) !== norm(solicitante); }).join(' ').trim();
  }
  if (!nome || norm(nome) === norm(solicitante)) return _propostaNomeProprio(tipo);
  if (norm(nome).indexOf(norm(tipo)) !== -1) return _propostaNomeProprio(nome);
  return _propostaNomeProprio((tipo && norm(tipo) !== 'outros' ? tipo + ' ' : '') + nome);
}

// Nome de pessoa: "NICOLE CAIAFA PEDROSA" → "Nicole Caiafa Pedrosa"
// (de/da/do/dos/das/e/anos ficam minúsculos: "Maria da Silva", "Aniversário 16 anos").
function _propostaNomeProprio(s) {
  return String(s || "").trim().toLowerCase().split(/\s+/).map(function(p, i) {
    if (i > 0 && /^(de|da|do|dos|das|e|anos)$/.test(p)) return p;
    return p.charAt(0).toUpperCase() + p.slice(1);
  }).join(" ");
}

// Frase: só a primeira letra maiúscula — "ANIVERSÁRIO 16 ANOS" → "Aniversário 16 anos".
function _propostaFrase(s) {
  var t = String(s || "").trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// "Cliente" na proposta = quem solicitou; sem isso, o nome do cabeçalho.
function _propostaCliente(orc) {
  return _propostaNomeProprio(_propostaInfo(orc, 'solicitadoPor') || orc.nomeCliente || '');
}

// ─── ABA PROPOSTA: SÓ GERAR ──────────────────────────────────────────────────
// Pedido dela 11-17: a aba só gera. Os ajustes deste orçamento (número,
// opcionais, o que aparece) ficam na janela "Ajustes da proposta" (botão no
// cabeçalho do orçamento); o padrão do PDF e as marcações do Word, no painel
// Configurações da Lista de Orçamentos (propostaConfigGeralHTML).

function rOrcProposta(orc) {
  var el = document.getElementById('orc-det-content');
  if (!el) return;
  var tpl = D.propostaTemplateDocx;
  el.innerHTML =
    '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:20px;max-width:700px">' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
        '<button class="btn btn-primary" id="btn-gerar-proposta" onclick="gerarPropostaOrc(\'' + orc.id + '\')">' +
          (tpl ? 'Gerar Proposta (.docx)' : 'Gerar PDF da Proposta (versão simplificada)') + '</button>' +
        '<button class="btn-sm" onclick="propostaAbrirAjustes(\'' + orc.id + '\')" style="background:var(--bg3)">Ajustes da proposta</button>' +
      '</div>' +
      _propostaAvisoFichas(orc) +
    '</div>';
}

// Aba Proposta e/ou janela de ajustes abertas: redesenha o que estiver na tela.
function _propostaRerender(orc) {
  var m = document.getElementById('morc-proposta');
  if (m && m.classList.contains('open')) {
    var corpo = document.getElementById('morc-proposta-corpo');
    if (corpo) corpo.innerHTML = _propostaAjustesHtml(orc);
  }
  if (typeof orcDetTab !== 'undefined' && orcDetTab === 'proposta' && typeof orcAtualId !== 'undefined' && orcAtualId === orc.id) rOrcProposta(orc);
}

function propostaAbrirAjustes(orcId) {
  var orc = (D.orcamentos || []).find(function(o) { return o.id === orcId; });
  if (!orc) return;
  var el = document.getElementById('morc-proposta');
  if (!el) {
    el = document.createElement('div');
    el.className = 'modal-overlay';
    el.id = 'morc-proposta';
    el.innerHTML = '<div class="modal" style="max-width:760px;width:95%">' +
      '<div class="modal-head"><span class="modal-title">Ajustes da proposta</span>' +
      '<button class="modal-close" onclick="closeM(\'morc-proposta\')">×</button></div>' +
      '<div id="morc-proposta-corpo" style="padding:14px 18px;max-height:80vh;overflow:auto"></div></div>';
    document.body.appendChild(el);
  }
  document.getElementById('morc-proposta-corpo').innerHTML = _propostaAjustesHtml(orc);
  openM('morc-proposta');
}

// Checklist "O que aparece no PDF": deste orçamento (orc) ou o padrão de
// todos (orc null, painel Configurações).
function _propostaChecklistHtml(orc) {
  var grupos = {};
  PROPOSTA_CAMPOS.forEach(function(c) { (grupos[c.grupo] = grupos[c.grupo] || []).push(c); });
  var padrao = (D.orcPrecos && D.orcPrecos.propostaConfigPadrao) || {};
  return Object.keys(grupos).map(function(grupo) {
    return '<div style="margin-bottom:14px">' +
      '<div style="font-size:10px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">' + grupo + '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px 14px">' +
      grupos[grupo].map(function(c) {
        var checked = orc ? _propostaValor(orc, c.id) : (padrao[c.id] != null ? !!padrao[c.id] : c.default);
        var acao = orc ? 'propostaToggleCampo(\'' + orc.id + '\',\'' + c.id + '\',this.checked)' : 'propostaTogglePadrao(\'' + c.id + '\',this.checked)';
        return '<label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:400;color:var(--text2);cursor:pointer;text-transform:none;letter-spacing:0">' +
          '<input type="checkbox" style="width:auto;margin:0" ' + (checked ? 'checked' : '') + ' onchange="' + acao + '">' +
          c.label + '</label>';
      }).join('') +
      '</div></div>';
  }).join('');
}

function propostaTogglePadrao(campoId, checked) {
  if (!D.orcPrecos) D.orcPrecos = {};
  var padrao = D.orcPrecos.propostaConfigPadrao || {};
  padrao[campoId] = !!checked;
  D.orcPrecos.propostaConfigPadrao = padrao;
  sv('orcPrecos');
}

// Painel Configurações da Lista de Orçamentos: padrão do PDF + marcações.
function propostaConfigGeralHTML() {
  var caixa = 'background:var(--bg3);border:1px solid var(--border);border-radius:var(--radius);padding:12px 16px;margin-top:8px';
  var titulo = 'font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px';
  var marcacoes = [];
  try {
    var ref = (D.orcamentos || [])[D.orcamentos.length - 1];
    if (ref) marcacoes = _propostaMarcacoes(ref);
  } catch (e) { marcacoes = []; }
  return '<div style="' + caixa + '">' +
      '<div style="' + titulo + ';margin-bottom:4px">O que aparece no PDF — padrão</div>' +
      '<div style="font-size:11px;color:var(--text3);margin-bottom:12px">Vale para todos os orçamentos. Dá pra mudar só em um orçamento em "Ajustes da proposta", dentro dele.</div>' +
      _propostaChecklistHtml(null) +
    '</div>' +
    '<details style="' + caixa + '">' +
      '<summary style="' + titulo + ';cursor:pointer">Marcações para o modelo Word</summary>' +
      '<div style="font-size:11px;color:var(--text3);margin:10px 0">Escreva no modelo .docx a marcação entre chaves simples, ex.: {LOCAL_EVENTO}. Ao gerar, ela é trocada pelo dado do orçamento.</div>' +
      '<table style="width:100%;border-collapse:collapse;font-size:11px">' +
        marcacoes.map(function(m) {
          return '<tr style="border-top:1px solid var(--border)">' +
            '<td style="padding:5px 8px 5px 0;font-family:var(--mono);color:var(--text);white-space:nowrap;vertical-align:top">{' + m[0] + '}</td>' +
            '<td style="padding:5px 0;color:var(--text3);vertical-align:top">' + _propostaEsc(m[1]) + '</td>' +
          '</tr>';
        }).join('') +
      '</table>' +
      '<div style="font-size:11px;color:var(--text3);margin-top:12px;line-height:1.6">' +
        '<strong>Listas alinhadas (um item por parágrafo):</strong> {EQUIPE} e {CARDAPIO} quebram linha dentro do mesmo parágrafo — se a linha do modelo começa com espaço/tab, só a 1ª linha fica recuada. Pra cada item sair com a mesma formatação, use no modelo, cada marcação numa linha:<br>' +
        '<span style="font-family:var(--mono);color:var(--text)">{#EQUIPE_LISTA}<br>{CARGO}<br>{/EQUIPE_LISTA}</span><br>' +
        'e para o cardápio: <span style="font-family:var(--mono);color:var(--text)">{#CARDAPIO_LISTA}<br>{NOME}<br>{DESCRICAO}<br>{/CARDAPIO_LISTA}</span><br>' +
        'e para os opcionais marcados: <span style="font-family:var(--mono);color:var(--text)">{#OPCIONAIS_LISTA}<br>{NOME} — {VALOR}<br>{DESCRICAO}<br>{/OPCIONAIS_LISTA}</span> (também {VALOR_EXTENSO}, {QTD} e {VALOR_UNITARIO}; uma linha em branco antes de {/OPCIONAIS_LISTA} separa um opcional do outro)<br>' +
        'Marcação digitada errado sai no documento como [NOME?], pra achar fácil.' +
      '</div>' +
    '</details>';
}

// Conteúdo da janela "Ajustes da proposta" (deste orçamento).
function _propostaAjustesHtml(orc) {
  var numeroEfetivo = _propostaNumeroEfetivo(orc);
  var cardapioAtual = _propostaCardapioTexto(orc);
  return '' +
    '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:20px;margin-bottom:14px">' +
      '<div style="font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:16px">Dados para a proposta</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px">' +
        '<div><label class="lbl">Número da proposta</label>' +
          '<input class="inp" type="text" value="' + _propostaEsc(numeroEfetivo) + '" placeholder="Ex: 0142" ' +
          'onchange="propostaSetCampo(\'' + orc.id + '\',\'numeroProposta\',this.value)">' +
          '<div style="font-size:10px;color:var(--text3);margin-top:2px">Carrega sozinho do Nº da Solicitação de Orçamento vinculada, quando existir.</div></div>' +
        '<div style="font-size:11px;color:var(--text3);align-self:center">Cliente, Solicitado por, Contato, Data, Hora, Local e Convidados vêm do cabeçalho do orçamento, lá em cima — corrija lá.</div>' +
      '</div>' +
      '<div>' +
        '<label class="lbl">Cardápio na proposta</label>' +
        '<textarea class="inp" rows="8" readonly style="width:100%;font-family:var(--mono);font-size:12px;resize:vertical;opacity:.85;cursor:default">' + _propostaEsc(cardapioAtual) + '</textarea>' +
        '<div style="font-size:10px;color:var(--text3);margin-top:2px">Segue automaticamente os coquetéis aplicados na aba Cardápio (e a descrição cadastrada na Ficha de cada um).</div>' +
        _propostaAvisoFichas(orc) +
      '</div>' +
    '</div>' +

    _propostaOpcionaisHtml(orc) +

    '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:20px">' +
      '<div style="font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px">O que aparece no PDF — só neste orçamento</div>' +
      '<div style="font-size:11px;color:var(--text3);margin-bottom:12px">O padrão de todos fica em Orçamentos → Configurações.</div>' +
      _propostaChecklistHtml(orc) +
    '</div>';
}

// ─── IMPORTAR MODELO (.docx) ──────────────────────────────────────────────────
// Vale pra todos os orçamentos (documento único, não por orçamento) — igual
// ao modelo de Contrato já usado em js/contratos.js, só que importável direto
// pela tela em vez de embutido no código.

// O modelo é salvo fatiado em vários documentos no Firestore (ver svFirebase
// em index.html), então não esbarra mais no limite de 1MB por documento —
// esse teto aqui é só pra pegar o caso de selecionar o arquivo errado.
var PROPOSTA_TEMPLATE_MAX_BYTES = 15 * 1024 * 1024;

function propostaImportarModelo(inputEl) {
  var file = inputEl.files && inputEl.files[0];
  if (!file) return;

  if (file.size > PROPOSTA_TEMPLATE_MAX_BYTES) {
    alert2('Esse arquivo tem ' + (file.size / 1024 / 1024).toFixed(1) + 'MB — parece grande demais pra ser o modelo da proposta. Confira se selecionou o arquivo certo.', 'error');
    inputEl.value = '';
    return;
  }

  var reader = new FileReader();
  reader.onload = function(e) {
    var bytes = new Uint8Array(e.target.result);
    // Modelo de contrato usa {{TAG}}; o da proposta, {TAG}. Importar o
    // contrato aqui por engano (11-16) trocava o modelo e a proposta dava erro.
    try {
      var docXml = new PizZip(bytes).file('word/document.xml').asText().replace(/<[^>]+>/g, '');
      if (docXml.indexOf('{{') !== -1) {
        alert2('Esse arquivo parece ser um modelo de CONTRATO (marcações com {{chave dupla}}), não o da proposta. O modelo atual foi mantido.', 'error');
        return;
      }
    } catch (err) {
      alert2('Esse arquivo não abriu como Word (.docx). O modelo atual foi mantido.', 'error');
      return;
    }
    var binario = '';
    for (var i = 0; i < bytes.length; i++) binario += String.fromCharCode(bytes[i]);
    var base64 = btoa(binario);

    D.propostaTemplateDocx = {
      base64: base64,
      nome: file.name,
      tamanho: file.size,
      importadoEm: new Date().toISOString(),
    };
    sv('propostaTemplateDocx');
    alert2('Modelo importado! Já vale para gerar propostas.');
    if (typeof rOrcLista === 'function') rOrcLista();
  };
  reader.onerror = function() { alert2('Erro ao ler o arquivo.', 'error'); };
  reader.readAsArrayBuffer(file);
  inputEl.value = '';
}

function propostaSetCampo(orcId, campo, valor) {
  var orc = (D.orcamentos || []).find(function(o) { return o.id === orcId; });
  if (!orc) return;
  orc[campo] = valor;
  sv('orcamentos');
}

function propostaToggleCampo(orcId, campoId, checked) {
  var orc = (D.orcamentos || []).find(function(o) { return o.id === orcId; });
  if (!orc) return;
  if (!orc.propostaConfig) orc.propostaConfig = {};
  orc.propostaConfig[campoId] = checked;
  sv('orcamentos');
}

// Cardápio da proposta segue direto os coquetéis aplicados na aba Cardápio do
// orçamento (orc.insumos[].coqueteis), puxando a descrição da Ficha de
// cada coquetel (Regras → Fichas de Coquetéis) — sempre calculado na hora,
// nunca um texto salvo que possa ficar desatualizado. O copo não entra (é
// informação interna, não vai pro cliente).
// Fichas com o nome do coquetel, comparando sem acento/caixa/espaço
// ("GIN TONICA" = "Gin Tônica"). Antes era nome idêntico: ficha renomeada
// com acento/caixa diferente não era achada e a descrição sumia.
function _propostaFichasDoNome(nome) {
  var norm = function(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); };
  var alvo = norm(nome);
  return (D.fichas || []).filter(function(f) { return norm(f.nome) === alvo; });
}

// Com mais de uma ficha com o mesmo nome, fica a mais recente que tem
// descrição (a aba Proposta avisa a duplicidade pra ela apagar a sobrando).
function _propostaFichaDoCoquetel(nome) {
  var cands = _propostaFichasDoNome(nome);
  if (cands.length < 2) return cands[0] || null;
  var comDesc = cands.filter(function(f) { return String(f.descricao || '').trim(); });
  if (comDesc.length) return comDesc.slice().sort(function(a, b) { return String(b.criadoEm || '').localeCompare(String(a.criadoEm || '')); })[0];
  return cands[0];
}

// Aviso na aba Proposta: coquetel sem ficha, sem descrição ou com ficha
// duplicada (mais de uma com o mesmo nome em Regras → Fichas de Coquetéis).
function _propostaAvisoFichas(orc) {
  var nomes = _orcCoqueteisOrdem(orc);
  var avisos = [];
  nomes.forEach(function(n) {
    var cands = _propostaFichasDoNome(n);
    var f = _propostaFichaDoCoquetel(n);
    if (!cands.length) avisos.push(n + ': nenhuma ficha com esse nome');
    else if (cands.length > 1) avisos.push(n + ': ' + cands.length + ' fichas com esse nome (' + cands.map(function(c) { return '"' + (c.descricao || 'sem descrição') + '"'; }).join(' / ') + ') — usando "' + ((f && f.descricao) || 'sem descrição') + '"');
    else if (!String(cands[0].descricao || '').trim()) avisos.push(n + ': ficha sem descrição');
  });
  if (!avisos.length) return '';
  return '<div style="font-size:11px;color:var(--amber);margin-top:6px;line-height:1.5">Confira em Regras → Fichas de Coquetéis:<br>' +
    avisos.map(_propostaEsc).join('<br>') + '</div>';
}

function _propostaCardapioTexto(orc) {
  var nomes = _orcCoqueteisOrdem(orc);
  if (!nomes.length) return '';
  return nomes.map(function(n) {
    var ficha = _propostaFichaDoCoquetel(n);
    var desc = (ficha && ficha.descricao) ? ficha.descricao : '';
    return _propostaFrase(n) + (desc ? '\n' + desc : '');
  }).join('\n\n');
}

// Número da proposta: se não foi digitado manualmente, busca da Solicitação
// de Orçamento vinculada (mesmo Nº que já aparece lá) e já deixa salvo no
// orçamento pra não precisar buscar de novo.
function _propostaNumeroEfetivo(orc) {
  var fmt = function(n) { return (typeof _solNumeroTexto === 'function') ? _solNumeroTexto(n) : String(n); };
  if (orc.numeroProposta) return fmt(orc.numeroProposta);
  var sol = (D.solicitacoesOrcamento || []).find(function(s) { return s.orcamentoId === orc.id; });
  if (sol && sol.numero) {
    orc.numeroProposta = fmt(sol.numero);
    sv('orcamentos');
    return orc.numeroProposta;
  }
  return '';
}

// ─── DADOS DERIVADOS (compartilhados pelos dois geradores) ───────────────────

function _propostaDadosComputados(orc) {
  var p      = orc.calcParams || {};
  var resumo = (typeof _orcCalcResumo === 'function') ? _orcCalcResumo(orc) : { autoS: { bt: 0, bb: 0, hb: 0, cd: 0 }, insumos: [], valorTotal: 0, valorTotalEssencial: 0 };
  var autoS  = resumo.autoS || {};

  var qBartender = p.bartender != null ? p.bartender : (autoS.bt || 0);
  var qBarback   = p.barback   != null ? p.barback   : (autoS.bb || 0);
  var qHead      = p.head      != null ? p.head      : (autoS.hb || 0);
  var qCoord     = p.coord     != null ? p.coord     : (autoS.cd || 0);
  var qCopeiro   = p.copeiro   != null ? p.copeiro   : (autoS.cp || 0);

  // Comparação sem acento/caixa — categoria às vezes gravada sem acento
  // ("BEBIDAS ALCOOLICAS") em insumo/item antigo (ver mesmo ajuste em
  // _orcCalcResumo, js/orcCalc.js).
  var destilados = Array.from(new Set((resumo.insumos || [])
    .filter(function(i) { return (typeof _sepNormNome === 'function' ? _sepNormNome(i.cat) === _sepNormNome('BEBIDAS ALCOÓLICAS') : i.cat === 'BEBIDAS ALCOÓLICAS'); })
    .map(function(i) { return i.nome; })));

  return { p: p, resumo: resumo, qBartender: qBartender, qBarback: qBarback, qHead: qHead, qCoord: qCoord, qCopeiro: qCopeiro, destilados: destilados };
}

// Valores de cada marcação {TAG} do modelo .docx. Os nomes seguem os campos
// do cabeçalho do orçamento (Cliente, Solicitado por, Contato, Local do
// evento, Hora…). NOME_CLIENTE/TELEFONE continuam valendo pra modelos antigos.
// Também alimenta a tabela de referência mostrada na aba Proposta.
function _propostaMarcacoes(orc) {
  var d = _propostaDadosComputados(orc);
  var p = d.p;
  var v = function(id, valor) { return _propostaValor(orc, id) ? valor : ''; };
  var tempo   = _propostaTempoFesta(orc);
  var contato = _propostaInfo(orc, 'contato');
  var essencial = d.resumo.valorTotalEssencial || 0;
  var completo  = d.resumo.valorTotal || 0;
  var valHE = Number(orc.propostaValorHoraExtra) || 0;
  return [
    ['NUMERO_PROPOSTA',          'Nº da proposta',            v('capa_numero', _propostaNumeroEfetivo(orc))],
    ['CLIENTE',                  'Cliente (Solicitado por)',  _propostaCliente(orc)],
    ['NOME_CLIENTE',             'Cliente (mesmo que CLIENTE)', _propostaCliente(orc)],
    ['NOME_EVENTO',              'Cliente / evento do cabeçalho', orc.nomeCliente || ''],
    ['SOLICITADO_POR',           'Solicitado por',            _propostaNomeProprio(_propostaInfo(orc, 'solicitadoPor'))],
    // Noivos/aniversariante = o próprio Cliente; contato = o único Contato
    // (10-15). Mantidas pra modelo que já use essas marcações.
    ['HOMENAGEADOS',             'Noivos / aniversariante (= Cliente)', _propostaInfo(orc, 'homenageados') || _propostaCliente(orc)],
    ['CONTATO_CLIENTE',          'Contato (mesmo que CONTATO)', _propostaInfo(orc, 'contatoCliente') || contato],
    ['CONTATO',                  'Contato',                   v('capa_telefone', contato)],
    ['TELEFONE',                 'Contato (mesmo que CONTATO)', v('capa_telefone', contato)],
    ['TIPO_EVENTO',              'Tipo de evento',            v('capa_tipoEvento', _propostaTipoEvento(orc))],
    ['DATA_EVENTO',              'Data do evento',            (typeof fd === 'function') ? fd(orc.dataEvento) : (orc.dataEvento || '')],
    ['HORA',                     'Hora',                      (_propostaHoraCabecalho(orc) || {}).texto || ''],
    ['LOCAL_EVENTO',             'Local do evento',           v('capa_local', _propostaLocalEvento(orc))],
    ['CONVIDADOS',               'Convidados',                v('capa_convidados', String(orc.convidados || ''))],
    ['CARDAPIO',                 'Cardápio (nome + descrição)', _propostaCardapioTexto(orc)],
    ['EQUIPE',                   'Equipe (um cargo por linha)', _propostaEquipeLista(d).join('\n')],
    ['VALOR_ESSENCIAL',          'Valor Essencial + extenso', v('inv_essencial', _propostaValorTexto(essencial))],
    ['VALOR_ESSENCIAL_NUMERO',   'Valor Essencial só número', v('inv_essencial', fR(essencial))],
    ['VALOR_ESSENCIAL_EXTENSO',  'Valor Essencial só extenso', v('inv_essencial', _propostaExtenso(essencial))],
    ['VALOR_COMPLETO',           'Valor Completo + extenso',  v('inv_completo', _propostaValorTexto(completo))],
    ['VALOR_COMPLETO_NUMERO',    'Valor Completo só número',  v('inv_completo', fR(completo))],
    ['VALOR_COMPLETO_EXTENSO',   'Valor Completo só extenso', v('inv_completo', _propostaExtenso(completo))],
    ['DESTILADOS',               'Destilados (Completo)',     v('inv_destilados', _propostaRotulos(d.destilados).join(', '))],
    ['TEMPO_FESTA',              'Tempo de festa',            v('inv_tempoFesta', tempo.texto)],
    ['TEMPO_FESTA_NUMERO',       'Tempo de festa só número',  v('inv_tempoFesta', tempo.numero)],
    ['TEMPO_FESTA_EXTENSO',      'Tempo de festa só extenso', v('inv_tempoFesta', tempo.extenso)],
    ['TEMPO_FESTA_COMPLETO',     'Tempo de festa número + extenso', v('inv_tempoFesta', tempo.completo)],
    ['HORAS_EXTRAS',             'Horas extras contratadas',  v('inv_tempoFesta', tempo.extrasCalc ? String(tempo.extrasCalc) : '')],
    ['VALOR_HORA_EXTRA',         'Valor da hora extra (digitado)', valHE ? fR(valHE) : ''],
    ['VALOR_HORA_EXTRA_EXTENSO', 'Valor da hora extra + extenso', valHE ? _propostaValorTexto(valHE) : ''],
    ['OPCIONAIS',                'Opcionais marcados (nome — valor + descrição)', _propostaOpcionaisMarcados(orc).map(function(o) { return o.nome + (o.valor ? ' — ' + fR(o.valor) : '') + (o.descricao ? '\n' + o.descricao : ''); }).join('\n\n')],
  ];
}

// ─── OPCIONAIS NA PROPOSTA ───────────────────────────────────────────────────
// Ela marca, por orçamento, quais opcionais do cadastro (Regras e Cálculos →
// Opcionais) aparecem na proposta, e o valor de cada um — vem o preço do
// cadastro, mas pode ser trocado só neste orçamento (pedido dela 10-13).
// orc.propostaOpcionais = { <id do opcional>: { on: bool, valor: número|null } }
// valor null = usa o do cadastro.
// Opcional adicionado na aba Serviços do orçamento (pelo opcionalId ou, nos
// adicionados antes, pelo nome).
function _propostaSvcDoOpc(orc, o) {
  var norm = function(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim(); };
  return (orc.servicos || []).find(function(s) { return s.opcionalId === o.id; }) ||
    (orc.servicos || []).find(function(s) { return !s.opcionalId && norm(s.nome) === norm(o.nome); }) || null;
}

// Estado de um opcional nesta proposta. Se está na aba Serviços, entra
// sozinho (com a quantidade e o total de lá) — dá pra desmarcar aqui.
// Valor/descrição mudados aqui valem só pra este orçamento.
function _propostaOpcEstado(orc, o) {
  var s = (orc.propostaOpcionais || {})[o.id] || {};
  var svc = _propostaSvcDoOpc(orc, o);
  var cadastro = (typeof precoOpcional === 'function') ? precoOpcional(o) : 0;
  var unit = svc ? (Number(svc.precoUnit) || 0) : cadastro;
  var qtd = svc ? (Number(svc.qtd) || 1) : 1;
  var padrao = svc ? (Number(svc.total) || unit * qtd) : cadastro;
  return {
    s: s, svc: svc, unit: unit, qtd: qtd, valorPadrao: padrao,
    incluido: s.on === true || (!!svc && s.on !== false),
    valor: s.valor != null ? s.valor : padrao,
  };
}

// Descrição aceita {QTD}, {VALOR} e {VALOR_UNITARIO} — ex: "{QTD} x 60
// unidades" sai "2 x 60 unidades" quando são 2 na aba Serviços.
function _propostaDescComValores(txt, e) {
  return String(txt || '')
    .replace(/\{\s*QTD\s*\}/gi, String(e.qtd))
    .replace(/\{\s*VALOR_UNITARIO\s*\}/gi, e.unit ? fR(e.unit) : '')
    .replace(/\{\s*VALOR\s*\}/gi, e.valor ? fR(e.valor) : '');
}

function _propostaOpcionaisMarcados(orc) {
  return ((typeof getOpcionais === 'function') ? getOpcionais() : []).map(function(o) {
    return { o: o, e: _propostaOpcEstado(orc, o) };
  }).filter(function(x) { return x.e.incluido; }).map(function(x) {
    var dsc = x.e.s.descricao != null ? x.e.s.descricao : _propostaDescOpcCadastro(x.o);
    // Nome como no cardápio: só a 1ª letra maiúscula (o cadastro guarda
    // tudo em MAIÚSCULAS).
    return { id: x.o.id, nome: _propostaFrase(x.o.nome || ''), valor: x.e.valor, qtd: x.e.qtd, unit: x.e.unit,
      descricao: _propostaDescComValores(dsc, x.e) };
  });
}

// Descrição padrão = a do Cadastro de Opcionais (ou a sugestão pelo nome).
function _propostaDescOpcCadastro(o) {
  return (typeof descricaoOpcional === 'function') ? descricaoOpcional(o) : ((o && o.descricao) || '');
}

function propostaSetOpcional(orcId, opcId, campo, valor) {
  var orc = (D.orcamentos || []).find(function(o) { return o.id === orcId; });
  if (!orc) return;
  if (!orc.propostaOpcionais) orc.propostaOpcionais = {};
  // on: null = segue a aba Serviços (entra se estiver lá)
  var cur = orc.propostaOpcionais[opcId] || (orc.propostaOpcionais[opcId] = { on: null, valor: null });
  if (campo === 'on') cur.on = !!valor;
  else if (campo === 'descricao') cur.descricao = valor == null ? null : String(valor).trim();
  else {
    var t = String(valor == null ? '' : valor).trim();
    cur.valor = t === '' ? null : parseValorBR(t);
  }
  sv('orcamentos');
  _propostaRerender(orc);
}

function propostaSetValorHoraExtra(orcId, valor) {
  var orc = (D.orcamentos || []).find(function(o) { return o.id === orcId; });
  if (!orc) return;
  var t = String(valor == null ? '' : valor).trim();
  orc.propostaValorHoraExtra = t === '' ? null : parseValorBR(t);
  sv('orcamentos');
  _propostaRerender(orc);
}

// Linha da descrição de um opcional marcado: vem do cadastro e pode ser
// mudada só neste orçamento (s.descricao; null = a do cadastro).
function _propostaOpcDescLinha(orc, o, s) {
  var padrao = _propostaDescOpcCadastro(o);
  var alterada = s.descricao != null && s.descricao !== padrao;
  var texto = s.descricao != null ? s.descricao : padrao;
  return '<tr><td></td><td colspan="3" style="padding:0 0 8px 8px">' +
    '<textarea rows="' + Math.min(8, Math.max(2, String(texto).split('\n').length)) + '" placeholder="Descrição na proposta (cadastre um texto padrão em Regras e Cálculos → Opcionais)"' +
      ' onchange="propostaSetOpcional(\'' + orc.id + '\',\'' + o.id + '\',\'descricao\',this.value)"' +
      ' style="width:100%;font-size:12px;padding:5px 7px;background:var(--bg3);border:1px solid ' + (alterada ? 'var(--blue)' : 'var(--border2)') + ';color:var(--text);border-radius:4px;resize:vertical">' +
      _propostaEsc(texto) + '</textarea>' +
    (alterada ? '<div style="font-size:10px;color:var(--text3)">Alterada só neste orçamento · <a href="#" onclick="propostaSetOpcional(\'' + orc.id + '\',\'' + o.id + '\',\'descricao\',null);return false" style="color:var(--blue)">voltar ao texto do cadastro</a></div>' : '') +
  '</td></tr>';
}

function _propostaOpcionaisHtml(orc) {
  var lista = (typeof getOpcionais === 'function') ? getOpcionais().slice().sort(function(a, b) {
    return (a.nome || '').localeCompare(b.nome || '', 'pt-BR');
  }) : [];
  var sel = orc.propostaOpcionais || {};
  var campo = 'width:110px;text-align:right;font-size:12px;padding:4px 6px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:4px;font-family:var(--mono)';
  var linhas = lista.map(function(o) {
    var e = _propostaOpcEstado(orc, o);
    var s = e.s;
    var alterado = s.valor != null && s.valor !== e.valorPadrao;
    var origem = e.svc ? e.qtd + '× ' + fR(e.unit) + ' na aba Serviços' : 'preço do cadastro';
    return '<tr style="border-top:1px solid var(--border)">' +
      '<td style="padding:5px 8px 5px 0;width:24px"><input type="checkbox"' + (e.incluido ? ' checked' : '') +
        ' onchange="propostaSetOpcional(\'' + orc.id + '\',\'' + o.id + '\',\'on\',this.checked)" style="width:auto;margin:0;cursor:pointer"></td>' +
      '<td style="padding:5px 8px;font-size:12px;color:' + (e.incluido ? 'var(--text)' : 'var(--text3)') + '">' + _propostaEsc(o.nome || '') +
        (e.svc ? ' <span style="font-size:10px;color:var(--purple);white-space:nowrap">· ' + e.qtd + '× em Serviços</span>' : '') + '</td>' +
      '<td style="padding:5px 8px;font-size:10px;color:var(--text3);text-align:right;white-space:nowrap">' +
        (alterado ? origem + ': ' + fR(e.valorPadrao) + ' · <a href="#" onclick="propostaSetOpcional(\'' + orc.id + '\',\'' + o.id + '\',\'valor\',\'\');return false" style="color:var(--blue)">voltar</a>' : '') + '</td>' +
      '<td style="padding:5px 0;text-align:right"><input type="text" inputmode="decimal" value="' + (e.valor ? fmtValorBR(e.valor) : '') + '" placeholder="0,00"' +
        ' onchange="propostaSetOpcional(\'' + orc.id + '\',\'' + o.id + '\',\'valor\',this.value)" style="' + campo + (alterado ? ';border-color:var(--blue)' : '') + '"></td>' +
    '</tr>' + (e.incluido ? _propostaOpcDescLinha(orc, o, s) : '');
  }).join('');
  var valHE = orc.propostaValorHoraExtra;
  return '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:20px;max-width:700px;margin-bottom:14px">' +
    '<div style="font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">Opcionais na proposta</div>' +
    '<div style="font-size:11px;color:var(--text3);margin-bottom:10px">Os adicionados na aba Serviços já entram marcados, com a quantidade e o total de lá; os outros você marca aqui (valor do cadastro). Mudar valor ou descrição aqui vale só para este orçamento. Na descrição dá pra usar {QTD}, {VALOR} e {VALOR_UNITARIO}.</div>' +
    (lista.length
      ? '<table style="width:100%;border-collapse:collapse">' + linhas + '</table>'
      : '<div style="font-size:12px;color:var(--text3)">Nenhum opcional cadastrado.</div>') +
    '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;border-top:1px solid var(--border);margin-top:12px;padding-top:12px">' +
      '<label class="lbl" style="margin:0">Valor da hora extra (R$)</label>' +
      '<input type="text" inputmode="decimal" value="' + (valHE != null ? fmtValorBR(valHE) : '') + '" placeholder="digite o valor"' +
        ' onchange="propostaSetValorHoraExtra(\'' + orc.id + '\',this.value)" style="' + campo + ';width:130px">' +
      '<span style="font-size:10px;color:var(--text3)">Sai na proposta em {VALOR_HORA_EXTRA}. Em branco: texto padrão (20% do total).</span>' +
    '</div>' +
  '</div>';
}

function _propostaEquipeLista(d) {
  var estrutura = [];
  if (d.qHead)    estrutura.push(d.qHead + ' Head Bartender' + (d.qHead > 1 ? 's' : ''));
  estrutura.push(d.qBartender + ' Bartender' + (d.qBartender !== 1 ? 's' : ''));
  if (d.qBarback) estrutura.push(d.qBarback + ' Bar Back' + (d.qBarback > 1 ? 's' : ''));
  if (d.qCoord)   estrutura.push(d.qCoord + ' Coordenador' + (d.qCoord > 1 ? 'es' : ''));
  if (d.qCopeiro) estrutura.push(d.qCopeiro + ' Copeiro' + (d.qCopeiro > 1 ? 's' : ''));
  return estrutura;
}

// ─── GERAÇÃO — DOCX (a partir do modelo importado, quando existe) ────────────
// Cardápio entra como texto (nome + descrição + copo, ver
// _propostaCardapioTexto) na marcação {CARDAPIO}. A ideia de inserir a foto
// de cada coquetel direto no .docx foi tentada e revertida — o módulo de
// imagem do Docxtemplater (docxtemplater-image-module-free) tem um bug de
// incompatibilidade com o DOM do navegador ("Cannot set property
// namespaceURI of #<Element> which has only a getter"), sem alternativa
// gratuita conhecida que funcione fora do Node. A foto continua disponível
// dentro do sistema, só não entra no arquivo gerado.

// Marcação no Word costuma sair com pequenas diferenças (espaço sobrando,
// minúscula, acento, hífen/espaço no lugar do "_", "DE" no meio). Normaliza
// antes de procurar: {Tempo de Festa}, { TEMPO-FESTA } e {TEMPO_FESTA} são a
// mesma coisa. Alguns apelidos óbvios também valem.
var PROPOSTA_APELIDOS = {
  TEMPO: 'TEMPO_FESTA_COMPLETO', DURACAO: 'TEMPO_FESTA_COMPLETO', DURACAO_FESTA: 'TEMPO_FESTA_COMPLETO',
  HORAS_FESTA: 'TEMPO_FESTA_COMPLETO', HORAS: 'TEMPO_FESTA_NUMERO', TEMPO_FESTA_HORAS: 'TEMPO_FESTA_NUMERO',
  TEMPO_FESTA_POR_EXTENSO: 'TEMPO_FESTA_EXTENSO', NUMERO: 'NUMERO_PROPOSTA', LOCAL: 'LOCAL_EVENTO',
  DATA: 'DATA_EVENTO', TIPO: 'TIPO_EVENTO', EVENTO: 'TIPO_EVENTO',
};
function _propostaNormTag(tag) {
  var t = String(tag || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    .replace(/[^A-Z0-9_\s\-.]/g, '').trim()
    .replace(/[\s\-.]+/g, '_').replace(/_(DE|DA|DO)_/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  return PROPOSTA_APELIDOS[t] || t;
}
// Registro do que o modelo pediu nesta geração (pra avisar marcação não
// reconhecida ou que saiu vazia).
var _propostaTagsUsadas = [];
function _propostaParserTolerante(tag) {
  var chave = _propostaNormTag(tag);
  return { get: function(scope) {
    if (tag === '.') return scope;
    if (scope == null || typeof scope !== 'object') return undefined;
    var v = scope[tag] !== undefined ? scope[tag] : scope[chave];
    // Qualquer marcação com TEMPO/DURAÇÃO no nome = tempo de festa completo.
    if (v === undefined && /TEMPO|DURAC/.test(chave) && scope.TEMPO_FESTA_COMPLETO !== undefined) v = scope.TEMPO_FESTA_COMPLETO;
    if (scope.NUMERO_PROPOSTA !== undefined) _propostaTagsUsadas.push({ tag: tag, achou: v !== undefined, vazio: v === '' });
    return v;
  } };
}

// "Multi error" do Docxtemplater não diz qual marcação está errada — a lista
// vem em e.properties.errors. Traduz cada uma pra ela achar no Word.
var DOCX_ERROS = {
  unclosed_tag: 'abre { e não fecha }',
  unopened_tag: 'tem } sem o { antes',
  duplicate_open_tag: 'tem {{ (chave dupla) — deixe só uma {',
  duplicate_close_tag: 'tem }} (chave dupla) — deixe só uma }',
  unbalanced_loop_tags: 'lista {#...} sem o {/...} de fechamento (ou fechamento sem abertura)',
  closing_tag_does_not_match_opening_tag: 'a lista {#...} fecha com outro nome em {/...}',
  loop_position_invalid: 'abertura {#...} e fechamento {/...} da lista em lugares que não combinam (ex.: um dentro de tabela e outro fora)',
  raw_xml_tag_should_be_only_text_in_paragraph: 'a marcação {@...} precisa estar sozinha no parágrafo',
};
function _docxErroDetalhe(e) {
  var lista = (e && e.properties && e.properties.errors) || (e && e.properties && e.properties.id ? [e] : []);
  if (!lista.length) return (e && e.message) || String(e);
  // Tudo {{ }}: é um modelo de contrato importado no lugar (11-16) — a lista
  // de cada marcação só enchia a tela.
  if (lista.every(function(err) { return /^duplicate_(open|close)_tag$/.test((err.properties || {}).id); })) {
    return 'o modelo importado usa marcações com {{chave dupla}} — parece ser o modelo de CONTRATO. Importe o modelo da proposta em "Substituir modelo", na lista de Orçamentos.';
  }
  var textos = lista.slice(0, 5).map(function(err) {
    var p = err.properties || {};
    var onde = p.context || p.xtag || '';
    return (onde ? '"' + onde + '": ' : '') + (DOCX_ERROS[p.id] || p.explanation || err.message);
  });
  if (lista.length > 5) textos.push('e mais ' + (lista.length - 5));
  return textos.join(' | ');
}

// Nome do arquivo no padrão dela (11-17): "1126-050 _ HUMBERTO TEODORO _ 18.12.2026.docx"
// (Nº da proposta _ solicitante _ data do evento com pontos).
// 11-24: nome = quem solicitou (Solicitação vinculada), não o cliente; data
// cai na da Solicitação quando o cabeçalho do orçamento está sem data.
function _propostaNomeArquivo(orc) {
  var nome = _propostaInfo(orc, 'solicitadoPor') || orc.nomeCliente;
  var data = (typeof dataValidaISO !== 'function' || dataValidaISO(orc.dataEvento)) && orc.dataEvento
    ? orc.dataEvento : _propostaInfo(orc, 'dataEvento');
  return nomeArquivoPadrao(_propostaNumeroEfetivo(orc), nome, data);
}

function _propostaGerarDocx(orc) {
  if (!window.PizZip || !window.Docxtemplater) {
    alert2('Bibliotecas de geração de Word ainda não carregaram — aguarde e tente novamente.', 'error');
    return Promise.resolve();
  }
  try {
    var tpl = D.propostaTemplateDocx;
    var templateBytes = Uint8Array.from(atob(tpl.base64), function(c) { return c.charCodeAt(0); });
    var zip  = new PizZip(templateBytes);
    // Marcação que não existe nos dados sai em branco (e não "undefined").
    // Marcação digitada errado no modelo sai como [NOME?] no documento, pra
    // ela achar e corrigir (antes saía em branco e parecia "não puxou").
    var docx = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true, parser: _propostaParserTolerante, nullGetter: function(part) {
      return part && !part.module && part.value ? '[' + part.value + '?]' : '';
    } });

    var dados = {};
    _propostaMarcacoes(orc).forEach(function(m) { dados[m[0]] = m[2]; });
    // Versões em lista (um parágrafo por item, cada um com a mesma formatação
    // da linha do modelo): {#EQUIPE_LISTA}{CARGO}{/EQUIPE_LISTA} e
    // {#CARDAPIO_LISTA}{NOME} / {DESCRICAO}{/CARDAPIO_LISTA}.
    dados.EQUIPE_LISTA = _propostaEquipeLista(_propostaDadosComputados(orc)).map(function(c) { return { CARGO: c }; });
    dados.CARDAPIO_LISTA = _propostaCardapioTexto(orc).split('\n\n').filter(Boolean).map(function(bloco) {
      var linhas = bloco.split('\n');
      return { NOME: linhas[0], DESCRICAO: linhas.slice(1).join(' ') };
    });
    dados.OPCIONAIS_LISTA = _propostaOpcionaisMarcados(orc).map(function(o) {
      return { NOME: o.nome, DESCRICAO: o.descricao || '', QTD: String(o.qtd || 1), VALOR_UNITARIO: o.unit ? fR(o.unit) : '', VALOR: o.valor ? fR(o.valor) : '', VALOR_EXTENSO: o.valor ? _propostaValorTexto(o.valor) : '' };
    });
    docx.setData(dados);
    _propostaTagsUsadas = [];
    docx.render();

    // Avisa o que o modelo pediu e não saiu: marcação que o sistema não
    // conhece (sai [NOME?] no documento) ou que saiu vazia (campo em branco
    // no orçamento ou desmarcado em "O que aparece no PDF").
    var unicos = function(arr) { return Array.from(new Set(arr)); };
    var naoAchou = unicos(_propostaTagsUsadas.filter(function(t) { return !t.achou; }).map(function(t) { return '{' + t.tag + '}'; }));
    var vazias   = unicos(_propostaTagsUsadas.filter(function(t) { return t.vazio; }).map(function(t) { return '{' + t.tag + '}'; }));
    if (naoAchou.length || vazias.length) {
      alert2((naoAchou.length ? 'Marcações do modelo que o sistema não reconheceu: ' + naoAchou.join(', ') + '. ' : '') +
        (vazias.length ? 'Saíram vazias: ' + vazias.join(', ') + ' (campo em branco no orçamento ou desmarcado em "O que aparece no PDF").' : ''), 'error');
    }

    var nomeArq = _propostaNomeArquivo(orc);
    docxDefinirTitulo(docx.getZip(), nomeArq);
    var blob = new Blob([docx.getZip().generate({ type: 'arraybuffer' })],
      { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nomeArq;
    a.click();
    URL.revokeObjectURL(a.href);
  } catch (e) {
    console.error(e);
    alert2('Erro ao gerar a proposta — marcações com problema no modelo: ' + _docxErroDetalhe(e), 'error');
  }
  return Promise.resolve();
}

// ─── GERAÇÃO — janela de impressão (alternativa enquanto não há modelo .docx) ─

function gerarPropostaOrc(orcId) {
  var orc = (D.orcamentos || []).find(function(o) { return o.id === orcId; });
  if (!orc) return;
  // 12-22: proposta gerada = enviada. Marca o orçamento e passa a solicitação
  // ligada de PENDENTE para ENVIADO (ver _solStatusDe).
  orc.propostaGeradaEm = new Date().toISOString();
  sv('orcamentos');
  var _sol = typeof _orcSolVinculada === 'function' ? _orcSolVinculada(orc) : null;
  if (_sol && String(_sol.status || 'PENDENTE').trim().toUpperCase() === 'PENDENTE') { _sol.status = 'ENVIADO'; sv('solicitacoesOrcamento'); }
  // 12-14: guarda a ordem dos coquetéis que o cliente recebeu na proposta —
  // sem ela gravada, a ordem era deduzida e o contrato podia sair diferente.
  if (!Array.isArray(orc.ordemCoqueteis) && typeof _orcCoqueteisOrdem === 'function') {
    var _ord = _orcCoqueteisOrdem(orc);
    if (_ord.length) { orc.ordemCoqueteis = _ord; sv('orcamentos'); }
  }

  if (D.propostaTemplateDocx && D.propostaTemplateDocx.base64) {
    var btn = document.getElementById('btn-gerar-proposta');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Gerando…'; }
    _propostaGerarDocx(orc).then(function() { rOrcProposta(orc); });
    return;
  }

  var w = window.open('', '_blank');
  if (!w) { alert2('O navegador bloqueou a janela. Permita pop-ups para gerar a proposta.', 'error'); return; }
  w.document.write(_propostaMontarHtml(orc));
  w.document.close();
}

function _propostaMontarHtml(orc) {
  var d = _propostaDadosComputados(orc);
  var p = d.p;
  var qBartender = d.qBartender, qBarback = d.qBarback, qHead = d.qHead, qCoord = d.qCoord, qCopeiro = d.qCopeiro;
  var destilados = d.destilados;

  var paginas = [];

  // ── Página 1: Capa ──────────────────────────────────────────────────────
  var capaLinhas = [];
  if (_propostaValor(orc, 'capa_numero'))   capaLinhas.push(['Proposta', _propostaNumeroEfetivo(orc) || '—']);
  capaLinhas.push(['Cliente', _propostaCliente(orc) || '—']);
  if (_propostaValor(orc, 'capa_telefone')) capaLinhas.push(['Contato', _propostaInfo(orc, 'contato') || '—']);
  paginas.push(
    '<div class="prop-page prop-capa">' +
      '<div class="prop-corner tl">r.</div><div class="prop-corner tr">r.</div>' +
      '<div class="prop-corner bl">r.</div><div class="prop-corner br">r.</div>' +
      '<div class="prop-frame">' +
        '<h1 class="prop-h1">PROPOSTA DE SERVIÇO</h1>' +
        '<div class="prop-logo">romero<span class="prop-dot">.</span></div>' +
        '<div class="prop-tag">coquetéis exclusivos</div>' +
        '<div class="prop-capa-dados">' +
          capaLinhas.map(function(l) { return '<div><strong>' + l[0] + ':</strong> ' + _propostaEsc(l[1]) + '</div>'; }).join('') +
          '<hr class="prop-hr">' +
          '<div><strong>Evento:</strong> ' + (_propostaValor(orc, 'capa_tipoEvento') ? _propostaEsc(_propostaTipoEvento(orc)) : '—') + '</div>' +
          '<div><strong>Data:</strong> ' + _propostaEsc((typeof fd === 'function') ? fd(orc.dataEvento) : (orc.dataEvento || '—')) + '</div>' +
          '<div><strong>Local:</strong> ' + (_propostaValor(orc, 'capa_local') ? _propostaEsc(_propostaLocalEvento(orc)) : '—') + '</div>' +
          '<div><strong>N° convidados:</strong> ' + (_propostaValor(orc, 'capa_convidados') ? (orc.convidados || '—') : '—') + '</div>' +
        '</div>' +
      '</div>' +
    '</div>');

  // ── Página 2: Institucional ─────────────────────────────────────────────
  if (_propostaValor(orc, 'pag_institucional')) {
    paginas.push(
      '<div class="prop-page">' +
        '<div class="prop-corner tl">r.</div><div class="prop-corner tr">r.</div>' +
        '<div class="prop-corner bl">r.</div><div class="prop-corner br">r.</div>' +
        '<div class="prop-frame">' +
          '<h2 class="prop-h2">CADA EVENTO É UMA CONVERSA.</h2>' +
          '<p class="prop-p">Há mais de 18 anos, atuamos com a coquetelaria clássica e autoral em casamentos, festas de 15 anos, aniversários e eventos corporativos.</p>' +
          '<div class="prop-box">Escuta ativa: criamos cada menu a partir do seu perfil e do estilo da celebração</div>' +
          '<div class="prop-box">Excelência técnica: bartenders experientes, processos bem estruturados e ritmo fluido de atendimento.</div>' +
          '<div class="prop-box">Estética funcional: um bar que é bonito, mas também pensado para funcionar com precisão.</div>' +
          '<div class="prop-box">Autenticidade: coquetéis que carregam histórias, não apenas sabores.</div>' +
        '</div>' +
      '</div>');
  }

  // ── Página 3: Cardápio ──────────────────────────────────────────────────
  if (_propostaValor(orc, 'pag_cardapio')) {
    var cardapioAtualHtml = _propostaCardapioTexto(orc);
    var cardapioHtml = cardapioAtualHtml
      ? '<div class="prop-cardapio">' + _propostaEsc(cardapioAtualHtml).replace(/\n/g, '<br>') + '</div>'
      : '<div class="prop-p" style="opacity:.6">(nenhum coquetel aplicado ainda na aba Cardápio)</div>';
    paginas.push(
      '<div class="prop-page">' +
        '<div class="prop-corner tl">r.</div><div class="prop-corner tr">r.</div>' +
        '<div class="prop-corner bl">r.</div><div class="prop-corner br">r.</div>' +
        '<div class="prop-frame">' +
          '<h2 class="prop-h2">SUGESTÃO DE CARDÁPIO</h2>' +
          '<p class="prop-p">Este é apenas um recorte do cardápio. Agende sua degustação e descubra outras opções do nosso cardápio.<br>' +
          'Durante a degustação, ajustamos sabores e criações ao seu perfil e ao clima do evento.</p>' +
          cardapioHtml +
        '</div>' +
      '</div>');
  }

  // ── Página 4: Equipe ─────────────────────────────────────────────────────
  if (_propostaValor(orc, 'pag_equipe')) {
    var estrutura = _propostaEquipeLista(d);
    paginas.push(
      '<div class="prop-page">' +
        '<div class="prop-corner tl">r.</div><div class="prop-corner tr">r.</div>' +
        '<div class="prop-corner bl">r.</div><div class="prop-corner br">r.</div>' +
        '<div class="prop-frame">' +
          '<h2 class="prop-h2">NOSSA EQUIPE</h2>' +
          '<p class="prop-p">Nossa equipe é treinada para que o bar acompanhe o ritmo da festa sem filas ou pausas indesejadas:</p>' +
          '<ul class="prop-lista">' + estrutura.map(function(e) { return '<li>' + e + '</li>'; }).join('') + '</ul>' +
          '<p class="prop-p">O <u>uniforme</u> (aventais, gravatas, blazeres, coletes, entre outros) acompanha o estilo do evento, mantendo técnica e elegância na apresentação.</p>' +
          '<p class="prop-p" style="font-size:12px">*Transporte e alimentação da equipe já inclusos no orçamento.</p>' +
          '<h3 class="prop-h3">MATERIAIS E INSUMOS</h3>' +
          '<p class="prop-p">Todos os insumos, copos e materiais alinhados de acordo com o seu evento.</p>' +
          '<h3 class="prop-h3">ESTRUTURA DO BAR</h3>' +
          '<p class="prop-p">Fornecida pelo decorador ou contratante. Consideramos ideal a proporção 1 metro de balcão por profissional, além da necessidade de divisórias internas para melhor organização e eficiência.</p>' +
        '</div>' +
      '</div>');
  }

  // ── Página 5: Investimento ───────────────────────────────────────────────
  var mostraEssencial = _propostaValor(orc, 'inv_essencial');
  var mostraCompleto  = _propostaValor(orc, 'inv_completo');
  if (mostraEssencial || mostraCompleto) {
    var invBlocos = [];
    if (mostraEssencial) invBlocos.push(
      '<h3 class="prop-h3 prop-under">Essencial</h3>' +
      '<p class="prop-p">Você fornece as bebidas e nós entregamos todo o serviço técnico e a estrutura Romero, garantindo execução impecável.</p>' +
      '<div class="prop-valor">' + fR(d.resumo.valorTotalEssencial) + '</div>' +
      '<div class="prop-extenso">(' + _propostaExtenso(d.resumo.valorTotalEssencial) + ')</div>');
    if (mostraCompleto) invBlocos.push(
      '<h3 class="prop-h3 prop-under">Completo</h3>' +
      '<p class="prop-p">Seleção de bebidas importadas incluída, com serviço ilimitado e preparo sob medida.' +
      (_propostaValor(orc, 'inv_destilados') && destilados.length ? ' Rótulos como ' + _propostaEsc(_propostaRotulos(destilados).join(', ')) + '.' : '') + '</p>' +
      '<div class="prop-valor">' + fR(d.resumo.valorTotal) + '</div>' +
      '<div class="prop-extenso">(' + _propostaExtenso(d.resumo.valorTotal) + ')</div>');
    if (_propostaValor(orc, 'inv_pagamento')) invBlocos.push(
      '<h3 class="prop-h3 prop-under">Forma de pagamento</h3>' +
      '<p class="prop-p">20% na contratação e 80% até 7 dias antes do evento. Eventuais quebras de materiais são cobradas após o evento, com transparência e alinhamento prévio.</p>');
    // Duração vem do orçamento (Calculadora → Taxas e adicionais: prevista +
    // horas extras antecipadas); antes era texto fixo "7 horas". Os 20% são
    // da hora extra pedida na hora, não mudam.
    var _tf = _propostaTempoFesta(orc), _sx = _tf.extras > 1 ? 's' : '';
    if (_propostaValor(orc, 'inv_tempoFesta')) invBlocos.push(
      '<h3 class="prop-h3 prop-under">Tempo de festa</h3>' +
      '<p class="prop-p">Serviço de recepção tem duração de ' + _tf.texto +
        (_tf.extras > 0 ? ' (já incluídas ' + _tf.extras + ' hora' + _sx + ' extra' + _sx + ' contratada' + _sx + ')' : '') +
        '. ' + (Number(orc.propostaValorHoraExtra) > 0 ? 'O valor da hora extra é de ' + _propostaValorTexto(Number(orc.propostaValorHoraExtra)) + '.' : 'O valor da hora extra é de 20% do total do orçamento.') + '</p>');
    paginas.push(
      '<div class="prop-page">' +
        '<div class="prop-corner tl">r.</div><div class="prop-corner tr">r.</div>' +
        '<div class="prop-corner bl">r.</div><div class="prop-corner br">r.</div>' +
        '<div class="prop-frame">' +
          '<h2 class="prop-h2">INVESTIMENTO</h2>' +
          invBlocos.join('') +
        '</div>' +
      '</div>');
  }

  // ── Página 6: Complementos ───────────────────────────────────────────────
  if (_propostaValor(orc, 'pag_complementos')) {
    var opcMarcados = _propostaOpcionaisMarcados(orc);
    var complementos = [
      ['Signature cocktail', 'Criação de coquetéis exclusivos para personalizar a sua comemoração.'],
      ['Torre de Taças', 'Momento de celebração do casal'],
      ['Shots Interativos', 'Para momentos descontraídos e de interação entre os convidados'],
      ['Whiskeria', 'Apreciação de whiskys com rótulos selecionados'],
      ['Gelo Especial', 'Formatos diferenciados, valorizam a apresentação dos coquetéis e preservam os sabores.'],
      ['Estações móveis', 'Traz praticidade e dinamismo.'],
    ];
    paginas.push(
      '<div class="prop-page">' +
        '<div class="prop-corner tl">r.</div><div class="prop-corner tr">r.</div>' +
        '<div class="prop-corner bl">r.</div><div class="prop-corner br">r.</div>' +
        '<div class="prop-frame">' +
          '<h2 class="prop-h2">QUER ELEVAR AINDA MAIS A EXPERIÊNCIA?</h2>' +
          '<p class="prop-p">Alguns formatos que costumam encantar:</p>' +
          // Opcionais marcados na aba Proposta (com valor); sem nenhum
          // marcado, a lista fixa de antes, "sob consulta".
          (opcMarcados.length
            ? opcMarcados.map(function(o) { return '<div class="prop-compl"><strong>' + _propostaEsc(o.nome) + '</strong>' + (o.descricao ? '<br>' + _propostaEsc(o.descricao) : '') + (o.valor ? '<br>' + fR(o.valor) : '') + '</div>'; }).join('')
            : complementos.map(function(c) { return '<div class="prop-compl"><strong>' + c[0] + '</strong><br>' + c[1] + '</div>'; }).join('') +
              '<p class="prop-p" style="text-align:center;margin-top:14px">Valores sob consulta</p>') +
        '</div>' +
      '</div>');
  }

  // ── Página 7: Contato ────────────────────────────────────────────────────
  if (_propostaValor(orc, 'pag_contato')) {
    paginas.push(
      '<div class="prop-page">' +
        '<div class="prop-corner tl">r.</div><div class="prop-corner tr">r.</div>' +
        '<div class="prop-corner bl">r.</div><div class="prop-corner br">r.</div>' +
        '<div class="prop-frame prop-contato">' +
          '<div class="prop-logo">romero<span class="prop-dot">.</span></div>' +
          '<div class="prop-tag">coquetéis exclusivos</div>' +
          '<div class="prop-contatos">' +
            '<div>📞 +55 (31) 2567-5614</div>' +
            '<div>📞 +55 (31) 99691-5614</div>' +
            '<div>🌐 romerocoqueteis.com</div>' +
            '<div>📷 @romerodrinksecoqueteis</div>' +
            '<div>✉️ contato@romerocoqueteis.com</div>' +
          '</div>' +
        '</div>' +
      '</div>');
  }

  var titulo = 'Proposta — ' + (orc.nomeCliente || 'Romero Coquetéis');

  return '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>' + _propostaEsc(titulo) + '</title>' +
    '<link rel="preconnect" href="https://fonts.googleapis.com">' +
    '<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=Nunito:wght@400;600;700&display=swap" rel="stylesheet">' +
    '<style>' + _propostaCss() + '</style>' +
    '</head><body>' + paginas.join('') +
    '<script>window.onload=function(){window.print()};<\/script>' +
    '</body></html>';
}

function _propostaCss() {
  return [
    '@page{size:A4;margin:0}',
    '*{box-sizing:border-box}',
    'body{margin:0;font-family:"Nunito",sans-serif;color:#2f3b30;background:#8a8168}',
    '.prop-page{width:210mm;min-height:297mm;background:#cdbb8e;padding:14mm;page-break-after:always;position:relative}',
    '.prop-page:last-child{page-break-after:auto}',
    '.prop-corner{position:absolute;width:28px;height:28px;border-radius:50%;background:#2f3b30;color:#d97a35;font-family:"Playfair Display",serif;font-weight:700;font-size:13px;display:flex;align-items:center;justify-content:center;z-index:2}',
    '.prop-corner.tl{top:10mm;left:10mm}.prop-corner.tr{top:10mm;right:10mm}',
    '.prop-corner.bl{bottom:10mm;left:10mm}.prop-corner.br{bottom:10mm;right:10mm}',
    '.prop-frame{border:1px solid #4a4636;padding:22mm 14mm;height:calc(297mm - 28mm);position:relative}',
    '.prop-frame::before{content:"";position:absolute;inset:4mm;border:1px solid #4a4636}',
    '.prop-h1{font-family:"Playfair Display",serif;font-size:26px;font-weight:700;margin:14mm 0 16mm;position:relative;z-index:1}',
    '.prop-h2{font-family:"Playfair Display",serif;font-size:22px;font-weight:700;margin:0 0 10px;position:relative;z-index:1}',
    '.prop-h3{font-family:"Playfair Display",serif;font-size:16px;font-weight:700;margin:16px 0 6px;position:relative;z-index:1}',
    '.prop-under{text-decoration:underline}',
    '.prop-p{font-size:13px;line-height:1.5;margin:0 0 10px;position:relative;z-index:1}',
    '.prop-logo{font-family:"Playfair Display",serif;font-size:44px;font-weight:700;text-align:center;margin:20mm 0 4px;position:relative;z-index:1}',
    '.prop-dot{color:#d97a35}',
    '.prop-tag{text-align:center;color:#d97a35;font-size:11px;letter-spacing:3px;text-transform:uppercase;margin-bottom:20mm;position:relative;z-index:1}',
    '.prop-capa-dados{font-size:13px;line-height:1.9;position:relative;z-index:1}',
    '.prop-hr{border:none;border-top:1px solid #4a4636;margin:10px 0}',
    '.prop-box{border:1px solid #d97a35;border-radius:4px;padding:10px 12px;margin-bottom:10px;font-size:12px;line-height:1.5;position:relative;z-index:1}',
    '.prop-cardapio{font-size:13px;line-height:1.7;white-space:pre-wrap;position:relative;z-index:1}',
    '.prop-lista{font-size:13px;line-height:1.8;margin:0 0 10px;padding-left:18px;position:relative;z-index:1}',
    '.prop-valor{font-family:"Playfair Display",serif;font-size:20px;font-weight:700;margin:4px 0 14px;position:relative;z-index:1}',
    '.prop-extenso{font-size:12px;font-style:italic;margin:-10px 0 14px;position:relative;z-index:1}',
    '.prop-compl{font-size:13px;line-height:1.5;margin-bottom:12px;position:relative;z-index:1}',
    '.prop-contato{display:flex;flex-direction:column;justify-content:center;align-items:center}',
    '.prop-contatos{margin-top:30mm;font-size:13px;line-height:2.2;text-align:center;position:relative;z-index:1}',
    '@media print{.prop-page{-webkit-print-color-adjust:exact;print-color-adjust:exact}}',
  ].join('');
}
