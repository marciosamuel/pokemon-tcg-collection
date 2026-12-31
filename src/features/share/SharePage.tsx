import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useLocalNames } from '../../data/local';
import { cardCode, count, fmtBRL, offerDetails } from '../../lib/format';
import type { ShareItem, ShareKind } from '../../navigation';
import type { Card } from '../../types';
import { EnergyPattern } from '../../ui/EnergyPattern';
import { Logo } from '../../ui/Logo';
import { HEADING } from '../../ui/theme';
import { CardImage } from '../../ui/ui';
import { printName } from '../cards/finishes';

/** `at`: where the entry is in the list as it came, before sorting. */
export type Entry = Omit<ShareItem, 'cardId'> & { card: Card; at: number };

const BADGE: Record<ShareKind, string> = { want: 'PROCURO', trade: 'TROCO', sell: 'VENDO', have: 'TENHO' };
const ACCENT: Record<ShareKind, string> = { want: '#4C8DFF', trade: '#FFD23F', sell: '#3DDC97', have: '#C4A5FF' };
// Darker accents keep prices and badges readable on the light image.
const ACCENT_LIGHT: Record<ShareKind, string> = { want: '#2F5BFF', trade: '#A86E00', sell: '#0B8554', have: '#6B3FD4' };

/** Colors of the shared image, which has its own theme, apart from the app's. */
const IMAGE_THEMES = {
  dark: { bg: '#0A0F1F', text: '#F4F6FF', muted: '#9AA6C7', pattern: 'rgba(255,255,255,0.06)', onAccent: '#0A0F1F' },
  light: { bg: '#FFFFFF', text: '#0E1430', muted: '#5B6688', pattern: 'rgba(14,20,48,0.06)', onAccent: '#FFFFFF' },
} as const;

/** Tiles whose picture settled: true with the picture, false when only the name could be shown so far. */
export type Settled = Map<number, boolean>;

type Props = {
  entries: Entry[];
  index: number;
  /** Images of the whole list, and its cards: different ones and copies. */
  count: number;
  different: number;
  copies: number;
  /** Cards that did not fit in the only image. */
  left: number;
  /** Columns that suit the fullest image, so all of them look the same. */
  cols: number;
  width: number;
  title: string;
  kind: ShareKind;
  theme: keyof typeof IMAGE_THEMES;
  showCode: boolean;
  /** Closing lines, on the last image. */
  total?: string;
  legend?: string;
  onTile: (e: Entry) => void;
  settled: React.RefObject<Settled>;
};

const GAP = 10;

/**
 * One image of the shared list. Only one is mounted at a time, on screen and while the images are
 * made: a list of 200 cards would otherwise hold 200 large pictures and one big bitmap per image.
 * Its corners are square, because the file is a JPEG; the screen rounds them.
 */
export const SharePage = React.memo(function SharePage({ entries, index, count: pages, different, copies, left, cols, width, title, kind, theme, showCode, total, legend, onTile, settled }: Props) {
  const local = useLocalNames();
  const img = IMAGE_THEMES[theme];
  const accent = (theme === 'light' ? ACCENT_LIGHT : ACCENT)[kind];
  const single = different === 1;
  const offering = kind === 'trade' || kind === 'sell';
  const tileW = single ? Math.round((width - 32) * 0.64) : Math.floor((width - 32 - GAP * (cols - 1)) / cols);
  // The small line under the name of a card: its code and what is said about the copy.
  const tileLine = (e: Entry) =>
    [showCode ? cardCode(e.card) : '', kind === 'want' ? '' : kind === 'have' ? (e.lang ?? '') : offerDetails({ finish: e.finish, lang: e.lang, condition: e.condition })]
      .filter(Boolean)
      .join(' · ');
  return (
    <View style={{ width, backgroundColor: img.bg, padding: 16, gap: 14 }}>
      <EnergyPattern color={img.pattern} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Logo size={34} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: HEADING, fontSize: 18, color: img.text }} numberOfLines={2}>
            {title}
          </Text>
          <Text style={{ fontSize: 12, color: img.muted }}>
            {pages > 1
              ? `Imagem ${index + 1} de ${pages} · ${count(different, 'carta', 'cartas')}`
              : single
                ? [local.setName(entries[0].card.setId, entries[0].card.setName), printName(entries[0].card)].filter(Boolean).join(' · ')
                : `${copies} cartas · ${different} diferentes`}
          </Text>
        </View>
        <View style={{ backgroundColor: accent, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: img.onAccent }}>{BADGE[kind]}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP, justifyContent: single ? 'center' : 'flex-start' }}>
        {entries.map((e) => (
          <Pressable accessibilityRole="button" key={`${e.card.id}|${e.at}`} onPress={() => onTile(e)} accessibilityLabel={`${local.name(e.card)} na lista`} style={{ width: tileW, gap: 3 }}>
            <View>
              <Picture card={e.card} at={e.at} label={local.name(e.card)} quality={cols <= 3 ? 'high' : 'low'} settled={settled} />
              <View style={{ position: 'absolute', right: 4, top: 4, backgroundColor: accent, borderRadius: 999, minWidth: 24, minHeight: 24, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: img.onAccent }}>{e.qty}x</Text>
              </View>
            </View>
            <Text numberOfLines={1} style={{ fontSize: cols >= 4 ? 9 : 11, fontWeight: '700', color: img.text }}>
              {local.name(e.card)}
            </Text>
            {tileLine(e) ? (
              <Text numberOfLines={1} style={{ fontSize: cols >= 4 ? 8 : 10, color: img.muted }}>
                {tileLine(e)}
              </Text>
            ) : null}
            {offering && e.price ? (
              <Text numberOfLines={1} style={{ fontSize: cols >= 4 ? 10 : 12, fontWeight: '800', color: accent }}>
                {fmtBRL(e.price)}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </View>
      {left > 0 ? <Text style={{ fontSize: 12, color: img.muted }}>e mais {left} cartas na mensagem</Text> : null}
      {total ? <Text style={{ fontFamily: HEADING, fontSize: 15, color: img.text, textAlign: 'right' }}>{total}</Text> : null}
      {legend ? <Text style={{ fontSize: 11, color: img.muted }}>{legend}</Text> : null}
    </View>
  );
});

function Picture({ card, at, label, quality, settled }: { card: Card; at: number; label: string; quality: 'low' | 'high'; settled: React.RefObject<Settled> }) {
  useEffect(() => {
    const map = settled.current;
    return () => {
      map.delete(at);
    };
  }, [settled, at]);
  return <CardImage card={card} label={label} quality={quality} instant onLoadEnd={(picture) => settled.current.set(at, picture)} style={{ borderRadius: 6 }} />;
}
