import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalNames } from '../../data/local';
import { useStore } from '../../store';
import { deep, EXTRA_COLORS, HEADING, onColor, TYPE_COLORS, usePalette } from '../../ui/theme';
import type { Accessory, Card } from '../../types';
import { CoverBack } from '../../ui/Scene';
import { CoverStatusBar } from '../../ui/CoverStatusBar';
import { DEFAULT_COVER, onCover, sceneOf } from '../../ui/scenes';
import { Icon, type IconName } from '../../ui/Icon';
import { cardCode } from '../../lib/format';
import { Image } from 'expo-image';
import { Body, Button, CardImage, Chip, H2, Input, Muted } from '../../ui/ui';

export { DEFAULT_COVER };

const ACCESSORY_COLORS = ['#0A0F1F', '#FFFFFF', '#C7CCD6', '#D4283C', '#F2603D', '#F2B705', '#3FA65A', '#19A7A0', '#2E90E6', '#1D3FA8', '#8A54E0', '#E0528F', '#7A4A2B', '#B8922A'];

/** Tilted featured card (or a neutral placeholder card). `sleeve` draws a colored sleeve border around it. */
export function FeaturedCard({ card, width, tilt = 8, sleeve }: { card?: Card; width: number; tilt?: number; sleeve?: string }) {
  const pad = sleeve ? Math.max(2, Math.round(width / 16)) : 0;
  const inner = width - pad * 2;
  return (
    <View
      style={{
        width,
        padding: pad,
        transform: [{ rotate: `${tilt}deg` }],
        shadowColor: '#000',
        shadowOpacity: 0.3,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 6,
        borderRadius: Math.max(5, width / 10),
        backgroundColor: sleeve ?? 'rgba(255,255,255,0.22)',
      }}
    >
      {card ? (
        <CardImage card={card} style={{ width: inner, borderRadius: Math.max(4, inner / 12) }} />
      ) : (
        <View style={{ width: inner, aspectRatio: 63 / 88, borderRadius: Math.max(5, inner / 10), padding: inner / 12, gap: inner / 14 }}>
          <View style={{ flex: 1, borderRadius: inner / 14, backgroundColor: 'rgba(255,255,255,0.35)' }} />
          <View style={{ height: Math.max(3, inner / 14), width: '70%', borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.7)' }} />
        </View>
      )}
    </View>
  );
}

/** Where the illustration is on a card picture: a band under the name, as fractions of the card. */
const ART = { top: 0.125, height: 0.32, width: 0.8 };

/**
 * Only the illustration of a card, without its frame and text: the picture is drawn larger than
 * the window and placed so the band of the art shows through. On a full-art card the same band
 * holds the Pokémon. `sleeve` draws a border in the color of the deck's sleeves.
 */
export function CardArt({ card, width, height, tilt = 0, sleeve }: { card: Card; width: number; height: number; tilt?: number; sleeve?: string }) {
  const pad = sleeve ? Math.max(2, Math.round(width / 22)) : 0;
  const w = width - pad * 2;
  const h = height - pad * 2;
  // Large enough for the band of the art to cover the window both ways.
  const imgH = Math.max(h / ART.height, (w / ART.width) * (88 / 63));
  const imgW = imgH * (63 / 88);
  return (
    <View
      style={{
        width,
        height,
        padding: pad,
        borderRadius: Math.max(5, width / 10),
        backgroundColor: sleeve ?? 'rgba(255,255,255,0.22)',
        transform: [{ rotate: `${tilt}deg` }],
        shadowColor: '#000',
        shadowOpacity: 0.3,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 6,
      }}
    >
      <View style={{ width: w, height: h, borderRadius: Math.max(4, w / 12), overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: (w - imgW) / 2, top: -(ART.top * imgH + (ART.height * imgH - h) / 2), width: imgW }}>
          <CardImage card={{ ...card, foil: undefined }} label="" quality={width > 80 ? 'high' : 'low'} style={{ width: imgW, borderRadius: 0 }} />
        </View>
      </View>
    </View>
  );
}

/** Official artwork of a Pokémon on a clear background, by its number in the Pokédex. */
const pokemonArt = (dex: number) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${dex}.png`;

/**
 * A card on the cover of a deck: the illustration cut from the card or, with `pokemon`, the
 * Pokémon alone. A card with no Pokédex number, or a picture that does not come, keeps the illustration.
 */
function CoverArt({ card, width, height, tilt, sleeve, pokemon }: { card: Card; width: number; height: number; tilt?: number; sleeve?: string; pokemon?: boolean }) {
  const dex = pokemon ? card.dexId?.[0] : undefined;
  const [failed, setFailed] = useState<number | undefined>();
  if (!dex || failed === dex) return <CardArt card={card} width={width} height={height} tilt={tilt} sleeve={sleeve} />;
  // Taller than the window of the art, since nothing frames it.
  const size = height * 1.25;
  return (
    <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
      <Image source={pokemonArt(dex)} style={{ width: size, height: size }} contentFit="contain" transition={150} cachePolicy="disk" onError={() => setFailed(dex)} accessibilityLabel={card.name} />
    </View>
  );
}

const DEFAULT_SLEEVE = '#0E1430';
const DEFAULT_DECKBOX = '#26304F';

/**
 * A deck at a glance: its deck box, a sleeved card seen from the back and, in front, the
 * illustration of its main card, each in the color chosen for the deck. With `second`, the
 * illustration of that card takes the place of the back of the card. `width` sets the scale:
 * the drawing is about twice as wide. `pokemon`: the Pokémon alone, without the frame of the art.
 */
export function DeckArt({ card, second, width, sleeve, deckbox, pokemon }: { card?: Card; second?: Card; width: number; sleeve?: string; deckbox?: string; pokemon?: boolean }) {
  const w = width;
  const box = deckbox ?? DEFAULT_DECKBOX;
  const back = sleeve ?? DEFAULT_SLEEVE;
  const onBox = onColor(box) === '#FFFFFF' ? 'rgba(255,255,255,' : 'rgba(10,15,31,';
  const onBack = onColor(back) === '#FFFFFF' ? 'rgba(255,255,255,' : 'rgba(10,15,31,';
  const boxW = w * 0.72;
  const boxH = w * 1.12;
  const backW = w * 0.9;
  const shadow = { shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 4 } as const;
  return (
    <View style={{ width: w * 2.02, height: w * 1.62 }}>
      {/* Deck box, standing, with its lid. */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          bottom: w * 0.04,
          width: boxW,
          height: boxH,
          borderRadius: w * 0.09,
          backgroundColor: box,
          borderWidth: 1,
          borderColor: `${onBox}0.22)`,
          overflow: 'hidden',
          ...shadow,
        }}
      >
        <View style={{ height: '34%', backgroundColor: `${onBox}0.14)`, borderBottomWidth: 1, borderBottomColor: `${onBox}0.3)` }} />
        <View style={{ alignSelf: 'center', marginTop: -w * 0.05, width: boxW * 0.34, height: w * 0.1, borderRadius: w * 0.05, backgroundColor: `${onBox}0.34)` }} />
      </View>
      {second ? (
        <View style={{ position: 'absolute', left: w * 0.42, top: w * 0.66 }}>
          <CoverArt card={second} width={w * 1.2} height={w * 0.86} tilt={-7} sleeve={sleeve} pokemon={pokemon} />
        </View>
      ) : (
        <>
          {/* A sleeved card seen from the back. */}
          <View
            style={{
              position: 'absolute',
              left: w * 0.5,
              top: w * 0.16,
              width: backW,
              aspectRatio: 63 / 88,
              borderRadius: Math.max(4, backW / 10),
              backgroundColor: back,
              borderWidth: 1,
              borderColor: `${onBack}0.22)`,
              padding: backW * 0.09,
              transform: [{ rotate: '-9deg' }],
              ...shadow,
            }}
          >
            <View style={{ flex: 1, borderRadius: backW / 14, borderWidth: 1, borderColor: `${onBack}0.26)`, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: backW * 0.3, height: backW * 0.3, borderRadius: backW * 0.15, borderWidth: Math.max(1.5, backW * 0.04), borderColor: `${onBack}0.3)` }} />
            </View>
          </View>
        </>
      )}
      {card ? (
        // The Pokémon of the main card, and of the next one under it when the deck has two.
        <View style={{ position: 'absolute', right: w * 0.02, top: second ? 0 : w * 0.3 }}>
          <CoverArt card={card} width={w * 1.34} height={w * 0.96} tilt={second ? 5 : 6} sleeve={sleeve} pokemon={pokemon} />
        </View>
      ) : (
        <View style={{ position: 'absolute', right: w * 0.05, top: 0 }}>
          <FeaturedCard width={w} tilt={8} sleeve={sleeve} />
        </View>
      )}
    </View>
  );
}

/** Compact line listing accessories: colored icon + name. */
export function AccessoryLine({ items, color }: { items: [IconName, Accessory | undefined][]; color?: string }) {
  const p = usePalette();
  const shown = items.filter((i): i is [IconName, Accessory] => !!i[1]?.name);
  if (!shown.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 2 }}>
      {shown.map(([icon, acc]) => (
        <View key={icon} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' }}>
          <View style={{ width: 16, height: 16, borderRadius: 5, backgroundColor: acc.color, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(127,127,127,0.4)' }}>
            <Icon name={icon} size={10} color={onColor(acc.color)} />
          </View>
          <Text numberOfLines={1} style={{ fontSize: 11, color: color ?? p.muted, flexShrink: 1 }}>
            {acc.name}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Small cover tile used in horizontal lists (binders). */
export function CoverTile({
  color,
  card,
  title,
  meta,
  progress,
  onPress,
  onLongPress,
  onMore,
  style,
  sleeve,
}: {
  color: string;
  card?: Card;
  sleeve?: string;
  title: string;
  meta?: string;
  progress?: number;
  onPress?: () => void;
  onLongPress?: () => void;
  /** The button that opens what holding the tile opens. */
  onMore?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const type = card?.types?.[0];
  const fg = onCover(color, type, onColor);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => [
        { width: 150, height: 206, borderRadius: 22, backgroundColor: color, padding: 14, justifyContent: 'space-between', overflow: 'hidden', opacity: pressed ? 0.85 : 1 },
        style,
      ]}
    >
      <CoverBack color={color} type={type} />
      <View style={{ alignItems: 'flex-end', paddingTop: 6, paddingRight: 6 }}>
        <FeaturedCard card={card} width={74} sleeve={sleeve} />
        {onMore ? (
          <View style={{ position: 'absolute', left: -6, top: -6 }}>
            <CoverButton icon="more" label={`Mais opções de ${title}`} color={color} type={type} onPress={onMore} />
          </View>
        ) : null}
      </View>
      <View style={{ gap: 6 }}>
        <Text numberOfLines={1} style={{ fontFamily: HEADING, fontSize: 18, color: fg }}>
          {title}
        </Text>
        {progress !== undefined ? (
          <View style={{ height: 6, borderRadius: 3, backgroundColor: fg === '#FFFFFF' ? 'rgba(255,255,255,0.28)' : 'rgba(10,15,31,0.2)' }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: fg, width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` }} />
          </View>
        ) : null}
        {meta ? (
          <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '600', color: fg }}>
            {meta}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Large header cover for binder and deck screens. */
export function CoverHeader({
  color,
  card,
  eyebrow,
  title,
  subtitle,
  onBack,
  gone,
  onLayout,
  right,
  children,
  sleeve,
  art,
  textWidth = '64%',
  type,
}: {
  color: string;
  /** The type of the main card, which gives the scene while no color was picked. */
  type?: string;
  card?: Card;
  sleeve?: string;
  /** Drawing shown on the right in place of the featured card alone. */
  art?: React.ReactNode;
  /** Room left for the title beside the drawing. */
  textWidth?: `${number}%`;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  onBack?: () => void;
  /** The page was scrolled past the cover, which is no longer behind the clock. */
  gone?: boolean;
  /** Measures the cover, for `gone` (see useCoverScroll). */
  onLayout?: (e: LayoutChangeEvent) => void;
  right?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const place = type ?? card?.types?.[0];
  const fg = onCover(color, place, onColor);
  // Over a scene the buttons are dark glass, so they are seen on a bright sky too.
  const soft = sceneOf(color, place) ? 'rgba(11,16,36,0.55)' : fg === '#FFFFFF' ? 'rgba(255,255,255,0.18)' : 'rgba(10,15,31,0.12)';
  return (
    <View
      onLayout={onLayout}
      style={{
        backgroundColor: color,
        paddingTop: insets.top + 12,
        paddingHorizontal: 20,
        paddingBottom: 20,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        overflow: 'hidden',
        gap: 12,
      }}
    >
      <CoverStatusBar ink={fg} gone={!!gone} />
      <CoverBack color={color} type={place} dim />
      <View style={{ position: 'absolute', right: art ? 12 : 22, top: insets.top + 18 }}>
        {art ?? <FeaturedCard card={card} width={96} tilt={9} sleeve={sleeve} />}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            onPress={onBack}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: soft, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="back" size={20} color={fg} />
          </Pressable>
        ) : null}
        {right}
      </View>
      <View style={{ gap: 4, maxWidth: textWidth }}>
        {eyebrow ? <Text style={{ fontSize: 12, fontWeight: '700', letterSpacing: 1, color: fg }}>{eyebrow.toUpperCase()}</Text> : null}
        <Text style={{ fontFamily: HEADING, fontSize: 30, letterSpacing: -0.8, lineHeight: 33, color: fg }}>{title}</Text>
        {subtitle ? <Text style={{ fontSize: 13, color: fg }}>{subtitle}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** A round button over a cover. `on`: lit, for a mark that is set (a favorite). */
export function CoverButton({ icon, label, onPress, color, type, on }: { icon: IconName; label: string; onPress: () => void; color: string; type?: string; on?: boolean }) {
  const fg = onCover(color, type, onColor);
  const back = sceneOf(color, type) ? 'rgba(11,16,36,0.55)' : fg === '#FFFFFF' ? 'rgba(255,255,255,0.18)' : 'rgba(10,15,31,0.12)';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: on ? '#FFD23F' : back, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <Icon name={icon} size={20} color={on ? '#0B1024' : fg} />
    </Pressable>
  );
}

export function CoverPill({ text, color, solid, type }: { text: string; color: string; solid?: boolean; type?: string }) {
  const scene = sceneOf(color, type);
  const fg = onCover(color, type, onColor);
  return (
    <View
      style={{
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: solid ? fg : fg === '#FFFFFF' ? `rgba(11,16,36,${scene ? 0.6 : 0.3})` : 'rgba(255,255,255,0.45)',
      }}
    >
      <Text style={{ fontSize: 12, fontWeight: '700', color: solid ? (scene ? '#0B1024' : deep(color)) : fg }}>{text}</Text>
    </View>
  );
}

/** Bottom sheet to customize a cover: by type, by color, or with a featured card. */
/** "Équipe Rocket" and "equipe rocket" are the same search; so are "DLR 63" and "DLR 063". */
const plain = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b0+(?=\d)/g, '')
    .trim();

export function CoverPicker({
  visible,
  onClose,
  color,
  coverCardId,
  cardIds,
  onChange,
  accessories,
  onAccessory,
  secondCardId,
  secondAuto,
  onSecond,
  artStyle,
  onArtStyle,
}: {
  /** Decks: a second card on the cover. `secondAuto` is the one that shows while none is picked. */
  secondCardId?: string;
  secondAuto?: Card;
  onSecond?: (cardId: string | undefined) => void;
  /** Decks: what the cover shows of its cards. */
  artStyle?: 'art' | 'pokemon';
  onArtStyle?: (style: 'art' | 'pokemon') => void;
  visible: boolean;
  onClose: () => void;
  color: string;
  coverCardId?: string;
  cardIds: string[];
  onChange: (patch: { color?: string; coverCardId?: string | undefined }) => void;
  /** `placeholder` asks for a name too; without it the accessory is just a color. */
  accessories?: { key: string; label: string; placeholder?: string; value?: Accessory }[];
  onAccessory?: (key: string, value: Accessory | undefined) => void;
}) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const cards = useStore((s) => s.cards);
  const options = useMemo(() => Array.from(new Set(cardIds)).map((id) => cards[id]).filter((c): c is Card => !!c), [cardIds.join(','), cards]);
  const local = useLocalNames(options);
  const { width } = useWindowDimensions();
  // The featured card is chosen on a page of its own: a search field and all the cards in a grid.
  const [picking, setPicking] = useState<false | 1 | 2>(false);
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (!visible) {
      setPicking(false);
      setQuery('');
    }
  }, [visible]);
  const COLS = 4;
  const GAP = 8;
  const tile = Math.floor((width - 40 - GAP * (COLS - 1)) / COLS);
  const found = useMemo(() => {
    const q = plain(query);
    if (!q) return options;
    return options.filter((c) => plain(`${local.name(c)} ${c.name} ${cardCode(c)}`).includes(q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, query, local.names]);
  const current = coverCardId ? cards[coverCardId] : undefined;
  const second = secondCardId ? cards[secondCardId] : undefined;
  const Swatch = ({ c, label }: { c: string; label?: string }) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? c} onPress={() => onChange({ color: c })} style={{ alignItems: 'center', gap: 4, width: 58 }}>
      <View
        style={{
          width: 46,
          height: 46,
          borderRadius: 16,
          backgroundColor: c,
          borderWidth: color === c ? 3 : 0,
          borderColor: p.text,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {color === c ? <Icon name="check" size={18} color={onColor(c)} /> : null}
      </View>
      {label ? <Muted style={{ fontSize: 10 }}>{label}</Muted> : null}
    </Pressable>
  );
  return (
    <Modal visible={visible} animationType="slide" transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {/* As in ui/Sheet: the window reaches behind the bars, so the keyboard does not make it smaller. */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Fechar" style={{ flex: 1, backgroundColor: '#0008' }} onPress={onClose} />
      {picking ? (
        <View style={{ height: '86%', backgroundColor: p.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: insets.bottom + 12 }}>
          <View style={{ padding: 20, paddingBottom: 12, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Voltar para a capa"
                onPress={() => setPicking(false)}
                hitSlop={8}
                style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: pressed ? p.surface2 : p.surface, alignItems: 'center', justifyContent: 'center' })}
              >
                <Icon name="back" size={18} color={p.text} />
              </Pressable>
              <H2 style={{ flex: 1 }}>{picking === 2 ? 'Segunda carta da capa' : 'Carta em destaque'}</H2>
            </View>
            <Input icon="search" value={query} onChangeText={setQuery} placeholder="Nome ou código (ex.: Umbreon, DLR 63)" autoCorrect={false} autoCapitalize="none" />
            <Muted style={{ fontSize: 12 }}>{query.trim() ? `${found.length} de ${options.length} cartas` : `${options.length} cartas. Toque na que vai na capa.`}</Muted>
          </View>
          <FlatList
            data={found}
            key={COLS}
            numColumns={COLS}
            keyExtractor={(c) => c.id}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={20}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12, gap: GAP }}
            columnWrapperStyle={{ gap: GAP }}
            ListEmptyComponent={<Body style={{ color: p.muted }}>Nenhuma carta daqui com "{query.trim()}".</Body>}
            renderItem={({ item: c }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${local.name(c)} ${cardCode(c)} como ${picking === 2 ? 'segunda' : 'destaque'}`}
                onPress={() => {
                  if (picking === 2) onSecond?.(c.id);
                  else onChange({ coverCardId: c.id });
                  setPicking(false);
                  setQuery('');
                }}
                style={({ pressed }) => ({ width: tile, opacity: pressed ? 0.8 : 1 })}
              >
                <CardImage card={c} label={local.name(c)} style={{ borderRadius: 6, borderWidth: (picking === 2 ? secondCardId : coverCardId) === c.id ? 3 : 0, borderColor: p.accent }} />
              </Pressable>
            )}
          />
        </View>
      ) : (
      <View style={{ maxHeight: '82%', backgroundColor: p.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: insets.bottom + 12 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 18 }}>
          <H2>Personalizar</H2>
          <Muted style={{ fontWeight: '700', letterSpacing: 0.5 }}>CARTA EM DESTAQUE</Muted>
          {options.length ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Escolher a carta em destaque" onPress={() => setPicking(1)}>
                {current ? (
                  <CardImage card={current} label={local.name(current)} style={{ width: 64, borderRadius: 6 }} />
                ) : (
                  <View style={{ width: 64, aspectRatio: 63 / 88, borderRadius: 8, borderWidth: 1.5, borderStyle: 'dashed', borderColor: p.muted, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="image" size={20} color={p.muted} />
                  </View>
                )}
              </Pressable>
              <View style={{ flex: 1, gap: 8 }}>
                <View>
                  <Body numberOfLines={1} style={{ fontWeight: '700' }}>
                    {current ? local.name(current) : 'Nenhuma carta na capa'}
                  </Body>
                  {current ? <Muted style={{ fontSize: 12 }}>{cardCode(current)}</Muted> : null}
                </View>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Button small icon="search" label={current ? 'Trocar a carta' : 'Escolher a carta'} onPress={() => setPicking(1)} />
                  {current ? <Button small variant="secondary" label="Remover" onPress={() => onChange({ coverCardId: undefined })} /> : null}
                </View>
              </View>
            </View>
          ) : (
            <Body style={{ color: p.muted }}>Adicione cartas para escolher uma como destaque.</Body>
          )}
          {onSecond && options.length ? (
            <>
              <Muted style={{ fontWeight: '700', letterSpacing: 0.5 }}>SEGUNDA CARTA DA CAPA</Muted>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <Pressable accessibilityRole="button" accessibilityLabel="Escolher a segunda carta da capa" onPress={() => setPicking(2)}>
                  {second ?? secondAuto ? (
                    <CardImage card={(second ?? secondAuto)!} label={local.name((second ?? secondAuto)!)} style={{ width: 64, borderRadius: 6, opacity: second ? 1 : 0.6 }} />
                  ) : (
                    <View style={{ width: 64, aspectRatio: 63 / 88, borderRadius: 8, borderWidth: 1.5, borderStyle: 'dashed', borderColor: p.muted, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="image" size={20} color={p.muted} />
                    </View>
                  )}
                </Pressable>
                <View style={{ flex: 1, gap: 8 }}>
                  <View>
                    <Body numberOfLines={1} style={{ fontWeight: '700' }}>
                      {second ? local.name(second) : secondAuto ? local.name(secondAuto) : 'Nenhuma'}
                    </Body>
                    <Muted style={{ fontSize: 12 }}>{second ? cardCode(second) : 'Automática: o Pokémon com mais cópias no deck'}</Muted>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                    <Button small icon="search" label={second ? 'Trocar a segunda' : 'Escolher a segunda'} onPress={() => setPicking(2)} />
                    {second ? <Button small variant="secondary" label="Voltar à automática" onPress={() => onSecond(undefined)} /> : null}
                  </View>
                </View>
              </View>
            </>
          ) : null}
          {onArtStyle ? (
            <>
              <Muted style={{ fontWeight: '700', letterSpacing: 0.5 }}>O QUE APARECE NA CAPA</Muted>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label="Ilustração da carta" active={artStyle !== 'pokemon'} onPress={() => onArtStyle('art')} />
                <Chip label="Pokémon sem fundo" active={artStyle === 'pokemon'} onPress={() => onArtStyle('pokemon')} />
              </View>
              <Muted style={{ fontSize: 12 }}>
                {artStyle === 'pokemon'
                  ? 'A arte oficial do Pokémon, pelo número da Pokédex. Mega e formas regionais aparecem na forma comum; Treinador e Energia ficam com a ilustração da carta.'
                  : 'A ilustração recortada da própria carta.'}
              </Muted>
            </>
          ) : null}
          <Muted style={{ fontWeight: '700', letterSpacing: 0.5 }}>POR TIPO</Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {TYPE_COLORS.map((t) => (
              <Swatch key={t.key} c={t.color} label={t.label} />
            ))}
          </View>
          <Muted style={{ fontWeight: '700', letterSpacing: 0.5 }}>OUTRAS CORES</Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {EXTRA_COLORS.map((c) => (
              <Swatch key={c} c={c} />
            ))}
          </View>
          {accessories?.map((a) => (
            <View key={a.key} style={{ gap: 8 }}>
              <Muted style={{ fontWeight: '700', letterSpacing: 0.5 }}>{a.label.toUpperCase()}</Muted>
              {a.placeholder ? (
                <TextInput
                  value={a.value?.name ?? ''}
                  placeholder={a.placeholder}
                  placeholderTextColor={p.muted}
                  onChangeText={(t) => onAccessory?.(a.key, t ? { name: t, color: a.value?.color ?? ACCESSORY_COLORS[0] } : undefined)}
                  style={{ minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface, color: p.text, paddingHorizontal: 14, fontSize: 15 }}
                />
              ) : null}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
                {!a.placeholder ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${a.label}: cor padrão`}
                    onPress={() => onAccessory?.(a.key, undefined)}
                    style={{ width: 36, height: 36, borderRadius: 12, borderWidth: a.value ? 1 : 3, borderStyle: a.value ? 'dashed' : 'solid', borderColor: a.value ? p.muted : p.accent, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name="close" size={14} color={p.muted} />
                  </Pressable>
                ) : null}
                {ACCESSORY_COLORS.map((c) => (
                  <Pressable
                    accessibilityRole="button"
                    key={c}
                    accessibilityLabel={`Cor ${c}`}
                    onPress={() => onAccessory?.(a.key, { name: a.value?.name ?? '', color: c })}
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 12,
                      backgroundColor: c,
                      borderWidth: a.value?.color === c ? 3 : 1,
                      borderColor: a.value?.color === c ? p.accent : p.border,
                    }}
                  />
                ))}
              </ScrollView>
            </View>
          ))}
          <Button label="Pronto" onPress={onClose} />
        </ScrollView>
      </View>
      )}
      </KeyboardAvoidingView>
    </Modal>
  );
}
