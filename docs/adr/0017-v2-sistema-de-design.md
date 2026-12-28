# 0017. Sistema de design com tokens, movimento e toque

- Estado: Aceito (28/12/2026). Evolui o ADR 0011.

## Contexto

A identidade aprovada (azul-noite, amarelo, cores dos tipos) vale. O que falta é consistência: cores fora da paleta, espaçamentos, raios e tamanhos de texto estão escritos em cada tela, e cada tela resolve cabeçalho, estado vazio e carregamento do seu jeito. Não há movimento nem resposta tátil.

## Decisão

- **Tokens** num lugar só: cores por papel (fundo, superfície, texto, destaque, perigo, sucesso, tipos de energia), escala de espaço (4, 8, 12, 16, 24, 32), raios, elevação, escala de texto com Space Grotesk nos títulos.
- **Componentes base** em `src/ui/`: botão, chip, campo, folha de baixo, diálogo, cabeçalho de tela, seção, estado vazio, esqueleto de carregamento, célula de carta, capa, barra de progresso, etiqueta de preço, aviso com "Desfazer".
- **Movimento** com função: carta que abre a partir da miniatura, página de fichário que vira, folha que sobe, número que muda. Curto (150 a 250 ms) e desligado quando o sistema pede menos movimento.
- **Toque**: vibração leve ao marcar Tenho, ao pôr carta no deck e ao completar um deck.
- **Acessibilidade**: contraste AA nos dois temas, alvo de toque de 48 dp, rótulo em todo botão de ícone, texto que respeita o tamanho de fonte do sistema.
- **Cara de Pokémon** mantida e reforçada: gradientes por tipo, padrão de energia, capas com a carta em destaque, brilho de foil.
- O visual é aprovado num protótipo das telas principais antes de virar código.

## Consequências

- As telas ficam coerentes e uma mudança de visual passa a ser feita num lugar só.
- A fase de design reescreve o desenho de todas as telas; por isso vem depois da reorganização (ADR 0013), quando as telas já são pequenas.
- Entra o `expo-haptics`.

## Nota de implementação (28/12/2026, v2.0.0)

- Tokens em `src/ui/tokens.ts` (espaço, raio, tamanhos de texto, alvo de toque, margem de tela). As telas novas da 2.0.0 (Início, folha de ações, "O que mudou de lugar") só usam esses valores; as demais migram quando forem redesenhadas.
- Vibração em `src/ui/haptics.ts` (`expo-haptics`): leve ao marcar, média ao segurar.
- Aviso com "Desfazer": `toastUndo` em `src/ui/Dialog.tsx`.
- Fica para as versões seguintes: Deck, Fichário, Coleção e Buscar no desenho do protótipo, célula de carta única, esqueleto de carregamento e movimento.

