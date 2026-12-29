// ─── VITRINE DO CLIENTE (12-28) ─────────────────────────────────────────────
// Link público (catalogo.html, sem login) onde o cliente filtra os coquetéis
// por evento e sabor, escolhe os favoritos e manda a seleção pelo WhatsApp.
// O Gestão publica uma cópia só de vitrine em publico/catalogo: nome,
// descrição do catálogo, sabores e eventos de cada ficha ativa — sem medidas,
// sem ingredientes, nada financeiro. As fotos continuam em dados/fichaFoto_*
// (e dados/insumoFoto_* do copo), liberadas para leitura pública em
// firestore.rules. A cópia é refeita sozinha sempre que as fichas mudam
// (sv('fichas') → _vitrineAgendar em js/globals.js).

var VITRINE_LINK = 'https://meucontroleegestao.com.br/catalogo.html';
var _vitrineTimer = null;
var _vitrineEstado = { quando: null, erro: null, whatsapp: null, lido: false };

function _vitrineMontar(whatsapp) {
  var copos = {};
  (D.insumos || []).forEach(function(i) {
    if (String(i.categoria || '').toUpperCase() === 'COPOS E TAÇAS' && i.nome) copos[String(i.nome).toUpperCase()] = i.id;
  });
  var lista = (D.fichas || []).filter(function(f) { return f && f.nome && !f.pausado; }).map(function(f) {
    return {
      id: f.id,
      nome: f.nome,
      descricao: String(f.descricaoCatalogo || f.descricao || '').trim(),
      sabores: (f.sabores || []).slice(),
      eventos: (f.eventos || []).slice(),
      categoria: f.categoriaCarta || '',
      fotosExtras: (f.fotosExtras || []).slice(), // chaves fichaFoto_<chave> (fotos que ficam passando)
      copoFotoId: (f.copo && !(f.fotosExtras || []).length && copos[String(f.copo).toUpperCase()]) || '',
    };
  }).sort(function(a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); });
  return { v: 1, atualizadoEm: new Date().toISOString(), whatsapp: whatsapp || '', coqueteis: lista };
}

async function vitrinePublicar(novoWhats) {
  if (!window._vitrineGravar) throw new Error('Sistema ainda carregando');
  if (typeof _fichasClassifAuto === 'function') _fichasClassifAuto();
  var whats = novoWhats;
  if (whats == null) {
    if (!_vitrineEstado.lido) {
      var atual = await window._vitrineLer();
      _vitrineEstado.whatsapp = (atual && atual.whatsapp) || '';
      _vitrineEstado.lido = true;
    }
    whats = _vitrineEstado.whatsapp || '';
  }
  await window._vitrineGravar(_vitrineMontar(whats));
  _vitrineEstado.whatsapp = whats;
  _vitrineEstado.quando = new Date();
  _vitrineEstado.erro = null;
}

// Fichas mudaram: republica alguns segundos depois (junta várias gravações).
function _vitrineAgendar() {
  if (!window._vitrineGravar || typeof perfilAtual === 'undefined' || !perfilAtual) return;
  clearTimeout(_vitrineTimer);
  _vitrineTimer = setTimeout(function() {
    vitrinePublicar().then(_vitrineRepintar).catch(function(e) {
      _vitrineEstado.erro = (e && (e.code || e.message)) || String(e);
      if (window._logErro) _logErro('Vitrine', 'publicar', e);
      _vitrineRepintar();
    });
  }, 4000);
}

function _vitrineRepintar() { if (document.getElementById('vitrine-painel')) rVitrinePainel(); }

function _vitrineFmtWhats(n) {
  var d = String(n || '').replace(/\D/g, '');
  if (d.length === 13) return '+' + d.slice(0, 2) + ' (' + d.slice(2, 4) + ') ' + d.slice(4, 9) + '-' + d.slice(9);
  return d;
}

// Painel no topo de Regras → Fotos dos Coquetéis.
function rVitrinePainel() {
  var el = document.getElementById('vitrine-painel');
  if (!el) return;
  if (!_vitrineEstado.lido && window._vitrineLer) {
    _vitrineEstado.lido = true;
    window._vitrineLer().then(function(v) {
      _vitrineEstado.whatsapp = (v && v.whatsapp) || '';
      if (v && v.atualizadoEm) _vitrineEstado.quando = new Date(v.atualizadoEm);
      rVitrinePainel();
    }).catch(function(e) { _vitrineEstado.erro = (e && (e.code || e.message)) || String(e); rVitrinePainel(); });
  }
  var esc = function(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); };
  var nAtivas = (D.fichas || []).filter(function(f) { return !f.pausado; }).length;
  var erro = _vitrineEstado.erro;
  var semPermissao = erro && /permission|insufficient/i.test(erro);
  el.innerHTML =
    '<div class="sec" style="margin-bottom:14px"><div class="sec-head"><span class="sec-title">Link do catálogo para o cliente</span></div>' +
    '<div style="padding:12px 16px;font-size:12px;line-height:1.5">' +
      '<div style="color:var(--text2);margin-bottom:10px">O cliente abre sem senha, filtra por evento e sabor, escolhe os coquetéis e envia a seleção pelo WhatsApp. ' +
        'Mostra só o nome, a foto, o sabor e a <strong>Descrição para o catálogo</strong> (sem medidas). Coquetel pausado não aparece. Atualiza sozinho quando uma ficha muda.</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px">' +
        '<input class="inp" readonly value="' + esc(VITRINE_LINK) + '" style="flex:1;min-width:240px;max-width:420px" onclick="this.select()">' +
        '<button class="btn-sm" style="background:var(--blue-solid);color:#fff" onclick="vitrineCopiarLink()">Copiar link</button>' +
        '<button class="btn-sm" style="background:var(--bg3);border:1px solid var(--border2)" onclick="window.open(VITRINE_LINK,\'_blank\')">Abrir</button>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px">' +
        '<label class="lbl" style="margin:0">WhatsApp que recebe as seleções</label>' +
        '<input class="inp" id="vitrine-whats" type="tel" placeholder="Ex: 11 99999-9999" value="' + esc(_vitrineFmtWhats(_vitrineEstado.whatsapp)) + '" style="width:200px">' +
        '<button class="btn-sm" style="background:var(--bg3);border:1px solid var(--border2)" onclick="vitrineSalvarWhats()">Salvar e publicar</button>' +
      '</div>' +
      '<div style="color:var(--text3)">' + nAtivas + ' coquetel(is) ativo(s) no link. ' +
        (_vitrineEstado.quando ? 'Última publicação: ' + _vitrineEstado.quando.toLocaleString('pt-BR') + '. ' : 'Ainda não publicado. ') +
        '<a href="#" onclick="vitrinePublicarAgora();return false" style="color:var(--blue)">Publicar agora</a></div>' +
      (!_vitrineEstado.whatsapp ? '<div style="color:var(--amber);margin-top:6px">Falta o número do WhatsApp: sem ele o botão de enviar não aparece para o cliente.</div>' : '') +
      (erro ? '<div style="color:var(--red);margin-top:6px">' + (semPermissao
        ? 'O Firebase recusou a publicação: falta publicar a regra de acesso do link (Console do Firebase → Firestore → Regras).'
        : 'Erro ao publicar: ' + esc(erro)) + '</div>' : '') +
    '</div></div>';
}

function vitrineCopiarLink() {
  var ok = function() { alert2('Link copiado.'); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(VITRINE_LINK).then(ok, function() { prompt('Copie o link:', VITRINE_LINK); });
  else prompt('Copie o link:', VITRINE_LINK);
}

function vitrineSalvarWhats() {
  var d = String(document.getElementById('vitrine-whats')?.value || '').replace(/\D/g, '');
  if (d && d.length <= 11) d = '55' + d; // sem DDI: Brasil
  if (d && (d.length < 12 || d.length > 13)) { alert2('Número inválido. Use DDD + número, ex: 11 99999-9999.', 'error'); return; }
  vitrinePublicar(d).then(function() { alert2('WhatsApp salvo e catálogo publicado.'); rVitrinePainel(); })
    .catch(function(e) { _vitrineEstado.erro = (e && (e.code || e.message)) || String(e); rVitrinePainel(); });
}

function vitrinePublicarAgora() {
  vitrinePublicar().then(function() { alert2('Catálogo do cliente publicado.'); rVitrinePainel(); })
    .catch(function(e) { _vitrineEstado.erro = (e && (e.code || e.message)) || String(e); rVitrinePainel(); });
}

// Ao entrar no Gestão (12-28): se a vitrine não existe ou tem mais de 1 dia,
// publica sozinha — o link do cliente não depende de alguém salvar uma ficha.
(function _vitrineConferirAoEntrar() {
  var tentativas = 0;
  var t = setInterval(function() {
    tentativas++;
    if (tentativas > 120) { clearInterval(t); return; } // desiste após ~10 min sem login
    if (!window._vitrineLer || typeof perfilAtual === 'undefined' || !perfilAtual || !(D.fichas || []).length) return;
    clearInterval(t);
    window._vitrineLer().then(function(v) {
      if (v && v.whatsapp != null) { _vitrineEstado.whatsapp = v.whatsapp; _vitrineEstado.lido = true; }
      var idade = v && v.atualizadoEm ? Date.now() - new Date(v.atualizadoEm).getTime() : Infinity;
      if (idade > 24 * 3600 * 1000) _vitrineAgendar();
    }).catch(function(e) { if (window._logErro) _logErro('Vitrine', 'conferir', e); });
  }, 5000);
})();
