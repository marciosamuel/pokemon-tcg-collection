import React, { useEffect } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '../../navigation';
import { useStore } from '../../store';
import { Icon, type IconName } from '../../ui/Icon';
import { usePalette } from '../../ui/theme';
import { GUTTER, radius, space, type as text } from '../../ui/tokens';
import { Button, Muted, Screen, Title } from '../../ui/ui';

const MOVES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'star', title: 'Marca nova', text: 'O mesmo Pokédeck com logo e ícone novos: um leque de cartas com uma Poké Bola na frente.' },
  { icon: 'image', title: 'Cada tipo é um lugar', text: 'Água é o mar, Planta é a floresta, Escuridão é a cidade à noite. O lugar vem da cor que você escolheu para a capa ou do tipo da carta principal.' },
  { icon: 'grid', title: 'Você escolhe como ver as cartas', text: 'O botão da grade mostra as cartas em lista ou de 2 a 4 por linha, na Coleção, na Buscar, no deck, nos Faltantes e no Abrir booster.' },
  { icon: 'filter', title: 'Filtros iguais em toda tela', text: 'O que está ligado aparece embaixo da busca: toque num filtro para remover, ou em Limpar para remover todos.' },
  { icon: 'collection', title: 'Tocar e segurar são sempre iguais', text: 'Tocar abre. Segurar mostra os atalhos, que também estão nos três pontos de cada linha. No Marcar rápido e ao montar deck, tocar soma 1.' },
  { icon: 'plus', title: 'Contadores com − e +', text: 'Na página da carta e no Abrir booster, remover uma cópia agora é um botão. Antes era segurar.' },
  { icon: 'heart', title: 'Palavras mais claras', text: 'Tenho agora é Na coleção, e Quero é Lista de desejos. As cartas marcadas são as mesmas.' },
];

/** Shown once to who already used the app: the new look of version 3 and what the gestures do. */
export function WhatsNewScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  // Seen is seen, however the person leaves: the button, the system back or closing the app.
  // In braces: the store gives back the promise of the write, and React would call it as the cleanup of the effect.
  useEffect(() => {
    useStore.getState().setSettings({ seenV3: true });
  }, []);
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 24, paddingHorizontal: GUTTER, paddingBottom: insets.bottom + 24, gap: space.lg }}>
        <View style={{ gap: space.xs }}>
          <Title>O que mudou</Title>
          <Muted>Versão 3 do Pokédeck, com visual novo. Tudo o que o app fazia continua aqui, e as suas cartas, decks e fichários são os mesmos.</Muted>
        </View>
        {MOVES.map((m) => (
          <View key={m.title} style={{ flexDirection: 'row', gap: space.md, padding: space.md, borderRadius: radius.lg, backgroundColor: p.surface }}>
            <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={m.icon} size={20} color={p.link} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: p.text, fontSize: text.body, fontWeight: '700' }}>{m.title}</Text>
              <Muted style={{ fontSize: text.label }}>{m.text}</Muted>
            </View>
          </View>
        ))}
        <Button label="Entendi" onPress={() => nav.goBack()} />
      </ScrollView>
    </Screen>
  );
}
