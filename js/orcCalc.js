// ─── CALCULADORA DE ORÇAMENTO ─────────────────────────────────────────────────

var _orcCardapioOpen  = false;
var _orcCardapioFichaId = '';
var _orcCardapioItems = []; // [{cat, nome, rcNome, qtd}]

// Valores padrão (fallback). O valor efetivo usado nos cálculos vem de
// getOrcPrecos(), que sobrepõe D.orcPrecos (editável em Regras e Cálculos →
// 💰 Preços do Orçamento) por cima destes padrões.
//
// bt/bb/hb/cd/cp (preço de equipe) NÃO ficam mais aqui — vêm do Cadastro de
// Cargos (js/cargos.js, buscarCargoPorKey()). Este objeto guarda só o que
// ainda é específico do orçamento: Carregamento (ca), Refrigério (rf) e
// Limpeza (la) da equipe. As faixas usam as mesmas 7 de REGIOES_LOCAL
// (cargos.js) — antes eram 7 faixas diferentes, específicas do orçamento.
var CALC_LOCAIS_PADRAO = {
  area_central:  { label:'Área Central BH',           la:35, rf:35, ca:400  },
  jardim_canada: { label:'Jardim Canadá / C. Nova',    la:35, rf:35, ca:600  },
  reg_metro:     { label:'Região Metropolitana',       la:35, rf:35, ca:800  },
  viagem_100:    { label:'Viagem 50 a 100 km',         la:35, rf:45, ca:2500 },
  viagem_250:    { label:'Viagem 101 a 250 km',        la:35, rf:45, ca:4500 },
  viagem_400:    { label:'Viagem 251 a 400 km',        la:45, rf:45, ca:6500 },
  viagem_mais:   { label:'Viagem acima de 400 km',     la:0,  rf:0,  ca:0    },
};

// ─── FATORES DE PREÇO (dinâmicos) ──────────────────────────────────────────────
// Substituem os antigos CALC_COND_PADRAO/CALC_DESC_PADRAO/CALC_CI_PADRAO/
// CALC_PERDA_PADRAO/CALC_SEG_PADRAO/CALC_VAS_PADRAO (valores fixos no código,
// sem tela de edição de nome/ordem). Cada fator tem nome editável e uma ou
// mais opções (ex. Padrão/Simples), cada opção com um valor "por convidado"
// ou "fixo" — editável em Regras e Cálculos → Preços do Orçamento
// (rPrecosOrcamento, js/regras.js). Os 6 fatores abaixo (builtin:true) não
// podem ser excluídos porque recalcularAutos() os lê por id; fatores novos
// criados nessa tela podem. 'seg' é especial: suas opções não ficam salvas
// aqui, vêm do Cadastro de Tipos de Evento (opcoesFonte:'tiposEvento',
// js/tiposEvento.js) — criar um tipo de evento novo já cria a opção de
// Seguro correspondente (valor 0 até ela editar).
var ORC_FATORES_PADRAO = [
  { id:'cond',  nome:'Condicional (por convidado)',                tipoValor:'porConvidado', unicoValor:false, opcoesFonte:null,         secao:'custos', builtin:true, chavePadrao:'padrao',
    opcoes:[{chave:'padrao',label:'Padrão',valor:1.0417},{chave:'simples',label:'Simples',valor:0.63}] },
  { id:'desc',  nome:'Descartáveis (por convidado)',                tipoValor:'porConvidado', unicoValor:true,  opcoesFonte:null,         secao:'custos', builtin:true, chavePadrao:null,
    opcoes:[{chave:'_unico',label:'Valor',valor:0.6417}] },
  { id:'ci',    nome:'Cobertura de Insumos (por convidado)',        tipoValor:'porConvidado', unicoValor:false, opcoesFonte:null,         secao:'custos', builtin:true, chavePadrao:'normal',
    opcoes:[{chave:'normal',label:'Normal',valor:3.4417},{chave:'reduzido',label:'Reduzido',valor:2.53}] },
  { id:'perda', nome:'Previsão de Perda (por convidado)',           tipoValor:'porConvidado', unicoValor:false, opcoesFonte:null,         secao:'custos', builtin:true, chavePadrao:'padrao',
    opcoes:[{chave:'reduzida',label:'Reduzida',valor:0.42},{chave:'padrao',label:'Padrão',valor:0.60},{chave:'alta',label:'Alta',valor:0.85}] },
  { id:'seg',   nome:'Seguro (por convidado, por tipo de evento)',  tipoValor:'porConvidado', unicoValor:false, opcoesFonte:'tiposEvento', secao:'seguro', builtin:true, chavePadrao:null,
    opcoes:[{chave:'casamento',label:'Casamento',valor:1.67},{chave:'15anos',label:'15 Anos',valor:1.67},{chave:'formatura',label:'Formatura',valor:3.30},{chave:'outros',label:'Outros',valor:2.20}] },
  { id:'vas',   nome:'Vasilhames (valor fixo, por complexidade)',   tipoValor:'fixo',         unicoValor:false, opcoesFonte:null,         secao:'copos',  builtin:true, chavePadrao:'padrao',
    opcoes:[{chave:'simples',label:'Simples',valor:133.33},{chave:'padrao',label:'Padrão',valor:191.67},{chave:'complexo',label:'Complexo',valor:241.67}] },
];

var ORC_BLOCOS_ORDEM_PADRAO = ['equipe', 'locais', 'cond', 'desc', 'ci', 'perda', 'seg', 'vas'];

// ─── BLOCOS DA CALCULADORA (seções + categorias de insumo) ─────────────────
// Seções fixas dos itens automáticos/manuais. Categoria de preço (fator) pode
// cair numa delas ou ter BLOCO PRÓPRIO (fator.secao === fator.id) — antes
// toda categoria nova ia pra "Custos variáveis" (ex.: Gelo, 10-01).
var ORC_SECOES_PADRAO = [
  { id:'equipe',    label:'👥 Equipe',             cor:'var(--blue)' },
  { id:'logistica', label:'🚚 Logística',           cor:'var(--amber)' },
  { id:'custos',    label:'💸 Custos variáveis',    cor:'var(--purple)' },
  { id:'seguro',    label:'🛡️ Seguro',              cor:'#BE185D' },
  { id:'copos',     label:'🥂 Vasilhames',          cor:'#0E7490' },
  { id:'extras',    label:'➕ Extras',               cor:'#94A3B8' },
];
var _ORC_CORES_BLOCO_PROPRIO = ['#0E7490', 'var(--red)', 'var(--green)', 'var(--amber)', 'var(--purple)', 'var(--green)'];

function _orcSecoesCalc() {
  // Nome das seções fixas é editável (Regras do Orçamento → "renomear"),
  // guardado em D.orcPrecos.nomesSecoes[id]; renomeada fica sem o ícone.
  var nomes = (D.orcPrecos && D.orcPrecos.nomesSecoes) || {};
  var out = ORC_SECOES_PADRAO.map(function(s) {
    return nomes[s.id] ? Object.assign({}, s, { label: nomes[s.id], semIcone: true }) : s;
  });
  getOrcFatores().forEach(function(f, i) {
    if (f.pausado || !f.secao || out.some(function(s) { return s.id === f.secao; })) return;
    out.push({ id: f.secao, label: f.nome.replace(/\s*\([^)]*\)\s*$/, ''), cor: _ORC_CORES_BLOCO_PROPRIO[i % _ORC_CORES_BLOCO_PROPRIO.length], proprio: true });
  });
  return out;
}

// Item automático de categoria de preço segue a seção ATUAL da categoria
// (mudar a seção não exige recalcular cada orçamento).
function _orcSecaoDoItem(item) {
  if (item && item.auto && typeof item.id === 'string' && item.id.indexOf('auto-') === 0) {
    var f = buscarOrcFatorPorId(item.id.slice(5));
    if (f && f.secao) return f.secao;
  }
  return item.secao;
}

function _orcChaveCat(cat) {
  var n = (typeof _orcNormNome === 'function') ? _orcNormNome(cat) : String(cat || '').toUpperCase();
  return 'cat:' + n;
}

// Ordem dos blocos na Calculadora (Cálculos do Orçamento → Ordem na
// Calculadora). `chaves` = blocos presentes; os que ela ainda não ordenou vão
// pro fim, na ordem padrão (categorias de insumo e depois seções).
function _orcOrdenarBlocos(chaves) {
  var salvo = (D.orcPrecos && D.orcPrecos.ordemCalculadora) || [];
  var pos = function(k) { var i = salvo.indexOf(k); return i === -1 ? 100000 + chaves.indexOf(k) : i; };
  return chaves.slice().sort(function(a, b) { return pos(a) - pos(b); });
}

// Semeia D.orcFatores/D.orcBlocosOrdem uma única vez (idempotente) — depois
// disso ela é livre pra renomear/adicionar/reordenar sem nunca ser resetada.
// Note que os VALORES continuam guardados só em D.orcPrecos (getOrcPrecos()),
// aqui fica só a definição (nome, quais opções existem). A ORDEM não fica no
// fator — vive só em D.orcBlocosOrdem (única fonte de verdade, evita os dois
// ficarem dessincronizados quando ela usa as setas ▲▼).
function migrarOrcFatores() {
  if (!D.orcFatores || !D.orcFatores.length) {
    D.orcFatores = ORC_FATORES_PADRAO.map(function(f) {
      return {
        id: f.id, nome: f.nome, tipoValor: f.tipoValor, unicoValor: f.unicoValor,
        opcoesFonte: f.opcoesFonte, secao: f.secao, builtin: f.builtin, chavePadrao: f.chavePadrao,
        opcoes: f.opcoes.map(function(o) { return { chave: o.chave, label: o.label }; }),
      };
    });
    sv('orcFatores');
  }
  if (!D.orcBlocosOrdem || !D.orcBlocosOrdem.length) {
    D.orcBlocosOrdem = ORC_BLOCOS_ORDEM_PADRAO.slice();
    sv('orcBlocosOrdem');
  }
  // Categoria criada por ela antes de 10-01 caía em "Custos variáveis" sem
  // escolha — passa pra bloco próprio (uma vez; depois vale o que ela escolher).
  var mudouSecao = false;
  D.orcFatores.forEach(function(f) {
    // (sem seção gravada também conta — o orçamento tratava como 'custos')
    if (!f.builtin && (!f.secao || f.secao === 'custos') && !f.secaoEscolhida) { f.secao = f.id; f.secaoEscolhida = true; mudouSecao = true; }
  });
  if (mudouSecao) sv('orcFatores');
  var faltantes = D.orcFatores.map(function(f) { return f.id; })
    .filter(function(id) { return D.orcBlocosOrdem.indexOf(id) === -1; });
  if (faltantes.length) { D.orcBlocosOrdem = D.orcBlocosOrdem.concat(faltantes); sv('orcBlocosOrdem'); }
}

// Fatores ordenados pela posição em D.orcBlocosOrdem — mesma ordem usada na
// tela de Preços do Orçamento (setas ▲▼) e no painel de parâmetros da
// Calculadora, sempre em sincronia.
function getOrcFatores() {
  migrarOrcFatores();
  var ordem = D.orcBlocosOrdem;
  return D.orcFatores.slice().sort(function(a, b) { return ordem.indexOf(a.id) - ordem.indexOf(b.id); });
}

// Categoria pausada = fica configurada, mas não entra em nenhum orçamento
// por enquanto (ex.: Seguro Quebra enquanto não está sendo cobrado).
function _orcItemPausado(item) {
  if (!item || !item.auto || typeof item.id !== 'string' || item.id.indexOf('auto-') !== 0) return false;
  var f = buscarOrcFatorPorId(item.id.slice(5));
  return !!(f && f.pausado);
}

function buscarOrcFatorPorId(id) {
  return (D.orcFatores || []).find(function(f) { return f.id === id; }) || null;
}

// Opções selecionáveis de um fator — pra 'seg' vêm do Cadastro de Tipos de
// Evento (dinâmico), pros demais vêm da própria definição do fator.
function _orcFatorOpcoes(fator) {
  if (fator.opcoesFonte === 'tiposEvento') {
    return (typeof getTiposEvento === 'function') ? getTiposEvento().map(function(t) { return { chave: t.id, label: t.nome }; }) : [];
  }
  return fator.opcoes || [];
}

var _ORC_FATOR_PARAM_LEGADO = { cond: 'cfCond', ci: 'cfCI', perda: 'cfPerda', vas: 'cfVas' };
// Nome do campo em orc.calcParams que guarda a opção escolhida desse fator
// naquele orçamento. Os 4 fatores originais mantêm os nomes de sempre
// (cfCond/cfCI/cfPerda/cfVas) pra não precisar migrar orçamentos já salvos;
// fatores novos usam cf_<id>.
function _orcFatorParamKey(fatorId) {
  return _ORC_FATOR_PARAM_LEGADO[fatorId] || ('cf_' + fatorId);
}

function getOrcBlocosOrdem() {
  migrarOrcFatores();
  return D.orcBlocosOrdem.slice();
}

// Troca a posição de um bloco (fator, 'equipe' ou 'locais') com o vizinho —
// usado pelos botões ↑/↓ em Regras e Cálculos → Preços do Orçamento.
function moverOrcBloco(id, dir) {
  var ordem = getOrcBlocosOrdem();
  var idx = ordem.indexOf(id);
  var alvo = idx + dir;
  if (idx === -1 || alvo < 0 || alvo >= ordem.length) return;
  var tmp = ordem[idx]; ordem[idx] = ordem[alvo]; ordem[alvo] = tmp;
  D.orcBlocosOrdem = ordem;
  sv('orcBlocosOrdem');
  if (typeof rPrecosOrcamento === 'function') rPrecosOrcamento();
}

// ─── PREÇOS EDITÁVEIS ─────────────────────────────────────────────────────────
// Mescla os padrões acima com o que estiver salvo em D.orcPrecos, campo a
// campo — assim um valor que ela não editou continua vindo do padrão, mesmo
// que ela já tenha customizado outros.
function _orcMergeCat(padrao, salvo) {
  var keys = Object.keys(padrao);
  Object.keys(salvo || {}).forEach(function(k) { if (keys.indexOf(k) === -1) keys.push(k); });
  var out = {};
  keys.forEach(function(k) {
    var d = padrao[k], s = salvo && salvo[k];
    if ((d && typeof d === 'object') || (s && typeof s === 'object')) out[k] = Object.assign({}, d || {}, s || {});
    else out[k] = (s != null) ? s : d;
  });
  return out;
}

function getOrcPrecos() {
  _migrarOrcPrecosLocaisSeNecessario();
  migrarOrcFatores();
  var salvo = D.orcPrecos || {};
  var out = { locais: _orcMergeCat(CALC_LOCAIS_PADRAO, salvo.locais) };
  getOrcFatores().forEach(function(fator) {
    var padraoDef = ORC_FATORES_PADRAO.find(function(f) { return f.id === fator.id; });
    if (fator.unicoValor) {
      var padraoVal = (padraoDef && padraoDef.opcoes[0]) ? padraoDef.opcoes[0].valor : 0;
      out[fator.id] = salvo[fator.id] != null ? Number(salvo[fator.id]) : padraoVal;
    } else {
      var padraoObj = {};
      _orcFatorOpcoes(fator).forEach(function(o) {
        var seedOpt = padraoDef && padraoDef.opcoes.find(function(x) { return x.chave === o.chave; });
        padraoObj[o.chave] = seedOpt ? seedOpt.valor : 0; // opção sem valor de fábrica (ex: tipo de evento novo) começa em 0
      });
      out[fator.id] = _orcMergeCat(padraoObj, salvo[fator.id]);
    }
  });
  return out;
}

// D.orcPrecos.locais foi editado numa versão anterior (esquema de 7 faixas
// próprio do orçamento: viagem_60/100/200/300) — traduz pro esquema novo,
// compartilhado com o Cadastro de Cargos (viagem_100/250/400/mais), usando o
// mesmo mapa de aproximação de js/cargos.js. Idempotente: só roda uma vez,
// nunca sobrescreve um valor que já esteja no formato novo.
function _migrarOrcPrecosLocaisSeNecessario() {
  var salvo = D.orcPrecos && D.orcPrecos.locais;
  if (!salvo) return false;
  var temEsquemaAntigo = salvo.viagem_60 || salvo.viagem_200 || salvo.viagem_300;
  if (!temEsquemaAntigo) return false;
  if (typeof _MAPA_LOCAL_ORCAMENTO_PARA_REGIAO === 'undefined') return false;

  var novo = {};
  Object.keys(salvo).forEach(function(chaveAntiga) {
    var chaveNova = _MAPA_LOCAL_ORCAMENTO_PARA_REGIAO[chaveAntiga] || chaveAntiga;
    var aproximado = chaveNova !== chaveAntiga;
    var atual = salvo[chaveAntiga] || {};
    if (!novo[chaveNova]) novo[chaveNova] = {};
    ['la', 'rf', 'ca'].forEach(function(campo) {
      if (atual[campo] != null && novo[chaveNova][campo] == null) novo[chaveNova][campo] = atual[campo];
    });
    if (aproximado) novo[chaveNova].aproximado = true;
  });

  D.orcPrecos.locais = novo;
  sv('orcPrecos');
  return true;
}

// Traduz orc.calcParams.local do esquema antigo (viagem_60/100/200/300) pro
// novo (viagem_100/250/400/mais, igual ao Cadastro de Cargos) e persiste a
// tradução no próprio orçamento. Idempotente — se já estiver no novo esquema
// (ou for uma das 3 regiões fixas), não faz nada.
function _migrarLocalOrcamento(calcParams) {
  var localKey = calcParams.local || 'area_central';
  if (typeof _MAPA_LOCAL_ORCAMENTO_PARA_REGIAO === 'undefined') return localKey;
  var chaveNova = _MAPA_LOCAL_ORCAMENTO_PARA_REGIAO[localKey];
  if (chaveNova && chaveNova !== localKey) {
    calcParams.local = chaveNova;
    return chaveNova;
  }
  return localKey;
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

// Nome (editável em Cálculos do Orçamento → Preços, Equipe e Taxas) dos itens
// automáticos por local: rf/la/ca.
var _ORC_NOMES_LOCAIS_PADRAO = { rf: 'Refrigério equipe', la: 'Limpeza equipe', ca: 'Carregamento' };
function _orcNomeItemLocal(campo) {
  var n = D.orcPrecos && D.orcPrecos.nomesLocais && D.orcPrecos.nomesLocais[campo];
  return n || _ORC_NOMES_LOCAIS_PADRAO[campo] || campo;
}

function _calcGetOrc() {
  return (D.orcamentos || []).find(o => o.id === orcAtualId);
}

// Regra de equipe sugerida por cargo (Cálculos do Orçamento → Preços, Equipe
// e Taxas → "Regra de equipe"). Por cargo: 1 a cada `aCada` convidados (0 =
// não escala com convidados), no mínimo `min`, e só entra acima de `acima`
// convidados (0 = sempre). Padrão = a regra fixa que existia antes (10-16).
var ORC_EQUIPE_REGRA_PADRAO = {
  bt: { aCada: 50,  min: 1, acima: 0 },
  bb: { aCada: 100, min: 1, acima: 0 },
  hb: { aCada: 0,   min: 1, acima: 500 },
  cd: { aCada: 0,   min: 1, acima: 1000 },
  cp: { aCada: 0,   min: 0, acima: 0 },
};
function getOrcEquipeRegra() {
  var salvo = (D.orcPrecos && D.orcPrecos.equipeRegra) || {};
  var out = {};
  Object.keys(ORC_EQUIPE_REGRA_PADRAO).forEach(function(k) {
    out[k] = Object.assign({}, ORC_EQUIPE_REGRA_PADRAO[k], salvo[k] || {});
  });
  return out;
}

function _calcAutoStaff(pax) {
  var regra = getOrcEquipeRegra();
  var out = {};
  Object.keys(regra).forEach(function(k) {
    var r = regra[k];
    var aCada = Number(r.aCada) || 0, min = Number(r.min) || 0, acima = Number(r.acima) || 0;
    if (acima > 0 && pax <= acima) { out[k] = 0; return; }
    out[k] = Math.max(min, aCada > 0 ? Math.ceil(pax / aCada) : 0);
  });
  return out;
}

// Itens extras por local criados por ela (ex: Refrigério jantar), além dos 3
// fixos rf/la/ca. Valor de cada local fica em D.orcPrecos.locais[local][id].
// tipo 'colaborador' = valor × colaboradores; 'evento' = valor 1× por evento.
function getOrcItensLocaisExtras() {
  return (D.orcPrecos && D.orcPrecos.itensLocaisExtras) || [];
}

function _mk(id, secao, nome, qtd, preco) {
  return {
    id, secao, nome,
    qtd:   Math.round(qtd   * 10000) / 10000,
    preco: Math.round(preco * 10000) / 10000,
    total: Math.round(qtd   * preco  * 100)   / 100,
    auto: true
  };
}

// ─── TAXAS E ADICIONAIS ───────────────────────────────────────────────────────
// Imposto/NF, Comissão, Cerimônia no local e Hora extra. Os valores ficam
// em D.orcPrecos.adicionais (Cálculos do Orçamento → Preços, Equipe e
// Taxas) e valem pra todo orçamento; o orçamento só guarda se inclui ou não
// (ver _orcGetAdic). "Pausado" = orçamento novo vem com o item desligado.
//
// Conta (por pacote): base = valor com margens →
//   + Cerimônia (valor × colaboradores) + Hora extra (horas × (valor ×
//   colaboradores + % × base)) = subtotal → + Imposto % e Comissão % sobre
//   o subtotal (os dois sobre o mesmo subtotal, sem um incidir no outro).
var ORC_ADICIONAIS_PADRAO = {
  imposto:   { pct: 10, ativo: true },
  comissao:  { pct: 0,  ativo: true },
  cerimonia: { valor: 45, ativo: true },
  horaExtra: { valorColab: 45, pct: 10, opcoesPct: [10, 20], duracaoPadrao: 7, ativo: true },
};

function getOrcAdicionais() {
  var salvo = (D.orcPrecos && D.orcPrecos.adicionais) || {};
  var out = {};
  Object.keys(ORC_ADICIONAIS_PADRAO).forEach(function(k) {
    out[k] = Object.assign({}, ORC_ADICIONAIS_PADRAO[k], salvo[k] || {});
  });
  return out;
}

// Valores iniciais de um orçamento novo. `resp` = respostas do formulário de
// Novo Orçamento (inclui* / horas / pct); sem resposta, segue o padrão ativo.
function _orcAdicInicial(resp) {
  resp = resp || {};
  var a = getOrcAdicionais();
  var sim = function(v, def) { return v == null ? def : !!v; };
  return {
    imposto:   { inclui: sim(resp.imposto, a.imposto.ativo),   pct: Number(a.imposto.pct) || 0 },
    comissao:  { inclui: sim(resp.comissao, a.comissao.ativo), pct: Number(a.comissao.pct) || 0 },
    cerimonia: { inclui: sim(resp.cerimonia, false),           valor: Number(a.cerimonia.valor) || 0 },
    horaExtra: { horas: Number(resp.horas) || 0, pct: resp.pctHora != null ? Number(resp.pctHora) : (Number(a.horaExtra.pct) || 0),
                 valorColab: Number(a.horaExtra.valorColab) || 0 },
  };
}

// O que o orçamento guarda é só a ESCOLHA (inclui sim/não, nº de horas e o %
// da hora extra, 10 ou 20). Os VALORES (% de imposto, % de comissão, R$ da
// cerimônia, R$ por colaborador da hora extra) vêm sempre da regra em
// Cálculos do Orçamento → Preços, Equipe e Taxas — pedido dela 09-30: "são
// valores fixos até que mude na regra, o orçamento puxa direto".
// Orçamento antigo (sem calcParams.adic) = tudo desligado.
function _orcGetAdic(orc) {
  var p = orc.calcParams || (orc.calcParams = {});
  var a = getOrcAdicionais();
  var s = p.adic || {};
  var g = function(k) { return s[k] || {}; };
  return {
    imposto:   { inclui: !!g('imposto').inclui,   pct: Number(a.imposto.pct) || 0 },
    comissao:  { inclui: !!g('comissao').inclui,  pct: Number(a.comissao.pct) || 0 },
    cerimonia: { inclui: !!g('cerimonia').inclui, valor: Number(a.cerimonia.valor) || 0 },
    horaExtra: { horas: Number(g('horaExtra').horas) || 0,
                 pct: g('horaExtra').pct != null ? Number(g('horaExtra').pct) : (Number(a.horaExtra.pct) || 0),
                 valorColab: Number(a.horaExtra.valorColab) || 0,
                 // Horas de serviço já previstas: a Hora do cabeçalho (duração
                 // pedida na Solicitação, ex: 06:00 = 6h) manda; sem ela, o
                 // valor digitado aqui; sem nenhum, o padrão da regra.
                 duracao: _orcHorasCabecalho(orc) != null ? _orcHorasCabecalho(orc)
                   : (g('horaExtra').duracao != null ? Number(g('horaExtra').duracao) : (Number(a.horaExtra.duracaoPadrao) || 0)) },
  };
}

// Campo "Hora" do cabeçalho do orçamento = duração da festa. Aceita "06:00",
// "6", "6h30", "6:00:00 AM" → horas em número (6, 6.5). Vazio → null.
function _orcHorasCabecalho(orc) {
  var t = String((typeof _orcInfo === 'function') ? _orcInfo(orc, 'hora') : (orc.hora || '')).trim();
  var m = /(\d{1,2})(?:\s*[:hH]\s*(\d{2}))?/.exec(t);
  if (!m) return null;
  var h = parseInt(m[1], 10) + (parseInt(m[2] || '0', 10) / 60);
  return h > 0 ? h : null;
}

function _orcColaboradores(orc) {
  var p = orc.calcParams || {};
  var autoS = _calcAutoStaff(orc.convidados || 0);
  return (p.bartender != null ? Number(p.bartender) : autoS.bt)
    + (p.barback != null ? Number(p.barback) : autoS.bb)
    + (p.head    != null ? Number(p.head)    : autoS.hb)
    + (p.coord   != null ? Number(p.coord)   : autoS.cd)
    + (p.copeiro != null ? Number(p.copeiro) : (autoS.cp || 0));
}

function _orcAplicarAdicionais(adic, base, colab) {
  var r2 = function(v) { return Math.round(v * 100) / 100; };
  var cerimonia = adic.cerimonia.inclui ? (Number(adic.cerimonia.valor) || 0) * colab : 0;
  var horas = Number(adic.horaExtra.horas) || 0;
  var horaExtra = horas > 0 ? horas * ((Number(adic.horaExtra.valorColab) || 0) * colab + base * (Number(adic.horaExtra.pct) || 0) / 100) : 0;
  var subtotal = base + cerimonia + horaExtra;
  var imposto  = adic.imposto.inclui  ? subtotal * (Number(adic.imposto.pct)  || 0) / 100 : 0;
  var comissao = adic.comissao.inclui ? subtotal * (Number(adic.comissao.pct) || 0) / 100 : 0;
  return { base: base, cerimonia: r2(cerimonia), horaExtra: r2(horaExtra), subtotal: r2(subtotal),
           imposto: r2(imposto), comissao: r2(comissao), total: r2(subtotal + imposto + comissao) };
}

// Só grava a escolha do orçamento: inclui (imposto/comissao/cerimonia),
// horas e pct da hora extra. O valor é sempre o da regra.
function calcSetAdic(grupo, campo, valor) {
  var orc = _calcGetOrc();
  if (!orc) return;
  if (!orc.calcParams) orc.calcParams = {};
  var p = orc.calcParams;
  if (!p.adic) p.adic = {};
  if (!p.adic[grupo]) p.adic[grupo] = {};
  p.adic[grupo][campo] = (campo === 'inclui') ? !!valor : (parseFloat(valor) || 0);
  // Duração editada aqui vira a Hora do cabeçalho (fonte única) — senão a
  // Hora do pedido continuaria mandando e a edição não teria efeito.
  if (grupo === 'horaExtra' && campo === 'duracao' && typeof orcSetInfo === 'function') {
    var hd = parseFloat(valor) || 0;
    orcSetInfo(orc.id, 'hora', hd > 0 ? String(Math.floor(hd)).padStart(2, '0') + ':' + String(Math.round((hd % 1) * 60)).padStart(2, '0') : '');
    return; // orcSetInfo já salva e redesenha a tela
  }
  sv('orcamentos');
  rOrcCalc();
}

function calcIrParaRegraTaxas() {
  if (typeof _ocoView !== 'undefined') _ocoView = 'precos';
  go('orcCalculos');
}

function _orcAdicPainelHtml(orc, colab) {
  var adic = _orcGetAdic(orc);
  var pad = getOrcAdicionais();
  var fmt = function(v) { return (typeof fR === 'function') ? fR(v) : 'R$ ' + Number(v || 0).toFixed(2); };
  var rot = function(s) { return '<div style="font-size:10px;font-weight:600;color:var(--text3);text-transform:uppercase;margin-bottom:3px">' + s + '</div>'; };
  var campoStyle = 'width:100%;font-size:13px;padding:6px 8px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius);box-sizing:border-box';

  // Card compacto (mesma altura dos campos de parâmetro): caixa + título à
  // esquerda, valor da regra à direita, detalhe numa linha pequena embaixo.
  var cardTaxa = function(grupo, on, titulo, valor, detalhe) {
    return '<label style="display:block;margin:0;cursor:pointer;text-transform:none;letter-spacing:0;width:auto;background:var(--bg3);border:1px solid ' + (on ? 'var(--purple)' : 'var(--border2)') + ';border-radius:var(--radius);padding:6px 10px">' +
      '<div style="display:flex;align-items:center;gap:8px">' +
        '<input type="checkbox"' + (on ? ' checked' : '') + ' onchange="calcSetAdic(\'' + grupo + '\',\'inclui\',this.checked)" style="width:auto;margin:0;cursor:pointer">' +
        '<span style="flex:1;font-size:11px;font-weight:700;color:' + (on ? 'var(--text)' : 'var(--text3)') + ';text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + titulo + '</span>' +
        '<span style="font-size:13px;font-weight:700;font-family:var(--mono);color:' + (on ? 'var(--text)' : 'var(--text3)') + ';white-space:nowrap">' + valor + '</span>' +
      '</div>' +
      '<div style="font-size:10px;color:var(--text3);margin-top:2px;padding-left:22px">' + detalhe + '</div>' +
    '</label>';
  };

  var opcoesPct = (pad.horaExtra.opcoesPct || [10, 20]).slice();
  var pctAtual = Number(adic.horaExtra.pct) || 0;
  if (opcoesPct.indexOf(pctAtual) === -1) opcoesPct.push(pctAtual);
  var horas = Number(adic.horaExtra.horas) || 0;
  var duracao = Number(adic.horaExtra.duracao) || 0;
  var totalHoras = duracao + horas;

  return '<div style="border-top:1px solid var(--border);padding-top:12px;margin-bottom:12px">' +
    '<div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
      '<span style="font-size:10px;font-weight:700;color:var(--text3);text-transform:uppercase">Taxas e adicionais</span>' +
      '<span style="font-size:10px;color:var(--text3)">' + colab + ' colaborador(es) na equipe · valores da regra —</span>' +
      '<a href="#" onclick="calcIrParaRegraTaxas();return false" style="font-size:10px;color:var(--blue)">alterar em Cálculos do Orçamento</a>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:10px">' +
      cardTaxa('imposto', adic.imposto.inclui, 'Imposto / NF', adic.imposto.pct + '%', 'sobre o valor total') +
      cardTaxa('comissao', adic.comissao.inclui, 'Comissão', adic.comissao.pct + '%', 'sobre o valor total') +
      cardTaxa('cerimonia', adic.cerimonia.inclui, 'Cerimônia no local', fmt(adic.cerimonia.valor), 'por colaborador · ' + colab + ' = ' + fmt(adic.cerimonia.valor * colab)) +
    '</div>' +
    // Horas: duração já prevista + horas extras = total de festa
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;align-items:end">' +
      '<div>' + rot('Duração prevista (h)') +
        '<input type="number" min="0" step="0.5" value="' + duracao + '" onchange="calcSetAdic(\'horaExtra\',\'duracao\',this.value)" title="Horas de serviço já incluídas no orçamento — segue a Hora do pedido (cabeçalho); editar aqui muda a Hora também. Sem Hora: padrão da regra, ' + (pad.horaExtra.duracaoPadrao || 0) + 'h" style="' + campoStyle + ';font-family:var(--mono)"></div>' +
      '<div>' + rot('+ Horas extras') +
        '<input type="number" min="0" step="1" value="' + horas + '" onchange="calcSetAdic(\'horaExtra\',\'horas\',this.value)" style="' + campoStyle + ';font-family:var(--mono);border-color:' + (horas > 0 ? 'var(--purple)' : 'var(--border2)') + '"></div>' +
      '<div>' + rot('% do valor por hora') +
        '<select onchange="calcSetAdic(\'horaExtra\',\'pct\',this.value)" style="' + campoStyle + '">' +
          opcoesPct.map(function(o) { return '<option value="' + o + '"' + (o === pctAtual ? ' selected' : '') + '>' + o + '%</option>'; }).join('') +
        '</select></div>' +
      '<div>' + rot('Total de festa') +
        '<div style="' + campoStyle + ';border-style:dashed;font-family:var(--mono);font-weight:700;color:' + (horas > 0 ? 'var(--purple)' : 'var(--text)') + '" title="Por hora extra: ' + fmt(adic.horaExtra.valorColab) + ' por colaborador + % do valor">' +
          (horas > 0 ? duracao + 'h + ' + horas + 'h = ' + totalHoras + 'h' : duracao + 'h') +
        '</div></div>' +
    '</div>' +
  '</div>';
}

// ─── RECALCULAR AUTOMÁTICOS ───────────────────────────────────────────────────

// opts.semRender: só recalcula (usado por _orcAtualizarValores, que pode rodar
// com outra aba aberta — rOrcCalc escreveria a Calculadora por cima dela).
function recalcularAutos(opts) {
  const orc = _calcGetOrc();
  if (!orc) return;

  const p    = orc.calcParams || {};
  const pax  = orc.convidados || 0;
  const precos = getOrcPrecos();
  const localKey = _migrarLocalOrcamento(p);
  // Tabela do ano do evento (Preços, Equipe e Taxas → Reajuste por ano):
  // frete/logística e preço de equipe podem ser diferentes p/ 2028 etc.
  const anoTab = _orcAnoTabela(orc);
  const loc  = _orcLocalDoAno(precos.locais[localKey] || Object.values(precos.locais)[0], localKey, anoTab);
  if (!orc.calcParams) orc.calcParams = {};
  orc.calcParams.tabelaAno = anoTab || '';
  const autoS = _calcAutoStaff(pax);

  const qt = {
    bt: p.bartender != null ? Number(p.bartender) : autoS.bt,
    bb: p.barback   != null ? Number(p.barback)   : autoS.bb,
    hb: p.head      != null ? Number(p.head)      : autoS.hb,
    cd: p.coord     != null ? Number(p.coord)     : autoS.cd,
    cp: p.copeiro   != null ? Number(p.copeiro)   : (autoS.cp || 0),
  };
  const eqTotal = qt.bt + qt.bb + qt.hb + qt.cd + qt.cp;

  const tipoEvt = p.tipoEvento|| 'outros';

  // Toda festa sempre tem alguém exercendo o papel de Head Bartender/
  // Coordenador — mesmo quando a sugestão automática não chega a listar HB/
  // Coordenador como cargo próprio (eventos até 500/1000 pax), um dos
  // Bartenders assume esse papel e cobra o bônus. Mesma fórmula já usada em
  // Equipe → Regras de Pagamento pro cargo 'hb' (D.regrasEquipe.bonusConvidados.hb):
  // valor fixo por evento, com mínimo garantido de 1 unidade mesmo com menos
  // de 100 convidados, escalando a cada 100 convidados acima disso.
  const bonusHeadUnit  = _orcBonusHeadDoAno((D.regrasEquipe && D.regrasEquipe.bonusConvidados && D.regrasEquipe.bonusConvidados.hb) || 0, anoTab);
  const bonusHeadValor = pax > 0 ? bonusHeadUnit * Math.max(1, pax / 100) : 0;

  const autos = [
    _mk('auto-bt',   'equipe',    'Bartender',           qt.bt,    _precoCargo('bt', localKey, anoTab)),
    _mk('auto-bb',   'equipe',    'Bar Back',            qt.bb,    _precoCargo('bb', localKey, anoTab)),
    _mk('auto-hb',   'equipe',    'Head Bartender',      qt.hb,    _precoCargo('hb', localKey, anoTab)),
    _mk('auto-cd',   'equipe',    'Coordenador',         qt.cd,    _precoCargo('cd', localKey, anoTab)),
    _mk('auto-cp',   'equipe',    'Copeiro',             qt.cp,    _precoCargo('cp', localKey, anoTab)),
    _mk('auto-bonus-head', 'equipe', 'Bônus Head Bartender/Coordenador', bonusHeadValor > 0 ? 1 : 0, bonusHeadValor),
    _mk('auto-ca',   'logistica', _orcNomeItemLocal('ca'), 1,       loc.ca),
    _mk('auto-rf',   'logistica', _orcNomeItemLocal('rf'), eqTotal, loc.rf),
    _mk('auto-la',   'logistica', _orcNomeItemLocal('la'), eqTotal, loc.la),
    ...getOrcItensLocaisExtras().map(function(x) {
      return _mk('auto-' + x.id, 'logistica', x.nome, x.tipo === 'evento' ? 1 : eqTotal, Number(loc[x.id]) || 0);
    }),
    ...getOrcFatores().map(function(fator) {
      var qtd = fator.tipoValor === 'porConvidado' ? pax : 1;
      var valor;
      if (fator.unicoValor) {
        valor = precos[fator.id] || 0;
      } else {
        var chave = fator.opcoesFonte === 'tiposEvento'
          ? tipoEvt
          : (p[_orcFatorParamKey(fator.id)] || fator.chavePadrao || (_orcFatorOpcoes(fator)[0] && _orcFatorOpcoes(fator)[0].chave));
        valor = (precos[fator.id] && precos[fator.id][chave] != null) ? precos[fator.id][chave] : 0;
      }
      var nomeCurto = fator.nome.replace(/\s*\([^)]*\)\s*$/, '');
      return _mk('auto-' + fator.id, fator.secao || 'custos', nomeCurto, qtd, valor);
    }),
  ];

  // 10-01: ajuste à mão sobrevive ao recálculo — qtd/preço marcados
  // (manualQtd/manualPreco) ficam como ela deixou, e item automático que ela
  // removeu (orc.autosRemovidos) não volta sozinho.
  const anteriores = {};
  (orc.calcItens || []).forEach(i => { if (i.auto) anteriores[i.id] = i; });
  const removidos = orc.autosRemovidos || [];
  const autosFinais = autos.filter(i => removidos.indexOf(i.id) === -1).map(i => {
    const ant = anteriores[i.id];
    if (ant && ant.manualQtd)   { i.qtd = ant.qtd; i.manualQtd = true; }
    if (ant && ant.manualPreco) { i.preco = ant.preco; i.manualPreco = true; }
    i.total = Math.round(i.qtd * i.preco * 100) / 100;
    return i;
  }).filter(i => i.qtd > 0);

  const manuais = (orc.calcItens || []).filter(i => !i.auto);
  orc.calcItens = [...autosFinais, ...manuais];

  // 10-01: item automático vem SÓ de Cálculos do Orçamento → Regras do
  // Orçamento. O caminho antigo (regra marcada AUTO ORÇ. na Separação,
  // _sincronizarInsumosAutoRegra) foi desligado — as linhas que ele tinha
  // criado (autoRegra) saem do orçamento no próximo recálculo.
  orc.insumos = (orc.insumos || []).filter(i => !i.autoRegra);
  // Regras do Orçamento (lista única)
  if (typeof _sincronizarItensAutoGlobais === 'function') _sincronizarItensAutoGlobais(orc, pax, qt.bt, eqTotal, qt);
  (orc.insumos || []).forEach(_orcCaixaCheia); // copo: caixa fechada

  sv('orcamentos');
  if (!(opts && opts.semRender)) rOrcCalc();
}

// Preço de equipe (o que cobra do cliente) por cargo/faixa — vem do Cadastro
// de Cargos (js/cargos.js), não mais deste arquivo.
function _precoCargo(cargoKey, localKey, ano) {
  var cargo = (typeof buscarCargoPorKey === 'function') ? buscarCargoPorKey(cargoKey) : null;
  var pr = (cargo && cargo.porRegiao && cargo.porRegiao[localKey]) || {};
  var base = pr.precoOrcamento || 0;
  var r = ano && _orcReajusteAno(ano);
  if (!r || !r.equipe) return base;
  if (r.equipe.modo === 'valor') {
    var v = r.equipe.valores && r.equipe.valores[cargoKey] && r.equipe.valores[cargoKey][localKey];
    return v != null && v !== '' ? Number(v) || 0 : base;
  }
  return _orcAplicarPct(base, r.equipe.pct);
}

// ─── TABELA DE PREÇO POR ANO DO EVENTO (pedido 11-17) ────────────────────────
// D.orcPrecos.reajustesAno = { '2028': {
//   frete:  { modo: 'pct'|'valor', pct, valores: { localKey: { ca, rf, la, <extra> } } },
//   equipe: { modo: 'pct'|'valor', pct, valores: { cargoKey: { regiaoKey: preco } }, bonusHb } } }
// Vale para evento NAQUELE ano em diante (o maior ano cadastrado <= ano do
// evento). Muda só o preço cobrado do cliente — o pagamento da equipe
// (Cadastro de Cargos / Regras de Pagamento) não muda. No modo 'valor', campo
// vazio usa o valor atual.
function _orcReajustesAno() { return (D.orcPrecos && D.orcPrecos.reajustesAno) || {}; }
function _orcReajusteAno(ano) { return _orcReajustesAno()[String(ano)] || null; }

function _orcAnoTabela(orc) {
  var m = /^(\d{4})/.exec((orc && orc.dataEvento) || '');
  if (!m) return null;
  var anoEvt = Number(m[1]);
  var anos = Object.keys(_orcReajustesAno()).map(Number).filter(function(a) { return a && a <= anoEvt; });
  return anos.length ? String(Math.max.apply(null, anos)) : null;
}

function _orcAplicarPct(base, pct) {
  var p = Number(pct) || 0;
  return Math.round((Number(base) || 0) * (1 + p / 100) * 100) / 100;
}

function _orcLocalDoAno(loc, localKey, ano) {
  var r = ano && _orcReajusteAno(ano);
  if (!r || !r.frete || !loc) return loc;
  var out = Object.assign({}, loc);
  var campos = ['ca', 'rf', 'la'].concat(getOrcItensLocaisExtras().map(function(x) { return x.id; }));
  campos.forEach(function(c) {
    if (r.frete.modo === 'valor') {
      var v = r.frete.valores && r.frete.valores[localKey] && r.frete.valores[localKey][c];
      if (v != null && v !== '') out[c] = Number(v) || 0;
    } else {
      out[c] = _orcAplicarPct(loc[c], r.frete.pct);
    }
  });
  return out;
}

// Aviso na Calculadora: qual tabela está valendo e, se a data do evento mudou
// depois do último cálculo, botão p/ recalcular com a tabela certa.
function _orcAvisoTabelaAnoHtml(orc) {
  var certo = _orcAnoTabela(orc) || '';
  var aplicado = (orc.calcParams && orc.calcParams.tabelaAno) || '';
  if (certo === aplicado) {
    return certo ? '<div style="font-size:11px;color:var(--text2);background:var(--bg3);border:1px solid var(--border2);border-radius:var(--radius);padding:6px 10px;margin-bottom:10px">Frete e equipe pela tabela de <strong>' + certo + '</strong> (evento em ' + String(orc.dataEvento).slice(0, 4) + ').</div>' : '';
  }
  return '<div style="font-size:11px;color:var(--amber);background:var(--bg3);border:1px solid var(--amber);border-radius:var(--radius);padding:6px 10px;margin-bottom:10px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
    '<span style="flex:1">A data do evento pede a tabela ' + (certo ? 'de ' + certo : 'atual') + ', mas os valores foram calculados com a ' + (aplicado ? 'de ' + aplicado : 'atual') + '.</span>' +
    '<button class="btn-sm" onclick="recalcularAutos()" style="background:var(--bg2)">Recalcular</button></div>';
}

function _orcBonusHeadDoAno(base, ano) {
  var r = ano && _orcReajusteAno(ano);
  if (!r || !r.equipe) return base;
  if (r.equipe.modo === 'valor') return r.equipe.bonusHb != null && r.equipe.bonusHb !== '' ? Number(r.equipe.bonusHb) || 0 : base;
  return _orcAplicarPct(base, r.equipe.pct);
}

// ─── PARÂMETROS ───────────────────────────────────────────────────────────────

function calcSetParam(chave, valor) {
  const orc = _calcGetOrc();
  if (!orc) return;
  if (!orc.calcParams) orc.calcParams = {};
  orc.calcParams[chave] = valor;
  sv('orcamentos');
  // 10-01: qualquer parâmetro (equipe, local, tipo, temporada, fatores…)
  // recalcula na hora — só as margens dispensam (entram no resumo direto).
  const soMargem = chave === 'margemSeguranca' || chave === 'margemLucro';
  if (!soMargem && typeof _orcAtualizarValores === 'function') _orcAtualizarValores(orc);
  rOrcCalc();
}

// ─── ITENS ────────────────────────────────────────────────────────────────────

function calcUpdateItem(itemId, campo, valor) {
  const orc = _calcGetOrc();
  if (!orc) return;
  const item = (orc.calcItens || []).find(i => i.id === itemId);
  if (!item) return;
  item[campo] = parseFloat(valor) || 0;
  // Automático editado à mão: marca pra o recálculo não sobrescrever
  if (item.auto && campo === 'qtd')   item.manualQtd = true;
  if (item.auto && campo === 'preco') item.manualPreco = true;
  item.total  = Math.round(item.qtd * item.preco * 100) / 100;
  sv('orcamentos');
  rOrcCalc();
}

function calcRemoveItem(itemId) {
  const orc = _calcGetOrc();
  if (!orc) return;
  const item = (orc.calcItens || []).find(i => i.id === itemId);
  // Automático removido: lembra, senão o recálculo traz de volta
  if (item && item.auto) {
    orc.autosRemovidos = (orc.autosRemovidos || []).filter(x => x !== itemId).concat([itemId]);
  }
  orc.calcItens = (orc.calcItens || []).filter(i => i.id !== itemId);
  sv('orcamentos');
  rOrcCalc();
}

// "voltar ao automático": tira a marcação de ajuste à mão e recalcula
function calcVoltarAutomatico(itemId, ehInsumo) {
  const orc = _calcGetOrc();
  if (!orc) return;
  const lista = ehInsumo ? (orc.insumos || []) : (orc.calcItens || []);
  const item = lista.find(i => i.id === itemId);
  if (!item) return;
  delete item.manualQtd;
  delete item.manualPreco;
  delete item.fonteQtd;
  if (ehInsumo && !item.autoGlobal && typeof _orcPrecoInsumoComTemporada === 'function') {
    const pr = orc.calcParams || {};
    const p = _orcPrecoInsumoComTemporada(item.nome, pr.temporada || 'baixa');
    item.custoGarrafa = p.valor;
    item.viaRevenda = p.viaRevenda;
    // quantidade da regra (mesma conta do "Atualizar valores")
    const autoS = _calcAutoStaff(orc.convidados || 0);
    const bt = pr.bartender != null ? Number(pr.bartender) : autoS.bt;
    const qtd = (typeof calcQtdItemOrcamento === 'function')
      ? calcQtdItemOrcamento(pr.tipoEvento || 'outros', item.nome, orc.convidados || 0, bt, _orcColaboradores(orc)) : null;
    if (qtd != null) item.qtdGarrafas = qtd;
    item.total = Math.round((item.qtdGarrafas || 0) * (item.custoGarrafa || 0) * 100) / 100;
  }
  sv('orcamentos');
  recalcularAutos();
  if (typeof _rTabContent === 'function') _rTabContent();
}

// Traz de volta os itens automáticos que ela tinha removido deste orçamento
function calcRestaurarRemovidos() {
  const orc = _calcGetOrc();
  if (!orc) return;
  orc.autosRemovidos = [];
  sv('orcamentos');
  recalcularAutos();
}

function calcAddItemPrompt(secao) {
  const nome = prompt('Nome do item:');
  if (!nome || !nome.trim()) return;
  const preco = parseFloat(prompt('Preço unitário (R$):') || '0') || 0;
  const qtd   = parseFloat(prompt('Quantidade:') || '1') || 1;
  const orc = _calcGetOrc();
  if (!orc) return;
  if (!orc.calcItens) orc.calcItens = [];
  orc.calcItens.push({
    id: 'ci-' + Date.now() + Math.random().toString(36).slice(2, 5),
    secao, nome: nome.trim(),
    qtd, preco,
    total: Math.round(qtd * preco * 100) / 100,
    auto: false
  });
  sv('orcamentos');
  rOrcCalc();
}

// ─── INSUMOS / BEBIDAS ────────────────────────────────────────────────────────
// "+ Adicionar insumo" só aceita item que já existe no Cadastro de Insumos —
// nada de nome avulso digitado na hora. O campo de texto é só a busca
// visível; quem decide o que foi escolhido é o hidden #ins-nome, preenchido
// só ao clicar num resultado (calcClickInsumoManual).

var _calcInsumoManualLista = [];

function calcFiltrarInsumoManual(busca) {
  const dd = document.getElementById('ins-nome-dropdown');
  if (!dd) return;
  _calcInsumoManualLista = (typeof getInsumos === 'function' ? getInsumos() : [])
    .slice().sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
  const b = (busca || '').toLowerCase().trim();
  const lista = b ? _calcInsumoManualLista.filter(i => (i.nome || '').toLowerCase().includes(b)) : _calcInsumoManualLista;

  dd.innerHTML = lista.length
    ? lista.map(i => {
        const nomeEsc = (i.nome || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        return `<div onmousedown="calcClickInsumoManual('${nomeEsc}')"
          style="padding:8px 14px;cursor:pointer;font-size:12px;color:var(--text);border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:10px"
          onmouseover="this.style.background='var(--bg3)'" onmouseout="this.style.background=''">
          <span>${i.nome}</span><span style="color:var(--text3);font-size:10px">${i.categoria || ''}</span>
        </div>`;
      }).join('')
    : '<div style="padding:10px 14px;color:var(--text3);font-size:12px">Nenhum insumo cadastrado com esse nome — cadastre em Cadastro de Insumos primeiro.</div>';
  dd.style.display = 'block';
}

function calcClickInsumoManual(nome) {
  const dd = document.getElementById('ins-nome-dropdown');
  if (dd) dd.style.display = 'none';
  const busca = document.getElementById('ins-nome-busca');
  const hidden = document.getElementById('ins-nome');
  if (busca)  busca.value = nome;
  if (hidden) hidden.value = nome;

  const orc = _calcGetOrc();
  const temporada = (orc && orc.calcParams && orc.calcParams.temporada) || 'baixa';
  const preco = (typeof _orcPrecoInsumoComTemporada === 'function') ? _orcPrecoInsumoComTemporada(nome, temporada) : null;
  const custoEl = document.getElementById('ins-custo');
  if (custoEl && preco && preco.valor) custoEl.value = preco.valor.toFixed(4);
}

function calcAddInsumoItem() {
  const nome  = document.getElementById('ins-nome')?.value?.trim();
  const qtd   = parseFloat(document.getElementById('ins-qtd')?.value)   || 0;
  let   custo = parseFloat(document.getElementById('ins-custo')?.value) || 0;

  if (!nome) { alert2('Busque e escolha um insumo do Cadastro de Insumos.', 'error'); return; }
  const insumo = (typeof buscarInsumoPorNome === 'function') ? buscarInsumoPorNome(nome) : null;
  if (!insumo) { alert2('Esse insumo não está no Cadastro — escolha um da lista (ou cadastre-o primeiro em Cadastro de Insumos).', 'error'); return; }
  if (!qtd)  { alert2('Informe a quantidade de garrafas', 'error'); return; }

  const orc = _calcGetOrc();
  if (!orc) return;
  if (!orc.insumos) orc.insumos = [];

  if (!custo) {
    const orcTemporada = (orc.calcParams && orc.calcParams.temporada) || 'baixa';
    const preco = (typeof _orcPrecoInsumoComTemporada === 'function') ? _orcPrecoInsumoComTemporada(insumo.nome, orcTemporada) : null;
    custo = preco ? preco.valor : 0;
  }

  orc.insumos.push({
    id:           'ins-' + Date.now() + Math.random().toString(36).slice(2, 4),
    nome:         insumo.nome,
    cat:          insumo.categoria || 'OUTROS',
    qtdGarrafas:  qtd,
    custoGarrafa: custo,
    total:        Math.round(qtd * custo * 100) / 100,
  });

  document.getElementById('ins-nome').value       = '';
  document.getElementById('ins-nome-busca').value = '';
  document.getElementById('ins-qtd').value        = '';
  document.getElementById('ins-custo').value      = '';

  sv('orcamentos');
  _rTabContent();
}

function calcUpdateInsumo(itemId, campo, valor) {
  const orc = _calcGetOrc();
  if (!orc) return;
  const item = (orc.insumos || []).find(i => i.id === itemId);
  if (!item) return;
  item[campo] = parseFloat(valor) || 0;
  // Ajuste à mão: "Atualizar valores"/recálculo não mexe mais nesse valor
  if (campo === 'qtdGarrafas')  { item.manualQtd = true; item.fonteQtd = 'manual'; }
  if (campo === 'custoGarrafa') item.manualPreco = true;
  item.total  = Math.round(item.qtdGarrafas * item.custoGarrafa * 100) / 100;
  if (campo === 'qtdGarrafas' || campo === 'custoGarrafa') _orcCaixaCheia(item); // copo: caixa fechada
  sv('orcamentos');
  _rTabContent();
}

// Botões das colunas Regra / Estimativa: põe aquela quantidade no item.
// Regra = volta a seguir o cálculo (recalcula sozinho se mudar convidados);
// Estimativa = fica fixa como ajuste (manualQtd) até ela trocar.
function calcUsarQtdFonte(itemId, fonte, valor) {
  const orc = _calcGetOrc();
  if (!orc) return;
  const item = (orc.insumos || []).find(i => i.id === itemId);
  if (!item) return;
  item.qtdGarrafas = Number(valor) || 0;
  if (fonte === 'regra') delete item.manualQtd;
  else item.manualQtd = true;
  item.fonteQtd = fonte;
  item.total = Math.round(item.qtdGarrafas * (item.custoGarrafa || 0) * 100) / 100;
  _orcCaixaCheia(item);
  sv('orcamentos');
  _rTabContent();
}

// Barra acima dos insumos: de onde vem a coluna Estimativa (grupo, faixa de
// convidados, período, margem) — tudo editável aqui mesmo. Os mesmos valores
// de período/margem do card "Sugestão orçamento" (D.rcConfig).
function _orcBarraEstimativa(est) {
  const fd = iso => iso.split('-').reverse().join('/');
  const inp = (campo, val, w) => `<input type="number" min="${campo === 'meses' ? 1 : 0}" step="1" value="${val}" onchange="calcSetEstCfg('${campo}',this.value)"
    style="width:${w}px;font-size:11px;padding:2px 5px;border-radius:4px;border:1px solid var(--border2);background:var(--bg);color:var(--text);text-align:center">`;
  return `<div style="background:var(--bg2);border:1px solid var(--border);border-left:3px solid var(--green);border-radius:var(--radius);margin-bottom:10px;padding:8px 14px;font-size:11px;color:var(--text2);display:flex;gap:6px;flex-wrap:wrap;align-items:center">
    <strong style="color:var(--green)">Estimativa:</strong>
    <span>${est.grupo || 'todos os tipos'} · ${est.de}–${est.ate} conv. (±</span>${inp('faixa', est.faixaPct, 50)}<span>%)</span>
    <span>· últimos</span>${inp('meses', est.meses, 45)}<span>meses (${fd(est.iniIso)} a ${fd(est.fimIso)})</span>
    <span>· margem</span>${inp('margem', est.margem, 50)}<span>%</span>
    <span>· <strong style="color:${est.nEventos ? 'var(--text)' : 'var(--amber)'}">${est.nEventos} evento${est.nEventos !== 1 ? 's' : ''}</strong> na base</span>
    <span style="color:var(--text3)">· conta: (Médio + Máximo) ÷ 2 + margem. Clique no número da Regra ou da Estimativa pra usar.</span>
  </div>`;
}

function calcSetEstCfg(campo, valor) {
  if (!D.rcConfig) D.rcConfig = {};
  const v = Math.max(0, parseFloat(String(valor).replace(',', '.')) || 0);
  if (campo === 'meses') D.rcConfig.sugOrcMeses = Math.max(1, Math.round(v));
  else if (campo === 'faixa') D.rcConfig.sugOrcFaixaPct = v;
  else D.rcConfig.sugOrcMargem = v;
  sv('rcConfig');
  rOrcCalc();
}

function calcRemoveInsumo(itemId) {
  const orc = _calcGetOrc();
  if (!orc) return;
  const ins = (orc.insumos || []).find(i => i.id === itemId);
  // Item fixo (Regras do Orçamento) removido: lembra, senão volta no recálculo
  if (ins && ins.autoGlobal) {
    const k = 'glob:' + (typeof _orcNormNome === 'function' ? _orcNormNome(ins.nome) : String(ins.nome || '').toUpperCase());
    orc.autosRemovidos = (orc.autosRemovidos || []).filter(x => x !== k).concat([k]);
  }
  orc.insumos = (orc.insumos || []).filter(i => i.id !== itemId);
  sv('orcamentos');
  _rTabContent();
}

// ─── RESUMO (reutilizável pela Calculadora e pela Proposta) ──────────────────

function _orcCalcResumo(orc) {
  const p    = orc.calcParams || {};
  const pax  = orc.convidados || 0;
  const autoS = _calcAutoStaff(pax);
  // Item automático de categoria PAUSADA (Regras e Cálculos → Preços do
  // Orçamento) não aparece nem soma — continua gravado, então reativar a
  // categoria traz de volta sem precisar recalcular cada orçamento.
  const itens  = (orc.calcItens || []).filter(i => !_orcItemPausado(i));
  const insumos = orc.insumos || [];
  // Copos e Taças sempre em caixa fechada (vale pra orçamento já salvo também).
  insumos.forEach(_orcCaixaCheia);

  // Insumos com preço de revenda por temporada (viaRevenda, ver
  // orcAplicarCardapio/_orcPrecoInsumoComTemporada em orcamento.js) já têm
  // valor final de venda — não entram na base de custo que recebe margem de
  // segurança/lucro, são somados direto no total depois. Sem nenhum item
  // viaRevenda (todo orçamento anterior a essa funcionalidade), o cálculo é
  // idêntico ao de sempre.
  // MATERIAL (kit base) e DESCARTÁVEIS não têm valor direto no orçamento:
  // Material ela só quer poder ver/abrir, sem pesar no custo; Descartáveis
  // já é cobrado pelo item automático "Descartáveis (por convidado)" desta
  // mesma função (builtin 'desc' abaixo) — contar nome a nome de novo
  // cobraria em dobro (ver _orcCatSemValorDireto em orcamento.js).
  const _semValorDireto = i => (typeof _orcInsumoSemValor === 'function') && _orcInsumoSemValor(i);
  const insumosCusto   = insumos.filter(i => !i.viaRevenda && !_semValorDireto(i));
  const insumosRevenda = insumos.filter(i => i.viaRevenda && !_semValorDireto(i));
  const custoInsumos = insumosCusto.reduce((s, i) => s + (i.total || 0), 0);
  const valorInsumosRevenda = insumosRevenda.reduce((s, i) => s + (i.total || 0), 0);

  const custoPresente = itens.reduce((s, i) => s + (i.total || 0), 0) + custoInsumos;
  const margSeg = Number(p.margemSeguranca != null ? p.margemSeguranca : 10);
  const margLuc = Number(p.margemLucro     != null ? p.margemLucro     : 30);
  const custoEst  = custoPresente * (1 + margSeg / 100);
  const valorBase = custoEst * (1 + margLuc / 100) + valorInsumosRevenda;

  // Pacote Essencial = mesmo cálculo (custo → +margem segurança → +margem
  // lucro), só que sem o custo das Bebidas Alcoólicas do Cardápio/Insumos —
  // Pacote Completo é o valorTotal de sempre, com tudo incluso.
  // Comparação sem acento/caixa (_sepNormNome, js/separacao.js) — a
  // categoria às vezes está gravada sem acento ("BEBIDAS ALCOOLICAS") em
  // insumo/item antigo, e a comparação exata deixava esse insumo de fora
  // da conta, fazendo o Pacote Essencial sair igual ao Completo.
  const _ehBebidaAlc = i => (typeof _sepNormNome === 'function' ? _sepNormNome(i.cat) === _sepNormNome('BEBIDAS ALCOÓLICAS') : i.cat === 'BEBIDAS ALCOÓLICAS');
  const custoBebidasAlc = insumosCusto.filter(_ehBebidaAlc).reduce((s, i) => s + (i.total || 0), 0);
  const valorBebidasAlcRevenda = insumosRevenda.filter(_ehBebidaAlc).reduce((s, i) => s + (i.total || 0), 0);
  const custoPresenteEssencial = custoPresente - custoBebidasAlc;
  const custoEstEssencial  = custoPresenteEssencial * (1 + margSeg / 100);
  const valorBaseEssencial = custoEstEssencial * (1 + margLuc / 100) + (valorInsumosRevenda - valorBebidasAlcRevenda);

  // Taxas e adicionais (Imposto/NF, Comissão, Cerimônia, Hora extra) entram
  // por cima do valor com margens, em cada pacote. valorTotal/
  // valorTotalEssencial já saem com eles — lista, Proposta etc. pegam certo.
  const colab = _orcColaboradores(orc);
  const adic = _orcGetAdic(orc);
  const adicCompleto  = _orcAplicarAdicionais(adic, valorBase, colab);
  const adicEssencial = _orcAplicarAdicionais(adic, valorBaseEssencial, colab);
  const valorTotal = adicCompleto.total;
  const valorTotalEssencial = adicEssencial.total;
  const porPessoa  = pax > 0 ? valorTotal / pax : 0;
  const porPessoaEssencial  = pax > 0 ? valorTotalEssencial / pax : 0;

  return {
    pax, autoS, itens, insumos, custoInsumos, custoPresente, margSeg, margLuc,
    custoEst, valorTotal, porPessoa, custoBebidasAlc, custoPresenteEssencial,
    custoEstEssencial, valorTotalEssencial, porPessoaEssencial, valorInsumosRevenda,
    valorBase, valorBaseEssencial, colab, adicCompleto, adicEssencial, valorBebidasAlcRevenda,
  };
}

// ─── RENDER ───────────────────────────────────────────────────────────────────

function rOrcCalc() {
  const orc = _calcGetOrc();
  const el  = document.getElementById('orc-det-content');
  if (!el || !orc) return;

  const p    = orc.calcParams || {};
  const precos = getOrcPrecos();
  const {
    pax, autoS, itens, insumos, custoInsumos, custoPresente, margSeg, margLuc,
    custoEst, valorTotal, porPessoa, custoBebidasAlc,
    valorTotalEssencial, porPessoaEssencial, valorBase, colab, adicCompleto,
    custoPresenteEssencial, custoEstEssencial, valorBaseEssencial, valorInsumosRevenda,
    valorBebidasAlcRevenda, adicEssencial,
  } = _orcCalcResumo(orc);

  const localKey = _migrarLocalOrcamento(p);

  const secoes = _orcSecoesCalc();

  // ── Parâmetros ──────────────────────────────────────────────────────────────
  const paramHtml = `
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:16px;margin-bottom:16px">
      <div style="font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:12px">⚙️ Parâmetros do evento</div>
      ${_orcAvisoTabelaAnoHtml(orc)}
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;margin-bottom:12px">

        <div>
          <label style="font-size:10px;font-weight:600;color:var(--text3);text-transform:uppercase;display:block;margin-bottom:3px">Local</label>
          <select onchange="calcSetParam('local',this.value)" style="width:100%;font-size:12px;padding:6px 8px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius)">
            ${Object.entries(precos.locais).map(([k,v])=>`<option value="${k}"${k===localKey?' selected':''}>${v.label}</option>`).join('')}
          </select>
        </div>

        <div>
          <label style="font-size:10px;font-weight:600;color:var(--text3);text-transform:uppercase;display:block;margin-bottom:3px">Tipo de evento</label>
          <select onchange="calcSetParam('tipoEvento',this.value)" style="width:100%;font-size:12px;padding:6px 8px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius)">
            ${tiposEventoOptionsHtml(p.tipoEvento||'outros')}
          </select>
        </div>

        <div>
          <label style="font-size:10px;font-weight:600;color:var(--text3);text-transform:uppercase;display:block;margin-bottom:3px" title="Usada pra escolher o preço de revenda (baixa/alta) dos insumos aplicados via Cardápio">Temporada</label>
          <select onchange="calcSetParam('temporada',this.value)" style="width:100%;font-size:12px;padding:6px 8px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius)">
            <option value="baixa"${(p.temporada||'baixa')==='baixa'?' selected':''}>Baixa Temporada</option>
            <option value="alta"${p.temporada==='alta'?' selected':''}>Alta Temporada</option>
          </select>
        </div>

        ${getOrcFatores().filter(function(f){ return !f.unicoValor && !f.pausado && f.opcoesFonte !== 'tiposEvento'; }).map(function(f) {
          var paramKey = _orcFatorParamKey(f.id);
          var opcoes = _orcFatorOpcoes(f);
          var atual = p[paramKey] || f.chavePadrao || (opcoes[0] && opcoes[0].chave);
          var labelCurto = f.nome.replace(/\s*\([^)]*\)\s*$/, '');
          return `
        <div>
          <label style="font-size:10px;font-weight:600;color:var(--text3);text-transform:uppercase;display:block;margin-bottom:3px">${labelCurto}</label>
          <select onchange="calcSetParam('${paramKey}',this.value)" style="width:100%;font-size:12px;padding:6px 8px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius)">
            ${opcoes.map(function(o){ return `<option value="${o.chave}"${atual===o.chave?' selected':''}>${o.label}</option>`; }).join('')}
          </select>
        </div>`;
        }).join('')}

      </div>

      <div style="border-top:1px solid var(--border);padding-top:12px;margin-bottom:12px">
        <div style="font-size:10px;font-weight:700;color:var(--text3);text-transform:uppercase;margin-bottom:10px">
          👥 Equipe — sugestão automática para ${pax} pax:
          ${autoS.bt} bartender · ${autoS.bb} bar back${autoS.hb?' · '+autoS.hb+' head BT':''}${autoS.cd?' · '+autoS.cd+' coord':''}${autoS.cp?' · '+autoS.cp+' copeiro':''}
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px">
          ${[
            ['Bartender',     'bartender', autoS.bt],
            ['Bar Back',      'barback',   autoS.bb],
            ['Head Bartender','head',      autoS.hb],
            ['Coordenador',   'coord',     autoS.cd],
            ['Copeiro',       'copeiro',   autoS.cp || 0],
          ].map(([label, key, def]) => `
            <div>
              <label style="font-size:10px;font-weight:600;color:var(--text3);text-transform:uppercase;display:block;margin-bottom:3px">${label}</label>
              <input type="number" min="0" step="1" placeholder="${def}"
                value="${p[key] != null ? p[key] : ''}"
                onchange="calcSetParam('${key}', this.value===''?null:Number(this.value))"
                style="width:100%;font-size:13px;padding:6px 8px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:var(--radius);font-family:var(--mono)">
            </div>`).join('')}
        </div>
      </div>

      ${_orcAdicPainelHtml(orc, colab)}
      <div style="border-top:1px solid var(--border);padding-top:12px;display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap">
        <div>
          <label style="font-size:10px;font-weight:600;color:var(--text3);text-transform:uppercase;display:block;margin-bottom:3px">Margem segurança %</label>
          <input type="number" min="0" max="100" step="1" value="${margSeg}"
            onchange="calcSetParam('margemSeguranca', Number(this.value))"
            style="width:100px;font-size:13px;padding:6px 8px;background:var(--bg3);border:1px solid var(--border2);color:var(--amber);border-radius:var(--radius);font-family:var(--mono)">
        </div>
        <div>
          <label style="font-size:10px;font-weight:600;color:var(--text3);text-transform:uppercase;display:block;margin-bottom:3px">Margem lucro %</label>
          <input type="number" min="0" max="500" step="1" value="${margLuc}"
            onchange="calcSetParam('margemLucro', Number(this.value))"
            style="width:100px;font-size:13px;padding:6px 8px;background:var(--bg3);border:1px solid var(--border2);color:var(--green);border-radius:var(--radius);font-family:var(--mono)">
        </div>
      </div>
    </div>`;

  // ── Seções + Resumo ─────────────────────────────────────────────────────────
  // Um bloco por seção (html guardado por id, montado na ordem escolhida lá embaixo)
  const secoesHtmlArr = secoes.map(sec => {
    const sItens = itens.filter(i => _orcSecaoDoItem(i) === sec.id);
    // Seção de bloco próprio sem item (categoria pausada/zerada) não aparece
    if (sec.proprio && !sItens.length) return '';
    const sTotal = sItens.reduce((s, i) => s + (i.total || 0), 0);
    return `
      <div style="background:var(--bg2);border:1px solid var(--border);border-left:3px solid ${sec.cor};border-radius:var(--radius);margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;${sItens.length ? 'border-bottom:1px solid var(--border)' : ''}">
          <span style="font-size:12px;font-weight:700;color:${sec.cor}">${sec.label}</span>
          <div style="display:flex;gap:8px;align-items:center">
            <span style="font-size:13px;font-weight:700;font-family:var(--mono);color:${sec.cor}">${fR(sTotal)}</span>
            <button onclick="calcAddItemPrompt('${sec.id}')"
              style="background:transparent;border:1px solid ${sec.cor};color:${sec.cor};border-radius:var(--radius);font-size:10px;padding:3px 8px;cursor:pointer">+ item</button>
          </div>
        </div>
        ${sItens.length ? `
          <table style="width:100%;border-collapse:collapse;font-size:12px;table-layout:fixed">
            <colgroup>
              <col>
              <col style="width:80px">
              <col style="width:105px">
              <col style="width:100px">
              <col style="width:30px">
            </colgroup>
            <tbody>
              ${sItens.map(item => `
                <tr style="border-bottom:1px solid var(--border)">
                  <td style="padding:6px 10px;color:var(--text);font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                    ${item.nome}
                    ${(item.manualQtd || item.manualPreco)
                      ? `<span style="font-size:9px;color:var(--amber);font-weight:600;margin-left:4px" title="Valor que você mudou neste orçamento — o recálculo automático não mexe">ajustado à mão</span> <a href="#" onclick="calcVoltarAutomatico('${item.id}',false);return false" style="font-size:9px;color:var(--blue);font-weight:400">voltar ao automático</a>`
                      : (item.auto ? `<span style="font-size:9px;color:var(--text3);font-weight:400;margin-left:4px">auto</span>` : '')}
                  </td>
                  <td style="padding:4px 6px;text-align:right">
                    <input type="number" value="${item.qtd}" min="0" step="0.01"
                      onchange="calcUpdateItem('${item.id}','qtd',this.value)"
                      style="width:100%;text-align:right;font-size:12px;padding:3px 5px;background:var(--bg3);border:1px solid ${item.manualQtd ? 'var(--amber)' : 'var(--border2)'};color:var(--text);border-radius:4px;font-family:var(--mono);box-sizing:border-box">
                  </td>
                  <td style="padding:4px 6px;text-align:right">
                    <input type="number" value="${Number(item.preco).toFixed(4)}" min="0" step="0.01"
                      onchange="calcUpdateItem('${item.id}','preco',this.value)"
                      style="width:100%;text-align:right;font-size:12px;padding:3px 5px;background:var(--bg3);border:1px solid ${item.manualPreco ? 'var(--amber)' : 'var(--border2)'};color:var(--text);border-radius:4px;font-family:var(--mono);box-sizing:border-box">
                  </td>
                  <td style="padding:6px 8px;text-align:right;font-family:var(--mono);font-weight:700;color:${sec.cor};white-space:nowrap">${fR(item.total || 0)}</td>
                  <td style="padding:6px 8px;text-align:center">
                    <span onclick="calcRemoveItem('${item.id}')" style="cursor:pointer;color:var(--red);font-size:15px;line-height:1" title="Remover">×</span>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>` : `
          <div style="padding:12px 14px;font-size:11px;color:var(--text3)">Nenhum item — clique em "+ item" para adicionar.</div>`}
      </div>`;
  });

  const resumoHtml = `
    <div style="position:sticky;top:16px">
      <div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:16px;margin-bottom:10px">
        <div style="font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:14px">💰 Resumo</div>

        ${(() => {
          // 11-25: Resumo montado a partir do custo real SEM bebidas alcoólicas
          // → margens → taxas = Pacote Essencial; + bebidas (com margens e
          // taxas) = Pacote Completo. Valores são os mesmos de antes, só a
          // apresentação mudou (antes o Custo Presente era o do Completo e o
          // Essencial parecia abaixo do custo).
          const linha = (txt, val, cor, neg) => `<div style="display:flex;justify-content:space-between;font-size:11px;font-family:var(--mono);color:${cor}${neg ? ';font-weight:600' : ''}"><span>${txt}</span><span>${val}</span></div>`;
          const revEss = valorInsumosRevenda - valorBebidasAlcRevenda;
          const lucroEss = valorBaseEssencial - custoEstEssencial - revEss;
          const a = adicEssencial;
          const taxas = [
            ['Cerimônia no local', a.cerimonia],
            ['Hora extra', a.horaExtra],
            ['Imposto / NF', a.imposto],
            ['Comissão', a.comissao],
          ].filter(l => l[1] > 0);
          const difBebidas = valorTotal - valorTotalEssencial;
          const margTaxBebidas = difBebidas - custoBebidasAlc - valorBebidasAlcRevenda;
          return `
        <div style="margin-bottom:10px">
          <div style="font-size:10px;color:var(--text3);margin-bottom:2px">Custo Presente <span style="opacity:.8">(custo real, sem bebidas alcoólicas)</span></div>
          <div style="font-size:20px;font-weight:700;font-family:var(--mono);color:var(--text)">${fR(custoPresenteEssencial)}</div>
        </div>

        <div style="padding:8px 10px;background:rgba(247,168,79,.1);border:1px solid rgba(247,168,79,.3);border-radius:6px;margin-bottom:10px">
          <div style="font-size:10px;color:var(--amber);margin-bottom:2px">+ Margem segurança (${margSeg}%)</div>
          <div style="font-size:14px;font-family:var(--mono);color:var(--amber);font-weight:600">+ ${fR(custoEstEssencial - custoPresenteEssencial)}</div>
        </div>

        <div style="margin-bottom:10px">
          <div style="font-size:10px;color:var(--text3);margin-bottom:2px">Custo Estimado</div>
          <div style="font-size:16px;font-weight:700;font-family:var(--mono);color:var(--text)">${fR(custoEstEssencial)}</div>
        </div>

        <div style="padding:8px 10px;background:rgba(34,197,94,.08);border:1px solid rgba(34,197,94,.2);border-radius:6px;margin-bottom:12px">
          <div style="font-size:10px;color:var(--green);margin-bottom:2px">+ Margem lucro (${margLuc}%)</div>
          <div style="font-size:14px;font-family:var(--mono);color:var(--green);font-weight:600">+ ${fR(lucroEss)}</div>
          ${revEss > 0 ? `<div style="margin-top:4px">${linha('+ Itens de revenda (preço de venda)', fR(revEss), 'var(--green)')}</div>` : ''}
        </div>

        ${taxas.length ? `<div style="padding:8px 10px;background:rgba(139,92,246,.08);border:1px solid rgba(139,92,246,.25);border-radius:6px;margin-bottom:12px">
          <div style="font-size:10px;color:var(--purple);margin-bottom:4px">Taxas e adicionais</div>
          ${taxas.map(l => linha('+ ' + l[0], fR(l[1]), 'var(--purple)')).join('')}
        </div>` : ''}

        <div style="border-top:2px solid var(--border2);padding-top:12px;margin-bottom:10px">
          <div style="font-size:10px;color:var(--blue);margin-bottom:2px">🍹 Pacote Essencial <span style="opacity:.7">(custo + margens + taxas)</span></div>
          <div style="font-size:22px;font-weight:800;font-family:var(--mono);color:var(--blue)">${fR(valorTotalEssencial)}</div>
        </div>

        ${difBebidas > 0.005 ? `<div style="padding:8px 10px;background:var(--bg3);border:1px solid var(--border);border-radius:6px;margin-bottom:10px">
          <div style="font-size:10px;color:var(--text2);margin-bottom:4px">+ Bebidas alcoólicas</div>
          ${custoBebidasAlc > 0 ? linha('Custo das bebidas', fR(custoBebidasAlc), 'var(--text2)') : ''}
          ${valorBebidasAlcRevenda > 0 ? linha('Bebidas de revenda (preço de venda)', fR(valorBebidasAlcRevenda), 'var(--text2)') : ''}
          ${margTaxBebidas > 0.005 ? linha('Margens e taxas sobre as bebidas', fR(margTaxBebidas), 'var(--text2)') : ''}
          ${linha('Total bebidas', '+ ' + fR(difBebidas), 'var(--text)', true)}
        </div>` : ''}

        <div style="border-top:1px solid var(--border);padding-top:10px;margin-bottom:${pax > 0 ? '12' : '0'}px">
          <div style="font-size:10px;color:var(--green);margin-bottom:2px">🥂 Pacote Completo <span style="opacity:.7">(Essencial + bebidas)</span></div>
          <div style="font-size:22px;font-weight:800;font-family:var(--mono);color:var(--green)">${fR(valorTotal)}</div>
          ${custoBebidasAlc > 0 ? `<div style="font-size:10px;color:var(--text3);margin-top:2px">Custo real com bebidas: ${fR(custoPresente)}</div>` : ''}
        </div>`;
        })()}

        ${pax > 0 ? `
          <div style="background:rgba(196,98,45,.1);border:1px solid rgba(196,98,45,.3);border-radius:6px;padding:10px;text-align:center">
            <div style="font-size:10px;color:var(--blue);margin-bottom:4px">${pax} convidados · Por pessoa</div>
            <div style="font-size:13px;font-family:var(--mono)">Essencial: <strong style="color:var(--blue)">${fR(porPessoaEssencial)}</strong> &nbsp;·&nbsp; Completo: <strong style="color:var(--green)">${fR(porPessoa)}</strong></div>
          </div>` : ''}
      </div>

      ${custoPresente > 0 ? `
      <div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:14px">
        <div style="font-size:10px;font-weight:700;color:var(--text3);text-transform:uppercase;margin-bottom:10px">Breakdown</div>
        ${secoes.map(sec => {
          const t = itens.filter(i => _orcSecaoDoItem(i) === sec.id).reduce((s, i) => s + (i.total || 0), 0);
          if (!t) return '';
          const pct = Math.min(100, Math.round(t / custoPresente * 100));
          return `
            <div style="margin-bottom:8px">
              <div style="display:flex;justify-content:space-between;margin-bottom:3px">
                <span style="font-size:10px;color:${sec.cor}">${(sec.proprio || sec.semIcone) ? sec.label : sec.label.replace(/^\S+\s/, '')}</span>
                <span style="font-size:10px;font-family:var(--mono);color:var(--text3)">${fR(t)} · ${pct}%</span>
              </div>
              <div style="height:4px;background:var(--bg3);border-radius:2px">
                <div style="width:${pct}%;height:4px;background:${sec.cor};border-radius:2px"></div>
              </div>
            </div>`;
        }).join('')}
        ${custoInsumos > 0 ? (() => {
          const pct = Math.min(100, Math.round(custoInsumos / custoPresente * 100));
          return `
            <div style="margin-bottom:8px">
              <div style="display:flex;justify-content:space-between;margin-bottom:3px">
                <span style="font-size:10px;color:var(--blue)">Insumos / Bebidas</span>
                <span style="font-size:10px;font-family:var(--mono);color:var(--text3)">${fR(custoInsumos)} · ${pct}%</span>
              </div>
              <div style="height:4px;background:var(--bg3);border-radius:2px">
                <div style="width:${pct}%;height:4px;background:#C2410C;border-radius:2px"></div>
              </div>
            </div>`;
        })() : ''}
      </div>` : ''}
    </div>`;

  // ── Resumo de Insumos por categoria (gerenciados na aba Cardapio) ────────────
  // Uma "seção" por categoria (Copos e Taças, Hortifruti, Bebidas Alcoólicas
  // etc.), igual o padrão visual de Equipe/Logística/Custos — só que somente
  // leitura aqui (edição continua na aba Cardápio, cada bloco clicável leva
  // pra lá). Só aparece seção pra categoria que realmente tem item aplicado
  // neste orçamento.
  const CAT_COR_INSUMO = {
    'BEBIDAS ALCOÓLICAS': '#C2410C',
    'BEBIDAS SEM ÁLCOOL':  '#C2410C',
    'COPOS E TAÇAS':       '#0E7490',
    'HORTIFRUTI':          'var(--green)',
    'ESPECIARIAS':         '#BE185D',
    'MIX ARTESANAL':       'var(--red)',
    'PRODUÇÃO':            'var(--green)',
    'XAROPES':             'var(--purple)',
    'GELO':                '#0E7490',
    'DESCARTÁVEIS':        '#64748B',
    'MATERIAL':            '#78716C',
    'MATERIAL (ESPECÍFICO)': '#78716C',
    'KIT BARTENDER':       'var(--amber)',
  };
  // Agrupa pela categoria do Cadastro de Insumos (mesma da aba Cardápio)
  const insumosPorCat = {};
  insumos.forEach(i => {
    const cat = (typeof _orcCatDoInsumo === 'function') ? _orcCatDoInsumo(i) : (i.cat || 'OUTROS');
    (insumosPorCat[cat] = insumosPorCat[cat] || []).push(i);
  });
  const catsInsumos = (typeof _orcOrdenarCats === 'function') ? _orcOrdenarCats(Object.keys(insumosPorCat)) : Object.keys(insumosPorCat);

  // Cada categoria de insumo vira um bloco igual aos de Equipe/Custos
  // variáveis: um item por linha (qtd · valor unitário · total) e uma
  // etiqueta de onde ele veio — "fixo" (Regras do Orçamento), o(s)
  // coquetel(is) do cardápio, ou "manual" (pedido 10-01).
  const _escI = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const _etiqueta = (txt, cor, bg, titulo) => `<span title="${_escI(titulo || '')}" style="font-size:9px;font-weight:600;color:${cor};background:${bg};padding:1px 6px;border-radius:8px;white-space:nowrap">${_escI(txt)}</span>`;
  const _origemHtml = ins => {
    const tags = [];
    if (ins.autoGlobal) tags.push(_etiqueta('fixo', 'var(--purple)', 'rgba(139,92,246,.14)', 'Entra sempre — regra em Cálculos do Orçamento → Regras do Orçamento'));
    (ins.coqueteis || []).forEach(c => tags.push(_etiqueta(c, 'var(--blue)', 'rgba(196,98,45,.14)', 'Vem do coquetel ' + c)));
    if (!ins.autoGlobal && !(ins.coqueteis || []).length) tags.push(_etiqueta('manual', 'var(--text3)', 'var(--bg3)', 'Adicionado à mão na aba Cardápio'));
    if (ins.viaRevenda) tags.push(_etiqueta('revenda', 'var(--green)', 'rgba(34,197,94,.14)', 'Preço final de revenda — não recebe margem'));
    if (ins.manualQtd || ins.manualPreco) tags.push(_etiqueta('ajustado à mão', 'var(--amber)', 'rgba(247,168,79,.14)', 'Valor que você mudou neste orçamento — o recálculo automático não mexe') +
      ` <a href="#" onclick="calcVoltarAutomatico('${ins.id}',true);return false" style="font-size:9px;color:var(--blue)">voltar ao automático</a>`);
    return `<div style="margin-top:2px;display:flex;gap:3px;flex-wrap:wrap">${tags.join('')}</div>`;
  };
  const _inpStyle = 'width:100%;text-align:right;font-size:12px;padding:3px 5px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:4px;font-family:var(--mono);box-sizing:border-box';

  // Colunas "Regra" e "Estimativa" (10-16): quem orça escolhe qual seguir; as
  // duas ficam guardadas no item (qtdRegra/qtdEstimativa) pra comparar depois
  // com o consumo real e ver qual chega mais perto.
  const _tipoEvtEst = p.tipoEvento || 'outros';
  const _grupoEst = ((typeof _rcResolverGrupoPorTipoEventoId === 'function') && _rcResolverGrupoPorTipoEventoId(_tipoEvtEst)) || _calcTipoToGrupoRC(_tipoEvtEst);
  const _est = (typeof _rcEstimativaOrc === 'function' && pax > 0) ? _rcEstimativaOrc(_grupoEst, pax) : null;
  const _qtCargos = {
    bt: p.bartender != null ? Number(p.bartender) : autoS.bt, bb: p.barback != null ? Number(p.barback) : autoS.bb,
    hb: p.head != null ? Number(p.head) : autoS.hb, cd: p.coord != null ? Number(p.coord) : autoS.cd, cp: p.copeiro != null ? Number(p.copeiro) : (autoS.cp || 0),
  };
  const _qtdRegraDe = ins => (typeof calcQtdItemOrcamento === 'function')
    ? calcQtdItemOrcamento(_tipoEvtEst, ins.nome, pax, _qtCargos.bt, colab, _qtCargos) : null;
  const _celFonte = (ins, fonte, valor, cor, bg, titulo) => {
    if (valor == null) return '<span style="color:var(--text3);font-size:11px" title="' + _escI(titulo) + '">—</span>';
    const ativo = (ins.fonteQtd || (ins.manualQtd ? 'manual' : 'regra')) === fonte;
    return `<button onclick="calcUsarQtdFonte('${ins.id}','${fonte}',${valor})" title="${_escI(titulo)}"
      style="width:100%;font-family:var(--mono);font-size:12px;font-weight:700;padding:3px 4px;border-radius:4px;cursor:pointer;border:1px solid ${ativo ? cor : 'var(--border2)'};background:${ativo ? bg : 'var(--bg3)'};color:${ativo ? cor : 'var(--text2)'}">${valor}</button>`;
  };

  const insumosHtmlArr = catsInsumos.map(cat => {
    // Ordem em que os itens entraram no orçamento (ordem do cardápio), não alfabética (11-25)
    const itensCat  = insumosPorCat[cat].slice();
    // Valor teto: só soma o que é item automático (regra dela); o resto é consulta
    const semValorItem = i => (typeof _orcInsumoSemValor === 'function') && _orcInsumoSemValor(i);
    const itensCobrados = itensCat.filter(i => !semValorItem(i));
    const totalCat  = itensCobrados.reduce((s, i) => s + (i.total || 0), 0);
    const cor       = CAT_COR_INSUMO[cat] || '#C2410C';
    const semValor  = !itensCobrados.length && (typeof _orcCatSemValorDireto === 'function') && _orcCatSemValorDireto(cat);
    const motivo    = (typeof _orcMotivoSemValor === 'function') ? _orcMotivoSemValor(cat) : 'sem valor no orçamento';

    const linhas = itensCat.map(ins => {
      const consulta = semValorItem(ins);
      const unid = (typeof _orcGetUnit === 'function') ? _orcGetUnit(ins.nome) : '';
      const qRegra = consulta ? null : _qtdRegraDe(ins);
      const eItem  = consulta ? null : _rcEstimativaDoItem(_est, ins.nome);
      const qEst   = eItem ? eItem.sug : null;
      if (!consulta) { ins.qtdRegra = qRegra; ins.qtdEstimativa = qEst; }
      return `
        <tr style="border-bottom:1px solid var(--border)${consulta ? ';opacity:.6' : ''}">
          <td style="padding:6px 10px;color:var(--text);font-weight:500;overflow:hidden">
            <div style="display:flex;align-items:center;gap:10px">
              <div style="flex:1;min-width:0">
                <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${_escI(ins.nome)}</div>
                ${_origemHtml(ins)}
              </div>
              ${(!consulta && _orcEmbCopo(ins) > 1) ? _orcCardsCaixa(ins, _orcEmbCopo(ins)) : ''}
            </div>
          </td>
          <td style="padding:4px 6px;text-align:center">${consulta ? '' : _celFonte(ins, 'regra', qRegra, 'var(--purple)', 'rgba(139,92,246,.14)', qRegra == null ? 'Sem regra de cálculo pra este item (Cálculos do Orçamento → Regras do Orçamento)' : 'Usar a quantidade da regra de cálculo')}</td>
          <td style="padding:4px 6px;text-align:center">${consulta ? '' : _celFonte(ins, 'estimativa', qEst, 'var(--green)', 'rgba(60,140,90,.14)', eItem ? ('Usar a estimativa — ' + eItem.n + ' evento(s) na base · mín. ' + eItem.mn + ' · máx. ' + eItem.mx) : 'Sem consumo registrado deste item nos eventos da base da estimativa')}</td>
          <td style="padding:4px 6px;text-align:right" title="${_escI(unid)}">
            ${(!consulta && _orcEmbCopo(ins) > 1) ? '' : consulta ? `<span style="font-family:var(--mono);color:var(--text3)">${ins.qtdGarrafas || 0}</span>`
              : `<input type="number" value="${ins.qtdGarrafas || 0}" min="0" step="1" onchange="calcUpdateInsumo('${ins.id}','qtdGarrafas',this.value)" style="${_inpStyle}${ins.manualQtd ? ';border-color:var(--amber)' : ''}">`}
          </td>
          <td style="padding:4px 6px;text-align:right">
            ${consulta ? `<span style="font-family:var(--mono);color:var(--text3)">${Number(ins.custoGarrafa || 0).toFixed(2)}</span>`
              : `<input type="number" value="${Number(ins.custoGarrafa || 0).toFixed(2)}" min="0" step="0.01" onchange="calcUpdateInsumo('${ins.id}','custoGarrafa',this.value)" style="${_inpStyle}${ins.manualPreco ? ';border-color:var(--amber)' : ''}">`}
          </td>
          <td style="padding:6px 8px;text-align:right;font-family:var(--mono);font-weight:700;color:${consulta ? 'var(--text3)' : cor};white-space:nowrap">${consulta ? '—' : fR(ins.total || 0)}</td>
          <td style="padding:6px 8px;text-align:center">
            <span onclick="calcRemoveInsumo('${ins.id}')" style="cursor:pointer;color:var(--red);font-size:15px;line-height:1" title="Remover">×</span>
          </td>
        </tr>`;
    }).join('');

    const tabela = `
      <table style="width:100%;border-collapse:collapse;font-size:12px;table-layout:fixed">
        <colgroup><col><col style="width:70px"><col style="width:70px"><col style="width:80px"><col style="width:105px"><col style="width:100px"><col style="width:30px"></colgroup>
        <thead><tr style="font-size:9px;color:var(--text3);text-transform:uppercase;letter-spacing:.4px">
          <th style="text-align:left;padding:4px 10px;font-weight:600">Item</th>
          <th style="padding:4px 6px;font-weight:700;color:var(--purple)" title="Quantidade pela regra de cálculo">Regra</th>
          <th style="padding:4px 6px;font-weight:700;color:var(--green)" title="Quantidade pela estimativa de consumo real">Estimativa</th>
          <th style="text-align:right;padding:4px 6px;font-weight:600">Qtd</th>
          <th style="text-align:right;padding:4px 6px;font-weight:600">Valor un.</th>
          <th style="text-align:right;padding:4px 8px;font-weight:600">Total</th><th></th>
        </tr></thead>
        <tbody>${linhas}</tbody>
      </table>`;

    const cabecalho = `
        <span style="font-size:12px;font-weight:700;color:${cor}">${_escI(cat)}</span>
        <span style="font-size:10px;color:var(--text3);margin-left:8px">${itensCat.length} item(ns)${semValor ? ' &middot; ' + motivo : ''}</span>`;

    // Valor teto: fechado por padrão (é só consulta), abre pra ver os itens
    if (semValor) {
      return `
      <details style="background:var(--bg2);border:1px solid var(--border);border-left:3px solid ${cor};border-radius:var(--radius);margin-bottom:10px;opacity:.85">
        <summary style="padding:10px 14px;cursor:pointer;user-select:none">${cabecalho}</summary>
        <div style="border-top:1px solid var(--border)">${tabela}</div>
      </details>`;
    }
    return `
      <div style="background:var(--bg2);border:1px solid var(--border);border-left:3px solid ${cor};border-radius:var(--radius);margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid var(--border)">
          <div>${cabecalho}</div>
          <div style="display:flex;gap:8px;align-items:center">
            <span style="font-size:13px;font-weight:700;font-family:var(--mono);color:${cor}">${fR(totalCat)}</span>
            <button onclick="setOrcTab('cardapio')" title="Trocar copo/destilado, vincular ao Cadastro, adicionar insumo"
              style="background:transparent;border:1px solid ${cor};color:${cor};border-radius:var(--radius);font-size:10px;padding:3px 8px;cursor:pointer">gerenciar</button>
          </div>
        </div>
        ${tabela}
      </div>`;
  });
  const semInsumoHtml = catsInsumos.length ? '' : `
    <div style="background:var(--bg2);border:1px dashed var(--border);border-radius:var(--radius);margin-bottom:10px;padding:12px 14px;cursor:pointer;opacity:.7"
      onclick="setOrcTab('cardapio')">
      <span style="font-size:12px;color:var(--text3)">Nenhum insumo &mdash; <u>ir para aba Cardapio</u></span>
    </div>
    `;

  // Monta os blocos (categorias de insumo + seções) na ordem de Cálculos do
  // Orçamento → Ordem na Calculadora.
  const blocoHtml = {};
  catsInsumos.forEach((cat, i) => { blocoHtml[_orcChaveCat(cat)] = insumosHtmlArr[i]; });
  secoes.forEach((sec, i) => { blocoHtml['sec:' + sec.id] = secoesHtmlArr[i]; });
  const qtdRemovidos = (orc.autosRemovidos || []).length;
  const avisoRemovidos = qtdRemovidos ? `
    <div style="font-size:11px;color:var(--text3);margin-bottom:10px;padding:6px 10px;border:1px dashed var(--border2);border-radius:var(--radius)">
      ${qtdRemovidos} item(ns) automático(s) removido(s) deste orçamento — não voltam sozinhos.
      <a href="#" onclick="calcRestaurarRemovidos();return false" style="color:var(--blue)">restaurar</a>
    </div>` : '';
  const barraEst = _est ? _orcBarraEstimativa(_est) : '';
  const blocosOrdenados = avisoRemovidos + barraEst + _orcOrdenarBlocos(Object.keys(blocoHtml)).map(k => blocoHtml[k]).join('');

  el.innerHTML = paramHtml + `
    <div style="display:grid;grid-template-columns:1fr 270px;gap:14px;align-items:start">
      <div>${semInsumoHtml}${blocosOrdenados}</div>
      ${resumoHtml}
    </div>`;
}

// ─── PREENCHER INSUMOS VIA CARDÁPIO ──────────────────────────────────────────

function calcToggleCardapio() {
  _orcCardapioOpen = !_orcCardapioOpen;
  if (!_orcCardapioOpen) { _orcCardapioFichaId = ''; _orcCardapioItems = []; }
  rOrcCalc();
}

function calcSelectCardapioFicha(fichaId) {
  _orcCardapioFichaId = fichaId;
  _orcCardapioItems = [];
  if (!fichaId) { rOrcCalc(); return; }

  const orc = _calcGetOrc();
  const pax = orc ? (orc.convidados || 0) : 0;
  const grupoRC = _calcTipoToGrupoRC(((orc && orc.calcParams) || {}).tipoEvento || 'outros');
  const stats = (typeof _rcGetStats === 'function') ? _rcGetStats() : {};
  const gd = stats[grupoRC] || {};

  const ficha = (D.fichas || []).find(f => f.id === fichaId);
  if (!ficha) { rOrcCalc(); return; }

  (ficha.itens || []).forEach(item => {
    const rc  = _rcMapFichaItemToRC(item.nome);
    const d   = rc ? gd[rc] : null;
    const qtd = (d && d.avg != null) ? _rcSugestao(d.avg, d.max) : 0;
    _orcCardapioItems.push({ cat: item.cat, nome: item.nome, rcNome: rc, qtd });
  });
  rOrcCalc();
}

function calcUpdateCardapioItem(idx, val) {
  if (_orcCardapioItems[idx]) _orcCardapioItems[idx].qtd = parseInt(val) || 0;
}

// Mapeia nome de item da ficha de coquetel para nome na Ref. Consumo
function _rcMapFichaItemToRC(nome) {
  const n = nome.toUpperCase();
  const checks = [
    [/VODKA/,                       'Vodka'],
    [/GIM|GIN|BEEFEATER|TANQUERAY/, 'Gim'],
    [/APEROL/,                      'Aperol'],
    [/CAMPARI/,                     'Campari'],
    [/VERMU|VERMUTE|CARPANO/,       'Vermouth'],
    [/TEQUILA/,                     'Tequila'],
    [/\bRUM\b/,                     'Rum'],
    [/ESPUMANTE|LE BLANC/,          'Espumante'],
    [/LICOR 43/,                    'Licor 43'],
    [/WHISKEY|WHISKY|JAMESON/,      'Whisky'],
    [/CACHA[CÇ]A|SPIRAL/,          'Cachaça'],
    [/FERNET/,                      'Fernet'],
    [/BANANINHA/,                   'Bananinha'],
    [/FIREBALL/,                    'Fireball'],
    [/MANZA/,                       'Manzza'],
    [/LILLET/,                      'Lillet'],
    [/\bSAKE\b/,                    'Sake'],
    [/\bVINHO\b/,                   'Vinho'],
    [/\bPISCO\b/,                   'Pisco'],
    [/NEGRONI ROMERO/,              'Negroni Romero'],
    [/LIMONCHELL|LIMONCELL/,        'Limonchello'],
    [/NIB SHOT/,                    'Nib Shot'],
    [/LICOR DOCE DE LEITE/,         'Licor Doce de Leite'],
    [/BALLENA/,                     'Ballena'],
    [/LICOR DE CAF[EÉ]/,            'Licor 43'],
    // Espumas / mixes
    [/ESPUMA.*GENGIB/,              'Espuma de Gengibre'],
    [/ESPUMA.*SICIL/,               'Espuma de Siciliano'],
    [/MIX FRUTAS VERMELHAS/,        'Mix Frutas Vermelhas'],
    [/GRAPEFRUIT/,                  'Grapefruit'],
    [/GINGER/,                      'Ginger Ale'],
    [/ANGOSTURA/,                   'Angostura'],
    [/\bCAF[EÉ]\b/,                 'Café'],
    [/SUCO DE LIM[AÃ]O/,           'Suco de Limão'],
    [/XAROPE DE A[CÇ][UÚ]CAR/,    'Xarope de Açucar'],
    [/[AÁ]GUA.*GAS/,               'Agua gasosa'],
    [/[AÁ]GUA.*T[OÔ]N/,           'Agua Tônica'],
    // Copos e taças
    [/LONGO LISO|LONG LISO/,        'Long liso'],
    [/LONGO REVEL|LONG DRINK/,      'Long Drink'],
    [/LONGO ELYSIA/,                'Long Xtra'],
    [/LONGO XTRA|LONG XTRA/,        'Long Xtra'],
    // "Whisky Xtar" era só um nome antigo pro Copo Baixo Xtra (confirmado com
    // a Juliana em 2026-07-28) — não é um copo separado, por isso cai aqui.
    [/BAIXO XTRA|XTRA BAIXO|BAIXO ELYSIA|BAIXO TIMELL|WHISKY XTAR|WHISKEY XTAR/, 'Xtra Baixo'],
    [/BAIXO LISO/,                  'Baixo Liso'],
    [/TAÇA.*VINHO|VINHO.*TAÇA/,    'Taça de Vinho'],
    [/\bCANECA\b/,                  'Caneca'],
    [/\bCOUPE\b/,                   'Coupe'],
    // "Taça Xtar" era só grafia antiga de "Taça Xtra" (confirmado 2026-07-28).
    [/TAÇA XTAR|TAÇA XTRA/,         'Taça Xtar'],
    [/TAÇA FLUTE|FLUTE/,            'Taça Flute'],
    [/\bCALISE\b/,                  'Calise'],
    [/RECEPTIVO/,                   'Receptivo'],
    [/LAMPADA/,                     'Lampada'],
    [/BUNELLO/,                     'Bunello'],
    [/TIMELESS|TIMELES/,            'Whiskey Timeles'],
    [/WHISKEY.*ELYSIA|ELYSIA.*WHISKEY/, 'Whiskey Elysia'],
  ];
  for (const [re, rc] of checks) {
    if (re.test(n)) return rc;
  }
  return null;
}

// Unidade da quantidade vem do Cadastro de Insumos (unidadeCompra). Item de
// caixa/fardo/pacote com "Qtd por embalagem" > 1 é contado em unidade solta
// (mesma regra da Folha de Separação), então o rótulo é "un".
const _ORC_UNID_CAIXA = ['CX', 'FARDO', 'PCT'];

function _orcGetUnit(nome) {
  const insumo = (typeof buscarInsumoPorNome === 'function') ? buscarInsumoPorNome(nome) : null;
  if (!insumo) return 'sem cadastro';
  const u = (insumo.unidadeCompra || 'UN').toUpperCase();
  if (_ORC_UNID_CAIXA.includes(u) && Number(insumo.tamanhoEmbalagem) > 1) return 'un';
  return u.toLowerCase();
}

function _getEmbalagemProduto(nome) {
  const insumo = (typeof buscarInsumoPorNome === 'function') ? buscarInsumoPorNome(nome) : null;
  if (insumo && Number(insumo.tamanhoEmbalagem) > 1) return Number(insumo.tamanhoEmbalagem);
  const p = (D.produtos||[]).find(x => (x.nome||'').toUpperCase() === nome.toUpperCase());
  return (p && p.tamanhoEmbalagem > 1) ? p.tamanhoEmbalagem : 1;
}

// Copos e Taças saem em caixa fechada: a quantidade sobe pro múltiplo da
// caixa (nunca caixa pela metade) e o total é cobrado nas unidades da caixa
// cheia. Ela digita em UNIDADES e vê ao lado quantas caixas dá (10-16).
function _orcEmbCopo(ins) {
  const insumo = (typeof buscarInsumoPorNome === 'function') ? buscarInsumoPorNome(ins.nome) : null;
  const catNorm = s => (typeof _orcNormNome === 'function') ? _orcNormNome(s) : String(s || '').toUpperCase();
  const isCopo = catNorm((insumo && insumo.categoria) || ins.cat) === catNorm('COPOS E TAÇAS');
  return isCopo ? _getEmbalagemProduto(ins.nome) : 1;
}

function _orcCaixaCheia(ins) {
  const emb = _orcEmbCopo(ins);
  if (!(emb > 1)) return false;
  const q = Number(ins.qtdGarrafas) || 0;
  const cheia = Math.ceil(q / emb) * emb;
  if (cheia === q) return false;
  ins.qtdGarrafas = cheia;
  ins.total = Math.round(cheia * (Number(ins.custoGarrafa) || 0) * 100) / 100;
  return true;
}

// Dois cards ligados (CX e UN) na tabela por categoria da Calculadora: digitar
// 2 cx mostra 48 un na hora, digitar 48 un mostra 2 cx. Ao sair do campo
// grava em unidades (calcUpdateInsumo já fecha a caixa).
function _orcCardsCaixa(ins, emb) {
  const q  = ins.qtdGarrafas || 0;
  const cx = Math.ceil(q / emb);
  const card = (label, valor, tipo) =>
    `<div style="flex-shrink:0;background:var(--bg3);border:1px solid var(--border2);border-radius:6px;padding:4px 8px;text-align:center;line-height:1.2">
      <input type="number" min="0" step="1" value="${valor}" data-orc-cx="${ins.id}" data-tipo="${tipo}"
        oninput="_orcSyncCaixa(this,${emb})" onchange="calcUpdateInsumo('${ins.id}','qtdGarrafas',${tipo === 'cx' ? 'this.value*' + emb : 'this.value'})"
        style="width:60px;text-align:center;font-size:14px;font-weight:700;padding:2px 4px;background:var(--bg);border:1px solid var(--border2);color:var(--text);border-radius:4px;font-family:var(--mono)${ins.manualQtd ? ';border-color:var(--amber)' : ''}">
      <div style="font-size:10px;color:var(--text2);margin-top:2px">${label}</div>
    </div>`;
  return `<div style="display:flex;gap:6px;align-items:stretch" title="Caixa com ${emb} un">
    ${card('cx (' + emb + ' un)', cx, 'cx')}${card('un', q, 'un')}
  </div>`;
}

function _orcSyncCaixa(inp, emb) {
  const outro = document.querySelector('[data-orc-cx="' + inp.dataset.orcCx + '"][data-tipo="' + (inp.dataset.tipo === 'cx' ? 'un' : 'cx') + '"]');
  if (!outro) return;
  const v = parseFloat(inp.value) || 0;
  outro.value = inp.dataset.tipo === 'cx' ? Math.round(v * emb) : Math.ceil(v / emb);
}

function _calcInsumoQtdCell(ins) {
  const insumo = (typeof buscarInsumoPorNome === 'function') ? buscarInsumoPorNome(ins.nome) : null;
  const emb    = _orcEmbCopo(ins);
  if (emb > 1) {
    const q  = ins.qtdGarrafas || 0;
    const cx = Math.ceil(q / emb);
    return `<div style="display:flex;flex-direction:column;align-items:flex-end;gap:2px">
      <div style="display:flex;align-items:center;justify-content:flex-end;gap:4px">
        <input type="number" value="${q}" min="0" step="1" title="Em unidades — arredonda pra caixa fechada de ${emb} un"
          onchange="calcUpdateInsumo('${ins.id}','qtdGarrafas',this.value)"
          style="width:60px;text-align:right;font-size:12px;padding:3px 5px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:4px;font-family:var(--mono)">
        <span style="font-size:9px;color:var(--text3);white-space:nowrap;display:inline-block;width:22px;text-align:left">un</span>
      </div>
      <div style="font-size:9px;color:var(--text3)">= ${cx} cx · ${emb} un/cx</div>
    </div>`;
  }
  return `<div style="display:flex;align-items:center;justify-content:flex-end;gap:4px">
    <input type="number" value="${ins.qtdGarrafas}" min="0" step="1"
      onchange="calcUpdateInsumo('${ins.id}','qtdGarrafas',this.value)"
      style="width:60px;text-align:right;font-size:12px;padding:3px 5px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:4px;font-family:var(--mono)">
    <span style="font-size:9px;color:${insumo ? 'var(--text3)' : 'var(--red)'};white-space:nowrap;display:inline-block;min-width:34px;text-align:left">${_orcGetUnit(ins.nome)}</span>
  </div>`;
}

function _calcQtdCopo(nome, convidados) {
  const rc         = D.regrasCopos || {};
  const fatorBase  = rc.fatorBase  != null ? rc.fatorBase  : 2;
  const fatorExtra = rc.fatorExtra != null ? rc.fatorExtra : 0.5;
  const nFichas    = (D.fichas||[]).filter(f =>
    (f.itens||[]).some(i => i.cat === 'COPOS E TAÇAS' && i.nome === nome)
  ).length;
  const fator = fatorBase + Math.max(0, nFichas - 1) * fatorExtra;
  return Math.ceil(convidados * fator);
}

function _calcTipoToGrupoRC(tipo) {
  return { casamento:'CASAMENTO', '15anos':'ANIVERSÁRIO 15 ANOS', formatura:'FORMATURA', outros:'CASAMENTO' }[tipo] || 'CASAMENTO';
}

function calcPreencherPorCardapio() {
  const orc = _calcGetOrc();
  if (!orc) return;
  if (!_orcCardapioItems.length) { alert2('Selecione uma ficha de coquetel.', 'error'); return; }

  // Sync quantities from live inputs before saving
  _orcCardapioItems.forEach((item, idx) => {
    const inp = document.getElementById('orc-card-item-' + idx);
    if (inp) item.qtd = parseInt(inp.value) || 0;
  });

  if (!orc.insumos) orc.insumos = [];
  let adicionados = 0, atualizados = 0;

  _orcCardapioItems.forEach(item => {
    const nome = item.rcNome || item.nome;
    const qtd  = item.qtd;

    const existing = orc.insumos.find(i => i.nome === nome);
    if (existing) {
      existing.qtdGarrafas = qtd;
      existing.total = Math.round(qtd * (existing.custoGarrafa || 0) * 100) / 100;
      atualizados++;
    } else {
      const precoRef = (D.precos && D.precos[nome]) ? (D.precos[nome].custo || 0) : 0;
      orc.insumos.push({
        id: 'ins-' + Date.now() + '-' + Math.random().toString(36).slice(2, 4),
        nome,
        qtdGarrafas: qtd,
        custoGarrafa: precoRef,
        total: Math.round(qtd * precoRef * 100) / 100,
      });
      adicionados++;
    }
  });

  sv('orcamentos');
  _orcCardapioOpen = false;
  _orcCardapioFichaId = '';
  _orcCardapioItems = [];
  alert2(`✅ ${adicionados} insumo(s) adicionado(s)${atualizados ? ' · ' + atualizados + ' atualizado(s)' : ''} para ${orc.convidados||0} convidados.`);
  rOrcCalc();
}
