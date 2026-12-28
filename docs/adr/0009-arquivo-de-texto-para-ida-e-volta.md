# 0009. Arquivo de texto para ida e volta de fichário e deck

- Estado: Aceito (11/12/2026, v1.10.0, completo na 1.47.0)

## Contexto

Fichários e decks são planejados fora do app e voltam para ele. O formato precisa ser legível, editável à mão e compatível com as listas do TCG Live.

## Decisão

Um arquivo de texto com uma carta por linha no formato do TCG Live (`4 Inkay DLR 68`), mais linhas `#` para o que não é carta: `# Fichário:`, `# Deck:`, `# Bolsos:`, `# Página N: título`, `# Cor:`, `# Capa:`, `# Modelo:`, `# Shield:`, `# Deckbox:`, `# Montado:`. `[x]` e `[ ]` marcam Tenho, `(vago)` é um bolso vazio, `(reverse)`, `(foil)` e `(selo: ...)` dizem a versão. O que o app copia é o que o app importa. O formato está descrito no `README.md`.

## Consequências

- Importar o arquivo de um fichário que existe deixa o fichário igual ao arquivo, sem duplicar Tenho.
- O leitor (`parseList.ts`) aceita também Liga Pokémon, Limitless e CSV.
- O formato é contrato: mudança nele precisa manter a leitura dos arquivos antigos.
- Carta japonesa ou chinesa exportada não volta na importação, porque a busca por código olha só a base internacional.
