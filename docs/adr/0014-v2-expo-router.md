# 0014. Navegação com Expo Router

- Estado: Aceito (28/12/2026). É a decisão mais opcional da v2.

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

## Nota de implementação (28/12/2026, v1.53.0)

- Rotas em `src/app/`: `(tabs)/` com as cinco abas e um arquivo por tela aberta por cima. Cada arquivo de rota só entrega à tela os props que ela já recebia.
- `src/navigation.ts` mantém os nomes e os tipos das rotas e oferece `useNavigation`, `useRoute` e `useScreenProps`. As telas não mudaram a forma de navegar.
- Parâmetros: o endereço leva uma chave (`_k`) e os valores em texto; o objeto inteiro fica num mapa em memória, lido pela chave. Sem a chave (página recarregada no navegador), a tela recebe só o que o endereço traz.
- Abas com `expo-router/js-tabs`, iguais às de antes. As abas nativas ficam para a fase 3, com o visual novo.
- `react-native-gesture-handler`, `react-native-reanimated` e `react-native-worklets` entram nas versões que a SDK 58 indica, porque o Expo Router os traz como dependência e sem fixar viriam em versões mais novas.
- A exportação para a web (teste de tela) usa `web.output: 'single'`.
