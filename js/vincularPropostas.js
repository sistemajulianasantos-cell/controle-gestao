// ─── VINCULAR PROPOSTAS A CONTRATOS FEITOS FORA DO SISTEMA (2026-12-22) ───────
// Contrato importado/manual (sem orcamentoId) cuja proposta foi feita no
// sistema: sugere o orçamento pelo Nº da proposta, data do evento e nome do
// cliente; ela confere e confirma. Nada é vinculado sem ela confirmar.
//
// Vínculo externo NÃO usa orc.contratoId (esse liga "Baixar/Atualizar
// contrato", que remonta o Word com dados do sistema — um contrato de fora não
// tem esses dados). Grava:
//   contrato.orcamentoId  = orc.id, contrato.vinculoExterno = true
//   orc.contratoExternoId = contrato.id
// A solicitação ligada ao orçamento passa a contar como APROVADO
// (_solStatusDe em solicitacaoOrcamento.js).

var _vpSugestoes = [];

function _vpNorm(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
var _VP_IGNORAR = { de: 1, da: 1, do: 1, dos: 1, das: 1, e: 1, casamento: 1, aniversario: 1, anos: 1, festa: 1, evento: 1, bodas: 1, formatura: 1, corporativo: 1, ltda: 1, me: 1 };
function _vpTokens(s) {
  return _vpNorm(s).split(/[^a-z0-9]+/).filter(function(t) { return t.length >= 3 && !_VP_IGNORAR[t] && !/^\d+$/.test(t); });
}
function _vpNumero(n) { return typeof _solNumeroTexto === 'function' ? _solNumeroTexto(n) : String(n || '').trim(); }
function _vpSolDoOrc(orc) { return typeof _orcSolVinculada === 'function' ? _orcSolVinculada(orc) : null; }
function _vpEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }

// Orçamento já tem contrato (do sistema ou de fora, que ainda exista)?
function _vpOrcTemContrato(orc) {
  const cs = D.contratos || [];
  return (orc.contratoId && cs.some(c => c.id === orc.contratoId)) || (orc.contratoExternoId && cs.some(c => c.id === orc.contratoExternoId))
    || cs.some(c => c.orcamentoId === orc.id && c.status !== 'cancelado'); // ligado pela tela Resultado por Evento
}

// Pontua o par contrato × orçamento. Devolve { pontos, motivos[] }.
function _vpPontuar(c, orc) {
  const sol = _vpSolDoOrc(orc);
  const motivos = [];
  let pontos = 0;
  const numC = _vpNumero(c.proposta), numO = _vpNumero(orc.numeroProposta);
  if (numC && numO && numC === numO) { pontos += 100; motivos.push('mesmo Nº de proposta'); }
  const datasO = [orc.dataEvento, sol && sol.dataEvento].filter(Boolean);
  if (c.data && datasO.indexOf(c.data) !== -1) { pontos += 50; motivos.push('mesma data'); }
  const tc = _vpTokens([c.nome, c.nomeEvento].join(' '));
  const to = _vpTokens([orc.nomeCliente, sol && sol.cliente, sol && sol.homenageados, sol && sol.contatoCliente].join(' '));
  const comuns = tc.filter((t, i) => to.indexOf(t) !== -1 && tc.indexOf(t) === i);
  if (comuns.length) { pontos += Math.min(60, comuns.length * 30); motivos.push('nome parecido (' + comuns.join(', ') + ')'); }
  const pc = parseInt(c.convidados, 10) || 0, po = parseInt(orc.convidados || orc.pax || (sol && sol.pax), 10) || 0;
  if (pc && po && Math.abs(pc - po) <= Math.max(10, po * 0.2)) { pontos += 10; motivos.push('convidados próximos'); }
  return { pontos, motivos };
}

function _vpMontarSugestoes() {
  const orcs = (D.orcamentos || []).filter(o => o && o.id && !_vpOrcTemContrato(o));
  const contratos = (D.contratos || []).filter(c => c && c.status !== 'cancelado' && !(c.orcamentoId && (D.orcamentos || []).some(o => o.id === c.orcamentoId)));
  return contratos.map(c => {
    const cands = orcs.map(o => Object.assign({ orc: o }, _vpPontuar(c, o)))
      .filter(x => x.pontos >= 30)
      .sort((a, b) => b.pontos - a.pontos)
      .slice(0, 6);
    const melhor = cands[0];
    // Seguro: Nº igual, ou mesma data + nome parecido, e sem empate no topo
    const seguro = !!melhor && melhor.pontos >= 80 && (!cands[1] || cands[1].pontos < melhor.pontos);
    return { c, cands, escolha: melhor && melhor.pontos >= 50 ? melhor.orc.id : '', marcar: seguro };
  }).sort((a, b) => (b.marcar - a.marcar) || ((b.cands[0] ? b.cands[0].pontos : 0) - (a.cands[0] ? a.cands[0].pontos : 0)) || String(b.c.data || '').localeCompare(String(a.c.data || '')));
}

function _vpModalEl() {
  let el = document.getElementById('mvp-vincular');
  if (el) return el;
  el = document.createElement('div');
  el.className = 'modal-overlay';
  el.id = 'mvp-vincular';
  el.innerHTML = '<div class="modal" style="max-width:980px;width:96%">' +
    '<div class="modal-head"><span class="modal-title">Vincular propostas a contratos feitos fora do sistema</span>' +
    '<button class="modal-close" onclick="closeM(\'mvp-vincular\')">×</button></div>' +
    '<div id="mvp-corpo" style="padding:14px 18px;max-height:78vh;overflow:auto"></div></div>';
  document.body.appendChild(el);
  return el;
}

function abrirVincularPropostas() {
  _vpModalEl();
  _vpSugestoes = _vpMontarSugestoes();
  _vpRender();
  openM('mvp-vincular');
}

function _vpOrcRotulo(o) {
  const sol = _vpSolDoOrc(o);
  return [_vpNumero(o.numeroProposta) || 'sem Nº', o.nomeCliente || (sol && sol.cliente) || 'sem nome', (o.dataEvento || (sol && sol.dataEvento)) ? fd(o.dataEvento || sol.dataEvento) : 'sem data'].join(' · ');
}

function _vpRender() {
  const corpo = document.getElementById('mvp-corpo');
  if (!corpo) return;
  const lista = _vpSugestoes;
  const comSug = lista.filter(x => x.cands.length).length;
  const marcados = lista.filter(x => x.marcar && x.escolha).length;
  if (!lista.length) {
    corpo.innerHTML = '<div style="padding:20px;color:var(--text2)">Todos os contratos já estão ligados a uma proposta.</div>';
    return;
  }
  const linhas = lista.map((x, i) => {
    const c = x.c;
    const ops = '<option value="">Não vincular</option>' + x.cands.map(k =>
      `<option value="${k.orc.id}"${x.escolha === k.orc.id ? ' selected' : ''}>${_vpEsc(_vpOrcRotulo(k.orc))}</option>`).join('');
    const atual = x.cands.find(k => k.orc.id === x.escolha);
    const conf = atual ? (atual.pontos >= 80 ? ['alta', 'var(--green)', 'var(--green-bg)'] : ['confira', 'var(--amber)', 'var(--amber-bg)']) : null;
    return `<tr style="border-bottom:1px solid var(--border)">
      <td style="padding:8px 10px;text-align:center"><input type="checkbox" ${x.marcar && x.escolha ? 'checked' : ''} ${x.cands.length ? '' : 'disabled'} onchange="_vpMarcar(${i},this.checked)"></td>
      <td style="padding:8px 10px"><strong>${_vpEsc(c.nome || '—')}</strong>
        <div style="font-size:11px;color:var(--text3)">${[c.data ? fd(c.data) : 'sem data', c.tipo, c.convidados ? c.convidados + ' conv.' : '', c.proposta ? 'Nº ' + c.proposta : ''].filter(Boolean).map(_vpEsc).join(' · ')}</div></td>
      <td style="padding:8px 10px">${x.cands.length
        ? `<select class="inp" style="width:100%;font-size:12px" onchange="_vpEscolher(${i},this.value)">${ops}</select>
           <div style="font-size:11px;color:var(--text3);margin-top:3px">${atual ? _vpEsc(atual.motivos.join(' · ')) : ''}</div>`
        : '<span style="font-size:12px;color:var(--text3)">Nenhuma proposta parecida encontrada</span>'}</td>
      <td style="padding:8px 10px;white-space:nowrap">${conf ? `<span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;color:${conf[1]};background:${conf[2]}">${conf[0]}</span>` : ''}</td>
    </tr>`;
  }).join('');
  corpo.innerHTML = `
    <div style="font-size:12px;color:var(--text2);margin-bottom:12px;line-height:1.5">
      ${lista.length} contrato${lista.length === 1 ? '' : 's'} sem proposta ligada · ${comSug} com sugestão.
      As marcadas com <b>alta</b> batem no Nº da proposta ou na data + nome. Confira as outras antes de marcar.
      Ao vincular, a solicitação passa a contar como <b>Aprovado</b> e o orçamento mostra "Contrato fora do sistema".
    </div>
    <table style="width:100%;font-size:12px">
      <thead><tr><th style="width:34px"></th><th>Contrato</th><th>Proposta (orçamento)</th><th></th></tr></thead>
      <tbody>${linhas}</tbody>
    </table>
    <div style="display:flex;gap:8px;justify-content:flex-end;align-items:center;margin-top:14px">
      <span style="font-size:12px;color:var(--text3);margin-right:auto" id="mvp-cont">${marcados} marcado${marcados === 1 ? '' : 's'}</span>
      <button class="btn" onclick="closeM('mvp-vincular')">Cancelar</button>
      <button class="btn btn-primary" onclick="_vpConfirmar()">Vincular marcados</button>
    </div>`;
}

function _vpMarcar(i, v) { const x = _vpSugestoes[i]; if (!x) return; x.marcar = v && !!x.escolha; _vpRender(); }
function _vpEscolher(i, id) { const x = _vpSugestoes[i]; if (!x) return; x.escolha = id; x.marcar = !!id; _vpRender(); }

function _vpConfirmar() {
  const alvo = _vpSugestoes.filter(x => x.marcar && x.escolha);
  if (!alvo.length) { alert2('Marque pelo menos um contrato', 'error'); return; }
  // A mesma proposta não pode ir para dois contratos
  const usados = {};
  for (const x of alvo) {
    if (usados[x.escolha]) { alert2('A mesma proposta foi escolhida para dois contratos — deixe só um', 'error'); return; }
    usados[x.escolha] = true;
  }
  let n = 0;
  alvo.forEach(x => {
    const orc = (D.orcamentos || []).find(o => o.id === x.escolha);
    if (!orc || _vpOrcTemContrato(orc)) return;
    x.c.orcamentoId = orc.id;
    x.c.vinculoExterno = true;
    if (!x.c.proposta && orc.numeroProposta) x.c.proposta = orc.numeroProposta;
    orc.contratoExternoId = x.c.id;
    n++;
  });
  sv('contratos');
  sv('orcamentos');
  closeM('mvp-vincular');
  alert2(n + ' proposta' + (n === 1 ? '' : 's') + ' vinculada' + (n === 1 ? '' : 's') + ' a contrato', 'success');
  if (typeof rContratos === 'function') rContratos();
}

// Desfaz (botão no orçamento): solta o contrato de fora
function desvincularContratoExterno(orcId) {
  const orc = (D.orcamentos || []).find(o => o.id === orcId);
  if (!orc || !orc.contratoExternoId) return;
  const c = (D.contratos || []).find(x => x.id === orc.contratoExternoId);
  const fazer = () => {
    if (c && c.orcamentoId === orc.id) { delete c.orcamentoId; delete c.vinculoExterno; sv('contratos'); }
    delete orc.contratoExternoId;
    sv('orcamentos');
    alert2('Vínculo desfeito', 'success');
    if (typeof orcView !== 'undefined' && orcView === 'detalhe' && typeof rOrcDetalhe === 'function') rOrcDetalhe();
    else if (typeof rOrcLista === 'function') rOrcLista();
  };
  if (typeof sisDialogo === 'function') sisDialogo('Desfazer o vínculo deste orçamento com o contrato de ' + ((c && c.nome) || 'fora do sistema') + '?', fazer, { ok: 'Desfazer' });
  else fazer();
}
