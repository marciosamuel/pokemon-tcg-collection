# Pokédeck

App Android pessoal para gerenciar coleção, fichários e decks de Pokémon TCG.
Feito com Expo (React Native) e TypeScript. Os dados ficam só no aparelho.

## O que faz

- Coleção com Tenho, Quero e Troca por idioma, filtros, ordenação e visão por expansão
- Fichários: personalizado ou master set, capa por tipo, cor ou carta favorita, bolsos por página
- Decks: validação de 60 cartas, aviso de rotação, faltantes, exportar no formato do TCG Live
- Importar listas do TCG Live, Liga Pokémon, Limitless ou CSV
- Compartilhar imagem e mensagem no WhatsApp, proxy em PDF (A4, 3 colunas em tamanho real, 1 mm entre as cartas)
- Scanner por foto (OCR do rodapé da carta), preços de referência, links para Liga Pokémon e MYP Cards
- Backup em ZIP e atualização pelo próprio app (GitHub Releases)

## Formato dos arquivos de importação

Além das listas do TCG Live, da Liga Pokémon e de CSV (`qty,name,set,number`), um arquivo de texto pode descrever um fichário inteiro:

```
# Fichário: Dark
# Bolsos: 4x3
# Página 1
[x] 1 Umbreon ex 30C 92
[ ] 1 Murkrow 30C 93
(vago)
```

- `# Fichário: Nome` ou `# Deck: Nome` escolhe o destino. `# Bolsos: colunas x linhas` ajusta a página.
- `[x]` marca a carta como Tenho, `[ ]` só coloca no fichário, `(vago)` deixa o bolso vazio.
- Importar um arquivo com o nome de um fichário que já existe atualiza esse fichário ("Substituir pelo arquivo"): páginas e ordem ficam iguais ao arquivo e o Tenho não é duplicado. Com `# Deck: Nome` de um deck que já existe, a lista do deck é trocada.
- No fichário, "Copiar lista do fichário" gera esse mesmo formato; no deck, "Exportar ou compartilhar" tem "Copiar com a capa e o nome do deck".
- Outras linhas com `#` ou `//` são comentários.

## Como gerar uma versão nova

1. Mude `version` no `package.json` e escreva as novidades em `RELEASE_NOTES.md`.
2. Faça push na `main`. O workflow `Build APK` compila, cria a release `vX.Y.Z` e anexa o APK.
3. O app instalado encontra a release e oferece a atualização na tela inicial.

O APK é assinado com a chave de debug padrão, a menos que os secrets `ANDROID_KEYSTORE_BASE64`,
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` e `ANDROID_KEY_PASSWORD` existam no repositório.
Trocar de chave exige desinstalar e instalar de novo (use o backup em ZIP antes).

## Documentação

A pasta [docs/](docs/README.md) tem a lista de todas as funcionalidades, a arquitetura, os registros de decisão (ADR) e o plano da versão 2.

## Desenvolvimento

```bash
npm install
npm run check                          # tipos, lint e testes de lógica
npm test -- deck                       # só os testes com "deck" no nome
npx expo prebuild --platform android   # gera a pasta android/
npx expo run:android                   # precisa do Android SDK
```

Dados e imagens das cartas vêm da [TCGdex](https://tcgdex.dev). Para numerações que a TCGdex não tem (expansões do chinês simplificado), o app consulta na hora as listas de expansão da [Bulbapedia](https://bulbapedia.bulbagarden.net) (CC BY-NC-SA), sem guardar esses dados no repositório. App não oficial, sem vínculo com
The Pokémon Company, Nintendo, Creatures ou GAME FREAK.
