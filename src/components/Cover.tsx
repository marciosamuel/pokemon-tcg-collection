import React from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { EXTRA_COLORS, HEADING, onColor, TYPE_COLORS, usePalette } from '../theme';
import type { Accessory, Card } from '../types';
import { EnergyPattern } from './EnergyPattern';
import { Icon, type IconName } from './Icon';
import { Body, Button, CardImage, H2, Muted } from './ui';

export const DEFAULT_COVER = '#4C8DFF';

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

const DEFAULT_SLEEVE = '#0E1430';
const DEFAULT_DECKBOX = '#26304F';

/**
 * A deck at a glance: its deck box, a sleeved card seen from the back and the featured card in
 * front, each in the color chosen for the deck. `width` is the width of the featured card.
 */
export function DeckArt({ card, width, sleeve, deckbox }: { card?: Card; width: number; sleeve?: string; deckbox?: string }) {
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
      <View style={{ position: 'absolute', right: w * 0.05, top: 0 }}>
        <FeaturedCard card={card} width={w} tilt={8} sleeve={sleeve} />
      </View>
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
  style?: StyleProp<ViewStyle>;
}) {
  const fg = onColor(color);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        { width: 150, height: 206, borderRadius: 22, backgroundColor: color, padding: 14, justifyContent: 'space-between', overflow: 'hidden', opacity: pressed ? 0.85 : 1 },
        style,
      ]}
    >
      <EnergyPattern color={fg === '#FFFFFF' ? 'rgba(255,255,255,0.16)' : 'rgba(10,15,31,0.12)'} />
      <View style={{ alignItems: 'flex-end', paddingTop: 6, paddingRight: 6 }}>
        <FeaturedCard card={card} width={74} sleeve={sleeve} />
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
  right,
  children,
  sleeve,
  art,
  textWidth = '64%',
}: {
  color: string;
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
  right?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const fg = onColor(color);
  const soft = fg === '#FFFFFF' ? 'rgba(255,255,255,0.18)' : 'rgba(10,15,31,0.12)';
  return (
    <View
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
      <EnergyPattern color={fg === '#FFFFFF' ? 'rgba(255,255,255,0.16)' : 'rgba(10,15,31,0.12)'} />
      <View style={{ position: 'absolute', right: art ? 12 : 22, top: insets.top + 18 }}>
        {art ?? <FeaturedCard card={card} width={96} tilt={9} sleeve={sleeve} />}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {onBack ? (
          <Pressable
            accessibilityLabel="Voltar"
            onPress={onBack}
            style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: soft, alignItems: 'center', justifyContent: 'center' }}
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

export function CoverPill({ text, color, solid }: { text: string; color: string; solid?: boolean }) {
  const fg = onColor(color);
  return (
    <View
      style={{
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: solid ? fg : fg === '#FFFFFF' ? 'rgba(10,15,31,0.3)' : 'rgba(255,255,255,0.45)',
      }}
    >
      <Text style={{ fontSize: 12, fontWeight: '700', color: solid ? color : fg }}>{text}</Text>
    </View>
  );
}

/** Bottom sheet to customize a cover: by type, by color, or with a featured card. */
export function CoverPicker({
  visible,
  onClose,
  color,
  coverCardId,
  cardIds,
  onChange,
  accessories,
  onAccessory,
}: {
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
  const options = cardIds.map((id) => cards[id]).filter((c): c is Card => !!c);
  const Swatch = ({ c, label }: { c: string; label?: string }) => (
    <Pressable accessibilityLabel={label ?? c} onPress={() => onChange({ color: c })} style={{ alignItems: 'center', gap: 4, width: 58 }}>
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
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: '#0008' }} onPress={onClose} />
      <View style={{ maxHeight: '82%', backgroundColor: p.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: insets.bottom + 12 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }}>
          <H2>Personalizar</H2>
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
          <Muted style={{ fontWeight: '700', letterSpacing: 0.5 }}>CARTA EM DESTAQUE</Muted>
          {options.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              <Pressable
                onPress={() => onChange({ coverCardId: undefined })}
                style={{
                  width: 70,
                  aspectRatio: 63 / 88,
                  borderRadius: 8,
                  borderWidth: 1.5,
                  borderStyle: 'dashed',
                  borderColor: p.muted,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Muted style={{ fontSize: 11 }}>Nenhuma</Muted>
              </Pressable>
              {options.slice(0, 80).map((c) => (
                <Pressable key={c.id} onPress={() => onChange({ coverCardId: c.id })}>
                  <CardImage card={c} style={{ width: 70, borderWidth: coverCardId === c.id ? 3 : 0, borderColor: p.accent }} />
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <Body style={{ color: p.muted }}>Adicione cartas para escolher uma como destaque.</Body>
          )}
          {accessories?.map((a) => (
            <View key={a.key} style={{ gap: 8 }}>
              <Muted style={{ fontWeight: '700', letterSpacing: 0.5 }}>{a.label.toUpperCase()}</Muted>
              {a.placeholder ? (
                <TextInput
                  value={a.value?.name ?? ''}
                  placeholder={a.placeholder}
                  placeholderTextColor={p.muted}
                  onChangeText={(t) => onAccessory?.(a.key, t ? { name: t, color: a.value?.color ?? ACCESSORY_COLORS[0] } : undefined)}
                  style={{ height: 46, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface, color: p.text, paddingHorizontal: 14, fontSize: 15 }}
                />
              ) : null}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {!a.placeholder ? (
                  <Pressable
                    accessibilityLabel={`${a.label}: cor padrão`}
                    onPress={() => onAccessory?.(a.key, undefined)}
                    style={{ width: 36, height: 36, borderRadius: 12, borderWidth: a.value ? 1 : 3, borderStyle: a.value ? 'dashed' : 'solid', borderColor: a.value ? p.muted : p.accent, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name="close" size={14} color={p.muted} />
                  </Pressable>
                ) : null}
                {ACCESSORY_COLORS.map((c) => (
                  <Pressable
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
    </Modal>
  );
}
