# 0012. Reforma incremental na `main`, sem reescrever do zero

- Estado: Proposto (28/12/2026)

## Contexto

A v2 quer performance, usabilidade e um visual novo. A lista de `funcionalidades.md` tem mais de 90 itens, muitos com regras finas descobertas no uso real, e recebe mudanças quase todo dia. Reescrever do zero num ramo à parte pararia essas mudanças por semanas, arriscaria perder regras e terminaria numa troca única e grande, difícil de conferir sem aparelho no ambiente de desenvolvimento.

## Opções

1. Reescrever do zero em outro ramo ou repositório e trocar no fim.
2. Reformar por dentro, em fases pequenas que vão para a `main`, cada uma publicável.

## Decisão

Opção 2. O mesmo app (`com.marciosamuel.pokedeck`), o mesmo repositório e os mesmos dados. As fases de fundação e de performance saem como 1.5x, sem mudar o que se vê. A versão 2.0.0 é a que traz o visual e a navegação novos. Cada fase termina com o teste de tela passando e com a lista de funcionalidades conferida.

## Consequências

- O app continua recebendo pedidos do dia a dia durante a reforma.
- Um problema aparece na fase que o causou, com pouca coisa para desfazer.
- O visual novo chega depois da fundação, não na primeira semana.
- Por algum tempo o código tem partes no padrão antigo e partes no novo; o ADR 0013 diz como conviver.
