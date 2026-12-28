# 0010. Testes de lógica em scripts e teste de tela no navegador

- Estado: Aceito (10/12/2026). O ADR 0019 propõe ampliar.

## Contexto

Não há aparelho nem emulador no ambiente onde o código é escrito, e a TCGdex é bloqueada lá.

## Decisão

Regras ficam em funções puras, testadas por scripts rodados com `npx tsx` (`scripts/*-test.ts`). As telas são conferidas exportando o app para a web e percorrendo-o com o Playwright, com as APIs simuladas (`scripts/smoke-web.mjs`). O workflow de build confere só os tipos.

## Consequências

- Cada regra nova pede uma função pura e um teste.
- O teste de tela pega erro de fluxo e de desenho, e gera as capturas mostradas a quem usa o app.
- Nada que depende do Android é coberto: memória, bitmap, WebView, OCR, gravação em arquivo. Essas partes precisam de confirmação no aparelho.
- Os testes não rodam sozinhos no pull request.
