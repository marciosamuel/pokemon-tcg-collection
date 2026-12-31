# 0018. Nova organização das abas e das ações da carta

- Estado: Aceito (28/12/2026). Os detalhes são fechados no protótipo.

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

## Nota de implementação (28/12/2026, v2.0.0)

Feito na 2.0.0:

- Abas Início, Coleção, Buscar, Decks, Fichários. Escanear virou tela aberta por cima, com atalho no Início. O botão de escanear dentro do campo de busca chegou a ser feito e foi retirado antes de sair, a pedido de quem usa o app ("não uso muito essa funcionalidade").
- Início como painel, no desenho do protótipo aprovado.
- Folha única de ações da carta (`src/features/cards/CardActions.tsx`), aberta ao segurar a carta na Coleção, na Buscar e no fichário.
- "Desfazer" ao tirar carta de deck e de fichário. As confirmações que ficaram são as de excluir e restaurar.
- Tela "O que mudou de lugar", uma vez, para quem já tinha dados.

Fica para as versões seguintes: marcar rápido em qualquer grade, busca única com expansões na mesma tela, montar deck com busca e deck juntos, um botão só de exportar e compartilhar por tela.

Feito na 2.4.0: busca única com expansões, montar deck com busca e deck na mesma tela, e um botão só de exportar e compartilhar no deck, no fichário e na Coleção. Os cartões e a tela de faltantes de todos os decks ficaram com "Pedir" e "Proxy" à vista, como pedido na 2.2.1. Contrapartida: copiar para o TCG Live passou de um toque no fim da tela do deck para dois no começo dela.
