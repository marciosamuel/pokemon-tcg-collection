import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, CardImage, CardTile, Card_, Chip, Empty, H2, IconButton, Muted, Screen, Title } from '../../ui/ui';
import { CardFilterSheet, activeCardFilters } from '../cards/CardFilterSheet';
import { ActiveFilters, FilterButton } from '../cards/FilterControls';
import { countCardFilters, noCardFilters, passes, type CardFilters } from '../cards/cardFilters';
import { cardQuickMenu } from '../cards/quickMenu';
import { useCardColumns, ViewOptions } from '../../ui/ViewOptions';
import { useDeckNeeds, useLayout } from '../../hooks';
import { useLocalNames } from '../../data/local';
import type { StackProps } from '../../navigation';
import { useStore } from '../../store';
import { chip, HEADING, usePalette } from '../../ui/theme';
import type { Card, Layout } from '../../types';
import { needTotals, type DeckNeed } from './deckNeeds';
import { NEEDS_SAVE_KEY, useNeedsActions } from './needsActions';
import { ensureDetails } from '../cards/details';
import { cardCode, count } from '../../lib/format';
import { TERMS } from '../../ui/terms';

type Row = DeckNeed & { card: Card };

/** What all the decks ask for added up, what the collection covers and what is left to get. */
export function DeckNeedsScreen({ navigation }: StackProps<'DeckNeeds'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const decks = useStore((s) => s.decks);
  const cards = useStore((s) => s.cards);
  const off = useStore((s) => s.settings.needDecksOff);
  const saved = useStore((s) => s.settings.shareSaved?.[NEEDS_SAVE_KEY]);
  const setSettings = useStore((s) => s.setSettings);
  const { rows: needs, picked } = useDeckNeeds();
  const local = useLocalNames();
  const [only, setOnly] = useState(true);
  const [layout] = useLayout('needs');
  const setLayout = (l: Layout) => setSettings({ layouts: { ...useStore.getState().settings.layouts, needs: l } });
  const grid = layout === 'grid';
  const { columns, gap, width: w } = useCardColumns();
  const [filters, setFilters] = useState<CardFilters>(noCardFilters);
  const [showFilters, setShowFilters] = useState(false);

  const rows = useMemo(
    () =>
      needs
        .map((r) => ({ ...r, card: cards[r.cardId] }))
        .filter((r): r is Row => !!r.card)
        .sort((a, b) => local.name(a.card).localeCompare(local.name(b.card)) || a.card.setCode.localeCompare(b.card.setCode)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [needs, cards, local.names],
  );
  useEffect(() => {
    ensureDetails(rows.map((r) => r.card));
  }, [rows]);

  const totals = needTotals(rows);
  const lacking = rows.filter((r) => r.missing > 0);
  // A card whose details are still being read stays out until they tell.
  const shown = (only && lacking.length ? lacking : rows).filter((r) => !countCardFilters(filters) || passes(r.card, filters) === true);
  const hold = (r: Row) => cardQuickMenu(r.card, () => navigation.navigate('Card', { cardId: r.cardId, around: shown.map((x) => x.cardId) }));

  const toggle = (id: string) => {
    const cur = off ?? [];
    // Decks that no longer exist leave the list as it is saved again.
    const next = (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]).filter((x) => decks.some((d) => d.id === x));
    setSettings({ needDecksOff: next.length ? next : undefined });
  };
  const { ask, buy, proxy } = useNeedsActions(rows);

  const stat = (label: string, value: number, color: string) => {
    const c = chip(color, p);
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, borderRadius: 14, paddingVertical: 10, alignItems: 'center' }}>
        <Text style={{ fontFamily: HEADING, fontSize: 22, color: c.fg }}>{value}</Text>
        <Text style={{ fontSize: 12, fontWeight: '600', color: c.fg }}>{label}</Text>
      </View>
    );
  };

  const line = (r: Row) => {
    if (r.endless) return `Precisa ${r.need} · energia básica não entra na conta`;
    const got = Math.min(r.need, r.have);
    return [`Precisa ${r.need}`, `${got} na coleção`, r.other ? `${r.other} em outra edição` : '', r.coming ? `${r.coming} a caminho` : '', r.missing ? (r.missing === 1 ? 'falta 1' : `faltam ${r.missing}`) : ''].filter(Boolean).join(' · ');
  };

  return (
    <Screen>
      {/* The list ends below the status bar, so what scrolls never mixes with the clock. */}
      <FlatList
        style={{ marginTop: insets.top }}
        contentContainerStyle={{ padding: 20, paddingTop: 12, paddingBottom: 60 }}
        data={shown}
        keyExtractor={(r) => r.cardId}
        key={grid ? `grid-${columns}` : 'list'}
        numColumns={grid ? columns : 1}
        columnWrapperStyle={grid ? { gap } : undefined}
        ItemSeparatorComponent={() => <View style={{ height: grid ? gap : 8 }} />}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
              <View style={{ flex: 1 }}>
                <Title>Faltantes dos decks</Title>
                <Muted>Tudo que os decks pedem, somado, contra o que você tem.</Muted>
              </View>
            </View>

            {picked.length ? (
              <>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {stat('Preciso', totals.need, 'gray')}
                  {stat(TERMS.have, totals.have, 'green')}
                  {totals.coming ? stat(TERMS.coming, totals.coming, 'gray') : null}
                  {stat(totals.missing === 1 ? 'Falta' : 'Faltam', totals.missing, 'blue')}
                </View>
                <Muted>
                  {totals.missing
                    ? `${count(picked.length, 'deck', 'decks')}: ${totals.missing === 1 ? 'falta 1 cópia' : `faltam ${totals.missing} cópias`} de ${count(totals.cards, 'carta', 'cartas')}. Cada cópia sua conta uma vez só, então a mesma carta não cobre dois decks. Foil, selo e outra edição da mesma carta contam como na coleção; energia básica fica de fora.`
                    : totals.coming
                      ? `Só falta chegar: ${count(totals.coming, 'cópia comprada', 'cópias compradas')} a caminho. Energia básica fica de fora da conta.`
                    : 'Você tem tudo que estes decks pedem ao mesmo tempo. Energia básica fica de fora da conta.'}
                </Muted>
                {lacking.length ? (
                  <>
                    <Button label="Copiar e abrir a Liga" icon="copy" variant="accent" onPress={buy} />
                    <Muted>Copia todas as faltantes e abre a Compra por Lista da Liga: lá é só colar.</Muted>
                    <Button label="Pedir faltantes" icon="share" variant="secondary" onPress={ask} />
                    <Muted>
                      {saved
                        ? 'Você tem uma lista editada guardada: ela abre como você deixou. Para voltar à conta de agora, toque em "Voltar à original" lá.'
                        : 'Na próxima tela dá para remover, adicionar e mudar a quantidade de cada carta antes de enviar ou copiar para a Liga.'}
                    </Muted>
                    <Button label="Cotar faltantes na Liga" icon="search" variant="secondary" onPress={() => navigation.navigate('QuoteAll', { scope: 'decks' })} />
                    <Button label="Proxy das faltantes" icon="printer" variant="secondary" onPress={proxy} />
                  </>
                ) : null}
              </>
            ) : null}

            <Card_>
              <H2>Decks na soma</H2>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {decks.map((d) => (
                  <Chip key={d.id} label={d.name} active={!off?.includes(d.id)} accessibilityLabel={`${d.name} na soma`} onPress={() => toggle(d.id)} />
                ))}
              </View>
              <Muted>Toque num deck para adicionar ou remover da soma. A escolha fica guardada.</Muted>
            </Card_>

            {picked.length && rows.length ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1, flexDirection: 'row', gap: 8 }}>
                  {lacking.length ? (
                    <>
                      <Chip label={`Faltam · ${lacking.length}`} active={only} onPress={() => setOnly(true)} />
                      <Chip label={`Todas · ${rows.length}`} active={!only} onPress={() => setOnly(false)} />
                    </>
                  ) : null}
                </View>
                <FilterButton count={countCardFilters(filters)} onPress={() => setShowFilters(true)} />
                <ViewOptions layout={layout} onLayout={setLayout} />
              </View>
            ) : null}
            <ActiveFilters items={activeCardFilters(filters).map((a) => ({ key: a.key, label: a.label, dot: a.dot, onRemove: () => setFilters(a.without) }))} onClear={() => setFilters(noCardFilters)} />
          </View>
        }
        ListEmptyComponent={
          rows.length && countCardFilters(filters) ? (
            <Empty icon="filter" title="Nenhuma carta com estes filtros" text="Remova um filtro ou toque em Limpar." />
          ) : picked.length ? (
            <Empty icon="decks" title="Decks sem cartas" text="Adicione cartas aos decks para ver o que falta." />
          ) : (
            <Empty icon="decks" title="Nenhum deck na soma" text="Toque num deck acima para somar." />
          )
        }
        renderItem={({ item: r }) => {
          const badge = chip(r.missing ? 'blue' : 'green', p);
          const open = () => navigation.navigate('Card', { cardId: r.cardId, around: shown.map((x) => x.cardId) });
          if (grid)
            return (
              <CardTile
                card={r.card}
                width={w}
                onPress={open}
                onLongPress={() => hold(r)}
                note={r.endless ? `Precisa ${r.need}` : r.missing ? `${r.missing === 1 ? 'Falta 1' : `Faltam ${r.missing}`} de ${r.need}` : r.coming ? `${r.coming} a caminho` : `${r.need} na coleção`}
              />
            );
          return (
            <Pressable
              accessibilityRole="button"
              onPress={open}
              onLongPress={() => hold(r)}
              delayLongPress={350}
              accessibilityLabel={local.name(r.card)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: p.surface, opacity: pressed ? 0.8 : 1, borderRadius: 18, padding: 10 })}
            >
              <View style={{ width: 44 }}>
                <CardImage card={r.card} label={local.name(r.card)} style={{ borderRadius: 4 }} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={1} style={{ color: p.text, fontWeight: '700', fontSize: 14 }}>
                  {local.name(r.card)}
                </Text>
                <Muted style={{ fontSize: 12 }}>{`${cardCode(r.card)} · ${line(r)}`}</Muted>
                <Muted style={{ fontSize: 12 }} numberOfLines={2}>
                  {r.decks.map((d) => `${d.name} ${d.qty}`).join(' · ')}
                </Muted>
                {r.trade ? <Muted style={{ fontSize: 12 }}>{`${count(r.trade, 'cópia', 'cópias')} para troca ou venda fora da conta`}</Muted> : null}
              </View>
              <View style={{ minWidth: 34, minHeight: 28, paddingHorizontal: 8, borderRadius: 999, backgroundColor: badge.bg, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: badge.fg }}>{r.missing ? `-${r.missing}` : r.coming ? TERMS.coming : '✓'}</Text>
              </View>
            </Pressable>
          );
        }}
      />
      <CardFilterSheet visible={showFilters} onClose={() => setShowFilters(false)} filters={filters} onChange={setFilters} />
    </Screen>
  );
}
