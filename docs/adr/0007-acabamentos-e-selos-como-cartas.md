# 0007. Foil, reverse e selo como cartas próprias

- Estado: Aceito (16/12/2026, v1.34.0 e v1.35.0)

## Contexto

Uma carta sai em normal, foil, reverse foil e, às vezes, com selo (Prize Pack, 1ª Edição, pré-lançamento). Cada uma tem preço e raridade próprios. A primeira tentativa (v1.32) contava foil e reverse dentro da mesma carta e não dava conta de preço, cotação e fichário por versão.

## Decisão

Cada versão é uma `Card` própria, com id derivado da original (`<id>~holo`, `<id>~reverse`, `<id>~<selo>`), o campo `origin` apontando para a original e `foil` ou `stamp` dizendo o que a diferencia. Para jogar, a versão vale como a original. Prize Packs aparecem como coleções próprias, uma por série. As contagens antigas foram migradas na abertura (`splitFoilCopies`).

## Consequências

- Cada versão tem contagem, cotação, lugar no fichário e linha na lista de troca.
- Toda conta de deck precisa somar as versões à original (`playPool`).
- Listas de importação e exportação carregam a versão na linha (ADR 0009).
- A base de cartas tem uma imagem só por carta; o brilho e o selo são desenhados por cima.
