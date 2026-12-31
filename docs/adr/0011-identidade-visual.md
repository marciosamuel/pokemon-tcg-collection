# 0011. Identidade visual e limite para SVG de fundo

- Estado: Aceito (10/12/2026; limite do SVG em 14/12/2026, v1.26.1). O ADR 0017 propõe a evolução.
- Visual substituído pelo [0021](0021-v3-visual-e-gestos.md) (3.0.0).

## Contexto

A primeira versão do visual foi recusada por ser sóbria demais. O pedido foi um app moderno, colorido, com cara de Pokémon. Depois, um gradiente em SVG atrás de um card com 200 linhas fechou o app no Android: o `react-native-svg` pinta um bitmap do tamanho da view, e o Android derruba o app acima de 100 MB.

## Decisão

- Base azul-noite (`#0A0F1F`) com amarelo de destaque (`#FFD23F`), vermelho e azul; tema claro equivalente.
- Cores dos 11 tipos de energia nas capas de fichário e de deck e nos marcadores de tipo.
- Carta favorita em destaque nas capas; padrão de símbolos de energia no fundo.
- Títulos em Space Grotesk.
- A mesma informação não se repete em várias etiquetas.
- SVG de fundo nunca em container de altura livre: `Gradient` tem altura máxima de 900 e não pinta acima disso. Brilho de foil e selos são feitos com views simples.

## Consequências

- O visual tem identidade, mas as cores, espaçamentos e raios estão espalhados em estilos escritos em cada tela.
- Qualquer efeito novo precisa respeitar o limite de bitmap e ser conferido no aparelho.
