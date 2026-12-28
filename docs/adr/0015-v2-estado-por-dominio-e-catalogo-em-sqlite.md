# 0015. Estado por domínio e catálogo de cartas em SQLite

- Estado: Aceito (28/12/2026)

## Contexto

Um store só guarda as cartas (dados da TCGdex), as cópias, os estados, os fichários, os decks e os ajustes. Três efeitos:

1. Cada mudança, até um +1, serializa tudo em JSON.
2. A busca grava no store as cartas que passam pela tela. Como telas e hooks assinam o mapa inteiro de cartas, cada página de resultados refaz as contas da Coleção, do Início e dos decks.
3. O cache das consultas mora no AsyncStorage, que já encheu uma vez (ADR 0005).

## Decisão

- Separar o que é da pessoa do que é catálogo.
  - **Dados da pessoa**: stores por domínio (`collection`, `binders`, `decks`, `settings`, `quotes`, `openings`), cada um no seu par de arquivos, no esquema de dois slots do ADR 0005. Uma mudança num deck grava só os decks.
  - **Catálogo** (cartas, expansões, nomes locais, respostas das consultas): banco SQLite pelo `expo-sqlite`, fora do estado do React. As telas pedem as cartas de que precisam por id; um cache em memória pequeno serve as que estão na tela.
- O cache de consultas sai do AsyncStorage e vai para o mesmo banco (o `expo-sqlite/kv-store` é um substituto direto do AsyncStorage, com leitura síncrona).
- Índices derivados (cópias por carta, cartas por fichário, uso nos decks) são calculados uma vez por mudança, em seletores memoizados, e não a cada tela.
- O backup em ZIP continua levando só os dados da pessoa e as cartas que eles citam.

## Consequências

- Marcar uma carta deixa de custar proporcional ao tamanho da coleção.
- Navegar na busca não mexe mais nas outras telas.
- É a mudança mais delicada da v2, porque toca na gravação. Exige a migração do ADR 0020, backup automático antes e confirmação no aparelho.
- Os dados da pessoa não vão para o SQLite: os arquivos com dois slots já provaram resistir a gravação interrompida e são simples de levar no backup.
- A exportação para a web (teste de tela) precisa do `expo-sqlite` na web ou de um catálogo em memória para o teste.

## Nota de implementação (28/12/2026, v1.54.0)

Primeiro passo, sem mudar o formato dos arquivos e portanto sem migração:

- O estado só é serializado quando o arquivo é escrito (`lazyStorage` em `src/store/storage.ts`, 300 ms depois da última mudança ou quando o app sai da frente). Antes, cada mudança escolhia as cartas a guardar e serializava tudo. As cartas a guardar (`keptCards`) também são escolhidas só na hora de escrever.
- `upsertCards` não troca o mapa de cartas quando o que chega não traz nada novo (`src/store/cardMerge.ts`). Passar por uma lista de cartas já conhecidas deixa de redesenhar as telas que leem as cartas.
- As abas fora de vista ficam congeladas (`freezeOnBlur`) e só redesenham ao voltar. Retirado na 2.0.0: no aparelho a troca de abas ficou lenta e travada, porque acordar uma aba congelada redesenha a tela inteira de uma vez.

Ficam para depois de uma medição no aparelho, porque mexem na gravação e o ganho depende do tamanho real da coleção: um arquivo por domínio e o catálogo em SQLite. Com a serialização adiada, o custo de um toque já não depende do tamanho da coleção; se a medição mostrar que a escrita do arquivo inteiro ainda pesa, o passo seguinte é o arquivo por domínio, com a migração do ADR 0020.

