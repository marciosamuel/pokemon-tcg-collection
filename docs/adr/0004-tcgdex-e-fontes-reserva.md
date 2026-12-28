# 0004. TCGdex como base de cartas, com fontes reserva

- Estado: Aceito (10/12/2026, ampliado até a 1.47.0)

## Contexto

O app precisa de cartas, expansões e imagens em vários idiomas, sem chave de API e sem guardar um banco de cartas no repositório. Nenhuma base tem tudo: faltam imagens de promos, energias, McDonald's e Trainer Kits, a numeração de expansões chinesas e as listas de Prize Pack.

## Decisão

A TCGdex é a base principal (cartas, expansões, séries, imagens, preços TCGplayer e Cardmarket), consultada na hora e guardada em cache com validade por tipo de consulta. As lacunas são cobertas, nesta ordem, pelo CDN do Limitless, pelo acervo de imagens da Pokémon TCG API e pela Bulbapedia. O código de coleção do TCG Live vem da TCGdex e de uma tabela própria (`setCodes.ts`). Séries do TCG Pocket são filtradas.

## Consequências

- Sem chave, sem servidor e sem dados de terceiros no repositório.
- O app depende de rede para cartas que ainda não viu; o que já foi visto fica em cache.
- A imagem de uma carta tenta várias fontes em cadeia, o que custa pedidos que falham.
- Tabelas escritas à mão (códigos, Classic Collection, marcas legais e a que rotaciona) precisam de revisão a cada coleção nova e a cada rotação.
