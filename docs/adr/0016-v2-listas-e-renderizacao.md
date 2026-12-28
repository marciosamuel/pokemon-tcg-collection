# 0016. Listas recicladas, células memoizadas e seletores estreitos

- Estado: Proposto (28/12/2026)

## Contexto

As grades de cartas usam `FlatList` sem reciclagem. `CardTile` e `CardImage` não são memoizados e cada célula assina paleta, idioma, nome local e cotação. Telas longas (carta, deck, compartilhar, início) são um `ScrollView` que monta tudo de uma vez. A virada de página do fichário e as folhas de baixo animam na thread de JavaScript.

## Decisão

- Grades e listas de cartas passam para o FlashList (`@shopify/flash-list`, a versão que o `expo install` indicar para a SDK), com chave estável e tipo de item.
- Uma célula de carta única (`CardCell`) memoizada, que recebe valores prontos (nome, contagens, preço) e não assina stores.
- Seletores estreitos: uma tela assina só o que mostra. Nada assina o catálogo inteiro (ADR 0015).
- Telas longas viram listas com seções, montando o que está à vista.
- Animações e gestos (virar página, folhas, arrastar para organizar) passam para o Reanimated e o Gesture Handler, fora da thread de JavaScript.
- Ligar o React Compiler se o guia do Expo para a SDK em uso o der como pronto, e medir antes e depois.
- Imagens: tamanho pedido de acordo com a célula, e a cadeia de fontes reserva lembrada por expansão para não repetir pedidos que falham.
- Metas, medidas no aparelho de quem usa o app: abrir o app na Coleção em até 2 s com 1.000 cartas; rolar a Coleção e uma expansão de 250 cartas sem engasgo visível; resposta a um toque de +1 em até 100 ms.

## Consequências

- Rolagem e toque ficam fluidos em coleções grandes.
- Entram três dependências nativas (FlashList, Reanimated, Gesture Handler), todas da lista de bibliotecas que o Expo documenta.
- As metas só podem ser conferidas no aparelho: cada fase de performance pede um teste de quem usa o app, com um roteiro curto.
- O limite de bitmap do SVG (ADR 0011) continua valendo.
