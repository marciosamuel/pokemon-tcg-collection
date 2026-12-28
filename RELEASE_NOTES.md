Lista de torneio: a lista do deck do jeito que o organizador pede, pronta para mandar no WhatsApp ou imprimir.

- No deck, botão "Lista de torneio" (também no menu de três pontinhos)
- Seus dados ficam guardados no app: nome, Player ID, nascimento e divisão. A divisão é escolhida pelo ano de nascimento e dá para trocar
- Texto: a lista com seus dados e cada carta com a coleção e o número da edição que está no deck. "Enviar texto" abre o WhatsApp, "Copiar" copia
- Ficha oficial preenchida: a ficha de lista de deck do Play! Pokémon (modelo da temporada 2026) com seus dados, o formato Standard marcado e as cartas escritas nas linhas. Como a ficha pede, coleção, número e marca de regulação vão nos Pokémon; Treinadores e Energias vão por nome e quantidade
- PDF simples: uma folha A4 com a lista inteira em tabela, com coleção, número e marca de regulação de todas as cartas
- A ficha e o PDF têm "Enviar" (WhatsApp, e-mail, salvar) e "Imprimir"
- A ficha tem 10 linhas de Pokémon, 18 de Treinador e 4 de Energia. Deck com mais cartas diferentes que isso sai com letra menor nessa parte, para caber tudo
- A tela avisa se o deck não tem 60 cartas, se tem carta fora do Standard e se falta a marca de regulação de algum Pokémon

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
