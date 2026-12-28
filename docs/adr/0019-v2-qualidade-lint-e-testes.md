# 0019. Lint, testes automáticos e conferência no pull request

- Estado: Proposto (28/12/2026). Amplia o ADR 0010.

## Contexto

Os testes existem, mas são scripts soltos rodados à mão. Não há lint. O workflow só confere os tipos, e só depois do push na `main`. Uma reforma grande precisa de rede de proteção antes de começar.

## Decisão

- ESLint com a configuração do Expo (`npx expo lint`), com as regras de hooks do React ligadas.
- Os scripts `scripts/*-test.ts` passam para um executor de testes (Jest com o preset do Expo, como o guia de testes do Expo indica), com `npm test`.
- O teste de tela continua, dividido por funcionalidade, e ganha comparação de capturas das telas principais nos dois temas.
- Um workflow de conferência em pull request: tipos, lint, testes de lógica e teste de tela. O arquivo do workflow é criado pelo dono do repositório, na web.
- Roteiro de conferência no aparelho por fase (`docs/v2/`), para o que o navegador não cobre.

## Consequências

- Cada fase da v2 tem como provar que não quebrou o que existia.
- A primeira rodada do lint vai apontar muita coisa; o que não for erro real é ajustado na configuração, sem reescrever código só para agradar a regra.
- O build de release continua igual.
