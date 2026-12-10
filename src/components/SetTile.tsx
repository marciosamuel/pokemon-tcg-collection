import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getSet, imageCandidates, type CardDb, type SetBrief } from '../api/tcgdex';
import { HEADING, usePalette } from '../theme';
import { ProgressBar } from './ui';

type Extra = { code?: string; year?: string; art?: string };

const extraCache = new Map<string, Extra>();

/**
 * Card for one expansion: logo (or the art of a card from the set when there is no logo),
 * name, code and how much of the set is owned.
 */
export function SetTile({
  set,
  db = 'en',
  owned,
  width,
  onPress,
}: {
  set: SetBrief;
  db?: CardDb;
  owned: number;
  width: number;
  onPress: () => void;
}) {
  const p = usePalette();
  const key = `${db}:${set.id}`;
  const [extra, setExtra] = useState<Extra>(extraCache.get(key) ?? {});
  const total = set.cardCount?.total ?? 0;

  // Code, year and a fallback picture come from the set detail, loaded only for tiles on screen.
  useEffect(() => {
    if (extraCache.has(key)) return;
    let alive = true;
    getSet(set.id, db)
      .then((d) => {
        const sample = d.cards.find((c) => c.image) ?? d.cards[0];
        const code = d.abbreviation?.official ?? d.tcgOnline ?? (db === 'en' ? undefined : d.id);
        const art = sample
          ? imageCandidates({ image: sample.image, db: db === 'en' ? undefined : db, setId: d.id, setCode: code, number: sample.localId, serieId: d.serie?.id }, 'high')[0]
          : undefined;
        const e: Extra = { code, year: d.releaseDate?.slice(0, 4), art };
        extraCache.set(key, e);
        if (alive) setExtra(e);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [key, set.id, db]);

  const logo = set.logo ? `${set.logo}.webp` : undefined;
  return (
    <Pressable
      onPress={onPress}
      style={{ width, backgroundColor: p.surface, borderWidth: 1, borderColor: owned ? p.link : p.border, borderRadius: 18, overflow: 'hidden' }}
    >
      <View style={{ height: 84, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
        {!logo && extra.art ? (
          <>
            {/* No logo: a slice of card art with the code on top keeps the list visual. */}
            <Image source={extra.art} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: '22%', left: '50%' }} cachePolicy="disk" transition={150} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,15,31,0.45)' }]} />
            <Text style={{ fontFamily: HEADING, fontSize: 24, color: '#FFFFFF' }}>{extra.code ?? set.id.toUpperCase()}</Text>
          </>
        ) : logo ? (
          <Image source={logo} style={{ width: width - 28, height: 60 }} contentFit="contain" cachePolicy="disk" transition={150} />
        ) : (
          <Text style={{ fontFamily: HEADING, fontSize: 24, color: p.muted }}>{extra.code ?? set.id.toUpperCase()}</Text>
        )}
      </View>
      <View style={{ padding: 12, gap: 6 }}>
        <Text numberOfLines={2} style={{ fontFamily: HEADING, fontSize: 14, color: p.text, minHeight: 36 }}>
          {set.name}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 11, color: p.muted }}>
          {[extra.code, extra.year, `${total} cartas`].filter(Boolean).join(' · ')}
        </Text>
        <ProgressBar value={owned} total={total} />
      </View>
    </Pressable>
  );
}
