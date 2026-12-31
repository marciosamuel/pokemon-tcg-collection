# Registros de decisão (ADR)

Cada arquivo registra uma decisão: o contexto, o que foi decidido e o que isso custa. Estados: **Aceito** (vale), **Proposto** (espera aprovação), **Substituído por NNNN**.

## Decisões que já valem

| Nº | Decisão |
| --- | --- |
| [0001](0001-expo-react-native-typescript.md) | Expo, React Native e TypeScript, só para Android |
| [0002](0002-dados-so-no-aparelho.md) | Dados só no aparelho, com backup em ZIP |
| [0003](0003-distribuicao-por-github-releases.md) | Distribuição por GitHub Releases e atualização dentro do app |
| [0004](0004-tcgdex-e-fontes-reserva.md) | TCGdex como base de cartas, com fontes reserva |
| [0005](0005-gravacao-em-arquivos-com-dois-slots.md) | Coleção gravada em arquivos próprios, com dois slots |
| [0006](0006-cotacao-da-liga-lida-no-aparelho.md) | Cotação da Liga lida no aparelho, sem responder verificação |
| [0007](0007-acabamentos-e-selos-como-cartas.md) | Foil, reverse e selo como cartas próprias |
| [0008](0008-regras-de-posse-nos-decks.md) | Regras de posse das cópias nos decks |
| [0009](0009-arquivo-de-texto-para-ida-e-volta.md) | Arquivo de texto para ida e volta de fichário e deck |
| [0010](0010-testes-de-logica-e-de-tela.md) | Testes de lógica em scripts e teste de tela no navegador |
| [0011](0011-identidade-visual.md) | Identidade visual e limite para SVG de fundo |

## Decisões da v2 (aceitas em 28/12/2026, ainda não implementadas)

| Nº | Decisão | Fase do plano |
| --- | --- | --- |
| [0012](0012-v2-reforma-incremental.md) | Reforma incremental na `main`, sem reescrever do zero | todas |
| [0013](0013-v2-codigo-por-funcionalidade.md) | Código organizado por funcionalidade e telas pequenas | 1 |
| [0014](0014-v2-expo-router.md) | Navegação com Expo Router | 1 |
| [0015](0015-v2-estado-por-dominio-e-catalogo-em-sqlite.md) | Estado por domínio e catálogo de cartas em SQLite | 2 |
| [0016](0016-v2-listas-e-renderizacao.md) | Listas recicladas, células memoizadas e seletores estreitos | 2 |
| [0017](0017-v2-sistema-de-design.md) | Sistema de design com tokens, movimento e toque | 3 |
| [0018](0018-v2-navegacao-e-fluxos.md) | Nova organização das abas e das ações da carta | 3 e 4 |
| [0019](0019-v2-qualidade-lint-e-testes.md) | Lint, testes automáticos e conferência no pull request | 0 |
| [0020](0020-v2-migracao-dos-dados.md) | Migração dos dados da v1 sem perda | 2 |
| [0021](0021-v3-visual-e-gestos.md) | Visual da v3 (cada tipo é um lugar), gestos, grade e filtros | v3 |
| [0022](0022-backup-no-google-drive.md) | Backup automático no Google Drive da própria pessoa | 3.2.0 |
