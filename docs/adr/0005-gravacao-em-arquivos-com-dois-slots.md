# 0005. Coleção gravada em arquivos próprios, com dois slots

- Estado: Aceito (13/12/2026, v1.22.1)

## Contexto

A coleção ficava no AsyncStorage, que no Android é um banco de 6 MB dividido com o cache das consultas. Quando o cache encheu o banco, as gravações da coleção passaram a falhar sem aviso e o app reabria num estado antigo. Cartas foram perdidas.

## Decisão

Cada store persistido vai para dois arquivos alternados em `Paths.document` (`.a.json` e `.b.json`), cada um começando por um contador. A gravação nunca toca o arquivo que tem o último estado bom; a leitura escolhe o arquivo inteiro de maior contador. A gravação espera 300 ms e é forçada quando o app sai da frente. Falha de gravação é mostrada com a oferta de guardar um backup. O estado antigo do AsyncStorage é lido uma vez e não é apagado. O cache continua no AsyncStorage, com limite de 64 MB e limpeza quando enche.

## Consequências

- Uma gravação interrompida não estraga a coleção.
- A coleção não tem limite de tamanho e não divide espaço com o cache.
- O estado inteiro ainda é serializado a cada mudança; isso é um problema de performance tratado no ADR 0015.
- A lógica dos slots é pura e testada (`scripts/disk-test.ts`); a gravação real só é exercitada no aparelho.
