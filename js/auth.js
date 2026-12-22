// ─── LOGIN / AUTENTICAÇÃO ─────────────────────────────────────────────────────
// D.senhas: { hash → 'perfil' } (legado) ou { hash → { p:'perfil', n:'nome do usuário', mfa:'BASE32' } }
// ══════════════════════════════════════════════════════════════════════════════

var ACESSO = {
  admin:       ['estoque','contratos','produtos','regras','producao','separacao','agenda','financeiro','analise','equipe','orcamento','refconsumo','seguranca'],
  financeiro:  ['estoque','contratos','produtos','producao','separacao','agenda','financeiro','equipe','orcamento','refconsumo'],
  operacional: ['contratos','producao','separacao','agenda']
};

var perfilAtual = null;
var senhaHashAtual = null; // hash da senha usada no login — diz QUEM está logado (nome em D.senhas[hash].n)

// ── SHA-256 ───────────────────────────────────────────────────────────────────
async function hashSenha(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
}

// ── Brute-force ───────────────────────────────────────────────────────────────
const _BF = { tentativas: 0, bloqueadoAte: 0 };
const _BF_ATRASOS = [30, 120, 600]; // 30s → 2min → 10min

function _bfSegundos() {
  return Date.now() < _BF.bloqueadoAte ? Math.ceil((_BF.bloqueadoAte - Date.now()) / 1000) : 0;
}

function _bfFalha() {
  _BF.tentativas++;
  if (_BF.tentativas >= 3) {
    const idx = Math.min(_BF.tentativas - 3, _BF_ATRASOS.length - 1);
    _BF.bloqueadoAte = Date.now() + _BF_ATRASOS[idx] * 1000;
  }
}

function _bfReset() {
  _BF.tentativas = 0;
  _BF.bloqueadoAte = 0;
}

// ── TOTP RFC 6238 ─────────────────────────────────────────────────────────────
function _base32Decode(str) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  str = str.replace(/=+$/, '').toUpperCase().replace(/\s/g, '');
  let bits = 0, val = 0;
  const out = [];
  for (const c of str) {
    const i = chars.indexOf(c);
    if (i < 0) continue;
    val = (val << 5) | i;
    bits += 5;
    if (bits >= 8) { out.push((val >> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}

async function _totpCodigo(secret, janela) {
  const key = await crypto.subtle.importKey(
    'raw', _base32Decode(secret),
    { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']
  );
  const buf = new ArrayBuffer(8);
  new DataView(buf).setBigUint64(0, BigInt(janela), false);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf));
  const off = h[19] & 0x0f;
  const n = (((h[off]&0x7f)<<24)|((h[off+1]&0xff)<<16)|((h[off+2]&0xff)<<8)|(h[off+3]&0xff)) % 1_000_000;
  return n.toString().padStart(6, '0');
}

async function _totpVerificar(secret, codigo) {
  const janela = Math.floor(Date.now() / 30000);
  for (const w of [janela - 1, janela, janela + 1]) {
    if (await _totpCodigo(secret, w) === String(codigo).padStart(6, '0')) return true;
  }
  return false;
}

function _totpGerarSecret() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const rand = crypto.getRandomValues(new Uint8Array(20));
  return Array.from(rand, b => chars[b % 32]).join('');
}

// ── Sessão e inatividade ──────────────────────────────────────────────────────
const _SESSAO_AVISO_MS   = 25 * 60 * 1000; // 25 min
const _SESSAO_TIMEOUT_MS = 30 * 60 * 1000; // 30 min
let _timerAviso = null, _timerTimeout = null;

function _resetarSessao() {
  clearTimeout(_timerAviso);
  clearTimeout(_timerTimeout);
  if (!perfilAtual) return;
  _timerAviso   = setTimeout(_mostrarAvisoSessao, _SESSAO_AVISO_MS);
  _timerTimeout = setTimeout(_expirarSessao,      _SESSAO_TIMEOUT_MS);
}

function _mostrarAvisoSessao() {
  const el = document.getElementById('sessao-aviso');
  if (el) el.style.display = 'flex';
}

function _expirarSessao() {
  const el = document.getElementById('sessao-aviso');
  if (el) el.style.display = 'none';
  fazerLogout('Sessão encerrada por inatividade.');
  document.getElementById('login-erro').textContent = 'Sessão encerrada por inatividade.';
}

function _iniciarMonitorAtividade() {
  ['mousemove', 'keydown', 'click', 'touchstart'].forEach(ev =>
    document.addEventListener(ev, () => {
      const av = document.getElementById('sessao-aviso');
      if (av && av.style.display !== 'none') av.style.display = 'none';
      if (perfilAtual) _resetarSessao();
    }, { passive: true })
  );
}

// ── Login ─────────────────────────────────────────────────────────────────────
let _mfaPendente = null; // { perfil, secret }

async function tentarLogin() {
  const bloq = _bfSegundos();
  if (bloq > 0) {
    document.getElementById('login-erro').textContent = `Muitas tentativas. Aguarde ${bloq}s`;
    return;
  }
  const s = document.getElementById('login-senha').value.trim();
  if (!s) return;

  // Desde 11/2026 a senha é conferida pelo Firebase (conta de verdade, ver
  // _fbEntrar no index.html) e só DEPOIS os dados são carregados — antes
  // tudo era lido ao abrir a página, sem senha.
  const erroEl = document.getElementById('login-erro');
  if (window._loginEmAndamento) return;
  if (window._dadosCarregados) { // já entrou nesta página (não deveria) — recarrega limpo
    location.reload();
    return;
  }
  if (typeof window._fbEntrar !== 'function') { erroEl.textContent = 'Carregando, aguarde...'; return; }
  window._loginEmAndamento = true;
  erroEl.style.color = 'var(--text3)';
  erroEl.textContent = 'Entrando...';
  let r;
  try {
    r = await window._fbEntrar(s);
  } catch (e) {
    console.error('Erro no login:', e);
    window._loginEmAndamento = false;
    erroEl.style.color = '';
    erroEl.textContent = 'Erro ao conectar. Verifique a internet e tente de novo.';
    return;
  }
  if (!r.ok) {
    window._loginEmAndamento = false;
    erroEl.style.color = '';
    if (r.motivo === 'sem-acesso') { erroEl.textContent = 'Senha sem acesso liberado. Fale com a administradora.'; return; }
    if (r.motivo === 'muitas') { erroEl.textContent = 'Muitas tentativas. Aguarde alguns minutos.'; return; }
    _bfFalha();
    const t = _bfSegundos();
    erroEl.textContent = t > 0 ? `Senha incorreta. Aguarde ${t}s` : `Senha incorreta`;
    return;
  }

  erroEl.textContent = 'Carregando dados...';
  try { await window._fbCarregar(); } catch (e) { console.error(e); }
  window._loginEmAndamento = false;
  erroEl.style.color = '';
  if (window._erroCarregamento || !window._senhasCarregadas) {
    erroEl.textContent = 'Não consegui carregar os dados. Recarregue a página.';
    return;
  }
  erroEl.textContent = '';
  window._senhaCurta = s.length < 8;

  const hash = r.hash;
  const entry = (D.senhas || {})[hash];
  const perfil     = r.perfil;
  const mfaSecret  = (entry && typeof entry === 'object') ? (entry.mfa || null) : null;

  if (mfaSecret) {
    _mfaPendente = { perfil, secret: mfaSecret, hash };
    document.getElementById('login-step-senha').style.display = 'none';
    document.getElementById('login-step-mfa').style.display  = '';
    document.getElementById('login-mfa-input').value = '';
    document.getElementById('login-mfa-input').focus();
    document.getElementById('login-erro').textContent = '';
    return;
  }
  _posLogin(perfil, hash);
}

async function tentarLoginMFA() {
  if (!_mfaPendente) return;
  const codigo = document.getElementById('login-mfa-input').value.trim();
  if (!/^\d{6}$/.test(codigo)) {
    document.getElementById('login-mfa-erro').textContent = 'Código de 6 dígitos inválido';
    return;
  }
  const ok = await _totpVerificar(_mfaPendente.secret, codigo);
  if (!ok) {
    _bfFalha();
    document.getElementById('login-mfa-erro').textContent = 'Código incorreto';
    return;
  }
  const perfil = _mfaPendente.perfil;
  const hashLogin = _mfaPendente.hash;
  _mfaPendente = null;
  _posLogin(perfil, hashLogin);
}

function cancelarMFA() {
  _mfaPendente = null;
  document.getElementById('login-step-senha').style.display = '';
  document.getElementById('login-step-mfa').style.display  = 'none';
  document.getElementById('login-senha').value = '';
  document.getElementById('login-erro').textContent = '';
  document.getElementById('login-mfa-erro').textContent = '';
}

function _concluirLogin(perfil, hash) {
  _bfReset();
  perfilAtual = perfil;
  senhaHashAtual = hash || null;
  document.getElementById('login-overlay').style.display = 'none';
  document.getElementById('login-step-senha').style.display = '';
  document.getElementById('login-step-mfa').style.display  = 'none';
  document.getElementById('login-step-troca').style.display = 'none';
  aplicarPerfil(perfil);
  _resetarSessao();
  go('fechamento');
  if (window._senhaCurta && typeof alert2 === 'function') {
    setTimeout(() => alert2('Sua senha é curta (menos de 8 caracteres). Troque por uma mais forte em Segurança.', 'error'), 800);
  }
}

// ── Master (2026-12-22) ───────────────────────────────────────────────────────
// A senha marcada como Master (campo m:true em D.senhas, marcado na Segurança)
// vê o sistema inteiro. Qualquer outra senha vê a versão enxuta: os itens do
// menu com data-master="1" somem e go() não abre essas telas.
// Enquanto nenhuma senha estiver marcada, todo mundo vê como antes.
// Não é trava de segurança do banco (admin continua gravando tudo) — é para
// tirar do caminho de quem não precisa as telas de configuração e de números
// da empresa.
function _temMaster() {
  return Object.values(D.senhas || {}).some(e => e && typeof e === 'object' && e.m);
}
function ehMaster() {
  if (!_temMaster()) return true;
  const e = senhaHashAtual ? (D.senhas || {})[senhaHashAtual] : null;
  return !!(e && typeof e === 'object' && e.m);
}

// ── Perfil e menus ────────────────────────────────────────────────────────────
function aplicarPerfil(p) {
  const ac = ACESSO[p] || [];
  const master = ehMaster();
  document.querySelectorAll('[data-modulo]').forEach(el => {
    const m = el.getAttribute('data-modulo');
    const pode = (m === 'estoque' ? ac.includes('estoque') : ac.includes(m))
      && (master || el.getAttribute('data-master') !== '1');
    el.style.display = pode ? '' : 'none';
  });
  document.querySelectorAll('.nav-group').forEach(g => {
    const vis = [...g.querySelectorAll('.nav-item')].some(i => i.style.display !== 'none');
    g.style.display = vis ? '' : 'none';
  });
  const kpiBox = document.getElementById('kpi-box');
  if (kpiBox) {
    kpiBox.style.display = p === 'admin' ? '' : 'none';
    if (p === 'admin') setTimeout(rKpiFaturamento, 300);
  }
  const labels = { admin: 'Administrador', financeiro: 'Financeiro', operacional: 'Operacional' };
  const el = document.getElementById('perfil-label');
  const nome = nomeUsuarioDaSenha(senhaHashAtual);
  if (el) el.textContent = (nome ? nome + ' · ' : '') + (labels[p] || p);
}

// Nome do usuário gravado junto da senha (Segurança → Senhas cadastradas)
function nomeUsuarioDaSenha(hash) {
  const entry = hash ? (D.senhas || {})[hash] : null;
  return (entry && typeof entry === 'object' && entry.n) ? entry.n : '';
}

// ── Logout ────────────────────────────────────────────────────────────────────
// Sair = desconectar do banco e recarregar a página (a memória com os dados
// é apagada; o próximo login começa do zero).
function fazerLogout(msg) {
  clearTimeout(_timerAviso);
  clearTimeout(_timerTimeout);
  if (window._dadosCarregados) {
    try { if (msg) sessionStorage.setItem('loginMsg', msg); } catch (_) {}
    document.body.style.visibility = 'hidden';
    Promise.resolve(window._fbSair && window._fbSair()).finally(() => location.reload());
    return;
  }
  sessionStorage.removeItem('perfil');
  perfilAtual = null;
  senhaHashAtual = null;
  _mfaPendente = null;
  window._contratosInited = false;
  document.getElementById('login-senha').value = '';
  document.getElementById('login-senha').type = 'password';
  const btnVer = document.getElementById('login-senha-ver');
  if (btnVer) btnVer.textContent = 'Mostrar';
  document.getElementById('login-erro').textContent = '';
  document.getElementById('login-overlay').style.display = 'flex';
}

// ── Guard de acesso ───────────────────────────────────────────────────────────
function verificarAcesso(modulo) {
  if (!perfilAtual) {
    document.getElementById('login-overlay').style.display = 'flex';
    return false;
  }
  return !modulo || (ACESSO[perfilAtual] || []).includes(modulo);
}

// ── Política de senhas ────────────────────────────────────────────────────────
function validarPoliticaSenha(senha) {
  const erros = [];
  if (senha.length < 8)               erros.push('Mínimo 8 caracteres');
  if (!/[A-Z]/.test(senha))           erros.push('Pelo menos 1 letra maiúscula');
  if (!/[a-z]/.test(senha))           erros.push('Pelo menos 1 letra minúscula');
  if (!/[0-9]/.test(senha))           erros.push('Pelo menos 1 número');
  return erros;
}

// ══════════════════════════════════════════════════════════════════════════════

// Mensagem deixada pelo logout (a página recarrega ao sair)
document.addEventListener('DOMContentLoaded', function() {
  try {
    const m = sessionStorage.getItem('loginMsg');
    if (m) {
      sessionStorage.removeItem('loginMsg');
      const el = document.getElementById('login-erro');
      if (el) el.textContent = m;
    }
  } catch (_) {}
});

// ── Troca obrigatória de senha no login ───────────────────────────────────────
// Pedido dela (11/2026): todo mundo troca a senha no próximo login (as senhas
// antigas ficaram expostas enquanto o banco estava aberto), e quem for
// cadastrado — ou tiver a senha trocada pela administradora — troca no
// primeiro acesso. Entrada em D.senhas: t = quando a própria pessoa trocou;
// trocar = true quando outra pessoa definiu a senha.
let _trocaPendente = null; // { perfil, hash }

function _precisaTrocarSenha(hash) {
  const e = (D.senhas || {})[hash];
  if (!e) return false;
  if (typeof e === 'string') return true;
  return !!e.trocar || !e.t;
}

function _posLogin(perfil, hash) {
  if (!_precisaTrocarSenha(hash)) { _concluirLogin(perfil, hash); return; }
  _trocaPendente = { perfil, hash };
  document.getElementById('login-step-senha').style.display = 'none';
  document.getElementById('login-step-mfa').style.display  = 'none';
  document.getElementById('login-step-troca').style.display = '';
  ['login-troca-nova', 'login-troca-conf'].forEach(id => { document.getElementById(id).value = ''; });
  document.getElementById('login-troca-erro').textContent = '';
  document.getElementById('login-troca-nova').focus();
}

function _trocaObrigValidar() {
  const v = document.getElementById('login-troca-nova').value;
  const req = document.getElementById('login-troca-req');
  if (!v) { req.style.color = ''; req.textContent = 'Mínimo 8 caracteres, com letra maiúscula, minúscula e número'; return; }
  const erros = validarPoliticaSenha(v);
  req.style.color = erros.length ? '' : 'var(--green)';
  req.textContent = erros.length ? erros.join(' · ') : 'Senha válida';
}

async function confirmarTrocaObrigatoria() {
  if (!_trocaPendente) return;
  const erroEl = document.getElementById('login-troca-erro');
  const btn = document.getElementById('login-troca-btn');
  if (btn.disabled) return;
  const nova = document.getElementById('login-troca-nova').value;
  const conf = document.getElementById('login-troca-conf').value;
  const erros = validarPoliticaSenha(nova);
  if (erros.length) { erroEl.textContent = erros[0]; return; }
  if (nova !== conf) { erroEl.textContent = 'As duas senhas não são iguais'; return; }
  const hashAntigo = _trocaPendente.hash;
  const hashNovo = await hashSenha(nova);
  if (hashNovo === hashAntigo) { erroEl.textContent = 'A senha nova precisa ser diferente da atual'; return; }
  if ((D.senhas || {})[hashNovo]) { erroEl.textContent = 'Esta senha já está em uso — escolha outra'; return; }

  const e = D.senhas[hashAntigo];
  const base = typeof e === 'string' ? { p: e } : Object.assign({}, e);
  const entrada = { p: base.p };
  if (base.n) entrada.n = base.n;
  if (base.mfa) entrada.mfa = base.mfa;
  if (base.m) entrada.m = true;
  entrada.t = new Date().toISOString();

  btn.disabled = true;
  btn.textContent = 'Salvando...';
  erroEl.textContent = '';
  try {
    await window._acessoTrocarPropria(nova, hashAntigo, entrada);
  } catch (err) {
    console.error('Troca obrigatória de senha:', err);
    erroEl.textContent = 'Não consegui salvar a senha nova (' + ((err && (err.code || err.message)) || err) + '). Tente de novo.';
    btn.disabled = false;
    btn.textContent = 'Salvar e entrar';
    return;
  }
  D.senhas[hashNovo] = entrada;
  delete D.senhas[hashAntigo];
  window._senhaCurta = false;
  const perfil = _trocaPendente.perfil;
  _trocaPendente = null;
  btn.disabled = false;
  btn.textContent = 'Salvar e entrar';
  _concluirLogin(perfil, hashNovo);
  if (typeof alert2 === 'function') alert2('Senha nova salva', 'success');
}
