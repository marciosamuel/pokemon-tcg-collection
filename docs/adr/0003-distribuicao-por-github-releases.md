# 0003. Distribuição por GitHub Releases e atualização dentro do app

- Estado: Aceito (10/12/2026)

## Contexto

O app não vai para a Play Store. É preciso um jeito de entregar versões novas sem cabo e sem loja.

## Decisão

O repositório é público. Push na `main` roda o workflow `Build APK`, que compila o APK de release e publica a release `vX.Y.Z` quando a versão de `package.json` ainda não tem release. O app consulta `releases/latest` na API do GitHub e oferece baixar e instalar. As novidades vêm de `RELEASE_NOTES.md`. O APK é assinado com a chave de debug padrão enquanto não houver secrets de keystore.

## Consequências

- Lançar é mudar a versão, escrever as novidades e fazer push.
- `releases/latest` ignora pré-releases, o que permite publicar versões de teste sem oferecê-las a quem usa a estável.
- Trocar a chave de assinatura obriga a desinstalar e instalar de novo: fazer backup antes e avisar.
- O arquivo do workflow só pode ser alterado pelo dono do repositório, na web.
- Um build leva cerca de 13 minutos.
