// ─── DASHBOARD — painel do dia a dia (2026-12-22) ─────────────────────────────
// Substitui o painel antigo (giro do inventário de março/FESTAS_PRELOAD).
// Cada bloco aparece só para quem tem o módulo dele em ACESSO:
//   agenda     → próximos eventos
//   financeiro → parcelas atrasadas / vencendo
//   orcamento  → solicitações sem orçamento e orçamentos aguardando resposta
// "Recebido no mês" só para a senha Master (ehMaster em auth.js).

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

// Card do topo (clicável quando leva a uma tela)
function _dashCard(rotulo, valor, sub, cor, pagina) {
  return `<div class="dash-kpi${pagina ? ' dash-click' : ''}" ${pagina ? `onclick="go('${pagina}')"` : ''}>
    <div class="dash-kpi-lbl">${rotulo}</div>
    <div class="dash-kpi-val${String(valor).startsWith("R$") ? " dash-rs" : ""}" style="color:${cor || 'var(--text)'}">${valor}</div>
    ${sub ? `<div class="dash-kpi-sub">${sub}</div>` : ''}
  </div>`;
}
function _dashBloco(titulo, pagina, linkTxt, corpo) {
  return `<div class="dash-bloco">
    <div class="dash-bloco-head">
      <span>${titulo}</span>
      ${pagina ? `<button class="dash-link" onclick="go('${pagina}')">${linkTxt || 'Abrir'}</button>` : ''}
    </div>
    <div class="dash-bloco-corpo">${corpo}</div>
  </div>`;
}
const _dashVazio = t => `<div class="dash-vazio">${t}</div>`;

function rFechamento() {
  const el = document.getElementById('dash-painel');
  if (!el) return;
  const hoje = td();
  const mesAtual = hoje.slice(0, 7);
  const fim7 = _dashSomaDias(hoje, 7);
  const fim14 = _dashSomaDias(hoje, 14);
  const master = typeof ehMaster !== 'function' || ehMaster();

  const cards = [];
  const colEsq = [];
  const colDir = [];

  // ── Eventos ──
  if (_dashPode('agenda')) {
    const ag = (D.agenda || []).filter(ev => ev && /^\d{4}-\d{2}-\d{2}/.test(ev.data || ''));
    const prox = ag.filter(ev => ev.data >= hoje && ev.data <= fim14)
      .sort((a, b) => (a.data + (a.hrInicio || '')).localeCompare(b.data + (b.hrInicio || '')));
    const semana = ag.filter(ev => ev.data >= hoje && ev.data <= fim7);
    const doMes = ag.filter(ev => ev.data.slice(0, 7) === mesAtual);
    const convSemana = semana.reduce((s, ev) => s + (parseInt(ev.convidados, 10) || 0), 0);
    cards.push(_dashCard('Eventos em 7 dias', semana.length, convSemana ? fN(convSemana) + ' convidados' : '', 'var(--blue)', 'agenda'));
    cards.push(_dashCard('Eventos neste mês', doMes.length, _DASH_MES[parseInt(mesAtual.slice(5), 10) - 1] + '/' + mesAtual.slice(0, 4), 'var(--text)', 'agenda'));

    const linhas = prox.map(ev => {
      const d = new Date(ev.data + 'T12:00:00');
      const n = _dashDiasAte(ev.data, hoje);
      const det = [ev.local, ev.convidados ? fN(ev.convidados) + ' conv.' : '', ev.hrInicio ? ev.hrInicio + (ev.hrFim ? '–' + ev.hrFim : '') : ''].filter(Boolean).map(_dashEsc).join(' · ');
      return `<div class="dash-ev${n <= 1 ? ' dash-ev-perto' : ''}">
        <div class="dash-ev-data"><div class="dash-ev-dia">${d.getDate()}</div><div class="dash-ev-mes">${_DASH_MES[d.getMonth()]} · ${_DASH_SEM[d.getDay()]}</div></div>
        <div class="dash-ev-info">
          <div class="dash-ev-nome">${_dashEsc(ev.nome || 'Evento')}</div>
          <div class="dash-ev-det">${det || (ev.tipo ? _dashEsc(ev.tipo) : '')}</div>
        </div>
        <div class="dash-ev-quando">${_dashQuando(ev.data, hoje)}</div>
      </div>`;
    }).join('');
    colEsq.push(_dashBloco('Próximos eventos <small>14 dias</small>', 'agenda', 'Ver agenda', linhas || _dashVazio('Nenhum evento nos próximos 14 dias.')));
  }

  // ── Cobranças ──
  if (_dashPode('financeiro')) {
    const fin = D.financeiro || [];
    const venc = f => (typeof _finVencimentoEfetivo === 'function' ? _finVencimentoEfetivo(f) : f.vencimento) || '';
    const abertas = fin.filter(f => f.status !== 'pago' && Number(f.valorNum) > 0 && !f.aprovacaoPendente);
    const atrasadas = abertas.filter(f => { const v = venc(f); return v && v < hoje; });
    const proximas = abertas.filter(f => { const v = venc(f); return v && v >= hoje && v <= fim7; });
    const soma = l => l.reduce((s, f) => s + (Number(f.valorNum) || 0), 0);
    const aprov = fin.filter(f => f.aprovacaoPendente).length;
    cards.push(_dashCard('Parcelas atrasadas', atrasadas.length, atrasadas.length ? fR(soma(atrasadas)) : 'nada atrasado', atrasadas.length ? 'var(--red)' : 'var(--green)', 'financeiro'));
    cards.push(_dashCard('Vencem em 7 dias', proximas.length, proximas.length ? fR(soma(proximas)) : '', 'var(--amber)', 'financeiro'));
    if (master) {
      const recebido = fin.filter(f => f.status === 'pago' && (f.dataPagamento || '').slice(0, 7) === mesAtual)
        .reduce((s, f) => s + (f.valorPago != null ? Number(f.valorPago) || 0 : Number(f.valorNum) || 0), 0);
      cards.push(_dashCard('Recebido neste mês', fR(recebido) === '—' ? 'R$ 0' : fR(recebido), 'pela data do pagamento', 'var(--green)', 'financeiro'));
    }

    const lista = atrasadas.concat(proximas).sort((a, b) => venc(a).localeCompare(venc(b))).slice(0, 8);
    const linhas = lista.map(f => {
      const v = venc(f);
      const atr = v < hoje;
      return `<div class="dash-lin">
        <div class="dash-lin-info">
          <div class="dash-lin-nome">${_dashEsc(f.contrato || f.evento || 'Parcela')}</div>
          <div class="dash-lin-det">${_dashEsc(f.descricao || '')}</div>
        </div>
        <div style="text-align:right">
          <div class="dash-lin-val">${fR(Number(f.valorNum) || 0)}</div>
          <div class="dash-tag ${atr ? 'dash-tag-red' : 'dash-tag-amber'}">${atr ? 'venceu ' + fd(v) : 'vence ' + _dashQuando(v, hoje)}</div>
        </div>
      </div>`;
    }).join('');
    const extra = (atrasadas.length + proximas.length > 8 ? `<div class="dash-mais">e mais ${atrasadas.length + proximas.length - 8} no Contas a Receber</div>` : '')
      + (aprov ? `<div class="dash-mais">${aprov} pagamento${aprov > 1 ? 's' : ''} aguardando aprovação</div>` : '');
    colDir.push(_dashBloco('Cobranças', 'financeiro', 'Contas a Receber', (linhas || _dashVazio('Nenhuma parcela atrasada ou vencendo nesta semana.')) + extra));
  }

  // ── Comercial ──
  if (_dashPode('orcamento')) {
    const sols = D.solicitacoesOrcamento || [];
    const st = s => String(s.status || 'PENDENTE').trim().toUpperCase();
    const futuro = s => !s.dataEvento || s.dataEvento >= hoje;
    const pend = sols.filter(s => st(s) === 'PENDENTE' && futuro(s));
    const env = sols.filter(s => st(s) === 'ENVIADO' && futuro(s));
    cards.push(_dashCard('Pedidos sem orçamento', pend.length, 'solicitações pendentes', pend.length ? 'var(--amber)' : 'var(--text)', 'solicitacao'));
    cards.push(_dashCard('Aguardando resposta', env.length, 'orçamentos enviados', 'var(--purple)', 'solicitacao'));

    const linha = (s, rot, cls) => `<div class="dash-lin">
        <div class="dash-lin-info">
          <div class="dash-lin-nome">${_dashEsc(s.cliente || '—')}</div>
          <div class="dash-lin-det">${_dashEsc([s.tipoEvento, s.dataEvento ? fd(s.dataEvento) : '', s.pax ? s.pax + ' pax' : ''].filter(Boolean).join(' · '))}</div>
        </div>
        <div class="dash-tag ${cls}">${rot}</div>
      </div>`;
    const porData = (a, b) => (a.dataEvento || '9999').localeCompare(b.dataEvento || '9999');
    const linhas = pend.slice().sort(porData).slice(0, 5).map(s => linha(s, 'fazer orçamento', 'dash-tag-amber')).join('')
      + env.slice().sort(porData).slice(0, 5).map(s => linha(s, 'aguardando', 'dash-tag-purple')).join('');
    colDir.push(_dashBloco('Comercial', 'solicitacao', 'Solicitações', linhas || _dashVazio('Nenhum pedido pendente.')));
  }

  const nome = (typeof nomeUsuarioDaSenha === 'function' && nomeUsuarioDaSenha(senhaHashAtual)) || '';
  const h = new Date().getHours();
  const saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const dHoje = new Date(hoje + 'T12:00:00');
  const dataTxt = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'][dHoje.getDay()]
    + ', ' + dHoje.getDate() + ' de ' + ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][dHoje.getMonth()];

  // Uma coluna só quando um dos lados está vazio (ex.: Operacional só tem eventos)
  const duas = colEsq.length && colDir.length;
  el.innerHTML = `
    <div class="dash-ola">
      <div class="dash-ola-t">${saud}${nome ? ', ' + _dashEsc(nome.split(' ')[0]) : ''}</div>
      <div class="dash-ola-s">${dataTxt.charAt(0).toUpperCase() + dataTxt.slice(1)}</div>
    </div>
    ${cards.length ? `<div class="dash-kpis">${cards.join('')}</div>` : ''}
    <div class="dash-grid${duas ? '' : ' dash-grid-1'}">
      ${colEsq.length ? `<div class="dash-col">${colEsq.join('')}</div>` : ''}
      ${colDir.length ? `<div class="dash-col">${colDir.join('')}</div>` : ''}
    </div>
    ${!cards.length ? _dashVazio('Nada para mostrar no seu acesso.') : ''}`;
}
