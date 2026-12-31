# Plano da versão 2 do Pokédeck

Escrito em 28/12/2026, sobre a versão 1.47.1, e aprovado no mesmo dia com as quatro decisões como propostas: reforma incremental, Expo Router, abas novas e protótipo antes do código da fase 3.

## Objetivo

O mesmo app, com tudo o que ele faz hoje ([funcionalidades.md](../funcionalidades.md)), mais rápido, mais fácil de usar e mais bonito. Sem perder dados e sem parar os pedidos do dia a dia.

## O que muda

### Performance

| Hoje | Na v2 | ADR |
| --- | --- | --- |
| Um toque de +1 serializa a coleção inteira | Cada parte grava só o seu arquivo | [0015](../adr/0015-v2-estado-por-dominio-e-catalogo-em-sqlite.md) |
| Navegar na busca refaz as contas da Coleção, do Início e dos decks | Catálogo de cartas fora do estado, num banco SQLite | 0015 |
| Cache de consultas no AsyncStorage, que já encheu | Cache no SQLite | 0015 |
| Grades com `FlatList`, células refeitas a cada mudança | FlashList e célula de carta memoizada | [0016](../adr/0016-v2-listas-e-renderizacao.md) |
| Telas longas montam tudo de uma vez | Listas com seções, só o que está à vista | 0016 |
| Animações na thread de JavaScript | Reanimated e Gesture Handler | 0016 |

Metas, medidas no aparelho: abrir na Coleção em até 2 s com 1.000 cartas, rolagem sem engasgo numa expansão de 250 cartas, resposta a um toque em até 100 ms.

### Usabilidade

| Hoje | Na v2 | ADR |
| --- | --- | --- |
| Fichários atrás do Início; Escanear no centro da barra | Abas Início, Coleção, Buscar, Decks, Fichários; escanear dentro da busca | [0018](../adr/0018-v2-navegacao-e-fluxos.md) |
| A mesma ação em quatro lugares diferentes | Uma folha de ações da carta, igual em todo o app | 0018 |
| Marcar rápido só dentro da expansão | Marcar rápido em qualquer grade | 0018 |
| Confirmações que interrompem | "Desfazer" para o que pode ser desfeito | 0018 |
| Exportar e compartilhar em menus separados | Um botão por tela, com todos os destinos | 0018 |
| Início com atalhos | Início como painel: valor, cotações pendentes, faltantes dos decks, troca e procura | 0018 |

### Design

| Hoje | Na v2 | ADR |
| --- | --- | --- |
| Cores, espaços e raios escritos em cada tela | Tokens e componentes base num lugar só | [0017](../adr/0017-v2-sistema-de-design.md) |
| Cada tela com seu cabeçalho, vazio e carregamento | Cabeçalho, estado vazio e esqueleto padronizados | 0017 |
| Sem movimento e sem vibração | Carta que abre da miniatura, página que vira, vibração leve ao marcar | 0017 |
| Identidade azul-noite, amarelo e tipos | Mantida e reforçada: gradientes por tipo, capas, brilho de foil | 0017 |

## Fases

Cada fase vai para a `main` em pull requests pequenos e termina com: tipos, lint e testes passando, teste de tela passando, lista de funcionalidades conferida e roteiro de conferência no aparelho. As fases 0 a 2 saem como 1.5x e não mudam o que se vê. A 2.0.0 é a fase 3.

### Fase 0. Rede de proteção

- ESLint, testes de lógica num executor com `npm test`, teste de tela dividido por funcionalidade, capturas de referência das telas principais ([0019](../adr/0019-v2-qualidade-lint-e-testes.md)).
- Workflow de conferência em pull request (criado pelo dono do repositório, na web).
- Protótipo visual das telas principais da v2 (Início, Coleção, carta, deck, fichário, busca) para aprovação. Corre em paralelo e não bloqueia as fases 1 e 2.

### Fase 1. Reorganização, sem mudar o comportamento

- Pastas por funcionalidade, telas divididas, regras em funções puras ([0013](../adr/0013-v2-codigo-por-funcionalidade.md)).
- Expo Router, se aprovado ([0014](../adr/0014-v2-expo-router.md)).
- Começa só com as três frentes abertas hoje na `main` (decks Pronto e Em teste, visão em grade e Coleção por edição, lista oficial de torneio).

### Fase 2. Dados e performance

- Stores por domínio, catálogo e cache em SQLite, migração com backup automático ([0015](../adr/0015-v2-estado-por-dominio-e-catalogo-em-sqlite.md), [0020](../adr/0020-v2-migracao-dos-dados.md)).
- FlashList, célula de carta memoizada, seletores estreitos, telas longas em lista ([0016](../adr/0016-v2-listas-e-renderizacao.md)).
- Sai primeiro como pré-release, para conferir a migração no aparelho antes de virar a versão estável.

### Fase 3. Visual e navegação novos (2.0.0)

- Tokens e componentes base; todas as telas redesenhadas sobre eles ([0017](../adr/0017-v2-sistema-de-design.md)).
- Abas novas, folha de ações da carta, Início como painel, busca única, "Desfazer" ([0018](../adr/0018-v2-navegacao-e-fluxos.md)).
- Movimento e vibração.
- Tela curta de "o que mudou de lugar" na primeira abertura.

### Fase 4. Acabamento

- Montar deck com busca e deck na mesma tela.
- Ajustes finos com o uso: o que ficou lento, escondido ou estranho no aparelho.
- Revisão de acessibilidade e do tema claro.

## O que foi decidido

1. **Caminho**: reforma incremental (proposto) ou reescrita do zero ([0012](../adr/0012-v2-reforma-incremental.md)).
2. **Expo Router**: migrar (proposto) ou manter React Navigation ([0014](../adr/0014-v2-expo-router.md)).
3. **Abas**: Fichários ganha aba e Escanear sai do centro da barra ([0018](../adr/0018-v2-navegacao-e-fluxos.md)).
4. **Protótipo**: aprovar o visual num protótipo antes do código da fase 3.

## Riscos

| Risco | Como é tratado |
| --- | --- |
| Perder dados na migração | Backup automático antes, arquivos antigos mantidos, pré-release, roteiro no aparelho (0020) |
| Quebrar o que existe | Rede de proteção da fase 0, fases pequenas, lista de funcionalidades conferida |
| O que só aparece no Android | Roteiro de conferência no aparelho por fase; limite de bitmap do SVG mantido (0011) |
| Conflito com outras frentes | Fase 1 só começa com tudo na `main`; durante ela, pedidos novos entram entre os passos |
| Workflow que só o dono altera | Os dois ajustes (conferência em PR, pré-release) vêm prontos para colar na web |

## Fora da v2

Conta, servidor e sincronização entre aparelhos (ADR 0002), iOS (ADR 0001) e Play Store (ADR 0003) continuam fora. Qualquer um deles pede um ADR novo.

## Andamento

| Versão | O que entrou |
| --- | --- |
| 1.52.0 | Fase 1: código em pastas por funcionalidade |
| 1.53.0 | Fase 1: Expo Router |
| 1.54.0 | Fase 2: gravação adiada, `upsertCards` sem mudança não redesenha |
| 2.0.0 | Fase 3: abas novas, Início como painel, folha única de ações da carta, Desfazer, vibração, tokens, "O que mudou de lugar" |
| 2.1.0 | Grade reciclada com célula única na Coleção e na Buscar; capas nos cartões do Início; contagem nos filtros e Marcar rápido na Coleção; resumo com custo no deck |
| 2.4.0 | Montar deck com busca e deck na mesma tela; busca única com expansões; um botão só de exportar e compartilhar; carta que abre da miniatura, painéis e contadores com movimento, carregamento em forma de carta; contraste AA, rótulos e áreas de toque |

Mudanças de rota em relação ao plano, com o motivo:

- **Dividir as telas grandes** (fase 1) passa a ser feito tela a tela, junto com o redesenho de cada uma na fase 3, para não reescrever duas vezes o mesmo arquivo.
- **Jest** (fase 1) fica para quando houver teste de componente; os testes de lógica seguem em `npm test`.
- **Arquivo por domínio e catálogo em SQLite** (fase 2) esperam uma medição no aparelho: a gravação adiada já tirou o custo por toque, e essas duas mexem na gravação (ver nota no ADR 0015).
- **Abas congeladas** entraram na 1.54.0 e saíram na 2.0.0: no aparelho a troca de abas ficou lenta.
- **Escanear dentro da busca** foi retirado a pedido; escanear é um atalho do Início.

- **Movimento com o `Animated` do React Native**, e não com o Reanimated: roda na thread nativa do mesmo jeito para o que o app anima (posição, escala, opacidade), e a transição de elemento compartilhado do Reanimated ainda é experimental no Android. A página do fichário já virava com o dedo e ficou como estava.

Os itens do plano estão entregues, menos os que esperam medição no aparelho: arquivo por domínio e catálogo em SQLite. A conferência da 2.4.0 no aparelho (fluidez, leitor de tela, animação de abrir a carta) ainda está por fazer.
