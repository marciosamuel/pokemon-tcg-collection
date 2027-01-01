import { Image } from 'expo-image';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { isExact, useQuotes } from '../features/quotes/quotes';
import { imageCandidates } from '../data/tcgdex';
import { prizeArt } from '../data/prizeArt';
import { twinImage } from '../data/twinImage';
import { wikiImage } from '../data/wikiImage';
import { useCardLang, useLocalName } from '../data/local';
import { chip, DISPLAY, HEADING, onColor, typeColor, usePalette, inkOn } from './theme';
import { takeOff } from './flight';
import type { Card } from '../types';
import { cardCode, fmtBRL } from '../lib/format';
import { FOIL_LABELS, onlyFoil, printLabel } from '../features/cards/finishes';
import { isBasicEnergy } from '../features/cards/cardFilters';
import { stampInPicture, stampShort } from '../features/cards/stamps';
import { FoilSheen, SymbolMark, printSymbol } from './PrintMarks';
import { Icon, type IconName } from './Icon';
import { MARKS, TERMS } from './terms';

export function Title({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const p = usePalette();
  return <Text style={[{ fontFamily: DISPLAY, fontSize: 28, color: p.text, letterSpacing: -0.5 }, style]}>{children}</Text>;
}

export function H2({ children, style, icon }: { children: React.ReactNode; style?: StyleProp<TextStyle>; icon?: IconName }) {
  const p = usePalette();
  const title = <Text style={[{ fontFamily: HEADING, fontSize: 18, color: p.text }, style]}>{children}</Text>;
  if (!icon) return title;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
      <Icon name={icon} size={18} color={p.muted} />
      {title}
    </View>
  );
}

export function Muted({ children, style, numberOfLines }: { children: React.ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  const p = usePalette();
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontSize: 13, color: p.muted }, style]}>
      {children}
    </Text>
  );
}

export function Body({ children, style, numberOfLines }: { children: React.ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  const p = usePalette();
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontSize: 15, color: p.text }, style]}>
      {children}
    </Text>
  );
}

type BtnProps = {
  label: string;
  /** What a screen reader says, when the label alone does not tell. */
  accessibilityLabel?: string;
  onPress?: () => void;
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'accent' | 'danger' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
};

export function Button({ label, accessibilityLabel, onPress, icon, variant = 'primary', loading, disabled, style, small }: BtnProps) {
  const p = usePalette();
  const colors = {
    primary: { bg: p.primary, fg: p.onPrimary },
    accent: { bg: p.accent, fg: p.onAccent },
    secondary: { bg: p.surface2, fg: p.text },
    danger: { bg: p.surface2, fg: p.danger },
    ghost: { bg: 'transparent', fg: p.link },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      hitSlop={small ? 5 : 0}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        {
          minHeight: small ? 38 : 48,
          paddingVertical: 6,
          paddingHorizontal: small ? 16 : 20,
          borderRadius: 999,
          backgroundColor: colors.bg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={colors.fg} /> : icon ? <Icon name={icon} size={small ? 16 : 18} color={colors.fg} /> : null}
      <Text style={{ color: colors.fg, fontWeight: '600', fontSize: small ? 13 : 15 }}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, color, glass }: { icon: IconName; onPress: () => void; label: string; color?: string; /** On a dark round, to be seen over a picture. */ glass?: boolean }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: glass ? 'rgba(11,16,36,0.55)' : pressed ? p.surface2 : 'transparent',
        opacity: glass && pressed ? 0.7 : 1,
      })}
    >
      <Icon name={icon} size={glass ? 20 : 22} color={color ?? p.text} />
    </Pressable>
  );
}

export function Chip({
  label,
  icon,
  bare,
  color = 'gray',
  active,
  onPress,
  onLongPress,
  count,
  dot,
  accessibilityLabel,
  compact,
}: {
  /** Narrower, for a row of short labels that has to fit in one line. */
  compact?: boolean;
  label: string;
  icon?: IconName;
  /** Shows the icon without the label while the chip is off, to fit more in a row. */
  bare?: boolean;
  /** What the chip does, when its label alone does not tell ("NM"). */
  accessibilityLabel?: string;
  color?: string;
  active?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  count?: number;
  dot?: string;
}) {
  const p = usePalette();
  const c = chip(color, p);
  // A chip that carries a color of its own (a type, a binder) is filled with it when chosen.
  const tinted = !!active && !!dot;
  const bg = tinted ? dot! : active ? p.text : c.bg;
  const fg = tinted ? inkOn(dot!) : active ? p.bg : c.fg;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      // Only a chip that can be on tells whether it is; the others are plain buttons.
      accessibilityState={active === undefined ? undefined : { selected: active }}
      accessibilityLabel={accessibilityLabel ?? (bare ? [label, count].filter((x) => x !== undefined).join(', ') : undefined)}
      hitSlop={{ top: compact ? 8 : 6, bottom: compact ? 8 : 6, left: 3, right: 3 }}
      style={({ pressed }) => ({
        paddingHorizontal: compact ? 10 : 14,
        minHeight: compact ? 32 : 36,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: bg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        opacity: pressed && (onPress || onLongPress) ? 0.65 : 1,
      })}
    >
      {dot && !tinted ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot }} /> : null}
      {icon ? <Icon name={icon} size={15} color={fg} /> : null}
      {bare && icon && !active ? null : <Text style={{ color: fg, fontWeight: '600', fontSize: 13 }}>{label}</Text>}
      {count !== undefined ? <Text style={{ color: fg, opacity: 0.7, fontSize: 12 }}>{count}</Text> : null}
    </Pressable>
  );
}

export function Stepper({ value, onChange, min = 0, label }: { value: number; onChange: (v: number) => void; min?: number; /** What is being counted, when a screen has several steppers. */ label?: string }) {
  const p = usePalette();
  // Holding a button keeps counting, so going from 0 to 4 is one gesture.
  const live = useRef({ value, onChange, min });
  live.current = { value, onChange, min };
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const step = (d: number) => {
    const { value: v, onChange: change, min: lo } = live.current;
    const next = Math.max(lo, v + d);
    if (next !== v) change(next);
  };
  const repeat = (d: number) => {
    stop();
    step(d);
    timer.current = setInterval(() => step(d), 160);
  };
  const btn = {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: p.surface2,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label ? `Diminuir ${label}` : 'Diminuir'}
        hitSlop={5}
        style={({ pressed }) => [btn, pressed && { opacity: 0.6 }, value <= min && { opacity: 0.4 }]}
        onPress={() => step(-1)}
        onLongPress={() => repeat(-1)}
        onPressOut={stop}
        delayLongPress={350}
      >
        <Icon name="minus" size={16} color={p.text} />
      </Pressable>
      <Text style={{ minWidth: 26, textAlign: 'center', fontFamily: HEADING, fontSize: 17, color: p.text }}>{value}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label ? `Aumentar ${label}` : 'Aumentar'}
        hitSlop={5}
        style={({ pressed }) => [btn, pressed && { opacity: 0.6 }]}
        onPress={() => step(1)}
        onLongPress={() => repeat(1)}
        onPressOut={stop}
        delayLongPress={350}
      >
        <Icon name="plus" size={16} color={p.text} />
      </Pressable>
    </View>
  );
}

export function Input(props: TextInputProps & { icon?: IconName }) {
  const p = usePalette();
  const { icon, style, ...rest } = props;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        minHeight: 46,
        paddingHorizontal: 14,
        backgroundColor: p.surface,
        borderRadius: 999,
      }}
    >
      {icon ? <Icon name={icon} size={18} color={p.muted} /> : null}
      <TextInput
        placeholderTextColor={p.muted}
        style={[{ flex: 1, minWidth: 0, fontSize: 15, color: p.text, paddingVertical: 10 }, style]}
        {...rest}
      />
      {rest.value && rest.onChangeText ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Limpar" hitSlop={12} onPress={() => rest.onChangeText?.('')}>
          <Icon name="close" size={18} color={p.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Card_({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = usePalette();
  return (
    <View style={[{ backgroundColor: p.surface, borderRadius: 20, padding: 16, gap: 10, overflow: 'hidden' }, style]}>
      {children}
    </View>
  );
}

/**
 * Sets with (1) or without (negative, one per miss) pictures in a print language, so a set that
 * was never printed in it is not asked for card after card.
 */
const localArt = new Map<string, number>();

export function CardImage({
  card,
  quality = 'low',
  lang,
  label,
  style,
  instant,
  onLoadEnd,
}: {
  /** Name written in place of a picture that is missing; the card's own name when unset. */
  label?: string;
  card: Pick<Card, 'name'> & Partial<Pick<Card, 'id' | 'origin' | 'category' | 'image' | 'db' | 'setId' | 'setCode' | 'number' | 'serieId' | 'foil' | 'setName' | 'stamp'>>;
  quality?: 'low' | 'high';
  /** Print language to show when there is an image for it. */
  lang?: string;
  style?: StyleProp<ViewStyle>;
  /** Shows the picture at once, without the fade, for a view that is about to be captured. */
  instant?: boolean;
  /** Called with true when the picture is there, and with false when only the name can be shown (a last source may still bring one). */
  onLoadEnd?: (picture: boolean) => void;
}) {
  const p = usePalette();
  const { image, db, setId, setCode, number, serieId, setName } = card;
  // Without a language asked for, the picture follows the language of the screen.
  const screenLang = useCardLang();
  const want = lang ?? screenLang;
  const artKey = `${want}:${setId ?? ''}`;
  const local = want !== 'EN' && !db && (localArt.get(artKey) ?? 0) > -3 ? want : undefined;
  const candidates = useMemo(
    () => imageCandidates({ image, db, setId, setCode, number, serieId, setName }, quality, 'webp', local),
    [image, db, setId, setCode, number, serieId, setName, quality, local],
  );
  // Only asked for when a picture in the language was tried, to tell which of the two came.
  const isEnglish = (url: string) => imageCandidates({ image, db, setId, setCode, number, serieId, setName }, quality, 'webp').includes(url);
  const loaded = (url: string) => {
    if (local && url !== own) {
      const seen = localArt.get(artKey) ?? 0;
      // One picture in the language is enough to keep asking; three misses in a row give up on the set.
      if (!isEnglish(url)) localArt.set(artKey, 1);
      else if (seen <= 0) localArt.set(artKey, seen - 1);
    }
    onLoadEnd?.(true);
  };
  // URLs that failed to load; the next candidate takes over.
  const [failed, setFailed] = useState<Record<string, true>>({});
  // The picture of the stamped card itself, where there is one; it already shows the symbol.
  const { stamp } = card;
  const own = useMemo(() => prizeArt({ stamp, setCode, number }, want), [stamp, setCode, number, want]).find((u) => !failed[u]);
  const direct = own ?? candidates.find((u) => !failed[u]);
  // When every source failed, the wiki is asked for the picture of the card (McDonald's, Trainer Kits),
  // and then the card database for another print of the same card (a Trainer Kit card in its main set).
  const [wiki, setWiki] = useState<string | undefined>();
  const name = card.name;
  const twinOf = card.origin ?? card.id;
  const category = card.category;
  useEffect(() => {
    if (direct) return;
    let alive = true;
    setWiki(undefined);
    wikiImage({ name, setName, setCode, number, db }, quality === 'high' ? 800 : 420)
      .catch(() => undefined)
      .then((url) => url ?? twinImage({ name, id: twinOf, db, category }, quality))
      .then((url) => alive && setWiki(url), () => undefined);
    return () => {
      alive = false;
    };
  }, [direct, name, setName, setCode, number, db, quality, twinOf, category]);
  const src = direct ?? (wiki && !failed[wiki] ? wiki : undefined);
  const symbol = stamp ? printSymbol(stamp) : undefined;
  // A stamp in words is drawn to the size of the picture, which only such a print needs to know.
  const [width, setWidth] = useState(0);
  const words = stamp && !symbol ? stampMark(stamp) : undefined;
  return (
    <View onLayout={words ? (e) => setWidth(e.nativeEvent.layout.width) : undefined} style={[{ aspectRatio: 63 / 88, borderRadius: 8, overflow: 'hidden', backgroundColor: p.surface2 }, style]}>
      {src ? (
        <Image
          source={src}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={instant ? 0 : 150}
          cachePolicy="disk"
          onLoad={() => loaded(src)}
          onError={() => setFailed((f) => ({ ...f, [src]: true }))}
          recyclingKey={src}
        />
      ) : null}
      {src && card.foil ? <FoilSheen foil={card.foil} symbol={symbol} energy={card.category === 'Energy'} /> : null}
      {src && src !== own && symbol && !stampInPicture(card) ? <SymbolMark symbol={symbol} energy={card.category === 'Energy'} /> : null}
      {src && words && width ? <StampMark mark={words} width={width} /> : null}
      {src ? null : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 8 }} onLayout={onLoadEnd && (() => onLoadEnd(false))}>
          <Text style={{ color: p.muted, textAlign: 'center', fontSize: 12 }}>{label ?? card.name}</Text>
        </View>
      )}
    </View>
  );
}

/** What a stamp looks like on the picture: a short text and the colors of the real mark. */
type Stamp = { text: string; bg: string; fg: string };

/** "1st Edition" -> "1ª EDIÇÃO" in black; a reverse pattern by its name. */
export function stampMark(stamp: string): Stamp {
  const short = stampShort(stamp);
  if (/1st edition|1ª edi|primeira edi/i.test(stamp)) return { text: '1ª EDIÇÃO', bg: '#0A0F1F', fg: '#FFFFFF' };
  if (/pr[eé][- ]?(release|lan[cç]amento)/i.test(stamp)) return { text: 'PRÉ-LANÇAMENTO', bg: '#D4283C', fg: '#FFFFFF' };
  if (/^staff/i.test(stamp)) return { text: 'STAFF', bg: '#D4283C', fg: '#FFFFFF' };
  if (/^reverse\b/i.test(stamp)) {
    const what = stamp.replace(/^reverse\s*/i, '').trim();
    return { text: (/^ball$/i.test(what) ? 'BOLA' : what).toUpperCase(), bg: '#FFFFFF', fg: '#D4283C' };
  }
  return { text: short.toUpperCase(), bg: '#C7CCD6', fg: '#0A0F1F' };
}

/**
 * A stamp that is words, drawn where the real one is printed: at the lower right corner of
 * the art. The card databases have one picture for every print of a card, so the mark is what
 * tells them apart at a glance. On a very small picture it is only a dot of the color of the stamp.
 */
function StampMark({ mark, width }: { mark: Stamp; width: number }) {
  if (width < 56) {
    return <View pointerEvents="none" style={{ position: 'absolute', right: '9%', top: '46%', width: Math.max(5, width * 0.14), aspectRatio: 1, borderRadius: 999, backgroundColor: mark.bg, borderWidth: 1, borderColor: mark.fg }} />;
  }
  const size = Math.max(5.5, Math.min(13, width * 0.062));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', right: '8%', top: '45%', maxWidth: '70%', paddingHorizontal: size * 0.6, paddingVertical: size * 0.25, borderRadius: 999, backgroundColor: mark.bg, borderWidth: 1, borderColor: mark.fg, transform: [{ rotate: '-6deg' }] }}>
      <Text numberOfLines={1} style={{ fontSize: size, lineHeight: size * 1.25, fontWeight: '800', letterSpacing: 0.3, color: mark.fg }}>
        {mark.text}
      </Text>
    </View>
  );
}

export function Badge({ text, bg, fg }: { text: string | number; bg: string; fg: string }) {
  return (
    <View style={{ minWidth: 22, minHeight: 22, paddingHorizontal: 6, borderRadius: 999, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

/** Thin bar with "have / total" and the percentage. */
export function ProgressBar({ value, total, label = true, what }: { value: number; total: number; label?: boolean; /** What is counted, written after the total: "versões". */ what?: string }) {
  const p = usePalette();
  const ratio = total > 0 ? Math.min(1, value / total) : 0;
  const done = total > 0 && value >= total;
  const color = done ? '#3DDC97' : p.dark ? p.accent : p.link;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: p.surface2, overflow: 'hidden' }}>
        <View style={{ width: `${ratio * 100}%`, height: 6, borderRadius: 3, backgroundColor: color }} />
      </View>
      {label ? (
        <Text style={{ fontSize: 11, fontWeight: '600', color: value ? p.text : p.muted }}>
          {value ? `${value} de ${total}${what ? ` ${what}` : ''} na coleção · ${Math.floor(ratio * 100)}%` : `Nenhuma de ${total}${what ? ` ${what}` : ''}`}
        </Text>
      ) : null}
    </View>
  );
}

/** Small marker over a card: the icon of where it is and how many, or a word where there is no icon ("Teste 2x"). */
function Marker({ label, icon, value, bg, fg, short }: { label: string; icon?: IconName; value: number | string; bg: string; fg: string; /** Only the number, on a card too small for the word. */ short?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label} ${value}`} style={{ minHeight: short ? 18 : 20, minWidth: 20, paddingHorizontal: short ? 5 : 7, borderRadius: 999, backgroundColor: bg, flexDirection: 'row', gap: 3, alignItems: 'center', justifyContent: 'center' }}>
      {icon ? <Icon name={icon} size={11} color={fg} /> : null}
      <Text maxFontSizeMultiplier={1.4} style={{ color: fg, fontSize: icon ? 11.5 : 10.5, fontWeight: '800' }}>
        {short || icon ? value : `${label} ${value}`}
      </Text>
    </View>
  );
}

/**
 * The price kept from Liga Pokémon for a card, as a small pill; nothing when the card has no quote.
 * Sits over the bottom left corner of a card picture when `over` is set.
 */
export function PriceTag({ cardId, over }: { cardId: string; over?: boolean }) {
  const p = usePalette();
  const quote = useQuotes((s) => s.liga[cardId]);
  if (!quote?.brl) return null;
  // Not of an offer in the condition asked for, or read from a picture: about that much.
  const price = `${isExact(quote) ? '' : '≈ '}${fmtBRL(quote.brl)}`;
  return (
    <View
      accessibilityLabel={`Cotação ${price}`}
      style={[
        { minHeight: 20, paddingHorizontal: 7, borderRadius: 999, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start', backgroundColor: p.dark || over ? '#127A48' : '#D8F5E6' },
        over ? { position: 'absolute', left: 4, bottom: 4 } : null,
      ]}
    >
      <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 10.5, fontWeight: '800', color: p.dark || over ? '#FFFFFF' : '#0B5A36' }}>{price}</Text>
    </View>
  );
}

export function CardTile({
  card,
  owned,
  want,
  coming,
  trade,
  dim,
  onPress,
  onLongPress,
  width,
  note,
  ownedLabel,
  inUse,
  cornerTaken,
}: {
  /** The screen draws a button on the top left corner of the picture: the marks go under it. */
  cornerTaken?: boolean;
  /** Copies of the card in the decks: held by ready ones, and the most a deck being tested asks for. */
  inUse?: { ready: number; test: number };
  card: Card;
  /** What the count over the card says in place of "Tenho", where it counts something else (an opening: "Tirei"). */
  ownedLabel?: string;
  /** One more line under the card, e.g. the database a search result came from. */
  note?: string;
  owned?: number;
  want?: number;
  /** Copies bought that did not arrive yet. */
  coming?: number;
  /** Copies offered for trade or sale. */
  trade?: number;
  /** Fade the card, to tell missing cards from owned ones at a glance. */
  dim?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  width: number;
}) {
  const p = usePalette();
  const name = useLocalName(card);
  // Four cards in a row leave no room for words over the picture.
  const short = width < 96;
  // Normal basic Energy is never counted: there is always enough of it.
  const endless = isBasicEnergy(card) && !ownedLabel;
  // A card printed only in foil says so too, or it would pass for the normal print.
  const label = printLabel(card) ?? (onlyFoil(card) ? FOIL_LABELS.holo : undefined);
  const tint = card.category === 'Trainer' || card.category === 'Energy' ? undefined : typeColor(card.types?.[0]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={short ? [name, cardCode(card), label, owned && `${ownedLabel ?? TERMS.haveShort} ${owned}`, trade && `Troca ${trade}`, want && `${TERMS.wantShort} ${want}`, coming && `${TERMS.coming} ${coming}`].filter(Boolean).join(', ') : undefined}
      onPress={
        onPress
          ? (e) => {
              takeOff(card.id, e);
              onPress();
            }
          : undefined
      }
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => ({ width, gap: 4, opacity: pressed ? 0.75 : 1 })}>
      <View>
        <CardImage card={card} label={name} style={dim && !endless ? { opacity: 0.38 } : undefined} />
        <View style={{ position: 'absolute', top: cornerTaken ? 38 : 4, right: 4, gap: 3, alignItems: 'flex-end' }}>
          {endless || owned ? <Marker short={short} icon={ownedLabel ? undefined : MARKS.have} label={ownedLabel ?? TERMS.haveShort} value={endless ? '∞' : owned!} bg={p.dark ? '#F4F6FF' : '#0E1430'} fg={p.dark ? '#0A0F1F' : '#FFFFFF'} /> : null}
          {trade ? <Marker short={short} icon={MARKS.trade} label={TERMS.tradeShort} value={trade} bg="#FF9F43" fg="#0A0F1F" /> : null}
          {want ? <Marker short={short} icon={MARKS.want} label={TERMS.wantShort} value={want} bg="#4C8DFF" fg="#0A0F1F" /> : null}
          {coming ? <Marker short={short} icon={MARKS.coming} label={TERMS.coming} value={coming} bg="#3DDC97" fg="#0A0F1F" /> : null}
          {inUse?.ready ? <Marker short={short} label="Em uso" value={`${inUse.ready}x`} bg="#C9333A" fg="#FFFFFF" /> : null}
          {inUse?.test ? <Marker short={short} label="Teste" value={`${inUse.test}x`} bg="#7350DE" fg="#FFFFFF" /> : null}
        </View>
        <PriceTag cardId={card.id} over />
      </View>
      {short ? (
        // A name cut to five letters says nothing: the picture tells the card, and one line under it which
        // print it is. It is also what lets a screen full of small cards keep up with a fast scroll.
        <Text numberOfLines={1} style={{ fontSize: 10.5, fontWeight: label && !note ? '700' : '400', color: label && !note ? (card.foil || onlyFoil(card) ? (p.dark ? '#FFD23F' : '#805800') : p.link) : p.muted }}>
          {note ?? label ?? cardCode(card)}
        </Text>
      ) : (
      <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {/* The type of the Pokémon, in its color, once the card was read. */}
        {tint ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tint }} /> : null}
        <Text numberOfLines={1} style={{ flex: 1, fontSize: 12, fontWeight: '600', color: p.text }}>
          {name}
        </Text>
      </View>
      <Text numberOfLines={1} style={{ fontSize: 11, color: p.muted }}>
        {cardCode(card)}
        {card.regulationMark ? ` · ${card.regulationMark}` : ''}
      </Text>
      {/* A foil or stamped print looks like its original, so what sets it apart is written under it. */}
      {note || label ? (
        <Text numberOfLines={2} style={{ fontSize: 11, fontWeight: '700', color: (card.foil || onlyFoil(card)) && !note ? (p.dark ? '#FFD23F' : '#805800') : p.link }}>
          {note ?? label}
        </Text>
      ) : null}
      </>
      )}
    </Pressable>
  );
}

/** Switches a screen between a grid of pictures and one row per item; the icon shows where a tap leads. */
export function ViewToggle({ layout, onToggle }: { layout: 'grid' | 'list'; onToggle: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={layout === 'grid' ? 'Ver em lista' : 'Ver em grade'}
      onPress={onToggle}
      hitSlop={6}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: pressed ? p.surface2 : p.surface, alignItems: 'center', justifyContent: 'center' })}
    >
      <Icon name={layout === 'grid' ? 'list' : 'grid'} size={18} color={p.text} />
    </Pressable>
  );
}

export function Empty({ icon, title, text, children }: { icon: IconName; title: string; text?: string; children?: React.ReactNode }) {
  const p = usePalette();
  return (
    <View style={{ alignItems: 'center', padding: 32, gap: 10 }}>
      <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={28} color={p.muted} />
      </View>
      <H2>{title}</H2>
      {text ? <Muted style={{ textAlign: 'center' }}>{text}</Muted> : null}
      {children}
    </View>
  );
}

/** The background of a screen. It is one plain color: a drawing behind every screen was painted again on each of them. */
export function Screen({ children }: { children: React.ReactNode }) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      {children}
    </View>
  );
}

export { toast } from './Dialog';
