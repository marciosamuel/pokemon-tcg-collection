Ver em grade o que antes só aparecia em lista, e a Coleção por edição.

- Decks, Fichários, Faltantes dos decks e Séries (em Buscar) ganharam um botão no alto, à direita, que troca entre lista e grade. Cada tela guarda a escolha
- Decks em grade: a capa do deck em cima, com o nome, quantas cartas tem e quantas faltam
- Fichários em grade: a capa de cada fichário, como no Início. Segure para editar e ver as outras opções
- Faltantes dos decks em grade: a figura de cada carta com "Faltam 2 de 4" embaixo
- Coleção: embaixo de Todas, Tenho, Quero e Troca há "Todas as cartas" e "Por edição". Por edição mostra as edições das suas cartas, a mais nova primeiro, com o quanto você tem de cada uma
- Toque numa edição para ver só as suas cartas dela. "Edições", no alto, volta para a lista, e o botão de voltar do celular também
- A busca, os filtros e as abas Tenho, Quero e Troca valem para as edições: em Quero aparecem só as edições que têm carta que você procura
- Exportar e compartilhar de dentro de uma edição levam só as cartas dela

Continua valendo o que veio na 1.47.1:

Correção: importar lista em fichário que já tem cartas.

- O botão de importar só aparecia no fichário vazio. Agora o fichário com cartas tem "Importar lista" em cima, ao lado de Organizar, e "Importar lista para este fichário" embaixo das páginas
- Arquivo aberto de dentro de um fichário vai para esse fichário, mesmo que o arquivo use outro nome. Com "# Fichário:", o fichário fica igual ao arquivo e passa a ter o nome, a cor, a capa e as páginas dele
- O mesmo no deck: arquivo com "# Deck:" importado de dentro de um deck troca a lista e o nome
- Lista simples, sem "# Fichário:", entra depois das cartas que já estão no fichário
- Lista grande em fichário entra de uma vez só, sem gravar a coleção a cada carta (era lento e podia travar)
- No arquivo, shield, deckbox e modelo do fichário podem ser só a cor: "# Shield: #D4283C". Nome e modelo não são necessários

Continua valendo o que veio na 1.47.0:

O arquivo de um fichário ou de um deck agora leva tudo: nome, páginas, cor, capa, modelo, shield e o título de cada página. Importar o arquivo monta o fichário inteiro, e copiar a lista devolve tudo igual.

Fichário pelo arquivo:
- Arquivo de um fichário que ainda não existe cria o fichário ao importar, sem botão a mais. Antes, sem tocar em "Criar fichário", as cartas iam para Tenho
- Novas linhas no começo do arquivo: "# Cor: #2F7FD8", "# Capa: Totodile ASC 41", "# Modelo: Vault X 9-Pocket" e "# Shield: Dragon Shield"
- "# Página 3: Croconaw" dá título à página. O título aparece no fichário, embaixo do número da página, e no menu de ir para a página
- Dá para escrever ou trocar o título da página no app: em Organizar, no campo "Título da página"
- "Copiar lista do fichário" escreve tudo isso e também a versão de cada carta: "(reverse)", "(foil)" e "(selo: 1st Edition)". Na 1.46.0 a lista copiada perdia a versão

Deck pelo arquivo:
- O arquivo do deck aceita "# Cor:", "# Capa:", "# Capa 2:", "# Estilo da capa: pokemon", "# Shield:", "# Deckbox:" e "# Montado: não"
- "Copiar lista com o nome do deck" escreve essas linhas, e importar de volta deixa o deck igual

Proxy para o fichário:
- Botão "Proxy das que faltam" no fichário: abre a folha de proxy com as cartas que você ainda não tem, na ordem dos bolsos, para imprimir e preencher o fichário até a carta de verdade chegar
- Na folha dá para tirar cartas e trocar a arte antes de gerar o PDF, como no proxy do deck

Antes de importar, a tela diz o que o arquivo traz além das cartas (cor, capa, modelo, títulos de página) e avisa se não achou a carta da capa.

Imagem das cartas:
- Cartas de McDonald's e de Trainer Kit, que vinham sem imagem, agora buscam a figura em mais duas fontes (o acervo da Pokémon TCG API e a Bulbapedia). Vale para a tela, para o fichário e para o proxy
- Carta com selo (Prize Pack, 1ª Edição, pré-lançamento) mostra o selo desenhado sobre a figura, no canto da arte, para dar para diferenciar de relance
- O brilho da foil e da reverse ficou mais forte

Heróis Excelsos (Ascended Heroes):
- Cada Pokémon que não é ex tem duas reverse: a do padrão de Energia e a do padrão de bola (ou do R, nos Pokémon da Equipe Rocket). As duas aparecem na Buscar, em Abrir booster e em "Outras versões" da carta
- Em uma lista, "(selo: Reverse Friend Ball)" marca a segunda reverse com o nome do padrão dela
