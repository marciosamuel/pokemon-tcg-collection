# Documentação do Pokédeck

Retrato do app na versão 1.47.1 (28/12/2026) e o plano da versão 2.

| Documento | Para que serve |
| --- | --- |
| [funcionalidades.md](funcionalidades.md) | Tudo o que o app faz hoje, tela por tela. É a lista de conferência da v2: nada daqui pode sumir sem decisão. |
| [arquitetura.md](arquitetura.md) | Como o app é feito hoje: pastas, dados, gravação, fontes externas, build e testes. |
| [adr/](adr/README.md) | Registros de decisão (ADR). De 0001 a 0011, o que já foi decidido e vale. De 0012 em diante, o que foi decidido para a v2 e ainda não está no código. |
| [v2/plano.md](v2/plano.md) | O plano da v2 em fases: o que muda em performance, usabilidade e design, e o que precisa ser decidido antes. |

## Como manter

- Funcionalidade nova ou mudada entra em `funcionalidades.md` no mesmo pull request do código.
- Decisão que muda a estrutura, uma dependência, o formato dos dados ou uma regra do app ganha um ADR novo. ADR aceito não é reescrito: um novo o substitui e o antigo passa a "Substituído por".
- Nenhum dado da coleção de quem usa o app entra neste repositório, que é público.
