# Funcionalidades do Pokédeck (v3.0.0)

Levantamento feito no código em 28/12/2026, na versão 1.47.1, e atualizado no mesmo dia com o que entrou até a 1.51.0. Cada item diz o que a pessoa consegue fazer e onde isso mora no código.

Ordem de importância para quem usa o app, que guia a v2:

1. Elencar as cartas que tem.
2. Guardar os decks montados, montar decks e saber o que tem e o que falta.
3. Cotar o preço das cartas.
4. Buscar cartas com facilidade para montar deck.
5. Compartilhar no WhatsApp o que tem para troca e o que procura.
6. Exportar o deck para o TCG Live.
7. Exportar para a Liga Pokémon, para comprar lá.

## 1. Navegação

- Barra de baixo com cinco abas: Início, Coleção, Buscar, Decks e Fichários. O botão voltar do Android retorna à aba anterior (`src/app/(tabs)/_layout.tsx`).
- Telas abertas por cima das abas: carta, deck, faltantes dos decks, busca com destino (deck ou bolso de fichário), importar, compartilhar, proxy, lista de torneio, editar fichário, fichário, ajustes, cotação na Liga, cotar em fila, aberturas, abertura, escanear e "o que mudou" (`src/navigation.ts`).
- Tema claro, escuro ou o do sistema.

## 2. Início (`HomeScreen`)

- Primeira abertura: três jeitos de começar (marcar por expansão, escanear, importar lista).
- Aviso de versão nova com "Baixar e instalar".
- Painel: valor da coleção pela cotação da Liga com o número de cartas sem cotação e o botão para cotá-las; três contadores que levam a faltantes dos decks, cartas para troca e cartas que procuro.
- Atalhos: escanear, abrir booster, importar lista; enviar pelo WhatsApp (pedir, trocar, vender). Ajustes no botão do topo.
- Os quatro primeiros decks e fichários como cartões de capa (a caixa e os sleeves do deck, a carta em destaque do fichário), com estado e progresso; "Ver todos" leva à aba; "Novo fichário" enquanto há menos de quatro.
- Progresso por expansão ("X de Y na coleção").
- Aviso "Cartas que podem ter sumido": cartas com cotação gravada que não estão na coleção, depois de uma gravação perdida em versão antiga.

## 3. Coleção (`CollectionScreen`, `useViewItems`)

- Visões: Todas, Na coleção, Lista de desejos, Troca e venda, e cada fichário.
- Busca por nome (em português ou inglês, sem depender de acento ou maiúscula) ou por código ("DLR 69").
- Linha de tipos para filtrar com um toque.
- Ordenar e filtrar: idioma da cópia, expansão, marca de regulação, e os filtros de carta da seção 5.
- Agrupar por expansão, com progresso de cada uma.
- Lista, ou grade de 2 a 4 cartas por linha (3.0.0, `ViewOptions.tsx`). Os filtros ligados aparecem embaixo da busca, cada um com o seu X, e "Limpar" tira todos.
- Coleção por expansão (1.51.0): ver todas as cartas ou a lista das expansões de onde elas vêm, cada expansão abrindo as suas cartas.
- Preço da cotação na miniatura; marcadores de Coleção, Troca e Desejos sobre a carta; energia básica normal aparece como "∞".
- Cada filtro (Na coleção, Lista de desejos, Troca e venda) mostra quantas cartas diferentes tem (2.1.0).
- Marcar rápido (2.1.0): com ele ligado, um toque soma 1 na coleção e aparece "Desfazer".
- Segurar uma carta abre a folha de ações da carta, a mesma na Coleção, na Buscar e no fichário: Na coleção, Lista de desejos e Para troca ou venda com contadores, pôr no deck, fichário, cotar, enviar e abrir a carta, mais as ações do lugar onde ela foi segurada (`CardActions.tsx`).
- Exportar o que está na tela: lista simples, lista com idioma, estado e preço, formato da Compra por Lista da Liga, planilha CSV, imagem e mensagem para o WhatsApp. Dá para escolher só algumas cartas.
- Botão de voltar ao topo.

## 4. Carta (`CardScreen`)

- Imagem grande (toque para ampliar), texto da carta, navegação para a carta anterior e a próxima da lista de onde veio.
- Na coleção por idioma (PT, EN, JP, ZH, KO, ES, FR, DE, IT, outro), com "+ Outro idioma".
- Lista de desejos, com quantidade. Cópia que entra na coleção desconta da Lista de desejos.
- A caminho (3.4.0): cópias compradas que ainda não chegaram. Marcar tira a quantidade da Lista de desejos, das listas de pedido guardadas e do que falta nos decks e fichários; não conta como cópia da coleção. Cópia que entra na coleção desconta primeiro do que está a caminho (menos a que sai de um booster).
- Tela Cartas a caminho (Início e Coleção): tudo o que foi comprado, com "Chegou" por carta e "Chegaram todas". Entra por ela, pela página da carta, pelos atalhos, pelo deck, por "Já comprei estas cartas" no Compartilhar e pela importação de lista.
- Para troca ou venda: quantidade, estado (M, NM, SP, MP, HP, D), acabamento e preço por carta, com "Usar a cotação".
- Outras versões da mesma carta: foil, reverse foil, segunda reverse (Heróis Excelsos), cartas com selo (30 anos, Prize Pack por série com e sem foil, 1ª Edição, pré-lançamento). Cada versão é uma carta própria, com contagem e preço próprios.
- Cotação: Liga Pokémon lida pelo app (mínimo, médio, máximo e por estado), preço digitado à mão, TCGplayer e Cardmarket convertidos para reais, link para a MYP Cards.
- Numeração da cópia da pessoa quando difere da carta do app (carta chinesa ou japonesa guardada como a internacional).
- Fichários em que a carta está, com "+ Novo fichário"; decks em que a carta está; "Adicionar a um deck".
- Compartilhar a carta (imagem e texto) ou só a foto.

## 5. Buscar (`ExploreScreen`)

- Expansões em cards, agrupadas por série, com capa, progresso e busca por nome da expansão. Prize Packs aparecem como coleções próprias, uma por série.
- Dentro da expansão: grade das cartas, "Marcar rápido" (um toque soma 1 na coleção), filtro Na coleção / Faltando, versões foil e reverse lado a lado.
- Busca por nome em qualquer idioma, por código de coleção e número ("MEG 131") ou pela numeração impressa ("068/217"). Procura na base internacional e nas asiáticas (japonês, chinês tradicional e simplificado, coreano).
- Busca pelo código da carta em chinês simplificado ("CSV4C 125", com ou sem o C final; 2.3.1): a lista da expansão na Bulbapedia diz qual é a carta, e a versão internacional entra como ZH com a numeração guardada (`chineseSets.ts`).
- Quando a base não tem a numeração, o app pergunta à Liga Pokémon e à Bulbapedia.
- Filtros (`CardFilterSheet`, `cardFilters.ts`): tipo de carta, tipo do Pokémon, energia que os ataques pedem, estágio, Mega, ex, habilidade, custo de recuo, PS, fraqueza, tipo de Treinador e de Energia, raridade, legais no Standard, na coleção ou não.
- Ordem dos resultados à escolha.
- Agrupadas ou Soltas: uma carta só para todas as versões dela, com o número de versões e a troca entre elas (`versions.ts`, `VersionsSheet.tsx`). Montar deck começa agrupado, na versão que está no deck ou de que há mais cópias, e a troca leva as cópias do deck; a Buscar começa com cada versão solta. Cada lugar lembra a escolha.
- Modos com destino: montar deck (abre nas cartas do Standard com as suas primeiro, tipos de carta e tipos de Pokémon a um toque, `builderFilters.ts`; o deck embaixo em linha ou aberto sobre a parte de baixo da tela, com cópias, faltantes e abas, `DeckTray.tsx`; um toque põe, regra das 4 cópias; com Standard ligado, que é o padrão, só entra carta válida, também pelo código e nas expansões, e impressão antiga vale enquanto a carta tem reimpressão na rotação, `legality.ts`), escolher carta para um bolso do fichário, escolher carta temporária de um bolso.
- Segurar uma expansão: abrir, marcar rápido, criar fichário master set, abrir booster dela.

- Tipos como cenários na entrada da busca, um toque para ver os Pokémon do tipo (3.0.0, `TypeScenes.tsx`).
- Cartas em lista ou em grade de 2 a 4 por linha; expansões em lista ou em grade (3.0.0).

## 6. Escanear (`ScanScreen`, `scan.ts`)

- Aberto pelo atalho do Início (saiu da barra de abas na 2.0.0 e, a pedido, não tem botão no campo de busca).
- Foto pela câmera ou da galeria; o app lê o rodapé da carta (OCR no aparelho) e procura pela numeração e pelo nome.
- Mostra o melhor resultado e as alternativas, com +1 Coleção, +1 Desejos e +1 Troca, no idioma escolhido.

## 7. Decks (`DecksScreen`, `DeckScreen`, `DeckNeedsScreen`)

- Criar deck, importar lista, duplicar, renomear, excluir.
- Capa com cor, uma ou duas cartas em destaque (ilustração recortada ou só o Pokémon), shield e deckbox com cor.
- Cartas em grade ou em lista, por Pokémon, Treinador e Energia, com abas Todas e Faltam.
- Validação: total de 60, limite de 4 cópias por nome, cartas fora do Standard, aviso das cartas que saem na próxima rotação.
- O que falta: cópias para troca ou venda não contam; deck montado reserva as cópias pela ordem de criação; deck não montado olha a coleção inteira; energia básica nunca falta; foil, reverse e carta com selo contam como a carta que reproduzem.
- Troca por edição que a pessoa tem: o app oferece trocar a carta faltante por outra impressão da mesma carta, e dá para trocar a arte à mão.
- Painel da carta dentro do deck: cópias, preço, "Adicionar 1 à coleção", ver a carta, trocar por outra versão, tirar do deck.
- Faltantes: adicionar à lista de desejos ou à coleção, pedir no WhatsApp, proxy das faltantes.
- "Exportar ou compartilhar" (2.4.0), um botão só: copiar para o TCG Live, enviar a lista, pedir as faltantes, copiar as faltantes para a Compra por Lista da Liga, lista de torneio, proxy do deck ou das faltantes, copiar com a capa e o nome (ida e volta por arquivo). O fichário e a Coleção têm o mesmo botão com as saídas deles.
- Importar para um deck que já existe: substituir tudo, só adicionar novas ou somar cópias.
- Faltantes de todos os decks: soma o que os decks pedem contra a coleção, com escolha dos decks que entram, pedido e proxy. "Copiar e abrir a Liga" (3.7.0) copia as faltantes no formato da Compra por Lista e abre a página dela. O cartão, com "Pedir as cartas" e "Imprimir proxy", está na aba Decks e no Início (`DeckNeedsCard`).
- Deck Pronto ou Em teste (1.48.0, `deckState.ts`): o deck Pronto trava a lista e ocupa as cópias; o Em teste é livre. As cartas mostram quantas cópias estão em uso em decks prontos e em teste.
- Decks favoritos (1.48.1): estrela no deck, favoritos primeiro e filtro na aba Decks.
- Lista de torneio (1.50.0, `TournamentScreen`, `tournament.ts`, `tournamentPdf.ts`): dados do jogador guardados em Ajustes, a lista como mensagem com coleção e número de cada carta, PDF A4 simples e a ficha oficial Play! Pokémon preenchida, para enviar ou imprimir.
- Lista ou grade (1.51.0): Decks, Fichários, Faltantes dos decks e Séries têm um botão que troca entre lista e grade, e cada tela guarda a escolha.
- Lista de torneio (`TournamentScreen`, `tournament.ts`, `tournamentPdf.ts`, `deckListFormImage.ts`): dados do jogador guardados nos ajustes (nome, Player ID, nascimento, divisão pelo ano de nascimento); a lista em texto com coleção e número de cada edição (enviar ou copiar); a ficha de lista de deck do Play! Pokémon da temporada 2026 preenchida por cima da figura da ficha (coleção, número e marca de regulação só nos Pokémon; lista maior que as linhas da ficha sai mais apertada); PDF simples em A4 com todas as cartas. Ficha e PDF podem ser enviados ou impressos. Avisa deck sem 60 cartas, carta fora do Standard e Pokémon sem marca de regulação.

- Linha de resumo no deck (2.1.0): quantas estão na coleção, quantas faltam e quanto custa completar pelas cotações da Liga, com o número de cartas sem cotação.

## 8. Fichários (`ListsScreen`, `BinderScreen`, `Cover.tsx`)

- Personalizado ou master set de uma expansão.
- Bolsos por página (2x2, 3x3, 3x4, 4x3, 4x4 ou colunas e linhas à escolha).
- Ordem: Pokédex, tipo, expansão, raridade, número, nome ou manual.
- Capa por tipo, cor ou carta favorita; modelo do fichário e shield com cor.
- Páginas que viram com o dedo, setas, pulo para uma página, título por página.
- Organizar: segurar um bolso e arrastar até outro, na mesma página ou em outra (na borda da tela a página vira; `usePocketDrag.ts` e `pockets.ts`), ou tocar nos dois. Mover empurra os outros, trocar de lugar não, e os dois têm Desfazer.
- Também em Organizar: tirar (deixando vago ou puxando as seguintes), bolso vago antes ou depois, trocar a carta do bolso.
- Carta temporária: outra carta ocupa o bolso até a oficial chegar; a temporária pode virar a oficial.
- Tocar em bolso vago abre a busca para aquele bolso.
- Só as que faltam, faltantes para a lista de desejos, pedir as que faltam, proxy das que faltam.
- Copiar a lista do fichário e importar lista para ele.
- Fichário automático de troca e venda (2.10.0, `kind: 'trade'`, `tradeBinder.ts`): tem as cartas com cópias para troca ou venda, sem lista própria. É criado uma vez, 4x3 e verde; excluído, não volta sozinho. Mostra preço e cópias em cada bolso e o total pedido, envia a lista de troca ou de venda na ordem dos bolsos e preenche preços vazios com a cotação. Segurar um bolso: "Troquei ou vendi 1" e "Remover da troca", com desfazer. A ordem dos bolsos pode ser organizada; as cartas novas entram no fim.

## 9. Importar (`ImportScreen`, `parseList.ts`, `resolve.ts`, `listFile.ts`)

- Colar ou abrir arquivo. Formatos: TCG Live, Liga Pokémon, Limitless e CSV (`qty,name,set,number`).
- Destino: Na coleção, Lista de desejos, A caminho, Troca, deck novo, deck existente, fichário novo ou existente.
- Arquivo de fichário ou de deck com tudo: nome, bolsos, páginas e títulos, cor, capa, modelo, shield, deckbox, montado ou não. O formato está no `README.md`.
- Versão de cada carta na linha: `(reverse)`, `(foil)`, `(selo: ...)`. `[x]` marca Na coleção, `[ ]` só coloca, `(vago)` deixa o bolso vazio.
- Antes de importar: o que foi encontrado, o que não foi, o que o arquivo traz além das cartas.
- Falha de internet não conta como carta que não existe: a linha é procurada de novo duas vezes e, se continuar sem resposta, aparece à parte com "Tentar de novo" (`NoAnswerError` em `tcgdex.ts`).
- Nome e código de cartas diferentes ("Totodile SVI 049" é Clauncher): a linha aparece num aviso com a carta do código, a do nome e "Deixar de fora". Vale a do código até a pessoa escolher. Nome em outro idioma, energia com a letra do tipo e versão (ex, Mega, V) não contam como diferença (`nameCheck.ts`).
- Em fichário existente: substituir pelo arquivo ou acrescentar no fim.

## 10. Compartilhar (`ShareScreen`)

- Quatro tipos: Lista de desejos, Para troca, Vendendo e Coleção.
- Imagem com as cartas (clara ou escura, título à escolha, dividida em várias quando a lista é longa) e mensagem pronta.
- Texto: completo, simples, personalizado (com `{lista}` e `{simples}`) ou sem texto. Modelos de abertura e fecho em Ajustes.
- O que vai de cada carta: preço, estado, idioma, acabamento, código.
- Filtrar o que vai: baralho e fichário (basta estar em um dos escolhidos), Pokémon, expansão e os mesmos filtros de carta da Coleção. Não muda a lista de origem; carta adicionada à mão vai sempre.
- Uma imagem na tela por vez; ao enviar, elas são feitas uma a uma (JPEG), com andamento e Parar.
- Editar a lista na tela (tirar, mudar quantidade, adicionar carta); a lista editada fica guardada.
- Enviar no WhatsApp, outros apps, copiar o texto, copiar para a Compra por Lista da Liga, abrir a compra na Liga, proxy destas cartas.

## 11. Proxy (`ProxyScreen`, `proxySheet.ts`, `proxy.ts`)

- Folha A4 com 3 colunas em tamanho real (63 x 88 mm), marcas de corte e régua de conferência.
- Espaço entre as cartas: sem espaço, 1 mm ou 2 mm. Colorido ou preto e branco. Idioma das cartas.
- Tirar, repetir e trocar a arte de cada carta antes de gerar o PDF.
- Entradas: deck inteiro, faltantes de um deck, faltantes de todos os decks, faltantes de um fichário, lista do compartilhar.

## 12. Cotação (`LigaQuoteScreen`, `QuoteAllScreen`, `LigaAuto.tsx`, `ligaPage.ts`, `quotes.ts`)

- O app abre a página da carta na Liga Pokémon dentro dele e lê os preços: por estado e por acabamento, com mínimo, médio e máximo.
- Cotar em fila: cartas da coleção sem preço, cotações com mais de 7 dias, Lista de desejos ou faltantes dos decks, uma após a outra, com a tela ligada e pausa quando o aparelho bloqueia.
- Verificação humana da Liga: o app para e pede que a pessoa abra a página e passe por ela. O app nunca responde a verificação.
- Cotação automática (2.11.0): até 60 cartas por vez, a cada 12 horas, com o app aberto, minimizado ou com a tela bloqueada (serviço em primeiro plano com notificação). Fechado na lista de apps recentes, para. Notificação quando a Liga pede a verificação. Desliga em Ajustes.
- Cotação manual: digitar o preço ou tocar num valor da página. O link da página fica gravado e as próximas leituras usam esse link.
- Log da cotação (3.8.0, `quoteLog.ts`): as últimas 200 tentativas, com o endereço, o resultado ou o motivo da falha e o que a página trazia. "Copiar log da cotação" em Cotações e em Ajustes. Fica só no aparelho, fora do backup.
- Preços de referência do TCGplayer e do Cardmarket em reais (câmbio do dia).
- A cotação confere idioma, estado e acabamento de cada anúncio, lê a faixa da reverse foil e marca como estimativa o preço que a página mostra em imagem (1.48.2).
- A normal, a foil e a reverse têm cada uma a sua faixa e os seus anúncios, com estado e idioma, lidos da lista que a própria página traz. Preço que a página mostra em imagem não é lido.
- Quando a Liga tem duas cartas com o mesmo nome e número, o app abre a da coleção certa.
- Uma visita à página vale para a normal, a foil e a reverse da carta; página de outra carta é recusada. O preço é sempre de NM, salvo outro estado escolhido na carta; "≈" marca o que não veio de um anúncio nesse estado. Prize Pack é lido na edição própria dele (`ed=PPPSn`) (2.5.0).

## 13. Abrir booster (`OpeningsScreen`, `OpeningScreen`)

- Registrar uma abertura: booster, blister, coleção ou combo, Elite Trainer Box, caixa de boosters, lata ou outro; boosters de cada expansão com a quantidade, quanto custou, idioma.
- "Abrir coleção com promo" (3.9.0): a carta promo é marcada à parte, entre as promos (ou em outra expansão), e a box pode ter boosters de várias expansões, cada uma a um toque. A promo entra no valor e aparece separada do que saiu dos boosters.
- Marcar as cartas que saíram tocando nelas; elas entram na coleção.
- "Valeu a pena?": valor das cartas pela cotação contra o gasto. Botão para cotar as que saíram.
- Apagar a abertura, com opção de tirar as cartas da coleção.

## 14. Gráficos (`features/insights`)

- Aberta pelo cartão de valor do Início, com quatro abas (3.2.0).
- Valor: quanto a coleção vale por dia, por que mudou (preço, cartas que entraram ou saíram, preços acertados), cartas que mais mexeram e cópias que sobram, que vão para troca de uma vez, com Desfazer.
- Gastos: registrar gasto ou venda, com o frete junto; gasto por mês e por tipo. Aberturas de booster e inscrições de torneio entram sozinhas.
- Resultado = vendido + quanto a coleção cresceu desde que o histórico começou − gasto. Achar o preço de uma carta que já era sua não conta como lucro.
- Torneios: deck, inscrição e cada rodada (oponente e V, E ou D); vitórias por deck e contra cada oponente.
- Cartas: o que sai na próxima rotação em cada deck, cópias por tipo e quanto falta nos fichários.
- Planilha: exporta tudo em um arquivo .xlsx.

## 15. Ajustes, backup e atualização (`SettingsScreen`, `backup.ts`, `updater.ts`)

- Idioma em que as cartas aparecem e idioma padrão das cópias.
- Mensagens do WhatsApp para procurar, trocar e vender.
- Backup em ZIP (exportar e restaurar), com a hora da última gravação.
- Backup automático no Google Drive (3.6.0, `features/cloud`): conectar a conta, cópia sozinha depois de mudanças (no máximo a cada 30 minutos) e ao sair do app, copiar agora, escolher uma cópia para restaurar e desligar. Ao lado dos ZIPs ficam três textos sempre atuais (coleção, decks e fichários), para ler sem o app. Um aviso aparece se ele ficar três dias parado.
- Procurar atualização, baixar e instalar o APK da release mais nova do GitHub.

## 16. Regras que valem em todo o app

- Tirar uma carta de um deck ou de um fichário mostra "Desfazer" por alguns segundos (2.0.0).
- Vibração leve ao marcar pela folha de ações e ao segurar uma carta (2.0.0).
- Na primeira abertura da 3.0.0, quem já tem cartas ou decks vê uma vez a tela "O que mudou".
- Tocar abre e segurar mostra os atalhos, em qualquer lista; todo gesto tem também um botão (3.0.0, ADR 0021).
- O número de cartas por linha é um só para todas as telas de cartas (3.0.0).

- Dados só no aparelho. Sem conta e sem servidor.
- Energia básica normal é infinita; só a foil é contada.
- Foil, reverse e carta com selo são cartas próprias, ligadas à carta que reproduzem.
- A mesma informação não aparece em várias etiquetas: quando está tudo certo, uma só ("Completo"); fora disso, só o que falta.
- Nomes de carta no idioma da tela, com busca que entende português e inglês.
- Busca única (2.4.0): o campo da Buscar acha cartas e expansões; as expansões (pelo código, pelo nome nos dois idiomas ou pela série) aparecem numa linha sobre as cartas (`matchSets.ts`, `SetHits.tsx`).
- Movimento (2.4.0): a carta abre da miniatura (`src/ui/flight.tsx`), painéis sobem, contadores pulam e o carregamento da grade tem forma de carta (`src/ui/motion.tsx`). Desligado quando o sistema pede menos movimento.
- Contraste AA dos dois temas conferido em `scripts/contrast-test.ts`.
