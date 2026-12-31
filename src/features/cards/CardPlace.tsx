import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { sameGame } from '../../data/samePrints';
import { cardFromBrief, cardsNamed, getCardDetail, getSet, listSets, normName, type CardDb, type SetDetail } from '../../data/tcgdex';
import { wikiPrints } from '../../data/wiki';
import { useOwnedIndex } from '../../hooks';
import { useLocalSetNames } from '../../data/local';
import { useStore } from '../../store';
import { usePalette } from '../../ui/theme';
import type { Card } from '../../types';
import { cardCode } from '../../lib/format';
import { anniversaryPrint } from './anniversary';
import { printLabel } from './finishes';
import { stampedCard } from './stamps';
import { Icon } from '../../ui/Icon';
import { Body, CardImage, Muted } from '../../ui/ui';

/** The other sets this same card was printed in. Trainers and Energy go by the name alone. */
async function otherPrints(card: Card): Promise<Card[]> {
  const id = card.origin ?? card.id;
  const named = (await cardsNamed(card.name, 40)).filter((c) => c.id !== id && normName(c.name) === normName(card.name));
  if (card.category && card.category !== 'Pokemon') return named.slice(0, 30);
  const mine = await getCardDetail(id).catch(() => null);
  if (!mine) return [];
  const same = await Promise.all(
    named.slice(0, 30).map((c) =>
      getCardDetail(c.id)
        .then((d) => (sameGame(d) === sameGame(mine) ? c : null))
        .catch(() => null),
    ),
  );
  return same.filter((c): c is Card => !!c);
}

/**
 * The Prize Pack prints of a card, from the set lists of the wiki, which go by the original
 * numbering. A series may print the same card plain and foil, each a print of its own.
 */
export async function prizePacks(card: Card): Promise<Card[]> {
  if (!/^\d+$/.test(card.number)) return [];
  const set = (await listSets()).find((s) => s.id === card.setId);
  const size = set?.cardCount?.official;
  if (!size) return [];
  const prints = await wikiPrints(card.number, String(size), 8);
  // The expansion and the numbering say which card it is; the name only decides when the list has
  // no expansion, as the wiki writes some of them its own way ("Growing G Energy").
  const same = (w: (typeof prints)[number]) => (w.from ? normName(w.from) === normName(set.name) : normName(w.name) === normName(card.name));
  const packs = prints
    .filter((w) => /Prize Pack/i.test(w.set) && same(w))
    .map((w) => stampedCard(card, w.set.replace(/^Play! Pokémon\s+/i, ''), w.foil ? 'holo' : undefined))
    .sort((a, b) => (a.stamp === b.stamp ? Number(!!a.foil) - Number(!!b.foil) : 0));
  // The one being looked at is not another print of itself.
  return packs.filter((x) => x.id !== card.id);
}

function Arrow({ icon, label, onPress }: { icon: 'chevron' | 'chevronLeft'; label: string; onPress?: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? p.border : p.surface2, opacity: onPress ? 1 : 0.35 })}
    >
      <Icon name={icon} size={20} color={p.text} />
    </Pressable>
  );
}

/**
 * Where a card sits: its expansion, with the way to the expansion itself and to the card before
 * and after in it, and the other expansions the same card came in.
 */
export function CardPlace({
  card,
  onGo,
  onOpenSet,
}: {
  card: Card;
  /** Goes to another card. `around` is the list the arrows beside the picture then follow. */
  onGo: (cardId: string, around?: string[], dir?: 1 | -1) => void;
  onOpenSet: () => void;
}) {
  const p = usePalette();
  const db = (card.db ?? 'en') as CardDb;
  const setName = useLocalSetNames();
  const idx = useOwnedIndex();
  const [set, setSet] = useState<SetDetail | null>(null);
  const [prints, setPrints] = useState<Card[]>([]);
  const [packs, setPacks] = useState<Card[]>([]);

  useEffect(() => {
    let alive = true;
    setSet(null);
    getSet(card.setId, db)
      .then((s) => alive && setSet(s))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [card.setId, db]);

  useEffect(() => {
    let alive = true;
    setPrints([]);
    setPacks([]);
    // The Asian databases name the cards in their own language, so only the international ones are compared.
    if (card.db) return;
    otherPrints(card)
      .then((found) => {
        if (!alive) return;
        useStore.getState().upsertCards(found);
        setPrints(found);
      })
      .catch(() => undefined);
    prizePacks(card)
      .then((found) => alive && setPacks(found))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.id, card.category]);

  // The card the stamped print reproduces, which is the one the set lists.
  const baseId = card.origin ?? card.id;
  const base = useStore((s) => (card.origin ? s.cards[card.origin] : undefined));
  const plainCard: Card = base ?? { ...card, id: baseId, origin: undefined, foil: undefined, stamp: undefined };
  const anniversary = anniversaryPrint(plainCard);
  const stamped = [...(anniversary && anniversary.id !== card.id ? [anniversary] : []), ...packs];
  // Every other print, in one row: the card without the stamp, the other expansions, the stamped ones.
  const others: { id: string; card: Card; label: string; open: () => Card }[] = [
    ...(card.origin ? [{ id: card.origin, card: plainCard, label: card.stamp ? `${cardCode(card)} sem selo` : `${cardCode(card)} normal`, open: () => plainCard }] : []),
    ...prints.map((c) => ({ id: c.id, card: c, label: cardCode(c), open: () => c })),
    ...stamped.map((c) => ({ id: c.id, card: c, label: printLabel(c)!, open: () => c })),
  ];
  const goTo = (o: (typeof others)[number]) => {
    // A stamped print only exists in the app once it is opened.
    useStore.getState().upsertCards([o.open()]);
    onGo(o.id, [card.id, ...others.map((x) => x.id)]);
  };

  const at = set ? set.cards.findIndex((c) => c.id === baseId) : -1;
  const turn = async (dir: 1 | -1) => {
    const brief = set?.cards[at + dir];
    if (!set || !brief) return;
    // The card has to be known before its page opens, with the database it is from.
    const next = await cardFromBrief(brief, set.name, db);
    useStore.getState().upsertCards([next]);
    onGo(next.id, set.cards.map((c) => c.id), dir);
  };
  const name = (db === 'en' ? setName(card.setId, card.setName ?? set?.name ?? '') : (card.setName ?? set?.name)) || card.setId;

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Arrow icon="chevronLeft" label="Carta anterior da expansão" onPress={at > 0 ? () => turn(-1) : undefined} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Abrir a expansão ${name}`}
          onPress={onOpenSet}
          style={({ pressed }) => ({ flex: 1, minHeight: 40, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: pressed ? p.border : p.surface2, flexDirection: 'row', alignItems: 'center', gap: 8 })}
        >
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '700', color: p.text }}>
              {name}
            </Text>
            <Muted style={{ fontSize: 11 }}>{at >= 0 && set ? `Carta ${at + 1} de ${set.cards.length} · toque para abrir a expansão` : 'Toque para abrir a expansão'}</Muted>
          </View>
          <Icon name="grid" size={16} color={p.muted} />
        </Pressable>
        <Arrow icon="chevron" label="Próxima carta da expansão" onPress={set && at >= 0 && at < set.cards.length - 1 ? () => turn(1) : undefined} />
      </View>
      {others.length ? (
        <View style={{ gap: 6 }}>
          <Muted style={{ fontSize: 12 }}>Esta carta também saiu assim. Toque numa para ir a ela:</Muted>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {others.map((o) => {
              const have = idx.get(o.id)?.qty ?? 0;
              return (
                <Pressable accessibilityRole="button" key={o.id} accessibilityLabel={`Ir para ${o.label}`} onPress={() => goTo(o)} style={({ pressed }) => ({ width: 76, gap: 3, opacity: pressed ? 0.7 : 1 })}>
                  <CardImage card={o.card} label={o.label} />
                  <Body numberOfLines={2} style={{ fontSize: 11, fontWeight: '700', textAlign: 'center' }}>
                    {o.label}
                  </Body>
                  {have ? <Muted style={{ fontSize: 10, textAlign: 'center' }}>Tenho {have}</Muted> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
