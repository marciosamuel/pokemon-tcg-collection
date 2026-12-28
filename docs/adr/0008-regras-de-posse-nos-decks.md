# 0008. Regras de posse das cópias nos decks

- Estado: Aceito (11/12/2026, v1.8.0, ampliado até a 1.41.0)

## Contexto

A pergunta central do app é "tenho as cartas deste deck?". Com vários decks e cartas para troca, a resposta ingênua (comparar com Tenho) engana.

## Decisão

- Disponível para decks = Tenho menos as cópias para troca ou venda.
- Decks montados reservam cópias pela ordem de criação: dois decks que pedem 2 cópias só ficam completos com 4.
- Deck não montado olha a coleção inteira e não reserva.
- Energia básica normal nunca falta.
- Foil, reverse e carta com selo contam como a original.
- Outra impressão da mesma carta que a pessoa tem é oferecida como troca na lista do deck.
- Cópia que entra em Tenho desconta do Quero.
- Deck: 60 cartas, 4 cópias por nome, marcas legais `H` a `L`, aviso para a marca que sai na próxima rotação.

## Consequências

- O que falta é o que realmente precisa ser comprado.
- As regras vivem em funções puras testadas (`deckUsage`, `deckNeeds`, `deckSwap`, `deckRules`, `want`).
- As marcas legais e a que rotaciona são constantes em `setCodes.ts` e mudam a cada rotação.
- A 1.48.0 (deck "Pronto" e "Em teste") estende esta decisão e deve atualizar este ADR quando entrar.
