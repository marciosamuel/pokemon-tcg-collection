# 0014. Navegação com Expo Router

- Estado: Proposto (28/12/2026). É a decisão mais opcional da v2.

## Contexto

O app usa React Navigation 7 com as rotas declaradas em `App.tsx`. O `AGENTS.md` do repositório pede Expo Router com as rotas em `src/app/`. Na SDK 58 o Expo Router é a navegação recomendada pelo Expo, com abas nativas e barras de ferramenta estáveis (changelog da SDK 58). Três rotas atuais (`Share`, `Proxy`, `Card` com `around`) recebem listas inteiras como parâmetro, o que não cabe em rotas que são endereços.

## Opções

1. Manter React Navigation e corrigir o `AGENTS.md` para dizer isso.
2. Migrar para Expo Router na fase 1, junto com a reorganização das pastas.

## Decisão

Opção 2. As rotas passam para `src/app/`, com tipos gerados. Parâmetros viram só ids e chaves curtas; listas que hoje viajam como parâmetro (itens do compartilhar e do proxy, cartas vizinhas) passam a ser lidas de um store de sessão pela chave. As abas usam as abas nativas do Expo Router.

## Consequências

- O repositório passa a seguir o próprio `AGENTS.md`, e as telas ganham endereço (atalhos e links para uma carta ou um deck ficam possíveis).
- A migração toca todas as chamadas de navegação e o teste de tela. Feita junto com o ADR 0013, o custo é pago uma vez.
- Não traz ganho visível por si só. Se a opção 1 for preferida, a fase 1 fica mais curta e nada mais do plano depende disso.
- Antes de escrever o código: ler o guia de migração do React Navigation e o guia da SDK 57 para a 58 na documentação do Expo.
