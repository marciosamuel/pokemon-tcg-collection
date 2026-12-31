import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { cardsNamed } from '../../data/tcgdex';
import { useLocalName } from '../../data/local';
import { useGridWidth } from '../../hooks';
import { useStore } from '../../store';
import type { Card } from '../../types';
import { Body, Button, CardTile, H2, Muted } from '../../ui/ui';
import { Sheet } from '../../ui/Sheet';
import { usePalette } from '../../ui/theme';
import { ensureDetails } from './details';
import { groupVersions, playKey, type Version } from './versions';

type Props = {
  version: Version;
  /** The foil, reverse foil and stamped prints of a card. */
  printsOf?: (card: Card) => Card[];
  hint: string;
  owned: (card: Card) => number;
  inDeck?: (card: Card) => number;
  onPick: (card: Card, prints: Card[]) => void;
  onClose: () => void;
};

/** Every print of one card, to pick the one to use. The database is asked for the ones the list did not have. */
export function VersionsSheet({ version, printsOf, hint, owned, inDeck, onPick, onClose }: Props) {
  const p = usePalette();
  const name = useLocalName(version.face);
  const width = useGridWidth(3, 14, 12);
  const cards = useStore((s) => s.cards);
  const [more, setMore] = useState<string[]>([]);
  const [reading, setReading] = useState(true);
  // The sheet opens on the prints the list counted; the ones from other expansions wait behind a button.
  const [all, setAll] = useState(false);
  const face = version.face;
  useEffect(() => {
    let alive = true;
    cardsNamed(face.name, 200)
      .then((found) => {
        if (!alive) return;
        useStore.getState().upsertCards(found);
        setMore(found.map((c) => c.id));
        const base = version.prints.map((c) => c.origin ?? c.id);
        const known = useStore.getState().cards;
        ensureDetails([...found.map((c) => known[c.id] ?? c), ...base.map((id) => known[id]).filter(Boolean)], () => alive && setReading(false), true);
      })
      .catch(() => alive && setReading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face.name]);
  const prints = useMemo(() => {
    const listed = version.prints.map((c) => (c.origin ? c : cards[c.id] ?? c));
    const key = playKey(cards[face.origin ?? face.id] ?? face);
    const ids = new Set(listed.map((c) => c.id));
    const others = more.map((id) => cards[id]).filter((c) => c && !ids.has(c.id) && key && playKey(c) === key);
    const both = [...listed, ...others];
    const wide = printsOf ? [...both, ...both.filter((c) => !c.origin).flatMap(printsOf)] : both;
    const once = [...new Map(wide.map((c) => [c.id, c])).values()];
    // Until they were read, the prints of the list may turn out to be another card.
    return key ? groupVersions(once, (_, g) => g[0]).find((g) => g.prints.some((c) => c.id === face.id))?.prints ?? once : once;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, cards, more, face, !!printsOf]);
  const counted = useMemo(() => new Set(version.prints.map((c) => c.id)), [version]);
  // A print the person has is never one of the hidden ones.
  const inSight = (c: Card) => counted.has(c.id) || owned(c) > 0;
  const rest = prints.filter((c) => !inSight(c)).length;
  const shown = all ? prints : prints.filter(inSight);
  return (
    <Sheet visible onClose={onClose}>
      <View style={{ gap: 12, paddingHorizontal: 2, paddingBottom: 8 }}>
        <View style={{ gap: 2 }}>
          <H2>{name}</H2>
          <Muted>{shown.length === 1 ? '1 versão' : `${shown.length} versões`}. {hint}</Muted>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 14 }}>
          {shown.map((c) => {
            const n = inDeck?.(c) ?? 0;
            return (
              <View key={c.id} style={{ borderRadius: 12 }}>
                <CardTile card={c} width={width} owned={owned(c)} onPress={() => onPick(c, prints)} />
                {n ? (
                  <View pointerEvents="none" style={{ position: 'absolute', left: 4, top: 30, backgroundColor: p.accent, borderRadius: 999, paddingHorizontal: 9, height: 22, justifyContent: 'center' }}>
                    <Body style={{ fontSize: 12, fontWeight: '800', color: p.onAccent }}>{n} no deck</Body>
                  </View>
                ) : c.id === face.id ? (
                  <View pointerEvents="none" style={{ position: 'absolute', left: 4, top: 30, backgroundColor: p.accent, borderRadius: 999, paddingHorizontal: 9, height: 22, justifyContent: 'center' }}>
                    <Body style={{ fontSize: 12, fontWeight: '800', color: p.onAccent }}>✓</Body>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
        {rest && !all ? <Button small variant="secondary" label={rest === 1 ? 'Ver mais 1 de outra expansão' : `Ver mais ${rest} de outras expansões`} onPress={() => setAll(true)} /> : null}
        {reading ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ActivityIndicator size="small" color={p.link} />
            <Muted style={{ fontSize: 12 }}>Procurando em outras expansões…</Muted>
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}

/** Under a card of a grouped list: how many prints it stands for, and the way to them. */
export function VersionsButton({ name, count, width, onPress }: { name: string; count: number; width: number; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ver as ${count} versões de ${name}`}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => ({ width, marginTop: 4, minHeight: 30, borderRadius: 10, borderWidth: 1, borderColor: p.border, backgroundColor: pressed ? p.surface2 : p.surface, alignItems: 'center', justifyContent: 'center' })}
    >
      <Body style={{ fontSize: 12, fontWeight: '700', color: p.link }}>{count} versões</Body>
    </Pressable>
  );
}
