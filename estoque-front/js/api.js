"use strict";
/* ============================================================================
   Back-end simulado no navegador (substitui Spring Boot + Hibernate + SQLite).

   - Os dados ficam no localStorage (chave "atacamix-estoque:v1").
   - api(url, metodo, corpo) tem a mesma assinatura usada pela interface e
     expõe as mesmas rotas da API Java: /api/categorias, /api/produtos,
     /api/movimentacoes/entrada|saida e /api/historico.
   - As regras de negócio são as dos Services originais:
       * nome obrigatório; preço > 0; estoque mínimo >= 0;
       * produto precisa de categoria ativa;
       * quantidade > 0; saída não pode passar do saldo;
       * remoção LÓGICA (soft delete): o item continua guardado, marcado como
         removido, e segue aparecendo no Histórico;
       * categoria com produtos ativos não pode ser removida.
   - Cada operação é "transacional": só grava se todas as regras passarem.
   ========================================================================== */

/* tipo "falha"       -> regra/validação recusou: nada foi alterado (equivale a 4xx)
   tipo "desconhecido" -> erro inesperado (ex.: armazenamento indisponível)   */
class ErroApi extends Error {
  constructor(msg, tipo = "falha") { super(msg); this.tipo = tipo; }
}

const Banco = (() => {
  const CHAVE = "atacamix-estoque:v1";
  let memoria = null; // usado só se o localStorage estiver bloqueado (dados duram até fechar a aba)

  const vazio = () => ({
    categorias: [], produtos: [], movimentacoes: [],
    seq: {categoria: 0, produto: 0, movimentacao: 0}
  });

  const valido = d => d && Array.isArray(d.categorias) && Array.isArray(d.produtos)
    && Array.isArray(d.movimentacoes) && d.seq && typeof d.seq === "object";

  function ler() {
    try {
      const bruto = localStorage.getItem(CHAVE);
      if (bruto) {
        const d = JSON.parse(bruto);
        if (valido(d)) return d;
      }
      return memoria ? structuredClone(memoria) : vazio();
    } catch {
      return memoria ? structuredClone(memoria) : vazio();
    }
  }

  function gravar(d) {
    memoria = structuredClone(d);
    try { localStorage.setItem(CHAVE, JSON.stringify(d)); } catch { /* segue só em memória */ }
  }

  /* Lê uma cópia fresca, aplica a regra e só grava se não lançar erro. */
  function transacao(fn) {
    const d = ler();
    const resultado = fn(d);
    gravar(d);
    return resultado;
  }

  return {ler, transacao};
})();

/* ---------------------------------------------------------------- helpers */
const agora = () => new Date().toISOString();
const emOrdemDeNome = (a, b) => a.nome.localeCompare(b.nome, "pt-BR", {sensitivity: "base"});
const falha = msg => new ErroApi(msg, "falha");

/* "Serialização": formato do JSON que a API Java devolvia. */
const catJson = c => ({
  id: c.id, nome: c.nome, criadoEm: c.criadoEm, removidoEm: c.removidoEm ?? null, removido: !!c.removidoEm
});
const prodJson = (d, p) => {
  const c = d.categorias.find(x => x.id === p.categoriaId);
  return {
    id: p.id, nome: p.nome, preco: p.preco, estoque: p.estoque, estoqueMinimo: p.estoqueMinimo,
    criadoEm: p.criadoEm, removidoEm: p.removidoEm ?? null, removido: !!p.removidoEm,
    categoria: c ? catJson(c) : null
  };
};
const movJson = (d, m) => ({
  id: m.id, produto: prodJson(d, d.produtos.find(p => p.id === m.produtoId)),
  tipo: m.tipo, quantidade: m.quantidade, data: m.data
});

/* ---------------------------------------------------------------- serviços */
const CategoriaService = {
  cadastrar(d, nome) {
    if (typeof nome !== "string" || !nome.trim()) throw falha("O nome da categoria é obrigatório.");
    const c = {id: ++d.seq.categoria, nome: nome.trim(), criadoEm: agora(), removidoEm: null};
    d.categorias.push(c);
    return catJson(c);
  },
  listar: d => d.categorias.filter(c => !c.removidoEm).sort(emOrdemDeNome).map(catJson),
  buscar(d, id) { // removida conta como inexistente
    const c = d.categorias.find(x => x.id === id && !x.removidoEm);
    if (!c) throw falha("Categoria não encontrada.");
    return c;
  },
  atualizar(d, id, nome) {
    if (typeof nome !== "string" || !nome.trim()) throw falha("O nome da categoria é obrigatório.");
    const c = this.buscar(d, id);
    c.nome = nome.trim();
    return catJson(c);
  },
  remover(d, id) {
    const c = this.buscar(d, id);
    if (d.produtos.some(p => p.categoriaId === c.id && !p.removidoEm)) {
      throw falha("Não é possível remover uma categoria que possui produtos. Remova os produtos primeiro.");
    }
    c.removidoEm = agora(); // soft delete
  }
};

const ProdutoService = {
  validar(nome, preco, estoqueMinimo) {
    if (typeof nome !== "string" || !nome.trim()) throw falha("O nome do produto é obrigatório.");
    if (!Number.isFinite(preco) || preco <= 0) throw falha("O preço deve ser maior que zero.");
    if (!Number.isInteger(estoqueMinimo) || estoqueMinimo < 0) throw falha("O estoque mínimo não pode ser negativo.");
  },
  cadastrar(d, {nome, preco, estoqueMinimo, categoriaId}) {
    this.validar(nome, preco, estoqueMinimo);
    const c = CategoriaService.buscar(d, categoriaId);
    const p = {
      id: ++d.seq.produto, nome: nome.trim(), preco, estoque: 0, estoqueMinimo,
      categoriaId: c.id, criadoEm: agora(), removidoEm: null
    };
    d.produtos.push(p);
    return prodJson(d, p);
  },
  atualizar(d, id, {nome, preco, estoqueMinimo, categoriaId}) { // estoque atual não muda aqui
    this.validar(nome, preco, estoqueMinimo);
    const p = this.buscar(d, id);
    const c = CategoriaService.buscar(d, categoriaId);
    Object.assign(p, {nome: nome.trim(), preco, estoqueMinimo, categoriaId: c.id});
    return prodJson(d, p);
  },
  listar: d => d.produtos.filter(p => !p.removidoEm).sort(emOrdemDeNome).map(p => prodJson(d, p)),
  listarEstoqueBaixo: d => ProdutoService.listar(d).filter(p => p.estoque <= p.estoqueMinimo),
  buscar(d, id) { // removido conta como inexistente (e não aceita movimentações)
    const p = d.produtos.find(x => x.id === id && !x.removidoEm);
    if (!p) throw falha("Produto não encontrado.");
    return p;
  },
  remover(d, id) {
    this.buscar(d, id).removidoEm = agora(); // soft delete: movimentações continuam no histórico
  }
};

const MovimentacaoService = {
  registrar(d, tipo, {produtoId, quantidade, usuario}) {
    if (!Number.isInteger(quantidade) || quantidade <= 0) throw falha("A quantidade deve ser maior que zero.");
    const p = ProdutoService.buscar(d, produtoId);
    if (tipo === "ENTRADA") {
      p.estoque += quantidade;
    } else {
      if (quantidade > p.estoque) throw falha(`Estoque insuficiente. Saldo atual: ${p.estoque}.`);
      p.estoque -= quantidade;
    }
    const m = {id: ++d.seq.movimentacao, produtoId: p.id, tipo, quantidade, data: agora(),
      usuario: typeof usuario === "string" && usuario.trim() ? usuario.trim() : null};
    d.movimentacoes.push(m);
    return movJson(d, m);
  },
  listar: d => [...d.movimentacoes].sort((a, b) => b.id - a.id).map(m => movJson(d, m))
};

const HistoricoService = {
  // Do evento mais recente para o mais antigo. Itens removidos continuam aqui, marcados como removido.
  listar(d) {
    const ev = [];
    const add = (tipo, nome, detalhe, quantidade, removido, data, usuario = null) =>
      ev.push({tipo, nome, detalhe, quantidade, removido, data, usuario});

    for (const c of d.categorias) {
      if (c.criadoEm) add("CATEGORIA_CADASTRADA", c.nome, null, null, !!c.removidoEm, c.criadoEm);
      if (c.removidoEm) add("CATEGORIA_REMOVIDA", c.nome, null, null, true, c.removidoEm);
    }
    for (const p of d.produtos) {
      const cat = d.categorias.find(c => c.id === p.categoriaId);
      const detalhe = "Categoria: " + (cat ? cat.nome : "-");
      if (p.criadoEm) add("PRODUTO_CADASTRADO", p.nome, detalhe, null, !!p.removidoEm, p.criadoEm);
      if (p.removidoEm) add("PRODUTO_REMOVIDO", p.nome, detalhe, null, true, p.removidoEm);
    }
    for (const m of d.movimentacoes) {
      const p = d.produtos.find(x => x.id === m.produtoId);
      const cat = d.categorias.find(c => c.id === p.categoriaId);
      add(m.tipo, p.nome, "Categoria: " + (cat ? cat.nome : "-"), m.quantidade, !!p.removidoEm, m.data, m.usuario ?? null);
    }
        return ev.reverse().sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  },
  // Limpa o histórico: apaga movimentações e itens já removidos, e "esquece" a data de cadastro dos
  // itens ativos (sem data, não há evento). Produtos, categorias e saldos de estoque continuam iguais.
  limpar(d) {
    d.movimentacoes = [];
    d.produtos = d.produtos.filter(p => !p.removidoEm);
    d.categorias = d.categorias.filter(c => !c.removidoEm);
    for (const x of [...d.categorias, ...d.produtos]) x.criadoEm = null;
  }
};
    
  

/* ---------------------------------------------------------------- rotas */
function rotear(url, metodo, corpo) {
  const partes = url.split("?")[0].replace(/^\/+|\/+$/g, "").split("/"); // ["api","produtos","3"]
  if (partes[0] !== "api") throw falha("Rota não encontrada.");
  const [, recurso, sub] = partes;
  const id = sub !== undefined && /^\d+$/.test(sub) ? Number(sub) : null;
  const b = corpo ?? {};
  const naoSuportado = () => { throw falha("Operação não suportada."); };

  switch (recurso) {
    case "categorias":
      if (metodo === "GET" && sub === undefined) return CategoriaService.listar(Banco.ler());
      if (metodo === "GET" && id !== null) return catJson(CategoriaService.buscar(Banco.ler(), id));
      if (metodo === "POST" && sub === undefined) return Banco.transacao(d => CategoriaService.cadastrar(d, b.nome));
      if (metodo === "PUT" && id !== null) return Banco.transacao(d => CategoriaService.atualizar(d, id, b.nome));
      if (metodo === "DELETE" && id !== null) return Banco.transacao(d => { CategoriaService.remover(d, id); return null; });
      return naoSuportado();

    case "produtos":
      if (metodo === "GET" && sub === undefined) return ProdutoService.listar(Banco.ler());
      if (metodo === "GET" && sub === "estoque-baixo") return ProdutoService.listarEstoqueBaixo(Banco.ler());
      if (metodo === "GET" && id !== null) { const d = Banco.ler(); return prodJson(d, ProdutoService.buscar(d, id)); }
      if (metodo === "POST" && sub === undefined) return Banco.transacao(d => ProdutoService.cadastrar(d, b));
      if (metodo === "PUT" && id !== null) return Banco.transacao(d => ProdutoService.atualizar(d, id, b));
      if (metodo === "DELETE" && id !== null) return Banco.transacao(d => { ProdutoService.remover(d, id); return null; });
      return naoSuportado();

    case "movimentacoes":
      if (metodo === "GET" && sub === undefined) return MovimentacaoService.listar(Banco.ler());
      if (metodo === "POST" && sub === "entrada") return Banco.transacao(d => MovimentacaoService.registrar(d, "ENTRADA", b));
      if (metodo === "POST" && sub === "saida") return Banco.transacao(d => MovimentacaoService.registrar(d, "SAIDA", b));
      return naoSuportado();

    case "historico":
      if (metodo === "GET") return HistoricoService.listar(Banco.ler());
      if (metodo === "DELETE") return Banco.transacao(d => { HistoricoService.limpar(d); return null; });
      return naoSuportado();

    default:
      throw falha("Rota não encontrada.");

      
  }
}

/* Mesma assinatura do fetch-wrapper antigo: api(url, metodo, corpo) -> Promise. */
async function api(url, metodo = "GET", corpo) {
  try {
    return rotear(url, metodo.toUpperCase(), corpo);
  } catch (e) {
    if (e instanceof ErroApi) throw e;
    throw new ErroApi("O armazenamento do navegador encontrou um problema.", "desconhecido");
  }
}
