# 0013. Código organizado por funcionalidade e telas pequenas

- Estado: Proposto (28/12/2026)

## Contexto

Quatro telas têm de 34 a 51 KB cada. `ExploreScreen` serve à aba Buscar e a quatro modos com destino. Dados, regras e desenho estão no mesmo arquivo, então uma mudança pequena passa por um arquivo enorme e o risco de quebrar outra coisa é alto. `components/ui.tsx` junta botões, imagem de carta, selo, preço e a célula da grade.

## Decisão

```
src/
  app/            rotas (uma tela por arquivo, só composição)
  features/
    collection/   components/, hooks/, logic/ (puro), store.ts
    cards/  search/  decks/  binders/  quotes/  share/  proxy/
    import/  openings/  scan/  settings/
  ui/             componentes base do sistema de design (ADR 0017)
  data/           TCGdex, cache, fontes reserva, nomes locais
  lib/            texto, formato, datas
```

- Uma tela compõe; não calcula. Regra vai para `logic/` como função pura com teste; dado derivado vai para um hook da funcionalidade.
- Limite de trabalho: arquivo de tela com até cerca de 300 linhas; acima disso, dividir.
- Uma funcionalidade não importa de dentro de outra; o que é comum sobe para `ui/`, `data/` ou `lib/`.
- A busca com destino (deck, bolso, temporária) vira um componente de escolha de carta usado por telas próprias, no lugar dos modos dentro de `ExploreScreen`.
- A mudança é feita funcionalidade por funcionalidade, movendo sem mudar comportamento, com o teste de tela a cada passo.

## Consequências

- Cada pedido novo toca arquivos menores e mais óbvios.
- Muitos arquivos mudam de lugar: o histórico do `git` fica mais difícil de seguir e ramos abertos em outras frentes entram em conflito. Por isso a fase só começa com as outras frentes na `main`.
- Comentários e código continuam em inglês; textos da tela, em português.
