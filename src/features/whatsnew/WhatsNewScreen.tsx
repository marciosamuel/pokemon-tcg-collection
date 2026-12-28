import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '../../navigation';
import { useStore } from '../../store';
import { Icon, type IconName } from '../../ui/Icon';
import { usePalette } from '../../ui/theme';
import { GUTTER, radius, space, type as text } from '../../ui/tokens';
import { Button, Muted, Screen, Title } from '../../ui/ui';

const MOVES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'book', title: 'Fichários ganharam aba', text: 'Estão na barra de baixo, ao lado de Decks. No Início ficam os quatro primeiros.' },
  { icon: 'scan', title: 'Escanear saiu da barra', text: 'Agora é um atalho no Início, ao lado de Abrir booster e Importar lista.' },
  { icon: 'collection', title: 'Segurar a carta abre uma folha só', text: 'Tenho, Quero, Troca, deck, fichário, cotação e enviar no mesmo lugar, em qualquer tela.' },
  { icon: 'home', title: 'Início virou painel', text: 'Valor da coleção, cartas sem cotação, o que falta para os decks, o que está para troca e o que você procura.' },
  { icon: 'refresh', title: 'Desfazer no lugar de confirmar', text: 'Ao tirar uma carta de um deck ou de um fichário aparece "Desfazer" por alguns segundos.' },
];

/** Shown once to who already used the app: where the things that moved in version 2 are now. */
export function WhatsNewScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const close = () => {
    useStore.getState().setSettings({ seenV2: true });
    nav.goBack();
  };
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 24, paddingHorizontal: GUTTER, paddingBottom: insets.bottom + 24, gap: space.lg }}>
        <View style={{ gap: space.xs }}>
          <Title>O que mudou de lugar</Title>
          <Muted>Versão 2 do Pokédeck. Tudo o que o app fazia continua aqui, e as suas cartas, decks e fichários são os mesmos.</Muted>
        </View>
        {MOVES.map((m) => (
          <View key={m.title} style={{ flexDirection: 'row', gap: space.md, padding: space.md, borderRadius: radius.lg, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface }}>
            <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={m.icon} size={20} color={p.link} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: p.text, fontSize: text.body, fontWeight: '700' }}>{m.title}</Text>
              <Muted style={{ fontSize: text.label }}>{m.text}</Muted>
            </View>
          </View>
        ))}
        <Button label="Entendi" onPress={close} />
      </ScrollView>
    </Screen>
  );
}
