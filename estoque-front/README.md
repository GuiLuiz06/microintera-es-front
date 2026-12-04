# Atacamix Estoque (front-end + JS)

Versão apenas front-end do projeto de controle de estoque. Não precisa de Java, Maven nem banco de dados:
as regras de negócio rodam em JavaScript e os dados ficam salvos no navegador (`localStorage`).

## Estrutura

```
index.html        página (abas Estoque, Cadastros e Histórico)
css/style.css     estilos
js/api.js         "back-end" no navegador: regras de negócio + armazenamento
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
