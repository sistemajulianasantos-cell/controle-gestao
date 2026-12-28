// ─── ORÇAMENTOS ─────────────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════

let orcView    = 'lista';  // 'lista' | 'detalhe'
let orcAtualId = null;
let orcDetTab  = 'calc';   // 'calc' | 'cardapio' | 'servicos' | 'proposta' | 'relatorio'
// Painel "Configurações" da Lista (modelos .docx, padrão do PDF, marcações) —
// fora da tela principal, só abre pelo botão (pedido dela 11-17).
let _orcConfigAberta = false;

function rOrcamento() {
  if (orcView === 'detalhe' && orcAtualId) rOrcDetalhe();
  else rOrcLista();
}

// ─── LISTA ──────────────────────────────────────────────────────────────────

function rOrcLista() {
  orcView = 'lista';
  const el = document.getElementById('orc-content');
  if (!el) return;
  // Orçamento salvo com data inválida (ex: "20227-09-11") pega a data da
  // Solicitação vinculada, se lá estiver certa (11-24).
  if (typeof dataValidaISO === 'function') {
    let corrigiu = false;
    (D.orcamentos || []).forEach(o => {
      if (!o.dataEvento || dataValidaISO(o.dataEvento)) return;
      const s = _orcSolVinculada(o);
      if (s && dataValidaISO(s.dataEvento)) { o.dataEvento = s.dataEvento; corrigiu = true; }
    });
    if (corrigiu) sv('orcamentos');
  }

  // Ordem em que foram feitos, o mais novo em cima (pedido dela 10-15 —
  // antes era pela data do evento e parecia sem ordem). Orçamento antigo sem
  // criadoEm usa a hora gravada no id (ORC + timestamp).
  const criado = o => o.criadoEm || (/^ORC(\d{13})/.test(o.id || '') ? new Date(Number(o.id.slice(3, 16))).toISOString() : '');
  const lista = (D.orcamentos || []).slice().sort((a,b) => criado(b).localeCompare(criado(a)));

  const tpl = D.propostaTemplateDocx;
  el.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;flex-wrap:wrap">
      <span style="font-size:16px;font-weight:600;color:var(--text)">Orçamentos de Eventos</span>
      <button class="btn-sm" onclick="_orcConfigAberta=!_orcConfigAberta;rOrcLista()"
        style="margin-left:auto;background:${_orcConfigAberta ? 'var(--blue-solid);color:#fff' : 'var(--bg3)'}">Configurações</button>
      <button class="btn btn-primary btn-sm" onclick="solAbrirFormNovoOrcamento()">+ Novo orçamento</button>
    </div>

    ${_orcConfigAberta ? `
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:14px 16px;margin-bottom:14px">
      <div style="display:flex;align-items:center;margin-bottom:12px">
        <span style="font-size:12px;font-weight:700;color:var(--text);text-transform:uppercase;letter-spacing:.5px">Configurações — valem para todos os orçamentos</span>
        <button class="btn-sm" onclick="_orcConfigAberta=false;rOrcLista()" style="background:var(--bg3);margin-left:auto">Fechar</button>
      </div>
      <div style="background:var(--bg3);border:1px solid var(--border);border-radius:var(--radius);padding:12px 16px;margin-bottom:8px;display:flex;align-items:center;gap:14px;flex-wrap:wrap">
        <span style="font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px">Modelo da proposta (.docx)</span>
        ${tpl
          ? `<span style="font-size:12px;color:var(--green)">✓ ${tpl.nome || 'modelo.docx'}${tpl.importadoEm ? ' · ' + new Date(tpl.importadoEm).toLocaleDateString('pt-BR') : ''}</span>`
          : `<span style="font-size:12px;color:var(--text3)">Nenhum modelo importado — a Proposta sai numa versão simplificada até você importar um.</span>`}
        ${tpl ? `<button class="btn-sm" onclick="baixarModeloDocx('proposta')" title="Baixa o modelo que o sistema está usando, pra editar e importar de novo" style="background:var(--bg2);margin-left:auto">Baixar modelo</button>` : ''}
        <label class="btn-sm" style="background:var(--bg2);cursor:pointer${tpl ? '' : ';margin-left:auto'}">
          ${tpl ? 'Substituir modelo' : 'Importar modelo'}
          <input type="file" accept=".docx" onchange="propostaImportarModelo(this)" style="display:none">
        </label>
      </div>
      ${typeof contratoModelosBarraHTML === 'function' ? contratoModelosBarraHTML() : ''}
      ${typeof propostaConfigGeralHTML === 'function' ? propostaConfigGeralHTML() : ''}
    </div>` : ''}

    ${!lista.length ? `
      <div style="text-align:center;padding:60px 20px;color:var(--text3)">
        <div style="font-size:36px;margin-bottom:12px">📋</div>
        <div style="margin-bottom:8px;font-size:14px">Nenhum orçamento cadastrado</div>
        <div style="font-size:12px">Crie um novo orçamento ou gere a partir de uma Solicitação de Orçamento</div>
      </div>` : `
    <div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:12px">
      <div style="flex:1;min-width:220px;max-width:380px">
        <label>Buscar</label>
        <input type="search" value="${String(_orcBusca).replace(/"/g, '&quot;')}" placeholder="Nº, cliente, tipo, observação..."
          oninput="_orcSetFiltro('busca',this.value)">
      </div>
      <div style="width:220px">
        <label>Tipo de evento</label>
        <select onchange="_orcSetFiltro('tipo',this.value)">${_orcTipoFiltroOptions()}</select>
      </div>
      <div style="width:200px">
        <label>Centro de custo</label>
        <select onchange="_orcSetFiltro('local',this.value)">
          <option value="">Todos</option>
          ${(typeof REGIOES_LOCAL !== 'undefined' ? REGIOES_LOCAL : []).map(r => `<option value="${r.key}"${_orcFiltroLocal === r.key ? ' selected' : ''}>${r.label}</option>`).join('')}
        </select>
      </div>
      <div style="width:170px">
        <label>Mês do evento</label>
        <select onchange="_orcSetFiltro('mes',this.value)">${_orcMesFiltroOptions()}</select>
      </div>
      <div style="width:100px">
        <label>Convidados de</label>
        <input type="number" min="0" value="${_orcConvMin}" placeholder="ex: 80" oninput="_orcSetFiltro('min',this.value)">
      </div>
      <div style="width:100px">
        <label>até</label>
        <input type="number" min="0" value="${_orcConvMax}" placeholder="ex: 120" oninput="_orcSetFiltro('max',this.value)">
      </div>
      <button class="btn btn-sm" id="orc-limpar-filtros" onclick="_orcLimparFiltros()" style="${_orcTemFiltro() ? '' : 'display:none'}">Limpar filtros</button>
    </div>
    <div id="orc-lista-res">${_orcListaCardsHTML(lista)}</div>`}`;
}

// Filtros da lista — todos valem juntos (pedido dela 10-15: "aniversário x
// idade para x convidados"). Guardados aqui pra não sumir ao voltar de um
// orçamento.
let _orcBusca = '', _orcFiltroTipo = '', _orcFiltroLocal = '', _orcFiltroMes = '', _orcConvMin = '', _orcConvMax = '';
function _orcTemFiltro() { return !!(String(_orcBusca).trim() || _orcFiltroTipo || _orcFiltroLocal || _orcFiltroMes || _orcConvMin !== '' || _orcConvMax !== ''); }
function _orcSetFiltro(campo, v) {
  if (campo === 'busca') _orcBusca = v;
  else if (campo === 'tipo') _orcFiltroTipo = v;
  else if (campo === 'local') _orcFiltroLocal = v;
  else if (campo === 'mes') _orcFiltroMes = v;
  else if (campo === 'min') _orcConvMin = v;
  else if (campo === 'max') _orcConvMax = v;
  const res = document.getElementById('orc-lista-res');
  if (!res) return;
  const criado = o => o.criadoEm || (/^ORC(\d{13})/.test(o.id || '') ? new Date(Number(o.id.slice(3, 16))).toISOString() : '');
  res.innerHTML = _orcListaCardsHTML((D.orcamentos || []).slice().sort((a,b) => criado(b).localeCompare(criado(a))));
  const bt = document.getElementById('orc-limpar-filtros');
  if (bt) bt.style.display = _orcTemFiltro() ? '' : 'none';
}
function _orcLimparFiltros() { _orcBusca = ''; _orcFiltroTipo = ''; _orcFiltroLocal = ''; _orcFiltroMes = ''; _orcConvMin = ''; _orcConvMax = ''; rOrcLista(); }

// Tipos de evento do cadastro; grupo com mais de um tipo (ex: Aniversário)
// ganha também a opção "todos do grupo" (valor "g:<grupo>").
function _orcTipoFiltroOptions() {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const tipos = (typeof getTiposEvento === 'function') ? getTiposEvento() : [];
  const porGrupo = {}, ordem = [];
  tipos.forEach(t => { const g = t.grupo || t.nome; if (!porGrupo[g]) { porGrupo[g] = []; ordem.push(g); } porGrupo[g].push(t); });
  const opt = (v, txt) => `<option value="${esc(v)}"${_orcFiltroTipo === v ? ' selected' : ''}>${esc(txt)}</option>`;
  return opt('', 'Todos os tipos') + ordem.map(g => {
    const itens = porGrupo[g];
    if (itens.length === 1) return opt(itens[0].id, itens[0].nome);
    return `<optgroup label="${esc(g)}">${opt('g:' + g, g + ' (todos)')}${itens.map(t => opt(t.id, t.nome)).join('')}</optgroup>`;
  }).join('');
}

// Meses (mês/ano) que têm evento nos orçamentos, em ordem de calendário, +
// "Sem data".
function _orcMesFiltroOptions() {
  const NOMES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const meses = [...new Set((D.orcamentos || []).map(o => String(o.dataEvento || '').slice(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort();
  const opt = (v, txt) => `<option value="${v}"${_orcFiltroMes === v ? ' selected' : ''}>${txt}</option>`;
  return opt('', 'Todos') + meses.map(m => opt(m, NOMES[Number(m.slice(5, 7)) - 1] + ' / ' + m.slice(0, 4))).join('') +
    ((D.orcamentos || []).some(o => !o.dataEvento) ? opt('sem', 'Sem data') : '');
}

function _orcTipoNome(o) {
  const t = (typeof buscarTipoEventoPorId === 'function') ? buscarTipoEventoPorId((o.calcParams || {}).tipoEvento) : null;
  return t ? [t.nome, t.grupo].filter(Boolean).join(' ') : ((o.calcParams || {}).tipoEvento || '');
}

// Busca: cada palavra precisa aparecer em algum campo (Nº, cliente, quem
// solicitou, tipo de evento, observação, serviços); palavra que é só número
// também vale se for exatamente o nº de convidados.
function _orcFiltrarBusca(lista) {
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const palavras = norm(_orcBusca).split(/\s+/).filter(Boolean);
  const min = _orcConvMin !== '' ? Number(_orcConvMin) : null;
  const max = _orcConvMax !== '' ? Number(_orcConvMax) : null;
  const tipos = (typeof getTiposEvento === 'function') ? getTiposEvento() : [];
  return lista.filter(o => {
    const conv = Number(o.convidados) || 0;
    if (min != null && conv < min) return false;
    if (max != null && conv > max) return false;
    if (_orcFiltroMes) {
      const mes = String(o.dataEvento || '').slice(0, 7);
      if (_orcFiltroMes === 'sem' ? !!mes : mes !== _orcFiltroMes) return false;
    }
    if (_orcFiltroLocal) {
      // Centro de custo = Local da Calculadora (chave antiga convertida sem gravar)
      const loc = (o.calcParams || {}).local || 'area_central';
      const mapa = (typeof _MAPA_LOCAL_ORCAMENTO_PARA_REGIAO !== 'undefined') ? _MAPA_LOCAL_ORCAMENTO_PARA_REGIAO : {};
      if ((mapa[loc] || loc) !== _orcFiltroLocal) return false;
    }
    if (_orcFiltroTipo) {
      const id = (o.calcParams || {}).tipoEvento;
      if (_orcFiltroTipo.startsWith('g:')) {
        const g = _orcFiltroTipo.slice(2);
        const t = tipos.find(x => x.id === id);
        if (!t || (t.grupo || t.nome) !== g) return false;
      } else if (id !== _orcFiltroTipo) return false;
    }
    if (!palavras.length) return true;
    const texto = norm([o.numeroProposta, o.nomeCliente, _orcNomeSolicitante(o), _orcTipoNome(o),
      _orcInfo(o, 'observacao'), _orcInfo(o, 'servicosOrcados')].join(' '));
    return palavras.every(p => texto.includes(p) || (/^\d+$/.test(p) && conv === Number(p)));
  });
}

function _orcListaCardsHTML(listaToda) {
  const lista = _orcFiltrarBusca(listaToda);
  if (!lista.length) return `<div style="text-align:center;padding:40px 20px;color:var(--text3);font-size:13px">Nenhum orçamento encontrado com esses filtros.</div>`;
  return `<div style="display:grid;gap:10px">
      ${lista.map(o => {
        // Valor = o mesmo da Calculadora (Pacote Completo e Essencial)
        const r = (typeof _orcCalcResumo === 'function') ? _orcCalcResumo(o) : null;
        const temValor = r && r.valorTotal > 0;
        return `
          <div onclick="abrirOrcDetalhe('${o.id}')"
               style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);
                      padding:14px 18px;cursor:pointer;display:flex;gap:16px;align-items:center;
                      flex-wrap:wrap;transition:.15s" onmouseover="this.style.borderColor='var(--border2)'"
               onmouseout="this.style.borderColor='var(--border)'">
            <div style="flex:1;min-width:160px">
              <div style="font-weight:600;color:var(--text);font-size:14px">
                ${o.numeroProposta ? `<span style="font-family:var(--mono);font-size:11px;color:var(--text3);font-weight:400;margin-right:6px">${o.numeroProposta}</span>` : ''}${o.nomeCliente||'Sem nome'}${(() => { const n = _orcNomeSolicitante(o); return n && n !== o.nomeCliente ? `<span style="font-weight:400;color:var(--text2)"> · ${n}</span>` : ''; })()}
              </div>
              <div style="font-size:11px;color:var(--text3);margin-top:2px">
                ${fd(o.dataEvento)||'sem data'}
                ${o.convidados ? ' · '+o.convidados+' conv.' : ''}
              </div>
              ${_orcCriadoTexto(o) ? `<div style="font-size:10px;color:var(--text3);margin-top:2px">${_orcCriadoTexto(o)}</div>` : ''}
            </div>
            <div style="text-align:right">
              <div style="font-size:10px;color:var(--blue);text-transform:uppercase;margin-bottom:2px">Pacote Essencial</div>
              <div style="font-family:var(--mono);font-size:14px;color:var(--blue);font-weight:600">${temValor ? fR(r.valorTotalEssencial) : '—'}</div>
              <div style="font-size:10px;color:var(--text3)">${temValor && r.porPessoaEssencial ? fR(r.porPessoaEssencial)+' / pessoa' : ''}</div>
            </div>
            <div style="text-align:right">
              <div style="font-size:10px;color:var(--green);text-transform:uppercase;margin-bottom:2px">Pacote Completo</div>
              <div style="font-family:var(--mono);font-size:14px;color:var(--green);font-weight:600">${temValor ? fR(r.valorTotal) : '—'}</div>
              <div style="font-size:10px;color:var(--text3)">${temValor && r.porPessoa ? fR(r.porPessoa)+' / pessoa' : ''}</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px">
              ${temValor ? '' : `<span style="background:var(--bg3);color:var(--text3);font-size:9px;padding:2px 7px;border-radius:3px">Sem cálculo</span>`}
              <button class="btn-sm" onclick="event.stopPropagation();clonarOrc('${o.id}')" title="Criar um novo orçamento igual a este" style="background:var(--bg3)">Clonar</button>
              ${typeof orcContratoBotaoHTML === 'function' ? orcContratoBotaoHTML(o, true) : ''}
            </div>
          </div>`;
      }).join('')}
    </div>`;
}

// Quem está logado (nome cadastrado na senha — Segurança → Senhas; sem nome,
// o perfil). Gravado em criadoPor ao criar o orçamento.
function _orcUsuarioAtual() {
  const nome = (typeof nomeUsuarioDaSenha === 'function' && typeof senhaHashAtual !== 'undefined') ? nomeUsuarioDaSenha(senhaHashAtual) : '';
  if (nome) return nome;
  const labels = { admin: 'Administrador', financeiro: 'Financeiro', operacional: 'Operacional' };
  return (typeof perfilAtual !== 'undefined' && perfilAtual) ? (labels[perfilAtual] || perfilAtual) : '';
}

// "Criado em 07/10/2026 às 14:32 por Juliana" — orçamento antigo não tem
// criadoPor (só a data).
function _orcCriadoTexto(o) {
  const iso = o.criadoEm || (/^ORC(\d{13})/.test(o.id || '') ? new Date(Number(o.id.slice(3, 16))).toISOString() : '');
  if (!iso) return '';
  const d = new Date(iso);
  const data = d.toLocaleDateString('pt-BR') + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return 'Criado em ' + data + (o.criadoPor ? ' por ' + o.criadoPor : '');
}

// Nomes cadastrados nas senhas (Segurança) — pra marcar quem criou um
// orçamento antigo, que não gravou criadoPor.
function _orcNomesUsuarios() {
  const nomes = Object.values(D.senhas || {}).map(e => (e && typeof e === 'object' && e.n) ? String(e.n).trim() : '').filter(Boolean);
  return [...new Set(nomes)].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

function orcSetCriadoPor(id, nome) {
  const o = (D.orcamentos || []).find(x => x.id === id);
  if (!o || !nome) return;
  o.criadoPor = nome;
  sv('orcamentos');
  rOrcDetalhe();
}

// ─── DETALHE ─────────────────────────────────────────────────────────────────

function abrirOrcDetalhe(id) {
  orcView = 'detalhe';
  orcAtualId = id;
  orcDetTab  = 'calc';
  // Abre já com os valores atuais dos cadastros/regras (sem botão "Atualizar")
  try { _orcAtualizarValores((D.orcamentos || []).find(o => o.id === id)); }
  catch (e) { console.error('Erro ao atualizar valores do orçamento:', e); }
  rOrcDetalhe();
}

function setOrcTab(tab) {
  orcDetTab = tab;
  rOrcDetalhe();
}

function rOrcDetalhe() {
  const el = document.getElementById('orc-content');
  if (!el) return;

  const orc = (D.orcamentos||[]).find(o => o.id === orcAtualId);
  if (!orc) { rOrcLista(); return; }

  const esc = v => String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
  const campo = 'font-size:12px;padding:5px 8px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius)';

  const lbl = 'font-size:10px;font-weight:600;color:var(--text3);text-transform:uppercase;display:block;margin-bottom:3px';
  const sol = _orcSolVinculada(orc);
  // Achou pelo Nº (sem vínculo gravado) → grava o vínculo, senão a
  // solicitação continuaria oferecendo "Gerar Orçamento" e duplicaria.
  if (sol && sol.orcamentoId !== orc.id && !_orcSolTemOrc(sol)) { sol.orcamentoId = orc.id; sv('solicitacoesOrcamento'); }
  const nomeSolicitante = _orcNomeSolicitante(orc);
  const info = c => esc(_orcInfo(orc, c));
  // Sem solicitação vinculada: lista as que ainda não têm orçamento, pra ela
  // escolher a certa (mais recentes primeiro).
  const solsLivres = sol ? [] : (D.solicitacoesOrcamento || []).filter(s => !_orcSolTemOrc(s))
    .sort((a, b) => ((typeof _solChaveNumero === 'function' ? _solChaveNumero(b.numero) : 0) || 0) - ((typeof _solChaveNumero === 'function' ? _solChaveNumero(a.numero) : 0) || 0));
  const rotuloSol = s => [s.numero, s.cliente || s.solicitadoPor, s.tipoEvento, s.dataEvento ? fd(s.dataEvento) : '', s.pax ? s.pax + ' pax' : ''].filter(Boolean).join(' · ');
  const txt = (c, rotulo, ph, largo) => `
      <div${largo ? ' style="grid-column:span 2"' : ''}>
        <label style="${lbl}">${rotulo}</label>
        <input type="text" value="${info(c)}" placeholder="${ph||''}" onchange="orcSetInfo('${orc.id}','${c}',this.value)" style="${campo};width:100%">
      </div>`;

  // Cabeçalho = dados do evento editáveis (substitui a antiga aba Evento,
  // removida 2026-09-29). Local/Tipo/Temporada ficam nos Parâmetros do evento
  // da Calculadora. Os dados de contato/pedido (solicitado por, contato, local,
  // hora, serviços, bebidas, obs.) são os da Solicitação de Orçamento
  // vinculada — editar aqui grava lá, pra nunca ficarem diferentes.
  el.innerHTML = `
    <!-- Cabeçalho -->
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap">
      <button class="btn-sm" onclick="rOrcLista()" style="background:var(--bg3)">← Voltar</button>
      ${orc.numeroProposta ? `<span style="font-family:var(--mono);font-size:12px;color:var(--text3)">${esc(orc.numeroProposta)}</span>` : ''}
      <span style="font-weight:600;font-size:15px;color:var(--text)">${esc(orc.nomeCliente||'Sem nome')}</span>
      ${nomeSolicitante && nomeSolicitante !== orc.nomeCliente ? `<span style="font-size:14px;color:var(--text2)">· ${esc(nomeSolicitante)}</span>` : ''}
      ${sol ? `<span style="font-size:11px;color:var(--text3)">(da Solicitação de Orçamento)</span>
      <button class="btn-sm" onclick="if(confirm('Trocar cliente, data, convidados, contato, centro de custo e tipo de evento pelos da Solicitação?'))orcVincularSolicitacao('${orc.id}','${sol.id}')" title="Copia de novo os dados da Solicitação para o cabeçalho" style="background:var(--bg3)">Puxar dados da Solicitação</button>` : ''}
      ${_orcCriadoTexto(orc) ? `<span style="font-size:11px;color:var(--text3);margin-left:auto">${esc(_orcCriadoTexto(orc))}</span>` : ''}
      ${!orc.criadoPor ? `<select onchange="orcSetCriadoPor('${orc.id}',this.value)" title="Orçamento antigo: não registrou quem criou" style="${campo};width:auto;font-size:11px;padding:3px 6px${_orcCriadoTexto(orc) ? '' : ';margin-left:auto'}">
        <option value="">por quem? (escolher)</option>
        ${_orcNomesUsuarios().map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}
      </select>` : ''}
      <button class="btn-sm" onclick="propostaAbrirAjustes('${orc.id}')" title="Número, opcionais e o que aparece na proposta deste orçamento" style="background:var(--bg3)">Ajustes da proposta</button>
      <button class="btn-sm" onclick="clonarOrc('${orc.id}')" title="Criar um novo orçamento igual a este" style="background:var(--bg3)">Clonar</button>
      ${typeof orcContratoBotaoHTML === 'function' ? orcContratoBotaoHTML(orc, false) : ''}
    </div>
    ${!sol ? `
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:var(--bg3);border:1px dashed var(--border2);border-radius:var(--radius);padding:8px 12px;margin-bottom:10px;font-size:12px;color:var(--text3)">
      Este orçamento não está ligado a uma Solicitação de Orçamento.
      ${solsLivres.length ? `
      <select onchange="if(this.value)orcVincularSolicitacao('${orc.id}',this.value)" style="${campo};min-width:260px;max-width:480px">
        <option value="">Vincular à solicitação...</option>
        ${solsLivres.map(s => `<option value="${s.id}">${esc(rotuloSol(s))}</option>`).join('')}
      </select>` : 'Nenhuma solicitação livre para vincular.'}
      <button class="btn-sm" onclick="solRegistrarOrcamentoId('${orc.id}')" title="Cria o pedido em Solicitação de Orçamento com os dados deste orçamento (mesmo Nº)" style="background:var(--bg2)">Registrar como novo pedido</button>
    </div>` : ''}
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:12px 14px;margin-bottom:14px">
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;margin-bottom:10px">
        <div style="grid-column:span 2">
          <label style="${lbl}">Cliente / evento</label>
          <input type="text" value="${esc(orc.nomeCliente)}" onchange="orcSetCabecalho('${orc.id}','nomeCliente',this.value)"
            style="${campo};width:100%;font-weight:600">
        </div>
        ${txt('solicitadoPor', 'Solicitado por', 'Quem pediu o orçamento')}
        ${txt('contato', 'Contato', '(31) 99999-9999')}
        <div>
          <label style="${lbl}">Data do evento</label>
          <input type="date" value="${esc(orc.dataEvento)}" onchange="orcSetCabecalho('${orc.id}','dataEvento',this.value)" style="${campo};width:100%">
        </div>
        <div>
          <label style="${lbl}">Convidados</label>
          <input type="number" min="1" value="${esc(orc.convidados)}" onchange="orcSetCabecalho('${orc.id}','convidados',this.value)" style="${campo};width:100%">
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px">
        ${txt('localEvento', 'Local do evento', 'Nome do espaço / endereço', true)}
        ${txt('hora', 'Hora', 'Ex: 06:00')}
        ${txt('servicosOrcados', 'Serviços orçados', '')}
        ${txt('bebidas', 'Bebidas', '')}
        ${txt('observacao', 'Observação', '')}
      </div>
    </div>

    <!-- Abas -->
    <div style="display:flex;gap:6px;margin-bottom:14px;flex-wrap:wrap">
      <button class="sort-btn ${orcDetTab==='calc'?'active':''}" onclick="setOrcTab('calc')">📊 Calculadora</button>
      <button class="sort-btn ${orcDetTab==='cardapio'?'active':''}" onclick="setOrcTab('cardapio')">🍹 Cardápio</button>
      <button class="sort-btn ${orcDetTab==='servicos'?'active':''}" onclick="setOrcTab('servicos')">➕ Serviços</button>
      <button class="sort-btn ${orcDetTab==='proposta'?'active':''}" onclick="setOrcTab('proposta')">📄 Proposta</button>
      <button class="sort-btn ${orcDetTab==='relatorio'?'active':''}" onclick="setOrcTab('relatorio')">Relatório</button>
    </div>

    <div id="orc-det-content"></div>`;

  _rTabContent();
}

// ─── ABA ORÇADO VS REAL ───────────────────────────────────────────────────────

function _rOrcRealContent(orc) {
  const el = document.getElementById('orc-det-content');
  if (!el) return;

  const itens     = orc.itens || [];
  const totalOrc  = itens.reduce((s,i) => s+(i.totalOrc||0), 0);
  const totalReal = itens.reduce((s,i) => s+(i.totalReal||0), 0);
  const diff      = totalReal - totalOrc;

  const catMap = {};
  itens.forEach(i => {
    const c = i.categoria || 'Outros';
    if (!catMap[c]) catMap[c] = { orc:0, real:0 };
    catMap[c].orc  += i.totalOrc||0;
    catMap[c].real += i.totalReal||0;
  });

  if (!itens.length) {
    el.innerHTML = `
      <div style="text-align:center;padding:48px;color:var(--text3)">
        <div style="font-size:28px;margin-bottom:10px">📥</div>
        <div style="margin-bottom:14px">Nenhum item. Importe o Excel ou adicione manualmente.</div>
        <button class="btn btn-primary" onclick="abrirImportOrc('${orc.id}')">📥 Importar orçamento do Excel</button>
      </div>`;
    return;
  }

  el.innerHTML = `
    <div class="sec">
      <div class="sec-head">
        <span class="sec-title">Itens — Orçado vs Real</span>
        <span style="font-size:11px;color:var(--text3)">Preencha Qtd Real e Preço Real para cada item</span>
      </div>
      <div style="overflow-x:auto">
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <thead>
            <tr style="border-bottom:2px solid var(--border2);font-size:10px;text-transform:uppercase;letter-spacing:.3px">
              <th style="padding:8px 10px;text-align:left;font-weight:500;color:var(--text3)">Produto</th>
              <th style="padding:8px 6px;text-align:left;font-weight:500;color:var(--text3)">Cat.</th>
              <th style="padding:8px 6px;text-align:right;font-weight:600;color:var(--blue)">Qtd Orc</th>
              <th style="padding:8px 6px;text-align:right;font-weight:600;color:var(--blue)">Preço Orc</th>
              <th style="padding:8px 6px;text-align:right;font-weight:600;color:var(--blue)">Total Orc</th>
              <th style="padding:8px 6px;text-align:right;font-weight:600;color:var(--green)">Qtd Real</th>
              <th style="padding:8px 6px;text-align:right;font-weight:600;color:var(--green)">Preço Real</th>
              <th style="padding:8px 6px;text-align:right;font-weight:600;color:var(--green)">Total Real</th>
              <th style="padding:8px 6px;text-align:right;font-weight:500;color:var(--text3)">Diferença</th>
              <th style="padding:8px 6px"></th>
            </tr>
          </thead>
          <tbody>
            ${[...itens]
              .sort((a,b) => ((b.totalReal||0)-(b.totalOrc||0)) - ((a.totalReal||0)-(a.totalOrc||0)))
              .map(item => {
                const d = item.totalReal != null ? (item.totalReal||0)-(item.totalOrc||0) : null;
                const rowBg = d != null && d > 0 ? 'background:var(--red-bg);' : '';
                return `
                <tr style="border-bottom:1px solid var(--border);${rowBg}">
                  <td style="padding:6px 10px;font-weight:500;color:var(--text);max-width:200px">${item.nome}</td>
                  <td style="padding:6px 6px"><span class="badge b-blue" style="font-size:9px">${item.categoria||'—'}</span></td>
                  <td style="padding:6px 6px;text-align:right;font-family:var(--mono);color:var(--blue)">${item.qtdOrc??'—'}</td>
                  <td style="padding:6px 6px;text-align:right;font-family:var(--mono);color:var(--blue)">${item.precoUnitOrc?fR(item.precoUnitOrc):'—'}</td>
                  <td style="padding:6px 6px;text-align:right;font-family:var(--mono);font-weight:600;color:var(--blue)">${item.totalOrc?fR(item.totalOrc):'—'}</td>
                  <td style="padding:4px 6px;text-align:right">
                    <input type="number" value="${item.qtdReal??''}" placeholder="—" min="0" step="0.01"
                      onchange="atualizarItemOrc('${orc.id}','${item.id}','qtdReal',this.value)"
                      style="width:65px;text-align:right;font-family:var(--mono);font-size:12px;padding:4px 5px;background:var(--bg3);border:1px solid var(--border2);color:var(--green);border-radius:4px">
                  </td>
                  <td style="padding:4px 6px;text-align:right">
                    <input type="number" value="${item.precoUnitReal??''}" placeholder="—" min="0" step="0.01"
                      onchange="atualizarItemOrc('${orc.id}','${item.id}','precoUnitReal',this.value)"
                      style="width:80px;text-align:right;font-family:var(--mono);font-size:12px;padding:4px 5px;background:var(--bg3);border:1px solid var(--border2);color:var(--green);border-radius:4px">
                  </td>
                  <td style="padding:6px 6px;text-align:right;font-family:var(--mono);font-weight:600;color:${item.totalReal!=null&&item.totalReal>0?'var(--green)':'var(--text3)'}">
                    ${item.totalReal!=null ? fR(item.totalReal) : '—'}
                  </td>
                  <td style="padding:6px 6px;text-align:right;font-family:var(--mono);font-weight:600;color:${d===null?'var(--text3)':d>0?'var(--red)':d<0?'var(--green)':'var(--text3)'}">
                    ${d===null ? '—' : (d>=0?'+':'')+fR(d)}
                  </td>
                  <td style="padding:6px 6px;text-align:center">
                    <button class="btn-sm btn-red" onclick="excluirItemOrc('${orc.id}','${item.id}')" title="Remover">✕</button>
                  </td>
                </tr>`;
              }).join('')}
            <tr style="border-top:2px solid var(--border2);background:var(--bg3);font-weight:700">
              <td colspan="4" style="padding:8px 10px;font-size:11px;color:var(--text3);text-transform:uppercase">Total Geral</td>
              <td style="padding:8px 6px;text-align:right;font-family:var(--mono);color:var(--blue)">${fR(totalOrc)}</td>
              <td colspan="2"></td>
              <td style="padding:8px 6px;text-align:right;font-family:var(--mono);color:var(--green)">${totalReal>0?fR(totalReal):'—'}</td>
              <td style="padding:8px 6px;text-align:right;font-family:var(--mono);color:${diff>0?'var(--red)':diff<0?'var(--green)':'var(--text3)'}">
                ${totalReal>0?(diff>=0?'+':'')+fR(diff):'—'}
              </td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    ${Object.keys(catMap).length > 1 ? `
    <div class="sec" style="margin-top:12px">
      <div class="sec-head"><span class="sec-title">Resumo por categoria</span></div>
      <div style="overflow-x:auto">
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <thead><tr style="border-bottom:1px solid var(--border2);font-size:10px;text-transform:uppercase">
            <th style="padding:7px 10px;text-align:left;font-weight:500;color:var(--text3)">Categoria</th>
            <th style="padding:7px 10px;text-align:right;font-weight:600;color:var(--blue)">Total Orc</th>
            <th style="padding:7px 10px;text-align:right;font-weight:600;color:var(--green)">Total Real</th>
            <th style="padding:7px 10px;text-align:right;font-weight:500;color:var(--text3)">Diferença</th>
            <th style="padding:7px 10px;text-align:right;font-weight:500;color:var(--text3)">% do total orc</th>
          </tr></thead>
          <tbody>
            ${Object.entries(catMap).sort((a,b)=>b[1].orc-a[1].orc).map(([cat,v])=>{
              const d = v.real - v.orc;
              const pct = totalOrc > 0 ? ((v.orc/totalOrc)*100).toFixed(0) : 0;
              return `<tr style="border-bottom:1px solid var(--border)">
                <td style="padding:7px 10px"><span class="badge b-blue" style="font-size:10px">${cat}</span></td>
                <td style="padding:7px 10px;text-align:right;font-family:var(--mono);color:var(--blue)">${fR(v.orc)}</td>
                <td style="padding:7px 10px;text-align:right;font-family:var(--mono);color:var(--green)">${v.real>0?fR(v.real):'—'}</td>
                <td style="padding:7px 10px;text-align:right;font-family:var(--mono);font-weight:600;color:${d>0?'var(--red)':d<0?'var(--green)':'var(--text3)'}">
                  ${v.real>0?(d>=0?'+':'')+fR(d):'—'}
                </td>
                <td style="padding:7px 10px;text-align:right;color:var(--text3)">${pct}%</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>` : ''}`;
}

// ─── CRIAR ORÇAMENTO ─────────────────────────────────────────────────────────

function abrirModalNovoOrcamento() {
  const sel = document.getElementById('orc-m-tipo');
  if (sel) {
    sel.innerHTML = tiposEventoOptionsHtml(sel.value);
  }
  const num = document.getElementById('orc-m-numero');
  if (num) num.value = typeof _solProximoNumero === 'function' ? _solProximoNumero() : '';
  // Perguntas de Taxas e adicionais — resposta padrão vem do cadastro
  // (Preços do Orçamento → Taxas e adicionais; pausado = vem "Não").
  const adEl = document.getElementById('orc-m-adic');
  if (adEl && typeof getOrcAdicionais === 'function') {
    const a = getOrcAdicionais();
    const simNao = (id, label, sim) => `<div><label class="lbl">${label}</label>
      <select id="${id}" class="inp"><option value="1"${sim ? ' selected' : ''}>Sim</option><option value="0"${sim ? '' : ' selected'}>Não</option></select></div>`;
    const pcts = (a.horaExtra.opcoesPct || [10, 20]);
    adEl.innerHTML =
      simNao('orc-m-imposto',   `Inclui imposto / NF? (${a.imposto.pct}%)`, a.imposto.ativo) +
      simNao('orc-m-comissao',  `Inclui comissão? (${a.comissao.pct}%)`, a.comissao.ativo) +
      simNao('orc-m-cerimonia', `Cerimônia no local? (+R$ ${a.cerimonia.valor}/colaborador)`, false) +
      `<div><label class="lbl">Horas extras contratadas</label>
        <div style="display:flex;gap:6px"><input id="orc-m-horas" class="inp" type="number" min="0" step="1" value="0" style="flex:1">
        <select id="orc-m-pcthora" class="inp" style="width:90px" title="% sobre o valor, por hora">
          ${pcts.map(p => `<option value="${p}"${Number(p) === Number(a.horaExtra.pct) ? ' selected' : ''}>${p}%</option>`).join('')}
        </select></div></div>`;
  }
  document.getElementById('m-novo-orc').style.display = 'flex';
}

function criarOrcamento() {
  const nome = document.getElementById('orc-m-cliente')?.value?.trim();
  if (!nome) { alert2('Informe o nome do cliente/evento.', 'error'); return; }
  const conv = parseInt(document.getElementById('orc-m-conv')?.value) || 0;
  if (!conv) { alert2('Informe o número de convidados.', 'error'); return; }
  if (!D.orcamentos) D.orcamentos = [];
  const id = 'ORC' + Date.now();
  const local      = document.getElementById('orc-m-local')?.value || 'area_central';
  const tipoEvento = document.getElementById('orc-m-tipo')?.value  || 'outros';

  D.orcamentos.push({
    id,
    nomeCliente:  nome,
    dataEvento:   document.getElementById('orc-m-data')?.value || '',
    convidados:   conv,
    telefone:     '',
    numeroProposta: (document.getElementById('orc-m-numero')?.value || '').trim() ||
      (typeof _solProximoNumero === 'function' ? _solProximoNumero() : ''),
    criadoEm:     new Date().toISOString(),
    criadoPor:    _orcUsuarioAtual(),
    itens:      [],
    calcItens:  [],
    insumos:    [],
    servicos:   [],
    calcParams: {
      local,
      tipoEvento,
      temporada: 'baixa',
      cfVas:    'padrao',
      cfCond:   'padrao',
      cfCI:     'normal',
      cfPerda:  'padrao',
      margemSeguranca: 10,
      margemLucro:     30,
      adic: (typeof _orcAdicInicial === 'function') ? _orcAdicInicial({
        imposto:   document.getElementById('orc-m-imposto')?.value === '1',
        comissao:  document.getElementById('orc-m-comissao')?.value === '1',
        cerimonia: document.getElementById('orc-m-cerimonia')?.value === '1',
        horas:     document.getElementById('orc-m-horas')?.value,
        pctHora:   document.getElementById('orc-m-pcthora')?.value,
      }) : null,
    }
  });
  sv('orcamentos');
  // Já entra com o cardápio sugerido daquele Tipo de Evento (se houver
  // algum configurado em Cálculos do Orçamento) — evita ter que escolher
  // coquetel por coquetel toda vez; ela só ajusta se o cliente pedir algo
  // diferente. Em try/catch: o orçamento já foi criado e salvo na linha
  // acima — um erro aqui (cardápio sugerido) não pode travar a tela nem
  // impedir ela de ver/abrir o orçamento que acabou de criar.
  try {
    if (typeof orcAplicarSugestaoCardapio === 'function') orcAplicarSugestaoCardapio(id, { silencioso: true });
  } catch (e) {
    console.error('Erro ao aplicar cardápio sugerido no orçamento novo:', e);
  }
  document.getElementById('m-novo-orc').style.display = 'none';
  ['orc-m-cliente','orc-m-data','orc-m-conv'].forEach(fid => {
    const el = document.getElementById(fid); if (el) el.value = '';
  });
  abrirOrcDetalhe(id);
}

// ─── ADICIONAR ITEM MANUAL ────────────────────────────────────────────────────

function abrirAddItemOrc(orcId) {
  document.getElementById('orc-add-orcid').value = orcId;
  ['orc-add-nome','orc-add-cat','orc-add-qtdorc','orc-add-preco','orc-add-qtdreal'].forEach(id => {
    const el = document.getElementById(id); if (el) el.value = '';
  });
  document.getElementById('orc-add-preco-ref').textContent = '';
  document.getElementById('m-add-orc-item').style.display = 'flex';
}

function orcAddAutoFill() {
  const nome = document.getElementById('orc-add-nome')?.value?.trim();
  if (!nome) return;
  const match = (typeof nomes !== 'undefined' ? nomes : [])
    .find(n => n.toLowerCase() === nome.toLowerCase() ||
               n.toLowerCase().includes(nome.toLowerCase()) ||
               nome.toLowerCase().includes(n.toLowerCase()));
  if (match) {
    if (typeof MAR !== 'undefined' && MAR[match])
      document.getElementById('orc-add-cat').value = MAR[match].cat || '';
    const precoRef = _orcPrecoInsumo(match);
    if (precoRef) {
      document.getElementById('orc-add-preco-ref').textContent = '← Preço cadastrado: ' + fR(precoRef);
    }
  }
}

function salvarAddItemOrc() {
  const orcId = document.getElementById('orc-add-orcid')?.value;
  const nome  = document.getElementById('orc-add-nome')?.value?.trim();
  if (!nome) { alert('Informe o nome do produto.'); return; }

  const orc = (D.orcamentos||[]).find(o => o.id === orcId);
  if (!orc) return;

  const qtdOrc      = parseFloat(document.getElementById('orc-add-qtdorc')?.value) || 0;
  const precoUnitOrc= parseFloat(document.getElementById('orc-add-preco')?.value)  || 0;
  const categoria   = document.getElementById('orc-add-cat')?.value?.trim() || '';
  const totalOrc    = Math.round(qtdOrc * precoUnitOrc * 100) / 100;

  // Tenta cruzar com cadastro
  const match = (typeof nomes !== 'undefined' ? nomes : [])
    .find(n => n.toLowerCase() === nome.toLowerCase() ||
               n.toLowerCase().includes(nome.toLowerCase()));
  const nomeFinal = match || nome;
  const cat = categoria || (typeof MAR !== 'undefined' && MAR[nomeFinal] ? MAR[nomeFinal].cat : '');
  const precoRef = D.precos?.[nomeFinal]?.custo || null;

  if (!orc.itens) orc.itens = [];
  orc.itens.push({
    id: 'OI' + Date.now() + Math.random().toString(36).slice(2,4),
    nome: nomeFinal,
    categoria: cat,
    unidade: 'un',
    qtdOrc, precoUnitOrc, totalOrc,
    qtdReal: null,
    precoUnitReal: precoRef,
    totalReal: null,
    diferenca: null
  });

  // Produto novo não cadastrado → oferecer adicionar
  if (!D.precos?.[nomeFinal] && precoUnitOrc > 0) {
    if (confirm(`"${nomeFinal}" não está no cadastro de preços.\nAdicionar com custo ${fR(precoUnitOrc)}?`)) {
      if (!D.precos) D.precos = {};
      if (!D.precos[nomeFinal]) D.precos[nomeFinal] = {};
      D.precos[nomeFinal].custo = precoUnitOrc;
      sv('precos');
    }
  }

  sv('orcamentos');
  document.getElementById('m-add-orc-item').style.display = 'none';
  rOrcDetalhe();
}

// ─── ATUALIZAR ITEM (VALORES REAIS) ──────────────────────────────────────────

function atualizarItemOrc(orcId, itemId, campo, valor) {
  const orc  = (D.orcamentos||[]).find(o => o.id === orcId);
  if (!orc) return;
  const item = (orc.itens||[]).find(i => i.id === itemId);
  if (!item) return;

  item[campo] = valor !== '' ? parseFloat(valor) : null;

  // Recalcular totais
  if (item.qtdReal != null && item.precoUnitReal != null) {
    item.totalReal = Math.round(item.qtdReal * item.precoUnitReal * 100) / 100;
    item.diferenca = Math.round((item.totalReal - (item.totalOrc||0)) * 100) / 100;
  } else {
    item.totalReal = null;
    item.diferenca = null;
  }

  // Preço real diferente do cadastro → oferecer atualizar
  if (campo === 'precoUnitReal' && item.precoUnitReal != null && item.nome) {
    const precoAtual = D.precos?.[item.nome]?.custo;
    if (precoAtual != null && Math.abs(precoAtual - item.precoUnitReal) > 0.01) {
      if (confirm(`Preço de "${item.nome}" mudou:\n${fR(precoAtual)} → ${fR(item.precoUnitReal)}\n\nAtualizar no cadastro de preços?`)) {
        if (!D.precos[item.nome]) D.precos[item.nome] = {};
        D.precos[item.nome].custo = item.precoUnitReal;
        sv('precos');
        alert2('Preço atualizado no cadastro!');
      }
    }
  }

  sv('orcamentos');
  // Atualiza só os totais sem re-renderizar a tabela toda (mantém foco no input)
  _atualizarTotaisOrc(orc);
}

function _atualizarTotaisOrc(orc) {
  const itens     = orc.itens || [];
  const totalOrc  = itens.reduce((s,i) => s+(i.totalOrc||0), 0);
  const totalReal = itens.reduce((s,i) => s+(i.totalReal||0), 0);
  // Re-renderiza só a linha da diferença e os cards — evita perder foco
  // Para simplicidade, chamamos rOrcDetalhe com um flag (ou só recarregamos após blur)
  // Aqui salvamos e confiamos no próximo render completo
}

// ─── CLONAR ──────────────────────────────────────────────────────────────────
// Novo orçamento igual a um existente (cardápio, insumos, serviços, convidados,
// parâmetros da Calculadora — inclusive o centro de custo, que ela ajusta lá).
// Sai com Nº novo e o cabeçalho do cliente em branco (nome, data, contato,
// local, hora, serviços, bebidas, obs.) e sem Solicitação vinculada: é outro
// evento. Ao vincular uma Solicitação, o cabeçalho vem todo dela.
//
// Clonar abre o mesmo formulário da Solicitação (Cliente/noivos, Contato,
// data...) — pedido dela 10-15: o clone ficava sem esses campos e não aparecia
// na lista de Solicitações. Ao salvar (ou escolher uma Solicitação já
// cadastrada), _orcClonarParaSolicitacao cria a cópia já ligada a ela.
function clonarOrc(id) {
  if (!(D.orcamentos || []).some(o => o.id === id)) return;
  if (typeof solAbrirFormClonar === 'function') solAbrirFormClonar(id);
}

function _orcClonarParaSolicitacao(origId, sol) {
  const orig = (D.orcamentos || []).find(o => o.id === origId);
  if (!orig || !sol) return;
  const copia = _orcCopiaClone(orig);
  D.orcamentos.push(copia);
  // Cabeçalho vem todo da solicitação (mesma regra do "Vincular")
  orcVincularSolicitacao(copia.id, sol.id, { semRender: true });
  alert2('Orçamento clonado de "' + (orig.nomeCliente || 'Sem nome') + '".', 'success');
  go('orcamento');
  setTimeout(() => abrirOrcDetalhe(copia.id), 50);
}

function _orcCopiaClone(orig) {
  const copia = JSON.parse(JSON.stringify(orig));
  let t = Date.now();
  while ((D.orcamentos || []).some(o => o.id === 'ORC' + t)) t++;
  const novoId = 'ORC' + t;
  copia.id = novoId;
  copia.nomeCliente = '';
  copia.numeroProposta = typeof _solProximoNumero === 'function' ? _solProximoNumero() : '';
  copia.dataEvento = '';
  copia.telefone = '';
  copia.criadoEm = new Date().toISOString();
  delete copia.propostaGeradaEm; // clone ainda não teve proposta gerada
  copia.criadoPor = _orcUsuarioAtual();
  // A duração da festa vinha da Hora do cabeçalho — guarda na Calculadora
  // pra o valor não mudar com a Hora em branco.
  const horas = typeof _orcHorasCabecalho === 'function' ? _orcHorasCabecalho(orig) : null;
  if (horas != null && copia.calcParams && copia.calcParams.adic) {
    copia.calcParams.adic.horaExtra = Object.assign({}, copia.calcParams.adic.horaExtra, { duracao: horas });
  }
  ['solicitadoPor', 'homenageados', 'contatoCliente', 'localEvento', 'observacao', 'hora', 'servicosOrcados', 'bebidas'].forEach(c => { delete copia[c]; });
  if (!D.orcamentos) D.orcamentos = [];
  return copia;
}

// Orçamento não se exclui (pedido dela 10-22) — o botão ✕ da lista saiu.

function excluirItemOrc(orcId, itemId) {
  const orc = (D.orcamentos||[]).find(o => o.id === orcId);
  if (!orc) return;
  orc.itens = (orc.itens||[]).filter(i => i.id !== itemId);
  sv('orcamentos');
  rOrcDetalhe();
}

// ─── IMPORTAR EXCEL ───────────────────────────────────────────────────────────
// Formato esperado (colado do Excel, separado por Tab):
// Produto  |  Qtd Orçada  |  Preço Unit Orçado
// -----------------------------------------------

function abrirImportOrc(orcId) {
  document.getElementById('orc-imp-orcid').value = orcId;
  document.getElementById('orc-imp-area').value  = '';
  document.getElementById('orc-imp-preview').innerHTML = '';
  document.getElementById('orc-imp-info').textContent  = '';
  document.getElementById('m-import-orc').style.display = 'flex';
}

function _parsearLinhasExcel() {
  const texto = document.getElementById('orc-imp-area')?.value || '';
  const itens = [];
  const linhas = texto.trim().split('\n').filter(l => l.trim());

  for (const linha of linhas) {
    const cols = linha.split('\t').map(c => c.trim().replace(/^"|"$/g,'').replace(/\s+/g,' '));
    if (cols.length < 2) continue;

    const nome = cols[0];
    if (!nome || /^(produto|item|descrição|descrição|name|#)/i.test(nome)) continue;

    // Aceita vírgula ou ponto como decimal
    const parseNum = s => parseFloat((s||'').replace(/\./g,'').replace(',','.')) || 0;
    const qtd   = parseNum(cols[1]);
    const preco = parseNum(cols[2] || '');

    if (!nome || qtd === 0) continue;
    itens.push({ nome, qtdOrc: qtd, precoUnitOrc: preco });
  }
  return itens;
}

function previewImportOrc() {
  const itens   = _parsearLinhasExcel();
  const preview = document.getElementById('orc-imp-preview');
  const info    = document.getElementById('orc-imp-info');

  if (!itens.length) {
    preview.innerHTML = '<div style="padding:16px;color:var(--text3);font-size:12px">Nenhum item reconhecido. Verifique o formato.</div>';
    info.textContent  = '';
    return;
  }

  let mapeados = 0;
  const rows = itens.map(it => {
    const match = (typeof nomes !== 'undefined' ? nomes : [])
      .find(n => n.toLowerCase() === it.nome.toLowerCase() ||
                 n.toLowerCase().includes(it.nome.toLowerCase()) ||
                 it.nome.toLowerCase().includes(n.toLowerCase()));
    const nomeFinal = match || it.nome;
    const cat       = match && typeof MAR !== 'undefined' ? MAR[match]?.cat : '';
    const precoRef  = D.precos?.[nomeFinal]?.custo;
    if (precoRef) mapeados++;

    return `<tr style="border-bottom:1px solid var(--border)">
      <td style="padding:5px 8px;font-size:11px">
        ${it.nome}
        ${match ? `<span style="color:var(--green);font-size:9px;margin-left:4px">✓ mapeado</span>` : `<span style="color:var(--amber);font-size:9px;margin-left:4px">novo</span>`}
      </td>
      <td style="padding:5px 8px;font-size:10px">${cat||'—'}</td>
      <td style="padding:5px 8px;text-align:right;font-family:var(--mono);font-size:11px">${it.qtdOrc}</td>
      <td style="padding:5px 8px;text-align:right;font-family:var(--mono);font-size:11px">${it.precoUnitOrc?fR(it.precoUnitOrc):'—'}</td>
      <td style="padding:5px 8px;text-align:right;font-family:var(--mono);font-size:11px;font-weight:600">${fR(it.qtdOrc*it.precoUnitOrc)}</td>
      <td style="padding:5px 8px;text-align:right;font-family:var(--mono);font-size:11px;color:var(--green)">${precoRef?fR(precoRef):'—'}</td>
    </tr>`;
  }).join('');

  preview.innerHTML = `
    <div style="overflow-x:auto;max-height:300px;overflow-y:auto;border:1px solid var(--border);border-radius:var(--radius)">
      <table style="width:100%;border-collapse:collapse">
        <thead>
          <tr style="background:var(--bg3);font-size:10px;text-transform:uppercase;color:var(--text3)">
            <th style="padding:6px 8px;text-align:left;font-weight:500">Produto</th>
            <th style="padding:6px 8px;text-align:left;font-weight:500">Cat.</th>
            <th style="padding:6px 8px;text-align:right;font-weight:500">Qtd Orc</th>
            <th style="padding:6px 8px;text-align:right;font-weight:500">Preço Orc</th>
            <th style="padding:6px 8px;text-align:right;font-weight:500">Total Orc</th>
            <th style="padding:6px 8px;text-align:right;font-weight:500;color:var(--green)">Preço Ref</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  info.textContent = `${itens.length} item(ns) · ${mapeados} com preço de referência no cadastro`;
}

function confirmarImportOrc() {
  const orcId = document.getElementById('orc-imp-orcid')?.value;
  const orc   = (D.orcamentos||[]).find(o => o.id === orcId);
  if (!orc) return;

  const itens = _parsearLinhasExcel();
  if (!itens.length) { alert('Nenhum item para importar. Verifique o formato.'); return; }

  if (!orc.itens) orc.itens = [];

  itens.forEach(it => {
    const match = (typeof nomes !== 'undefined' ? nomes : [])
      .find(n => n.toLowerCase() === it.nome.toLowerCase() ||
                 n.toLowerCase().includes(it.nome.toLowerCase()) ||
                 it.nome.toLowerCase().includes(n.toLowerCase()));
    const nomeFinal = match || it.nome;
    const cat       = match && typeof MAR !== 'undefined' ? MAR[match]?.cat : '';
    const precoRef  = D.precos?.[nomeFinal]?.custo || null;
    const totalOrc  = Math.round(it.qtdOrc * it.precoUnitOrc * 100) / 100;

    orc.itens.push({
      id: 'OI' + Date.now() + Math.random().toString(36).slice(2,5),
      nome: nomeFinal,
      categoria: cat || '',
      unidade: 'un',
      qtdOrc:       it.qtdOrc,
      precoUnitOrc: it.precoUnitOrc,
      totalOrc,
      qtdReal:       null,
      precoUnitReal: precoRef,  // ← já preenche do cadastro
      totalReal:     null,
      diferenca:     null
    });
  });

  sv('orcamentos');
  document.getElementById('m-import-orc').style.display = 'none';
  alert2(`${itens.length} item(ns) importados!`);
  rOrcDetalhe();
}

// ─── ROTEADOR DE ABAS ────────────────────────────────────────────────────────

function _rTabContent() {
  const orc = (D.orcamentos||[]).find(o => o.id === orcAtualId);
  if (!orc) return;
  if      (orcDetTab === 'cardapio') rOrcCardapio(orc);
  else if (orcDetTab === 'servicos') rOrcServicos(orc);
  else if (orcDetTab === 'proposta') rOrcProposta(orc);
  else if (orcDetTab === 'relatorio' && typeof rOrcRelatorio === 'function') rOrcRelatorio(orc);
  else                               rOrcCalc();
}

// ─── CABEÇALHO (dados do evento) ─────────────────────────────────────────────

// Solicitação de Orçamento que gerou este orçamento (vínculo guardado na
// solicitação, em `orcamentoId`), ou null se o orçamento foi criado direto.
// Orçamento criado pelo "+ Novo orçamento" (sem vínculo) mas com o mesmo Nº
// de uma solicitação ainda sem orçamento → é a mesma proposta: usa essa.
// Solicitação com orçamento DE VERDADE: o vínculo aponta pra um orçamento
// que ainda existe. Vínculo pra orçamento excluído = solicitação livre.
function _orcSolTemOrc(s) {
  return !!(s && s.orcamentoId && (D.orcamentos || []).some(o => o.id === s.orcamentoId));
}

function _orcSolVinculada(orc) {
  const sols = D.solicitacoesOrcamento || [];
  const direta = sols.find(s => s.orcamentoId === orc.id);
  if (direta) return direta;
  const norm = n => (typeof _solNumeroTexto === 'function' ? _solNumeroTexto(n) : String(n || '').trim());
  const num = norm(orc.numeroProposta);
  if (!num) return null;
  return sols.find(s => !_orcSolTemOrc(s) && norm(s.numero) === num) || null;
}

// Nome de quem pediu (cliente da solicitação ou, sem ele, quem solicitou)
function _orcNomeSolicitante(orc) {
  const sol = _orcSolVinculada(orc);
  return sol ? (sol.cliente || sol.solicitadoPor || '') : (orc.solicitadoPor || '');
}

// Grava o vínculo orçamento ↔ solicitação (o Nº da proposta passa a ser o da
// solicitação, que é o número oficial dela). O cabeçalho passa a ser o da
// solicitação: cliente, data, convidados, contato, centro de custo e tipo de
// evento vêm dela (o que estiver preenchido lá) — pedido dela 10-13, ao
// vincular um orçamento clonado ficavam os dados do original.
function orcVincularSolicitacao(orcId, solId, opts) {
  const orc = (D.orcamentos||[]).find(o => o.id === orcId);
  const sol = (D.solicitacoesOrcamento||[]).find(s => s.id === solId);
  if (!orc || !sol) return;
  if (_orcSolTemOrc(sol) && sol.orcamentoId !== orc.id) { alert2('Essa solicitação já tem outro orçamento.', 'error'); return; }
  sol.orcamentoId = orc.id;
  if (sol.numero) orc.numeroProposta = typeof _solNumeroTexto === 'function' ? _solNumeroTexto(sol.numero) : sol.numero;
  const nome = sol.cliente || [sol.tipoEvento, sol.solicitadoPor].filter(Boolean).join(' - ');
  if (nome) orc.nomeCliente = nome;
  if (sol.dataEvento) orc.dataEvento = sol.dataEvento;
  const pax = parseInt(sol.pax) || 0;
  const mudouPax = pax && pax !== orc.convidados;
  if (pax) orc.convidados = pax;
  orc.telefone = sol.celular || sol.telefoneFixo || '';
  if (!orc.calcParams) orc.calcParams = {};
  if (sol.centroCusto) orc.calcParams.local = sol.centroCusto;
  if (sol.tipoEvento && typeof _solMapTipoEvento === 'function') orc.calcParams.tipoEvento = _solMapTipoEvento(sol.tipoEvento);
  if (mudouPax) {
    try { _orcAtualizarValores(orc); } catch (e) { console.error('Erro ao recalcular após vincular:', e); }
  }
  sv('orcamentos');
  sv('solicitacoesOrcamento');
  if (!(opts && opts.semRender)) rOrcDetalhe();
}

// Dados de contato/pedido: da Solicitação vinculada quando existe, senão do
// próprio orçamento. "contato" = celular (ou fixo) da solicitação / orc.telefone.
function _orcInfo(orc, campo) {
  const sol = _orcSolVinculada(orc);
  if (campo === 'contato') return sol ? (sol.celular || sol.telefoneFixo || orc.telefone || '') : (orc.telefone || '');
  const v = sol ? sol[campo] : orc[campo];
  if (campo === 'hora' && typeof _solHoraTexto === 'function') return _solHoraTexto(v);
  return v || '';
}

function orcSetInfo(orcId, campo, valor) {
  const orc = (D.orcamentos||[]).find(o => o.id === orcId);
  if (!orc) return;
  valor = String(valor || '').trim();
  const sol = _orcSolVinculada(orc);
  if (campo === 'contato') {
    orc.telefone = valor; // usado na Proposta
    if (sol) {
      if (!sol.celular && sol.telefoneFixo) sol.telefoneFixo = valor;
      else sol.celular = valor;
    }
  } else if (sol) {
    sol[campo] = valor;
  } else {
    orc[campo] = valor;
  }
  sv('orcamentos');
  if (sol) sv('solicitacoesOrcamento');
  // Hora = duração da festa; a Calculadora (Duração prevista) segue ela.
  if (campo === 'hora') rOrcDetalhe();
}

function orcSetCabecalho(orcId, campo, valor) {
  const orc = (D.orcamentos||[]).find(o => o.id === orcId);
  if (!orc) return;
  if (campo === 'nomeCliente') {
    valor = String(valor || '').trim();
    if (!valor) { alert2('Informe o nome do cliente/evento.', 'error'); rOrcDetalhe(); return; }
  }
  if (campo === 'convidados') {
    valor = parseInt(valor) || 0;
    if (!valor) { alert2('Informe o número de convidados.', 'error'); rOrcDetalhe(); return; }
  }
  orc[campo] = valor;
  sv('orcamentos');
  // Data e convidados são os mesmos da Solicitação vinculada — mantém igual lá.
  const sol = _orcSolVinculada(orc);
  if (sol && (campo === 'dataEvento' || campo === 'convidados')) {
    sol[campo === 'convidados' ? 'pax' : 'dataEvento'] = valor;
    sv('solicitacoesOrcamento');
  }
  if (campo === 'nomeCliente') { rOrcDetalhe(); return; }
  // Convidados muda a sugestão de equipe e os itens automáticos por pessoa da
  // Calculadora — recalcula na hora (recalcularAutos desenha a Calculadora,
  // então redesenha a aba que estiver aberta depois).
  if (campo === 'convidados') {
    _orcAtualizarValores(orc);
    _rTabContent();
  }
}

// ─── ABA CARDÁPIO ─────────────────────────────────────────────────────────────

// Ordem das categorias no Cardápio/Calculadora do orçamento — vem do campo
// `ordem` do Cadastro de Categorias (Cadastro Central → Categorias,
// js/categorias.js), editável lá com as setas ▲▼. Categoria sem entrada em
// D.categorias (ex: nome que não bate exatamente, tipo "MATERIAL
// (ESPECÍFICO)" vindo de uma ficha) cai no fim, em ordem alfabética.
// Categorias que ela precisa VER na Folha de Separação (o que separar/levar)
// mas que não têm valor direto no Orçamento:
// - MATERIAL: descascador, macerador, garrafa, palito... — igual o Kit Base
//   da Separação, ela quer poder abrir e ver o que é, sem isso pesar no
//   custo/preço (pedido 2026-09-22).
// - DESCARTÁVEIS: copo descartável, pano de prato, guardanapo... — o custo
//   desses já está embutido no item automático "Descartáveis (por
//   convidado)" da Calculadora (orcCalc.js, R$/convidado fixo). Contar de
//   novo o custo de cada um individualmente aqui cobraria em dobro (pedido
//   2026-09-22: "no orçamento pano de prato não é cobrado por item e sim
//   como descartáveis").
// Usado tanto aqui quanto em orcCalc.js.
// 2026-10-01: virou configurável por categoria (Cálculos do Orçamento →
// Ordem na Calculadora), em D.orcPrecos.modoCategorias[NOME NORMALIZADO]:
//   'cardapio' — itens vêm dos coquetéis escolhidos, cada um soma (padrão)
//   'fixo'     — todo item da categoria entra em todo orçamento; quantidade
//                em Itens automáticos (ex.: GELO)
//   'teto'     — itens só pra consulta (abre e vê), sem valor por item; o
//                valor vem de uma categoria de preço (ex.: Descartáveis por
//                convidado) — `fator` = id dessa categoria de preço
// MATERIAL e DESCARTÁVEIS continuam 'teto' por padrão (como antes).
const ORC_MODO_CAT_PADRAO = { 'MATERIAL': 'teto', 'MATERIAL (ESPECIFICO)': 'teto', 'DESCARTAVEIS': 'teto' };
const ORC_FATOR_TETO_PADRAO = { 'DESCARTAVEIS': 'desc' };

function _orcCfgCat(cat) {
  const n = _orcNormNome(cat);
  const cfg = ((D.orcPrecos && D.orcPrecos.modoCategorias) || {})[n] || {};
  return {
    modo: cfg.modo || ORC_MODO_CAT_PADRAO[n] || 'cardapio',
    fator: cfg.fator != null ? cfg.fator : (ORC_FATOR_TETO_PADRAO[n] || ''),
  };
}
function _orcModoCat(cat) { return _orcCfgCat(cat).modo; }

function _orcCatSemValorDireto(cat) {
  return _orcModoCat(cat) === 'teto';
}

// Item que NÃO soma no orçamento: categoria em "valor teto". Item de Itens
// automáticos sempre soma (é regra explícita dela, com quantidade).
function _orcInsumoSemValor(ins) {
  return !ins.autoGlobal && _orcCatSemValorDireto(_orcCatDoInsumo(ins));
}

// Texto do resumo colapsado por categoria, explicando o motivo específico.
function _orcMotivoSemValor(cat) {
  const f = _orcCfgCat(cat).fator;
  const fator = f && typeof buscarOrcFatorPorId === 'function' ? buscarOrcFatorPorId(f) : null;
  return fator
    ? 'valor teto: "' + fator.nome.replace(/\s*\([^)]*\)\s*$/, '') + '" na Calculadora, não por item'
    : 'só consulta, sem valor por item';
}

function _orcOrdenarCats(cats) {
  // Garante que D.categorias já tem `ordem` mesmo se ela nunca abriu a tela
  // Cadastro Central → Categorias (onde essa migração normalmente roda) —
  // o Cardápio/Calculadora do orçamento é usado com muito mais frequência.
  if (typeof migrarCategorias === 'function') migrarCategorias();
  if (typeof _migrarOrdemCategorias === 'function') _migrarOrdemCategorias();
  const mapa = {};
  (D.categorias || []).forEach(c => { mapa[(c.nome || '').toUpperCase()] = c.ordem; });
  return cats.sort((a, b) => {
    const oa = mapa[(a || '').toUpperCase()], ob = mapa[(b || '').toUpperCase()];
    if (oa == null && ob == null) return a.localeCompare(b);
    if (oa == null) return 1;
    if (ob == null) return -1;
    return oa - ob;
  });
}

function rOrcCardapio(orc) {
  const el = document.getElementById('orc-det-content');
  if (!el) return;
  const insumos      = orc.insumos || [];
  const p            = orc.calcParams || {};
  const custoInsumos = insumos.filter(i => !_orcInsumoSemValor(i)).reduce((s,i) => s + (i.total||0), 0);

  const grupoLabel = (buscarTipoEventoPorId(p.tipoEvento||'outros')||{}).nome || (p.tipoEvento||'outros');

  const coqueteisAplicados = _orcCoqueteisOrdem(orc);
  const coqueteisHtml = coqueteisAplicados.length ? `
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:14px;margin-bottom:14px">
      <div style="font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:10px">🍹 Coquetéis aplicados</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px">
        ${coqueteisAplicados.map((nome, idx) => `
          <div style="display:flex;align-items:center;gap:2px;background:var(--bg3);border:1px solid var(--border2);border-radius:6px;padding:5px 5px 5px 6px">
            <button data-nome="${nome}" onclick="orcMoverCoquetel('${orc.id}',this.dataset.nome,-1)" ${idx === 0 ? 'disabled' : ''} title="Mover para antes" style="background:none;border:none;color:var(--text3);cursor:pointer;font-size:13px;padding:2px 5px">‹</button>
            <span style="font-size:12px;font-weight:600;color:var(--text)">${idx + 1}. ${nome}</span>
            <button data-nome="${nome}" onclick="orcMoverCoquetel('${orc.id}',this.dataset.nome,1)" ${idx === coqueteisAplicados.length - 1 ? 'disabled' : ''} title="Mover para depois" style="background:none;border:none;color:var(--text3);cursor:pointer;font-size:13px;padding:2px 5px">›</button>
            <button data-nome="${nome}" onclick="orcExcluirCoquetel('${orc.id}',this.dataset.nome)"
              style="background:none;border:none;color:var(--red);cursor:pointer;font-size:11px;padding:4px 8px;border-radius:4px" title="Excluir este coquetel dos insumos">🗑️ Excluir</button>
          </div>`).join('')}
      </div>
    </div>` : '';

  const fichaSelectHtml = `
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:16px;margin-bottom:14px">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
        <div style="font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px">🍹 Selecionar Cardápio</div>
        <button class="btn-sm" style="margin-left:auto;background:var(--bg3);border:1px solid var(--blue);color:var(--blue)" onclick="orcAplicarSugestaoCardapio('${orc.id}')" title="Aplica de uma vez todos os coquetéis marcados como sugestão deste Tipo de Evento em Comercial → Cálculos do Orçamento">✨ Usar cardápio sugerido</button>
      </div>
      <div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">
        <div style="flex:1;min-width:200px;position:relative">
          <label class="lbl">Ficha de coquetel</label>
          ${(D.fichas||[]).length
            ? `<input type="text" id="orc-ficha-busca" autocomplete="off"
                placeholder="🔍 Digite para buscar a ficha..."
                value="${_orcCardapioFichaId ? ((D.fichas||[]).find(f=>f.id===_orcCardapioFichaId)?.nome || '') : ''}"
                oninput="orcFiltrarFichaCardapio(this.value)"
                onfocus="orcFiltrarFichaCardapio(this.value)"
                onblur="setTimeout(()=>{const dd=document.getElementById('orc-ficha-dropdown');if(dd)dd.style.display='none';},150)"
                style="width:100%;padding:7px 10px;background:var(--bg3);border:1px solid var(--border2);border-radius:6px;color:var(--text);font-size:12px">
              <div id="orc-ficha-dropdown"
                style="display:none;position:absolute;top:56px;left:0;right:0;max-height:220px;overflow-y:auto;
                       background:var(--bg2);border:1px solid var(--border2);border-radius:var(--radius);
                       z-index:500;box-shadow:0 6px 24px rgba(0,0,0,.55)"></div>`
            : '<span style="font-size:11px;color:var(--text3)">Nenhuma ficha cadastrada. Vá em Regras → Fichas de Coquetéis.</span>'
          }
        </div>
        <div style="font-size:10px;color:var(--text3);padding-bottom:8px">
          Ref.: <strong>${grupoLabel}</strong> · ${orc.convidados||0} pax
        </div>
      </div>

      ${_orcCardapioItems.length ? `
        <div style="margin-top:12px;border:1px solid var(--border);border-radius:6px;overflow:hidden;font-size:12px">
          <div style="padding:6px 12px;background:var(--bg3);border-bottom:1px solid var(--border);display:flex;justify-content:space-between">
            <span style="font-size:10px;font-weight:600;color:var(--text3);text-transform:uppercase">Item do cardápio</span>
            <span style="font-size:10px;font-weight:600;color:var(--text3);text-transform:uppercase">Qtd estimada</span>
          </div>
          ${(() => {
            const porCat = {};
            _orcCardapioItems.forEach((item,idx) => {
              const cat = item.cat || 'OUTROS';
              (porCat[cat] = porCat[cat]||[]).push({...item, idx});
            });
            return _orcOrdenarCats(Object.keys(porCat)).map(cat => {
              const catLabel = `<div style="padding:5px 12px;background:var(--bg4,var(--bg3));font-size:9px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.6px;border-bottom:1px solid var(--border)">${cat}</div>`;
              const rows = porCat[cat].map(item=>`
                <div style="display:grid;grid-template-columns:1fr 120px;gap:8px;align-items:center;padding:6px 12px;border-bottom:1px solid var(--border)">
                  <div>
                    <span style="font-weight:500;color:var(--text)">${item.nome}</span>
                    ${!item.origem?'<span style="font-size:9px;color:var(--amber);margin-left:4px">(sem regra em Cálculos do Orçamento)</span>':''}
                  </div>
                  <div style="display:flex;align-items:center;gap:3px;justify-content:flex-end">
                    <input type="number" id="orc-card-item-${item.idx}" value="${item.qtd}" min="0" step="1"
                      onchange="calcUpdateCardapioItem(${item.idx},this.value)"
                      style="width:55px;text-align:center;font-size:12px;font-weight:700;padding:3px 5px;border-radius:4px;border:1px solid ${item.qtd>0?'var(--green-dim)':'var(--border2)'};background:var(--bg);color:${item.qtd>0?'var(--green)':'var(--text3)'};font-family:var(--mono)">
                    <span style="font-size:9px;color:var(--text3)">${item.cat==='COPOS E TAÇAS'?'uni':'garrafas'}</span>
                  </div>
                </div>`).join('');
              if (_orcCatSemValorDireto(cat)) {
                return `<details>
                  <summary style="padding:5px 12px;background:var(--bg4,var(--bg3));font-size:9px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.6px;border-bottom:1px solid var(--border);cursor:pointer;user-select:none">${cat} <span style="font-weight:400;text-transform:none;opacity:.8">(${porCat[cat].length} item(ns) · ${_orcMotivoSemValor(cat)})</span></summary>
                  ${rows}
                </details>`;
              }
              return catLabel + rows;
            }).join('');
          })()}
        </div>
        <div style="margin-top:10px;display:flex;gap:8px">
          <button onclick="orcAplicarCardapio('${orc.id}')"
            style="background:var(--blue-solid);border:none;color:white;border-radius:var(--radius);font-size:12px;padding:8px 20px;cursor:pointer;font-weight:600">⚡ Aplicar ao orçamento</button>
          <button onclick="orcLimparCardapio()"
            style="background:var(--bg3);border:1px solid var(--border);color:var(--text2);border-radius:var(--radius);font-size:12px;padding:8px 12px;cursor:pointer">✕ Cancelar</button>
        </div>
      ` : ''}
    </div>`;

  const _insCols = 'minmax(0,1fr) 130px 110px 100px 26px';

  const insumosHtml = `
    <div style="background:var(--bg2);border:1px solid var(--border);border-left:3px solid #C2410C;border-radius:var(--radius)">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid var(--border);gap:10px">
        <span style="font-size:12px;font-weight:700;color:var(--blue)">Insumos / Bebidas</span>
        <div style="display:flex;align-items:center;gap:10px">

          <span style="font-size:13px;font-weight:700;font-family:var(--mono);color:var(--blue)">${fR(custoInsumos)}</span>
        </div>
      </div>
      ${insumos.length ? `
        <div style="display:grid;grid-template-columns:${_insCols};font-size:9px;text-transform:uppercase;color:var(--text3);border-bottom:1px solid var(--border);padding:5px 10px">
          <div style="text-align:left;font-weight:500">Insumo</div>
          <div style="text-align:right;font-weight:500;padding-right:6px">Qtd</div>
          <div style="text-align:right;font-weight:500;padding-right:6px">Custo/uni</div>
          <div style="text-align:right;font-weight:500">Total</div>
          <div></div>
        </div>
        ${(() => {
          const porCat = {};
          insumos.forEach(ins => { const cat = _orcCatDoInsumo(ins); (porCat[cat] = porCat[cat]||[]).push(ins); });
          return _orcOrdenarCats(Object.keys(porCat)).map(cat => {
            const catLabel = `<div style="padding:5px 10px;background:var(--bg4,var(--bg3));font-size:9px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.6px;border-bottom:1px solid var(--border)">${cat}</div>`;
            const rows = porCat[cat].map(ins => `
              <div style="display:grid;grid-template-columns:${_insCols};align-items:center;gap:0;padding:6px 10px;border-bottom:1px solid var(--border);font-size:12px">
                <div>
                  <span style="font-weight:500;color:var(--text)">${ins.nome}</span>
                  ${ins.viaRevenda ? `<span style="font-size:8px;font-weight:600;color:var(--green);background:rgba(34,197,94,.14);padding:1px 6px;border-radius:8px;white-space:nowrap;margin-left:4px" title="Preço final de revenda (${(orc.calcParams&&orc.calcParams.temporada)==='alta'?'Alta':'Baixa'} Temporada) — não recebe margem de segurança/lucro">💲 Revenda</span>` : ''}
                  ${(ins.coqueteis&&ins.coqueteis.length) ? `<div style="margin-top:2px;display:flex;gap:3px;flex-wrap:wrap">${ins.coqueteis.map(c=>`<span style="font-size:8px;font-weight:600;color:var(--blue);background:rgba(196,98,45,.14);padding:1px 6px;border-radius:8px;white-space:nowrap">🍹 ${c}</span>`).join('')}</div>` : ''}
                  ${_orcTrocaSelectHtml(ins)}
                </div>
                <div style="text-align:right">${typeof _calcInsumoQtdCell==='function' ? _calcInsumoQtdCell(ins) : `<input type="number" value="${ins.qtdGarrafas}" min="0" step="1" onchange="calcUpdateInsumo('${ins.id}','qtdGarrafas',this.value)" style="width:65px;text-align:right;font-size:12px;padding:3px 5px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:4px;font-family:var(--mono)">`}</div>
                <div style="text-align:right">
                  <input type="number" value="${ins.custoGarrafa||''}" min="0" step="0.01" placeholder="0,00"
                    onchange="calcUpdateInsumo('${ins.id}','custoGarrafa',this.value)"
                    style="width:80px;text-align:right;font-size:12px;padding:3px 5px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:4px;font-family:var(--mono)">
                </div>
                <div style="text-align:right;font-family:var(--mono);font-weight:700;color:var(--blue)">${fR(ins.total||0)}</div>
                <div style="text-align:center">
                  <span onclick="calcRemoveInsumo('${ins.id}')" style="cursor:pointer;color:var(--red);font-size:15px;line-height:1" title="Remover">×</span>
                </div>
              </div>`).join('');
            if (_orcCatSemValorDireto(cat)) {
              return `<details>
                <summary style="padding:5px 10px;background:var(--bg4,var(--bg3));font-size:9px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.6px;border-bottom:1px solid var(--border);cursor:pointer;user-select:none">${cat} <span style="font-weight:400;text-transform:none;opacity:.8">(${porCat[cat].length} item(ns) · ${_orcMotivoSemValor(cat)})</span></summary>
                ${rows}
              </details>`;
            }
            return catLabel + rows;
          }).join('');
        })()}` : `
          <div style="padding:24px;text-align:center;color:var(--text3);font-size:12px">
            Nenhum insumo adicionado. Selecione um cardápio acima ou adicione manualmente abaixo.
          </div>`}
      <div style="padding:10px 14px;border-top:1px solid var(--border);background:var(--bg3);border-radius:0 0 var(--radius) var(--radius)">
        <div style="font-size:10px;font-weight:600;color:var(--text3);text-transform:uppercase;margin-bottom:8px">+ Adicionar insumo do Cadastro</div>
        <div style="display:grid;grid-template-columns:1fr 120px 120px auto;gap:8px;align-items:flex-end">
          <div style="position:relative">
            <label style="font-size:9px;color:var(--text3);display:block;margin-bottom:2px">Nome do insumo</label>
            <input type="hidden" id="ins-nome" value="">
            <input id="ins-nome-busca" type="text" autocomplete="off" placeholder="🔍 Digite pra buscar no Cadastro de Insumos..."
              oninput="calcFiltrarInsumoManual(this.value)"
              onfocus="calcFiltrarInsumoManual(this.value)"
              onblur="setTimeout(()=>{const dd=document.getElementById('ins-nome-dropdown');if(dd)dd.style.display='none';},150)"
              style="width:100%;font-size:11px;padding:5px 7px;background:var(--bg4);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius)">
            <div id="ins-nome-dropdown"
              style="display:none;position:absolute;bottom:32px;left:0;right:0;max-height:220px;overflow-y:auto;
                     background:var(--bg2);border:1px solid var(--border2);border-radius:var(--radius);
                     z-index:500;box-shadow:0 6px 24px rgba(0,0,0,.55)"></div>
          </div>
          <div>
            <label style="font-size:9px;color:var(--text3);display:block;margin-bottom:2px">Qtd</label>
            <input id="ins-qtd" type="number" min="0" step="1" placeholder="0"
              style="width:100%;font-size:11px;padding:5px 7px;background:var(--bg4);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius);font-family:var(--mono)">
          </div>
          <div>
            <label style="font-size:9px;color:var(--text3);display:block;margin-bottom:2px">Custo/uni (R$)</label>
            <input id="ins-custo" type="number" min="0" step="0.01" placeholder="0,00"
              style="width:100%;font-size:11px;padding:5px 7px;background:var(--bg4);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius);font-family:var(--mono)">
          </div>
          <button onclick="calcAddInsumoItem()"
            style="background:#C2410C;border:none;color:white;border-radius:var(--radius);font-size:11px;padding:6px 14px;cursor:pointer;white-space:nowrap;font-weight:600">+ Adicionar</button>
        </div>
      </div>
    </div>`;

  el.innerHTML = fichaSelectHtml + coqueteisHtml + insumosHtml;
}

// Ordem dos coquetéis (12-14): ela define aqui; Proposta, contrato, Cardápio
// e Folha de Separação seguem orc.ordemCoqueteis.
function orcMoverCoquetel(orcId, nome, dir) {
  const orc = (D.orcamentos||[]).find(o => o.id === orcId);
  if (!orc) return;
  const ordem = _orcCoqueteisOrdem(orc);
  const i = ordem.indexOf(nome), j = i + dir;
  if (i === -1 || j < 0 || j >= ordem.length) return;
  [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
  orc.ordemCoqueteis = ordem;
  sv('orcamentos');
  rOrcCardapio(orc);
}

function orcExcluirCoquetel(orcId, nomeCoquetel) {
  const orc = (D.orcamentos||[]).find(o => o.id === orcId);
  if (!orc || !orc.insumos) return;
  if (!confirm(`Excluir "${nomeCoquetel}"?\n\nInsumos usados só por este coquetel serão removidos. Insumos compartilhados com outros coquetéis aplicados serão mantidos.`)) return;

  let removidos = 0;
  orc.insumos = orc.insumos.filter(ins => {
    if (!ins.coqueteis || !ins.coqueteis.includes(nomeCoquetel)) return true;
    ins.coqueteis = ins.coqueteis.filter(c => c !== nomeCoquetel);
    if (ins.coqueteis.length === 0) { removidos++; return false; }
    return true;
  });
  if (Array.isArray(orc.ordemCoqueteis)) orc.ordemCoqueteis = orc.ordemCoqueteis.filter(c => c !== nomeCoquetel);

  sv('orcamentos');
  alert2(`🗑️ "${nomeCoquetel}" removido${removidos ? ' · ' + removidos + ' insumo(s) exclusivo(s) excluído(s)' : ''}.`);
  rOrcCardapio(orc);
}

// Troca de copo / destilado só neste orçamento — mesma ideia de "Copos da
// Ficha Técnica" / "Bebidas da Ficha Técnica" da Folha de Separação. A linha
// mantém a quantidade e os coquetéis; muda o nome e re-busca o custo no
// Cadastro de Insumos. nomeOriginal guarda o item da ficha pra poder voltar
// ("— padrão da ficha —") e pra re-aplicar a ficha não duplicar a linha.
const _ORC_CATS_TROCAVEIS = ['COPOS E TAÇAS', 'BEBIDAS ALCOÓLICAS'];

function _orcCatTrocavel(cat) {
  const c = _orcNormNome(cat);
  return _ORC_CATS_TROCAVEIS.some(x => _orcNormNome(x) === c);
}

const _orcEsc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Categoria da linha = a do Cadastro de Insumos (fonte da verdade); a
// gravada na linha (vinda da ficha) só vale se o item não estiver cadastrado.
function _orcCatDoInsumo(ins) {
  const insumo = (typeof buscarInsumoPorNome === 'function') ? buscarInsumoPorNome(ins.nome) : null;
  // Item automático aparece no bloco da categoria dele (ex.: GELO), não num
  // bloco "ITENS AUTOMÁTICOS" separado (10-01).
  if (ins.autoGlobal) return (insumo && insumo.categoria) || 'ITENS AUTOMÁTICOS';
  return (insumo && insumo.categoria) || ins.cat || 'OUTROS';
}

function _orcTrocaSelectHtml(ins) {
  if (ins.autoGlobal || ins.autoRegra) return '';
  const cadastrado = (typeof buscarInsumoPorNome === 'function') ? !!buscarInsumoPorNome(ins.nome) : true;
  const cat = _orcCatDoInsumo(ins);
  if (cadastrado && !_orcCatTrocavel(cat)) return '';
  const ehCopo = _orcNormNome(cat) === _orcNormNome('COPOS E TAÇAS');
  const placeholder = cadastrado
    ? `Trocar ${ehCopo ? 'copo' : 'destilado'} — digite pra buscar...`
    : 'Vincular ao Cadastro — digite pra buscar...';
  return `<div style="margin-top:4px;display:flex;align-items:center;gap:6px;flex-wrap:wrap">
    ${cadastrado ? '' : `<span style="font-size:9px;font-weight:600;color:var(--red)" title="Esse nome veio da ficha e não existe no Cadastro de Insumos — sem custo nem unidade. Vincule ao item cadastrado certo.">Não está no Cadastro</span>`}
    <div style="position:relative">
      <input type="text" autocomplete="off" placeholder="${placeholder}"
        title="${cadastrado ? 'Vale só para este orçamento' : 'Escolha o item do Cadastro de Insumos que corresponde a este'}"
        oninput="orcFiltrarTroca('${ins.id}',this.value)" onfocus="orcFiltrarTroca('${ins.id}',this.value)"
        onblur="setTimeout(()=>{const dd=document.getElementById('orc-troca-dd-${ins.id}');if(dd)dd.style.display='none';},150)"
        style="width:240px;font-size:10px;padding:3px 6px;border-radius:4px;border:1px solid var(--border2);background:var(--bg);color:var(--text)">
      <div id="orc-troca-dd-${ins.id}" style="display:none;position:absolute;top:24px;left:0;width:300px;max-height:220px;overflow-y:auto;
        background:var(--bg2);border:1px solid var(--border2);border-radius:var(--radius);z-index:500;box-shadow:0 6px 24px rgba(0,0,0,.55)"></div>
    </div>
    ${ins.nomeOriginal ? `<span style="font-size:9px;color:var(--text3)">(padrão: ${_orcEsc(ins.nomeOriginal)})</span>` : ''}
  </div>`;
}

// Lista do campo "Trocar": só insumos da mesma categoria cujo nome contém
// o que foi digitado (sem diferenciar acento/maiúscula).
function orcFiltrarTroca(insId, busca) {
  const dd = document.getElementById('orc-troca-dd-' + insId);
  const orc = _calcGetOrc();
  const ins = orc && (orc.insumos || []).find(i => i.id === insId);
  if (!dd || !ins) return;
  // Item fora do Cadastro: busca em TODO o Cadastro (pra vincular); item
  // cadastrado: só a mesma categoria (troca de copo/destilado).
  const cadastrado = (typeof buscarInsumoPorNome === 'function') ? !!buscarInsumoPorNome(ins.nome) : true;
  const cat = _orcNormNome(_orcCatDoInsumo(ins));
  const b = _orcNormNome(busca);
  const original = ins.nomeOriginal || ins.nome;
  const lista = (typeof getInsumos === 'function' ? getInsumos() : (D.insumos || []))
    .filter(i => !cadastrado || _orcNormNome(i.categoria) === cat)
    .filter(i => _orcNormNome(i.nome) !== _orcNormNome(ins.nome))
    .filter(i => !b || _orcNormNome(i.nome).includes(b))
    .sort((a, b2) => (a.nome || '').localeCompare(b2.nome || '', 'pt-BR'));
  const item = (nome, rotulo) => `<div data-nome="${_orcEsc(nome)}" onmousedown="orcTrocarInsumo('${insId}',this.dataset.nome${cadastrado ? '' : ',true'})"
      style="padding:7px 12px;cursor:pointer;font-size:11px;color:var(--text);border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:8px"
      onmouseover="this.style.background='var(--bg3)'" onmouseout="this.style.background=''">${rotulo}</div>`;
  let html = '';
  if (ins.nomeOriginal) html += item('', `Voltar ao padrão da ficha: ${_orcEsc(original)}`);
  html += lista.length
    ? lista.map(i => item(i.nome, `<span>${_orcEsc(i.nome)}</span>${cadastrado ? '' : `<span style="color:var(--text3);font-size:9px">${_orcEsc(i.categoria || '')}</span>`}`)).join('')
    : `<div style="padding:8px 12px;color:var(--text3);font-size:11px">Nenhum item com esse nome ${cadastrado ? 'nessa categoria' : 'no Cadastro de Insumos'}.</div>`;
  dd.innerHTML = html;
  dd.style.display = 'block';
}

// vincular=true: a linha tinha um nome solto (da ficha, fora do Cadastro) e
// passa a ser o insumo cadastrado — não é "troca", então não guarda
// nomeOriginal; o nome solto vai pra nomesFicha só pra re-aplicar a ficha
// cair nesta linha em vez de recriar a solta.
function orcTrocarInsumo(insId, novoNome, vincular) {
  const orc = _calcGetOrc();
  if (!orc) return;
  const ins = (orc.insumos || []).find(i => i.id === insId);
  if (!ins) return;
  if (vincular) {
    if (!novoNome) return;
    ins.nomesFicha = [...new Set([...(ins.nomesFicha || []), ins.nome])];
    const insumoCad = buscarInsumoPorNome(novoNome);
    if (insumoCad && insumoCad.categoria) ins.cat = insumoCad.categoria;
    const outraV = orc.insumos.find(i => i !== ins && !i.autoGlobal && !i.autoRegra && _orcNormNome(i.nome) === _orcNormNome(novoNome));
    if (outraV) {
      outraV.nomesFicha = [...new Set([...(outraV.nomesFicha || []), ...ins.nomesFicha])];
    }
  }
  const original = vincular ? novoNome : (ins.nomeOriginal || ins.nome);
  const destino = novoNome || original;
  if (destino === ins.nome) return;

  // Se a marca/copo novo já tem linha própria, soma nela (mesmo que a Folha faz)
  const outra = orc.insumos.find(i => i !== ins && !i.autoGlobal && !i.autoRegra && _orcNormNome(i.nome) === _orcNormNome(destino));
  if (outra) {
    if (!confirm(`"${destino}" já está na lista. Somar a quantidade de "${ins.nome}" nessa linha?`)) { rOrcCardapio(orc); return; }
    outra.qtdGarrafas = (outra.qtdGarrafas || 0) + (ins.qtdGarrafas || 0);
    outra.coqueteis = [...new Set([...(outra.coqueteis || []), ...(ins.coqueteis || [])])];
    if (!outra.nomeOriginal && destino !== original) outra.nomeOriginal = original;
    outra.total = Math.round((outra.qtdGarrafas || 0) * (outra.custoGarrafa || 0) * 100) / 100;
    orc.insumos = orc.insumos.filter(i => i !== ins);
  } else {
    const temporada = (orc.calcParams && orc.calcParams.temporada) || 'baixa';
    const p = _orcPrecoInsumoComTemporada(destino, temporada);
    ins.nome = destino;
    if (destino === original) delete ins.nomeOriginal; else ins.nomeOriginal = original;
    ins.custoGarrafa = p.valor;
    ins.viaRevenda = p.viaRevenda;
    delete ins.manualPreco; // produto novo → preço do Cadastro dele
    ins.total = Math.round((ins.qtdGarrafas || 0) * (p.valor || 0) * 100) / 100;
  }
  sv('orcamentos');
  _rTabContent();
}

function orcFiltrarFichaCardapio(busca) {
  const dd = document.getElementById('orc-ficha-dropdown');
  if (!dd) return;
  const b = (busca||'').toLowerCase().trim();
  const lista = (D.fichas||[]).filter(f => !f.pausado && (!b || f.nome.toLowerCase().includes(b)))
    .sort((a,b2) => a.nome.localeCompare(b2.nome,'pt-BR'));

  dd.innerHTML = lista.length
    ? lista.map(f => `
        <div onmousedown="orcClickFichaCardapio('${f.id}')"
          style="padding:8px 14px;cursor:pointer;font-size:12px;color:var(--text);border-bottom:1px solid var(--border)"
          onmouseover="this.style.background='var(--bg3)'" onmouseout="this.style.background=''">
          ${f.nome}${f.variantes?' <span style="color:var(--text3)">('+f.variantes+')</span>':''}
        </div>`).join('')
    : '<div style="padding:10px 14px;color:var(--text3);font-size:12px">Nenhuma ficha encontrada.</div>';
  dd.style.display = 'block';
}

function orcClickFichaCardapio(fichaId) {
  const dd = document.getElementById('orc-ficha-dropdown');
  if (dd) dd.style.display = 'none';
  orcSelecionarFicha(fichaId);
}

// Calcula a lista de itens (insumo + quantidade sugerida) de UMA ficha pra
// um orçamento — extraído de orcSelecionarFicha pra poder ser reaproveitado
// tanto na pré-visualização de uma ficha por vez (Cardápio → busca) quanto
// na aplicação em lote do cardápio sugerido do Tipo de Evento (várias
// fichas de uma vez, ver orcAplicarSugestaoCardapio). Devolve [] se a ficha
// não existir.
//
// 2026-09-14: a quantidade vem de Comercial → Cálculos do Orçamento
// (calcQtdItemOrcamento, base própria por Tipo de Evento — a média real de
// uso, não a "quantidade de levar" da Separação). Não cai mais na
// Estimativa de Bebidas (Ref.Consumo) nem nas Regras de Proporção da
// Separação: por pedido dela, os dois ficaram desligados do Orçamento —
// sem regra cadastrada em Cálculos do Orçamento pra aquele Tipo de Evento,
// o item entra zerado mesmo, pra ela notar e preencher lá (ver aba
// "Catálogo de Insumos").
function _orcItensParaFicha(orc, fichaId) {
  const ficha = (D.fichas||[]).find(f => f.id === fichaId);
  if (!ficha) return [];

  const p           = orc.calcParams || {};
  const conv        = orc.convidados || 0;
  const tipoEvento  = p.tipoEvento || 'outros';
  const autoS       = (typeof _calcAutoStaff === 'function') ? _calcAutoStaff(conv) : {bt:0,bb:0,hb:0,cd:0};
  const bartenders  = p.bartender != null ? Number(p.bartender) : (autoS.bt||0);
  const equipeTotal = bartenders
    + (p.barback != null ? Number(p.barback) : (autoS.bb||0))
    + (p.head    != null ? Number(p.head)    : (autoS.hb||0))
    + (p.coord   != null ? Number(p.coord)   : (autoS.cd||0))
    + (p.copeiro != null ? Number(p.copeiro) : (autoS.cp || 0));

  // Nome oficial do item: se bater (sem acento/caixa) com um insumo do
  // Cadastro, usa a grafia dele — evita duas fichas com o mesmo ingrediente
  // digitado com acento diferente (ex: "LIMÃO DESIDRATADO" x "LIMAO
  // DESIDRATADO") virarem dois itens/insumos separados no orçamento.
  const nomeCanonico = item => (typeof _ocoNomeCanonico === 'function') ? _ocoNomeCanonico(item.nome) : item.nome;

  // Dedupe defensivo: fichas salvas antes da correção de 2026-07-28 podem ter
  // o mesmo item (cat+nome) gravado duas vezes, o que dobrava a quantidade
  // sugerida no Cardápio do Orçamento. Dedupe pelo nome já canonicalizado,
  // não pelo texto cru, pra pegar também variação só de acento.
  const itensVistos = new Set();
  const itensUnicos = (ficha.itens||[]).filter(item => {
    const key = item.cat + '|' + nomeCanonico(item);
    if (itensVistos.has(key)) return false;
    itensVistos.add(key);
    return true;
  });

  return itensUnicos.map(item => {
    const nome   = nomeCanonico(item);
    const qtd    = (typeof calcQtdItemOrcamento === 'function')
      ? calcQtdItemOrcamento(tipoEvento, nome, conv, bartenders, equipeTotal)
      : null;
    const origem = qtd != null ? 'calculoOrcamento' : null;
    return { cat: item.cat, nome, origem, qtd: qtd != null ? qtd : 0 };
  });
}

function orcSelecionarFicha(fichaId) {
  _orcCardapioFichaId = fichaId;
  _orcCardapioItems   = [];
  const orc = _calcGetOrc();
  if (!fichaId || !orc) { if (orc) rOrcCardapio(orc); return; }
  _orcCardapioItems = _orcItensParaFicha(orc, fichaId);
  rOrcCardapio(orc);
}

// Preço que deve preencher automaticamente um insumo vindo do Cardápio/ficha:
// busca no Cadastro de Insumos (preço manual se existir, senão custo de
// reposição — mesma regra de precoEfetivoInsumo, js/insumos.js). Cai pro
// D.precos antigo (Estoque → Preços) só se o item ainda não estiver
// cadastrado em Insumos.
function _orcPrecoInsumo(nome) {
  const insumo = (typeof buscarInsumoPorNome === 'function') ? buscarInsumoPorNome(nome) : null;
  if (insumo) return (typeof precoEfetivoInsumo === 'function') ? precoEfetivoInsumo(insumo) : Number(insumo.precoManual || insumo.custoReposicao || 0);
  return (D.precos && D.precos[nome]) ? (D.precos[nome].custo || 0) : 0;
}

// Preço + flag de revenda pra um item do Cardápio, considerando a temporada
// escolhida no orçamento (aba Evento/Calculadora). Se o insumo tiver revenda
// cadastrada pra essa temporada (Cadastro de Insumos), ela vira o valor final
// do item — sem passar pela margem de segurança/lucro depois (ver
// _orcCalcResumo em orcCalc.js). Sem revenda cadastrada, cai no preço de
// sempre (_orcPrecoInsumo) — retrocompatível com orçamentos já existentes.
function _orcPrecoInsumoComTemporada(nome, temporada) {
  const insumo = (typeof buscarInsumoPorNome === 'function') ? buscarInsumoPorNome(nome) : null;
  if (insumo) {
    const revenda = temporada === 'alta' ? insumo.revendaAltaTemporada : insumo.revendaBaixaTemporada;
    if (revenda) return { valor: Number(revenda), viaRevenda: true };
  }
  return { valor: _orcPrecoInsumo(nome), viaRevenda: false };
}

// (Antigo botão "Atualizar valores" — removido 10-01, ver _orcAtualizarValores.) Traz pra
// dentro deste orçamento específico os valores atuais dos cadastros, sem
// precisar excluir/re-incluir item por item: recalcula os itens automáticos
// da Calculadora (recalcularAutos, já existente) e, pra cada insumo já
// aplicado no Cardápio, re-busca custo/revenda (_orcPrecoInsumoComTemporada)
// e, quando o nome bate com uma Regra de Proporção cadastrada, recalcula
// também a quantidade (calcQtdItem). Sobrescreve ajustes manuais feitos
// nesses valores dentro deste orçamento — por isso pede confirmação antes.
// Não afeta nenhum outro orçamento.
// 10-01: o botão saiu — isto roda sozinho ao abrir o orçamento e a cada
// mudança de parâmetro/convidados/equipe (sem pergunta nem aviso). Valor
// marcado "ajustado à mão" nunca é sobrescrito.
function atualizarValoresOrcamento(orcId) {
  const orc = (D.orcamentos||[]).find(o => o.id === orcId);
  if (!orc) return;
  _orcAtualizarValores(orc);
  _rTabContent();
}

// Traz os valores atuais dos cadastros/Regras do Orçamento pra dentro do
// orçamento aberto (orcAtualId) sem redesenhar nada.
function _orcAtualizarValores(orc) {
  if (!orc || orc.id !== orcAtualId) return;
  recalcularAutos({ semRender: true });

  const p = orc.calcParams || {};
  const conv = orc.convidados || 0;
  const tipoEvento = p.tipoEvento || 'outros';
  const temporada = p.temporada || 'baixa';
  const autoS = _calcAutoStaff(conv);
  const bartenders  = p.bartender != null ? Number(p.bartender) : (autoS.bt||0);
  const equipeTotal = bartenders
    + (p.barback != null ? Number(p.barback) : (autoS.bb||0))
    + (p.head    != null ? Number(p.head)    : (autoS.hb||0))
    + (p.coord   != null ? Number(p.coord)   : (autoS.cd||0))
    + (p.copeiro != null ? Number(p.copeiro) : (autoS.cp || 0));

  (orc.insumos||[]).forEach(ins => {
    if (ins.autoGlobal) return; // já recalculado por recalcularAutos (Itens automáticos)
    if (!ins.manualPreco) {
      const preco = _orcPrecoInsumoComTemporada(ins.nome, temporada);
      ins.custoGarrafa = preco.valor;
      ins.viaRevenda = preco.viaRevenda;
    }
    const qtd = (!ins.manualQtd && typeof calcQtdItemOrcamento === 'function')
      ? calcQtdItemOrcamento(tipoEvento, ins.nome, conv, bartenders, equipeTotal)
      : null;
    if (qtd != null) ins.qtdGarrafas = qtd;
    ins.total = Math.round((ins.qtdGarrafas||0) * (ins.custoGarrafa||0) * 100) / 100;
    if (typeof _orcCaixaCheia === 'function') _orcCaixaCheia(ins); // copo: caixa fechada
  });

  sv('orcamentos');
}

// Garante que orc.insumos tem uma entrada pra cada Regra de Proporção
// marcada "autoOrcamento" (Regras e Cálculos → Proporções) — gera/atualiza
// quantidade (calcQtdItem) e custo (_orcPrecoInsumoComTemporada) sem
// precisar de Ficha de Coquetel (categorias como GELO são excluídas de
// propósito da ficha, ver ITENS_FICHA_COQUETEL em js/regras.js). Chamada
// por recalcularAutos() (js/orcCalc.js). Cada linha gerada aqui é marcada
// com `autoRegra:true` — só essas são criadas/atualizadas/removidas
// automaticamente; insumo manual ou vindo de ficha com o mesmo nome nunca
// é tocado por esta função.
function _sincronizarInsumosAutoRegra(orc, conv, bartenders, equipeTotal) {
  if (!orc.insumos) orc.insumos = [];
  const temporada = (orc.calcParams && orc.calcParams.temporada) || 'baixa';
  // Item que está na lista única de Cálculos do Orçamento → Itens automáticos
  // usa a regra de lá (_sincronizarItensAutoGlobais), não a da Separação —
  // senão entraria duas vezes.
  const naListaGlobal = _orcNomesListaGlobal();
  const regrasAuto = getRegrasItens().filter(r => r.autoOrcamento && !naListaGlobal.has(_orcNormNome(r.item)));

  regrasAuto.forEach(regra => {
    const qtd = calcQtdItem(regra, conv, bartenders, equipeTotal);
    let item = orc.insumos.find(i => i.autoRegra && (i.nome||'').toUpperCase() === (regra.item||'').toUpperCase());
    if (qtd <= 0) {
      if (item) orc.insumos = orc.insumos.filter(i => i !== item);
      return;
    }
    const preco = _orcPrecoInsumoComTemporada(regra.item, temporada);
    if (!item) {
      item = { id: 'ins-auto-' + Date.now() + '-' + Math.random().toString(36).slice(2, 4), nome: regra.item, autoRegra: true };
      orc.insumos.push(item);
    }
    item.cat = regra.cat;
    item.qtdGarrafas = qtd;
    item.custoGarrafa = preco.valor;
    item.viaRevenda = preco.viaRevenda;
    item.total = Math.round(qtd * preco.valor * 100) / 100;
  });

  // Remove itens auto de regra que ela desmarcou/excluiu depois — nunca
  // mexe em item manual ou vindo de ficha (só os marcados autoRegra:true).
  const nomesAtivos = new Set(regrasAuto.map(r => (r.item||'').toUpperCase()));
  orc.insumos = orc.insumos.filter(i => !i.autoRegra || nomesAtivos.has((i.nome||'').toUpperCase()));
}

const _orcNormNome = s => (typeof _ocoNorm === 'function') ? _ocoNorm(s) : String(s || '').toUpperCase().trim();

function _orcNomesListaGlobal() {
  const lista = (D.calculosOrcamento && typeof OCO_LISTA_TODOS !== 'undefined' && D.calculosOrcamento[OCO_LISTA_TODOS]) || [];
  return new Set(lista.map(r => _orcNormNome(r.item)));
}

// Itens da lista única (Cálculos do Orçamento → Itens automáticos) SEM "só
// com cardápio" entram sozinhos em todo orçamento: quantidade da regra ×
// preço do Cadastro de Insumos. Sempre somam, mesmo em categoria "valor teto"
// (_orcInsumoSemValor). Aparecem no bloco da categoria do Cadastro (10-01).
// Regra "pendente" (criada sozinha por categoria Fixa, sem quantidade ainda) não entra. Marcados
// autoGlobal:true — só esses são mexidos aqui.
function _sincronizarItensAutoGlobais(orc, conv, bartenders, equipeTotal, cargoCounts) {
  if (!orc.insumos) orc.insumos = [];
  const temporada = (orc.calcParams && orc.calcParams.temporada) || 'baixa';
  const lista = (D.calculosOrcamento && typeof OCO_LISTA_TODOS !== 'undefined' && D.calculosOrcamento[OCO_LISTA_TODOS]) || [];
  const ativos = lista.filter(r => !r.soSeCardapio && !r.pendente);
  const nomesAtivos = new Set();

  // Item fixo que ela removeu (×) deste orçamento não volta sozinho
  const removidos = orc.autosRemovidos || [];
  ativos.forEach(regra => {
    const qtd = calcQtdItemOrcamento(OCO_LISTA_TODOS, regra.item, conv, bartenders, equipeTotal, cargoCounts) || 0;
    const chave = _orcNormNome(regra.item);
    if (removidos.indexOf('glob:' + chave) !== -1) return;
    let item = orc.insumos.find(i => i.autoGlobal && _orcNormNome(i.nome) === chave);
    if (qtd <= 0 && !(item && item.manualQtd)) {
      if (item) orc.insumos = orc.insumos.filter(i => i !== item);
      return;
    }
    nomesAtivos.add(chave);
    const preco = _orcPrecoInsumoComTemporada(regra.item, temporada);
    if (!item) {
      item = { id: 'ins-glob-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5), nome: regra.item, autoGlobal: true };
      orc.insumos.push(item);
    }
    const insCad = (typeof buscarInsumoPorNome === 'function') ? buscarInsumoPorNome(regra.item) : null;
    item.cat = (insCad && insCad.categoria) || 'ITENS AUTOMÁTICOS';
    // Valor ajustado à mão neste orçamento fica (manualQtd/manualPreco)
    if (!item.manualQtd) item.qtdGarrafas = qtd;
    if (!item.manualPreco) { item.custoGarrafa = preco.valor; item.viaRevenda = preco.viaRevenda; }
    item.total = Math.round((item.qtdGarrafas || 0) * (item.custoGarrafa || 0) * 100) / 100;
  });

  // Tira o que saiu da lista (ou virou "só com cardápio")
  orc.insumos = orc.insumos.filter(i => !i.autoGlobal || nomesAtivos.has(_orcNormNome(i.nome)));
  orc.insumos = orc.insumos.filter(i => !i.autoGlobal || removidos.indexOf('glob:' + _orcNormNome(i.nome)) === -1);
  // Mesmo item que antes vinha do AUTO ORÇ. da Separação sai de lá
  orc.insumos = orc.insumos.filter(i => !i.autoRegra || !_orcNomesListaGlobal().has(_orcNormNome(i.nome)));
}

// Mescla uma lista de itens (insumo + qtd, formato de _orcItensParaFicha) no
// orc.insumos — extraído de orcAplicarCardapio pra ser reaproveitado tanto
// ao aplicar uma ficha por vez quanto ao aplicar várias de uma vez (cardápio
// sugerido do Tipo de Evento, ver orcAplicarSugestaoCardapio). Devolve
// {adicionados, atualizados}.
// Coquetéis aplicados no orçamento, na ORDEM EM QUE FORAM ADICIONADOS (pedido
// 12-10: o contrato saía com o cardápio fora da ordem da proposta). Antes a
// ordem vinha da lista de insumos: coquetel adicionado depois que usa um
// insumo já presente (ex: gin) "subia" pro lugar desse insumo.
// orc.ordemCoqueteis guarda a ordem a partir de agora; orçamento antigo (sem
// ela) usa a hora de criação do insumo mais novo de cada coquetel (o id
// "ins-<timestamp>" é criado quando o coquetel é aplicado).
// Usada na aba Cardápio, na proposta e no contrato.
function _orcCoqueteisOrdem(orc) {
  var insumos = (orc && orc.insumos) || [];
  var presentes = [];
  var maisNovo = {};
  insumos.forEach(function(ins, idx) {
    var m = /^ins-(\d{13})/.exec(String(ins.id || ''));
    var ts = m ? Number(m[1]) : 0;
    (ins.coqueteis || []).forEach(function(c) {
      if (presentes.indexOf(c) === -1) presentes.push(c);
      if (!(c in maisNovo) || ts > maisNovo[c]) maisNovo[c] = ts;
    });
  });
  var salva = ((orc && orc.ordemCoqueteis) || []).filter(function(c) { return presentes.indexOf(c) !== -1; });
  // Os que não estão na ordem salva (orçamento antigo): pela hora do insumo
  // mais novo; empate ou sem hora, mantém a ordem da lista de insumos.
  var resto = presentes.filter(function(c) { return salva.indexOf(c) === -1; });
  resto.sort(function(a, b) { return (maisNovo[a] - maisNovo[b]) || (presentes.indexOf(a) - presentes.indexOf(b)); });
  return salva.concat(resto);
}

// Registra o coquetel no fim da ordem (ao aplicar uma ficha). Na 1ª vez,
// guarda antes a ordem atual dos que já estavam, pra eles não mudarem.
function _orcRegistrarOrdemCoquetel(orc, fichaNome) {
  if (!fichaNome) return;
  if (!Array.isArray(orc.ordemCoqueteis)) orc.ordemCoqueteis = _orcCoqueteisOrdem(orc);
  if (orc.ordemCoqueteis.indexOf(fichaNome) === -1) orc.ordemCoqueteis.push(fichaNome);
}

function _orcMergeItensCardapio(orc, items, fichaNome, temporada) {
  if (!orc.insumos) orc.insumos = [];
  _orcRegistrarOrdemCoquetel(orc, fichaNome);
  let adicionados = 0, atualizados = 0;
  items.forEach(item => {
    // Nome sempre o específico da ficha ("VODKA ABSOLUT 1000ML"), que é o
    // que bate com o Cadastro de Insumos — nunca um nome genérico, senão
    // duas marcas diferentes (ex: dois gins) fundiam numa linha só.
    const nome = item.nome;
    const qtd  = item.qtd;
    // nomeOriginal: linha cujo copo/destilado foi trocado neste orçamento
    // (orcTrocarInsumo) — re-aplicar a ficha soma na troca, não duplica.
    const existing = orc.insumos.find(i => i.nome === nome) || orc.insumos.find(i => i.nomeOriginal === nome)
      || orc.insumos.find(i => (i.nomesFicha || []).includes(nome));
    if (existing) {
      if (!existing.manualQtd) existing.qtdGarrafas = qtd; // ajuste à mão fica
      // Backfill: só preenche se ainda estiver zerado (nunca sobrescreve um
      // custo que ela já tenha ajustado manualmente na tabela do orçamento).
      if (!existing.custoGarrafa) {
        const p = _orcPrecoInsumoComTemporada(nome, temporada);
        existing.custoGarrafa = p.valor;
        existing.viaRevenda = p.viaRevenda;
      }
      existing.total = Math.round(qtd * (existing.custoGarrafa||0) * 100) / 100;
      if (!existing.cat) existing.cat = item.cat;
      if (!existing.coqueteis) existing.coqueteis = [];
      if (fichaNome && !existing.coqueteis.includes(fichaNome)) existing.coqueteis.push(fichaNome);
      atualizados++;
    } else {
      const p = _orcPrecoInsumoComTemporada(nome, temporada);
      orc.insumos.push({
        id: 'ins-' + Date.now() + '-' + Math.random().toString(36).slice(2,4),
        nome, qtdGarrafas: qtd, custoGarrafa: p.valor, viaRevenda: p.viaRevenda,
        total: Math.round(qtd * p.valor * 100) / 100,
        cat: item.cat,
        coqueteis: fichaNome ? [fichaNome] : [],
      });
      adicionados++;
    }
  });
  return { adicionados, atualizados };
}

// Aplica de uma vez TODOS os coquetéis marcados como sugestão do Tipo de
// Evento deste orçamento (Comercial → Cálculos do Orçamento → seção
// "Coquetéis deste Tipo de Evento") — pra quem cria o orçamento não
// precisar escolher ficha por ficha; só ajusta depois se o cliente pedir
// algo diferente. opts.silencioso pula o alerta (usado ao criar o
// orçamento, onde o resultado já aparece na tela em seguida).
function orcAplicarSugestaoCardapio(orcId, opts) {
  opts = opts || {};
  const orc = (D.orcamentos||[]).find(o => o.id === orcId);
  if (!orc) return;
  const tipoEvento = (orc.calcParams||{}).tipoEvento;
  const fichaIds = (typeof _ocoCoqueteisDoTipo === 'function') ? _ocoCoqueteisDoTipo(tipoEvento) : [];
  if (!fichaIds.length) {
    if (!opts.silencioso) alert2('Nenhum coquetel sugerido pra este Tipo de Evento ainda. Configure em Comercial → Cálculos do Orçamento.', 'error');
    return;
  }
  const temporada = (orc.calcParams && orc.calcParams.temporada) || 'baixa';
  let adicionados = 0, atualizados = 0, aplicados = 0;
  fichaIds.forEach(fichaId => {
    const ficha = (D.fichas||[]).find(f => f.id === fichaId);
    if (!ficha) return;
    const items = _orcItensParaFicha(orc, fichaId);
    const r = _orcMergeItensCardapio(orc, items, ficha.nome, temporada);
    adicionados += r.adicionados; atualizados += r.atualizados; aplicados++;
  });
  sv('orcamentos');
  if (!opts.silencioso) alert2(`✅ ${aplicados} coquetel(is) sugerido(s) aplicado(s) — ${adicionados} insumo(s) adicionado(s)${atualizados?' · '+atualizados+' atualizado(s)':''}.`);
  rOrcCardapio(orc);
}

function orcAplicarCardapio(orcId) {
  const orc = (D.orcamentos||[]).find(o => o.id === orcId);
  if (!orc) return;
  const temporada = (orc.calcParams && orc.calcParams.temporada) || 'baixa';
  const fichaAtual = (D.fichas||[]).find(f => f.id === _orcCardapioFichaId);
  const fichaNome  = fichaAtual ? fichaAtual.nome : '';
  _orcCardapioItems.forEach((item, idx) => {
    const inp = document.getElementById('orc-card-item-' + idx);
    if (inp) item.qtd = parseInt(inp.value) || 0;
  });
  const { adicionados, atualizados } = _orcMergeItensCardapio(orc, _orcCardapioItems, fichaNome, temporada);
  sv('orcamentos');
  _orcCardapioFichaId = '';
  _orcCardapioItems   = [];
  alert2(`✅ ${adicionados} insumo(s) adicionado(s)${atualizados?' · '+atualizados+' atualizado(s)':''}.`);
  rOrcCardapio(orc);
}

function orcLimparCardapio() {
  _orcCardapioFichaId = '';
  _orcCardapioItems   = [];
  const orc = _calcGetOrc();
  if (orc) rOrcCardapio(orc);
}

// ─── ABA SERVIÇOS OPCIONAIS ───────────────────────────────────────────────────

function rOrcServicos(orc) {
  const el = document.getElementById('orc-det-content');
  if (!el) return;
  const servicos = orc.servicos || [];
  const totalSvc = servicos.reduce((s,v) => s + (v.total||0), 0);

  el.innerHTML = `
    <div style="background:var(--bg2);border:1px solid var(--border);border-left:3px solid var(--purple);border-radius:var(--radius)">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid var(--border)">
        <span style="font-size:12px;font-weight:700;color:var(--purple)">➕ Serviços Opcionais</span>
        <span style="font-size:13px;font-weight:700;font-family:var(--mono);color:var(--purple)">${fR(totalSvc)}</span>
      </div>
      ${servicos.length ? `
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <thead>
            <tr style="font-size:9px;text-transform:uppercase;color:var(--text3);border-bottom:1px solid var(--border)">
              <th style="padding:5px 10px;text-align:left;font-weight:500">Serviço</th>
              <th style="padding:5px 6px;text-align:right;font-weight:500">Qtd</th>
              <th style="padding:5px 6px;text-align:right;font-weight:500">Preço unit.</th>
              <th style="padding:5px 6px;text-align:right;font-weight:500">Total</th>
              <th style="width:28px"></th>
            </tr>
          </thead>
          <tbody>
            ${servicos.map(svc => `
              <tr style="border-bottom:1px solid var(--border)">
                <td style="padding:6px 10px;font-weight:500;color:var(--text)">${svc.nome}</td>
                <td style="padding:4px 6px;text-align:right">
                  <input type="number" value="${svc.qtd}" min="0" step="1"
                    onchange="updateServico('${orc.id}','${svc.id}','qtd',this.value)"
                    style="width:65px;text-align:right;font-size:12px;padding:3px 5px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:4px;font-family:var(--mono)">
                </td>
                <td style="padding:4px 6px;text-align:right">
                  <input type="text" inputmode="decimal" value="${svc.precoUnit ? fmtValorBR(svc.precoUnit) : ''}" placeholder="0,00"
                    onchange="updateServico('${orc.id}','${svc.id}','precoUnit',this.value)"
                    style="width:85px;text-align:right;font-size:12px;padding:3px 5px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:4px;font-family:var(--mono)">
                </td>
                <td style="padding:6px 8px;text-align:right;font-family:var(--mono);font-weight:700;color:var(--purple)">${fR(svc.total||0)}</td>
                <td style="padding:6px 8px;text-align:center">
                  <span onclick="removerServico('${orc.id}','${svc.id}')" style="cursor:pointer;color:var(--red);font-size:15px;line-height:1">×</span>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>` : `
          <div style="padding:24px;text-align:center;color:var(--text3);font-size:12px">
            Nenhum serviço opcional adicionado.
          </div>`}
      <div style="padding:10px 14px;border-top:1px solid var(--border);background:var(--bg3);border-radius:0 0 var(--radius) var(--radius)">
        <div style="font-size:10px;font-weight:600;color:var(--text3);text-transform:uppercase;margin-bottom:8px">+ Adicionar serviço</div>
        ${(typeof getOpcionais === 'function' && getOpcionais().length) ? `
        <div style="margin-bottom:8px">
          <label style="font-size:9px;color:var(--text3);display:block;margin-bottom:2px">Adicionar um opcional cadastrado (Regras e Cálculos → Opcionais) — entra direto, ajuste a qtd na lista</label>
          <select onchange="if(this.value)orcAddServicoDeOpcional('${orc.id}',this.value)"
            style="width:100%;max-width:280px;font-size:11px;padding:5px 7px;background:var(--bg4);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius)">
            <option value="">— escolher —</option>
            ${getOpcionais().map(o => `<option value="${o.id}">${(o.nome||'').replace(/</g,'&lt;')}</option>`).join('')}
          </select>
        </div>` : ''}
        <div style="display:grid;grid-template-columns:1fr 80px 110px auto;gap:8px;align-items:flex-end">
          <div>
            <label style="font-size:9px;color:var(--text3);display:block;margin-bottom:2px">Nome do serviço</label>
            <input id="svc-nome" type="text" placeholder="Ex: Coquetel de boas-vindas, Aluguel de equipamento..."
              style="width:100%;font-size:11px;padding:5px 7px;background:var(--bg4);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius)">
          </div>
          <div>
            <label style="font-size:9px;color:var(--text3);display:block;margin-bottom:2px">Qtd</label>
            <input id="svc-qtd" type="number" min="1" step="1" value="1"
              style="width:100%;font-size:11px;padding:5px 7px;background:var(--bg4);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius);font-family:var(--mono)">
          </div>
          <div>
            <label style="font-size:9px;color:var(--text3);display:block;margin-bottom:2px">Preço unit. (R$)</label>
            <input id="svc-preco" type="text" inputmode="decimal" placeholder="0,00"
              style="width:100%;font-size:11px;padding:5px 7px;background:var(--bg4);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius);font-family:var(--mono)">
          </div>
          <button onclick="addServico('${orc.id}')"
            style="background:var(--purple-solid);border:none;color:white;border-radius:var(--radius);font-size:11px;padding:6px 14px;cursor:pointer;white-space:nowrap;font-weight:600">+ Adicionar</button>
        </div>
      </div>
    </div>`;
}

// Preenche o formulário "Adicionar serviço" a partir de um opcional cadastrado
// (js/opcionais.js) — nome + preço de referência. Ela revisa e clica em
// "+ Adicionar". Não altera o modelo de orc.servicos[].
// Escolher um opcional cadastrado já adiciona ele (qtd 1, preço do cadastro)
// — antes só preenchia o formulário e precisava clicar em "+ Adicionar".
// Se já estiver na lista, soma 1 na quantidade. Guarda opcionalId: a aba
// Proposta usa pra levar o opcional com quantidade e total.
function orcAddServicoDeOpcional(orcId, opcId) {
  const orc = (D.orcamentos||[]).find(o => o.id === orcId);
  const o = (typeof buscarOpcionalPorId === 'function') ? buscarOpcionalPorId(opcId) : null;
  if (!orc || !o) return;
  if (!orc.servicos) orc.servicos = [];
  const preco = (typeof precoOpcional === 'function') ? precoOpcional(o) : (o.precoPadrao || 0);
  const ja = orc.servicos.find(s => s.opcionalId === o.id);
  if (ja) {
    ja.qtd = (ja.qtd || 0) + 1;
    ja.total = Math.round(ja.qtd * (ja.precoUnit || 0) * 100) / 100;
  } else {
    orc.servicos.push({
      id: 'svc-' + Date.now() + Math.random().toString(36).slice(2,4),
      opcionalId: o.id, nome: o.nome || '', qtd: 1, precoUnit: preco,
      total: Math.round(preco * 100) / 100
    });
  }
  sv('orcamentos');
  rOrcServicos(orc);
}

function addServico(orcId) {
  const nome  = document.getElementById('svc-nome')?.value?.trim();
  const qtd   = parseFloat(document.getElementById('svc-qtd')?.value)   || 1;
  const preco = parseValorBR(document.getElementById('svc-preco')?.value);
  if (!nome) { alert2('Informe o nome do serviço.', 'error'); return; }
  const orc = (D.orcamentos||[]).find(o => o.id === orcId);
  if (!orc) return;
  if (!orc.servicos) orc.servicos = [];
  orc.servicos.push({
    id: 'svc-' + Date.now() + Math.random().toString(36).slice(2,4),
    nome, qtd, precoUnit: preco,
    total: Math.round(qtd * preco * 100) / 100
  });
  sv('orcamentos');
  rOrcServicos(orc);
}

function updateServico(orcId, svcId, campo, valor) {
  const orc = (D.orcamentos||[]).find(o => o.id === orcId);
  if (!orc) return;
  const svc = (orc.servicos||[]).find(s => s.id === svcId);
  if (!svc) return;
  svc[campo] = campo === 'precoUnit' ? parseValorBR(valor) : (parseFloat(valor) || 0);
  svc.total  = Math.round((svc.qtd||0) * (svc.precoUnit||0) * 100) / 100;
  sv('orcamentos');
  rOrcServicos(orc);
}

function removerServico(orcId, svcId) {
  const orc = (D.orcamentos||[]).find(o => o.id === orcId);
  if (!orc) return;
  orc.servicos = (orc.servicos||[]).filter(s => s.id !== svcId);
  sv('orcamentos');
  rOrcServicos(orc);
}

// ═══════════════════════════════════════════════════════════════════════════
