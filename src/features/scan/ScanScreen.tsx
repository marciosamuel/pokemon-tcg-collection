import { useNavigation } from '../../navigation';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuotes } from '../quotes/quotes';
import { Icon } from '../../ui/Icon';
import { alert } from '../../ui/Dialog';
import { Body, Button, CardImage, Card_, Chip, Empty, H2, IconButton, Muted, Screen, Title, toast } from '../../ui/ui';
import { MARKS } from '../../ui/terms';
import { useOwnedIndex } from '../../hooks';
import { localName, useLocalNames } from '../../data/local';
import { useStore } from '../../store';
import { usePalette } from '../../ui/theme';
import { LANGS, type Lang } from '../../types';
import { cardCode } from '../../lib/format';
import { nameGuesses, scanCard, type ScanHit } from './scan';

export function ScanScreen() {
  const p = usePalette();
  const local = useLocalNames();
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const defaultLang = useStore((s) => s.settings.defaultLang);
  const idx = useOwnedIndex();
  const [lang, setLang] = useState<Lang>(defaultLang);
  const [busy, setBusy] = useState(false);
  const [hits, setHits] = useState<ScanHit[] | null>(null);
  const [guesses, setGuesses] = useState<string[]>([]);
  const [session, setSession] = useState(0);

  const run = async (camera: boolean) => {
    try {
      if (camera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          alert('Câmera bloqueada', 'Libere a câmera nas permissões do app para escanear cartas.');
          return;
        }
      }
      const res = camera
        ? await ImagePicker.launchCameraAsync({ quality: 0.9 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (res.canceled || !res.assets?.length) return;
      setBusy(true);
      setHits(null);
      const out = await scanCard(res.assets[0].uri);
      useStore.getState().upsertCards(out.hits.map((h) => h.card));
      setHits(out.hits);
      // A card found in an Asian database, or known only by the lists of Asian sets, is in that
      // language. A language of Asia already chosen here stays: a Chinese card is often found by its Japanese print.
      const from = out.hits[0]?.lang;
      if (from && !['ZH', 'JP', 'KO'].includes(lang)) setLang(from);
      setGuesses(nameGuesses(out.text.split('\n')).slice(0, 4));
    } catch (e) {
      // An error of the phone's text reader comes with where it happened, which is what tells the cause.
      const frames = (e as { cause?: { stackElements?: { className?: string; methodName?: string; lineNumber?: number }[] } }).cause?.stackElements ?? [];
      const where = frames.slice(0, 3).map((f) => `${f.className?.split('.').slice(-2).join('.')}.${f.methodName}:${f.lineNumber}`).join(' < ');
      alert('Não foi possível ler a foto', `${(e as Error).message}${where ? `\n\n${where}` : ''}`);
    } finally {
      setBusy(false);
    }
  };

  const add = (hit: ScanHit, what: 'have' | 'want' | 'trade') => {
    const s = useStore.getState();
    // The numbering of a Chinese or Japanese print goes with the international card, for the stores.
    if (hit.print && (lang === 'ZH' || lang === 'JP' || lang === 'KO') && !useQuotes.getState().prints[hit.card.id]) useQuotes.getState().setPrint(hit.card.id, hit.print);
    if (what === 'have') s.addOwned(hit.card.id, lang, 1);
    else if (what === 'trade') s.addTrade(hit.card.id, lang, 1);
    else s.addWant(hit.card.id, 1);
    setSession((n) => n + 1);
    toast(`${localName(hit.card)} adicionada`);
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: 40, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <IconButton icon="back" label="Voltar" onPress={() => nav.goBack()} />
          <View style={{ flex: 1 }}>
            <Title>Escanear</Title>
            <Muted>Fotografe a carta inteira, com o rodapé bem visível.</Muted>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Tirar foto" icon="scan" variant="accent" style={{ flex: 1 }} loading={busy} onPress={() => run(true)} />
          <Button label="Galeria" icon="image" variant="secondary" style={{ flex: 1 }} disabled={busy} onPress={() => run(false)} />
        </View>

        <View style={{ gap: 8 }}>
          <Muted>Idioma das cartas que vou adicionar</Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {LANGS.map((l) => (
              <Chip key={l} label={l} active={lang === l} onPress={() => setLang(l)} />
            ))}
          </View>
        </View>

        {session ? <Muted>{session} cartas adicionadas nesta sessão.</Muted> : null}

        {hits === null && !busy ? (
          <Card_>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Icon name="info" size={18} color={p.muted} />
              <H2>Como funciona</H2>
            </View>
            <Body style={{ color: p.muted, fontSize: 14 }}>
              O app lê o código da coleção e o número impressos no canto de baixo da carta (por exemplo DLR 069/217) e encontra a carta exata. Boa luz e
              foto sem reflexo ajudam bastante.
            </Body>
          </Card_>
        ) : null}

        {hits && !hits.length ? (
          <Empty icon="scan" title="Carta não identificada" text="Tente outra foto mais de perto do rodapé, ou busque pelo nome.">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
              {guesses.map((g) => (
                <Chip key={g} label={`Buscar "${g}"`} onPress={() => nav.navigate('Search', { initial: g })} />
              ))}
            </View>
          </Empty>
        ) : null}

        {hits?.map((h, i) => (
          <Card_ key={h.card.id}>
            <Pressable accessibilityRole="button" style={{ flexDirection: 'row', gap: 14 }} onPress={() => nav.navigate('Card', { cardId: h.card.id, around: hits?.map((x) => x.card.id) })}>
              <CardImage card={h.card} quality="high" style={{ width: 96 }} />
              <View style={{ flex: 1, gap: 4 }}>
                {i === 0 ? <Text style={{ fontSize: 11, fontWeight: '800', color: p.success, letterSpacing: 0.5 }}>MELHOR RESULTADO</Text> : null}
                <H2>{local.name(h.card)}</H2>
                <Muted>
                  {cardCode(h.card)} · {local.setName(h.card.setId, h.card.setName) ?? ''}
                </Muted>
                <Muted>Você tem {idx.get(h.card.id)?.qty ?? 0}</Muted>
              </View>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button small label="+1" accessibilityLabel="Mais 1 na coleção" icon={MARKS.have} style={{ flex: 1 }} onPress={() => add(h, 'have')} />
              <Button small label="+1" accessibilityLabel="Mais 1 na lista de desejos" icon={MARKS.want} variant="secondary" style={{ flex: 1 }} onPress={() => add(h, 'want')} />
              <Button small label="+1" accessibilityLabel="Mais 1 para troca" icon={MARKS.trade} variant="secondary" style={{ flex: 1 }} onPress={() => add(h, 'trade')} />
            </View>
          </Card_>
        ))}
      </ScrollView>
    </Screen>
  );
}
