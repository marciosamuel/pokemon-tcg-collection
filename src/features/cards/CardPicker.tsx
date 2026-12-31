import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalNames } from '../../data/local';
import { usePrizeFinder } from '../../data/usePrizeFinder';
import { samePrints } from '../../data/samePrints';
import { cardFromBrief, findByCode, normName, searchByName } from '../../data/tcgdex';
import { useStore } from '../../store';
import { usePalette } from '../../ui/theme';
import type { Card } from '../../types';
import { printLabel, withPrints } from './finishes';
import { cardCode } from '../../lib/format';
import { CardImage, Empty, H2, IconButton, Input, Muted } from '../../ui/ui';

const CODE_QUERY = /^([a-z0-9]{2,7}(?:-[a-z]{2})?)[\s-]+([a-z]{0,4}\d+[a-z]?)$/i;

/**
 * Bottom sheet that finds cards. With `artOf` it lists every print of that card, to swap the art;
 * without it, it is a free search to add cards to a list.
 *
 * `sameCard`: only prints that play the same (for a Pokémon, same HP, attacks and abilities),
 * not every card that shares the name.
 */
export function CardPicker({
  visible,
  artOf,
  lang,
  hint,
  sameCard,
  owned,
  mark,
  onPick,
  onClose,
}: {
  visible: boolean;
  artOf?: Card;
  lang?: string;
  /** The line under the title, saying what a tap does. */
  hint?: string;
  sameCard?: boolean;
  /** Copies the person has of a print: shown under it, the owned prints first. With it the foil, reverse foil and stamped prints are listed too. */
  owned?: (card: Card) => number;
  /** What the taps did to a card so far ("2 a caminho"), over its picture: a toast would be behind this window. */
  mark?: (card: Card) => string | undefined;
  onPick: (card: Card) => void;
  onClose: () => void;
}) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Card[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const tileW = Math.floor((width - 40 - 24) / 3);
  const local = useLocalNames(results);
  const known = useStore((s) => (owned && visible ? s.cards : null));
  const prizes = usePrizeFinder(!!owned && visible);
  const prints = useMemo(() => (known ? withPrints(results.map((c) => known[c.id] ?? c), prizes) : results), [known, results, prizes]);

  useEffect(() => {
    if (visible) return;
    setQuery('');
    setResults([]);
    setError(null);
  }, [visible]);

  const wanted = artOf ? artOf.name : query.trim();
  useEffect(() => {
    if (!visible) return;
    const my = ++seq.current;
    if (wanted.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const t = setTimeout(
      async () => {
        try {
          let cards: Card[] = [];
          const m = artOf ? null : wanted.match(CODE_QUERY);
          if (m) {
            const hit = await findByCode(m[1], m[2]);
            if (hit) cards = [hit];
          }
          if (!cards.length) {
            let briefs = await searchByName(wanted, artOf ? 120 : 60);
            // Other arts are prints with exactly the same name.
            if (artOf) briefs = briefs.filter((b) => normName(b.name) === normName(artOf.name));
            cards = await Promise.all(briefs.map((b) => cardFromBrief(b)));
            if (artOf && sameCard) {
              const same = new Set((await samePrints(artOf, cards)).map((c) => c.id));
              cards = cards.filter((c) => c.id === (artOf.origin ?? artOf.id) || same.has(c.id));
            }
          }
          if (my !== seq.current) return;
          useStore.getState().upsertCards(cards);
          setResults(cards);
          setError(null);
        } catch (e) {
          if (my !== seq.current) return;
          setError((e as Error).message);
          setResults([]);
        } finally {
          if (my === seq.current) setLoading(false);
        }
      },
      artOf ? 0 : 400,
    );
    return () => clearTimeout(t);
  }, [wanted, artOf, sameCard, visible]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel="Fechar" style={{ flex: 1, backgroundColor: 'rgba(5,8,18,0.62)' }} onPress={onClose} />
      <View style={{ height: '78%', backgroundColor: p.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingBottom: insets.bottom + 12 }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: p.border, marginTop: 10 }} />
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <H2>{artOf ? 'Trocar a arte' : 'Adicionar carta'}</H2>
              <Muted numberOfLines={2}>{hint ?? (artOf ? `Outras versões de ${local.name(artOf)}.` : 'Toque na carta para escolher.')}</Muted>
            </View>
            <IconButton icon="close" label="Fechar busca" onPress={onClose} />
          </View>
          {!artOf ? (
            <Input icon="search" placeholder="Nome ou código (ex.: Ultra Ball, MEG 131)" value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" autoFocus />
          ) : null}
        </View>
        <FlatList
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 }}
          data={owned ? [...prints].sort((a, b) => owned(b) - owned(a)) : prints}
          numColumns={3}
          columnWrapperStyle={{ gap: 12 }}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          keyExtractor={(c) => c.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            loading ? (
              <ActivityIndicator color={p.link} style={{ marginTop: 24 }} />
            ) : error ? (
              <Empty icon="alert" title="Sem conexão com a base de cartas" text={error} />
            ) : wanted.length >= 2 ? (
              <Empty icon="search" title="Nada encontrado" text={artOf ? 'Não achei outra versão desta carta na base.' : 'Tente o nome em inglês ou o código da coleção.'} />
            ) : (
              <Muted style={{ textAlign: 'center', marginTop: 24 }}>Digite o nome da carta em inglês ou o código.</Muted>
            )
          }
          renderItem={({ item }) => {
            const current = artOf?.id === item.id;
            return (
              <Pressable accessibilityRole="button" onPress={() => onPick(item)} accessibilityLabel={[local.name(item), cardCode(item), owned && printLabel(item), mark?.(item)].filter(Boolean).join(' ')} style={{ width: tileW, gap: 4 }}>
                <View>
                  <CardImage card={item} lang={lang} style={current ? { borderWidth: 3, borderColor: p.accent } : undefined} />
                  {mark?.(item) ? (
                    <View style={{ position: 'absolute', left: 4, right: 4, bottom: 4, borderRadius: 999, paddingVertical: 4, backgroundColor: '#3DDC97', alignItems: 'center' }}>
                      <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '800', color: '#0A0F1F' }}>{mark(item)}</Text>
                    </View>
                  ) : null}
                </View>
                <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: p.text }}>
                  {local.name(item)}
                </Text>
                <Text numberOfLines={1} style={{ fontSize: 11, color: p.muted }}>
                  {cardCode(item)}
                  {current ? ' · atual' : ''}
                </Text>
                {owned && printLabel(item) ? (
                  <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '700', color: p.link }}>
                    {printLabel(item)}
                  </Text>
                ) : null}
                {owned ? (
                  <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '700', color: owned(item) ? p.success : p.muted }}>
                    {owned(item) ? `${owned(item)} na coleção` : 'fora da coleção'}
                  </Text>
                ) : null}
              </Pressable>
            );
          }}
        />
      </View>
    </Modal>
  );
}
