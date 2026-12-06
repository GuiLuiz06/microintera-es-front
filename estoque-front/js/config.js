"use strict";
/* Preferências de uso e acessibilidade (por navegador).
   Aplica os ajustes como atributos no <html> assim que o script carrega, antes de a tela ser desenhada,
   para evitar "piscar" entre claro e escuro. Fica salvo em localStorage ("atacamix-config:v1"). */
const Config = (() => {
  const CHAVE = "atacamix-config:v1";
  const PADRAO = {tema: "auto", fonte: 100, contraste: false, leitura: false, movimento: false,
                  densidade: "padrao", aba: "inicio", avisos: "padrao"};
  const OPCOES = {
    tema: ["auto", "claro", "escuro"], fonte: [90, 100, 115, 130],
    densidade: ["compacta", "padrao", "confortavel"],
    aba: ["inicio", "estoque", "cadastros", "historico"], avisos: ["padrao", "longo", "manual"]
  };
  const mqEscuro = matchMedia("(prefers-color-scheme: dark)");
  const mqMov = matchMedia("(prefers-reduced-motion: reduce)");

  function limpar(s) {                       // aceita só valores conhecidos; o resto volta ao padrão
    const o = {...PADRAO};
    for (const k of Object.keys(OPCOES)) {
      const v = k === "fonte" ? Number(s[k]) : s[k];
      if (OPCOES[k].includes(v)) o[k] = v;
    }
    for (const k of ["contraste", "leitura", "movimento"]) o[k] = !!s[k];
    return o;
  }
  let cfg = {...PADRAO};
  try { const s = JSON.parse(localStorage.getItem(CHAVE)); if (s && typeof s === "object") cfg = limpar(s); } catch { /* usa o padrão */ }

  function aplicar() {
    const r = document.documentElement;
    r.dataset.visual = cfg.tema === "escuro" || (cfg.tema === "auto" && mqEscuro.matches) ? "escuro" : "claro";
    r.style.setProperty("--escala", cfg.fonte / 100);
    r.dataset.contraste = cfg.contraste ? "alto" : "normal";
    r.dataset.leitura = cfg.leitura ? "facil" : "normal";
    r.dataset.densidade = cfg.densidade;
    r.dataset.movimento = cfg.movimento || mqMov.matches ? "reduzido" : "normal";
  }
  const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(cfg)); } catch { /* vale só nesta visita */ } };
  mqEscuro.addEventListener("change", aplicar);
  mqMov.addEventListener("change", aplicar);
  aplicar();

  return {
    get: () => ({...cfg}),
    set(parcial) { cfg = limpar({...cfg, ...parcial}); salvar(); aplicar(); },
    reset() { cfg = {...PADRAO}; salvar(); aplicar(); },
    sistemaReduzMovimento: () => mqMov.matches
  };
})();
