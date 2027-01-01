# 0022. Backup automático no Google Drive da própria pessoa

- Estado: Aceito (31/12/2026)

## Contexto

O único backup era um ZIP exportado à mão (ADR 0002). Perder o aparelho perdia tudo o que veio depois do último ZIP. Um servidor nosso, como o Firebase, pediria conta própria, regras de acesso e cuidado com dados de outras pessoas. O repositório é público e o APK é assinado com a chave de debug padrão.

## Decisão

- O app manda o mesmo ZIP do backup, comprimido, para a pasta "Pokédeck" no Google Drive de quem conectar a conta. O aparelho continua sendo a base; a nuvem é cópia, não sincronização.
- A permissão é só `drive.file`: o app vê apenas o que ele criou. Ela não é das permissões sensíveis do Google e não pede verificação do app.
- O acesso vem do Google Play services (`AuthorizationClient`), num módulo próprio pequeno (`modules/drive-access`). O Google reconhece o app pelo pacote e pela assinatura (SHA-1), então não há chave nem segredo no código, e o app não guarda token.
- A cópia sai um minuto depois da última mudança, no máximo a cada 30 minutos com o app aberto, e ao sair do app. O que não foi (sem internet, app fechado) vai na próxima abertura. Não há tarefa agendada com o app fechado: sem abrir o app nada muda.
- Junto vão três textos (coleção, decks e fichários, `readable.ts`), sempre regravados no mesmo arquivo. São para quem lê o Drive sem o app, inclusive assistentes ligados a ele, que não abrem ZIP. Não têm gastos, torneios nem os dados do jogador, que só estão no ZIP.
- Cada cópia é um arquivo novo. Ficam as três últimas, a última de cada um de sete dias e de doze meses, e a que tem mais cartas; as outras vão para a lixeira do Drive. Um app vazio nunca manda cópia.
- Restaurar manda antes o que está no aparelho para o Drive.

## Consequências

- Precisa de um projeto no Google Cloud com a API do Drive ativada e um cliente OAuth do tipo Android (pacote `com.marciosamuel.pokedeck` e o SHA-1 da assinatura), publicado em produção: em modo de teste o acesso vence a cada sete dias. Publicar pede página inicial e política de privacidade, que estão em `docs/index.html` e `docs/privacidade.html` (GitHub Pages).
- Trocar a chave de assinatura exige cadastrar o SHA-1 novo.
- Com a chave de debug, que é pública, outro app poderia se passar por este perante o Google, mas só receberia acesso se a pessoa o instalasse e autorizasse.
- Só funciona em aparelho com Google Play services.
- Dois aparelhos na mesma conta guardam cópias lado a lado, com o nome do aparelho; juntar as duas coleções é outra decisão.
