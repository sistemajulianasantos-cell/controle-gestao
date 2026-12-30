// ─── DASHBOARD (2026-12-22) ───────────────────────────────────────────────────
// Master (ehMaster em auth.js): painel de análise para decidir — números do
// ano com comparação ao ano anterior, projeção, gráficos (js/dashGraficos.js)
// e, à direita, calendário + o que pede atenção hoje.
// Demais senhas: só a parte do dia a dia que o acesso delas permite.
//
// Regras dos números (as mesmas das outras telas):
// - Faturamento = contratos não cancelados pela DATA DO EVENTO, valor lido de
//   "opcao" como em Contratos/Análise (valorNum se opcao vier vazio).
// - Ano anterior: mês com Histórico preenchido na Análise (D.historico) usa o
//   histórico; senão, os contratos do sistema.
// - Recebido/Despesas = regime de caixa (data do pagamento), como no
//   Fechamento Mensal.
// - Conversão = solicitações do ano (mês tirado do Nº MMAA-XXX) aprovadas.

var _dashAno = null;

function _dashPode(m) {
  return typeof ACESSO === 'undefined' || !perfilAtual || (ACESSO[perfilAtual] || []).includes(m);
}
function _dashEsc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
function _dashSomaDias(iso, n) {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}
const _DASH_SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const _DASH_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const _DASH_MES_L = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function _dashDiasAte(iso, hoje) {
  return Math.round((new Date(iso + 'T12:00:00') - new Date(hoje + 'T12:00:00')) / 86400000);
}
function _dashQuando(iso, hoje) {
  const n = _dashDiasAte(iso, hoje);
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanhã';
  if (n < 0) return 'há ' + (-n) + ' dia' + (n === -1 ? '' : 's');
  return 'em ' + n + ' dias';
}
const _dashVazio = t => `<div class="dash-vazio">${t}</div>`;
function _dashRS(v) { return 'R$ ' + Math.round(v || 0).toLocaleString('pt-BR'); }
function _dashRSc(v) { // compacto para os blocos grandes
  const a = Math.abs(v || 0);
  if (a >= 1e6) return 'R$ ' + (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi';
  if (a >= 1e4) return 'R$ ' + (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' mil';
  return _dashRS(v);
}

// ── Dados ─────────────────────────────────────────────────────────────────────
function _dashValorContrato(c) {
  const v = parseFloat((c.opcao || '0').toString().replace(/[^\d,]/g, '').replace(',', '.')) || 0;
  return v || Number(c.valorNum) || 0;
}
function _dashContratos() {
  return (D.contratos || []).filter(c => c && c.status !== 'cancelado' && /^\d{4}-\d{2}-\d{2}/.test(c.data || ''));
}
// Totais por mês de um ano, a partir dos contratos do sistema
function _dashPorMes(ano, lista) {
  const fat = Array(12).fill(0), pax = Array(12).fill(0), ev = Array(12).fill(0);
  lista.forEach(c => {
    if (c.data.slice(0, 4) !== String(ano)) return;
    const i = parseInt(c.data.slice(5, 7), 10) - 1;
    fat[i] += _dashValorContrato(c); pax[i] += parseInt(c.convidados, 10) || 0; ev[i]++;
  });
  return { fat, pax, ev };
}
// Ano anterior: histórico digitado na Análise vale onde existir
function _dashAnoAnterior(ano, lista) {
  const s = _dashPorMes(ano, lista);
  const h = D.historico || {};
  let usouHist = false;
  for (let i = 0; i < 12; i++) {
    const k = ano + '-' + String(i + 1).padStart(2, '0');
    const hf = parseFloat((h[k] || {}).fat) || 0, hp = parseInt((h[k] || {}).pax, 10) || 0;
    if (hf > 0) { s.fat[i] = hf; usouHist = true; if (hp > 0) s.pax[i] = hp; }
  }
  s.usouHist = usouHist;
  return s;
}
function _dashSoma(arr, ate) { let t = 0; for (let i = 0; i <= ate; i++) t += arr[i] || 0; return t; }
function _dashCaixa(ano) {
  const rec = Array(12).fill(0), desp = Array(12).fill(0);
  (D.financeiro || []).forEach(f => {
    if (f.status !== 'pago' || (f.dataPagamento || '').slice(0, 4) !== String(ano)) return;
    rec[parseInt(f.dataPagamento.slice(5, 7), 10) - 1] += f.valorPago != null ? Number(f.valorPago) || 0 : Number(f.valorNum) || 0;
  });
  (D.despesas || []).forEach(d => {
    if (d.status && d.status !== 'pago') return;
    const dt = d.dataPagamento || d.data || '';
    if (dt.slice(0, 4) !== String(ano)) return;
    desp[parseInt(dt.slice(5, 7), 10) - 1] += Number(d.valor) || 0;
  });
  return { rec, desp };
}
function _dashSolMes(s) {
  const p = typeof _solParseNumero === 'function' ? _solParseNumero(s.numero) : null;
  if (p && p.mes >= 1 && p.mes <= 12) return { ano: 2000 + p.ano, mes: p.mes - 1 };
  const c = s.criadoEm || '';
  return /^\d{4}-\d{2}/.test(c) ? { ano: +c.slice(0, 4), mes: +c.slice(5, 7) - 1 } : null;
}
// Status efetivo (proposta gerada = enviado), mesmo da tela Solicitações
function _dashSolStatus(s) { return typeof _solStatusDe === 'function' ? _solStatusDe(s) : String(s.status || 'PENDENTE').trim().toUpperCase(); }
function _dashFunil(ano, ateMes) {
  const st = _dashSolStatus;
  const r = { total: 0, orcadas: 0, aprovadas: 0, recusadas: 0 };
  (D.solicitacoesOrcamento || []).forEach(s => {
    const m = _dashSolMes(s);
    if (!m || m.ano !== ano || m.mes > ateMes) return;
    r.total++;
    const x = st(s);
    if (x === 'ENVIADO' || x === 'APROVADO' || x === 'RECUSADO') r.orcadas++;
    if (x === 'APROVADO') r.aprovadas++;
    if (x === 'RECUSADO') r.recusadas++;
  });
  return r;
}

// Variação contra o ano anterior: texto com sinal + cor (subir é bom)
function _dashDelta(atual, ant, pontos) {
  if (!(ant > 0)) return '<span class="dash-delta">sem base no ano anterior</span>';
  const d = pontos ? (atual - ant) : (atual / ant - 1) * 100;
  const txt = (d > 0 ? '+' : '') + d.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + (pontos ? ' p.p.' : '%');
  const cls = Math.abs(d) < 0.05 ? '' : d > 0 ? ' dash-delta-up' : ' dash-delta-dn';
  return `<span class="dash-delta${cls}">${txt}</span>`;
}

// Mini colunas dentro do bloco (12 meses, mês em foco no destaque)
function _dashSpark(vals, foco) {
  const max = Math.max(1, ...vals);
  const w = 5, g = 2, h = 30;
  return `<svg class="dash-spark" width="${vals.length * (w + g)}" height="${h}" aria-hidden="true">${vals.map((v, i) => {
    const bh = Math.max(v > 0 ? 2 : 0, v / max * h);
    return `<rect x="${i * (w + g)}" y="${h - bh}" width="${w}" height="${bh}" rx="2" fill="${i === foco ? 'var(--viz-a)' : 'var(--viz-spark)'}"/>`;
  }).join('')}</svg>`;
}
function _dashBlocoCor(cls, rotulo, valor, delta, sub, spark, pagina) {
  return `<div class="dash-tile ${cls}${pagina ? ' dash-click' : ''}"${pagina ? ` onclick="go('${pagina}')"` : ''}>
    <div class="dash-tile-lbl">${rotulo}</div>
    <div class="dash-tile-val">${valor}</div>
    <div class="dash-tile-rod"><div>${delta || ''}${sub ? `<div class="dash-tile-sub">${sub}</div>` : ''}</div>${spark || ''}</div>
  </div>`;
}

// ── Listas do dia a dia (usadas nos dois painéis) ─────────────────────────────
function _dashListaEventos(hoje, dias, limite) {
  const fim = _dashSomaDias(hoje, dias);
  const prox = (D.agenda || []).filter(ev => ev && /^\d{4}-\d{2}-\d{2}/.test(ev.data || '') && ev.data >= hoje && ev.data <= fim)
    .sort((a, b) => (a.data + (a.hrInicio || '')).localeCompare(b.data + (b.hrInicio || '')));
  const lin = prox.slice(0, limite || 99).map(ev => {
    const d = new Date(ev.data + 'T12:00:00');
    const n = _dashDiasAte(ev.data, hoje);
    const det = [ev.local, ev.convidados ? fN(ev.convidados) + ' conv.' : '', ev.hrInicio ? ev.hrInicio + (ev.hrFim ? '–' + ev.hrFim : '') : ''].filter(Boolean).map(_dashEsc).join(' · ');
    return `<div class="dash-ev${n <= 1 ? ' dash-ev-perto' : ''}">
      <div class="dash-ev-data"><div class="dash-ev-dia">${d.getDate()}</div><div class="dash-ev-mes">${_DASH_MES[d.getMonth()]} · ${_DASH_SEM[d.getDay()]}</div></div>
      <div class="dash-ev-info"><div class="dash-ev-nome">${_dashEsc(ev.nome || 'Evento')}</div><div class="dash-ev-det">${det || _dashEsc(ev.tipo || '')}</div></div>
      <div class="dash-ev-quando">${_dashQuando(ev.data, hoje)}</div>
    </div>`;
  }).join('');
  const mais = prox.length > (limite || 99) ? `<div class="dash-mais">e mais ${prox.length - limite} até ${fd(fim)}</div>` : '';
  return { html: (lin || _dashVazio('Nenhum evento nos próximos ' + dias + ' dias.')) + mais, lista: prox };
}
function _dashCobrancas(hoje) {
  const fin = D.financeiro || [];
  const venc = f => (typeof _finVencimentoEfetivo === 'function' ? _finVencimentoEfetivo(f) : f.vencimento) || '';
  const fim7 = _dashSomaDias(hoje, 7);
  const abertas = fin.filter(f => f.status !== 'pago' && Number(f.valorNum) > 0 && !f.aprovacaoPendente);
  const atrasadas = abertas.filter(f => { const v = venc(f); return v && v < hoje; });
  const proximas = abertas.filter(f => { const v = venc(f); return v && v >= hoje && v <= fim7; });
  const aberto = f => typeof _finEmAberto === 'function' ? _finEmAberto(f) : Number(f.valorNum) || 0; // desconta PIX parcial
  const soma = l => l.reduce((s, f) => s + aberto(f), 0);
  const aprov = fin.filter(f => f.aprovacaoPendente).length;
  const lista = proximas.slice().sort((a, b) => venc(a).localeCompare(venc(b)))
    .concat(atrasadas.slice().sort((a, b) => venc(b).localeCompare(venc(a)))).slice(0, 6);
  const lin = lista.map(f => {
    const v = venc(f), atr = v < hoje;
    return `<div class="dash-lin">
      <div class="dash-lin-info"><div class="dash-lin-nome">${_dashEsc(f.contrato || f.evento || 'Parcela')}</div><div class="dash-lin-det">${_dashEsc(f.descricao || '')}</div></div>
      <div style="text-align:right"><div class="dash-lin-val">${fR(aberto(f))}</div>
      <div class="dash-tag ${atr ? 'dash-tag-red' : 'dash-tag-amber'}">${atr ? 'venceu ' + fd(v) : 'vence ' + _dashQuando(v, hoje)}</div></div>
    </div>`;
  }).join('');
  const resumo = `<div class="dash-resumo">
      <div><b class="dash-txt-red">${atrasadas.length}</b> atrasadas · ${_dashRS(soma(atrasadas))}</div>
      <div><b>${proximas.length}</b> vencem em 7 dias · ${_dashRS(soma(proximas))}</div>
      ${aprov ? `<div><b>${aprov}</b> aguardando aprovação</div>` : ''}
    </div>`;
  return { html: resumo + (lin || _dashVazio('Nenhuma parcela atrasada ou vencendo nesta semana.')), atrasadas, proximas, soma };
}
function _dashComercial(hoje) {
  const sols = D.solicitacoesOrcamento || [];
  const st = _dashSolStatus;
  const futuro = s => s.dataEvento && s.dataEvento >= hoje; // sem data ou já passou não pede ação
  const pend = sols.filter(s => st(s) === 'PENDENTE' && futuro(s));
  const env = sols.filter(s => st(s) === 'ENVIADO' && futuro(s));
  const porData = (a, b) => (a.dataEvento || '9999').localeCompare(b.dataEvento || '9999');
  const linha = (s, rot, cls) => `<div class="dash-lin">
      <div class="dash-lin-info"><div class="dash-lin-nome">${_dashEsc(s.cliente || '—')}</div>
      <div class="dash-lin-det">${_dashEsc([s.tipoEvento, s.dataEvento ? fd(s.dataEvento) : '', s.pax ? s.pax + ' pax' : ''].filter(Boolean).join(' · '))}</div></div>
      <div class="dash-tag ${cls}">${rot}</div></div>`;
  const lin = pend.slice().sort(porData).slice(0, 4).map(s => linha(s, 'fazer orçamento', 'dash-tag-amber')).join('')
    + env.slice().sort(porData).slice(0, 4).map(s => linha(s, 'aguardando', 'dash-tag-purple')).join('');
  const resumo = `<div class="dash-resumo"><div><b>${pend.length}</b> sem orçamento</div><div><b>${env.length}</b> aguardando resposta</div></div>`;
  return { html: resumo + (lin || _dashVazio('Nenhum pedido com evento futuro esperando ação.')), pend, env };
}
function _dashBloco(titulo, pagina, linkTxt, corpo) {
  return `<div class="dash-bloco">
    <div class="dash-bloco-head"><span>${titulo}</span>${pagina ? `<button class="dash-link" onclick="go('${pagina}')">${linkTxt || 'Abrir'}</button>` : ''}</div>
    <div class="dash-bloco-corpo">${corpo}</div>
  </div>`;
}

// Calendário do mês atual com os dias de evento marcados
function _dashCalendario(hoje) {
  const a = +hoje.slice(0, 4), m = +hoje.slice(5, 7) - 1;
  const conta = {};
  (D.agenda || []).forEach(ev => { if ((ev.data || '').slice(0, 7) === hoje.slice(0, 7)) { const d = +ev.data.slice(8, 10); conta[d] = (conta[d] || 0) + 1; } });
  const primeiro = new Date(a, m, 1).getDay(); // 0 = domingo
  const dias = new Date(a, m + 1, 0).getDate();
  const off = (primeiro + 6) % 7; // semana começa na segunda
  let cel = '';
  for (let i = 0; i < off; i++) cel += '<div></div>';
  for (let d = 1; d <= dias; d++) {
    const n = conta[d] || 0;
    const cls = ['dash-cal-d', d === +hoje.slice(8, 10) ? 'hoje' : '', n ? 'tem' : ''].filter(Boolean).join(' ');
    cel += `<div class="${cls}" title="${n ? n + ' evento' + (n > 1 ? 's' : '') : ''}">${d}${n ? `<i>${n > 1 ? n : ''}</i>` : ''}</div>`;
  }
  const total = Object.values(conta).reduce((s, n) => s + n, 0);
  return `<div class="dash-cal">
    <div class="dash-cal-head"><span>${_DASH_MES_L[m].charAt(0).toUpperCase() + _DASH_MES_L[m].slice(1)} ${a}</span><span class="dash-cal-tot">${total} evento${total === 1 ? '' : 's'}</span></div>
    <div class="dash-cal-sem">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map(x => `<div>${x}</div>`).join('')}</div>
    <div class="dash-cal-grade">${cel}</div>
  </div>`;
}

function _dashCabecalho(extra) {
  const nome = (typeof nomeUsuarioDaSenha === 'function' && nomeUsuarioDaSenha(senhaHashAtual)) || '';
  const h = new Date().getHours();
  const saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  return `<div class="dash-ola"><div class="dash-ola-t">${saud}${nome ? ', ' + _dashEsc(nome.split(' ')[0]) : ''}</div>${extra || ''}</div>`;
}

// ── Entrada ───────────────────────────────────────────────────────────────────
function rFechamento() {
  const el = document.getElementById('dash-painel');
  if (!el) return;
  const master = typeof ehMaster !== 'function' || ehMaster();
  if (master && _dashPode('financeiro')) _dashAnalitico(el); else _dashOperacional(el);
}

function dashTrocarAno(v) { _dashAno = parseInt(v, 10) || null; rFechamento(); }

// ── Painel de análise (Master) ────────────────────────────────────────────────
function _dashAnalitico(el) {
  const hoje = td();
  const anoHoje = +hoje.slice(0, 4), mesHoje = +hoje.slice(5, 7) - 1;
  const contratos = _dashContratos();
  const anosDados = [...new Set(contratos.map(c => +c.data.slice(0, 4)))].filter(a => a <= anoHoje + 1);
  if (!anosDados.includes(anoHoje)) anosDados.push(anoHoje);
  anosDados.sort((a, b) => b - a);
  const A = _dashAno && anosDados.includes(_dashAno) ? _dashAno : anoHoje, P = A - 1;
  const ate = A === anoHoje ? mesHoje : 11; // comparar o mesmo pedaço do ano
  const periodo = ate === 11 ? 'ano inteiro' : 'jan a ' + _DASH_MES[ate];

  const sA = _dashPorMes(A, contratos), sP = _dashAnoAnterior(P, contratos);
  const cA = _dashCaixa(A), cP = _dashCaixa(P);
  const fA = _dashFunil(A, ate), fP = _dashFunil(P, ate);

  const fatA = _dashSoma(sA.fat, ate), fatP = _dashSoma(sP.fat, ate);
  const evA = _dashSoma(sA.ev, ate), evP = _dashSoma(sP.ev, ate);
  const paxA = _dashSoma(sA.pax, ate), paxP = _dashSoma(sP.pax, ate);
  const vcA = paxA ? fatA / paxA : 0, vcP = paxP ? fatP / paxP : 0;
  const convA = fA.total ? fA.aprovadas / fA.total * 100 : 0, convP = fP.total ? fP.aprovadas / fP.total * 100 : 0;
  const recA = _dashSoma(cA.rec, ate), recP = _dashSoma(cP.rec, ate);
  const metas = D.metas || {};
  const metaPer = Array.from({ length: ate + 1 }, (_, i) => parseFloat((metas[A + '-' + String(i + 1).padStart(2, '0')] || {}).fat) || 0).reduce((s, v) => s + v, 0);
  const foco = A === anoHoje ? mesHoje : -1;

  const blocos = [
    _dashBlocoCor('t-terra', 'Faturamento contratado · ' + periodo, _dashRSc(fatA), _dashDelta(fatA, fatP) + ` vs ${P}`,
      metaPer > 0 ? Math.round(fatA / metaPer * 100) + '% da meta do período' : 'pela data do evento', _dashSpark(sA.fat, foco), 'contratos'),
    _dashBlocoCor('t-verde', 'Eventos · ' + periodo, fN(evA), evP ? _dashDelta(evA, evP) + ` vs ${P}` : '', fN(paxA) + ' convidados', _dashSpark(sA.ev, foco), 'agenda'),
    _dashBlocoCor('t-ambar', 'Valor médio por convidado', vcA ? 'R$ ' + vcA.toLocaleString('pt-BR', { maximumFractionDigits: 0 }) : '—', vcP ? _dashDelta(vcA, vcP) + ` vs ${P}` : '',
      evA ? 'ticket por evento ' + _dashRSc(fatA / evA) : '', ''),
    _dashBlocoCor('t-roxo', 'Conversão de orçamentos', fA.total ? convA.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '—', fP.total ? _dashDelta(convA, convP, true) + ` vs ${P}` : '',
      `${fA.aprovadas} aprovados de ${fA.total} pedidos`, '', 'solicitacao'),
  ];

  // Projeção do ano: realizado + já contratado x ano anterior x meta anual
  let projecao = '';
  if (A >= anoHoje) {
    const doAno = contratos.filter(c => c.data.slice(0, 4) === String(A));
    const realizado = doAno.filter(c => c.data <= hoje).reduce((s, c) => s + _dashValorContrato(c), 0);
    const contratado = doAno.filter(c => c.data > hoje).reduce((s, c) => s + _dashValorContrato(c), 0);
    const totalP = sP.fat.reduce((s, v) => s + v, 0);
    const metaAnual = parseFloat(metas.metaAnual) || 0;
    const ref = Math.max(realizado + contratado, totalP, metaAnual, 1) * 1.04;
    const pct = v => (v / ref * 100).toFixed(2) + '%';
    const proxAno = contratos.filter(c => c.data.slice(0, 4) === String(A + 1));
    const proxVal = proxAno.reduce((s, c) => s + _dashValorContrato(c), 0);
    const soma = realizado + contratado;
    projecao = `<div class="dash-bloco dash-proj">
      <div class="dash-bloco-head"><span>Projeção de ${A} <small>realizado + já contratado</small></span><span class="dash-proj-tot">${_dashRS(soma)}</span></div>
      <div class="dash-proj-barra" role="img" aria-label="Realizado ${_dashRS(realizado)}, já contratado ${_dashRS(contratado)}">
        <div class="dash-proj-trilho"></div>
        <div class="dash-proj-seg s1" style="width:${pct(realizado)}" title="Realizado ${_dashRS(realizado)}">${realizado / ref > 0.16 ? _dashRSc(realizado) : ''}</div>
        <div class="dash-proj-seg s2" style="left:calc(${pct(realizado)} + 2px);width:calc(${pct(contratado)} - 2px)" title="Já contratado ${_dashRS(contratado)}">${contratado / ref > 0.16 ? _dashRSc(contratado) : ''}</div>
        ${totalP > 0 ? `<div class="dash-proj-ref" style="left:${pct(totalP)}"><span>${P}: ${_dashRSc(totalP)}</span></div>` : ''}
        ${metaAnual > 0 ? `<div class="dash-proj-ref baixo" style="left:${pct(metaAnual)}"><span>Meta: ${_dashRSc(metaAnual)}</span></div>` : ''}
      </div>
      <div class="dash-proj-leg">
        <span><i class="dg-sw" style="background:var(--viz-a)"></i>Realizado até hoje <b>${_dashRS(realizado)}</b></span>
        <span><i class="dg-sw" style="background:var(--viz-b)"></i>Já contratado até dezembro <b>${_dashRS(contratado)}</b></span>
        ${totalP > 0 ? `<span>${soma >= totalP ? 'Já passou ' + P + ' em <b>' + _dashRS(soma - totalP) + '</b>' : 'Faltam <b>' + _dashRS(totalP - soma) + '</b> para igualar ' + P}</span>` : ''}
        ${metaAnual > 0 ? `<span>${soma >= metaAnual ? 'Meta anual atingida' : 'Faltam <b>' + _dashRS(metaAnual - soma) + '</b> para a meta'}</span>` : ''}
        <span>${A + 1}: ${proxAno.length} evento${proxAno.length === 1 ? '' : 's'} já contratado${proxAno.length === 1 ? '' : 's'} · <b>${_dashRS(proxVal)}</b></span>
      </div>
    </div>`;
  }

  // Gráficos
  const corA = 'var(--viz-a)', corP = 'var(--viz-prev)', corB = 'var(--viz-b)';
  const MES_C = _DASH_MES.map(m => m.charAt(0).toUpperCase() + m.slice(1));
  const metaMes = i => parseFloat((metas[A + '-' + String(i + 1).padStart(2, '0')] || {}).fat) || 0;
  const g1 = dgColunas({
    titulo: 'Faturamento por mês', sub: `${A} x ${P}, pela data do evento${sP.usouHist ? ' · ' + P + ' usa o Histórico da Análise onde preenchido' : ''}`,
    cats: MES_C, catsLongas: _DASH_MES_L.map(m => m + ' ' + A), dinheiro: true, destaque: foco,
    series: [{ nome: String(A), cor: corA, vals: sA.fat }, { nome: String(P), cor: corP, vals: sP.fat }],
    extraCab: ['Meta'], extraDica: i => [{ nome: 'meta', valor: metaMes(i) ? _dashRS(metaMes(i)) : '—' }],
  });
  // Carteira: próximos 6 meses x mesmo mês do ano anterior
  const cart = { cats: [], longas: [], a: [], p: [], n: [] };
  for (let k = 0; k < 6; k++) {
    const d = new Date(anoHoje, mesHoje + k, 1);
    const ano = d.getFullYear(), mi = d.getMonth();
    const lista = contratos.filter(c => c.data.slice(0, 7) === ano + '-' + String(mi + 1).padStart(2, '0'));
    cart.cats.push(MES_C[mi] + (mi === 0 || k === 0 ? '/' + String(ano).slice(2) : ''));
    cart.longas.push(_DASH_MES_L[mi] + ' ' + ano);
    cart.a.push(lista.reduce((s, c) => s + _dashValorContrato(c), 0));
    cart.n.push(lista.length);
    cart.p.push(_dashAnoAnterior(ano - 1, contratos).fat[mi]);
  }
  const g2 = dgColunas({
    titulo: 'Carteira dos próximos 6 meses', sub: 'Já contratado x o mesmo mês do ano anterior: onde falta vender',
    cats: cart.cats, catsLongas: cart.longas, dinheiro: true,
    series: [{ nome: 'Já contratado', cor: corA, vals: cart.a }, { nome: 'Mesmo mês, ano anterior', cor: corP, vals: cart.p }],
    extraCab: ['Eventos'], extraDica: i => [{ nome: 'eventos contratados', valor: String(cart.n[i]) }],
  });
  const evAteHoje = sA.ev.map((v, i) => (A === anoHoje && i > mesHoje && v === 0) ? null : v);
  const g3 = dgLinhas({
    titulo: 'Eventos por mês', sub: `${A} x ${P}`, cats: MES_C, catsLongas: _DASH_MES_L.map(m => m + ' ' + A),
    series: [{ nome: String(A), cor: corA, vals: evAteHoje }, { nome: String(P), cor: corP, vals: sP.ev }],
  });
  // Por tipo de evento (período), maiores primeiro, cauda em "Outros"
  const porTipo = {}, porTipoP = {}, nTipo = {};
  const mesOk = c => parseInt(c.data.slice(5, 7), 10) - 1 <= ate;
  contratos.forEach(c => {
    const t = String(c.tipo || 'Sem tipo').trim() || 'Sem tipo';
    if (c.data.slice(0, 4) === String(A) && mesOk(c)) { porTipo[t] = (porTipo[t] || 0) + _dashValorContrato(c); nTipo[t] = (nTipo[t] || 0) + 1; }
    if (c.data.slice(0, 4) === String(P) && mesOk(c)) porTipoP[t] = (porTipoP[t] || 0) + _dashValorContrato(c);
  });
  const tipos = Object.keys(porTipo).sort((a, b) => porTipo[b] - porTipo[a]);
  const itensTipo = tipos.slice(0, 6).map(t => ({ nome: t, valor: porTipo[t], dica: [{ nome: 'eventos', valor: String(nTipo[t]) }, { nome: 'em ' + P, valor: porTipoP[t] ? _dashRS(porTipoP[t]) : '—' }] }));
  if (tipos.length > 6) {
    const resto = tipos.slice(6);
    itensTipo.push({ nome: 'Outros (' + resto.length + ')', valor: resto.reduce((s, t) => s + porTipo[t], 0),
      dica: [{ nome: 'eventos', valor: String(resto.reduce((s, t) => s + nTipo[t], 0)) }, { nome: 'em ' + P, valor: _dashRS(resto.reduce((s, t) => s + (porTipoP[t] || 0), 0)) }] });
  }
  const g4 = itensTipo.length
    ? dgBarras({ titulo: 'Faturamento por tipo de evento', sub: periodo + ' de ' + A, itens: itensTipo, cor: corA, dinheiro: true, nomeValor: 'faturamento' })
    : _dashBloco('Faturamento por tipo de evento', '', '', _dashVazio('Nenhum contrato no período.'));
  const pctDe = v => fA.total ? Math.round(v / fA.total * 100) + '%' : '—';
  const g5 = dgBarras({
    titulo: 'Funil comercial', sub: `Pedidos recebidos em ${A} (${periodo}), pelo Nº da solicitação`, cor: corA, nomeValor: 'pedidos',
    itens: [
      { nome: 'Pedidos recebidos', valor: fA.total, dica: [{ nome: 'do total', valor: fA.total ? '100%' : '—' }, { nome: 'em ' + P, valor: String(fP.total) }] },
      { nome: 'Orçamento enviado', valor: fA.orcadas, dica: [{ nome: 'do total', valor: pctDe(fA.orcadas) }, { nome: 'em ' + P, valor: String(fP.orcadas) }] },
      { nome: 'Aprovados', valor: fA.aprovadas, dica: [{ nome: 'do total', valor: pctDe(fA.aprovadas) }, { nome: 'em ' + P, valor: String(fP.aprovadas) }] },
      { nome: 'Recusados', valor: fA.recusadas, cor: corP, dica: [{ nome: 'do total', valor: pctDe(fA.recusadas) }, { nome: 'em ' + P, valor: String(fP.recusadas) }] },
    ],
  });
  const mesesCaixa = A === anoHoje ? mesHoje + 1 : 12;
  const g6 = dgColunas({
    titulo: 'Recebido x despesas', sub: `${A}, pela data do pagamento (caixa)`,
    cats: MES_C.slice(0, mesesCaixa), catsLongas: _DASH_MES_L.slice(0, mesesCaixa).map(m => m + ' ' + A), dinheiro: true,
    series: [{ nome: 'Recebido', cor: corB, vals: cA.rec.slice(0, mesesCaixa) }, { nome: 'Despesas', cor: corA, vals: cA.desp.slice(0, mesesCaixa) }],
    extraCab: ['Resultado'], extraDica: i => [{ nome: 'resultado', valor: _dashRS(cA.rec[i] - cA.desp[i]) }],
  });

  // Coluna da direita: calendário + atenção hoje
  const ev = _dashListaEventos(hoje, 14, 5);
  const cob = _dashCobrancas(hoje);
  const com = _dashComercial(hoje);

  const opAnos = anosDados.map(a => `<option value="${a}"${a === A ? ' selected' : ''}>${a}</option>`).join('');
  el.innerHTML = `
    <div class="dash-layout">
      <div class="dash-main">
        ${_dashCabecalho(`<div class="dash-filtro"><label for="dash-ano">Ano</label><select id="dash-ano" onchange="dashTrocarAno(this.value)">${opAnos}</select>
          <span>comparado com ${P} no mesmo período (${periodo}) · recebido em caixa: <b>${_dashRS(recA)}</b> ${_dashDelta(recA, recP)}</span></div>`)}
        <div class="dash-tiles">${blocos.join('')}</div>
        ${projecao}
        <div class="dash-g2">${g1}${g2}</div>
        <div class="dash-g2">${g3}${g6}</div>
        <div class="dash-g2">${g4}${g5}</div>
      </div>
      <aside class="dash-lado">
        ${_dashCalendario(hoje)}
        ${_dashBloco('Próximos eventos', 'agenda', 'Agenda', ev.html)}
        ${_dashBloco('Cobranças', 'financeiro', 'Contas a Receber', cob.html)}
        ${_dashPode('orcamento') ? _dashBloco('Comercial', 'solicitacao', 'Solicitações', com.html) : ''}
      </aside>
    </div>`;
  dgDesenharTudo();
}

// ── Painel do dia a dia (demais senhas) ───────────────────────────────────────
function _dashOperacional(el) {
  const hoje = td();
  const esq = [], dir = [];
  if (_dashPode('agenda')) esq.push(_dashBloco('Próximos eventos <small>14 dias</small>', 'agenda', 'Ver agenda', _dashListaEventos(hoje, 14).html));
  if (_dashPode('financeiro')) dir.push(_dashBloco('Cobranças', 'financeiro', 'Contas a Receber', _dashCobrancas(hoje).html));
  if (_dashPode('orcamento')) dir.push(_dashBloco('Comercial', 'solicitacao', 'Solicitações', _dashComercial(hoje).html));
  el.innerHTML = `
    <div class="dash-layout">
      <div class="dash-main">
        ${_dashCabecalho()}
        <div class="dash-grid${esq.length && dir.length ? '' : ' dash-grid-1'}">
          ${esq.length ? `<div class="dash-col">${esq.join('')}</div>` : ''}
          ${dir.length ? `<div class="dash-col">${dir.join('')}</div>` : ''}
        </div>
        ${!esq.length && !dir.length ? _dashVazio('Nada para mostrar no seu acesso.') : ''}
      </div>
      ${_dashPode('agenda') ? `<aside class="dash-lado">${_dashCalendario(hoje)}</aside>` : ''}
    </div>`;
}
