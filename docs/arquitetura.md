# Arquitetura do Pokédeck (v2.0.0)

Como o app é feito hoje. As decisões por trás de cada parte estão nos [ADRs](adr/README.md).

## Stack

| Parte | Escolha |
| --- | --- |
| Base | Expo SDK 58, React Native 0.88, React 19.3, TypeScript 6 em modo `strict` |
| Plataforma | Android (pasta `android/` gerada pelo `expo prebuild`, nunca editada à mão). A versão web existe só para o teste de tela. |
| Navegação | Expo Router: rotas em `src/app/`, abas em `src/app/(tabs)/` e uma pilha nativa por cima. `src/navigation.ts` guarda os nomes e os parâmetros das rotas |
| Estado | Zustand 5 com `persist`, em três stores |
| Imagens | `expo-image` com cache em disco |
| Desenho | `react-native-svg` (gradientes, padrão de energia, ícones), `react-native-view-shot` (imagem do compartilhar) |
| Outros nativos | ML Kit (OCR), WebView (Liga), `expo-print` (PDF), `react-native-share` (WhatsApp), `expo-keep-awake`, `jszip` |

Lint com ESLint e a configuração do Expo (`npm run lint`). Não há biblioteca de animação além do `Animated` do React Native e não há biblioteca de listas além de `FlatList` e `SectionList`.

## Pastas

```
src/app/                rotas do Expo Router: _layout.tsx (fontes, tema, migrações de dados na abertura), (tabs)/ e uma tela por arquivo
src/navigation.ts       nomes e parâmetros das rotas, e o adaptador que as telas usam para navegar
src/types.ts            modelo de dados
src/hooks.ts            dados derivados usados por várias funcionalidades
src/store/              coleção (index.ts) e gravação em arquivo (disk.ts, storage.ts)
src/data/               TCGdex, cache, fontes reserva, códigos de coleção, nomes no idioma da tela
src/lib/                texto, formato, atualização do app
src/ui/                 componentes base, diálogos, ícones, tema
src/native/             módulos com versão própria para a web (share, webview)
src/features/
  cards/                página da carta, filtros, acabamentos, selos, ordenação
  collection/           Início, Coleção, Quero, ofertas, exportar lista
  search/               Buscar e expansões
  scan/                 escanear
  decks/                decks, faltantes, regras, lista de torneio
  binders/              fichários e capas
  quotes/               cotação da Liga
  cloud/                backup automático no Google Drive
  share/  proxy/  import/  openings/  settings/
scripts/                testes de lógica (tsx) e teste de tela no navegador (Playwright)
```

Dentro de cada funcionalidade, telas, componentes e regras ainda estão lado a lado. A divisão das telas grandes vem no próximo passo da fase 1 (ADR 0013).

Um endereço só leva texto, e as telas são abertas com listas de cartas e outros objetos. Por isso `src/navigation.ts` guarda em memória o que a tela recebeu e põe no endereço uma chave (`_k`) e o que cabe em texto (ids). As telas continuam chamando `navigation.navigate('Card', { cardId })`.

Tamanho: cerca de 490 KB de código em `src/`. As maiores telas são `ExploreScreen` (51 KB), `CardScreen` (47 KB), `BinderScreen` (38 KB) e `DeckScreen` (34 KB). `ExploreScreen` serve à aba Buscar e a quatro modos com destino (deck, bolso, temporária, expansão).

## Modelo de dados (`src/types.ts`)

- `Card`: dados da carta vindos da TCGdex, guardados no aparelho. Id da TCGdex ("me01-130"). Versões foil, reverse e com selo têm id próprio derivado (`<id>~holo`, `<id>~reverse`, `<id>~<selo>`) e apontam para a carta original em `origin`.
- `Owned`: cópias de uma carta em um idioma (chave `cardId|lang`), com as cópias para troca ou venda, estado, acabamento e preço.
- `CardState`: Quero, fichários em que a carta está, data de entrada.
- `UserList`: fichário (personalizado ou master set), com bolsos, ordem, capa, acessórios, cartas temporárias e títulos de página.
- `Deck`: cartas e quantidades, capa, acessórios, montado ou não.
- `Settings`: tema, idiomas, modelos do WhatsApp, opções de compartilhar e de proxy, marcas de migração.
- `Opening`: uma abertura de booster ou produto, com as cartas que saíram.

## Stores e gravação

| Store | Arquivo | O que guarda |
| --- | --- | --- |
| `useStore` | `pokedeck-store-v1` | cartas, cópias, estados, fichários, decks, ajustes |
| `useQuotes` | `pokedeck-quotes-v1` | cotações da Liga, numeração da cópia, estado da cotação, link gravado |
| `useOpenings` | `pokedeck-openings-v1` | aberturas |
| `useHistory` | `pokedeck-history-v1` | preços que cada carta já teve e o valor da coleção por dia (`features/insights`) |
| `useRecords` | `pokedeck-records-v1` | gastos, vendas e torneios que a pessoa registrou (`features/insights`) |
| `useCloud` | `pokedeck-cloud-v1` | se o backup no Drive está ligado, a conta, a última cópia e o último erro (`features/cloud`); não entra no backup |
| `useLocal` | não grava | nomes no idioma da tela, lidos da TCGdex |

No Android cada store vai para dois arquivos alternados em `Paths.document` (`<nome>.a.json` e `<nome>.b.json`), com um contador na primeira linha. A gravação espera 300 ms depois da última mudança e é forçada quando o app sai da frente. Falha de gravação abre um aviso com "Guardar backup agora". Na web o teste usa AsyncStorage.

Só as cartas citadas por cópias, estados, decks e fichários vão para o arquivo (`keptCards`); as demais voltam da TCGdex.

O cache das consultas (`tcgdex:`, `wiki:`) fica no AsyncStorage, com o limite do banco elevado a 64 MB e limpeza total quando uma gravação falha.

## Fontes externas

| Fonte | Uso |
| --- | --- |
| `api.tcgdex.net` e `assets.tcgdex.net` | Cartas, expansões, séries, imagens, preços TCGplayer e Cardmarket. Bases `en`, `pt`, `es`, `fr`, `de`, `it`, `ja`, `zh-tw`, `zh-cn`, `ko`. |
| CDN do Limitless | Imagem reserva das cartas, inclusive em português |
| `images.pokemontcg.io` | Imagem reserva de McDonald's e Trainer Kits |
| Bulbapedia (API da wiki) | Numeração de expansões chinesas, listas de Prize Pack, imagem reserva |
| Liga Pokémon | Página da carta lida num WebView no aparelho, para a cotação e para achar carta pela numeração |
| `api.frankfurter.dev` | Câmbio de dólar e euro para real |
| API do GitHub | Release mais nova, para a atualização dentro do app |

## Build e distribuição

- Push na `main` roda o workflow `Build APK`: instala, confere os tipos, gera o projeto Android, compila o APK de release e publica a release `vX.Y.Z` com o APK.
- A entrada do app é `expo-router/entry` (`main` em `package.json`).
- A versão vem de `package.json`; `versionCode` é calculado dela em `app.config.ts`.
- O app instalado consulta `releases/latest` e oferece baixar e instalar. Pré-releases não são oferecidas.
- O APK é assinado com a chave de debug padrão, a menos que os secrets de keystore existam.
- O arquivo do workflow só pode ser alterado pelo dono do repositório, na web.

## Testes

- Lógica pura: `scripts/*-test.ts`, rodados todos por `npm test` (disco, listas, filtros, Liga, proxy, decks, aberturas, impressões, texto, Quero).
- Telas: `npx expo export --platform web` e `scripts/smoke-web.mjs`, que abre o app num navegador com as APIs simuladas e passa por cerca de 95 passos.
- O workflow roda só a conferência de tipos.
- Memória, bitmap, WebView, OCR e gravação em arquivo só aparecem no aparelho; o teste no navegador não os cobre.

## Pontos fracos conhecidos

Medidos lendo o código, não em aparelho. São a base da parte de performance do [plano da v2](v2/plano.md).

1. Cada mudança no store serializa o estado inteiro em JSON (todas as cartas, cópias, fichários e decks), mesmo num toque de +1. Resolvido na 1.54.0: o estado só vira texto no momento de gravar o arquivo, uma vez por rajada de mudanças (`lazyStorage` em `src/store/storage.ts`).
2. Várias telas e hooks assinam o mapa inteiro de cartas (`s.cards`) ou de estados. Como a busca grava no store as cartas que passam pela tela, cada página de resultados refaz as contas da Coleção, do Início e dos decks.
3. As células de carta (`CardTile`, `CardImage`) não são memoizadas e as grades usam `FlatList` sem reciclagem de células.
4. Telas longas (carta, deck, compartilhar, início) são um `ScrollView` com tudo montado de uma vez.
5. A virada de página do fichário e as folhas de baixo animam na thread de JavaScript.
6. SVG de fundo em container de altura livre já fechou o app no Android (ver ADR 0011).
7. Telas de 30 a 50 KB misturam dados, regras e desenho, o que torna cada mudança arriscada.
8. O `AGENTS.md` pede EAS; o app compila no GitHub Actions (ADR 0003).
