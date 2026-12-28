# 0019. Lint, testes automáticos e conferência no pull request

- Estado: Aceito (28/12/2026). Amplia o ADR 0010.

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

## Nota de implementação (28/12/2026, fase 0)

- Lint: `eslint.config.js` com `eslint-config-expo`. As regras que o React Compiler pede (`set-state-in-effect`, `refs`, `static-components`, `purity`, `immutability`, `use-memo`) ficam como aviso até as telas serem divididas (ADR 0013) e o compilador ser ligado (ADR 0016); depois viram erro. `react/no-unescaped-entities` está desligada, porque o texto vai em `<Text>`.
- Testes: `npm test` roda todos os `scripts/*-test.ts` por `scripts/run-tests.mjs`; `npm test -- deck` roda só os que têm "deck" no nome. A passagem para o Jest fica para a fase 1, quando os testes mudam de pasta junto com o código, para não bater com os pull requests abertos em outras frentes.
- `npm run check` roda tipos, lint e testes.
- O workflow de conferência em pull request é um arquivo à parte (`.github/workflows/check.yml`), criado pelo dono do repositório.
