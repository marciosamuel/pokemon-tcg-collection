# 0006. Cotação da Liga lida no aparelho, sem responder verificação

- Estado: Aceito (12/12/2026, revisto até a 1.45.0)

## Contexto

O preço que importa é o da Liga Pokémon, em reais. A Liga não tem API pública e protege as páginas com verificação humana.

## Decisão

O app abre a página da carta num WebView no aparelho e lê o texto: preço por estado e por acabamento, mínimo, médio e máximo. A fila de cotação lê uma carta por vez, com descanso entre elas. Quando a página é a de verificação, o app para e pede que a pessoa abra a página e passe por ela. O app nunca responde a verificação. A cotação feita à mão grava o link da página, e as leituras seguintes usam esse link. TCGplayer e Cardmarket, vindos da TCGdex, são referência secundária convertida pelo câmbio do dia.

## Consequências

- Não há servidor de preços nem raspagem em massa: cada leitura é uma visita normal feita no aparelho.
- A leitura depende do texto da página; se a Liga mudar a página, a leitura quebra. Por isso há "Copiar o que a Liga mostrou", para ajustar a leitura.
- A fila é lenta de propósito e para em três falhas seguidas.
- A numeração e o nome que a Liga usa por carta são regras próprias (`liga.ts`, `format.ts`).
