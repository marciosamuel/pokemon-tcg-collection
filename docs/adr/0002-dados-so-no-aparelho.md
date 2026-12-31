# 0002. Dados só no aparelho, com backup em ZIP

- Estado: Aceito (10/12/2026). O [0022](0022-backup-no-google-drive.md) acrescenta uma cópia automática no Google Drive de quem quiser

## Contexto

O app guarda a coleção de uma pessoa. Conta, servidor e sincronização trariam custo, manutenção e cuidado com dados pessoais para um app de um usuário só. O repositório é público.

## Decisão

Tudo fica no armazenamento do próprio app. Não há login nem servidor. A cópia de segurança é um ZIP exportado e restaurado em Ajustes. Nenhum dado de coleção entra no repositório.

## Consequências

- O app funciona sem conta e não expõe dados.
- Trocar de aparelho ou reinstalar depende do backup em ZIP; perder o aparelho sem backup perde a coleção.
- Não há sincronização entre aparelhos. Se um dia for pedida, é um ADR novo.
- Falha de gravação precisa ser dita em voz alta, porque não há segunda cópia (ver ADR 0005).
