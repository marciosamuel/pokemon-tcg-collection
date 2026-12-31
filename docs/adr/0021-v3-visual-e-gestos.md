# 0021. Visual da v3: cada tipo é um lugar, e gestos iguais em todo o app

- Estado: Aceito (30/12/2026). Substitui a parte visual do 0011 e do 0017.

## Contexto

O pedido foi um app mais bonito, moderno e profissional, que lembre Pokémon, e que também seja leve. A v2 pintava um padrão de símbolos em SVG atrás de toda tela e um degradê em SVG em cada capa e cartão. No Android cada um desses desenhos vira um bitmap do tamanho da área, e num cartão alto isso já fechou o app (1.26.1).

Também foi pedido: rever tocar, segurar e deslizar, ver em grade e em lista, escolher quantas cartas por linha e filtros melhores.

## Decisão

### Visual

- **Cada tipo de energia é um lugar** (`assets/scenes`, `src/ui/Scene.tsx`): Água é o mar, Planta a floresta, Escuridão a cidade à noite. O lugar é capa de deck e de fichário, topo do Início, da carta, do deck e do fichário, e os tipos na Buscar.
- A cor escolhida para a capa vale mais que o tipo da carta principal: cor de um tipo dá o lugar dele, outra cor pinta a capa nela (`src/ui/scenes.ts`).
- Os lugares são imagens WebP prontas (204 KB as onze), geradas por `scripts/scenes/generate.py`. Nenhuma tela pinta mais um SVG de fundo.
- Buscar é uma Poké Bola no meio da barra. Títulos e números em Rubik. Superfícies lisas, sem linha fina em volta.

### Gestos

| Gesto | O que faz |
| --- | --- |
| Tocar | Abre. Nas telas feitas para marcar (Marcar rápido, montar deck, Abrir booster) soma 1 |
| Segurar | Abre os atalhos do que foi segurado (carta, deck, fichário, expansão) |
| Segurar e arrastar, com Organizar ligado no fichário | Leva o bolso para outro lugar |
| Deslizar para os lados | Vai para a carta ou a página ao lado |
| Deslizar a bandeja do deck | Abre e fecha |

Nenhum gesto é o único caminho: há três pontos nas linhas e nas capas, setas ao lado da carta e da página, e botões − e + onde antes segurar tirava uma cópia.

### Ver e filtrar

- Um botão "Como ver as cartas" (`src/ui/ViewOptions.tsx`): lista, ou grade de 2 a 4 por linha (com 5, no emulador Android com 1.500 cartas, a tela ficava vazia ao rolar rápido). O número vale para todas as grades de cartas; lista ou grade é guardado por tela.
- Decks, fichários, séries e expansões: grade ou lista.
- Um botão de filtros com a contagem e uma linha com o que está ligado (`src/features/cards/FilterControls.tsx`), na Coleção, na Buscar, nos Faltantes e no Abrir booster.

## Consequências

- As imagens somam cerca de 0,2 MB ao app.
- A página do fichário continua com os bolsos do fichário de verdade: não tem lista nem número de colunas próprio, e o filtro dela é "Só as que faltam", porque outro filtro tiraria as cartas dos seus bolsos.
- Quem segurava a carta para tirar uma cópia encontra um botão. A 3.0.0 abre uma vez com "O que mudou".

## Palavras na tela

- "Tenho" passou a "Na coleção" e "Quero" a "Lista de desejos". Sobre a carta, onde não cabe, são "Coleção" e "Desejos". "Não tenho" passou a "Faltando".
- As palavras ficam em `src/ui/terms.ts`; tela nova usa `TERMS`.
- Conjunto de cartas é sempre "expansão". "Edição" fica só para outra impressão da mesma carta e para a página da Liga, que usa essa palavra.
- Botões usam "Adicionar" e "Remover", e as falhas começam com "Não foi possível".
- Mensagem e imagem enviadas a outra pessoa continuam na voz de quem envia ("Procuro esta carta", "Tenho estas cartas").
- Chaves de armazenamento, backup, planilha e a leitura de arquivos antigos não mudaram.

## Espaço para as cartas

- Na Buscar, só o campo de busca e uma linha de botões ficam fixos. Título, tipos, idiomas e avisos vão no cabeçalho da lista e sobem com ela.
- Na linha fixa, os filtros ligados vêm primeiro. A base de cartas (idioma) vira um botão só quando há cartas na tela.
- Tela nova com filtros segue o mesmo: o que não é usado a cada toque rola junto com as cartas.
