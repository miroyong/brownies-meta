const SUPABASE_URL = "https://krdzqceedqanhiqmlijd.supabase.co";
// Chave publishable: pública por design, o acesso aos dados é controlado por RLS + login.
const SUPABASE_ANON_KEY = "sb_publishable_EtYkOqzI9IAHogF4Qjcxng_Xy3SBdHW";
const META = 18000;
const CONTAS = ["Digital", "Físico"];
const CATEGORIAS_PADRAO = ["Brownies", "Doações", "Ingredientes", "Transporte", "Outro"];
const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = id => document.getElementById(id);
const fmt = v => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const numero = v => Number(String(v || "0").replace(/\./g, "").replace(",", ".")) || 0;
let lancamentos = [];
let tipoAtual = "entrada";
let editandoId = null;
let acoesId = null;
let categoriasFiltro = [];

function aplicarTema(t) {
  document.documentElement.dataset.tema = t;
  try { localStorage.setItem("tema", t); } catch (e) {}
}
aplicarTema(localStorage.getItem("tema") ||
  (matchMedia("(prefers-color-scheme: dark)").matches ? "escuro" : "claro"));
$("btn-tema").onclick = () =>
  aplicarTema(document.documentElement.dataset.tema === "escuro" ? "claro" : "escuro");

function toast(msg) {
  const t = $("toast");
  t.textContent = msg; t.hidden = false;
  requestAnimationFrame(() => t.classList.add("visivel"));
  setTimeout(() => { t.classList.remove("visivel"); t.hidden = true; }, 2600);
}

// ---- fila offline / sincronização (GLM planejou, DeepSeek gerou) ----
const FILA_KEY='brownies_fila_sync',CACHE_KEY='brownies_cache_lista';
let filaOps=[];try{const v=JSON.parse(localStorage.getItem(FILA_KEY));filaOps=Array.isArray(v)?v:[]}catch(e){filaOps=[]}
let sincronizando=false,retryTimer=null,backoffMs=5000;
let filaAutenticado=false;
function filaLiberarSync(){filaAutenticado=true;tentarSincronizar()}
function novoId(){return globalThis.crypto&&globalThis.crypto.randomUUID?globalThis.crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0,v=c==='x'?r:(r&3|8);return v.toString(16)})}
function filaSalvar(){try{localStorage.setItem(FILA_KEY,JSON.stringify(filaOps))}catch(e){}filaBadge()}
function filaBadge(){const el=typeof document!=='undefined'?document.getElementById('fila-status'):null;if(!el)return;const n=filaOps.length,online=navigator.onLine;if(!online){el.textContent='offline';el.hidden=false}else if(n){el.textContent=`${n} pendente(s)`;el.hidden=false}else{el.textContent='';el.hidden=true}el.onclick=()=>{tentarSincronizar()}}
function ehErroDeRede(e){const s=e&&e.status;return !s||s>=500||s===429||s===401||s===403||/fetch|network/i.test((e&&e.message)||'')}
function filaEnfileirar(op){if((op.rows&&op.rows.length===1)||op.kind==='delete'){const i=filaOps.findIndex(o=>o.id===op.id&&o.rows&&o.rows.length===1);if(i>=0){const ex=filaOps[i];if(op.kind==='upsert'&&ex.kind==='upsert'){ex.rows=op.rows;filaSalvar();return}if(op.kind==='delete'&&ex.kind==='upsert'&&ex.tentativas===0){filaOps.splice(i,1);filaSalvar();return}}}filaOps.push(op);filaSalvar()}
filaBadge();
async function executarOp(op){
 try{
  const q=op.kind==='delete'?db.from('vendas_brownies').delete().eq('id',op.id):db.from('vendas_brownies').upsert(op.rows,{onConflict:'id'});
  const {error}=await q;return error||null
 }catch(e){return e}
}
function idsOp(op){const a=[];if(op&&op.id!=null)a.push(op.id);if(op&&op.rows)for(const r of op.rows)if(r&&r.id!=null)a.push(r.id);return a}
function conflita(op){const a=idsOp(op);return filaOps.some(p=>{const b=idsOp(p);return a.some(id=>b.includes(id))})}
async function filaGravar(op){
 if(navigator.onLine===false||conflita(op)){filaEnfileirar(op);return{pendente:true}}
 const erro=await executarOp(op);if(!erro)return{pendente:false};
 if(ehErroDeRede(erro)){op.tentativas=(op.tentativas||0)+1;filaEnfileirar(op);agendarRetry();return{pendente:true}}
 return{erro}
}
function agendarRetry(){
 clearTimeout(retryTimer);
 retryTimer=setTimeout(tentarSincronizar,backoffMs+Math.floor(Math.random()*1000));
 backoffMs=Math.min(backoffMs*2,60000);
}
async function tentarSincronizar(){
 if(!filaAutenticado||sincronizando)return;
 if(navigator.onLine===false||!filaOps.length){filaBadge();return}
 sincronizando=true;clearTimeout(retryTimer);const tinha=filaOps.length>0;
 try{
  while(filaOps.length){
   const op=filaOps[0],erro=await executarOp(op);
   if(!erro){filaOps.shift();filaSalvar();filaBadge();continue}
   if(ehErroDeRede(erro)){op.tentativas=(op.tentativas||0)+1;filaSalvar();agendarRetry();break}
   filaOps.shift();filaSalvar();filaBadge();toast('Um lançamento pendente foi recusado: '+(erro.message||erro));
  }
 }finally{sincronizando=false;filaBadge();if(tinha&&!filaOps.length){backoffMs=5000;carregar()}}
}
function aplicarPendencias(lista){
 const out=(lista||[]).map(x=>({...x}));
 for(const op of filaOps){
  const tipo=op.kind;
  if(tipo==='delete'){const i=out.findIndex(x=>x.id===op.id);if(i>=0)out.splice(i,1)}
  else if(op.rows)for(const row of op.rows){const r={...row,_pendente:true};const i=out.findIndex(x=>x.id===r.id);if(i>=0)out[i]=r;else out.unshift(r)}
 }
 return out;
}
window.addEventListener('online',()=>{tentarSincronizar();revalidarNivel();});
tentarSincronizar();

function mostrarApp(email) {
  document.body.dataset.auth = "unlocked";
  $("auth-overlay").hidden = true;
  $("btn-logout").hidden = false;
  if (email) { $("auth-user").textContent = email; $("auth-user").hidden = false; }
  filaLiberarSync();
  carregar();
  revalidarNivel();
}
function mostrarLogin() {
  document.body.dataset.auth = "locked";
  $("auth-overlay").hidden = false;
  $("btn-logout").hidden = true;
  $("auth-user").hidden = true;
  nivelAtual = "membro"; aplicarNivel();
}

$("auth-form").onsubmit = async e => {
  e.preventDefault();
  const msg = $("auth-message"); msg.hidden = true;
  $("auth-submit").disabled = true;
  const { data, error } = await db.auth.signInWithPassword({
    email: $("auth-email").value.trim(), password: $("auth-password").value
  });
  $("auth-submit").disabled = false;
  if (error) { msg.textContent = "Não consegui entrar: " + error.message; msg.hidden = false; return; }
  mostrarApp(data.user && data.user.email);
};
$("btn-logout").onclick = async () => { await db.auth.signOut(); mostrarLogin(); };

async function carregar() {
  const { data, error } = await db.from("vendas_brownies")
    .select("*").order("data", { ascending: false }).order("created_at", { ascending: false });
  const aviso = $("aviso");
  if (error) {
    let cache = null;
    try { cache = JSON.parse(localStorage.getItem(CACHE_KEY)); } catch (e) {}
    if (Array.isArray(cache)) {
      lancamentos = aplicarPendencias(cache);
      aviso.textContent = "Sem conexão: mostrando os dados salvos neste aparelho.";
      aviso.hidden = false;
      renderizar();
      return;
    }
    aviso.textContent = "Erro ao carregar: " + error.message; aviso.hidden = false; return;
  }
  aviso.hidden = true;
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch (e) {}
  lancamentos = aplicarPendencias(data);
  renderizar();
}

function renderizar() {
  let entradas = 0, saidas = 0, brownies = 0;
  const porConta = { "Digital": 0, "Físico": 0 };
  const porCategoria = {};
  for (const v of lancamentos) {
    const valor = Number(v.valor);
    const sinal = v.tipo === "entrada" ? 1 : -1;
    if (v.tipo === "entrada") entradas += valor; else saidas += valor;
    if (porConta[v.conta] !== undefined) porConta[v.conta] += sinal * valor;
    const cat = v.categoria || "Sem categoria";
    porCategoria[cat] = (porCategoria[cat] || 0) + sinal * valor;
    brownies += Number(v.brownies || 0);
  }
  const total = entradas - saidas;
  const pct = Math.min(100, Math.max(0, total / META * 100));

  $("saldo-valor").textContent = fmt(total);
  $("saldo-digital").textContent = fmt(porConta["Digital"]);
  $("saldo-digital").className = "saldo-item-valor " + (porConta["Digital"] >= 0 ? "positivo" : "negativo");
  $("saldo-fisico").textContent = fmt(porConta["Físico"]);
  $("saldo-fisico").className = "saldo-item-valor " + (porConta["Físico"] >= 0 ? "positivo" : "negativo");
  $("saldo-entradas").textContent = fmt(entradas);
  $("saldo-saidas").textContent = fmt(saidas);

  const somaBarra = entradas + saidas;
  $("barra-entrada").style.width = (somaBarra ? entradas / somaBarra * 100 : 0) + "%";
  $("barra-saida").style.width = (somaBarra ? saidas / somaBarra * 100 : 0) + "%";
  $("barra-legenda").innerHTML =
    `<span class="e">▲ ${fmt(entradas)}</span> · <span class="s">▼ ${fmt(saidas)}</span>`;
  $("comparativo").textContent = `Meta: ${pct.toFixed(1).replace(".", ",")}%`;
  $("insights").innerHTML =
    `<div class="kpi"><span class="kpi-rot">Faltam pra meta</span><span class="kpi-val">${fmt(Math.max(0, META - total))}</span></div>` +
    `<div class="kpi"><span class="kpi-rot">Progresso</span><span class="kpi-val">${pct.toFixed(1).replace(".", ",")}%</span></div>` +
    `<div class="kpi"><span class="kpi-rot">Brownies vendidos</span><span class="kpi-val">${brownies}</span></div>` +
    `<div class="kpi"><span class="kpi-rot">Lançamentos</span><span class="kpi-val">${lancamentos.length}</span></div>`;

  // gráfico por categoria (líquido)
  const cats = Object.entries(porCategoria).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const maior = Math.max(1, ...cats.map(([, v]) => Math.abs(v)));
  $("grafico").innerHTML = cats.length ? cats.map(([cat, v]) =>
    `<div class="barra-linha"><span class="barra-rotulo">${cat}</span>
     <span class="barra-pista"><span class="barra-preenchida" style="display:block;width:${Math.abs(v) / maior * 100}%;background:${v >= 0 ? "var(--green)" : "var(--red)"}"></span></span>
     <span class="barra-valor">${fmt(v)}</span></div>`).join("")
    : `<p class="vazio">Nenhum lançamento ainda.</p>`;

  // filtro de categorias + datalist + chips
  const nomesCats = [...new Set([...CATEGORIAS_PADRAO, ...Object.keys(porCategoria)])].sort();
  const filtroCat = $("filtro-categoria");
  const selecionada = filtroCat.value;
  filtroCat.innerHTML = `<option value="">Todas as categorias</option>` +
    nomesCats.map(c => `<option value="${c}">${c}</option>`).join("");
  filtroCat.value = selecionada;
  categoriasFiltro = nomesCats;
  $("dl-categorias").innerHTML = nomesCats.map(c => `<option value="${c}">`).join("");
  $("chips-categoria").innerHTML = nomesCats.map(c =>
    `<button type="button" class="chip-rapido" data-categoria="${c}">${c}</button>`).join("");
  document.querySelectorAll("[data-categoria]").forEach(b =>
    b.onclick = () => {
      $("f-categoria").value = b.dataset.categoria;
      document.querySelectorAll("[data-categoria]").forEach(x =>
        x.classList.toggle("ativo", x === b));
    });

  renderizarLista();
}

// paginação + busca + filtros (GLM decidiu, DeepSeek gerou)
const TAMANHO_PAGINA = 20;
let paginaAtual = 1, assinaturaLista = "";
const norm = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function filtrarLancamentos() {
  const tipo = $("filtro-tipo").value, conta = $("filtro-conta").value;
  const categoria = $("filtro-categoria").value, busca = norm($("filtro-busca").value);
  return lancamentos.filter(v =>
    (tipo === "todos" || v.tipo === tipo) &&
    (!conta || v.conta === conta) &&
    (!categoria || v.categoria === categoria) &&
    (!busca || norm((v.descricao || "") + " " + (v.categoria || "")).includes(busca)));
}
function itemHTML(v) {
  const [ano, mes, dia] = String(v.data).split("-");
  const termo = $("filtro-busca").value;
  const det = [v.categoria, v.conta, v.brownies ? v.brownies + " brownies" : "", v._pendente ? "pendente" : ""]
    .filter(Boolean).map(x => destacarBusca(x, termo)).join(" · ");
  return `<div class="lanc" data-id="${esc(v.id)}">
    <div class="lanc-acao lanc-acao-editar" aria-hidden="true">Editar</div>
    <div class="lanc-acao lanc-acao-excluir" aria-hidden="true">Excluir</div>
    <div class="lanc-conteudo">
    <div class="lanc-data"><span>${dia}/${mes}</span><span class="lanc-num">${ano}</span></div>
    <div class="lanc-info"><span class="lanc-desc">${destacarBusca(v.descricao || v.categoria || "Lançamento", termo)}</span>
    <span class="lanc-det">${det}</span></div>
    <div class="lanc-valor ${v.tipo}">${v.tipo === "entrada" ? "+" : "−"} ${fmt(v.valor)}</div>
    <button type="button" class="lanc-mais" data-id="${esc(v.id)}" title="Ações" aria-label="Ações do lançamento">⋯</button>
    </div>
  </div>`;
}
function renderizarLista() {
  renderChipsFiltro(categoriasFiltro);
  const assinatura = [$("filtro-tipo").value, $("filtro-conta").value,
    $("filtro-categoria").value, $("filtro-busca").value, lancamentos.length].join("|");
  if (assinatura !== assinaturaLista) { assinaturaLista = assinatura; paginaAtual = 1; }
  const filtrados = filtrarLancamentos();
  const exibidos = filtrados.slice(0, paginaAtual * TAMANHO_PAGINA);
  $("contador").textContent = exibidos.length + " de " + filtrados.length;
  $("lista").innerHTML = exibidos.length ? exibidos.map(itemHTML).join("")
    : `<p class="vazio">Nenhum lançamento.</p>`;
  document.querySelectorAll(".lanc-mais").forEach(b => b.onclick = () => abrirAcoes(b.dataset.id));
  $("btn-carregar-mais").hidden = exibidos.length >= filtrados.length;
}
$("btn-carregar-mais").onclick = () => { paginaAtual++; renderizarLista(); };

// folha de ações da linha (Editar / Excluir / Cancelar), 1:1 contabilidade
function abrirAcoes(id) {
  const v = lancamentos.find(x => String(x.id) === String(id));
  if (!v) return;
  acoesId = v.id;
  $("acoes-desc").textContent = v.descricao || v.categoria || "Lançamento";
  const [ano, mes, dia] = v.data.split("-");
  $("acoes-det").textContent =
    `${v.tipo === "entrada" ? "+" : "−"} ${fmt(v.valor)} · ${dia}/${mes}/${ano}` +
    (v.categoria ? ` · ${v.categoria}` : "") + ` · ${v.conta}`;
  $("modal-acoes").showModal();
}
function editarLancamento(id) {
  const v = lancamentos.find(x => String(x.id) === String(id));
  if (!v) return;
  editandoId = v.id;
  $("modal-titulo").textContent = "Editar lançamento";
  tipoAtual = v.tipo;
  document.querySelectorAll(".tipo-btn").forEach(x =>
    x.classList.toggle("ativo", x.dataset.tipo === tipoAtual));
  $("f-data").value = v.data;
  $("f-descricao").value = v.descricao || "";
  $("f-categoria").value = v.categoria || "";
  document.querySelectorAll("[data-categoria]").forEach(x =>
    x.classList.toggle("ativo", x.dataset.categoria === v.categoria));
  $("f-conta").value = v.conta;
  document.querySelectorAll("[data-conta]").forEach(x =>
    x.classList.toggle("ativo", x.dataset.conta === v.conta));
  $("f-valor").value = Number(v.valor).toFixed(2).replace(".", ",");
  $("modal").showModal();
}
async function excluirLancamento(id) {
  const v = lancamentos.find(x => String(x.id) === String(id));
  if (!v) return;
  if (!confirm(`Excluir "${v.descricao || v.categoria || "este lançamento"}"?`)) return;
  const r = await filaGravar({ kind: "delete", id: v.id, tentativas: 0 });
  if (r.erro) { toast("Erro ao excluir: " + r.erro.message); return; }
  toast(r.pendente ? "Exclusão pendente de sincronização" : "Lançamento excluído"); carregar();
}
$("modal-acoes").addEventListener("click", async ev => {
  const b = ev.target.closest ? ev.target.closest("[data-acao]") : null;
  const alvo = b ? b.dataset.acao : (ev.target === $("modal-acoes") ? "cancelar" : "");
  if (!alvo) return;
  $("modal-acoes").close();
  if (alvo === "editar") editarLancamento(acoesId);
  else if (alvo === "excluir") excluirLancamento(acoesId);
  else if (alvo === "historico") abrirAuditoria(acoesId);
});

["filtro-tipo", "filtro-conta", "filtro-categoria"].forEach(id => $(id).onchange = renderizarLista);
let debounceBusca;
$("filtro-busca").oninput = () => { clearTimeout(debounceBusca); debounceBusca = setTimeout(renderizarLista, 300); };


// máscara de dinheiro: vírgula fixa, sempre 2 casas decimais (digita em centavos)
function mascaraValor(el) {
  const digitos = el.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digitos) { el.value = ""; return; }
  const centavos = digitos.padStart(3, "0");
  const inteiro = centavos.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  el.value = inteiro + "," + centavos.slice(-2);
}
document.querySelectorAll(".campo-valor").forEach(el => {
  el.addEventListener("input", () => mascaraValor(el));
  if (el.value) mascaraValor(el);
});

// chips de conta
$("chips-conta").innerHTML = CONTAS.map(c =>
  `<button type="button" class="chip-rapido${c === "Físico" ? " ativo" : ""}" data-conta="${c}">${c}</button>`).join("");
document.querySelectorAll("[data-conta]").forEach(b => b.onclick = () => {
  $("f-conta").value = b.dataset.conta;
  document.querySelectorAll("[data-conta]").forEach(x =>
    x.classList.toggle("ativo", x === b));
});

// tipo entrada/saída
document.querySelectorAll(".tipo-btn").forEach(b => b.onclick = () => {
  tipoAtual = b.dataset.tipo;
  document.querySelectorAll(".tipo-btn").forEach(x =>
    x.classList.toggle("ativo", x === b));
});

$("btn-novo-fab").onclick = () => abrirNovoLancamento({});
$("btn-cancelar").onclick = () => $("modal").close();

$("form-lancamento").onsubmit = async e => {
  e.preventDefault();
  const msg = $("form-message"); msg.hidden = true;
  $("btn-salvar").disabled = true;
  const dados = {
    data: $("f-data").value || new Date().toISOString().slice(0, 10),
    tipo: tipoAtual,
    descricao: $("f-descricao").value.trim(),
    categoria: $("f-categoria").value.trim(),
    conta: $("f-conta").value,
    valor: numero($("f-valor").value)
  };
  dados.id = editandoId || novoId();
  try { localStorage.setItem("brownies_ultima_conta", dados.conta); localStorage.setItem("brownies_ultimo_tipo", dados.tipo); } catch (e) {}
  const r = await filaGravar({ kind: "upsert", id: dados.id, rows: [dados], tentativas: 0 });
  $("btn-salvar").disabled = false;
  if (r.erro) { msg.textContent = "Erro ao salvar: " + r.erro.message; msg.hidden = false; return; }
  $("modal").close();
  $("f-descricao").value = ""; $("f-valor").value = "";
  toast(r.pendente ? "Salvo neste aparelho, sincroniza quando voltar a internet 🍫" : (editandoId ? "Lançamento atualizado 🍫" : "Lançamento salvo 🍫"));
  editandoId = null;
  carregar();
};

// ---- abas Financeiro / Arrecadação ----
document.querySelectorAll(".viz-btn").forEach(b => b.onclick = () => {
  document.querySelectorAll(".viz-btn").forEach(x => x.classList.toggle("ativo", x === b));
  const cha = b.dataset.viz === "cha";
  $("chaveiros-section").hidden = !cha;
  $("financeiro").hidden = cha;
  $("btn-novo-fab").hidden = cha;
  if (cha && !$("cha-data").value) $("cha-data").value = new Date().toISOString().slice(0, 10);
});

// ---- saldo fixo Digital/Físico (sticky + compacto ao rolar) ----
(function saldoFixo() {
  let ticking = false;

  function update() {
    ticking = false;

    const financeiro = $('financeiro');
    if (financeiro && (financeiro.hidden || financeiro.offsetParent === null)) return;

    const card = $('saldo-card');
    if (!card) return;

    const y = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
    const stuck = card.getBoundingClientRect().top <= 9;
    const compacto = card.classList.contains('compacto');

    if (compacto) {
      if (y < 70 || !stuck) card.classList.remove('compacto');
    } else if (stuck && y > 160) {
      card.classList.add('compacto');
    }
  }

  function schedule() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);

  document.addEventListener('click', function (e) {
    const target = e.target;
    const btn = target && target.closest ? target.closest('.viz-btn') : null;
    if (btn) requestAnimationFrame(schedule);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', schedule, { once: true });
  } else {
    schedule();
  }
  window.addEventListener('load', schedule, { once: true });
})();

// ---- arrecadação (1:1 contabilidade) ----
const CHA_CUSTOS = { "3d": 5, "2d": 2.5, "ab": 1 };
let chaTipo = "brownie";
let chaCalculo = null;
const chaQtd = id => Math.max(0, Number($(id).value || 0));
const chaVal = id => numero($(id).value);
const chaLinha = (rot, val, sub, cls) =>
  `<div class="linha${cls ? " " + cls : ""}"><span class="linha-rot">${rot}${sub ? `<small>${sub}</small>` : ""}</span><span class="linha-val">${val}</span></div>`;

document.querySelectorAll(".cha-tipo-btn").forEach(b => b.onclick = () => {
  chaTipo = b.dataset.chaTipo;
  document.querySelectorAll(".cha-tipo-btn").forEach(x => x.classList.toggle("ativo", x === b));
  $("cha-chaveiros-block").hidden = chaTipo !== "chaveiros";
  $("cha-brownie-block").hidden = chaTipo !== "brownie";
  $("cha-resumo").hidden = true;
  $("cha-lancar").hidden = true;
  chaCalculo = null;
});

$("cha-calcular").onclick = () => {
  const receitaPix = chaVal("cha-pix"), receitaFis = chaVal("cha-fisico");
  const alimentacao = chaVal("cha-alimentacao"), transporte = chaVal("cha-transporte");
  const receita = receitaPix + receitaFis + alimentacao + transporte;
  const nome = $("cha-nome").value.trim();
  let vendidos, custo, detVendidos;
  if (chaTipo === "brownie") {
    vendidos = Math.max(0, chaQtd("cha-b-levou") - chaQtd("cha-b-voltou"));
    const custoUn = chaVal("cha-b-custo");
    custo = Math.round(vendidos * custoUn * 100) / 100;
    detVendidos = `custo ${fmt(custoUn)}/un`;
  } else {
    const v = {
      "3d": Math.max(0, chaQtd("cha-levou-3d") - chaQtd("cha-voltou-3d")),
      "2d": Math.max(0, chaQtd("cha-levou-2d") - chaQtd("cha-voltou-2d")),
      "ab": Math.max(0, chaQtd("cha-levou-ab") - chaQtd("cha-voltou-ab"))
    };
    vendidos = v["3d"] + v["2d"] + v["ab"];
    custo = v["3d"] * CHA_CUSTOS["3d"] + v["2d"] * CHA_CUSTOS["2d"] + v["ab"] * CHA_CUSTOS["ab"];
    detVendidos = `3D ${v["3d"]} · 2D ${v["2d"]} · Abridor ${v["ab"]}`;
  }
  const dizimo = Math.max(0, Math.round((receita - custo) * 0.10 * 100) / 100);
  if (receita <= 0 && custo === 0) { toast("Informe o total do dia e/ou as quantidades."); return; }
  chaCalculo = { tipo: chaTipo, nome, vendidos, custo, receita, receitaPix, receitaFis, dizimo, alimentacao, transporte };
  const lucro = receita - alimentacao - transporte;
  const liquido = Math.max(0, lucro - dizimo);
  const detTotal = `Digital ${fmt(receitaPix)} · Físico ${fmt(receitaFis)}` +
    (alimentacao > 0 ? ` · Alimentação ${fmt(alimentacao)}` : "") +
    (transporte > 0 ? ` · Transporte ${fmt(transporte)}` : "");
  let linhas = "";
  if (nome) linhas += chaLinha("Quem arrecadou", nome);
  linhas += chaLinha("Vendidos", chaTipo === "brownie" ? `${vendidos} brownie(s)` : String(vendidos), detVendidos);
  linhas += chaLinha("Total do dia", fmt(receita), detTotal);
  linhas += chaLinha("Custo dos materiais", fmt(custo));
  linhas += chaLinha("Dízimo (10% da margem)", fmt(dizimo));
  linhas += chaLinha("Alimentação", fmt(alimentacao));
  linhas += chaLinha("Transporte", fmt(transporte));
  linhas += chaLinha("Lucro bruto", `<b class="${lucro >= 0 ? "lucro-positivo" : "lucro-negativo"}">${fmt(lucro)}</b>`, "", "tot");
  linhas += chaLinha("Líquido (após dízimo)", `<b class="${liquido >= 0 ? "lucro-positivo" : "lucro-negativo"}">${fmt(liquido)}</b>`, "", "tot");
  $("cha-resumo").innerHTML = linhas;
  $("cha-resumo").hidden = false;
  $("cha-lancar").hidden = false;
  $("cha-lancar").disabled = false;
};

$("cha-lancar").onclick = async () => {
  const c = chaCalculo;
  if (!c) return;
  const data = $("cha-data").value || new Date().toISOString().slice(0, 10);
  const quem = c.nome ? ` — ${c.nome}` : "";
  const produto = c.tipo === "brownie" ? "brownie" : "chaveiros";
  const itens = [];
  if (c.receitaPix > 0) itens.push({ data, tipo: "entrada", descricao: `Venda de ${produto} (arrecadação${quem})`, categoria: "Vendas", conta: "Digital", valor: c.receitaPix, brownies: c.tipo === "brownie" ? c.vendidos : null });
  if (c.receitaFis > 0) itens.push({ data, tipo: "entrada", descricao: `Venda de ${produto} (arrecadação${quem})`, categoria: "Vendas", conta: "Físico", valor: c.receitaFis, brownies: c.tipo === "brownie" && c.receitaPix <= 0 ? c.vendidos : null });
  if (c.dizimo > 0) itens.push({ data, tipo: "saida", descricao: `Dízimo (venda de ${produto}${quem})`, categoria: "Dízimo", conta: "Digital", valor: c.dizimo, brownies: null });
  if (!itens.length) { toast("Nada a lançar."); return; }
  itens.forEach(it => { it.id = novoId(); });
  $("cha-lancar").disabled = true;
  const r = await filaGravar({ kind: "upsert", id: itens[0].id, rows: itens, tentativas: 0 });
  if (r.erro) { $("cha-lancar").disabled = false; toast("Erro ao lançar: " + r.erro.message); return; }
  toast(r.pendente ? "Arrecadação salva neste aparelho, sincroniza quando voltar a internet" : itens.length + " lançamento(s) gravados!");
  $("cha-lancar").hidden = true;
  $("cha-resumo").hidden = true;
  ["cha-nome","cha-levou-3d","cha-levou-2d","cha-levou-ab","cha-voltou-3d","cha-voltou-2d","cha-voltou-ab",
   "cha-b-levou","cha-b-voltou","cha-pix","cha-fisico","cha-alimentacao","cha-transporte"]
    .forEach(id => { $(id).value = ""; });
  $("cha-data").value = new Date().toISOString().slice(0, 10);
  chaCalculo = null;
  carregar();
  document.querySelector('[data-viz="fin"]').click();
};


// ---- Fase 3 UI: chips, destaque, swipe (GLM decidiu, DeepSeek gerou) ----
function normalizarBusca(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
function destacarBusca(texto, termo) {
  const original = String(texto ?? '');
  const termoLimpo = String(termo ?? '').trim();
  if (!termoLimpo) return esc(original);
  const termoNorm = normalizarBusca(termoLimpo);
  if (!termoNorm) return esc(original);
  const normChars = [], mapStart = [], mapEnd = [];
  let idx = 0;
  while (idx < original.length) {
    const cp = original.codePointAt(idx);
    const ch = String.fromCodePoint(cp);
    let cluster = ch;
    const clusterStart = idx;
    idx += ch.length;
    while (idx < original.length) {
      const nextCh = String.fromCodePoint(original.codePointAt(idx));
      if (/[\u0300-\u036f]/.test(nextCh)) { cluster += nextCh; idx += nextCh.length; }
      else break;
    }
    const clusterEnd = idx;
    const normChunk = normalizarBusca(cluster);
    for (let j = 0; j < normChunk.length; j++) {
      normChars.push(normChunk[j]); mapStart.push(clusterStart); mapEnd.push(clusterEnd);
    }
  }
  const normOriginal = normChars.join('');
  let resultado = '', ultimo = 0, pos = 0;
  while (pos <= normOriginal.length - termoNorm.length) {
    const encontrado = normOriginal.indexOf(termoNorm, pos);
    if (encontrado === -1) break;
    const inicioOriginal = mapStart[encontrado];
    const fimOriginal = mapEnd[encontrado + termoNorm.length - 1];
    if (inicioOriginal >= ultimo) {
      resultado += esc(original.slice(ultimo, inicioOriginal));
      resultado += '<mark class="busca-destaque">' + esc(original.slice(inicioOriginal, fimOriginal)) + '</mark>';
      ultimo = fimOriginal;
    }
    pos = encontrado + termoNorm.length;
  }
  resultado += esc(original.slice(ultimo));
  return resultado;
}
let assinaturaChips = '';
function renderChipsFiltro(categorias) {
  const _novaAssinatura = [$('filtro-tipo').value, $('filtro-conta').value,
    $('filtro-categoria').value, JSON.stringify(categorias || [])].join('|');
  if (_novaAssinatura === assinaturaChips && $('chips-filtro-tipo').children.length) return;
  assinaturaChips = _novaAssinatura;
  const cats = Array.isArray(categorias) ? categorias : [];
  const configuracoes = [
    { container: $('chips-filtro-tipo'), select: $('filtro-tipo'), opcoes: [
      { valor: 'todos', rotulo: 'Todos' }, { valor: 'entrada', rotulo: 'Entradas' },
      { valor: 'saida', rotulo: 'Saídas' } ] },
    { container: $('chips-filtro-conta'), select: $('filtro-conta'), opcoes: [
      { valor: '', rotulo: 'Todas' }, { valor: 'Digital', rotulo: 'Digital' },
      { valor: 'Físico', rotulo: 'Físico' } ] },
    { container: $('chips-filtro-categoria'), select: $('filtro-categoria'),
      opcoes: [{ valor: '', rotulo: 'Todas' }].concat(
        cats.map(c => ({ valor: String(c), rotulo: String(c) }))) }
  ];
  configuracoes.forEach(({ container, select, opcoes }) => {
    if (!container || !select) return;
    container.innerHTML = '';
    opcoes.forEach(({ valor, rotulo }) => {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'filtro-chip';
      botao.dataset.valor = valor;
      botao.textContent = rotulo;
      const ativo = String(select.value) === String(valor);
      botao.setAttribute('aria-pressed', ativo ? 'true' : 'false');
      if (ativo) botao.classList.add('ativo');
      botao.addEventListener('click', () => {
        select.value = valor;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
      container.appendChild(botao);
    });
  });
}
function ligarSwipeLancamentos() {
  const lista = document.getElementById('lista');
  if (!lista || lista.dataset.swipeLigado) return;
  lista.dataset.swipeLigado = '1';
  const LIMIAR = 64, CLAMP = 96;
  let ativo = null;
  lista.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    if (e.button !== undefined && e.button !== 0) return;
    const lanc = e.target.closest('.lanc[data-id]');
    if (!lanc || !lista.contains(lanc)) return;
    ativo = { lanc, conteudo: lanc.querySelector('.lanc-conteudo'), id: lanc.dataset.id,
      pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, horizontal: false };
  });
  lista.addEventListener('pointermove', (e) => {
    if (!ativo || e.pointerId !== ativo.pointerId) return;
    const mx = e.clientX - ativo.x0, my = e.clientY - ativo.y0;
    if (!ativo.horizontal) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      if (Math.abs(my) > Math.abs(mx)) { ativo = null; return; }
      ativo.horizontal = true;
      ativo.lanc.classList.add('deslizando');
      try { ativo.lanc.setPointerCapture(e.pointerId); } catch (err) {}
    }
    ativo.dx = Math.max(-CLAMP, Math.min(CLAMP, mx));
    ativo.conteudo.style.transform = 'translateX(' + ativo.dx + 'px)';
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  function soltar(e) {
    if (!ativo || e.pointerId !== ativo.pointerId) return;
    const a = ativo; ativo = null;
    a.lanc.classList.remove('deslizando');
    if (a.conteudo) a.conteudo.style.transform = '';
    if (!a.horizontal || !a.lanc.isConnected) return;
    if (a.dx >= LIMIAR) editarLancamento(a.id);
    else if (a.dx <= -LIMIAR) excluirLancamento(a.id);
  }
  lista.addEventListener('pointerup', soltar);
  lista.addEventListener('pointercancel', soltar);
}
function abrirNovoLancamento(preset = {}) {
  editandoId = null;
  tipoAtual = preset.tipo || localStorage.getItem('brownies_ultimo_tipo') || tipoAtual || 'entrada';
  const hoje = new Date();
  const dataHoje = [hoje.getFullYear(), String(hoje.getMonth() + 1).padStart(2, '0'),
    String(hoje.getDate()).padStart(2, '0')].join('-');
  const categoria = preset.categoria || '';
  const conta = preset.conta || localStorage.getItem('brownies_ultima_conta') || 'Físico';
  $('f-data').value = dataHoje;
  $('f-descricao').value = '';
  $('f-valor').value = '';
  $('f-categoria').value = categoria;
  $('f-conta').value = conta;
  $('modal-titulo').textContent = 'Novo lançamento';
  document.querySelectorAll('.tipo-btn[data-tipo]').forEach(btn =>
    btn.classList.toggle('ativo', btn.dataset.tipo === tipoAtual));
  document.querySelectorAll('[data-categoria]').forEach(chip =>
    chip.classList.toggle('ativo', chip.dataset.categoria === categoria));
  document.querySelectorAll('[data-conta]').forEach(chip =>
    chip.classList.toggle('ativo', chip.dataset.conta === conta));
  $('modal').showModal();
}
ligarSwipeLancamentos();

// ---- Fase 5+6: nível admin (fail-closed) + auditoria (GLM decidiu, DeepSeek gerou) ----
let nivelAtual = "membro"; // nunca persistir
function aplicarNivel() {
  const admin = nivelAtual === "admin";
  const btnAud = $("btn-auditoria"); if (btnAud) btnAud.hidden = !admin;
  const itemHist = document.querySelector('.acoes-lista button[data-acao="historico"]');
  if (itemHist) itemHist.hidden = !admin;
}
async function revalidarNivel() {
  try {
    const { data } = await db.auth.getSession();
    if (!data || !data.session || !navigator.onLine) { nivelAtual = "membro"; aplicarNivel(); return; }
    const { data: nivel, error } = await db.rpc("meu_nivel");
    nivelAtual = (!error && nivel === "admin") ? "admin" : "membro";
  } catch (e) { nivelAtual = "membro"; }
  aplicarNivel();
}
const AUD_PAGINA = 30;
const AUD_ACAO = { insert: "Inclusão", update: "Alteração", delete: "Exclusão" };
let auditoriaPagina = 0, auditoriaRegId = null, auditoriaCarregando = false;
function audFmt(v) {
  if (v === null || v === undefined) return "—";
  if (typeof v === "object") { try { return JSON.stringify(v); } catch (e) { return String(v); } }
  return String(v);
}
function renderAuditoria(r) {
  const item = document.createElement("div"); item.className = "auditoria-item";
  const head = document.createElement("div"); head.className = "auditoria-head";
  const quando = r.ts ? new Date(r.ts).toLocaleString("pt-BR") : "—";
  const reg = r.depois || r.antes || {};
  head.textContent = `${quando} — ${AUD_ACAO[r.acao] || r.acao || "—"}` +
    (reg.descricao ? ` · ${reg.descricao}` : "");
  item.appendChild(head);
  const meta = document.createElement("div"); meta.className = "auditoria-meta";
  meta.textContent = [r.usuario, r.via].filter(Boolean).join(" · ");
  item.appendChild(meta);
  const ul = document.createElement("ul"); ul.className = "auditoria-detalhe";
  const linhas = [];
  if (r.diff && typeof r.diff === "object" && Object.keys(r.diff).length) {
    for (const k of Object.keys(r.diff)) {
      const v = r.diff[k] || {};
      linhas.push(`${k}: ${audFmt(v.antes)} → ${audFmt(v.depois)}`);
    }
  } else if (reg && typeof reg === "object") {
    for (const k of ["data","tipo","descricao","categoria","conta","valor"])
      if (k in reg) linhas.push(`${k}: ${audFmt(reg[k])}`);
  }
  if (!linhas.length) linhas.push("Sem detalhes.");
  for (const t of linhas) { const li = document.createElement("li"); li.textContent = t; ul.appendChild(li); }
  item.appendChild(ul);
  return item;
}
async function carregarAuditoria(reset) {
  if (auditoriaCarregando) return;
  auditoriaCarregando = true;
  const lista = $("auditoria-lista"), mais = $("btn-auditoria-mais");
  try {
    if (reset) auditoriaPagina = 0;
    const from = auditoriaPagina * AUD_PAGINA;
    let q = db.from("auditoria")
      .select("id,ts,usuario,via,tabela,acao,reg_id,antes,depois,diff")
      .eq("tabela", "vendas_brownies");
    if (auditoriaRegId) q = q.eq("reg_id", auditoriaRegId);
    const { data, error } = await q.order("ts", { ascending: false })
      .range(from, from + AUD_PAGINA - 1);
    if (error) throw error;
    const rows = data || [];
    if (reset) lista.replaceChildren();
    if (!rows.length && auditoriaPagina === 0) {
      const vazio = document.createElement("p");
      vazio.className = "auditoria-vazio"; vazio.textContent = "Sem registros.";
      lista.appendChild(vazio);
    }
    for (const r of rows) lista.appendChild(renderAuditoria(r));
    auditoriaPagina += 1;
    mais.hidden = rows.length < AUD_PAGINA;
  } catch (e) {
    if (auditoriaPagina === 0) {
      lista.replaceChildren();
      const err = document.createElement("p");
      err.className = "auditoria-erro"; err.textContent = "Erro ao carregar auditoria.";
      lista.appendChild(err);
    }
    mais.hidden = true;
  } finally { auditoriaCarregando = false; }
}
async function abrirAuditoria(regId) {
  if (nivelAtual !== "admin") return;
  auditoriaPagina = 0;
  auditoriaRegId = regId ? String(regId) : null;
  $("auditoria-titulo").textContent = regId ? "Histórico do lançamento" : "Auditoria";
  $("auditoria-lista").replaceChildren();
  $("btn-auditoria-mais").hidden = true;
  $("modal-auditoria").showModal();
  await carregarAuditoria(true);
}
$("btn-auditoria").addEventListener("click", () => abrirAuditoria());
$("btn-auditoria-mais").addEventListener("click", () => carregarAuditoria(false));
$("btn-auditoria-fechar").addEventListener("click", () => $("modal-auditoria").close());
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") revalidarNivel();
});

db.auth.getSession().then(({ data }) => {
  if (data.session) mostrarApp(data.session.user && data.session.user.email);
  else mostrarLogin();
});
