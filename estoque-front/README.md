# Atacamix Estoque (front-end + JS)

Versão apenas front-end do projeto de controle de estoque. Não precisa de Java, Maven nem banco de dados:
as regras de negócio rodam em JavaScript e os dados ficam salvos no navegador (`localStorage`).

## Estrutura

```
index.html        página (abas Início, Estoque, Cadastros e Histórico + tela de acesso)
css/style.css     estilos
js/api.js         "back-end" no navegador: regras de negócio + armazenamento
js/auth.js        cadastro, login, perfil e senha dos usuários (no navegador)
js/config.js      configurações de acessibilidade e visual (tema, texto, contraste...)
js/app.js         interface (formulários, tabelas, validações, modais)
assets/           logo
```

## Rodar localmente

Abra o `index.html` no navegador, ou sirva a pasta:

```bash
npx serve .
```

## Publicar no Vercel

**Pelo site:** envie esta pasta para um repositório no GitHub, em vercel.com clique em *Add New → Project*,
importe o repositório e faça o deploy. Framework Preset: **Other**; Build Command e Output Directory em branco.

**Pela CLI:**

```bash
npm i -g vercel
cd estoque-front
vercel --prod
```

## Melhorias desta versão (feedback dos testadores)

- **Início:** tela inicial com indicadores, lista de produtos que precisam de reposição (com atalho para registrar entrada) e passos para o primeiro acesso.
- **Estoque só para consulta e movimentação:** produtos sem estoque e com estoque baixo aparecem primeiro.
- **Editar e remover em Cadastros:** categorias e produtos têm botões Editar e Remover lado a lado (`PUT /api/categorias/:id` novo em `js/api.js`).
- **Cadastro de usuário:** tela de entrar/criar conta; o nome do usuário aparece no Histórico e no CSV das movimentações.
- **Formulários mais claros:** campos obrigatórios com `*`, dicas sempre visíveis e orientação sobre criar a categoria antes do produto.
- **Visual:** cabeçalho com sombra, cartões arredondados, destaque de boas-vindas.

## Menu lateral (botão do usuário, no canto superior direito)

- **Perfil:** altera nome, e-mail, telefone e cargo, e troca a senha. O nome de usuário não muda.
- **Configurações:** tema (automático, claro, noturno), tamanho do texto, espaçamento das tabelas, alto contraste,
  fonte de fácil leitura, reduzir animações, tempo dos avisos e tela inicial. Valem na hora e ficam salvas no navegador.
- **Ajuda:** perguntas e respostas com busca.
- **Sair da sessão:** saiu do cabeçalho e foi para este menu.
- A logo do cabeçalho agora é um botão que leva ao Início; na tela de acesso ela fica centralizada no card.

## Regras mantidas do projeto Java

- Nome da categoria/produto obrigatório; preço maior que zero; estoque mínimo maior ou igual a zero.
- Produto precisa de uma categoria ativa.
- Entrada e saída com quantidade inteira maior que zero; saída não pode passar do saldo (`Estoque insuficiente. Saldo atual: N.`).
- Remoção lógica: itens removidos saem das listas, mas continuam no Histórico marcados como REMOVIDO.
- Categoria com produtos ativos não pode ser removida.
- Produto removido não aceita novas movimentações.
- Histórico geral com filtros e exportação para CSV.

## Limitações

- Os dados são **por navegador e por dispositivo**: quem abre o link em outro computador vê um estoque vazio.
- Limpar os dados do site apaga o estoque.
- Para compartilhar dados entre usuários seria necessário um banco online (ex.: Supabase ou Vercel Postgres).
  Só `js/api.js` precisaria mudar, pois `js/app.js` já conversa com ele pela função `api(url, método, corpo)`.
