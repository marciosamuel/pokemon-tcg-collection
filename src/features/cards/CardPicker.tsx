import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { samePrints } from '../../data/samePrints';
import { cardFromBrief, findByCode, normName, searchByName } from '../../data/tcgdex';
import { useStore } from '../../store';
import { usePalette } from '../../ui/theme';
import type { Card } from '../../types';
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
  onPick,
  onClose,
}: {
  visible: boolean;
  artOf?: Card;
  lang?: string;
  /** The line under the title, saying what a tap does. */
  hint?: string;
  sameCard?: boolean;
  /** Copies the person has of a print, `special` of them foil or stamped: shown under it, the owned prints first. */
  owned?: (card: Card) => { qty: number; special: number };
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
              cards = cards.filter((c) => c.id === artOf.id || same.has(c.id));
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
              <Muted numberOfLines={2}>{hint ?? (artOf ? `Outras versões de ${artOf.name}.` : 'Toque na carta para escolher.')}</Muted>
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
          data={owned ? [...results].sort((a, b) => owned(b).qty - owned(a).qty) : results}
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
              <Pressable accessibilityRole="button" onPress={() => onPick(item)} accessibilityLabel={`${item.name} ${cardCode(item)}`} style={{ width: tileW, gap: 4 }}>
                <CardImage card={item} lang={lang} style={current ? { borderWidth: 3, borderColor: p.accent } : undefined} />
                <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: p.text }}>
                  {item.name}
                </Text>
                <Text numberOfLines={1} style={{ fontSize: 11, color: p.muted }}>
                  {cardCode(item)}
                  {current ? ' · atual' : ''}
                </Text>
                {owned ? (
                  <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '700', color: owned(item).qty ? p.success : p.muted }}>
                    {owned(item).qty ? `${owned(item).qty} na coleção${owned(item).special ? ` (${owned(item).special} foil ou selo)` : ''}` : 'fora da coleção'}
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
