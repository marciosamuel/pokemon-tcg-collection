import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cardFromBrief, getSet, imageCandidates, type CardDb, type SetBrief } from '../../data/tcgdex';
import { HEADING, usePalette } from '../../ui/theme';
import { useLocalSetNames } from '../../data/local';
import { count } from '../../lib/format';
import { ProgressBar } from '../../ui/ui';

type Extra = { code?: string; year?: string; art: string[] };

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
  onLongPress,
  note,
  row,
}: {
  /** Laid out as a row of a list: the logo beside the name. */
  row?: boolean;
  /** One more line, e.g. how many cards of the set are on the screen that lists it. */
  note?: string;
  set: SetBrief;
  db?: CardDb;
  owned: number;
  width: number;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const p = usePalette();
  const setName = useLocalSetNames();
  const key = `${db}:${set.id}`;
  const [extra, setExtra] = useState<Extra>(extraCache.get(key) ?? { art: [] });
  // Pictures that failed to load; the next one in the list takes over.
  const [failed, setFailed] = useState<Record<string, true>>({});
  const total = set.cardCount?.total ?? 0;

  // Code, year and a fallback picture come from the set detail, loaded only for tiles on screen.
  useEffect(() => {
    if (extraCache.has(key)) return;
    let alive = true;
    getSet(set.id, db)
      .then(async (d) => {
        // The sample goes through the same path as any card, so it gets the same code and the same
        // second image source. A few cards are tried, since the first one may have no picture.
        const picks = [d.cards.find((c) => c.image), d.cards[0], d.cards[Math.floor(d.cards.length / 2)]].filter((c): c is NonNullable<typeof c> => !!c);
        const samples = await Promise.all(Array.from(new Set(picks)).map((c) => cardFromBrief(c, d.name, db)));
        const code = samples[0]?.setCode ?? d.abbreviation?.official ?? d.tcgOnline ?? (db === 'en' ? undefined : d.id);
        const art = Array.from(new Set(samples.flatMap((c) => imageCandidates(c, 'high'))));
        const e: Extra = { code, year: d.releaseDate?.slice(0, 4), art };
        extraCache.set(key, e);
        if (alive) setExtra(e);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [key, set.id, db]);

  const logoUrl = set.logo ? `${set.logo}.webp` : undefined;
  const logo = logoUrl && !failed[logoUrl] ? logoUrl : undefined;
  const art = extra.art.find((u) => !failed[u]);
  const fail = (u: string) => setFailed((f) => ({ ...f, [u]: true }));
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => ({ width, flexDirection: row ? 'row' : 'column', backgroundColor: p.surface, borderRadius: 18, overflow: 'hidden', opacity: pressed ? 0.8 : 1 })}
    >
      <View style={{ height: row ? undefined : 84, minHeight: 84, width: row ? 116 : undefined, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
        {!logo && art ? (
          <>
            {/* No logo: a slice of card art with the code on top keeps the list visual. */}
            <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: '22%', left: '50%' }} cachePolicy="disk" transition={150} onError={() => fail(art)} recyclingKey={art} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,15,31,0.45)' }]} />
            <Text style={{ fontFamily: HEADING, fontSize: 24, color: '#FFFFFF' }}>{extra.code ?? set.id.toUpperCase()}</Text>
          </>
        ) : logo ? (
          <Image source={logo} style={{ width: row ? 96 : width - 28, height: 60 }} contentFit="contain" cachePolicy="disk" transition={150} onError={() => fail(logo)} />
        ) : (
          <Text style={{ fontFamily: HEADING, fontSize: 24, color: p.muted }}>{extra.code ?? set.id.toUpperCase()}</Text>
        )}
      </View>
      <View style={{ padding: 12, gap: 6, flex: row ? 1 : undefined, justifyContent: 'center' }}>
        <Text numberOfLines={2} style={{ fontFamily: HEADING, fontSize: 14, color: p.text, minHeight: row ? undefined : 36 }}>
          {db === 'en' ? setName(set.id, set.name) : set.name}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 11, color: p.muted }}>
          {[extra.code, extra.year, total ? count(total, 'carta', 'cartas') : ''].filter(Boolean).join(' · ')}
        </Text>
        {note ? <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '700', color: p.link }}>{note}</Text> : null}
        {/* A set whose size is not known has no bar to fill. */}
        {total ? <ProgressBar value={owned} total={total} /> : null}
      </View>
    </Pressable>
  );
}
