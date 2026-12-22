// ─── GRÁFICOS DO DASHBOARD (2026-12-22) ───────────────────────────────────────
// SVG feito à mão, sem biblioteca. Três formas: colunas agrupadas, linhas e
// barras horizontais. Toda figura tem dica ao passar o mouse/foco e um botão
// "Ver tabela" (o mesmo número sem depender da cor nem do mouse).
// Cores vêm das variáveis --viz-* do style.css (claro e escuro validados para
// daltonismo). Texto sempre nas cores de texto, nunca na cor da série.

var _dgSeq = 0;
var _dgFigs = {}; // id → { tipo, cfg } pra redesenhar ao trocar tamanho/tema

function _dgEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }

// Eixo "redondo": 0 / 50 mil / 100 mil…
function _dgTicks(max) {
  if (!(max > 0)) return [0, 1];
  const bruto = max / 4;
  const pot = Math.pow(10, Math.floor(Math.log10(bruto)));
  const passo = [1, 2, 2.5, 5, 10].map(m => m * pot).find(p => p >= bruto) || pot * 10;
  const out = [];
  for (let v = 0; v <= max + passo * 0.001; v += passo) out.push(v);
  if (out[out.length - 1] < max) out.push(out[out.length - 1] + passo);
  return out;
}
function _dgCompacto(v, dinheiro) {
  const a = Math.abs(v);
  let t;
  if (a >= 1e6) t = (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi';
  else if (a >= 1e4) t = Math.round(v / 1e3).toLocaleString('pt-BR') + ' mil';
  else t = Math.round(v).toLocaleString('pt-BR');
  return dinheiro ? 'R$ ' + t : t;
}
function _dgValor(v, dinheiro) {
  if (v == null) return '—';
  return dinheiro ? 'R$ ' + Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) : Number(v).toLocaleString('pt-BR');
}

// Coluna com 4px arredondado só na ponta (base reta)
function _dgColuna(x, y, w, h) {
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
function _dgBarraH(x, y, w, h) {
  if (w <= 0) return '';
  const r = Math.min(4, h / 2, w);
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
}

// Moldura comum: título, legenda, botão Ver tabela, área do SVG, dica e tabela
function _dgMoldura(id, titulo, sub, series) {
  const leg = series && series.length > 1
    ? `<div class="dg-leg">${series.map(s => `<span class="dg-leg-it"><i class="dg-sw${s.linha ? ' dg-sw-l' : ''}" style="background:${s.cor}"></i>${_dgEsc(s.nome)}</span>`).join('')}</div>`
    : '';
  return `<div class="dg-fig" id="${id}">
    <div class="dg-head">
      <div><div class="dg-tit">${titulo}</div>${sub ? `<div class="dg-sub">${sub}</div>` : ''}</div>
      <button class="dash-link" onclick="_dgAlternarTabela('${id}')">Ver tabela</button>
    </div>
    ${leg}
    <div class="dg-area"></div>
    <div class="dg-tab" style="display:none"></div>
    <div class="dg-tip" role="status"></div>
  </div>`;
}
function _dgAlternarTabela(id) {
  const fig = document.getElementById(id);
  if (!fig) return;
  const tab = fig.querySelector('.dg-tab'), area = fig.querySelector('.dg-area'), btn = fig.querySelector('.dg-head .dash-link');
  const abrir = tab.style.display === 'none';
  tab.style.display = abrir ? '' : 'none';
  area.style.display = abrir ? 'none' : '';
  btn.textContent = abrir ? 'Ver gráfico' : 'Ver tabela';
}
function _dgTabela(fig, cab, linhas) {
  fig.querySelector('.dg-tab').innerHTML = `<table class="dg-tabela"><thead><tr>${cab.map((c, i) => `<th${i ? ' class="n"' : ''}>${_dgEsc(c)}</th>`).join('')}</tr></thead>
    <tbody>${linhas.map(l => `<tr>${l.map((c, i) => `<td${i ? ' class="n"' : ''}>${_dgEsc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

// Dica: valor em destaque, nome da série em seguida (montada com textContent)
function _dgMostrarDica(fig, titulo, linhas, x, y) {
  const tip = fig.querySelector('.dg-tip');
  tip.textContent = '';
  const t = document.createElement('div'); t.className = 'dg-tip-t'; t.textContent = titulo; tip.appendChild(t);
  linhas.forEach(l => {
    const r = document.createElement('div'); r.className = 'dg-tip-r';
    const k = document.createElement('i'); k.className = 'dg-tip-k'; k.style.background = l.cor || 'transparent';
    const v = document.createElement('b'); v.textContent = l.valor;
    const n = document.createElement('span'); n.textContent = l.nome;
    r.appendChild(k); r.appendChild(v); r.appendChild(n); tip.appendChild(r);
  });
  tip.style.display = 'block';
  const W = fig.clientWidth, tw = tip.offsetWidth;
  tip.style.left = Math.max(4, Math.min(W - tw - 4, x - tw / 2)) + 'px';
  tip.style.top = Math.max(0, y - tip.offsetHeight - 10) + 'px';
}
function _dgEsconderDica(fig) { const t = fig && fig.querySelector('.dg-tip'); if (t) t.style.display = 'none'; }

// ── Colunas agrupadas ────────────────────────────────────────────────────────
// cfg: { cats:[rótulos], series:[{nome,cor,vals:[]}], dinheiro, extraDica(i)→[{nome,valor}] , destaque:i }
function dgColunas(cfg) {
  const id = 'dg' + (++_dgSeq);
  _dgFigs[id] = { tipo: 'col', cfg };
  return _dgMoldura(id, cfg.titulo, cfg.sub, cfg.series);
}
function _dgDesenharColunas(fig, cfg) {
  const area = fig.querySelector('.dg-area');
  const W = Math.max(280, area.clientWidth || 600), H = cfg.altura || 220;
  const m = { t: 12, r: 8, b: 26, l: 58 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const nS = cfg.series.length, nC = cfg.cats.length;
  const max = Math.max(0, ...cfg.series.flatMap(s => s.vals.map(v => v || 0)));
  const ticks = _dgTicks(max), top = ticks[ticks.length - 1] || 1;
  const banda = pw / nC;
  const bw = Math.max(3, Math.min(24, (banda * 0.72 - (nS - 1) * 2) / nS));
  const grupo = nS * bw + (nS - 1) * 2;
  const y = v => m.t + ph - (v / top) * ph;
  let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${_dgEsc(cfg.titulo)}">`;
  ticks.forEach(t => {
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}" class="dg-grid"/>`;
    s += `<text x="${m.l - 8}" y="${y(t) + 3.5}" class="dg-eixo" text-anchor="end">${_dgCompacto(t, cfg.dinheiro)}</text>`;
  });
  cfg.cats.forEach((c, i) => {
    const x0 = m.l + i * banda + (banda - grupo) / 2;
    cfg.series.forEach((se, k) => {
      const v = se.vals[i] || 0;
      s += `<path d="${_dgColuna(x0 + k * (bw + 2), y(v), bw, m.t + ph - y(v))}" fill="${se.cor}" class="dg-mark"/>`;
    });
    s += `<text x="${m.l + i * banda + banda / 2}" y="${H - 8}" class="dg-eixo${cfg.destaque === i ? ' dg-eixo-on' : ''}" text-anchor="middle">${_dgEsc(c)}</text>`;
    // Alvo de toque/foco = a banda inteira (maior que a coluna)
    s += `<rect x="${m.l + i * banda}" y="${m.t}" width="${banda}" height="${ph}" fill="transparent" class="dg-hit" data-i="${i}" tabindex="0"/>`;
  });
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${m.t + ph}" y2="${m.t + ph}" class="dg-base"/></svg>`;
  area.innerHTML = s;
  const dica = (el) => {
    const i = +el.getAttribute('data-i');
    const linhas = cfg.series.map(se => ({ cor: se.cor, nome: se.nome, valor: _dgValor(se.vals[i], cfg.dinheiro) }))
      .concat(cfg.extraDica ? cfg.extraDica(i) : []);
    const r = el.getBoundingClientRect(), f = fig.getBoundingClientRect();
    fig.querySelectorAll('.dg-hit').forEach(h => h.classList.toggle('on', h === el));
    _dgMostrarDica(fig, cfg.catsLongas ? cfg.catsLongas[i] : cfg.cats[i], linhas, r.left - f.left + r.width / 2, r.top - f.top + 8);
  };
  area.querySelectorAll('.dg-hit').forEach(h => {
    h.addEventListener('pointerenter', () => dica(h));
    h.addEventListener('focus', () => dica(h));
    h.addEventListener('pointerleave', () => { h.classList.remove('on'); _dgEsconderDica(fig); });
    h.addEventListener('blur', () => { h.classList.remove('on'); _dgEsconderDica(fig); });
  });
  _dgTabela(fig, [''].concat(cfg.series.map(se => se.nome)).concat(cfg.extraCab || []),
    cfg.cats.map((c, i) => [cfg.catsLongas ? cfg.catsLongas[i] : c].concat(cfg.series.map(se => _dgValor(se.vals[i], cfg.dinheiro)))
      .concat(cfg.extraDica ? cfg.extraDica(i).map(e => e.valor) : [])));
}

// ── Linhas ───────────────────────────────────────────────────────────────────
// cfg: { cats, series:[{nome,cor,vals}], ate: índice até onde a série 0 vai }
function dgLinhas(cfg) {
  const id = 'dg' + (++_dgSeq);
  _dgFigs[id] = { tipo: 'lin', cfg };
  return _dgMoldura(id, cfg.titulo, cfg.sub, cfg.series.map(s => ({ ...s, linha: true })));
}
function _dgDesenharLinhas(fig, cfg) {
  const area = fig.querySelector('.dg-area');
  const W = Math.max(280, area.clientWidth || 600), H = cfg.altura || 220;
  const m = { t: 14, r: 34, b: 26, l: 40 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const nC = cfg.cats.length;
  const max = Math.max(0, ...cfg.series.flatMap(s => s.vals.filter(v => v != null)));
  const ticks = _dgTicks(max), top = ticks[ticks.length - 1] || 1;
  const x = i => m.l + (nC === 1 ? pw / 2 : i * pw / (nC - 1));
  const y = v => m.t + ph - (v / top) * ph;
  let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${_dgEsc(cfg.titulo)}">`;
  ticks.forEach(t => {
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}" class="dg-grid"/>`;
    s += `<text x="${m.l - 8}" y="${y(t) + 3.5}" class="dg-eixo" text-anchor="end">${_dgCompacto(t)}</text>`;
  });
  cfg.cats.forEach((c, i) => { s += `<text x="${x(i)}" y="${H - 8}" class="dg-eixo" text-anchor="middle">${_dgEsc(c)}</text>`; });
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${m.t + ph}" y2="${m.t + ph}" class="dg-base"/>`;
  s += `<line class="dg-cross" x1="0" x2="0" y1="${m.t}" y2="${m.t + ph}" style="display:none"/>`;
  // Série de trás primeiro (ano anterior), a principal por cima
  cfg.series.slice().reverse().forEach(se => {
    const pts = se.vals.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean);
    if (!pts.length) return;
    s += `<path d="M${pts.map(p => p.join(',')).join('L')}" fill="none" stroke="${se.cor}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    const u = pts[pts.length - 1];
    s += `<circle cx="${u[0]}" cy="${u[1]}" r="4" fill="${se.cor}" class="dg-dot"/>`;
  });
  s += `<g class="dg-dots-hover"></g>`;
  s += `<rect x="${m.l - 10}" y="${m.t}" width="${pw + 20}" height="${ph}" fill="transparent" class="dg-hitarea" tabindex="0"/></svg>`;
  area.innerHTML = s;
  const svg = area.querySelector('svg'), cross = svg.querySelector('.dg-cross'), g = svg.querySelector('.dg-dots-hover');
  const mostrar = i => {
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.style.display = '';
    g.innerHTML = cfg.series.map(se => se.vals[i] == null ? '' : `<circle cx="${x(i)}" cy="${y(se.vals[i])}" r="4" fill="${se.cor}" class="dg-dot"/>`).join('');
    const f = fig.getBoundingClientRect(), r = svg.getBoundingClientRect();
    _dgMostrarDica(fig, cfg.catsLongas ? cfg.catsLongas[i] : cfg.cats[i],
      cfg.series.map(se => ({ cor: se.cor, nome: se.nome, valor: _dgValor(se.vals[i]) })), r.left - f.left + x(i), r.top - f.top + m.t + 6);
  };
  const hit = svg.querySelector('.dg-hitarea');
  let foco = nC - 1;
  hit.addEventListener('pointermove', ev => {
    const r = svg.getBoundingClientRect();
    const px = (ev.clientX - r.left) * (W / r.width);
    foco = Math.max(0, Math.min(nC - 1, Math.round((px - m.l) / (pw / Math.max(1, nC - 1)))));
    mostrar(foco);
  });
  hit.addEventListener('focus', () => mostrar(foco));
  hit.addEventListener('keydown', ev => {
    if (ev.key === 'ArrowLeft') { foco = Math.max(0, foco - 1); mostrar(foco); ev.preventDefault(); }
    if (ev.key === 'ArrowRight') { foco = Math.min(nC - 1, foco + 1); mostrar(foco); ev.preventDefault(); }
  });
  const sair = () => { cross.style.display = 'none'; g.innerHTML = ''; _dgEsconderDica(fig); };
  hit.addEventListener('pointerleave', sair);
  hit.addEventListener('blur', sair);
  _dgTabela(fig, [''].concat(cfg.series.map(se => se.nome)),
    cfg.cats.map((c, i) => [cfg.catsLongas ? cfg.catsLongas[i] : c].concat(cfg.series.map(se => _dgValor(se.vals[i])))));
}

// ── Barras horizontais (uma série) ───────────────────────────────────────────
// cfg: { itens:[{nome, valor, dica:[{nome,valor}]}], cor, dinheiro }
function dgBarras(cfg) {
  const id = 'dg' + (++_dgSeq);
  _dgFigs[id] = { tipo: 'bar', cfg };
  return _dgMoldura(id, cfg.titulo, cfg.sub, null);
}
function _dgDesenharBarras(fig, cfg) {
  const area = fig.querySelector('.dg-area');
  const W = Math.max(280, area.clientWidth || 500);
  const linhaH = 34, bh = 18;
  const H = cfg.itens.length * linhaH + 6;
  const lw = Math.min(170, Math.round(W * 0.36)), vw = 92;
  const pw = W - lw - vw;
  const max = Math.max(1, ...cfg.itens.map(i => i.valor || 0));
  let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${_dgEsc(cfg.titulo)}">`;
  cfg.itens.forEach((it, k) => {
    const y0 = k * linhaH + 4, w = Math.max(it.valor > 0 ? 2 : 0, (it.valor || 0) / max * pw);
    s += `<text x="${lw - 10}" y="${y0 + bh / 2 + 4}" class="dg-rot" text-anchor="end">${_dgEsc(it.nome.length > 24 ? it.nome.slice(0, 23) + '…' : it.nome)}</text>`;
    s += `<path d="${_dgBarraH(lw, y0, w, bh)}" fill="${it.cor || cfg.cor}" class="dg-mark"/>`;
    s += `<text x="${lw + w + 6}" y="${y0 + bh / 2 + 4}" class="dg-val">${_dgCompacto(it.valor || 0, cfg.dinheiro)}</text>`;
    s += `<rect x="0" y="${y0 - 6}" width="${W}" height="${linhaH}" fill="transparent" class="dg-hit" data-i="${k}" tabindex="0"/>`;
  });
  s += `<line x1="${lw}" x2="${lw}" y1="0" y2="${H}" class="dg-base"/></svg>`;
  area.innerHTML = s;
  const dica = el => {
    const it = cfg.itens[+el.getAttribute('data-i')];
    const r = el.getBoundingClientRect(), f = fig.getBoundingClientRect();
    fig.querySelectorAll('.dg-hit').forEach(h => h.classList.toggle('on', h === el));
    _dgMostrarDica(fig, it.nome, [{ cor: it.cor || cfg.cor, nome: cfg.nomeValor || '', valor: _dgValor(it.valor, cfg.dinheiro) }].concat(it.dica || []),
      lw + (r.width - lw) / 2 + (r.left - f.left), r.top - f.top + 6);
  };
  area.querySelectorAll('.dg-hit').forEach(h => {
    h.addEventListener('pointerenter', () => dica(h));
    h.addEventListener('focus', () => dica(h));
    h.addEventListener('pointerleave', () => { h.classList.remove('on'); _dgEsconderDica(fig); });
    h.addEventListener('blur', () => { h.classList.remove('on'); _dgEsconderDica(fig); });
  });
  _dgTabela(fig, ['', cfg.nomeValor || 'Valor'].concat((cfg.itens[0] && cfg.itens[0].dica || []).map(d => d.nome)),
    cfg.itens.map(it => [it.nome, _dgValor(it.valor, cfg.dinheiro)].concat((it.dica || []).map(d => d.valor))));
}

// Desenha todas as figuras já colocadas na página (chamar depois do innerHTML)
function dgDesenharTudo() {
  Object.keys(_dgFigs).forEach(id => {
    const fig = document.getElementById(id);
    if (!fig) { delete _dgFigs[id]; return; }
    const { tipo, cfg } = _dgFigs[id];
    if (tipo === 'col') _dgDesenharColunas(fig, cfg);
    else if (tipo === 'lin') _dgDesenharLinhas(fig, cfg);
    else _dgDesenharBarras(fig, cfg);
  });
}
var _dgResizeT = null;
window.addEventListener('resize', () => {
  clearTimeout(_dgResizeT);
  _dgResizeT = setTimeout(() => { if (document.getElementById('page-fechamento')?.classList.contains('active')) dgDesenharTudo(); }, 150);
});
