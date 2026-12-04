"use strict";
/* Interface do Atacamix Estoque.
   Depende de js/api.js, que define ErroApi e api() (back-end simulado no navegador). */
const $ = id => document.getElementById(id);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const brl = n => Number(n).toLocaleString("pt-BR", {style:"currency", currency:"BRL"});
const dados = {c: [], p: [], h: []};   // última cópia dos dados vindos da API
let destaque = null;                    // linha recém-criada: {tabela, id}

/* ================= Movimento reduzido (WCAG 2.3.3) =================
   Respeita a preferência do sistema e oferece uma chave na tela.
   Sem animação, a informação continua no texto e nos ícones. */
(function () {
  const mq = matchMedia("(prefers-reduced-motion: reduce)"), cb = $("reduzir");
  let salvo = null;
  try { salvo = localStorage.getItem("reduzirMovimento"); } catch {}
  function aplicar() {
    const reduzir = mq.matches || salvo === "1";
    document.documentElement.dataset.movimento = reduzir ? "reduzido" : "normal";
    cb.checked = reduzir;
    cb.disabled = mq.matches;
    cb.title = mq.matches ? "Definido pelas configurações do seu sistema." : "";
  }
})();

/* ================= Avisos (feedback de resultado) =================
   Sucesso: discreto e some sozinho. Falha: fica na tela, explica o problema e oferece o que fazer. */
let timerOk;
function limparAvisos() {
  clearTimeout(timerOk);
  for (const id of ["status", "alerta"]) { $(id).replaceChildren(); }
  $("status").className = "";
}
function avisoOk(txt, atencao) {
  limparAvisos();
  const s = $("status");
  s.className = atencao ? "warn" : "ok";
  s.innerHTML = `<span class="ic" aria-hidden="true">${atencao ? "⚠" : "✓"}</span><span class="tx"></span>`;
  s.querySelector(".tx").textContent = txt;
  timerOk = setTimeout(() => { s.replaceChildren(); s.className = ""; }, atencao ? 10000 : 6000);
}
function avisoAndamento(txt) {          // aviso curto de andamento (ex.: consultando status)
  limparAvisos();
  const s = $("status");
  s.className = "ok";
  s.innerHTML = '<span class="ic" aria-hidden="true">…</span><span class="tx"></span>';
  s.querySelector(".tx").textContent = txt;
}
function avisoFalha(txt, acao) {
  limparAvisos();
  const a = $("alerta");
  a.innerHTML = '<span class="ic" aria-hidden="true">!</span><span class="tx"></span><span class="acoes-aviso"></span>';
  a.querySelector(".tx").textContent = txt;
  const box = a.querySelector(".acoes-aviso");
  if (acao) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = acao.rotulo; b.addEventListener("click", acao.fn);
    box.append(b);
  }
  const f = document.createElement("button");
  f.type = "button"; f.className = "sec"; f.textContent = "Fechar"; f.addEventListener("click", limparAvisos);
  box.append(f);
}

function tratarErro(e, oQue, orientacao = "") {
  if (e.tipo === "desconhecido") {
    avisoFalha(`Não foi possível confirmar ${oQue}. Consulte o status antes de tentar novamente, para não repetir a operação.`,
            {rotulo: "Consultar status", fn: consultarStatus});
  } else {
    avisoFalha(`${e.message} ${orientacao}`.trim());
  }
}

async function consultarStatus() {
  avisoAndamento("Consultando o status…");
  if (await carregar()) avisoOk("Dados atualizados. Confira as tabelas para ver se a operação foi registrada antes de tentar novamente.");
  else avisoFalha("Não foi possível consultar o status agora. Verifique se o navegador permite salvar dados do site (localStorage).",
          {rotulo: "Consultar status", fn: consultarStatus});
}

/* ================= Renderização ================= */
const opts = (l, vazio, f) => l.length
        ? '<option value="">Selecione…</option>' + l.map(x => `<option value="${esc(x.id)}">${f(x)}</option>`).join("")
        : `<option value="">${vazio}</option>`;

function preencherSelect(id, html) {      // mantém a escolha atual, se ela ainda existir
  const sel = $(id), antes = sel.value;
  sel.innerHTML = html;
  if ([...sel.options].some(o => o.value === antes)) sel.value = antes;
}

function render() {
  const {c, p, h} = dados;
  const baixo = x => x.estoque <= x.estoqueMinimo;
  const novo = (tabela, x) => destaque && destaque.tabela === tabela && destaque.id === x.id;
  preencherSelect("cats", opts(c, "Nenhuma categoria cadastrada", x => esc(x.nome)));
  preencherSelect("prods", opts(p, "Nenhum produto cadastrado", x => `${esc(x.nome)} (estoque: ${esc(x.estoque)})`));
  const valor = p.reduce((t, x) => t + x.preco * x.estoque, 0);
  $("k-prod").textContent = p.length; $("k-cat").textContent = c.length;
  $("k-baixo").textContent = p.filter(baixo).length; $("k-valor").textContent = brl(valor);

  const situacao = x => x.estoque <= 0 ? '<span class="tag t-zero">Sem estoque</span>'
          : baixo(x) ? '<span class="tag t-baixo">Estoque baixo</span>' : '<span class="tag t-ok">Normal</span>';
  const q = $("busca").value.trim().toLowerCase();
  const lista = p.filter(x => !q || `${x.nome} ${x.categoria?.nome ?? ""}`.toLowerCase().includes(q));
  $("tp").innerHTML = lista.map(x => `<tr${novo("tp", x) ? ' class="novo"' : ""}>
    <td>${esc(x.id)}</td><td>${esc(x.nome)}</td><td>${esc(x.categoria?.nome ?? "-")}</td>
    <td class="num">${brl(x.preco)}</td><td>${esc(x.estoque)} ${situacao(x)}</td><td>${esc(x.estoqueMinimo)}</td>
    <td class="acoes-linha"><button type="button" class="sec" data-editar="${esc(x.id)}" aria-label="Editar produto ${esc(x.nome)}">Editar</button><button data-remover="produto" data-id="${esc(x.id)}" data-nome="${esc(x.nome)}" aria-label="Remover produto ${esc(x.nome)}">Remover</button></td></tr>`).join("")
          || `<tr><td colspan="7">${q ? "Nenhum produto encontrado para essa busca." : "Nenhum produto cadastrado. Use a aba Cadastros."}</td></tr>`;

  $("tc").innerHTML = c.map(x => `<tr${novo("tc", x) ? ' class="novo"' : ""}><td>${esc(x.id)}</td><td>${esc(x.nome)}</td>
    <td><button data-remover="categoria" data-id="${esc(x.id)}" data-nome="${esc(x.nome)}" aria-label="Remover categoria ${esc(x.nome)}">Remover</button></td></tr>`).join("")
          || '<tr><td colspan="3">Nenhuma categoria cadastrada. Use o formulário “Nova categoria”.</td></tr>';

  /* Histórico geral (vem de /api/historico): cadastros, movimentações e remoções.
     Itens removidos continuam aqui (soft delete), marcados como REMOVIDO. */
  const ft = $("h-tipo").value, fq = $("h-busca").value.trim().toLowerCase();
  historicoAtual = h.filter(x => (!ft || x.tipo === ft) && (!fq || `${x.nome} ${x.detalhe ?? ""}`.toLowerCase().includes(fq)));
  const conta = g => historicoAtual.filter(x => EVENTOS[x.tipo]?.grupo === g).length;
  $("h-resumo").innerHTML = `<span><b>${historicoAtual.length}</b> eventos</span><span><b>${conta("cad")}</b> cadastros</span><span><b>${conta("mov")}</b> movimentações</span><span><b>${conta("rem")}</b> remoções</span>`;
  $("tm").innerHTML = historicoAtual.map(x => {
    const ev = EVENTOS[x.tipo] ?? {rotulo: x.tipo, classe: "cad", grupo: ""};
    const marca = x.removido && ev.grupo !== "rem" ? ' <span class="tag t-zero tag-item">REMOVIDO</span>' : "";
    return `<tr><td>${new Date(x.data).toLocaleString("pt-BR", {dateStyle: "short", timeStyle: "short"})}</td>
    <td><span class="tag ${ev.classe}">${esc(ev.rotulo)}</span></td>
    <td>${esc(x.nome)}${marca}</td><td>${esc(detalheDe(x))}</td></tr>`;
  }).join("")
          || `<tr><td colspan="4">${h.length ? "Nenhum evento com esses filtros." : "Nenhum evento registrado ainda. Cadastre uma categoria ou um produto, ou registre uma movimentação."}</td></tr>`;

  if (destaque) {   // a marcação some depois de alguns segundos (sem depender de animação)
    destaque = null;
    setTimeout(() => document.querySelectorAll("tr.novo").forEach(r => r.classList.remove("novo")), 3000);
  }
  atualizarMov();
}

// Devolve true/false (os dados agora vêm de js/api.js, salvos no navegador); quem chamou decide a mensagem.
async function carregar() {
  try {
    const [c, p, h] = await Promise.all([api("/api/categorias"), api("/api/produtos"), api("/api/historico")]);
    Object.assign(dados, {c, p, h});
    render();
    return true;
  } catch { return false; }
}

async function iniciar() {
  if (await carregar()) { limparAvisos(); return; }
  for (const [id, n] of [["tp", 7], ["tc", 3], ["tm", 4]]) $(id).innerHTML = `<tr><td colspan="${n}">Dados indisponíveis.</td></tr>`;
  avisoFalha("Não foi possível carregar os dados. Verifique se o navegador permite salvar dados do site (localStorage).", {rotulo: "Tentar novamente", fn: iniciar});
}

/* ================= Validação de campos =================
   Regras: não acusa erro enquanto a pessoa ainda digita; verifica ao sair do campo (e ao enviar);
   depois do erro, atualiza a mensagem a cada correção. O servidor valida tudo de novo. */
const regras = {
  "cat-nome": c => c.value.trim() ? "" : 'Informe o nome da categoria, por exemplo "Eletrônicos".',
  "prod-nome": c => c.value.trim() ? "" : 'Informe o nome do produto, por exemplo "Teclado USB".',
  "prod-preco": c => {
    if (c.value === "") return "Informe o preço em reais, por exemplo 49,90.";
    return c.valueAsNumber > 0 ? "" : "O preço deve ser maior que zero.";
  },
  "prod-min": c => {
    if (c.value === "") return "Informe o estoque mínimo. Use 0 se não houver mínimo.";
    if (!Number.isInteger(c.valueAsNumber)) return "Use um número inteiro, sem casas decimais.";
    return c.valueAsNumber < 0 ? "O estoque mínimo não pode ser negativo." : "";
  },
  "cats": c => c.value ? "" : (dados.c.length ? "Selecione a categoria do produto." : "Cadastre uma categoria antes de criar o produto."),
  "prods": c => c.value ? "" : (dados.p.length ? "Selecione o produto a movimentar." : "Cadastre um produto antes de movimentar o estoque."),
  "mov-qtd": c => {
    if (c.value === "") return "Informe a quantidade (número inteiro, 1 ou mais).";
    const n = c.valueAsNumber;
    if (!Number.isInteger(n)) return "Use um número inteiro, sem casas decimais.";
    if (n <= 0) return "A quantidade deve ser maior que zero.";
    if ($("mov-tipo").value === "saida") {
      const p = produtoSelecionado();
      if (p && n > p.estoque) return p.estoque === 0
              ? `"${p.nome}" está sem estoque. Registre uma entrada antes de uma saída.`
              : `Há apenas ${p.estoque} em estoque. Informe ${p.estoque} ou menos.`;
    }
    return "";
  }
};

const produtoSelecionado = () => dados.p.find(x => String(x.id) === $("prods").value);
const ajudaDe = campo => $(campo.id + "-ajuda");

function marcar(campo, msg) {
  const h = ajudaDe(campo), tinhaErro = campo.getAttribute("aria-invalid") === "true";
  if (msg) {
    campo.setAttribute("aria-invalid", "true");
    h.className = "ajuda erro"; h.textContent = msg;
  } else {
    campo.removeAttribute("aria-invalid");
    if (tinhaErro) { h.className = "ajuda certo"; h.textContent = "✓ Preenchimento válido."; }
    else { h.className = "ajuda"; h.textContent = h.dataset.dica || ""; }
  }
  return !msg;
}
const validarCampo = campo => marcar(campo, regras[campo.id](campo));

function limparValidacao(f) {
  f.querySelectorAll("[data-valida]").forEach(c => {
    c.removeAttribute("aria-invalid"); delete c.dataset.tocado;
    const h = ajudaDe(c); h.className = "ajuda"; h.textContent = h.dataset.dica || "";
  });
}

document.querySelectorAll("[data-valida]").forEach(c => {
  c.addEventListener(c.tagName === "SELECT" ? "change" : "input", () => {
    c.dataset.tocado = "1";
    if (c.getAttribute("aria-invalid") === "true") validarCampo(c);   // atualiza após a correção
  });
  c.addEventListener("blur", () => { if (c.dataset.tocado) validarCampo(c); });  // só depois de a pessoa mexer no campo
});

/* ================= Modo da movimentação (entrada/saída) =================
   O tipo muda o texto do botão, a regra da quantidade e a dica de estoque. */
const rotuloMov = () => $("mov-tipo").value === "saida" ? "Registrar saída" : "Registrar entrada";
const andamentoMov = () => $("mov-tipo").value === "saida" ? "Registrando saída…" : "Registrando entrada…";

function atualizarMov() {
  if (!$("mov").hasAttribute("aria-busy")) $("mov-btn").textContent = rotuloMov();
  const p = produtoSelecionado(), h = $("prods-ajuda");
  h.dataset.dica = p ? `Estoque atual: ${p.estoque} · mínimo: ${p.estoqueMinimo}` : "";
  if (!h.classList.contains("erro") && !h.classList.contains("certo")) h.textContent = h.dataset.dica;
  const q = $("mov-qtd");
  if (q.dataset.tocado && q.value !== "") validarCampo(q);
}
$("mov-tipo").addEventListener("change", atualizarMov);
$("prods").addEventListener("change", atualizarMov);

/* ================= Formulários: reconhecimento -> andamento -> resultado ================= */
function form(id, cfg) {
  const f = $(id), b = f.querySelector('button[type="submit"]');
  let ocupado = false;
  f.addEventListener("submit", async e => {
    e.preventDefault();
    if (ocupado) return;               // evita envio duplicado sem tirar o foco do botão
    limparAvisos();

    const campos = [...f.querySelectorAll("[data-valida]")];
    const invalidos = campos.filter(c => { c.dataset.tocado = "1"; return !validarCampo(c); });
    if (invalidos.length) {
      invalidos[0].focus();
      avisoFalha(invalidos.length === 1 ? "Corrija o campo destacado para continuar."
              : `Corrija os ${invalidos.length} campos destacados para continuar.`);
      return;
    }

    const d = Object.fromEntries(new FormData(f));
    ocupado = true; f.setAttribute("aria-busy", "true"); b.setAttribute("aria-disabled", "true");
    b.innerHTML = '<span class="spin" aria-hidden="true"></span>';     // reconhecimento imediato, sem atraso artificial
    b.append(cfg.andamento());
    try {
      const res = await cfg.enviar(d);
      destaque = {tabela: cfg.tabela, id: res?.id};
      const manter = (cfg.manter || []).map(n => [n, f.elements[n].value]);
      f.reset(); limparValidacao(f);
      manter.forEach(([n, v]) => f.elements[n].value = v);             // mantém o modo (ex.: entrada/saída) para repetir a ação
      const atualizou = await carregar();
      if (!atualizou) avisoFalha("A operação foi registrada, mas não foi possível atualizar as tabelas.", {rotulo: "Atualizar", fn: consultarStatus});
      else { const r = cfg.sucesso(d); avisoOk(r.txt, r.atencao); }
      $(cfg.foco).focus();                                              // pronto para um novo ciclo
    } catch (err) {
      tratarErro(err, cfg.oQue, cfg.orientacao);
    } finally {
      ocupado = false; f.removeAttribute("aria-busy"); b.removeAttribute("aria-disabled");
      b.textContent = cfg.rotulo();
    }
  });
}

form("cat", {
  tabela: "tc", foco: "cat-nome", oQue: "o cadastro da categoria", orientacao: "Corrija os dados e tente novamente.",
  rotulo: () => "Cadastrar categoria", andamento: () => "Cadastrando categoria…",
  enviar: d => api("/api/categorias", "POST", {nome: d.nome.trim()}),
  sucesso: d => ({txt: `Categoria "${d.nome.trim()}" cadastrada.`})
});

form("prod", {
  tabela: "tp", foco: "prod-nome", oQue: "o cadastro do produto", orientacao: "Corrija os dados e tente novamente.",
  rotulo: () => "Cadastrar produto", andamento: () => "Cadastrando produto…",
  enviar: d => api("/api/produtos", "POST", {nome: d.nome.trim(), preco: +d.preco, estoqueMinimo: +d.estoqueMinimo, categoriaId: +d.categoriaId}),
  sucesso: d => ({txt: `Produto "${d.nome.trim()}" cadastrado.`})
});

form("mov", {
  tabela: "tp", foco: "prods", oQue: "a movimentação", orientacao: "Revise os dados e tente novamente.", manter: ["tipo"],
  rotulo: rotuloMov, andamento: andamentoMov,
  enviar: d => api(`/api/movimentacoes/${d.tipo}`, "POST", {produtoId: +d.produtoId, quantidade: +d.quantidade}),
  sucesso: d => {
    const p = dados.p.find(x => x.id === +d.produtoId), q = +d.quantidade;
    let txt = `${d.tipo === "entrada" ? "Entrada" : "Saída"} de ${q} ${q === 1 ? "unidade" : "unidades"} registrada${p ? ` em "${p.nome}"` : ""}.`;
    if (!p) return {txt};
    txt += ` Estoque atual: ${p.estoque}.`;
    const baixo = p.estoque <= p.estoqueMinimo;
    if (baixo) txt += ` Atenção: estoque no mínimo ou abaixo dele (mínimo: ${p.estoqueMinimo}).`;
    return {txt, atencao: baixo};
  }
});

/* ================= Remoção: confirmação -> andamento -> resultado ================= */
// Cancelar, ESC e clique fora fecham sem remover. O foco inicial fica em "Cancelar" (ação segura).
function confirmar({titulo, texto, observacao, rotulo}) {
  return new Promise(resolve => {
    const dlg = $("dlg");
    $("dlgTitulo").textContent = titulo;
    $("dlgTexto").textContent = texto;
    $("dlgAviso").textContent = observacao;
    $("dlgOk").textContent = rotulo;
    dlg.returnValue = "";
    dlg.addEventListener("close", () => resolve(dlg.returnValue === "ok"), {once: true});
    dlg.showModal();
  });
}
$("dlg").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.close("cancelar"); });

const TIPOS = {
  produto: {
    rota: "produtos", artigo: "o produto", feito: n => `Produto "${n}" removido. Ele continua no Histórico, marcado como REMOVIDO.`, titulo: "h-tp",
    aviso: "O produto sai das listas e não aceita novas movimentações, mas as movimentações já feitas continuam no Histórico, marcadas como REMOVIDO."
  },
  categoria: {
    rota: "categorias", artigo: "a categoria", feito: n => `Categoria "${n}" removida. Ela continua no Histórico, marcada como REMOVIDA.`, titulo: "h-tc",
    aviso: "A categoria sai das listas, mas continua no Histórico, marcada como REMOVIDA. Categorias que ainda têm produtos não podem ser removidas: remova os produtos antes."
  }
};

async function remover(tipo, id, nome, botao) {
  const cfg = TIPOS[tipo];
  if (botao.getAttribute("aria-disabled") === "true") return;
  const ok = await confirmar({
    titulo: `Remover ${tipo}?`,
    texto: `Você está prestes a remover ${cfg.artigo} "${nome}".`,
    observacao: cfg.aviso,
    rotulo: "Remover"
  });
  if (!ok) return;
  limparAvisos();
  botao.setAttribute("aria-disabled", "true");
  botao.textContent = "Removendo…";
  try {
    await api(`/api/${cfg.rota}/${id}`, "DELETE");
    const atualizou = await carregar();
    if (atualizou) avisoOk(cfg.feito(nome));
    else avisoFalha(`${cfg.feito(nome)} Não foi possível atualizar as tabelas.`, {rotulo: "Atualizar", fn: consultarStatus});
    $(cfg.titulo).focus();             // o botão sumiu da tela: leva o foco para o título da lista
  } catch (e) {
    botao.removeAttribute("aria-disabled");
    botao.textContent = "Remover";
    tratarErro(e, `a remoção d${cfg.artigo.slice(1)} "${nome}"`, "Nada foi removido.");
  }
}

// Um único ouvinte para todos os botões "Remover" das tabelas.
document.addEventListener("click", e => {
  const b = e.target.closest("[data-remover]");
  if (b) remover(b.dataset.remover, b.dataset.id, b.dataset.nome, b);
});

/* ================= Abas, filtros e exportação ================= */
// Tipos de evento do Histórico (iguais ao enum EventoHistorico.Tipo do servidor).
const EVENTOS = {
  CATEGORIA_CADASTRADA: {rotulo: "Categoria cadastrada", classe: "cad", grupo: "cad"},
  PRODUTO_CADASTRADO:   {rotulo: "Produto cadastrado",   classe: "cad", grupo: "cad"},
  ENTRADA:              {rotulo: "Entrada",              classe: "ent", grupo: "mov"},
  SAIDA:                {rotulo: "Saída",                classe: "sai", grupo: "mov"},
  PRODUTO_REMOVIDO:     {rotulo: "Produto removido",     classe: "t-zero", grupo: "rem"},
  CATEGORIA_REMOVIDA:   {rotulo: "Categoria removida",   classe: "t-zero", grupo: "rem"}
};
const detalheDe = x => x.quantidade != null
        ? `${x.tipo === "ENTRADA" ? "+" : "−"}${x.quantidade} ${x.quantidade === 1 ? "unidade" : "unidades"}${x.detalhe ? " · " + x.detalhe : ""}`
        : (x.detalhe ?? "");
let historicoAtual = [];
const abas = [...document.querySelectorAll('[role="tab"]')], nomes = abas.map(t => t.dataset.aba);
function irPara(nome) {
  abas.forEach(t => {
    const ativa = t.dataset.aba === nome;
    t.setAttribute("aria-selected", ativa); t.tabIndex = ativa ? 0 : -1;
    $("aba-" + t.dataset.aba).hidden = !ativa;
  });
  try { history.replaceState(null, "", "#" + nome); } catch {}   // some previews block this; the tabs still work
}
abas.forEach((t, i) => {
  t.addEventListener("click", () => irPara(t.dataset.aba));
  t.addEventListener("keydown", e => {                       // setas trocam de aba
    const d = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (!d) return;
    const prox = abas[(i + d + abas.length) % abas.length]; prox.focus(); irPara(prox.dataset.aba);
  });
});
irPara(nomes.includes(location.hash.slice(1)) ? location.hash.slice(1) : "estoque");

["busca", "h-tipo", "h-busca"].forEach(id => $(id).addEventListener("input", render));

$("h-csv").addEventListener("click", () => {
  const linhas = [["Data", "Evento", "Item", "Situação do item", "Quantidade", "Detalhes"], ...historicoAtual.map(x =>
          [new Date(x.data).toLocaleString("pt-BR"), EVENTOS[x.tipo]?.rotulo ?? x.tipo, x.nome,
           x.removido ? "REMOVIDO" : "Ativo", x.quantidade ?? "", x.detalhe ?? ""])];
  const csv = "\ufeff" + linhas.map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], {type: "text/csv;charset=utf-8"}));
  a.download = "historico-sistema.csv"; a.click(); URL.revokeObjectURL(a.href);
});

/* ================= Limpar histórico ================= */
$("h-limpar").addEventListener("click", async () => {
  if (!dados.h.length) { avisoOk("O histórico já está vazio."); return; }
  const ok = await confirmar({
    titulo: "Limpar histórico?",
    texto: `Serão apagados ${dados.h.length} ${dados.h.length === 1 ? "evento" : "eventos"} do histórico.`,
    observacao: "Produtos, categorias ativas e o estoque atual não mudam. Itens já removidos e as movimentações antigas serão apagados de vez. Esta ação não pode ser desfeita.",
    rotulo: "Limpar histórico"
  });
  if (!ok) return;
  limparAvisos();
  try {
    await api("/api/historico", "DELETE");
    if (await carregar()) avisoOk("Histórico limpo.");
    else avisoFalha("Histórico limpo, mas não foi possível atualizar as tabelas.", {rotulo: "Atualizar", fn: consultarStatus});
    $("h-tipo").focus();
  } catch (e) {
    tratarErro(e, "a limpeza do histórico", "Nada foi apagado.");
  }
});

/* ================= Edição de produto ================= */
let editandoId = null;
const erroEd = msg => { $("ed-erro").textContent = msg; $("ed-erro").className = msg ? "ajuda erro" : "ajuda"; };

document.addEventListener("click", e => {
  const b = e.target.closest("[data-editar]"); if (!b) return;
  const x = dados.p.find(y => String(y.id) === b.dataset.editar); if (!x) return;
  editandoId = x.id;
  $("ed-nome").value = x.nome; $("ed-preco").value = x.preco; $("ed-min").value = x.estoqueMinimo;
  $("ed-cat").innerHTML = dados.c.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join("");
  $("ed-cat").value = x.categoria?.id ?? "";
  erroEd(""); $("dlgEd").showModal();
});
$("ed-cancelar").addEventListener("click", () => $("dlgEd").close());
$("dlgEd").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.close(); });

$("edForm").addEventListener("submit", async e => {
  e.preventDefault();
  const nome = $("ed-nome").value.trim(), preco = $("ed-preco").valueAsNumber, min = $("ed-min").valueAsNumber, cat = $("ed-cat").value;
  const msg = !nome ? "Informe o nome do produto."
          : !(preco > 0) ? "O preço deve ser maior que zero."
                  : !Number.isInteger(min) || min < 0 ? "O estoque mínimo deve ser um número inteiro, 0 ou mais."
                          : !cat ? "Selecione a categoria." : "";
  if (msg) return erroEd(msg);
  const b = $("ed-salvar"); if (b.getAttribute("aria-disabled") === "true") return;
  erroEd(""); b.setAttribute("aria-disabled", "true"); b.textContent = "Salvando…";
  try {
    await api(`/api/produtos/${editandoId}`, "PUT", {nome, preco, estoqueMinimo: min, categoriaId: +cat});
    $("dlgEd").close();
    destaque = {tabela: "tp", id: editandoId};
    if (await carregar()) avisoOk(`Produto "${nome}" atualizado.`);
    else avisoFalha("Produto atualizado, mas não foi possível recarregar as tabelas.", {rotulo: "Atualizar", fn: consultarStatus});
  } catch (err) {
    erroEd(err.tipo === "desconhecido" ? "Não foi possível confirmar a alteração. Feche e confira a tabela antes de tentar de novo." : err.message);
  } finally { b.removeAttribute("aria-disabled"); b.textContent = "Salvar alterações"; }
});

iniciar();
