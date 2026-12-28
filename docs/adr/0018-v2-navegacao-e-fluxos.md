# 0018. Nova organização das abas e das ações da carta

- Estado: Proposto (28/12/2026). Os detalhes são fechados no protótipo.

## Contexto

Pela ordem de uso (ver `funcionalidades.md`): elencar cartas, decks, cotar, buscar, compartilhar, exportar. Hoje:

- Fichários não têm aba; ficam atrás do Início.
- Escanear ocupa o centro da barra, embora não esteja entre os usos principais.
- A mesma ação mora em lugares diferentes: segurar a carta, menu de três pontos, botão na página da carta, painel no deck.
- Cotação e compartilhar estão espalhados em atalhos do Início e menus de exportar.
- Confirmações interrompem ("Excluir?", "Marcar como Tenho?") onde um "Desfazer" bastaria.

## Decisão

- **Abas**: Início, Coleção, Buscar, Decks, Fichários. Escanear vira um botão dentro do campo de busca e um atalho no Início.
- **Início** como painel: valor da coleção e cotações pendentes, o que falta para os decks, o que está para troca e o que se procura, com um toque para compartilhar.
- **Uma folha de ações da carta**, igual em todo lugar (Coleção, busca, deck, fichário): Tenho por versão e idioma, Quero, Troca, deck, fichário, cotar, compartilhar. Segurar a carta abre essa folha; tocar abre a carta.
- **Marcar rápido** disponível em qualquer grade, não só dentro da expansão.
- **Busca única** no topo de Buscar: nome, código, numeração e expansão no mesmo campo, com os filtros numa folha e os filtros ativos visíveis como chips.
- **Montar deck** com a busca e o deck na mesma tela, como no TCG Live.
- **Desfazer** no lugar de confirmar, para o que pode ser desfeito; confirmação só para excluir deck, fichário e restaurar backup.
- **Exportar e compartilhar** num botão só por tela, com os destinos (WhatsApp, TCG Live, Liga, CSV, proxy) na mesma folha.

## Consequências

- Menos lugares para procurar a mesma coisa; os usos principais a um ou dois toques.
- Quem já usa o app vai encontrar coisas em outro lugar: a 2.0.0 abre com uma tela curta de "o que mudou de lugar".
- Nenhuma funcionalidade é retirada sem decisão registrada; a lista de `funcionalidades.md` é conferida item por item.
