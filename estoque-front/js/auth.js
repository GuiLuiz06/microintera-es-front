"use strict";
/* Acesso (entrar / cadastrar usuário), tudo no navegador.
   - Usuários ficam em localStorage ("atacamix-usuarios:v1"); a senha nunca é guardada em texto puro
     (SHA-256 com sal aleatório por usuário).
   - Isto serve para identificar quem fez cada movimentação, não para proteger dados de verdade:
     quem tem acesso ao navegador consegue ler o localStorage. Para segurança real, é preciso um servidor. */
const Auth = (() => {
  const KU = "atacamix-usuarios:v1", KS = "atacamix-sessao:v1";
  let memU = [], memS = null;                       // usados só se o localStorage estiver bloqueado

  const ler = (k, padrao, mem) => {
    try { const v = JSON.parse(localStorage.getItem(k)); return v ?? mem ?? padrao; } catch { return mem ?? padrao; }
  };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* segue em memória */ } };

  const usuarios = () => { const u = ler(KU, [], memU); return Array.isArray(u) ? u : []; };
  const salvarUsuarios = u => { memU = u; gravar(KU, u); };

  async function resumo(texto) {
    if (globalThis.crypto?.subtle) {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
    }
    let h = 5381;                                    // alternativa fraca, só para páginas abertas sem HTTPS
    for (const c of texto) h = ((h << 5) + h + c.codePointAt(0)) >>> 0;
    return "d" + h.toString(16);
  }
  const sal = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
  const chave = u => String(u).trim().toLowerCase();

  function atual() {
    const s = ler(KS, null, memS);
    return s && usuarios().some(u => u.usuario === s.usuario) ? s : null;
  }
  function abrirSessao(u) {
    memS = {usuario: u.usuario, nome: u.nome};
    gravar(KS, memS);
  }

  return {
    atual,
    vazio: () => usuarios().length === 0,           // sem usuários: a tela já abre em "Cadastrar usuário"
    async cadastrar(nome, usuario, senha) {
      nome = String(nome).trim(); const id = chave(usuario);
      if (!nome) throw new Error("Informe o seu nome.");
      if (!id) throw new Error("Informe um nome de usuário.");
      if (!/^[a-z0-9._-]{3,}$/.test(id)) throw new Error("O usuário deve ter 3 ou mais caracteres: letras, números, ponto, hífen ou sublinhado.");
      if (String(senha).length < 4) throw new Error("A senha precisa ter pelo menos 4 caracteres.");
      const lista = usuarios();
      if (lista.some(u => u.usuario === id)) throw new Error("Esse usuário já existe. Escolha outro ou entre com ele.");
      const s = sal(), u = {usuario: id, nome, sal: s, hash: await resumo(s + senha), criadoEm: new Date().toISOString()};
      salvarUsuarios([...lista, u]); abrirSessao(u);
    },
    async entrar(usuario, senha) {
      const id = chave(usuario);
      if (!id || !senha) throw new Error("Informe o usuário e a senha.");
      const u = usuarios().find(x => x.usuario === id);
      if (!u || u.hash !== await resumo(u.sal + senha)) throw new Error("Usuário ou senha incorretos.");
      abrirSessao(u);
    },
    perfil() {
      const s = atual(); if (!s) return null;
      const u = usuarios().find(x => x.usuario === s.usuario); if (!u) return null;
      return {usuario: u.usuario, nome: u.nome, email: u.email || "", telefone: u.telefone || "", cargo: u.cargo || "", criadoEm: u.criadoEm};
    },
    atualizarPerfil({nome, email, telefone, cargo}) {
      const s = atual(); if (!s) throw new Error("Sessão expirada. Entre novamente.");
      nome = String(nome ?? "").trim(); email = String(email ?? "").trim();
      telefone = String(telefone ?? "").trim(); cargo = String(cargo ?? "").trim();
      if (!nome) throw new Error("Informe o seu nome.");
      if (nome.length > 80) throw new Error("O nome pode ter até 80 caracteres.");
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Informe um e-mail válido, por exemplo nome@empresa.com.");
      if (telefone && !/^[0-9 ()+.-]{8,20}$/.test(telefone)) throw new Error("Telefone inválido. Use apenas números, espaços, parênteses, + ou hífen (8 a 20 caracteres).");
      if (cargo.length > 60) throw new Error("O cargo pode ter até 60 caracteres.");
      const lista = usuarios().map(u => u.usuario === s.usuario ? {...u, nome, email, telefone, cargo} : u);
      salvarUsuarios(lista);
      abrirSessao({usuario: s.usuario, nome});          // mantém a sessão com o nome novo
    },
    async alterarSenha(atualSenha, nova, confirmacao) {
      const s = atual(); if (!s) throw new Error("Sessão expirada. Entre novamente.");
      const u = usuarios().find(x => x.usuario === s.usuario);
      if (!atualSenha || !nova || !confirmacao) throw new Error("Preencha a senha atual, a nova senha e a confirmação.");
      if (!u || u.hash !== await resumo(u.sal + atualSenha)) throw new Error("A senha atual está incorreta.");
      if (String(nova).length < 4) throw new Error("A nova senha precisa ter pelo menos 4 caracteres.");
      if (nova === atualSenha) throw new Error("A nova senha deve ser diferente da atual.");
      if (nova !== confirmacao) throw new Error("A confirmação não confere com a nova senha.");
      const s2 = sal(), h = await resumo(s2 + nova);
      salvarUsuarios(usuarios().map(x => x.usuario === u.usuario ? {...x, sal: s2, hash: h} : x));
    },
    sair() { memS = null; try { localStorage.removeItem(KS); } catch { /* ignora */ } }
  };
})();
