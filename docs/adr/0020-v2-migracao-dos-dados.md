# 0020. Migração dos dados da v1 sem perda

- Estado: Proposto (28/12/2026)

## Contexto

A coleção já foi perdida uma vez por falha de gravação (ADR 0005). A v2 muda onde e como os dados são gravados (ADR 0015). Hoje as migrações são marcas soltas em `Settings` (`foilsSplit`, `printsChecked`) executadas em `App.tsx`.

## Decisão

- Mesmo pacote e mesma chave de assinatura: a v2 instala por cima da v1.
- Cada store persistido ganha número de versão e uma lista ordenada de migrações, funções puras com teste, cada uma alimentada por um exemplo de estado da versão anterior (inventado, nunca dados reais).
- Na primeira abertura depois de uma migração de formato, antes de qualquer gravação, o app guarda um backup em ZIP automático do estado antigo na pasta do app e diz onde ele está.
- Os arquivos da v1 não são apagados pela migração; ficam até duas versões depois.
- O ZIP de backup da v1 continua sendo aceito pela v2.
- Versões de teste da v2 saem como pré-release no GitHub, que o app estável não oferece (ADR 0003).

## Consequências

- Voltar atrás é possível: o backup automático e os arquivos antigos ficam no aparelho.
- A migração é a parte da v2 que mais precisa de confirmação no aparelho, com um roteiro: abrir, conferir totais, marcar, fechar, reabrir.
- Publicar pré-release exige um ajuste pequeno no workflow, feito pelo dono do repositório.
