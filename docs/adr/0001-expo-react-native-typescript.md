# 0001. Expo, React Native e TypeScript, só para Android

- Estado: Aceito (10/12/2026)

## Contexto

O app é pessoal, para um celular Android, e precisa de câmera com leitura de texto, WebView, geração de PDF, compartilhamento com o WhatsApp e instalação de APK. Quem mantém o código trabalha com React Native e TypeScript.

## Decisão

Expo (hoje SDK 58) com React Native e TypeScript em modo `strict`. A pasta `android/` é gerada pelo `expo prebuild` e não entra no repositório; o que é nativo se configura em `app.config.ts` e em plugins. Pacotes do Expo são instalados com `npx expo install`. iOS não é alvo. A exportação para a web existe só para o teste de tela.

## Consequências

- Uma base de código, com atualização de SDK guiada pelo Expo.
- Módulos nativos fora do Expo Go (ML Kit, WebView, share) exigem build próprio.
- Cada SDK novo traz quebras: antes de mexer em API do Expo, conferir a documentação da versão em uso (`AGENTS.md`).
- O que só existe no Android (memória, bitmap, arquivos) não é coberto pelo teste na web.
