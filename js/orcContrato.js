// ─── GERAR CONTRATO A PARTIR DO ORÇAMENTO (pedido dela 10-22) ───────────────
// Botão "Gerar contrato" no card do orçamento: pergunta o pacote fechado,
// quem fornece as bebidas e os dados que o orçamento não tem. Gera o .docx e
// registra o contrato igual à tela Contratos (agenda + parcelas 20/80
// pendentes no financeiro + ficha de produção). O orçamento fica ligado ao
// contrato (orc.contratoId) — clicar de novo só baixa o .docx outra vez.
//
// Modelos (10-23): 3 contratos, um por forma de fornecimento das bebidas —
// Bebidas cliente / Bebidas consignadas / Bebidas Romero — importados na barra
// da lista de Orçamentos. O TEXTO do contrato (cláusulas, itens de reposição,
// valores fixos, formato) vem só do modelo: o sistema só troca as marcações.
// Valores que mudam por contrato (hora extra, convidado extra, duração,
// equipe, coquetéis, destilados) são campos da janela, já preenchidos com o
// que o orçamento tem e editáveis — sem conta inventada pelo sistema.
//
// Desconto (negociação): valor fechado, % ou R$; contrato, parcelas e
// Financeiro usam o valor final.

var CONTRATO_TEMPLATE_MAX_BYTES = 15 * 1024 * 1024;
var CONTRATO_MODELOS = [
  { id: 'cliente',     chave: 'contratoTemplateBebCliente',     rotulo: 'Bebidas cliente',     cor: 'var(--blue)' },
  { id: 'consignadas', chave: 'contratoTemplateBebConsignadas', rotulo: 'Bebidas consignadas', cor: 'var(--amber)' },
  { id: 'romero',      chave: 'contratoTemplateBebRomero',      rotulo: 'Bebidas Romero',      cor: 'var(--green)' },
];
var _orcContratoId = null;

function _contratoModeloInfo(tipo) { return CONTRATO_MODELOS.find(function(m) { return m.id === tipo; }) || null; }

// Modelo importado para o tipo de bebida. Os modelos por pacote de antes
// (Essencial/Completo, 10-22) e o único antigo ficam só de reserva.
function _contratoModelo(tipo) {
  var m = _contratoModeloInfo(tipo);
  var ok = function(t) { return t && t.base64 ? t : null; };
  return ok(m && D[m.chave]) ||
    ok(tipo === 'romero' ? D.contratoTemplateCompleto : D.contratoTemplateEssencial) ||
    ok(D.contratoTemplateDocx);
}

// Barra "Modelos do contrato" na lista de Orçamentos (abaixo da da proposta).
function contratoModelosBarraHTML() {
  var linha = function(m) {
    var tpl = D[m.chave];
    return '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">' +
      '<span style="font-size:11px;font-weight:700;color:' + m.cor + ';text-transform:uppercase;letter-spacing:.5px;min-width:190px">Contrato ' + m.rotulo + ' (.docx)</span>' +
      (tpl
        ? '<span style="font-size:12px;color:var(--green)">✓ ' + _propostaEsc(tpl.nome || 'modelo.docx') + (tpl.importadoEm ? ' · ' + new Date(tpl.importadoEm).toLocaleDateString('pt-BR') : '') + '</span>'
        : '<span style="font-size:12px;color:var(--text3)">Nenhum modelo importado.</span>') +
      (tpl ? '<button class="btn-sm" onclick="baixarModeloDocx(\'' + m.id + '\')" title="Baixa o modelo que o sistema está usando" style="background:var(--bg3);margin-left:auto">Baixar modelo</button>' : '') +
      '<label class="btn-sm" style="background:var(--bg3);cursor:pointer' + (tpl ? '' : ';margin-left:auto') + '">' + (tpl ? 'Substituir modelo' : 'Importar modelo') +
        '<input type="file" accept=".docx" onchange="contratoImportarModelo(this,\'' + m.id + '\')" style="display:none"></label>' +
    '</div>';
  };
  return '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:12px 16px;margin-bottom:16px;display:grid;gap:8px">' +
    CONTRATO_MODELOS.map(linha).join('') +
  '</div>';
}

// Valor final com o desconto: tipo '%', 'R$' ou 'final' (ela digita direto o
// valor fechado na negociação e o desconto sai da diferença).
function _orcContratoAplicarDesconto(bruto, tipo, qtd) {
  var n = Math.max(0, Number(qtd) || 0);
  var desc = tipo === '%' ? bruto * n / 100 : tipo === 'final' ? (n ? Math.max(0, bruto - n) : 0) : n;
  desc = Math.round(Math.min(desc, bruto) * 100) / 100;
  return { bruto: bruto, desconto: desc, final: Math.round((bruto - desc) * 100) / 100 };
}

function _orcContratoDoOrc(orc) {
  if (!orc || !orc.contratoId) return null;
  return (D.contratos || []).find(function(c) { return c.id === orc.contratoId; }) || null;
}

// Botão do card/cabeçalho do orçamento.
function orcContratoBotaoHTML(orc, pararClique) {
  var stop = pararClique ? 'event.stopPropagation();' : '';
  if (_orcContratoDoOrc(orc)) {
    return '<button class="btn-sm" onclick="' + stop + 'orcBaixarContrato(\'' + orc.id + '\')" title="Contrato já gerado para este orçamento — clique para baixar o .docx de novo" style="background:var(--bg3);color:var(--green);border:1px solid var(--green)">Contrato gerado</button>' +
      '<button class="btn-sm" onclick="' + stop + 'orcAbrirAtualizarContrato(\'' + orc.id + '\')" title="Mudar valor ou dados do contrato e gerar o Word de novo" style="background:var(--bg3);color:var(--blue);border:1px solid var(--blue)">Atualizar contrato</button>';
  }
  // Contrato feito fora do sistema, vinculado em Contratos → Vincular propostas
  // (ou pela tela Resultado por Evento): só avisa, não gera/baixa Word.
  var ext = (D.contratos || []).find(function(c) { return c.status !== 'cancelado' && (c.id === orc.contratoExternoId || c.orcamentoId === orc.id); });
  if (ext) {
    return '<span title="Contrato de ' + String(ext.nome || '').replace(/"/g, '&quot;') + ' — feito fora do sistema" style="font-size:11px;font-weight:600;color:var(--green);background:var(--green-bg);padding:4px 10px;border-radius:999px;white-space:nowrap">Contrato fora do sistema</span>' +
      (orc.contratoExternoId ? ' <button class="btn-sm" onclick="' + stop + 'desvincularContratoExterno(\'' + orc.id + '\')" title="Soltar este orçamento do contrato" style="background:var(--bg3);color:var(--text2)">Desfazer</button>' : '');
  }
  return '<button class="btn-sm" onclick="' + stop + 'orcAbrirGerarContrato(\'' + orc.id + '\')" title="Gerar o contrato deste orçamento" style="background:var(--blue-solid);color:#fff">Gerar contrato</button>';
}

function _orcContratoModalEl() {
  var el = document.getElementById('morc-contrato');
  if (el) return el;
  el = document.createElement('div');
  el.className = 'modal-overlay';
  el.id = 'morc-contrato';
  el.innerHTML = '<div class="modal" style="max-width:640px;width:95%">' +
    '<div class="modal-head"><span class="modal-title">Gerar contrato</span>' +
    '<button class="modal-close" onclick="closeM(\'morc-contrato\')">×</button></div>' +
    '<div id="morc-contrato-corpo" style="padding:14px 18px;max-height:80vh;overflow:auto"></div></div>';
  document.body.appendChild(el);
  return el;
}

function orcAbrirGerarContrato(orcId) {
  var orc = (D.orcamentos || []).find(function(o) { return o.id === orcId; });
  if (!orc) return;
  if (_orcContratoDoOrc(orc)) { orcBaixarContrato(orcId); return; }
  _orcContratoId = orcId;
  _orcContratoAtualizando = null;
  _orcContratoModalEl();
  _orcContratoRender(orc);
  openM('morc-contrato');
}

// ─── ATUALIZAR CONTRATO JÁ GERADO (pedido 12-10) ────────────────────────────
// Reabre a janela com o que foi gravado no contrato; ela muda o valor (ou
// outro campo), o .docx sai de novo e o MESMO contrato é atualizado (Agenda e
// Produção acompanham). Parcelas no Financeiro não mudam sozinhas: se o valor
// mudou, pergunta e abre o Plano, que refaz só as pendentes.
var _orcContratoAtualizando = null;

function orcAbrirAtualizarContrato(orcId) {
  var orc = (D.orcamentos || []).find(function(o) { return o.id === orcId; });
  var c = _orcContratoDoOrc(orc);
  if (!c) return;
  _orcContratoId = orcId;
  _orcContratoAtualizando = c.id;
  _orcContratoModalEl();
  // Plano que estava no contrato (a prévia segue o valor novo).
  _orcContratoRender(orc, (c.planoPagamento && c.planoPagamento.cfg) || null);
  var set = function(id, v, manual) {
    var el = document.getElementById(id);
    if (!el || v == null || v === '') return;
    el.value = String(v);
    if (manual) el.dataset.manual = 1;
  };
  var opc = document.querySelector('input[name="morc-opcao"][value="' + (c.pacote || orc.pacoteFechado || 'completo') + '|' + (c.bebidasPor || 'romero') + '"]');
  if (opc) opc.checked = true;
  set('morc-desc-tipo', 'final');
  set('morc-desc', fmtValorBR(Number(c.valorNum) || _planoValorContrato(c)));
  set('morc-nome', c.nome);
  set('morc-cpf', c.cpf);
  set('morc-endereco', c.endereco);
  set('morc-endereco-evento', c.enderecoEvento || c.local);
  set('morc-evento-frase', c.eventoFrase);
  // Casamento já gravado sem cerimônia = escolheu "Sem cerimônia" (12-29).
  set('morc-cerimonia', c.cerimonia || 'nenhuma');
  set('morc-cerimonia-hora', c.cerimoniaHora);
  _orcContratoCerimoniaMudou();
  set('morc-hora', c.hrInicio);
  set('morc-duracao', c.duracaoHoras ? String(c.duracaoHoras).replace('.', ',') : '');
  set('morc-modulos', c.modulos, true);
  set('morc-equipe', (c.equipeTexto || '').split(' · ').join('\n'));
  set('morc-coqueteis', _orcContratoOrdenarCoqueteis(c.coqueteisTexto || c.cardapio, orc));
  set('morc-destilados', c.destiladosTexto || c.bebidasRomero);
  set('morc-copos', c.coposTexto);
  set('morc-consig', c.consignadasTexto);
  // Hora extra e convidado extra: recalculados pelo valor novo (não marcados
  // como digitados), igual na geração.
  var titulo = document.querySelector('#morc-contrato .modal-title');
  if (titulo) titulo.textContent = 'Atualizar contrato';
  var btn = document.getElementById('btn-morc-gerar');
  if (btn) btn.textContent = 'Atualizar contrato (.docx)';
  var aviso = document.querySelector('#morc-contrato-corpo [data-aviso-gerar]');
  if (aviso) aviso.innerHTML = 'Ao atualizar: o mesmo contrato é regravado com os dados acima e o Word sai de novo. Agenda e Produção acompanham. Se o valor mudou, o sistema pergunta antes de refazer as parcelas pendentes no Financeiro — as pagas não mudam.';
  _orcContratoBebidasMudou();
  _orcContratoHoraFim();
  _orcContratoModulosSugeridos();
  _orcContratoAtualizarTotal();
  openM('morc-contrato');
}

// ─── SUGESTÕES A PARTIR DO ORÇAMENTO (editáveis na janela) ──────────────────

function _orcContratoEquipeSugerida(orc) {
  var d = _propostaDadosComputados(orc);
  var linhas = [];
  var add = function(q, sing, plur) { if (q) linhas.push(q + ' ' + (q > 1 ? plur : sing)); };
  add(d.qHead, 'Head Bartender', 'Head Bartenders');
  add(d.qBartender, 'Bartender', 'Bartenders');
  add(d.qBarback, 'Bar Back', 'Bar Backs');
  add(d.qCoord, 'Coordenador', 'Coordenadores');
  add(d.qCopeiro, 'Copeiro', 'Copeiros');
  return linhas.join('\n');
}

// Atualizar contrato (12-14): o texto gravado no contrato vinha na ordem da
// época em que foi gerado. Mantém as linhas como estão (ela pode ter editado),
// só põe na ordem atual dos coquetéis do orçamento. Linha que não é de nenhum
// coquetel do orçamento fica no fim, na ordem em que estava.
function _orcContratoOrdenarCoqueteis(texto, orc) {
  if (!texto || typeof _orcCoqueteisOrdem !== 'function') return texto;
  var ordem = _orcCoqueteisOrdem(orc).map(_orcContratoNorm);
  if (!ordem.length) return texto;
  var linhas = String(texto).split('\n').filter(function(l) { return l.trim(); });
  var pos = function(l) {
    var nome = _orcContratoNorm(l.replace(/^[\s\-•*]+/, ''));
    var melhor = -1, tam = 0;
    ordem.forEach(function(o, i) {
      if (o && nome.indexOf(o) === 0 && o.length > tam) { melhor = i; tam = o.length; }
    });
    return melhor === -1 ? 9999 : melhor;
  };
  return linhas.map(function(l, i) { return { l: l, p: pos(l), i: i }; })
    .sort(function(a, b) { return (a.p - b.p) || (a.i - b.i); })
    .map(function(x) { return x.l; }).join('\n');
}

// "- Moscow Mule (descrição da ficha)" — uma linha por coquetel.
function _orcContratoCoqueteisSugeridos(orc) {
  var nomes = _orcCoqueteisOrdem(orc);
  return nomes.map(function(n) {
    var ficha = (typeof _propostaFichaDoCoquetel === 'function') ? _propostaFichaDoCoquetel(n) : null;
    var desc = ficha && ficha.descricao ? String(ficha.descricao).split('\n')[0].trim() : '';
    return '- ' + _propostaNomeProprio(n) + (desc ? ' (' + desc + ')' : '');
  }).join('\n');
}

// "Vodka Absolut, Whiskey Jameson e Gin Beefeater"
function _orcContratoDestiladosSugeridos(orc) {
  var lista = _propostaRotulos(_propostaDadosComputados(orc).destilados);
  if (lista.length < 2) return lista.join('');
  return lista.slice(0, -1).join(', ') + ' e ' + lista[lista.length - 1];
}

// ─── 12-10: cerimônia, copos, bebidas consignadas ───────────────────────────

function _orcContratoNorm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); }

// Sugestão da frase do evento (12-14): "no aniversário de 20 anos de Luiza",
// "no casamento de Ana e João", "no evento Empresa X". É só o começo — ela
// confere da/do/de na janela.
function _orcContratoEventoFraseSugerida(orc) {
  var tipoId = ((orc && orc.calcParams) || {}).tipoEvento || '';
  var tipo = typeof _propostaTipoLabel === 'function' ? _propostaTipoLabel((orc && orc.calcParams) || {}) : '';
  var nome = String((orc && orc.nomeCliente) || '').trim();
  var solicitante = typeof _propostaInfo === 'function' ? _propostaInfo(orc, 'solicitadoPor') : '';
  if (solicitante) nome = nome.split(/\s+[-–\/|]\s+/).filter(function(p) { return _orcContratoNorm(p) !== _orcContratoNorm(solicitante); }).join(' ').trim();
  var tudo = _orcContratoNorm(tipoId + ' ' + tipo + ' ' + nome);
  var limpa = function(s, re) { return s.replace(re, ' ').replace(/\s+[-–\/|]\s+/g, ' ').replace(/\s+/g, ' ').trim(); };
  var pessoa;
  if (/casamento|bodas|noivado/.test(tudo)) {
    pessoa = limpa(nome, /\b(casamento|noivado)\b/gi);
    var palavra = /bodas/.test(tudo) ? 'nas bodas' : /noivado/.test(tudo) ? 'no noivado' : 'no casamento';
    return palavra + (pessoa ? ' de ' + _propostaNomeProprio(pessoa) : '');
  }
  if (/anivers|\banos\b|debutante/.test(tudo)) {
    var idade = /(\d{1,3})\s*anos?\b/i.exec(nome);
    pessoa = limpa(nome, /\b(anivers[aá]rio|niver|festa|\d{1,3}\s*anos?)(?![\wÀ-ú])/gi).replace(/^(de|da|do)\s+/i, '');
    return 'no aniversário' + (idade ? ' de ' + idade[1] + ' anos' : '') + (pessoa ? ' de ' + _propostaNomeProprio(pessoa) : '');
  }
  if (/formatura/.test(tudo)) {
    pessoa = limpa(nome, /\bformatura\b/gi);
    return 'na formatura' + (pessoa ? ' de ' + _propostaNomeProprio(pessoa) : '');
  }
  var t = typeof _propostaTipoEvento === 'function' ? _propostaTipoEvento(orc) : (tipo + ' ' + nome);
  return 'no evento ' + t;
}

function _orcContratoEhCasamento(orc) {
  var p = (orc && orc.calcParams) || {};
  if (p.tipoEvento === 'casamento') return true;
  return /casamento/.test(_orcContratoNorm(typeof _propostaTipoEvento === 'function' ? _propostaTipoEvento(orc) : ''));
}

// Valor de reposição (regra dela): caneca R$ 55, porta retrato R$ 80, copo R$ 40.
function _orcContratoValorReposicao(nome) {
  var n = _orcContratoNorm(nome);
  if (/porta.?retrato/.test(n)) return 80;
  if (/caneca/.test(n)) return 55;
  return 40;
}

// Copos usados pelos coquetéis do orçamento (com troca de copo já aplicada:
// vem dos insumos do orçamento da categoria de copos). Sem isso, cai no copo
// da ficha de cada coquetel. Porta retrato sempre entra.
function _orcContratoCoposLista(orc) {
  var catCopos = typeof CAT_COPOS !== 'undefined' ? CAT_COPOS : 'COPOS E TAÇAS';
  var ehCopo = function(i) {
    var cat = typeof categoriaAtualDoInsumo === 'function' ? categoriaAtualDoInsumo(i.nome, i.cat) : i.cat;
    return _orcContratoNorm(cat) === _orcContratoNorm(catCopos);
  };
  var nomes = [];
  var add = function(n) {
    n = String(n || '').trim();
    if (n && !nomes.some(function(x) { return _orcContratoNorm(x) === _orcContratoNorm(n); })) nomes.push(n);
  };
  (orc.insumos || []).filter(function(i) { return (i.coqueteis || []).length && ehCopo(i); }).forEach(function(i) { add(i.nome); });
  if (!nomes.length && typeof nomeCopoDaFicha === 'function') {
    (typeof _orcCoqueteisOrdem === 'function' ? _orcCoqueteisOrdem(orc) : []).forEach(function(c) {
      add(nomeCopoDaFicha(typeof _propostaFichaDoCoquetel === 'function' ? _propostaFichaDoCoquetel(c) : null));
    });
  }
  if (!nomes.some(function(n) { return /porta.?retrato/.test(_orcContratoNorm(n)); })) nomes.push('Porta retrato');
  return nomes.map(function(n) { return { nome: _propostaNomeProprio(n), valor: _orcContratoValorReposicao(n) }; });
}

// "- Longo Xtar. Reposição: R$ 40,00 (unidade)" — formato dos contratos dela.
function _orcContratoCoposSugeridos(orc) {
  return _orcContratoCoposLista(orc).map(function(c) {
    return '- ' + c.nome + '. Reposição: ' + fR(c.valor) + ' (unidade)';
  }).join('\n');
}

// "VODKA ABSOLUT 1000ML" → "Vodka Absolut – 1000ml"
function _orcContratoRotuloBebida(nome) {
  var m = /^(.*?)\s*[-–]?\s*(\d+(?:[.,]\d+)?)\s*(ML|L|LT|LTS|LITROS?|CL)\s*$/i.exec(String(nome || '').trim());
  if (!m) return _propostaNomeProprio(nome);
  return _propostaNomeProprio(m[1]) + ' – ' + m[2] + m[3].toLowerCase();
}

// Estatística da Estimativa de Bebidas (Ref. Consumo) com o filtro do evento:
// tipo de evento + faixa de convidados (±25%). Sem festa parecida nessa
// faixa, usa todas as festas do tipo.
function _orcContratoEstatsEvento(orc) {
  if (typeof _rcGetStats !== 'function') return { stats: {}, grupo: '', faixa: null };
  var tipo = ((orc.calcParams || {}).tipoEvento) || 'outros';
  var grupo = typeof _calcTipoToGrupoRC === 'function' ? _calcTipoToGrupoRC(tipo) : 'CASAMENTO';
  var conv = Number(orc.convidados) || 0;
  var faixa = conv ? { min: Math.floor(conv * 0.75), max: Math.ceil(conv * 1.25) } : null;
  return { comFaixa: faixa ? _rcGetStats(faixa) : {}, semFaixa: _rcGetStats(), grupo: grupo, faixa: faixa };
}

// Linhas da tabela: { bebida, estimativa, valor } a partir dos destilados do
// orçamento. Estimativa = "Médio a Máximo" garrafas da Estimativa de Bebidas
// (filtro do evento); valor = preço de revenda do Cadastro de Insumos
// (temporada do orçamento). Sem dado: fica em branco pra ela preencher.
function _orcContratoConsignadasLista(orc) {
  var dest = typeof _propostaDadosComputados === 'function' ? _propostaDadosComputados(orc).destilados : [];
  var est = _orcContratoEstatsEvento(orc);
  var temporada = (orc.calcParams && orc.calcParams.temporada) || 'baixa';
  var dois = function(n) { return n < 10 ? '0' + n : String(n); };
  return dest.map(function(nome) {
    var rc = typeof _rcMapFichaItemToRC === 'function' ? _rcMapFichaItemToRC(nome) : null;
    var d = rc && est.comFaixa[est.grupo] && est.comFaixa[est.grupo][rc];
    if (!d || d.avg == null) d = rc && est.semFaixa[est.grupo] && est.semFaixa[est.grupo][rc];
    var estimativa = '';
    if (d && d.avg != null) {
      var a = Math.ceil(d.avg), b = Math.ceil(d.max != null ? d.max : d.avg);
      estimativa = (a === b ? dois(a) : dois(a) + ' a ' + dois(b)) + ' und';
    }
    var ins = typeof buscarInsumoPorNome === 'function' ? buscarInsumoPorNome(nome) : null;
    var rev = ins ? Number(temporada === 'alta' ? ins.revendaAltaTemporada : ins.revendaBaixaTemporada) || 0 : 0;
    return { bebida: _orcContratoRotuloBebida(nome), estimativa: estimativa, valor: rev ? fR(rev) : '' };
  });
}

function _orcContratoConsignadasSugeridas(orc) {
  return _orcContratoConsignadasLista(orc).map(function(l) { return l.bebida + ' | ' + l.estimativa + ' | ' + l.valor; }).join('\n');
}

function _orcContratoConsignadasNota(orc) {
  var est = _orcContratoEstatsEvento(orc);
  return 'Estimativa de Bebidas filtrada por ' + _propostaFrase(est.grupo) +
    (est.faixa ? ', de ' + est.faixa.min + ' a ' + est.faixa.max + ' convidados' : '') +
    ' (médio a máximo de garrafas); valor = preço de revenda do Cadastro de Insumos (' + (((orc.calcParams || {}).temporada) === 'alta' ? 'alta' : 'baixa') + ' temporada).';
}

// Texto da janela → linhas da tabela do contrato.
function _orcContratoConsignadasParse(txt) {
  return String(txt || '').split('\n').map(function(l) { return l.trim(); }).filter(Boolean).map(function(l) {
    var p = l.split('|').map(function(s) { return s.trim(); });
    return { BEBIDA: p[0] || '', ESTIMATIVA: p[1] || '', VALOR: p[2] || '' };
  });
}

// Data de término do bar: dia seguinte quando passa da meia-noite.
function _orcContratoDataTermino(dataISO, hrInicio, duracao) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataISO || '') || !hrInicio || !(duracao > 0)) return dataISO || '';
  var hm = hrInicio.split(':').map(Number);
  var dias = Math.floor((hm[0] * 60 + (hm[1] || 0) + Math.round(duracao * 60)) / (24 * 60));
  var d = new Date(dataISO + 'T12:00:00');
  d.setDate(d.getDate() + dias);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function _orcContratoDuracaoSugerida(orc) {
  var t = _propostaTempoFesta(orc);
  return t.total ? String(t.total) : '';
}

// ─── JANELA ──────────────────────────────────────────────────────────────────

function _orcContratoRender(orc, cfgPlano) {
  var corpo = document.getElementById('morc-contrato-corpo');
  if (!corpo) return;
  var tituloModal = document.querySelector('#morc-contrato .modal-title');
  if (tituloModal) tituloModal.textContent = 'Gerar contrato';
  var esc = function(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); };
  var r = (typeof _orcCalcResumo === 'function') ? _orcCalcResumo(orc) : {};
  var campo = 'width:100%;box-sizing:border-box';
  var secao = function(t) { return '<div style="grid-column:1/-1;font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;border-top:1px solid var(--border);padding-top:10px;margin-top:4px">' + t + '</div>'; };
  // Uma escolha só: pacote + quem fornece as bebidas (11-23). Completo = bebidas
  // Romero; Essencial = bebidas do cliente ou consignadas.
  var opcPacote = function(pacote, bebidas, rotulo, sub, total, porPessoa, cor) {
    return '<label style="flex:1;min-width:160px;display:flex;gap:8px;align-items:flex-start;background:var(--bg3);border:1px solid var(--border2);border-radius:var(--radius);padding:10px 12px;cursor:pointer">' +
      '<input type="radio" name="morc-opcao" value="' + pacote + '|' + bebidas + '" onchange="_orcContratoPacoteMudou()" style="width:auto;margin:3px 0 0">' +
      '<span><span style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;color:' + cor + '">' + rotulo + '</span>' +
      '<span style="display:block;font-size:11px;color:var(--text2);margin-bottom:2px">' + sub + '</span>' +
      '<span style="display:block;font-family:var(--mono);font-size:15px;font-weight:600;color:' + cor + '">' + fR(total) + '</span>' +
      '<span style="display:block;font-size:10px;color:var(--text3)">' + (porPessoa ? fR(porPessoa) + ' / pessoa' : '') + '</span></span></label>';
  };

  corpo.innerHTML =
    '<div style="font-size:13px;font-weight:600;color:var(--text);margin-bottom:2px">' + esc((orc.numeroProposta ? orc.numeroProposta + ' · ' : '') + (orc.nomeCliente || 'Sem nome')) + '</div>' +
    '<div style="font-size:11px;color:var(--text3);margin-bottom:14px">' + fd(orc.dataEvento) + (orc.convidados ? ' · ' + orc.convidados + ' conv.' : '') + '</div>' +

    '<label class="lbl">Qual pacote foi fechado? *</label>' +
    '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:4px">' +
      opcPacote('essencial', 'cliente', 'Pacote Essencial', 'Bebidas do cliente', r.valorTotalEssencial, r.porPessoaEssencial, 'var(--blue)') +
      opcPacote('essencial', 'consignadas', 'Pacote Essencial', 'Bebidas consignadas', r.valorTotalEssencial, r.porPessoaEssencial, 'var(--amber)') +
      opcPacote('completo', 'romero', 'Pacote Completo', 'Bebidas Romero', r.valorTotal, r.porPessoa, 'var(--green)') +
    '</div>' +
    '<div id="morc-modelo-aviso" style="font-size:11px;color:var(--text3);margin-bottom:10px"></div>' +

    '<div style="margin-bottom:12px">' +
      '<label class="lbl">Desconto (valor negociado)</label>' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
        '<select id="morc-desc-tipo" class="inp" onchange="_orcContratoAtualizarTotal()" style="width:auto"><option value="final">Valor fechado (R$)</option><option value="%">Desconto em %</option><option value="R$">Desconto em R$</option></select>' +
        '<input id="morc-desc" class="inp" type="text" inputmode="decimal" placeholder="ex: 3.300,00" oninput="_orcContratoAtualizarTotal()" style="width:130px;text-align:right">' +
        '<div id="morc-total" style="margin-left:auto;text-align:right;font-size:12px;color:var(--text3)"></div>' +
      '</div>' +
    '</div>' +

    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      secao('Cliente') +
      '<div style="grid-column:1/-1"><label class="lbl">Nome completo *</label><input id="morc-nome" class="inp" type="text" value="' + esc(typeof _propostaCliente === 'function' ? _propostaCliente(orc) : orc.nomeCliente) + '" style="' + campo + '"></div>' +
      '<div><label class="lbl">CPF/CNPJ *</label><input id="morc-cpf" class="inp" type="text" inputmode="numeric" placeholder="000.000.000-00" onblur="this.value=_orcFormatarDoc(this.value)" style="' + campo + '"></div>' +
      '<div></div>' +
      '<div style="grid-column:1/-1"><label class="lbl">Endereço residencial *</label><input id="morc-endereco" class="inp" type="text" placeholder="Rua, número, bairro, cidade/UF" style="' + campo + '"></div>' +

      secao('Evento') +
      // Frase do evento com concordância ({{EVENTO_FRASE}}, 12-14).
      '<div style="grid-column:1/-1"><label class="lbl">Evento (como sai no contrato) *</label><input id="morc-evento-frase" class="inp" type="text" value="' + esc(_orcContratoEventoFraseSugerida(orc)) + '" style="' + campo + '">' +
        '<div style="font-size:10px;color:var(--text3);margin-top:2px">Entra depois de "atender ' + esc(orc.convidados || 'N') + ' convidados …". Ex.: no aniversário de 50 anos da Ana Luiza / no casamento de Ana e João / na formatura de Pedro. Confira da/do/de.</div></div>' +
      '<div style="grid-column:1/-1"><label class="lbl">Endereço do evento *</label><input id="morc-endereco-evento" class="inp" type="text" placeholder="Como deve sair no contrato (ex: Clube do Ipê: Alameda do Ipê Amarelo, 1040…)" style="' + campo + '"></div>' +
      // Casamento: cerimônia na igreja ou no local da festa ({{CERIMONIA_NO_LOCAL}}, 12-10).
      (_orcContratoEhCasamento(orc)
        ? '<div><label class="lbl">Cerimônia *</label><select id="morc-cerimonia" class="inp" onchange="_orcContratoCerimoniaMudou()" style="' + campo + '">' +
            '<option value="">Escolha…</option><option value="local">No local do evento</option><option value="igreja">Na igreja</option><option value="nenhuma">Sem cerimônia</option></select></div>' +
            '<div id="morc-cerimonia-hora-box"><label class="lbl">Horário da cerimônia *</label><input id="morc-cerimonia-hora" class="inp" type="time" style="' + campo + '"></div>'
        : '') +
      '<div><label class="lbl">Horário de início da festa *</label><input id="morc-hora" class="inp" type="time" oninput="_orcContratoHoraFim()" onchange="_orcContratoHoraFim()" style="' + campo + '"></div>' +
      '<div><label class="lbl">Duração do bar (horas) *</label><input id="morc-duracao" class="inp" type="text" inputmode="decimal" oninput="_orcContratoHoraFim()" value="' + esc(_orcContratoDuracaoSugerida(orc)) + '" style="' + campo + '"></div>' +
      '<div id="morc-hora-fim" style="grid-column:1/-1;font-size:12px;color:var(--text3);margin-top:-4px"></div>' +
      '<div><label class="lbl">Módulos de bar (1,20m cada) *</label><input id="morc-modulos" class="inp" type="number" min="1" step="1" placeholder="ex: 2" oninput="this.dataset.manual=1" style="' + campo + '"></div>' +
      '<div style="font-size:10px;color:var(--text3);align-self:end;padding-bottom:10px">1 módulo por Bartender e por Head Bartender da equipe abaixo. Dá pra editar.</div>' +
      '<div><label class="lbl">Valor da hora extra (R$) *</label><input id="morc-he" class="inp" type="text" inputmode="decimal" oninput="this.dataset.manual=1" placeholder="escolha o pacote" style="' + campo + '"></div>' +
      '<div><label class="lbl">Valor por convidado extra (R$) *</label><input id="morc-convextra" class="inp" type="text" inputmode="decimal" oninput="this.dataset.manual=1" placeholder="escolha o pacote" style="' + campo + '"></div>' +
      '<div style="grid-column:1/-1;font-size:10px;color:var(--text3);margin-top:-4px">Calculados pelo valor final do contrato (já com o valor fechado ou desconto): hora extra = 20% do valor final; convidado extra = valor final por pessoa arredondado pra cima + R$ 10,00. Dá pra editar.</div>' +
      '<div style="grid-column:1/-1"><label class="lbl">Equipe (uma por linha)</label><textarea id="morc-equipe" class="inp" rows="3" oninput="_orcContratoModulosSugeridos()" style="' + campo + ';resize:vertical">' + esc(_orcContratoEquipeSugerida(orc)) + '</textarea></div>' +
      '<div style="grid-column:1/-1"><label class="lbl">Coquetéis (um por linha)</label><textarea id="morc-coqueteis" class="inp" rows="5" style="' + campo + ';resize:vertical">' + esc(_orcContratoCoqueteisSugeridos(orc)) + '</textarea></div>' +
      '<div id="morc-destilados-row" style="grid-column:1/-1"><label class="lbl">Destilados</label><textarea id="morc-destilados" class="inp" rows="2" style="' + campo + ';resize:vertical">' + esc(_orcContratoDestiladosSugeridos(orc)) + '</textarea></div>' +
      '<div style="grid-column:1/-1;font-size:10px;color:var(--text3);margin-top:-4px">Equipe, coquetéis e destilados vêm do orçamento — ajuste o que for diferente no contrato.</div>' +
      // Copos dos coquetéis com valor de reposição ({{COPOS}}, 12-10).
      '<div style="grid-column:1/-1"><label class="lbl">Copos — valor de reposição (um por linha)</label><textarea id="morc-copos" class="inp" rows="4" style="' + campo + ';resize:vertical">' + esc(_orcContratoCoposSugeridos(orc)) + '</textarea>' +
        '<div style="font-size:10px;color:var(--text3);margin-top:2px">Copos dos coquetéis do orçamento: copo R$ 40,00, caneca R$ 55,00 e porta retrato sempre R$ 80,00. Dá pra editar.</div></div>' +
      // Tabela de bebidas consignadas ({{#BEBIDAS_CONSIGNADAS}}, 12-10).
      '<div id="morc-consig-row" style="grid-column:1/-1;display:none"><label class="lbl">Tabela de bebidas consignadas (bebida | estimativa | valor)</label><textarea id="morc-consig" class="inp" rows="5" style="' + campo + ';resize:vertical;font-family:var(--mono);font-size:11px">' + esc(_orcContratoConsignadasSugeridas(orc)) + '</textarea>' +
        '<div style="font-size:10px;color:var(--text3);margin-top:2px">' + esc(_orcContratoConsignadasNota(orc)) + ' Uma bebida por linha, separando com | . Dá pra editar.</div></div>' +

      secao('Pagamento') +
      // Plano de pagamento (20/80, 30/70, 50/50, parcelado, personalizado) —
      // a prévia acompanha o valor final (com desconto). js/planoPagamento.js
      '<div style="grid-column:1/-1">' + planoFormHTML('morc', cfgPlano || { tipo: '20_80' }, {
        valor: function() { return _orcContratoLerValores().final; }, dataEvento: orc.dataEvento,
      }) + '</div>' +
    '</div>' +

    '<div data-aviso-gerar="1" style="font-size:11px;color:var(--text3);margin-top:10px">Ao gerar: o contrato entra em Contratos, o evento na Agenda, o sinal (20%) e o restante (80%) como pendentes no Financeiro, e a ficha em Produção.</div>' +
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">' +
      '<button class="btn" onclick="closeM(\'morc-contrato\')" style="background:var(--bg3)">Cancelar</button>' +
      '<button class="btn" id="btn-morc-gerar" onclick="orcConfirmarGerarContrato()" style="background:var(--blue-solid);color:#fff">Gerar contrato (.docx)</button>' +
    '</div>';
  _orcContratoBebidasMudou();
  _orcContratoHoraFim();
  _orcContratoModulosSugeridos();
  _orcContratoAtualizarTotal();
}

// "essencial|cliente" → { pacote: 'essencial', bebidas: 'cliente' }
function _orcContratoOpcao() {
  var v = ((document.querySelector('input[name="morc-opcao"]:checked') || {}).value || '').split('|');
  return { pacote: v[0] || '', bebidas: v[1] || '' };
}

function _orcContratoBebidasSel() {
  return _orcContratoOpcao().bebidas;
}

function _orcContratoPacoteMudou() {
  _orcContratoBebidasMudou();
  _orcContratoAtualizarTotal();
}

// Módulos de bar = 1 por Bartender + 1 por Head Bartender, contados no campo
// Equipe (pedido 12-10). Acompanha a equipe enquanto ela não digitar o
// número à mão.
function _orcContratoModulosDaEquipe() {
  var txt = ((document.getElementById('morc-equipe') || {}).value || '');
  var n = 0;
  txt.split('\n').forEach(function(l) {
    var m = l.trim().match(/^(\d+)\s*(?:x\s*)?(.*)$/i);
    var qtd = m ? parseInt(m[1], 10) : 1;
    var nome = (m ? m[2] : l).trim();
    if (/bartender/i.test(nome)) n += qtd;
  });
  return n;
}
function _orcContratoModulosSugeridos() {
  var el = document.getElementById('morc-modulos');
  if (!el || el.dataset.manual) return;
  var n = _orcContratoModulosDaEquipe();
  el.value = n > 0 ? String(n) : '';
}

// Hora extra = 20% do valor final do contrato; convidado extra = valor final
// por pessoa + 20%. Segue o valor fechado / desconto (pedido 12-10): antes
// usava o valor do pacote sem desconto. Só preenche campo que ela não
// digitou à mão.
function _orcContratoValoresExtras() {
  var v = _orcContratoLerValores();
  if (!v.pacote) return;
  var total = v.final;
  var pp = v.convidados ? v.final / v.convidados : 0;
  if (!v.convidados) {
    var orc = (D.orcamentos || []).find(function(o) { return o.id === _orcContratoId; });
    var r = orc && typeof _orcCalcResumo === 'function' ? _orcCalcResumo(orc) : {};
    pp = v.pacote === 'completo' ? r.porPessoa : r.porPessoaEssencial;
  }
  var arred = function(n) { return Math.round(n * 100) / 100; };
  var he = document.getElementById('morc-he');
  var ce = document.getElementById('morc-convextra');
  if (he && !he.dataset.manual && total > 0) he.value = fmtValorBR(arred(total * 0.2));
  // Convidado extra (pedido 12-10): valor por pessoa arredondado pra cima + R$ 10,00.
  if (ce && !ce.dataset.manual && pp > 0) ce.value = fmtValorBR(Math.ceil(arred(pp)) + 10);
}

// Mostra "Término: 01:30" a partir do início + duração.
function _orcContratoHoraFim() {
  var el = document.getElementById('morc-hora-fim');
  if (!el) return;
  var ini = ((document.getElementById('morc-hora') || {}).value || '').trim();
  var durTxt = ((document.getElementById('morc-duracao') || {}).value || '').trim();
  var dur = durTxt ? parseValorBR(durTxt) : 0;
  var hm = ini.split(':').map(Number);
  if (!ini || isNaN(hm[0]) || !(dur > 0)) { el.innerHTML = ''; return; }
  var total = hm[0] * 60 + (hm[1] || 0) + Math.round(dur * 60);
  var mins = total % (24 * 60);
  var fim = String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
  el.innerHTML = 'Término do bar: <strong style="color:var(--text)">' + fim + '</strong>' + (total >= 24 * 60 ? ' (dia seguinte)' : '');
}

function _orcContratoBebidasMudou() {
  var tipo = _orcContratoBebidasSel();
  var aviso = document.getElementById('morc-modelo-aviso');
  var linhaDest = document.getElementById('morc-destilados-row');
  if (linhaDest) linhaDest.style.display = tipo === 'cliente' ? 'none' : '';
  var linhaConsig = document.getElementById('morc-consig-row');
  if (linhaConsig) linhaConsig.style.display = tipo === 'consignadas' ? '' : 'none';
  if (!aviso) return;
  if (!tipo) { aviso.innerHTML = ''; return; }
  var m = _contratoModeloInfo(tipo);
  var tpl = _contratoModelo(tipo);
  aviso.innerHTML = tpl
    ? 'Modelo: <span style="color:var(--green)">' + _propostaEsc(tpl.nome || 'modelo.docx') + '</span>' + (D[m.chave] ? '' : ' <span style="color:var(--amber)">(o de "' + m.rotulo + '" ainda não foi importado — usando este)</span>')
    : '<span style="color:var(--red)">Nenhum modelo "' + m.rotulo + '" importado — importe na lista de Orçamentos antes de gerar.</span>';
}

// "Sem cerimônia" (12-29): esconde o horário, que deixa de ser obrigatório.
function _orcContratoCerimoniaMudou() {
  var sel = document.getElementById('morc-cerimonia');
  var box = document.getElementById('morc-cerimonia-hora-box');
  if (!sel || !box) return;
  box.style.visibility = sel.value === 'nenhuma' ? 'hidden' : '';
}

// Lê pacote + desconto da janela → { pacote, bruto, desconto, final, tipo, qtd }.
function _orcContratoLerValores() {
  var orc = (D.orcamentos || []).find(function(o) { return o.id === _orcContratoId; });
  var pacote = _orcContratoOpcao().pacote;
  var r = orc && typeof _orcCalcResumo === 'function' ? _orcCalcResumo(orc) : {};
  var bruto = pacote === 'completo' ? (r.valorTotal || 0) : pacote === 'essencial' ? (r.valorTotalEssencial || 0) : 0;
  var tipo = (document.getElementById('morc-desc-tipo') || {}).value || '%';
  var txt = ((document.getElementById('morc-desc') || {}).value || '').trim();
  var qtd = txt ? parseValorBR(txt) : 0;
  var v = _orcContratoAplicarDesconto(bruto, tipo, qtd);
  // Valor fechado acima do pacote calculado (negociou a mais) — vale o que
  // ela digitou, sem desconto (12-29: também no Gerar, antes só no Atualizar).
  var calculado = bruto;
  if (tipo === 'final' && qtd > bruto) v = { bruto: qtd, desconto: 0, final: Math.round(qtd * 100) / 100 };
  v.calculado = calculado;
  v.pacote = pacote; v.tipo = tipo; v.qtd = qtd; v.convidados = orc ? Number(orc.convidados) || 0 : 0;
  return v;
}

function _orcContratoAtualizarTotal() {
  var el = document.getElementById('morc-total');
  if (!el) return;
  _orcContratoValoresExtras();
  if (typeof planoPreview === 'function') planoPreview('morc');
  var v = _orcContratoLerValores();
  if (!v.pacote) { el.innerHTML = 'Escolha o pacote para ver o valor final.'; return; }
  var porPessoa = v.convidados ? ' · ' + fR(v.final / v.convidados) + ' / pessoa' : '';
  el.innerHTML = (v.desconto ? fR(v.bruto) + ' − ' + fR(v.desconto) + ' = ' : '') +
    '<span style="font-family:var(--mono);font-size:15px;font-weight:600;color:var(--text)">' + fR(v.final) + '</span>' +
    '<div style="font-size:10px">valor final do contrato' + porPessoa +
      (v.desconto && v.bruto ? ' · desconto de ' + (v.desconto / v.bruto * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '') +
      (v.calculado && v.final > v.calculado + 0.004 ? ' · acima do pacote calculado (' + fR(v.calculado) + ')' : '') + '</div>';
}

// Restante = 7 dias antes do evento ("80% até 7 dias antes do evento", da
// proposta). É só a sugestão do campo — ela troca na janela.
function _orcContratoVencPadrao(orc) {
  if (!orc || !/^\d{4}-\d{2}-\d{2}$/.test(orc.dataEvento || '')) return '';
  var d = new Date(orc.dataEvento + 'T12:00:00');
  d.setDate(d.getDate() - 7);
  return d.toISOString().slice(0, 10);
}

// "2" → "2 (dois) módulos"
function _orcContratoModulosTexto(n) {
  n = parseInt(n, 10) || 0;
  if (!n) return '';
  return n + ' (' + _propostaNumExtenso(n) + ') ' + (n === 1 ? 'módulo' : 'módulos');
}

// CPF (11 dígitos) ou CNPJ (14) com a máscara; outra coisa fica como digitou.
function _orcFormatarDoc(v) {
  var d = String(v || '').replace(/\D/g, '');
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return String(v || '').trim();
}

// "2 Bartenders\n1 Bar Back" → [{qtd:2,cargo:'Bartenders'}, …] (agenda/produção)
function _orcContratoEquipeArray(txt) {
  return String(txt || '').split('\n').map(function(l) {
    var m = l.trim().replace(/^[-•]\s*/, '').match(/^(\d+)\s+(.+)$/);
    return m ? { qtd: parseInt(m[1], 10), cargo: m[2].trim() } : null;
  }).filter(Boolean);
}

function orcConfirmarGerarContrato() {
  var orc = (D.orcamentos || []).find(function(o) { return o.id === _orcContratoId; });
  if (!orc) return;
  var atualizando = _orcContratoAtualizando ? (D.contratos || []).find(function(x) { return x.id === _orcContratoAtualizando; }) : null;
  if (!atualizando && _orcContratoDoOrc(orc)) { closeM('morc-contrato'); orcBaixarContrato(orc.id); return; }
  var val = function(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
  var vals = _orcContratoLerValores();
  var dados = {
    pacote: vals.pacote,
    bebidasPor: _orcContratoBebidasSel(),
    nome: val('morc-nome'),
    cpf: _orcFormatarDoc(val('morc-cpf')),
    endereco: val('morc-endereco'),
    enderecoEvento: val('morc-endereco-evento'),
    eventoFrase: val('morc-evento-frase'),
    hrInicio: val('morc-hora'),
    duracao: val('morc-duracao') ? parseValorBR(val('morc-duracao')) : 0,
    modulos: parseInt(val('morc-modulos'), 10) || 0,
    horaExtra: val('morc-he') ? parseValorBR(val('morc-he')) : 0,
    convExtra: val('morc-convextra') ? parseValorBR(val('morc-convextra')) : 0,
    equipeTexto: val('morc-equipe'),
    coqueteis: val('morc-coqueteis'),
    destilados: _orcContratoBebidasSel() === 'cliente' ? '' : val('morc-destilados'),
    cerimonia: val('morc-cerimonia') === 'nenhuma' ? '' : val('morc-cerimonia'),
    cerimoniaHora: val('morc-cerimonia') === 'nenhuma' ? '' : val('morc-cerimonia-hora'),
    coposTexto: val('morc-copos'),
    consignadasTexto: _orcContratoBebidasSel() === 'consignadas' ? val('morc-consig') : '',
  };
  var faltam = [];
  var cerSel = val('morc-cerimonia');
  if (document.getElementById('morc-cerimonia') && !cerSel) faltam.push('cerimônia (na igreja, no local ou sem cerimônia)');
  if (document.getElementById('morc-cerimonia-hora') && cerSel && cerSel !== 'nenhuma' && !dados.cerimoniaHora) faltam.push('horário da cerimônia');
  if (!dados.pacote) faltam.push('pacote fechado');
  else if (!dados.bebidasPor) faltam.push('bebidas (cliente/consignadas/Romero)');
  if (!dados.nome) faltam.push('nome completo');
  if (!dados.cpf) faltam.push('CPF/CNPJ');
  if (!dados.endereco) faltam.push('endereço residencial');
  if (document.getElementById('morc-evento-frase') && !dados.eventoFrase) faltam.push('evento (como sai no contrato)');
  if (!dados.enderecoEvento) faltam.push('endereço do evento');
  if (!dados.hrInicio) faltam.push('horário de início');
  if (!(dados.duracao > 0)) faltam.push('duração do bar');
  if (!(dados.modulos > 0)) faltam.push('módulos de bar');
  if (!(dados.horaExtra > 0)) faltam.push('valor da hora extra');
  if (!(dados.convExtra > 0)) faltam.push('valor por convidado extra');
  if (faltam.length) { alert2('Preencha: ' + faltam.join(', ') + '.', 'error'); return; }
  var digitos = dados.cpf.replace(/\D/g, '').length;
  if (digitos !== 11 && digitos !== 14) { alert2('CPF deve ter 11 dígitos e CNPJ 14.', 'error'); return; }
  if (!_contratoModelo(dados.bebidasPor)) { alert2('Importe o modelo "' + _contratoModeloInfo(dados.bebidasPor).rotulo + '" na lista de Orçamentos antes de gerar.', 'error'); return; }

  if (!(vals.calculado > 0)) { alert2('Este orçamento está sem valor calculado para o pacote escolhido — confira a Calculadora antes de gerar o contrato.', 'error'); return; }
  if (vals.tipo === 'final' && vals.qtd > vals.bruto) { alert2('O valor fechado (' + fR(vals.qtd) + ') está acima do valor do pacote (' + fR(vals.bruto) + ').', 'error'); return; }
  if (!(vals.final > 0)) { alert2('O desconto não pode ser igual ou maior que o valor do pacote.', 'error'); return; }
  if (vals.tipo === '%' && vals.qtd > 100) { alert2('Desconto em % não pode passar de 100.', 'error'); return; }
  dados.valorBruto = vals.bruto;
  dados.desconto = vals.desconto;
  dados.descontoTexto = vals.desconto ? (vals.tipo === '%' ? String(vals.qtd).replace('.', ',') + '%' : fR(vals.desconto)) : '';
  var valor = vals.final;
  var plano = planoResultado('morc');
  if (plano.erro) { alert2('Plano de pagamento: ' + plano.erro, 'error'); return; }
  dados.plano = { tipo: plano.cfg.tipo, cfg: plano.cfg, parcelas: plano.parcelas };
  dados.vencRestante = plano.parcelas[1] ? plano.parcelas[1].vencimento : '';

  var btn = document.getElementById('btn-morc-gerar');
  var btnTexto = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Gerando…'; }
  try {
    var info = _orcContratoInfo(orc, dados, valor);
    if (!_orcContratoBaixarDocx(info)) return;
    if (atualizando) { _orcContratoGravarAtualizacao(orc, atualizando, dados, info, valor); return; }

    var fmt = function(v) { return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
    var equipe = _orcContratoEquipeArray(dados.equipeTexto);
    var ok = salvarContrato({
      nome: dados.nome, cpf: dados.cpf, endereco: dados.endereco, enderecoEvento: dados.enderecoEvento,
      tipo: info.tipo, data: orc.dataEvento || '', local: dados.enderecoEvento, convidados: String(orc.convidados || ''),
      hrInicio: dados.hrInicio, hrFim: info.hrFim, duracao: info.duracaoTexto,
      equipe: equipe, equipeTexto: dados.equipeTexto.split('\n').map(function(l) { return l.trim(); }).filter(Boolean).join(' · '),
      opcao: fmt(valor), valorNum: valor,
      parcelas: dados.plano.parcelas.map(function(p) { return { valor: fmt(p.valor), descricao: p.descricao, vencimento: p.vencimento || '' }; }),
      planoPagamento: {
        tipo: dados.plano.tipo, cfg: dados.plano.cfg, parcelas: dados.plano.parcelas,
        atualizadoEm: new Date().toISOString(), atualizadoPor: typeof _orcUsuarioAtual === 'function' ? _orcUsuarioAtual() : '',
      },
      cardapio: dados.coqueteis,
      bebidasPor: dados.bebidasPor,
      bebidasRomero: dados.bebidasPor === 'cliente' ? '' : dados.destilados,
      bebidasCliente: dados.bebidasPor === 'cliente' ? 'Bebidas fornecidas pelo cliente' : '',
      horaExtra: fmt(dados.horaExtra), horaExtraNum: dados.horaExtra, convExtra: dados.convExtra,
      coqueteisTexto: dados.coqueteis, destiladosTexto: dados.destilados, duracaoHoras: dados.duracao,
      eventoFrase: dados.eventoFrase || '',
      cerimonia: dados.cerimonia || '', cerimoniaHora: dados.cerimoniaHora || '', coposTexto: dados.coposTexto || '', consignadasTexto: dados.consignadasTexto || '',
      proposta: orc.numeroProposta || '',
      pacote: dados.pacote, vencRestante: dados.vencRestante || '', modulos: dados.modulos,
      valorBruto: dados.valorBruto, desconto: dados.desconto, descontoTexto: dados.descontoTexto,
      orcamentoId: orc.id,
      status: 'ativo', origem: 'orcamento',
    });
    if (ok === false) return;
    var novo = (D.contratos || []).filter(function(c) { return c.orcamentoId === orc.id; }).pop();
    if (novo) {
      orc.contratoId = novo.id;
      orc.pacoteFechado = dados.pacote;
      sv('orcamentos');
    }
    closeM('morc-contrato');
    alert2('Contrato gerado! Evento na Agenda, parcelas no Financeiro e ficha em Produção.');
    if (typeof orcView !== 'undefined' && orcView === 'detalhe' && typeof rOrcDetalhe === 'function') rOrcDetalhe();
    else if (typeof rOrcLista === 'function') rOrcLista();
  } catch (e) {
    console.error(e);
    alert2('Erro ao gerar o contrato: ' + (typeof _docxErroDetalhe === 'function' ? _docxErroDetalhe(e) : e.message), 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = btnTexto; }
  }
}

// Regrava o MESMO contrato com o que veio da janela (Atualizar contrato).
function _orcContratoGravarAtualizacao(orc, c, dados, info, valor) {
  var fmt = function(v) { return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var usuario = typeof _orcUsuarioAtual === 'function' ? _orcUsuarioAtual() : '';
  var valorAntes = _planoValorContrato(c);
  var equipe = _orcContratoEquipeArray(dados.equipeTexto);
  var historico = (c.atualizacoes || []).concat([{ em: new Date().toISOString(), por: usuario, valorAntes: valorAntes, valorDepois: valor }]);
  // Parcelas já pagas continuam no plano gravado (o Financeiro é quem manda nelas).
  var pagas = _planoParcelasDoContrato(c).filter(function(f) { return f.status === 'pago'; });
  Object.assign(c, {
    nome: dados.nome, nomeEvento: dados.nome, cpf: dados.cpf, endereco: dados.endereco, enderecoEvento: dados.enderecoEvento,
    tipo: info.tipo, data: orc.dataEvento || c.data || '', local: dados.enderecoEvento, convidados: String(orc.convidados || c.convidados || ''),
    hrInicio: dados.hrInicio, hrFim: info.hrFim, duracao: info.duracaoTexto,
    equipe: equipe, equipeTotal: equipe.reduce(function(s, e) { return s + (e.qtd || 0); }, 0),
    equipeTexto: dados.equipeTexto.split('\n').map(function(l) { return l.trim(); }).filter(Boolean).join(' · '),
    opcao: fmt(valor), valorNum: valor,
    cardapio: dados.coqueteis,
    bebidasPor: dados.bebidasPor,
    bebidasRomero: dados.bebidasPor === 'cliente' ? '' : dados.destilados,
    bebidasCliente: dados.bebidasPor === 'cliente' ? 'Bebidas fornecidas pelo cliente' : '',
    horaExtra: fmt(dados.horaExtra), horaExtraNum: dados.horaExtra, convExtra: dados.convExtra,
    coqueteisTexto: dados.coqueteis, destiladosTexto: dados.destilados, duracaoHoras: dados.duracao,
    eventoFrase: dados.eventoFrase || '',
    cerimonia: dados.cerimonia || '', cerimoniaHora: dados.cerimoniaHora || '', coposTexto: dados.coposTexto || '', consignadasTexto: dados.consignadasTexto || '',
    pacote: dados.pacote, vencRestante: dados.vencRestante || '', modulos: dados.modulos,
    valorBruto: dados.valorBruto, desconto: dados.desconto, descontoTexto: dados.descontoTexto,
    atualizacoes: historico, atualizadoEm: new Date().toISOString(),
  });
  // Sem parcela paga: o plano da janela vira o plano do contrato (o Financeiro
  // só muda se ela confirmar abaixo). Com parcela paga, quem refaz é o Plano.
  if (!pagas.length) {
    c.planoPagamento = { tipo: dados.plano.tipo, cfg: dados.plano.cfg, parcelas: dados.plano.parcelas, atualizadoEm: new Date().toISOString(), atualizadoPor: usuario };
    c.parcelas = dados.plano.parcelas.map(function(p) { return { valor: fmt(p.valor), descricao: p.descricao, vencimento: p.vencimento || '' }; });
  }
  orc.pacoteFechado = dados.pacote;
  if (typeof sincronizarContratoComAbas === 'function') sincronizarContratoComAbas(c);
  // Produção: cardápio e bebidas também acompanham.
  (D.producoes || []).forEach(function(p) {
    if (p.contratoId !== c.id) return;
    p.cardapio = c.cardapio; p.bebidasRomero = c.bebidasRomero; p.bebidasCliente = c.bebidasCliente; p.horaExtra = c.horaExtra;
    // 12-14: horário e duração também; chegada segue 3h antes se não foi trocada à mão.
    if (typeof prodChegadaPadrao === 'function' && (!p.hrChegadaEquipe || p.hrChegadaEquipe === prodChegadaPadrao(p.hrInicio))) p.hrChegadaEquipe = prodChegadaPadrao(c.hrInicio);
    p.hrInicio = c.hrInicio || p.hrInicio; p.hrFim = c.hrFim || p.hrFim;
    if (typeof prodDuracaoNum === 'function') p.duracao = prodDuracaoNum(c) || p.duracao;
  });
  sv('contratos'); sv('producoes'); sv('orcamentos');
  closeM('morc-contrato');
  _orcContratoAtualizando = null;
  if (typeof rContratos === 'function') rContratos();
  if (typeof orcView !== 'undefined' && orcView === 'detalhe' && typeof rOrcDetalhe === 'function') rOrcDetalhe();
  else if (typeof rOrcLista === 'function') rOrcLista();

  // Financeiro: nada muda sozinho. Valor diferente das parcelas → pergunta e
  // abre o Plano (refaz só as pendentes; as pagas não mudam).
  var dv = typeof planoDivergenciaValor === 'function' ? planoDivergenciaValor(c) : null;
  if (dv && typeof planoAbrir === 'function') {
    var texto = 'Contrato atualizado e Word baixado.\n\nO valor do contrato ' + (Math.abs(valorAntes - valor) >= 0.01 ? 'mudou de ' + fR(valorAntes) + ' para ' + fR(valor) : 'é ' + fR(valor)) + '.\n\n' +
      'As parcelas no Contas a Receber ainda somam ' + fR(dv.soma) + ' (pago ' + fR(dv.pago) + ' + pendente ' + fR(dv.pendente) + ').\n\n' +
      'Refazer as parcelas pendentes pelo novo valor? As parcelas já pagas não mudam.';
    sisDialogo(texto, function() { planoAbrir(c.id, pagas.length ? null : dados.plano.cfg); }, { ok: 'Refazer parcelas' });
  } else {
    alert2('Contrato atualizado — Word baixado de novo.' + (Math.abs(valorAntes - valor) >= 0.01 ? ' Valor: ' + fR(valorAntes) + ' → ' + fR(valor) + '.' : ''));
  }
}

// Baixa de novo o .docx de um contrato já gerado (não grava nada) — com o que
// foi digitado na geração.
function orcBaixarContrato(orcId) {
  var orc = (D.orcamentos || []).find(function(o) { return o.id === orcId; });
  var c = _orcContratoDoOrc(orc);
  if (!c) return;
  var dados = {
    pacote: c.pacote || orc.pacoteFechado || 'completo',
    bebidasPor: c.bebidasPor || 'romero',
    nome: c.nome, cpf: c.cpf, endereco: c.endereco || '', enderecoEvento: c.enderecoEvento || c.local || '',
    hrInicio: c.hrInicio || '', duracao: Number(c.duracaoHoras) || parseFloat(c.duracao) || 0,
    modulos: c.modulos || 0, horaExtra: Number(c.horaExtraNum) || 0, convExtra: Number(c.convExtra) || 0,
    equipeTexto: (c.equipeTexto || '').split(' · ').join('\n'),
    coqueteis: c.coqueteisTexto || c.cardapio || '', destilados: c.destiladosTexto || c.bebidasRomero || '',
    eventoFrase: c.eventoFrase || _orcContratoEventoFraseSugerida(orc),
    cerimonia: c.cerimonia || '', cerimoniaHora: c.cerimoniaHora || '', coposTexto: c.coposTexto != null ? c.coposTexto : _orcContratoCoposSugeridos(orc),
    consignadasTexto: c.consignadasTexto != null ? c.consignadasTexto : ((c.bebidasPor === 'consignadas') ? _orcContratoConsignadasSugeridas(orc) : ''),
    vencRestante: c.vencRestante || '',
    valorBruto: Number(c.valorBruto) || Number(c.valorNum) || 0, desconto: Number(c.desconto) || 0, descontoTexto: c.descontoTexto || '',
    // Plano gravado no contrato; contrato antigo → as parcelas que ele guardou.
    plano: c.planoPagamento || { tipo: '20_80', parcelas: (c.parcelas || []).map(function(p) {
      return { descricao: p.descricao || '', valor: parseFloat(String(p.valor || '0').replace(/\./g, '').replace(',', '.')) || 0, vencimento: p.vencimento || '' };
    }) },
  };
  _orcContratoBaixarDocx(_orcContratoInfo(orc, dados, Number(c.valorNum) || 0));
}

// Tudo que vai no contrato: orçamento + o que foi digitado na janela.
function _orcContratoInfo(orc, dados, valor) {
  var hrFim = '';
  if (dados.hrInicio && dados.duracao) {
    var hm = dados.hrInicio.split(':').map(Number);
    var mins = (hm[0] * 60 + (hm[1] || 0) + Math.round(dados.duracao * 60)) % (24 * 60);
    hrFim = String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
  }
  var dur = Number(dados.duracao) || 0;
  // Parcelas do plano de pagamento (sem plano: 20/80, como antes).
  var parcelas = (dados.plano && dados.plano.parcelas && dados.plano.parcelas.length) ? dados.plano.parcelas : null;
  var sinal = parcelas ? (Number(parcelas[0].valor) || 0) : Math.round(valor * 0.2 * 100) / 100;
  return {
    orc: orc, dados: dados, valor: valor, sinal: sinal, restante: Math.round((valor - sinal) * 100) / 100,
    parcelas: parcelas || [],
    hrFim: hrFim,
    dataTermino: _orcContratoDataTermino(orc.dataEvento, dados.hrInicio, Number(dados.duracao) || 0),
    duracaoNumero: dur ? String(dur).replace('.', ',') : '',
    duracaoTexto: dur ? String(dur).replace('.', ',') + (dur === 1 ? ' hora' : ' horas') : '',
    tipo: _propostaTipoEvento(orc), localNome: _propostaLocalEvento(orc),
    opcionais: _propostaOpcionaisMarcados(orc).map(function(o) { return o.nome; }).join(', '),
  };
}

// "17:00" → "17h00min" (como no contrato dela)
function _orcContratoHoraTexto(h) {
  var m = /^(\d{1,2}):(\d{2})/.exec(h || '');
  return m ? m[1].padStart(2, '0') + 'h' + m[2] + 'min' : (h || '');
}

function _orcContratoMarcacoes(info) {
  var orc = info.orc, dados = info.dados;
  var dt = orc.dataEvento ? new Date(orc.dataEvento + 'T12:00:00') : null;
  // Todo valor em R$ sai "R$ 900,00 (novecentos reais)"; _NUMERO = só o
  // número, _EXTENSO = só por extenso.
  var din = function(v) { return v ? _propostaValorTexto(v) : ''; };
  var num = function(v) { return v ? fR(v) : ''; };
  var ext = function(v) { return v ? _propostaExtenso(v) : ''; };
  var linhas = function(t) { return String(t || '').split('\n').map(function(l) { return l.trim(); }).filter(Boolean); };
  return {
    CONTRATANTE: dados.nome, NOME_CLIENTE: dados.nome, CLIENTE: dados.nome,
    CONTRATANTE_MAIUSCULO: String(dados.nome || "").toLocaleUpperCase("pt-BR"),
    CPF: dados.cpf, CNPJ: dados.cpf, CPF_CNPJ: dados.cpf, DOCUMENTO: dados.cpf,
    ENDERECO: dados.endereco,
    PACOTE: dados.pacote === 'completo' ? 'Pacote Completo' : 'Pacote Essencial',
    NUMERO_PROPOSTA: orc.numeroProposta || '',
    TIPO_EVENTO: info.tipo,
    // 12-14: frase do evento com concordância ("no aniversário de 20 anos da Luiza"),
    // digitada na janela — entra no lugar de "em um {{TIPO_EVENTO}}" do modelo.
    EVENTO_FRASE: dados.eventoFrase || ("em um " + info.tipo),
    DATA_EVENTO: fd(orc.dataEvento), DIA_FESTA: fd(orc.dataEvento),
    DATA_EVENTO_EXTENSO: dt ? dt.toLocaleDateString('pt-BR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '',
    DATA_ASSINATURA: new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }),
    // 12-10: data de hoje (criação do contrato), "10 de dezembro de 2026".
    DATA_ATUAL: new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }),
    DATA_HOJE: fd(new Date().toISOString().slice(0, 10)),
    // Término do bar: dia seguinte quando passa da meia-noite (12-10).
    DIA_TERMINO: fd(info.dataTermino), DATA_TERMINO: fd(info.dataTermino),
    // Casamento: "Cerimônia: no local do evento" / "Cerimônia: na igreja"; outro tipo, vazio.
    // 12-10: com o horário — "Cerimônia: no local do evento, às 17h00min".
    CERIMONIA_NO_LOCAL: dados.cerimonia ? 'Cerimônia: ' + (dados.cerimonia === 'local' ? 'no local do evento' : 'na igreja') + (dados.cerimoniaHora ? ', às ' + _orcContratoHoraTexto(dados.cerimoniaHora) : '') : '',
    HORARIO_CERIMONIA: dados.cerimoniaHora ? _orcContratoHoraTexto(dados.cerimoniaHora) : '',
    CERIMONIA: dados.cerimonia === 'local' ? 'no local do evento' : dados.cerimonia === 'igreja' ? 'na igreja' : '',
    // Copos com valor de reposição, uma linha por copo (como digitado na janela).
    COPOS: linhas(dados.coposTexto).join('\n'),
    COPOS_LISTA: linhas(dados.coposTexto).map(function(l) { return { ITEM: l }; }),
    // Tabela de bebidas consignadas: {{#BEBIDAS_CONSIGNADAS}}{{BEBIDA}} {{ESTIMATIVA}} {{VALOR}}{{/BEBIDAS_CONSIGNADAS}}.
    BEBIDAS_CONSIGNADAS: _orcContratoConsignadasParse(dados.consignadasTexto),
    CONVIDADOS: String(orc.convidados || ''),
    CONVIDADOS_EXTENSO: orc.convidados ? _propostaNumExtenso(orc.convidados) : '',
    // Endereço exatamente como ela digitou; o nome do local fica separado.
    LOCAL_EVENTO: dados.enderecoEvento || '', ENDERECO_EVENTO: dados.enderecoEvento || '', LOCAL_NOME: info.localNome,
    HORARIO_INICIO: _orcContratoHoraTexto(dados.hrInicio), HORARIO_FIM: _orcContratoHoraTexto(info.hrFim),
    HORA_INICIO: dados.hrInicio, HORA_FIM: info.hrFim,
    DURACAO: info.duracaoNumero, DURACAO_TEXTO: info.duracaoTexto, TEMPO_FESTA: info.duracaoTexto,
    VALOR_TOTAL: din(info.valor), VALOR_TOTAL_NUMERO: num(info.valor), VALOR_TOTAL_EXTENSO: ext(info.valor),
    VALOR_FINAL: din(info.valor),
    VALOR_PACOTE: din(dados.valorBruto), VALOR_PACOTE_NUMERO: num(dados.valorBruto),
    DESCONTO: dados.desconto ? fR(dados.desconto) + (dados.descontoTexto && dados.descontoTexto.indexOf('%') !== -1 ? ' (' + dados.descontoTexto + ')' : '') : '',
    DESCONTO_EXTENSO: din(dados.desconto),
    VALOR_SINAL: din(info.sinal), VALOR_SINAL_NUMERO: num(info.sinal), VALOR_SINAL_EXTENSO: ext(info.sinal),
    VALOR_RESTANTE: din(info.restante), VALOR_RESTANTE_NUMERO: num(info.restante), VALOR_RESTANTE_EXTENSO: ext(info.restante),
    VENCIMENTO_RESTANTE: dados.vencRestante ? fd(dados.vencRestante) : '',
    // Plano de pagamento: {PARCELAS} = uma linha por parcela ("Entrada —
    // assinatura do contrato: R$ 4.176,00 (quatro mil…) em 24/09/2025");
    // {#PARCELAS_LISTA}{DESCRICAO} {VALOR} {VENCIMENTO}{/PARCELAS_LISTA}.
    PARCELAS: typeof planoTextoParcelas === 'function' ? planoTextoParcelas(info.parcelas) : '',
    PARCELAS_LISTA: info.parcelas.map(function(p) {
      return { DESCRICAO: p.descricao, VALOR: din(p.valor), VALOR_NUMERO: num(p.valor), VALOR_EXTENSO: ext(p.valor), VENCIMENTO: p.vencimento ? fd(p.vencimento) : '' };
    }),
    QTD_PARCELAS: String(info.parcelas.length || ''),
    PLANO_PAGAMENTO: typeof planoRotulo === 'function' ? planoRotulo({ planoPagamento: dados.plano }, info.parcelas.length) : '',
    VALOR_HORA_EXTRA: din(dados.horaExtra), VALOR_HORA_EXTRA_NUMERO: num(dados.horaExtra), VALOR_HORA_EXTRA_EXTENSO: ext(dados.horaExtra),
    VALOR_CONVIDADO_EXTRA: din(dados.convExtra), VALOR_CONVIDADO_EXTRA_NUMERO: num(dados.convExtra), VALOR_CONVIDADO_EXTRA_EXTENSO: ext(dados.convExtra),
    MODULOS: _orcContratoModulosTexto(dados.modulos), MODULOS_NUMERO: dados.modulos ? String(dados.modulos) : '',
    // Listas: texto com uma linha por item, como digitado na janela.
    EQUIPE: linhas(dados.equipeTexto).join('\n'),
    COQUETEIS: linhas(dados.coqueteis).join('\n'), CARDAPIO: linhas(dados.coqueteis).join('\n'),
    DESTILADOS: dados.destilados || '',
    // Versões em lista ({#EQUIPE_LISTA}{ITEM}{/EQUIPE_LISTA}): um parágrafo por item.
    EQUIPE_LISTA: linhas(dados.equipeTexto).map(function(l) { return { ITEM: l }; }),
    COQUETEIS_LISTA: linhas(dados.coqueteis).map(function(l) { return { ITEM: l }; }),
    OPCIONAIS: info.opcionais,
  };
}

// Baixa o modelo em uso ('proposta' ou o tipo de bebida do contrato).
function baixarModeloDocx(qual) {
  var tpl = qual === 'proposta' ? D.propostaTemplateDocx : _contratoModelo(qual);
  if (!tpl || !tpl.base64) { alert2('Nenhum modelo para baixar.', 'error'); return; }
  try {
    var bytes = Uint8Array.from(atob(tpl.base64), function(c) { return c.charCodeAt(0); });
    var nome = tpl.nome || ('Modelo ' + qual + '.docx');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
    a.download = /\.docx$/i.test(nome) ? nome : nome + '.docx';
    a.click();
    URL.revokeObjectURL(a.href);
  } catch (e) {
    alert2('Erro ao baixar o modelo: ' + e.message, 'error');
  }
}

function _orcContratoBaixarDocx(info) {
  if (!window.PizZip || !window.Docxtemplater) { alert2('Bibliotecas de geração de Word ainda não carregaram — aguarde e tente novamente.', 'error'); return false; }
  var tpl = _contratoModelo(info.dados.bebidasPor);
  if (!tpl) { alert2('Nenhum modelo de contrato importado para esse tipo de bebida.', 'error'); return false; }
  try {
    var zip = new PizZip(Uint8Array.from(atob(tpl.base64), function(c) { return c.charCodeAt(0); }));
    _orcContratoAjustarModelo(zip, {
      semCerimonia: !info.dados.cerimonia,
      cnpj: String(info.dados.cpf || "").replace(/\D/g, "").length === 14,
    });
    // Modelo com {{MARCAÇÃO}} ou {MARCAÇÃO} (como o da proposta).
    var docXml = (zip.file('word/document.xml') || { asText: function() { return ''; } }).asText().replace(/<[^>]+>/g, '');
    var opts = { paragraphLoop: true, linebreaks: true, nullGetter: function(part) {
      return part && !part.module && part.value ? '[' + part.value + '?]' : '';
    } };
    if (docXml.indexOf('{{') !== -1) opts.delimiters = { start: '{{', end: '}}' };
    // Marcação com pequena diferença no Word ({Valor Total}, { CPF }) — mesma
    // tolerância da proposta.
    opts.parser = function(tag) {
      var chave = (typeof _propostaNormTag === 'function') ? _propostaNormTag(tag) : tag;
      return { get: function(scope) {
        if (tag === '.') return scope;
        if (scope == null || typeof scope !== 'object') return undefined;
        return scope[tag] !== undefined ? scope[tag] : scope[chave];
      } };
    };
    var docx = new Docxtemplater(zip, opts);
    docx.setData(_orcContratoMarcacoes(info));
    docx.render();
    _orcContratoSemEspalharQuebras(docx.getZip());
    var nomeArq = nomeArquivoPadrao(typeof _propostaNumeroEfetivo === 'function' ? _propostaNumeroEfetivo(info.orc) : info.orc.numeroProposta,'CONTRATO ' + (info.dados.nome || info.orc.nomeCliente || ''), info.orc.dataEvento);
    docxDefinirTitulo(docx.getZip(), nomeArq);
    var blob = new Blob([docx.getZip().generate({ type: 'arraybuffer' })],
      { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nomeArq;
    a.click();
    URL.revokeObjectURL(a.href);
    return true;
  } catch (e) {
    console.error(e);
    alert2('Erro no modelo do contrato (' + _contratoModeloInfo(info.dados.bebidasPor).rotulo + '): ' + _orcContratoErroDetalhe(e) +
      '. Corrija no Word e importe o modelo de novo.', 'error');
    return false;
  }
}

// Ajusta a ESTRUTURA do modelo dela antes de preencher (12-10) — o texto não
// muda. Assim qualquer versão do modelo que ela importar já sai certa:
//  - tabela de bebidas consignadas: as linhas de exemplo (DESTILADO /
//    GARRAFAS / R$ VALOR) viram 1 linha que se repete por bebida;
//  - "término às {{HORARIO_FIM}} do dia {{DIA_FESTA}}" → {{DIA_TERMINO}};
//  - "{{MODULOS}} modulos" → "{{MODULOS}}" (a marcação já diz "módulos") e
//    sem o espaçamento entre letras;
//  - assinaturas e a frase antes da tabela não ficam separadas por quebra de página.
function _orcContratoAjustarModelo(zip, opcoes) {
  try {
    var f = zip.file('word/document.xml');
    if (!f) return;
    var x = f.asText();
    var txt = function(p) { return p.replace(/<w:tab\/>/g, '\t').replace(/<[^>]+>/g, ''); };
    var paras = function() { return x.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []; };
    // Troca a 1ª ocorrência sem interpretar "$" do texto (R$).
    var troca = function(s, velho, novo) { var i = s.indexOf(velho); return i === -1 ? s : s.slice(0, i) + novo + s.slice(i + velho.length); };
    var prender = function(p) {
      if (/<w:keepNext\/>/.test(p)) return p;
      if (/<w:pPr>/.test(p)) return p.replace(/<w:pPr>(\s*<w:pStyle [^>]*\/>)?/, function(m, s) { return '<w:pPr>' + (s || '') + '<w:keepNext/><w:keepLines/>'; });
      if (/<w:pPr\/>/.test(p)) return p.replace('<w:pPr/>', '<w:pPr><w:keepNext/><w:keepLines/></w:pPr>');
      return p.replace(/^<w:p( [^>]*)?>/, function(m) { return m + '<w:pPr><w:keepNext/><w:keepLines/></w:pPr>'; });
    };

    // 1) Tabela de bebidas consignadas.
    if (x.indexOf('BEBIDAS_CONSIGNADAS') === -1) {
      var tabelas = x.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || [];
      tabelas.forEach(function(tbl) {
        var linhas = tbl.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || [];
        var exemplos = linhas.filter(function(r) { return /DESTILADO/i.test(txt(r)); });
        if (!exemplos.length) return;
        var cels = exemplos[0].match(/<w:tc>[\s\S]*?<\/w:tc>/g) || [];
        if (cels.length < 3) return;
        var marc = ['{{#BEBIDAS_CONSIGNADAS}}{{BEBIDA}}', '{{ESTIMATIVA}}', '{{VALOR}}{{/BEBIDAS_CONSIGNADAS}}'];
        var ci = 0;
        var modelo = exemplos[0].replace(/<w:tc>[\s\S]*?<\/w:tc>/g, function(tc) {
          var i = ci++;
          var m = i === 0 ? marc[0] : i === cels.length - 1 ? marc[2] : i === 1 ? marc[1] : '';
          var primeiro = true;
          var nova = tc.replace(/<w:t(?: [^>]*)?>[^<]*<\/w:t>/g, function() {
            var r = primeiro ? '<w:t xml:space="preserve">' + m + '</w:t>' : '<w:t></w:t>';
            primeiro = false;
            return r;
          });
          return primeiro ? tc : nova; // célula sem texto: não mexe
        });
        if (modelo.indexOf('{{#BEBIDAS_CONSIGNADAS}}') === -1 || modelo.indexOf('{{/BEBIDAS_CONSIGNADAS}}') === -1) return;
        var achou = false;
        var nova = tbl.replace(/<w:tr[ >][\s\S]*?<\/w:tr>/g, function(r) {
          if (!/DESTILADO/i.test(txt(r))) return r;
          if (achou) return '';
          achou = true;
          return modelo;
        });
        // Linhas da tabela presas umas às outras (exceto a última).
        var nTr = (nova.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []).length, iTr = 0;
        nova = nova.replace(/<w:tr[ >][\s\S]*?<\/w:tr>/g, function(tr) {
          return ++iTr < nTr ? tr.replace(/<w:p[ >][\s\S]*?<\/w:p>/g, prender) : tr;
        });
        // Frase antes da tabela ("…CONSIGNADA, sendo:") vai junto com ela.
        var ini = x.indexOf(tbl);
        var antes = x.slice(0, ini).match(/<w:p[ >][\s\S]*?<\/w:p>/g) || [];
        for (var k = antes.length - 1; k >= 0 && k >= antes.length - 3; k--) {
          var p = antes[k];
          var pos = x.lastIndexOf(p, ini);
          x = x.slice(0, pos) + prender(p) + x.slice(pos + p.length);
          ini = x.indexOf(tbl);
          if (txt(p).trim()) break;
        }
        x = troca(x, tbl, nova);
      });
    }

    // 2) Término no dia seguinte.
    paras().forEach(function(p) {
      if (!/t[ée]rmino [àa]s \{\{HORARIO_FIM\}\} do dia \{\{DIA_FESTA\}\}/.test(txt(p))) return;
      var i = p.lastIndexOf('DIA_FESTA');
      var np = p.slice(0, i) + 'DIA_TERMINO' + p.slice(i + 9);
      if (/\{\{DIA_TERMINO\}\}/.test(txt(np))) x = troca(x, p, np);
    });

    // 2b) Marcação com chave faltando (modelo Bebidas Romero, 12-13):
    //     "{{MODULOS}modulos" → "{{MODULOS}}modulos"; "{MODULOS}}" → "{{MODULOS}}".
    //     A chave pode estar em outro trecho (run) do Word: acha a posição no
    //     texto e insere a chave no ponto certo do XML.
    var posXml = function(p, alvo) { // índice no XML do caractere de texto nº alvo
      var n = 0, dentro = false;
      for (var j = 0; j < p.length; j++) {
        var c = p.charAt(j);
        if (c === '<') { dentro = true; continue; }
        if (c === '>') { dentro = false; continue; }
        if (dentro) continue;
        if (n === alvo) return j;
        n++;
      }
      return -1;
    };
    paras().forEach(function(p) {
      var np = p, mudou = false, guarda = 0, m;
      while (guarda++ < 20) {
        var t = np.replace(/<[^>]+>/g, '');
        var re = /\{\{\s*([#\/^]?[A-Za-z_][\w]*)\s*\}(?!\})|(^|[^{])\{\s*([#\/^]?[A-Za-z_][\w]*)\s*\}\}/g;
        m = re.exec(t);
        if (!m) break;
        var j;
        if (m[1] !== undefined) { j = posXml(np, m.index + m[0].length - 1); if (j === -1) break; np = np.slice(0, j) + '}' + np.slice(j); }
        else { j = posXml(np, m.index + m[2].length); if (j === -1) break; np = np.slice(0, j) + '{' + np.slice(j); }
        mudou = true;
      }
      if (mudou) x = troca(x, p, np);
    });

    // 3) Módulos.
    paras().forEach(function(p) {
      if (!/\{\{MODULOS\}\}\s*m[oó]dulos/i.test(txt(p))) return;
      var np = p.replace(/<w:spacing w:val="-?\d+"\/>/g, '');
      // Tira o " modulos" depois da marcação, mesmo que esteja em outro run.
      var t = np.replace(/<[^>]+>/g, '');
      var mm = /\{\{MODULOS\}\}(\s*m[oó]dulos)/i.exec(t);
      if (mm) {
        var ini = mm.index + mm[0].length - mm[1].length;
        for (var k = mm[1].length - 1; k >= 0; k--) {
          var j = posXml(np, ini + k);
          if (j !== -1) np = np.slice(0, j) + np.slice(j + 1);
        }
      }
      x = troca(x, p, np);
    });
    // "{{MODULOS}}(1,20m cada)" → "2 (dois) módulos (1,20m cada)": espaço depois.
    paras().forEach(function(p) {
      var t = p.replace(/<[^>]+>/g, '');
      var i = t.indexOf('{{MODULOS}}');
      if (i === -1 || !/^[(\wÀ-ú]/.test(t.charAt(i + 11))) return;
      var j = posXml(p, i + 11);
      if (j !== -1) x = troca(x, p, p.slice(0, j) + ' ' + p.slice(j));
    });

    // Troca `len` letras do texto a partir de `ini` por `novo` (mesmo que
    // estejam espalhadas em vários runs do Word).
    var editar = function(np, ini, len, novo) {
      for (var k = len - 1; k >= 0; k--) {
        var j = posXml(np, ini + k);
        if (j === -1) return np;
        np = np.slice(0, j) + (k === 0 ? novo : '') + np.slice(j + 1);
      }
      if (!len && novo) { var j0 = posXml(np, ini); if (j0 !== -1) np = np.slice(0, j0) + novo + np.slice(j0); }
      return np;
    };
    var tx = function(p) { return p.replace(/<[^>]+>/g, ''); };
    var opc = opcoes || {};

    // 5) "em um {{TIPO_EVENTO}}" → {{EVENTO_FRASE}} ("no aniversário de 20
    //    anos da Luiza", digitado na janela) — 12-14.
    paras().forEach(function(p) {
      var mm = /em uma?\s+\{\{TIPO_EVENTO\}\}/i.exec(tx(p));
      if (!mm) return;
      var np = editar(p, mm.index, mm[0].length, '{{EVENTO_FRASE}}');
      if (tx(np).indexOf('{{EVENTO_FRASE}}') !== -1) x = troca(x, p, np);
    });

    // 6) "{{VALOR_SINAL}} ({{VALOR_SINAL_EXTENSO}})": o valor já sai com o
    //    extenso — tira o extenso repetido.
    paras().forEach(function(p) {
      var np = p, guarda = 0, mm;
      while (guarda++ < 10 && (mm = /\{\{(VALOR_[A-Z_]+?)\}\}(\s*\(\s*\{\{\1_EXTENSO\}\}\s*\))/.exec(tx(np)))) {
        np = editar(np, mm.index + mm[0].length - mm[2].length, mm[2].length, '');
      }
      if (np !== p) x = troca(x, p, np);
    });

    // 7) Cerimônia: sem cerimônia, a marcação some junto com uma quebra de
    //    linha (não fica linha em branco antes de "Início da festa"); com
    //    cerimônia, garante que ela fica numa linha própria.
    paras().forEach(function(p) {
      if (tx(p).indexOf('{{CERIMONIA_NO_LOCAL}}') === -1) return;
      // Texto com as quebras: cada <w:br/> conta como "\n".
      var mapa = [], dentro = false, t2 = '';
      for (var j = 0; j < p.length; j++) {
        if (p.charAt(j) === '<') {
          var fim = p.indexOf('>', j);
          if (/^<w:br\s*\/>$/.test(p.slice(j, fim + 1))) { mapa.push({ pos: j, len: fim + 1 - j }); t2 += '\n'; }
          j = fim; continue;
        }
        mapa.push({ pos: j, len: 1 }); t2 += p.charAt(j);
      }
      var i0 = t2.indexOf('{{CERIMONIA_NO_LOCAL}}');
      var i1 = i0 + '{{CERIMONIA_NO_LOCAL}}'.length;
      var brAntes = t2.charAt(i0 - 1) === '\n', brDepois = t2.charAt(i1) === '\n';
      var np = p;
      var tira = function(idx) { var m = mapa[idx]; np = np.slice(0, m.pos) + np.slice(m.pos + m.len); };
      var poe = function(idx, s) { var m = mapa[idx]; np = np.slice(0, m.pos) + s + np.slice(m.pos); };
      var quebra = '</w:t><w:br/><w:t xml:space="preserve">';
      if (opc.semCerimonia) {
        // De trás pra frente, pra não mexer nas posições já mapeadas.
        if (brDepois) tira(i1);
        for (var k = i1 - 1; k >= i0; k--) tira(k);
        if (!brDepois && brAntes) tira(i0 - 1);
      } else {
        if (!brDepois && i1 < mapa.length && mapa[i1].len === 1) poe(i1, quebra);
        if (!brAntes) poe(i0, quebra);
      }
      if (np !== p) x = troca(x, p, np);
    });

    // 8) CNPJ: "portadora do CPF nº {{CPF}}" / "CPF: {{CPF}}" → CNPJ.
    if (opc.cnpj) {
      paras().forEach(function(p) {
        var np = p, guarda = 0, mm;
        while (guarda++ < 5 && (mm = /\bCPF(\s*(?:n[ºo°]\.?|:)?\s*\{\{(?:CPF|CNPJ|CPF_CNPJ|DOCUMENTO)\}\})/.exec(tx(np)))) {
          np = editar(np, mm.index, 3, 'CNPJ');
        }
        if (np !== p) x = troca(x, p, np);
      });
    }

    // 4) Assinaturas: de "Por estarem combinados" até a linha da CONTRATADA.
    var ps = paras();
    var a = -1, b = -1;
    ps.forEach(function(p, i) {
      if (a === -1 && /Por estarem combinados/i.test(txt(p))) a = i;
      else if (a !== -1 && b === -1 && /CONTRATAD[OA]\s*:/i.test(txt(p))) b = i;
    });
    if (a !== -1 && b > a) {
      var ip = -1;
      x = x.replace(/<w:p[ >][\s\S]*?<\/w:p>/g, function(p) { ip++; return ip >= a && ip < b ? prender(p) : p; });
    }
    // 9) Nome do contratante em maiúsculas nas assinaturas (como o da
    //    CONTRATADA) — 12-14.
    if (a !== -1) {
      var ip2 = -1;
      x = x.replace(/<w:p[ >][\s\S]*?<\/w:p>/g, function(p) {
        ip2++;
        if (ip2 < a) return p;
        var mm = /\{\{(CONTRATANTE|NOME_CLIENTE|CLIENTE)\}\}/.exec(tx(p));
        if (!mm) return p;
        return editar(p, mm.index, mm[0].length, '{{CONTRATANTE_MAIUSCULO}}');
      });
    }

    // 10) Quebra de seção "próxima página" no meio do texto (veio do modelo):
    //     deixava o resto da página em branco. Vira contínua; a última seção
    //     (fim do documento) não muda.
    paras().forEach(function(p) {
      if (p.indexOf('<w:sectPr') === -1) return;
      var np = p.replace(/<w:sectPr([^>]*)>([\s\S]*?)<\/w:sectPr>/, function(m, attrs, corpo) {
        if (/<w:type w:val="(continuous|nextColumn)"\/>/.test(corpo)) return m;
        corpo = corpo.replace(/<w:type [^>]*\/>/, '');
        // <w:type> vem depois das referências de cabeçalho/rodapé e notas.
        var ref = corpo.match(/^(?:<w:(?:headerReference|footerReference)[^>]*\/>|<w:(footnotePr|endnotePr)>[\s\S]*?<\/w:\1>)*/);
        var pre = ref ? ref[0] : '';
        return '<w:sectPr' + attrs + '>' + pre + '<w:type w:val="continuous"/>' + corpo.slice(pre.length) + '</w:sectPr>';
      });
      if (np !== p) x = troca(x, p, np);
    });
    zip.file('word/document.xml', x);
  } catch (e) { console.warn('_orcContratoAjustarModelo', e); }
}

// Parágrafo justificado com quebra de linha (Equipe, Coquetéis, Copos) fazia o
// Word espalhar as palavras ("1      Head      Bartender"). Liga a opção do
// Word "não expandir espaços em linha que termina com quebra" (12-10).
function _orcContratoSemEspalharQuebras(zip) {
  try {
    var f = zip.file('word/settings.xml');
    if (!f) return;
    var xml = f.asText();
    if (xml.indexOf('doNotExpandShiftReturn') !== -1) return;
    var tag = '<w:doNotExpandShiftReturn/>';
    if (xml.indexOf('<w:compat/>') !== -1) {
      xml = xml.replace('<w:compat/>', '<w:compat>' + tag + '</w:compat>');
    } else if (xml.indexOf('<w:compat>') !== -1) {
      // Ordem exigida pelo Word: depois destes, antes do resto (compatSetting…).
      var antes = ['useSingleBorderforContiguousCells', 'wpJustification', 'noTabHangInd', 'noLeading', 'spaceForUL', 'noColumnBalance',
        'balanceSingleByteDoubleByteWidth', 'noExtraLineSpacing', 'doNotLeaveBackslashAlone', 'ulTrailSpace'];
      var ini = xml.indexOf('<w:compat>') + '<w:compat>'.length;
      var fim = xml.indexOf('</w:compat>', ini);
      var pos = fim;
      var re = /<w:([A-Za-z]+)/g, m;
      re.lastIndex = ini;
      while ((m = re.exec(xml)) && m.index < fim) {
        if (antes.indexOf(m[1]) === -1) { pos = m.index; break; }
      }
      xml = xml.slice(0, pos) + tag + xml.slice(pos);
    } else if (xml.indexOf('</w:settings>') !== -1) {
      xml = xml.replace('</w:settings>', '<w:compat>' + tag + '</w:compat></w:settings>');
    } else return;
    zip.file('word/settings.xml', xml);
  } catch (e) { console.warn('_orcContratoSemEspalharQuebras', e); }
}

// "Multi error" não diz qual marcação está errada (12-10): lista cada uma,
// com o trecho do modelo onde está, pra ela achar no Word. Mesmo tradutor
// da proposta (DOCX_ERROS), trocando { } por {{ }} quando o modelo usa chave
// dupla.
function _orcContratoErroDetalhe(e) {
  var lista = (e && e.properties && e.properties.errors) || (e && e.properties && e.properties.id ? [e] : []);
  if (!lista.length) return (e && e.message) || String(e);
  var duplo = false;
  try {
    var tpl = _contratoModelo(_orcContratoOpcao().bebidas);
    duplo = new PizZip(Uint8Array.from(atob(tpl.base64), function(c) { return c.charCodeAt(0); }))
      .file('word/document.xml').asText().replace(/<[^>]+>/g, '').indexOf('{{') !== -1;
  } catch (x) {}
  var msgsDuplo = {
    unclosed_tag: 'abre {{ e não fecha com }}',
    unopened_tag: 'tem }} sem o {{ antes',
    duplicate_open_tag: 'tem {{{ (chave a mais) — deixe só {{',
    duplicate_close_tag: 'tem }}} (chave a mais) — deixe só }}',
    unbalanced_loop_tags: 'lista {{#...}} sem o {{/...}} de fechamento (ou fechamento sem abertura)',
    closing_tag_does_not_match_opening_tag: 'a lista {{#...}} fecha com outro nome em {{/...}}',
    loop_position_invalid: 'abertura {{#...}} e fechamento {{/...}} da lista em lugares que não combinam (ex.: um dentro de tabela e outro fora)',
  };
  var msgs = duplo ? msgsDuplo : (typeof DOCX_ERROS !== 'undefined' ? DOCX_ERROS : {});
  var textos = lista.slice(0, 6).map(function(err) {
    var p = err.properties || {};
    var onde = p.context || p.xtag || '';
    return (onde ? 'em "' + onde + '": ' : '') + (msgs[p.id] || p.explanation || err.message);
  });
  if (lista.length > 6) textos.push('e mais ' + (lista.length - 6));
  return textos.join(' | ');
}

function contratoImportarModelo(inputEl, tipo) {
  var m = _contratoModeloInfo(tipo);
  if (!m) return;
  var file = inputEl.files && inputEl.files[0];
  if (!file) return;
  if (file.size > CONTRATO_TEMPLATE_MAX_BYTES) {
    alert2('Esse arquivo tem ' + (file.size / 1024 / 1024).toFixed(1) + 'MB — grande demais pra ser o modelo do contrato.', 'error');
    inputEl.value = '';
    return;
  }
  var reader = new FileReader();
  reader.onload = function(e) {
    var bytes = new Uint8Array(e.target.result);
    var binario = '';
    for (var i = 0; i < bytes.length; i++) binario += String.fromCharCode(bytes[i]);
    D[m.chave] = { base64: btoa(binario), nome: file.name, tamanho: file.size, importadoEm: new Date().toISOString() };
    sv(m.chave);
    alert2('Modelo do contrato "' + m.rotulo + '" importado!');
    if (typeof orcView !== 'undefined' && orcView === 'lista' && typeof rOrcLista === 'function') rOrcLista();
  };
  reader.onerror = function() { alert2('Erro ao ler o arquivo.', 'error'); };
  reader.readAsArrayBuffer(file);
  inputEl.value = '';
}
