// ─── FICHA TÉCNICA + FOTOS DOS COPOS ──────────────────────────────────────
// Ficha Técnica = documento enviado aos colaboradores, um card por coquetel:
// foto do copo, ingredientes com medida, método, serviço, modo de preparo e
// finalização. Gerada a partir da Folha de Separação de um evento (usa os
// coquetéis marcados nela) ou de um coquetel avulso.
//
// O "copo" de uma ficha é o INSUMO da categoria COPOS E TAÇAS (Cadastro de
// Insumos) — não há cadastro separado. A ficha guarda o copo pelo nome
// (f.copo); a foto vem do Cadastro de Insumos (insumoFoto_<id>). O antigo
// D.copos / copoFoto_ fica só como fallback pra fichas que ainda apontam
// por id (f.copoId).

var METODOS_PREPARO = ['BATIDO', 'MEXIDO', 'MONTADO', 'DIRETO', 'DRY SHAKE'];
var UNIDADES_INGREDIENTE = ['ML', 'GR', 'UN', 'DASH', 'GTS', 'BSP', '—'];
var CAT_COPOS = 'COPOS E TAÇAS';
// Categorias que, por padrão, NÃO são ingrediente — não saem na lista da
// Ficha Técnica (copo aparece na linha "SERVIÇO"; material/associação não
// aparece). A ficha pode marcar item a item ("na receita") pra sobrepor.
var CATS_FORA_FICHA_TECNICA = ['MATERIAL', 'DESCARTÁVEIS', 'KIT BARTENDER', 'EQUIPE', 'COPOS E TAÇAS'];

// Ordena itens de ficha pela ordem das categorias (Cadastro Central →
// Categorias, setas ▲▼) — a mesma usada no Cardápio do orçamento. Dentro da
// mesma categoria mantém a ordem em que foram marcados. Categoria sem
// cadastro vai pro fim.
function _ftOrdenarPorCategoria(lista, getCat) {
  var mapa = {};
  (D.categorias || []).forEach(function(c) { mapa[(c.nome || '').toUpperCase()] = c.ordem; });
  return lista.map(function(x, idx) {
    var o = mapa[(getCat(x) || '').toUpperCase()];
    return { x: x, idx: idx, o: (o == null ? Infinity : o) };
  }).sort(function(a, b) { return (a.o - b.o) || (a.idx - b.idx); })
    .map(function(e) { return e.x; });
}

function _ftCatAtual(i) {
  return (typeof categoriaAtualDoInsumo === 'function') ? categoriaAtualDoInsumo(i.nome, i.cat) : i.cat;
}

function _ftItemEhIngrediente(i) {
  if (i.foraFT === true) return false;
  if (i.foraFT === false) return true;
  var cat = (typeof categoriaAtualDoInsumo === 'function') ? categoriaAtualDoInsumo(i.nome, i.cat) : i.cat;
  return CATS_FORA_FICHA_TECNICA.indexOf((cat || '').toUpperCase()) === -1;
}

// Lista de copos = insumos da categoria COPOS E TAÇAS, no formato { id, nome }
// que o resto do código espera. Copos antigos de D.copos que ainda não têm
// insumo correspondente entram marcados como _legado.
function getCopos() {
  var base = (typeof getInsumos === 'function' ? getInsumos() : (D.insumos || []))
    .filter(function(i) { return (i.categoria || '') === CAT_COPOS; })
    .map(function(i) { return { id: i.id, nome: i.nome }; });
  (D.copos || []).forEach(function(c) {
    if (!base.some(function(x) { return (x.nome || '').toUpperCase() === (c.nome || '').toUpperCase(); })) {
      base.push({ id: c.id, nome: c.nome, _legado: true });
    }
  });
  return base.sort(function(a, b) { return (a.nome || '').localeCompare(b.nome || ''); });
}

function buscarCopoPorId(id) {
  return (D.copos || []).find(function(c) { return c.id === id; }) || null;
}

// Nome do copo de uma ficha: o texto salvo (f.copo) vale; só cai no id
// antigo (D.copos) se não houver texto.
function nomeCopoDaFicha(f) {
  if (!f) return '';
  if (f.copo) return f.copo;
  if (f.copoId) {
    var c = buscarCopoPorId(f.copoId);
    if (c) return c.nome;
  }
  return '';
}

// Foto do copo pelo nome: insumo do Cadastro primeiro; se não tiver foto lá,
// cai no esquema antigo (D.copos + copoFoto_). Sempre devolve uma Promise.
function _ftFotoCopoPorNome(nome) {
  if (!nome) return Promise.resolve(null);
  var insumo = (typeof buscarInsumoPorNome === 'function') ? buscarInsumoPorNome(nome) : null;
  if (insumo && typeof window.buscarInsumoFoto === 'function') {
    return window.buscarInsumoFoto(insumo.id).then(function(b64) {
      return b64 || _ftFotoCopoLegado(nome);
    });
  }
  return _ftFotoCopoLegado(nome);
}
function _ftFotoCopoLegado(nome) {
  var c = (D.copos || []).find(function(x) { return (x.nome || '').toUpperCase() === (nome || '').toUpperCase(); });
  if (c && typeof window.buscarCopoFoto === 'function') return window.buscarCopoFoto(c.id);
  return Promise.resolve(null);
}

function rCoposBiblioteca() {
  var cont = document.getElementById('copos-biblioteca-body');
  if (!cont) return;
  var lista = getCopos();

  var html = '<div style="font-size:11px;color:var(--text3);margin-bottom:12px">' +
    'Os copos são os insumos da categoria <strong>' + CAT_COPOS + '</strong> do Cadastro de Insumos — não tem cadastro separado. ' +
    'Aqui você só define a <strong>foto</strong> de cada um (a mesma que aparece na Ficha Técnica). ' +
    'Pra adicionar ou renomear um copo, use o <a href="#" onclick="go(\'cadastro\');return false" style="color:var(--blue)">Cadastro de Insumos</a>.' +
  '</div>';

  html += lista.length ? ('<div style="display:grid;gap:8px">' + lista.map(function(c) {
    var leg = c._legado ? 'true' : 'false';
    return '<div style="background:var(--bg3);border:1px solid var(--border);border-radius:var(--radius);padding:8px 12px;display:flex;align-items:center;gap:12px">' +
      '<label style="position:relative;flex:0 0 auto;cursor:pointer" title="Clique pra enviar ou trocar a foto">' +
        '<img id="copo-thumb-' + c.id + '" src="" alt="" style="width:56px;height:56px;object-fit:cover;border-radius:6px;border:1px solid var(--border2);background:var(--bg2);display:block">' +
        '<span id="copo-thumb-empty-' + c.id + '" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:8px;color:var(--text3);text-align:center;line-height:1.15;pointer-events:none">sem<br>foto</span>' +
        '<input type="file" accept="image/*" onchange="copoSelecionarFoto(this,\'' + c.id + '\',' + leg + ')" style="display:none">' +
      '</label>' +
      '<span style="flex:1;font-size:12px;color:var(--text)">' + (c.nome || '').replace(/</g, '&lt;') +
        (c._legado ? ' <span style="font-size:9px;color:var(--amber)">(copo antigo — cadastre como insumo em ' + CAT_COPOS + ')</span>' : '') +
      '</span>' +
      '<label class="btn-sm" style="background:var(--bg2);cursor:pointer;white-space:nowrap">📷 Foto' +
        '<input type="file" accept="image/*" onchange="copoSelecionarFoto(this,\'' + c.id + '\',' + leg + ')" style="display:none"></label>' +
    '</div>';
  }).join('') + '</div>') : '<div style="font-size:12px;color:var(--text3)">Nenhum insumo na categoria ' + CAT_COPOS + '. Cadastre os copos e taças no <a href="#" onclick="go(\'cadastro\');return false" style="color:var(--blue)">Cadastro de Insumos</a>.</div>';

  cont.innerHTML = html;

  lista.forEach(function(c) {
    var carregar = c._legado
      ? (typeof window.buscarCopoFoto === 'function' ? window.buscarCopoFoto(c.id) : Promise.resolve(null))
      : (typeof window.buscarInsumoFoto === 'function' ? window.buscarInsumoFoto(c.id) : Promise.resolve(null));
    carregar.then(function(b64) {
      var img = document.getElementById('copo-thumb-' + c.id);
      var vazio = document.getElementById('copo-thumb-empty-' + c.id);
      if (img && b64) img.src = b64;
      if (vazio) vazio.style.display = b64 ? 'none' : 'flex';
    });
  });
}

function copoSelecionarFoto(inputEl, id, legado) {
  var file = inputEl.files && inputEl.files[0];
  if (!file) return;
  _cropAbrir(file, function(b64) {
    return legado
      ? (typeof window.salvarCopoFoto === 'function' ? window.salvarCopoFoto(id, b64) : Promise.resolve())
      : (typeof window.salvarInsumoFoto === 'function' ? window.salvarInsumoFoto(id, b64) : Promise.resolve());
  }, 'copo-thumb-' + id, 'copo-thumb-empty-' + id);
  inputEl.value = '';
}

// ── Ajuste de enquadramento (recorte 4:5) ao enviar foto ────────────────────
// Compartilhado entre foto de copo/insumo e foto de coquetel: cada foto tem
// a bebida numa posição diferente, então um recorte automático por CSS
// nunca acerta todo mundo — aqui ela mesma posiciona (2 sliders) antes de
// salvar, e o recorte final já sai gravado dentro da própria imagem (canvas),
// sempre na proporção 4:5 usada nos cards do Catálogo.
var _CROP_SAIDA = { w: 560, h: 700 };
var _cropEstado = null; // { img, salvar, thumbId, vazioId, posX, posY }

function _cropAbrir(file, salvarFn, thumbId, vazioId) {
  var leitor = new FileReader();
  leitor.onload = function(e) {
    var img = new Image();
    img.onload = function() {
      _cropEstado = { img: img, salvar: salvarFn, thumbId: thumbId, vazioId: vazioId };
      var imgEl = document.getElementById('crop-img');
      var xEl = document.getElementById('crop-pos-x');
      var yEl = document.getElementById('crop-pos-y');
      if (imgEl) imgEl.src = e.target.result;
      if (xEl) xEl.value = 50;
      if (yEl) yEl.value = 50;
      _cropAtualizarPosicao();
      if (typeof openM === 'function') openM('mcropfoto');
    };
    img.src = e.target.result;
  };
  leitor.readAsDataURL(file);
}

function _cropAtualizarPosicao() {
  if (!_cropEstado) return;
  var xEl = document.getElementById('crop-pos-x');
  var yEl = document.getElementById('crop-pos-y');
  _cropEstado.posX = xEl ? parseFloat(xEl.value) : 50;
  _cropEstado.posY = yEl ? parseFloat(yEl.value) : 50;
  var imgEl = document.getElementById('crop-img');
  if (imgEl) imgEl.style.objectPosition = _cropEstado.posX + '% ' + _cropEstado.posY + '%';
}

function _cropCancelar() {
  _cropEstado = null;
  if (typeof closeM === 'function') closeM('mcropfoto');
}

function _cropSalvar() {
  if (!_cropEstado) return;
  var img = _cropEstado.img;
  var outW = _CROP_SAIDA.w, outH = _CROP_SAIDA.h;
  var imgW = img.naturalWidth, imgH = img.naturalHeight;
  var frameRatio = outW / outH;
  var imgRatio = imgW / imgH;
  var sx, sy, sW, sH;
  if (imgRatio > frameRatio) {
    // foto mais "larga" que o quadro — sobra nas laterais, desliza no X
    sH = imgH;
    sW = imgH * frameRatio;
    sy = 0;
    sx = (imgW - sW) * (_cropEstado.posX / 100);
  } else {
    // foto mais "alta" que o quadro — sobra em cima/embaixo, desliza no Y
    sW = imgW;
    sH = imgW / frameRatio;
    sx = 0;
    sy = (imgH - sH) * (_cropEstado.posY / 100);
  }
  var cv = document.createElement('canvas');
  cv.width = outW; cv.height = outH;
  cv.getContext('2d').drawImage(img, sx, sy, sW, sH, 0, 0, outW, outH);
  var b64 = cv.toDataURL('image/jpeg', 0.85);

  var estado = _cropEstado;
  _cropEstado = null;
  if (typeof closeM === 'function') closeM('mcropfoto');

  estado.salvar(b64).then(function() {
    var t = document.getElementById(estado.thumbId);
    if (t) t.src = b64;
    var vazio = document.getElementById(estado.vazioId);
    if (vazio) vazio.style.display = 'none';
  });
}

// ── Fotos dos Coquetéis (Catálogo) ──────────────────────────────────────────
// Foto do coquetel pronto, servido — usada no Catálogo do Sistema de
// Separação (tela de consulta pro cliente). Sem foto própria, o Catálogo cai
// na foto do copo (getCopos/insumoFoto_ acima). Análogo à Biblioteca de
// Copos, mas gravando em fichaFoto_<fichaId>.
function rFichasFotos() {
  var cont = document.getElementById('regras-view-fotos');
  if (!cont) return;
  // Coquetel pausado (ficha.pausado, 12-28) não aparece aqui nem no Catálogo.
  var lista = (D.fichas || []).filter(function(f) { return !f.pausado; }).sort(function(a, b) { return (a.nome || '').localeCompare(b.nome || ''); });

  var html = '<div id="vitrine-painel"></div>' +
    '<div class="sec"><div class="sec-head"><span class="sec-title">📷 Fotos dos Coquetéis</span></div>' +
    '<div style="padding:14px 16px">' +
    '<div style="font-size:11px;color:var(--text3);margin-bottom:12px">' +
      'Foto de cada coquetel pronto, usada no <strong>Catálogo</strong> que os clientes veem no Sistema de Separação. ' +
      'Coquetel sem foto própria aparece lá com a foto do copo (aba <a href="#" onclick="setRegrasView(\'copos\');return false" style="color:var(--blue)">Copos</a>). ' +
      'Pra adicionar ou renomear um coquetel, use a aba <a href="#" onclick="setRegrasView(\'fichas\');return false" style="color:var(--blue)">Fichas</a>.' +
    '</div>';
  if (lista.length) {
    html += '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">' +
      '<input type="search" id="fichas-fotos-busca" placeholder="Buscar coquetel..." value="' + _fichasFotosBusca.replace(/"/g, '&quot;') + '" oninput="fichasFotosFiltrar(this.value)" style="flex:1;max-width:360px">' +
      '<span id="fichas-fotos-cont" style="font-size:11px;color:var(--text3)"></span>' +
    '</div>' +
    '<div id="fichas-fotos-nada" style="display:none;font-size:12px;color:var(--text3);padding:8px 0">Nenhum coquetel encontrado.</div>';
  }

  html += lista.length ? ('<div style="display:grid;gap:8px">' + lista.map(function(f) {
    var extras = _fichaFotosExtras(f);
    return '<div class="ficha-foto-linha" data-busca="' + _fichasFotosNorm(f.nome).replace(/"/g, '&quot;') + '" style="background:var(--bg3);border:1px solid var(--border);border-radius:var(--radius);padding:8px 12px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">' +
      '<label style="position:relative;flex:0 0 auto;cursor:pointer" title="Foto principal (a do Catálogo) — clique pra trocar">' +
        '<img id="ficha-thumb-' + f.id + '" src="" alt="" style="width:56px;height:56px;object-fit:cover;border-radius:6px;border:2px solid var(--blue);background:var(--bg2);display:block">' +
        '<span id="ficha-thumb-empty-' + f.id + '" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:8px;color:var(--text3);text-align:center;line-height:1.15;pointer-events:none">sem<br>foto</span>' +
        '<input type="file" accept="image/*" onchange="fichaSelecionarFoto(this,\'' + f.id + '\')" style="display:none">' +
      '</label>' +
      '<span style="flex:1;min-width:140px;font-size:12px;color:var(--text)">' + (f.nome || '').replace(/</g, '&lt;') +
        '<span style="display:block;font-size:10px;color:var(--text3)">' + (extras.length ? (extras.length + 1) + ' fotos · a de borda azul é a principal' : '') + '</span></span>' +
      '<div id="ficha-extras-' + f.id + '" style="display:flex;gap:6px;flex-wrap:wrap">' + extras.map(function(k) { return _fichaFotoExtraHTML(f.id, k); }).join('') + '</div>' +
      '<label class="btn-sm" style="background:var(--bg2);cursor:pointer;white-space:nowrap" title="Trocar a foto principal">Trocar principal' +
        '<input type="file" accept="image/*" onchange="fichaSelecionarFoto(this,\'' + f.id + '\')" style="display:none"></label>' +
      '<label class="btn-sm" style="background:var(--blue-solid);color:#fff;cursor:pointer;white-space:nowrap" title="Adicionar uma ou mais fotos deste coquetel">Adicionar fotos' +
        '<input type="file" accept="image/*" multiple onchange="fichaAdicionarFotos(this,\'' + f.id + '\')" style="display:none"></label>' +
    '</div>';
  }).join('') + '</div>') : '<div style="font-size:12px;color:var(--text3)">Nenhuma ficha cadastrada. Cadastre os coquetéis na aba Fichas.</div>';

  html += '</div></div>';
  cont.innerHTML = html;
  fichasFotosFiltrar(_fichasFotosBusca);
  if (typeof rVitrinePainel === 'function') rVitrinePainel();

  lista.forEach(function(f) {
    (typeof window.buscarFichaFoto === 'function' ? window.buscarFichaFoto(f.id) : Promise.resolve(null)).then(function(b64) {
      var img = document.getElementById('ficha-thumb-' + f.id);
      var vazio = document.getElementById('ficha-thumb-empty-' + f.id);
      if (img && b64) img.src = b64;
      if (vazio) vazio.style.display = b64 ? 'none' : 'flex';
    });
    _fichaFotosExtras(f).forEach(_fichaFotoExtraCarregar);
  });
}

// ── Várias fotos por coquetel (pedido 12-11) ────────────────────────────────
// A principal continua em fichaFoto_<fichaId> (Catálogo, Ficha etc. não
// mudam). As outras ficam em fichaFoto_<fichaId>_<n>, 1 documento cada; a
// lista das chaves fica na ficha (f.fotosExtras).
// Quando entrou a última foto principal (o Catálogo do Sistema de Separação
// ordena por "Últimas fotos"; as extras já levam a hora na chave).
function _fichaFotoMarcar(fichaId) {
  var f = (D.fichas || []).find(function(x) { return x.id === fichaId; });
  if (!f) return;
  f.fotoEm = Date.now();
  sv('fichas');
}
function _fichaFotosExtras(f) { return (f && Array.isArray(f.fotosExtras)) ? f.fotosExtras : []; }
function _fichaFotoDomId(chave) { return 'ficha-extra-' + String(chave).replace(/[^\w-]/g, '_'); }

function _fichaFotoExtraHTML(fichaId, chave) {
  var id = _fichaFotoDomId(chave);
  return '<div id="' + id + '-box" style="display:flex;flex-direction:column;align-items:center;gap:2px">' +
    '<img id="' + id + '" src="" alt="" onclick="fichaFotoVer(this.src)" title="Clique pra ver maior" style="width:48px;height:48px;object-fit:cover;border-radius:6px;border:1px solid var(--border2);background:var(--bg2);display:block;cursor:zoom-in">' +
    '<div style="display:flex;gap:6px;font-size:9px">' +
      '<a href="#" onclick="fichaFotoTornarPrincipal(\'' + fichaId + '\',\'' + chave + '\');return false" style="color:var(--blue)" title="Usar esta como a foto principal">principal</a>' +
      '<a href="#" onclick="fichaFotoExcluirExtra(\'' + fichaId + '\',\'' + chave + '\');return false" style="color:var(--red)">excluir</a>' +
    '</div></div>';
}

function _fichaFotoExtraCarregar(chave) {
  if (typeof window.buscarFichaFoto !== 'function') return;
  window.buscarFichaFoto(chave).then(function(b64) {
    var img = document.getElementById(_fichaFotoDomId(chave));
    if (img && b64) img.src = b64;
  });
}

// Uma ou mais fotos: cada uma passa pelo enquadramento, uma depois da outra.
// Coquetel sem foto principal: a primeira vira a principal.
function fichaAdicionarFotos(inputEl, fichaId) {
  var fila = Array.prototype.slice.call(inputEl.files || []);
  inputEl.value = '';
  var thumb0 = document.getElementById('ficha-thumb-' + fichaId);
  var temPrincipal = !!(thumb0 && thumb0.getAttribute('src'));
  var prox = function() {
    var file = fila.shift();
    if (!file) return;
    var f = (D.fichas || []).find(function(x) { return x.id === fichaId; });
    if (!f) return;
    if (!temPrincipal) {
      _cropAbrir(file, function(b64) {
        return window.salvarFichaFoto(fichaId, b64).then(function(ok) { if (ok) { temPrincipal = true; _fichaFotoMarcar(fichaId); } setTimeout(prox, 300); return ok; });
      }, 'ficha-thumb-' + fichaId, 'ficha-thumb-empty-' + fichaId);
      return;
    }
    var chave = fichaId + '_' + Date.now();
    _cropAbrir(file, function(b64) {
      return window.salvarFichaFoto(chave, b64).then(function(ok) {
        if (!ok) { alert2('Não foi possível salvar a foto — tente de novo.', 'error'); return ok; }
        f.fotosExtras = _fichaFotosExtras(f).concat([chave]);
        sv('fichas');
        var box = document.getElementById('ficha-extras-' + fichaId);
        if (box) {
          box.insertAdjacentHTML('beforeend', _fichaFotoExtraHTML(fichaId, chave));
          var img = document.getElementById(_fichaFotoDomId(chave));
          if (img) img.src = b64;
        }
        setTimeout(prox, 300);
        return ok;
      });
    }, null, null);
  };
  prox();
}

function fichaFotoExcluirExtra(fichaId, chave) {
  var f = (D.fichas || []).find(function(x) { return x.id === fichaId; });
  if (!f) return;
  sisDialogo('Excluir esta foto de ' + (f.nome || 'coquetel') + '?', function() {
    f.fotosExtras = _fichaFotosExtras(f).filter(function(k) { return k !== chave; });
    sv('fichas');
    if (typeof window.excluirFichaFoto === 'function') window.excluirFichaFoto(chave);
    var box = document.getElementById(_fichaFotoDomId(chave) + '-box');
    if (box) box.remove();
  }, { ok: 'Excluir' });
}

// Troca: a escolhida vira a principal e a principal vai pro lugar dela.
function fichaFotoTornarPrincipal(fichaId, chave) {
  var f = (D.fichas || []).find(function(x) { return x.id === fichaId; });
  if (!f || typeof window.buscarFichaFoto !== 'function') return;
  Promise.all([window.buscarFichaFoto(fichaId), window.buscarFichaFoto(chave)]).then(function(r) {
    var principal = r[0], escolhida = r[1];
    if (!escolhida) { alert2('Foto não encontrada.', 'error'); return; }
    return window.salvarFichaFoto(fichaId, escolhida).then(function(ok) {
      if (!ok) { alert2('Não foi possível trocar a foto principal.', 'error'); return; }
      var depois = principal ? window.salvarFichaFoto(chave, principal) : Promise.resolve(true);
      return depois.then(function() {
        if (!principal) {
          f.fotosExtras = _fichaFotosExtras(f).filter(function(k) { return k !== chave; });
          sv('fichas');
          if (typeof window.excluirFichaFoto === 'function') window.excluirFichaFoto(chave);
          var box = document.getElementById(_fichaFotoDomId(chave) + '-box');
          if (box) box.remove();
        } else {
          var img = document.getElementById(_fichaFotoDomId(chave));
          if (img) img.src = principal;
        }
        var t = document.getElementById('ficha-thumb-' + fichaId);
        if (t) t.src = escolhida;
        var vazio = document.getElementById('ficha-thumb-empty-' + fichaId);
        if (vazio) vazio.style.display = 'none';
        alert2('Foto principal trocada.');
      });
    });
  });
}

// Foto maior, numa camada por cima da tela (clique fecha).
function fichaFotoVer(src) {
  if (!src) return;
  var el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;z-index:9999;cursor:zoom-out';
  el.innerHTML = '<img src="' + src + '" style="max-width:90vw;max-height:90vh;border-radius:8px">';
  el.onclick = function() { el.remove(); };
  document.body.appendChild(el);
}

// Busca da aba Fotos dos Coquetéis: só esconde/mostra as linhas já
// desenhadas (não redesenha, pra não perder o foco nem recarregar as fotos).
var _fichasFotosBusca = '';
function _fichasFotosNorm(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
function fichasFotosFiltrar(termo) {
  _fichasFotosBusca = termo || '';
  var t = _fichasFotosNorm(_fichasFotosBusca);
  var linhas = document.querySelectorAll('#regras-view-fotos .ficha-foto-linha');
  var vis = 0;
  for (var i = 0; i < linhas.length; i++) {
    var ok = !t || linhas[i].getAttribute('data-busca').indexOf(t) !== -1;
    linhas[i].style.display = ok ? 'flex' : 'none';
    if (ok) vis++;
  }
  var cont = document.getElementById('fichas-fotos-cont');
  if (cont) cont.textContent = t ? (vis + ' de ' + linhas.length) : (linhas.length + ' coquetéis');
  var nada = document.getElementById('fichas-fotos-nada');
  if (nada) nada.style.display = (t && !vis) ? 'block' : 'none';
}

function fichaSelecionarFoto(inputEl, fichaId) {
  var file = inputEl.files && inputEl.files[0];
  if (!file) return;
  _cropAbrir(file, function(b64) {
    return (typeof window.salvarFichaFoto === 'function') ? window.salvarFichaFoto(fichaId, b64).then(function(ok) { if (ok) _fichaFotoMarcar(fichaId); return ok; }) : Promise.resolve();
  }, 'ficha-thumb-' + fichaId, 'ficha-thumb-empty-' + fichaId);
  inputEl.value = '';
}

// ── Geração da Ficha Técnica ──────────────────────────────────────────────

// Linhas de ingrediente: { med: "50 ML", nome: "APEROL" } (sem medida = med '').
// Só itens que são de fato ingrediente (ver _ftItemEhIngrediente).
function _ftLinhasIngredientes(ficha) {
  return _ftOrdenarPorCategoria((ficha.itens || []).filter(_ftItemEhIngrediente), _ftCatAtual).map(function(i) {
    var med = '';
    if (i.qtd != null && i.qtd !== '' && !isNaN(parseFloat(i.qtd))) {
      var un = (i.un && i.un !== '—') ? i.un : '';
      med = parseFloat(i.qtd) + (un ? ' ' + un : '');
    }
    return { med: med, nome: i.nome };
  });
}

function _ftCardHtml(ficha, copoNome, fotoB64) {
  var ingr = _ftLinhasIngredientes(ficha).map(function(l) {
    return '<div>' + (l.med ? '<strong>' + _ftEsc(l.med) + '</strong> — ' : '') + _ftEsc(l.nome) + '</div>';
  }).join('');
  var fotoHtml = fotoB64
    ? '<img src="' + fotoB64 + '" style="width:90px;height:115px;object-fit:contain">'
    : '<div style="width:90px;height:115px;border:1px dashed #ccc;display:flex;align-items:center;justify-content:center;color:#bbb;font-size:9px">sem foto</div>';
  return '<div class="ft-card">' +
    '<div class="ft-title">' + _ftEsc(ficha.nome || '—') + '<span>1 UN</span></div>' +
    '<div class="ft-body">' +
      '<div class="ft-foto">' + fotoHtml + '</div>' +
      '<div class="ft-conteudo">' +
        '<div class="ft-ingr">' + (ingr || '<div style="color:#bbb">Sem ingredientes cadastrados</div>') + '</div>' +
        (ficha.metodo ? '<div class="ft-lin"><strong>MÉTODO:</strong> ' + _ftEsc(ficha.metodo) + '</div>' : '') +
        (copoNome ? '<div class="ft-lin"><strong>SERVIÇO:</strong> ' + _ftEsc(copoNome) + '</div>' : '') +
        (ficha.modoPreparo ? '<div class="ft-blk"><strong>MODO DE PREPARO:</strong><br>' + _ftEsc(ficha.modoPreparo) + '</div>' : '') +
        (ficha.finalizacao ? '<div class="ft-blk"><strong>FINALIZAÇÃO:</strong><br>' + _ftEsc(ficha.finalizacao) + '</div>' : '') +
      '</div>' +
    '</div>' +
  '</div>';
}

function _ftEsc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
}

// `w` já deve estar aberto (window.open síncrono no clique) — evita o
// bloqueador de pop-up, que barra window.open chamado dentro de um .then().
function _ftEscreverDocumento(w, tituloCabecalho, subtitulo, cardsHtml, tituloAba) {
  if (!w) { alert('O navegador bloqueou a janela de impressão. Libere pop-ups para este site e tente de novo.'); return; }
  w.document.write('<!DOCTYPE html><html><head><meta charset="UTF-8"><title>' + _ftEsc(tituloAba || 'Ficha Técnica') + '</title>' +
    '<style>' +
    'body{font-family:Arial,Helvetica,sans-serif;font-size:10px;color:#111;margin:12mm}' +
    '.ft-head{font-weight:bold;font-size:12px;margin-bottom:2px}' +
    '.ft-sub{font-size:10px;color:#555;margin-bottom:2px}' +
    '.ft-band{background:#eee;text-align:center;font-style:italic;font-weight:bold;font-size:11px;padding:3px;margin:8px 0 12px;border-top:1px solid #999;border-bottom:1px solid #999}' +
    '.ft-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:10px;align-items:stretch}' +
    '.ft-card{border:1px solid #ddd;break-inside:avoid;page-break-inside:avoid}' +
    '.ft-title{background:#111;color:#fff;font-weight:bold;font-size:11px;padding:4px 8px;display:flex;justify-content:space-between}' +
    '.ft-body{display:flex;gap:10px;padding:8px}' +
    '.ft-foto{flex:0 0 90px}' +
    '.ft-conteudo{flex:1;line-height:1.35}' +
    '.ft-ingr{margin-bottom:6px}' +
    '.ft-lin{margin:1px 0}' +
    '.ft-blk{margin-top:6px}' +
    '@media print{body{margin:8mm}.ft-card{border-color:#999}}' +
    '</style></head><body>' +
    (tituloCabecalho ? '<div class="ft-head">' + _ftEsc(tituloCabecalho) + '</div>' : '') +
    (subtitulo ? '<div class="ft-sub">' + _ftEsc(subtitulo) + '</div>' : '') +
    '<div class="ft-band">Ficha técnica</div>' +
    '<div class="ft-grid">' + cardsHtml + '</div>' +
    '<div style="font-size:9px;color:#999;margin-top:16px">Impresso em ' + new Date().toLocaleDateString('pt-BR') + ' ' + new Date().toLocaleTimeString('pt-BR') + '</div>' +
    '<script>window.onload=function(){window.print()}<\/script>' +
    '</body></html>');
  w.document.close();
  if (typeof timbrarJanela === 'function') timbrarJanela(w);
}

// Nome do copo efetivo de uma ficha num evento (override do evento vence).
// O override guarda o NOME do copo (não mais um id de D.copos).
function _ftCopoNomeEfetivo(ficha, coposOverride) {
  if (coposOverride && coposOverride[ficha.id]) return coposOverride[ficha.id];
  return nomeCopoDaFicha(ficha);
}

// Ficha com os itens já trocados pela bebida/destilado escolhido só pra este
// evento (Folha de Separação → "Bebidas da Ficha Técnica") — o impresso pros
// bartenders precisa mostrar a marca certa, não a padrão da ficha.
function _ftFichaComBebidasEfetivas(ficha, bebidasOverride) {
  if (!bebidasOverride || !Object.keys(bebidasOverride).length) return ficha;
  var norm = (typeof _sepNormNome === 'function') ? _sepNormNome : function(s) { return (s || '').trim().toUpperCase(); };
  var itensNovos = (ficha.itens || []).map(function(it) {
    var novoNome = bebidasOverride[ficha.id + '|' + norm(it.nome)];
    return novoNome ? Object.assign({}, it, { nome: novoNome }) : it;
  });
  return Object.assign({}, ficha, { itens: itensNovos });
}

// Gera a Ficha Técnica de uma Folha de Separação (todos os coquetéis dela).
function imprimirFichaTecnica(sepId) {
  var s = (D.separacoes || []).find(function(x) { return x.id === sepId; });
  if (!s) return;
  var ids = s.coqueteisIds || [];
  var fichas = (ids.map(function(id) { return (D.fichas || []).find(function(f) { return f.id === id; }); })
    .filter(Boolean))
    .map(function(f) { return _ftFichaComBebidasEfetivas(f, s.bebidasOverride); });
  if (!fichas.length) { alert('Esta folha não tem coquetéis marcados — abra a folha e marque os coquetéis do evento.'); return; }

  var w = window.open('', '_blank'); // síncrono: evita bloqueio de pop-up
  var override = s.coposOverride || {};
  var nomes = fichas.map(function(f) { return _ftCopoNomeEfetivo(f, override); });
  var buscas = nomes.map(function(n) { return _ftFotoCopoPorNome(n); });

  Promise.all(buscas).then(function(fotos) {
    var cards = fichas.map(function(f, i) {
      return _ftCardHtml(f, nomes[i], fotos[i]);
    }).join('');
    var dataFmt = s.data ? s.data.split('-').reverse().join('/') : '';
    _ftEscreverDocumento(w,
      'EVENTO: ' + (s.evento || s.cliente || '—'),
      [dataFmt, s.local || '', (s.hrInicio ? s.hrInicio + '–' + (s.hrFim || '') : '')].filter(Boolean).join(' · '),
      cards,
      'Ficha Técnica — ' + (s.evento || '')
    );
  });
}

// Ficha Técnica de um coquetel avulso (aba Fichas).
function imprimirFichaTecnicaCoquetel(fichaId) {
  var f = (D.fichas || []).find(function(x) { return x.id === fichaId; });
  if (!f) return;
  var w = window.open('', '_blank');
  var nome = nomeCopoDaFicha(f);
  _ftFotoCopoPorNome(nome).then(function(foto) {
    _ftEscreverDocumento(w, '', '', _ftCardHtml(f, nome, foto), 'Ficha Técnica — ' + f.nome);
  });
}
