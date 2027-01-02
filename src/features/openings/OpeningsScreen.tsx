import React, { useMemo } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuotes } from '../quotes/quotes';
import { Button, Card_, Empty, H2, IconButton, Muted, Screen, Title } from '../../ui/ui';
import type { StackProps } from '../../navigation';
import { useStore } from '../../store';
import { useLocalNames } from '../../data/local';
import type { Opening, OpeningKind } from '../../types';
import { useOpenings } from './store';
import { chip, usePalette } from '../../ui/theme';
import { count, fmtBRL, stamp } from '../../lib/format';
import { copiesOf, expansionsLabel, openingTotals } from './openings';
import { kindLabel, OpeningStats } from './OpeningScreen';

/** The openings the person kept, the newest first, with what all of them cost and gave back. */
export function OpeningsScreen({ navigation }: StackProps<'Openings'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const openings = useOpenings((s) => s.openings);
  const liga = useQuotes((s) => s.liga);
  const lang = useStore((s) => s.settings.defaultLang);
  const known = useStore((s) => s.cards);
  const local = useLocalNames();

  const rows = useMemo(() => [...openings].sort((a, b) => b.at - a.at).map((o) => ({ o, t: openingTotals(o, liga) })), [openings, liga]);
  // The sum only sets value against cost for the openings that say what was paid.
  const paidRows = rows.filter((r) => r.o.cost);
  const cost = paidRows.reduce((a, r) => a + (r.o.cost ?? 0), 0);
  const value = rows.reduce((a, r) => a + r.t.value, 0);
  const paidValue = paidRows.reduce((a, r) => a + r.t.value, 0);
  const unquoted = rows.reduce((a, r) => a + r.t.cards - r.t.priced, 0);
  const packs = rows.reduce((a, r) => a + r.o.packs, 0);

  const start = (kind: OpeningKind) => navigation.navigate('Opening', { openingId: useOpenings.getState().start({ kind, lang }) });
  // A product goes by the promo it brought, which is what its box is named after; the others by their expansions.
  const nameOf = (o: Opening) => {
    const promo = known[[...copiesOf(o.pulls, 'promo').keys()][0]];
    return promo ? `${local.name(promo)} · ${kindLabel(o)}` : [kindLabel(o), expansionsLabel(o)].filter(Boolean).join(' · ');
  };

  return (
    <Screen>
      <FlatList
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: 60 }}
        data={rows}
        keyExtractor={(r) => r.o.id}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
              <View style={{ flex: 1 }}>
                <Title>Aberturas</Title>
                <Muted>Boosters, coleções e combos que você abriu: o que saiu e se valeu o gasto.</Muted>
              </View>
            </View>
            <Button label="Abrir booster" icon="plus" variant="accent" onPress={() => start('booster')} />
            <Button label="Abrir coleção com promo" icon="star" variant="secondary" onPress={() => start('combo')} />
            {rows.length ? (
              <Card_>
                <H2>No total</H2>
                <OpeningStats cost={cost || undefined} value={value} balance={paidRows.length ? Math.round((paidValue - cost) * 100) / 100 : undefined} partial={unquoted > 0} />
                <Muted style={{ fontSize: 12 }}>
                  {`${count(rows.length, 'abertura', 'aberturas')}, ${count(packs, 'booster', 'boosters')}.${paidRows.length < rows.length ? ` O saldo conta só ${paidRows.length === 1 ? 'a abertura' : `as ${paidRows.length} aberturas`} com o valor pago.` : ''} O valor é o da sua cotação da Liga.${unquoted ? ` ${count(unquoted, 'carta ainda está sem cotação e não entrou', 'cartas ainda estão sem cotação e não entraram')} na soma: cote dentro de cada abertura.` : ''}`}
                </Muted>
              </Card_>
            ) : null}
          </View>
        }
        ListEmptyComponent={<Empty icon="package" title="Nenhuma abertura ainda" text={'Abriu booster? Escolha a expansão e vá tocando nas cartas que saíram. Box com carta promo e boosters variados entra em "Abrir coleção com promo". As cartas entram na coleção e o app soma quanto valem.'} />}
        renderItem={({ item: { o, t } }) => {
          const badge = chip(t.balance === undefined || t.priced < t.cards ? 'gray' : t.balance >= 0 ? 'green' : 'pink', p);
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('Opening', { openingId: o.id })}
              accessibilityLabel={nameOf(o)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: p.surface, opacity: pressed ? 0.8 : 1, borderWidth: 1, borderColor: p.border, borderRadius: 16, padding: 12 })}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={1} style={{ color: p.text, fontWeight: '700', fontSize: 14 }}>
                  {nameOf(o)}
                </Text>
                <Muted style={{ fontSize: 12 }}>{`${stamp(o.at)} · ${count(o.packs, 'booster', 'boosters')} · ${count(t.copies, 'carta', 'cartas')}`}</Muted>
                <Muted style={{ fontSize: 12 }}>{`${o.cost ? `Paguei ${fmtBRL(o.cost)}` : 'Sem valor pago'} · cartas valem ${fmtBRL(t.value)}${t.priced < t.cards ? ` · ${t.cards - t.priced} sem cotação` : ''}`}</Muted>
              </View>
              <View style={{ minWidth: 34, minHeight: 28, paddingHorizontal: 10, borderRadius: 999, backgroundColor: badge.bg, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: badge.fg }}>{t.balance === undefined ? '—' : `${t.balance >= 0 ? '+' : '-'}${fmtBRL(Math.abs(t.balance))}`}</Text>
              </View>
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}
