import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { printLabel } from '../features/cards/finishes';
import { useLocalName } from '../data/local';
import { cardCode } from '../lib/format';
import { isBasicEnergy } from '../features/cards/cardFilters';
import type { Card } from '../types';
import { Icon, type IconName } from './Icon';
import { takeOff } from './flight';
import { chip, HEADING, usePalette } from './theme';
import { CardImage, PriceTag } from './ui';
import { MARKS, TERMS } from './terms';

type Props = {
  card: Card;
  owned?: number;
  want?: number;
  /** Copies bought that did not arrive yet. */
  coming?: number;
  trade?: number;
  dim?: boolean;
  /** Copies in the decks: held by ready ones, and the most a deck being tested asks for. */
  inUse?: { ready: number; test: number };
  /** One more line, e.g. the edition or what is missing. */
  note?: string;
  onPressCard: (card: Card) => void;
  /** The shortcuts of the card: a long press, and the button at the end of the row. */
  onHoldCard: (card: Card) => void;
};

/** A card as a row of a list: the same facts and the same gestures as its tile in a grid. */
export const CardRow = React.memo(function CardRow({ card, owned, want, coming, trade, dim, inUse, note, onPressCard, onHoldCard }: Props) {
  const p = usePalette();
  const name = useLocalName(card);
  const endless = isBasicEnergy(card);
  const tag = (color: string, text: string, icon?: IconName, says?: string) => {
    const c = chip(color, p);
    return (
      <View accessible={!!says} accessibilityLabel={says} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: c.bg }}>
        {icon ? <Icon name={icon} size={12} color={c.fg} /> : null}
        <Text style={{ fontSize: 11, fontWeight: '700', color: c.fg }}>{text}</Text>
      </View>
    );
  };
  // The icons say nothing to a screen reader, and the row is read as one.
  const marks = [
    endless || owned ? `${TERMS.haveShort} ${endless ? '∞' : owned}` : '',
    trade ? `${TERMS.tradeShort} ${trade}` : '',
    want ? `${TERMS.wantShort} ${want}` : '',
    coming ? `${TERMS.coming} ${coming}` : '',
    inUse?.ready ? `Em uso ${inUse.ready}x` : '',
    inUse?.test ? `Teste ${inUse.test}x` : '',
  ].filter(Boolean).join(', ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: p.surface, borderRadius: 18, opacity: dim ? 0.55 : 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityValue={marks ? { text: marks } : undefined}
        onPress={(e) => {
          takeOff(card.id, e);
          onPressCard(card);
        }}
        onLongPress={() => onHoldCard(card)}
        delayLongPress={350}
        style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, opacity: pressed ? 0.7 : 1 })}
      >
        <CardImage card={card} label="" style={{ width: 48, borderRadius: 5 }} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text numberOfLines={1} style={{ fontFamily: HEADING, fontSize: 14, color: p.text }}>
            {name}
          </Text>
          <Text numberOfLines={1} style={{ fontSize: 12, color: p.muted }}>
            {[cardCode(card), card.regulationMark, note ?? printLabel(card)].filter(Boolean).join(' · ')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
            {endless || owned ? tag('gray', endless ? '∞' : `${owned}`, MARKS.have, `${TERMS.haveShort} ${endless ? '∞' : owned}`) : null}
            {trade ? tag('orange', `${trade}`, MARKS.trade, `${TERMS.tradeShort} ${trade}`) : null}
            {want ? tag('blue', `${want}`, MARKS.want, `${TERMS.wantShort} ${want}`) : null}
            {coming ? tag('green', `${coming}`, MARKS.coming, `${TERMS.coming} ${coming}`) : null}
            {inUse?.ready ? tag('pink', `Em uso ${inUse.ready}x`) : null}
            {inUse?.test ? tag('gray', `Teste ${inUse.test}x`) : null}
            <PriceTag cardId={card.id} />
          </View>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Atalhos de ${name}`} onPress={() => onHoldCard(card)} style={({ pressed }) => ({ width: 48, minHeight: 64, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
        <Icon name="more" size={20} color={p.muted} />
      </Pressable>
    </View>
  );
});
