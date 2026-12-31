import { useNavigation } from '../../navigation';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuotes } from '../quotes/quotes';
import { quoteQueue } from '../quotes/queue';
import { unfinished, useRunner } from '../quotes/runner';
import { readsAlone } from '../quotes/liga';
import { deckCoverCards } from '../decks/deckCover';
import { CoverTile, DeckArt, DEFAULT_COVER, FeaturedCard } from '../binders/Cover';
import { ColorGradient, Gradient, SurfaceGradient } from '../../ui/Gradient';
import { Icon, type IconName } from '../../ui/Icon';
import { Logo } from '../../ui/Logo';
import { alert, toast } from '../../ui/Dialog';
import { binderMenu, deckMenu } from '../cards/quickMenu';
import { Body, Button, Empty, H2, Muted, ProgressBar, Screen, Title } from '../../ui/ui';
import { binderLabel, binderProgress, useDeckNeeds, useDeckUsage, useGridWidth, useListProgress, useOwnedIndex, useSetProgress, useSets } from '../../hooks';
import { useLocalSetNames } from '../../data/local';
import { offerItems, useStore } from '../../store';
import { chip, HEADING, onColor, usePalette } from '../../ui/theme';
import { GUTTER, radius, space, type as text } from '../../ui/tokens';
import { DeckNeedsCard } from '../decks/DeckNeedsCard';
import { needTotals } from '../decks/deckNeeds';
import type { Deck, UserList } from '../../types';
import { isReady, sortDecks } from '../decks/deckState';
import { count, fmtBRL, stamp } from '../../lib/format';
import { strayCards, strayIds } from './recover';
import { checkForUpdate, downloadAndInstall, type ReleaseInfo } from '../../lib/updater';

/** A binder as its cover; `width` fits it to a grid. */
export function BinderTile({ list, width }: { list: UserList; width?: number }) {
  const nav = useNavigation();
  const cover = useStore((s) => (list.coverCardId ? s.cards[list.coverCardId] : undefined));
  const [owned, total] = useListProgress(list);
  const kind = list.kind === 'master' ? 'Master set' : binderProgress(list, owned, total);
  return (
    <CoverTile
      color={list.color || DEFAULT_COVER}
      card={cover}
      sleeve={list.sleeve?.color}
      title={list.name}
      meta={`${list.kind === 'master' && total ? `${owned} de ${total}` : kind} · ${list.binder?.name || binderLabel(list)}`}
      progress={total && list.kind !== 'trade' ? owned / total : 0}
      onPress={() => nav.navigate('Binder', { listId: list.id })}
      onLongPress={() => binderMenu(list, nav)}
      style={width ? { width } : undefined}
    />
  );
}

export function DeckRow({ deck }: { deck: Deck }) {
  const p = usePalette();
  const nav = useNavigation();
  const use = useDeckUsage().get(deck.id);
  const known = useStore((s) => s.cards);
  const [cover, second] = deckCoverCards(deck, known);
  const total = deck.cards.reduce((a, c) => a + c.qty, 0);
  // Copies held by ready decks do not count here.
  const have = deck.cards.reduce((a, c) => a + Math.min(c.qty, use?.get(c.cardId)?.avail ?? 0), 0);
  const missing = total - have;
  const ready = isReady(deck);
  const size = chip('orange', p);
  const status = chip(missing ? 'blue' : 'green', p);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => nav.navigate('Deck', { deckId: deck.id })}
      onLongPress={() => deckMenu(deck, nav)}
      delayLongPress={350}
      accessibilityLabel={deck.name}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        backgroundColor: p.surface, opacity: pressed ? 0.8 : 1, overflow: 'hidden',
        borderWidth: 1,
        borderColor: p.border,
        borderRadius: 20,
        padding: 10,
      })}
    >
      <SurfaceGradient />
      <View style={{ width: 84, height: 72, borderRadius: 14, backgroundColor: deck.color || DEFAULT_COVER, alignItems: 'center', justifyContent: 'center' }}>
        <DeckArt card={cover} second={second} pokemon={deck.coverStyle === 'pokemon'} width={34} sleeve={deck.sleeve?.color} deckbox={deck.deckbox?.color} />
      </View>
      <View style={{ flex: 1, gap: 5 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {deck.favorite ? (
            <View accessibilityLabel="Deck favorito">
              <Icon name="star" size={14} color={p.dark ? '#FFD23F' : '#9A6B00'} />
            </View>
          ) : null}
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: HEADING, fontSize: 16, color: p.text }}>
            {deck.name}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: ready ? p.primary : p.surface2 }}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: ready ? p.onPrimary : p.muted }}>{ready ? 'Pronto' : 'Em teste'}</Text>
          </View>
          {total !== 60 ? (
            <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: size.bg }}>
              <Text style={{ fontSize: 11, fontWeight: '600', color: size.fg }}>{`${total} de 60 cartas`}</Text>
            </View>
          ) : null}
          {total ? (
            <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: status.bg }}>
              <Text style={{ fontSize: 11, fontWeight: '600', color: status.fg }}>
                {missing ? (missing === 1 ? 'Falta 1' : `Faltam ${missing}`) : total === 60 ? '✓ Completo' : 'Tenho todas'}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <Icon name="chevron" size={18} color={p.muted} />
    </Pressable>
  );
}

/** A deck as a tile of a grid: its cover on top, the name and what is missing under it. */
export function DeckTile({ deck, width }: { deck: Deck; width: number }) {
  const p = usePalette();
  const nav = useNavigation();
  const use = useDeckUsage().get(deck.id);
  const known = useStore((s) => s.cards);
  const [cover, second] = deckCoverCards(deck, known);
  const total = deck.cards.reduce((a, c) => a + c.qty, 0);
  const have = deck.cards.reduce((a, c) => a + Math.min(c.qty, use?.get(c.cardId)?.avail ?? 0), 0);
  const missing = total - have;
  const ready = isReady(deck);
  const status = chip(missing ? 'blue' : 'green', p);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => nav.navigate('Deck', { deckId: deck.id })}
      onLongPress={() => deckMenu(deck, nav)}
      delayLongPress={350}
      accessibilityLabel={deck.name}
      style={({ pressed }) => ({ width, backgroundColor: p.surface, opacity: pressed ? 0.8 : 1, overflow: 'hidden', borderWidth: 1, borderColor: p.border, borderRadius: 20 })}
    >
      <View style={{ height: 104, backgroundColor: deck.color || DEFAULT_COVER, alignItems: 'center', justifyContent: 'center' }}>
        <DeckArt card={cover} second={second} pokemon={deck.coverStyle === 'pokemon'} width={46} sleeve={deck.sleeve?.color} deckbox={deck.deckbox?.color} />
      </View>
      <View style={{ padding: 10, gap: 6 }}>
        <Text numberOfLines={2} style={{ fontFamily: HEADING, fontSize: 14, color: p.text, minHeight: 36 }}>
          {deck.favorite ? <Text accessibilityLabel="Deck favorito" style={{ color: p.dark ? '#FFD23F' : '#9A6B00' }}>★ </Text> : null}
          {deck.name}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: ready ? p.primary : p.surface2 }}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: ready ? p.onPrimary : p.muted }}>{ready ? 'Pronto' : 'Em teste'}</Text>
          </View>
          {total !== 60 ? <Text style={{ fontSize: 11, fontWeight: '600', color: chip('orange', p).fg }}>{`${total} de 60`}</Text> : null}
          {total ? (
            <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: status.bg }}>
              <Text style={{ fontSize: 11, fontWeight: '600', color: status.fg }}>{missing ? (missing === 1 ? 'Falta 1' : `Faltam ${missing}`) : total === 60 ? '✓ Completo' : 'Tenho todas'}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** A deck or a binder on the home screen: its color, its name and how close to complete it is. */
function CoverCard({ color, title, mark, tag, art, status, progress, full, width, onPress, onLongPress }: { color: string; title: string; /** A sign before the name: the star of a favorite deck. */ mark?: string; /** A word over the name: whether a deck is ready or being tested. */ tag?: string; /** The cover: the featured card of a binder, the deck box and sleeves of a deck. */ art?: React.ReactNode; status: string; progress: number; full: boolean; width: number; onPress: () => void; onLongPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityLabel={title}
      accessibilityHint={status}
      style={({ pressed }) => ({ width, height: 196, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: color, padding: space.md, justifyContent: 'flex-end', gap: 6, opacity: pressed ? 0.85 : 1 })}
    >
      <ColorGradient color={color} />
      {art ? <View pointerEvents="none" style={{ position: 'absolute', top: space.lg, right: space.md, left: space.md, height: 104, alignItems: 'flex-end', justifyContent: 'center' }}>{art}</View> : null}
      {mark ? <Text style={{ position: 'absolute', top: space.sm + 26, left: space.md, fontSize: text.h2, color: onColor(color) }}>{mark}</Text> : null}
      {tag ? (
        <View style={{ position: 'absolute', top: space.md, left: space.md, paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: 'rgba(10,15,31,0.45)' }}>
          <Text style={{ fontSize: text.caption, fontWeight: '700', color: '#FFFFFF' }}>{tag}</Text>
        </View>
      ) : null}
      <Text numberOfLines={2} style={{ fontFamily: HEADING, fontSize: text.body, color: onColor(color) }}>
        {title}
      </Text>
      <Text numberOfLines={1} style={{ fontSize: text.small, fontWeight: '600', color: onColor(color) }}>
        {status}
      </Text>
      <View style={{ height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.28)' }}>
        <View style={{ width: `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`, height: 5, borderRadius: 3, backgroundColor: full ? '#6FE0A8' : '#FFD23F' }} />
      </View>
    </Pressable>
  );
}

function DeckCard({ deck, width }: { deck: Deck; width: number }) {
  const nav = useNavigation();
  const use = useDeckUsage().get(deck.id);
  const known = useStore((s) => s.cards);
  const [cover, second] = deckCoverCards(deck, known);
  const total = deck.cards.reduce((a, c) => a + c.qty, 0);
  // Copies held by ready decks do not count here.
  const have = deck.cards.reduce((a, c) => a + Math.min(c.qty, use?.get(c.cardId)?.avail ?? 0), 0);
  const missing = total - have;
  const lacks = missing ? (missing === 1 ? 'Falta 1' : `Faltam ${missing}`) : total === 60 ? 'Completo' : 'Tenho todas';
  const status = !total ? 'Sem cartas' : total === 60 ? lacks : `${lacks} · ${total} de 60`;
  return (
    <CoverCard
      color={deck.color || DEFAULT_COVER}
      title={deck.name}
      mark={deck.favorite ? '★' : undefined}
      tag={isReady(deck) ? 'Pronto' : 'Em teste'}
      art={<DeckArt card={cover} second={second} pokemon={deck.coverStyle === 'pokemon'} width={58} sleeve={deck.sleeve?.color} deckbox={deck.deckbox?.color} />}
      status={status}
      progress={total ? have / total : 0}
      full={!!total && !missing}
      width={width}
      onPress={() => nav.navigate('Deck', { deckId: deck.id })}
      onLongPress={() => deckMenu(deck, nav)}
    />
  );
}

function BinderCard({ list, width }: { list: UserList; width: number }) {
  const nav = useNavigation();
  const [owned, total] = useListProgress(list);
  const cover = useStore((s) => (list.coverCardId ? s.cards[list.coverCardId] : undefined));
  return (
    <CoverCard
      color={list.color || DEFAULT_COVER}
      art={<FeaturedCard card={cover} width={72} sleeve={list.sleeve?.color} />}
      title={list.name}
      status={total ? binderProgress(list, owned, total) : 'Sem cartas'}
      progress={total ? owned / total : 0}
      full={!!total && owned === total && list.kind !== 'trade'}
      width={width}
      onPress={() => nav.navigate('Binder', { listId: list.id })}
      onLongPress={() => binderMenu(list, nav)}
    />
  );
}

/** A way into something the person does often, three to a row. */
function Shortcut({ icon, label, onPress, width }: { icon: IconName; label: string; onPress: () => void; width: number }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ width, height: 68, borderRadius: radius.lg, borderWidth: 1, borderColor: p.border, backgroundColor: pressed ? p.surface2 : p.surface, alignItems: 'center', justifyContent: 'center', gap: 6 })}
    >
      <Icon name={icon} size={20} color={p.text} />
      <Text numberOfLines={1} style={{ color: p.text, fontWeight: '600', fontSize: text.small }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** One step of the first-run guide. */
function Step({ n, icon, title, text: hint, onPress }: { n: number; icon: IconName; title: string; text: string; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} accessibilityLabel={title} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={20} color={p.onAccent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: p.text, fontWeight: '700', fontSize: 14 }}>
          {n}. {title}
        </Text>
        <Muted style={{ fontSize: 12 }}>{hint}</Muted>
      </View>
      <Icon name="chevron" size={18} color={p.muted} />
    </Pressable>
  );
}

/** What the collection is worth in reais, by the prices the person kept from Liga Pokémon. */
function CollectionValue({ copies }: { copies: number }) {
  const p = usePalette();
  const nav = useNavigation();
  const idx = useOwnedIndex();
  const cards = useStore((s) => s.cards);
  const liga = useQuotes((s) => s.liga);
  const mine = useMemo(() => Array.from(idx.keys()).map((id) => cards[id]).filter((c) => !!c && (idx.get(c.id)?.qty ?? 0) > 0), [idx, cards]);
  const priced = mine.filter((c) => liga[c.id]);
  const pending = mine.length - priced.length;
  const pages = useQuotes((s) => s.pages);
  // A run in course, or one that waits for the person, is what the button opens.
  const course = useRunner((s) => (!unfinished(s) ? undefined : s.stop?.why === 'check' ? 'Verificar na Liga' : s.running ? `Cotando ${s.at + 1} de ${s.queue.length}` : undefined));
  // With every card quoted, the button turns to the quotes that got old, then to the other lists.
  const old = useMemo(
    () => (pending ? 0 : quoteQueue('old', { cards, owned: useStore.getState().owned, states: {}, liga, pages, lacking: [], now: Date.now(), alone: readsAlone }).length),
    [pending, cards, liga, pages],
  );
  if (!mine.length) return null;
  const total = priced.reduce((a, c) => a + liga[c.id].brl * (idx.get(c.id)?.qty ?? 0), 0);
  // The newest quote among the cards counted tells how fresh the total is.
  const latest = Math.max(0, ...priced.map((c) => liga[c.id].at));
  return (
    <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: p.dark ? '#33427A' : p.border, backgroundColor: p.surface, overflow: 'hidden', padding: space.lg, gap: 10 }}>
      <Gradient colors={p.dark ? HERO_DARK : HERO_LIGHT} />
      <Text style={{ fontSize: text.small, fontWeight: '600', color: p.muted }}>Valor da coleção na Liga</Text>
      <Text accessibilityLabel={priced.length ? `Cerca de ${fmtBRL(total)}` : 'Sem cotações ainda'} style={{ fontFamily: HEADING, fontSize: text.hero, color: p.dark ? p.accent : p.text }}>
        {priced.length ? `≈ ${fmtBRL(total)}` : 'R$ —'}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: text.label, color: p.text }}>
            {`${count(copies, 'carta', 'cartas')} · ${pending ? `${pending} sem cotação` : 'todas cotadas'}`}
          </Text>
          {priced.length ? (
            <Muted style={{ fontSize: text.caption }}>{`Pelas suas cotações da Liga: ${priced.length} de ${count(mine.length, 'carta cotada', 'cartas cotadas')}. Última atualização: ${stamp(latest)}.`}</Muted>
          ) : null}
        </View>
        {mine.length ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => nav.navigate('QuoteAll', course ? undefined : { scope: pending || !old ? 'missing' : 'old' })}
            style={({ pressed }) => ({ height: 44, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}
          >
            <Text style={{ color: p.onAccent, fontWeight: '700', fontSize: text.label }}>{course ?? (pending === 1 ? 'Cotar a que falta' : pending ? `Cotar as ${pending}` : old ? `Atualizar ${old}` : 'Cotações')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const HERO_DARK = ['#1D2B5C', '#131A2E'];
const HERO_LIGHT = ['#FFFFFF', '#E3EBFF'];

/** After a save was lost: the cards that still have a quote but left the collection, to be marked again. */
function StrayNote() {
  const p = usePalette();
  const nav = useNavigation();
  const on = useStore((s) => s.settings.strayNote);
  const setSettings = useStore((s) => s.setSettings);
  // Read again whenever the collection or the quotes change, so the count goes down as cards return.
  const owned = useStore((s) => s.owned);
  const liga = useQuotes((s) => s.liga);
  const n = useMemo(() => (on ? strayIds().length : 0), [on, owned, liga]);
  const [busy, setBusy] = useState(false);
  if (!on || !n) return null;
  const open = async () => {
    setBusy(true);
    try {
      const cards = await strayCards();
      if (cards.length) nav.navigate('Card', { cardId: cards[0].id, around: cards.map((c) => c.id) });
      else toast('Não consegui abrir essas cartas agora. Confira a internet e tente de novo.', true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ backgroundColor: p.surface, overflow: 'hidden', borderWidth: 1, borderColor: p.accent, borderRadius: 18, padding: 14, gap: 10 }}>
      <SurfaceGradient />
      <H2>Cartas que podem ter sumido</H2>
      <Muted>
        {`${count(n, 'carta tem', 'cartas têm')} cotação ou numeração guardada, mas não ${n === 1 ? 'está' : 'estão'} na coleção. Se alguma é das que não foram gravadas, abra e marque de novo. As cotadas por último vêm primeiro.`}
      </Muted>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Ver as cartas" small style={{ flex: 1 }} loading={busy} onPress={open} />
        <Button label="Dispensar" small variant="secondary" style={{ flex: 1 }} onPress={() => setSettings({ strayNote: false })} />
      </View>
    </View>
  );
}

export function HomeScreen() {
  const p = usePalette();
  const setName = useLocalSetNames();
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const lists = useStore((s) => s.lists);
  const decks = useStore((s) => s.decks);
  const owned = useStore((s) => s.owned);
  const states = useStore((s) => s.states);
  const sets = useSets();
  const setProgress = useSetProgress();
  const half = useGridWidth(2, GUTTER, 10);
  const third = useGridWidth(3, GUTTER, 10);
  // What all the decks ask for together, against the collection.
  const { rows: needRows, picked } = useDeckNeeds();
  const needs = needTotals(needRows);
  // Expansions with at least one owned card, the fullest first.
  const topSets = useMemo(
    () =>
      sets
        .filter((s) => setProgress.has(s.id) && (s.cardCount?.total ?? 0) > 0)
        .map((s) => ({ set: s, owned: setProgress.get(s.id) ?? 0, total: s.cardCount?.total ?? 0 }))
        .sort((a, b) => b.owned / b.total - a.owned / a.total)
        .slice(0, 5),
    [sets, setProgress],
  );
  const [update, setUpdate] = useState<ReleaseInfo | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    checkForUpdate().then(setUpdate).catch(() => undefined);
  }, []);

  const stats = useMemo(() => {
    let total = 0;
    let trade = 0;
    for (const o of Object.values(owned)) {
      total += o.qty;
      trade += o.trade;
    }
    let want = 0;
    for (const st of Object.values(states)) want += st.want;
    return { total, trade, want };
  }, [owned, states]);

  // Who already used the app is told once where things went in version 2. The saved collection
  // loads a moment after the app opens, so the question waits for it.
  useEffect(() => {
    const check = () => {
      const s = useStore.getState();
      if (s.settings.seenV2) return;
      if (Object.keys(s.owned).length || s.decks.length) nav.navigate('WhatsNew');
      else s.setSettings({ seenV2: true });
    };
    if (useStore.persist.hasHydrated()) check();
    else return useStore.persist.onFinishHydration(check);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const Stat = ({ value, label, color, onPress }: { value: number; label: string; color: string; onPress: () => void }) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      accessibilityLabel={`${value} ${label}`}
      style={({ pressed }) => ({ width: third, backgroundColor: pressed ? p.surface2 : p.surface, borderWidth: 1, borderColor: p.border, borderRadius: radius.lg, padding: space.md, gap: 2 })}
    >
      <Text style={{ fontFamily: HEADING, fontSize: 22, color }}>{value}</Text>
      <Muted style={{ fontSize: text.small }}>{label}</Muted>
    </Pressable>
  );
  const Section = ({ title, link, onPress }: { title: string; link: string; onPress: () => void }) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
      <H2>{title}</H2>
      <Pressable accessibilityRole="button" accessibilityLabel={`${link}: ${title}`} onPress={onPress} hitSlop={12}>
        <Body style={{ color: p.link, fontWeight: '600', fontSize: text.label }}>{link}</Body>
      </Pressable>
    </View>
  );

  const install = async () => {
    if (!update) return;
    setInstalling(true);
    try {
      await downloadAndInstall(update);
    } catch (e) {
      alert('Não deu para atualizar', (e as Error).message);
    } finally {
      setInstalling(false);
    }
  };
  const share = (kind: 'want' | 'trade' | 'sell') =>
    kind === 'want'
      ? nav.navigate('Share', { kind, title: 'Cartas que procuro', items: Object.entries(states).filter(([, st]) => st.want > 0).map(([cardId, st]) => ({ cardId, qty: st.want })) })
      : nav.navigate('Share', { kind, title: kind === 'trade' ? 'Cartas para troca' : 'Cartas à venda', items: offerItems(owned) });

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: GUTTER, paddingBottom: 40, gap: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Logo size={36} />
            <Title>Pokédeck</Title>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ajustes"
            onPress={() => nav.navigate('Settings')}
            style={({ pressed }) => ({ width: 44, height: 44, borderRadius: radius.md, borderWidth: 1, borderColor: p.border, backgroundColor: pressed ? p.surface2 : p.surface, alignItems: 'center', justifyContent: 'center' })}
          >
            <Icon name="settings" size={20} color={p.text} />
          </Pressable>
        </View>

        {update ? (
          <View style={{ backgroundColor: p.accent, borderRadius: radius.lg, padding: 14, gap: 10, overflow: 'hidden' }}>
            <ColorGradient color={p.accent} />
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Icon name="download" size={20} color={p.onAccent} />
              <Text style={{ flex: 1, color: p.onAccent, fontWeight: '700', fontSize: 15 }}>Versão {update.version} disponível</Text>
            </View>
            {update.notes ? (
              <Text numberOfLines={4} style={{ color: p.onAccent, fontSize: 13 }}>
                {update.notes}
              </Text>
            ) : null}
            <Button label="Baixar e instalar" variant="secondary" loading={installing} onPress={install} />
          </View>
        ) : null}

        <CollectionValue copies={stats.total} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Stat value={needs.missing} label="faltam para os decks" color={p.dark ? '#FF8FA0' : '#B01E33'} onPress={() => nav.navigate('DeckNeeds')} />
          <Stat value={stats.trade} label="para troca" color={p.dark ? '#FFB26B' : '#9A4A0B'} onPress={() => nav.navigate('Tabs', { screen: 'Collection', params: { view: 'trade', at: Date.now() } })} />
          <Stat value={stats.want} label="procuro" color={p.dark ? '#8FB6FF' : '#2443B8'} onPress={() => nav.navigate('Tabs', { screen: 'Collection', params: { view: 'want', at: Date.now() } })} />
        </View>
        <StrayNote />

        {stats.total === 0 ? (
          <View style={{ backgroundColor: p.surface, overflow: 'hidden', borderWidth: 1, borderColor: p.border, borderRadius: radius.lg, padding: 16, gap: 14 }}>
            <SurfaceGradient />
            <View>
              <H2>Comece a sua coleção</H2>
              <Muted>Três jeitos de colocar as cartas aqui.</Muted>
            </View>
            <Step n={1} icon="download" title="Importar um arquivo ou lista" text="Fichários, decks e coleção de uma vez só." onPress={() => nav.navigate('Import', {})} />
            <Step n={2} icon="search" title="Marcar por expansão" text="Abra a expansão, ligue o Marcar rápido e toque nas cartas." onPress={() => nav.navigate('Tabs', { screen: 'Explore' })} />
            <Step n={3} icon="scan" title="Escanear com a câmera" text="Fotografe a carta e ela entra em Tenho." onPress={() => nav.navigate('Scan')} />
          </View>
        ) : null}

        <Section title="Decks" link="Ver todos" onPress={() => nav.navigate('Tabs', { screen: 'Decks' })} />
        {decks.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {sortDecks(decks).slice(0, 4).map((d) => (
              <DeckCard key={d.id} deck={d} width={half} />
            ))}
          </View>
        ) : (
          <Empty icon="decks" title="Nenhum deck ainda" text="Monte um deck ou importe uma lista do TCG Live.">
            <Button small label="Importar lista" icon="download" onPress={() => nav.navigate('Import', { target: 'deck' })} />
          </Empty>
        )}

        {decks.some((d) => d.cards.length) ? <DeckNeedsCard rows={needRows} picked={picked} /> : null}

        <Section title="Fichários" link="Ver todos" onPress={() => nav.navigate('Lists')} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {lists.slice(0, 4).map((l) => (
            <BinderCard key={l.id} list={l} width={half} />
          ))}
          {lists.length < 4 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => nav.navigate('ListEdit', {})}
              style={{ width: half, height: 196, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: 'dashed', borderColor: p.muted, alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <Icon name="plus" size={22} color={p.muted} />
              <Muted style={{ fontWeight: '600' }}>Novo fichário</Muted>
            </Pressable>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Shortcut icon="scan" label="Escanear" width={third} onPress={() => nav.navigate('Scan')} />
          <Shortcut icon="package" label="Abrir booster" width={third} onPress={() => nav.navigate('Openings')} />
          <Shortcut icon="download" label="Importar lista" width={third} onPress={() => nav.navigate('Import', {})} />
        </View>

        <H2>Enviar pelo WhatsApp</H2>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Shortcut icon="search" label="Pedir cartas" width={third} onPress={() => share('want')} />
          <Shortcut icon="repeat" label="Trocar cartas" width={third} onPress={() => share('trade')} />
          <Shortcut icon="dollar" label="Vender cartas" width={third} onPress={() => share('sell')} />
        </View>

        {topSets.length ? (
          <>
            <Section title="Progresso por expansão" link="Ver todas" onPress={() => nav.navigate('Tabs', { screen: 'Explore' })} />
            <View style={{ backgroundColor: p.surface, overflow: 'hidden', borderWidth: 1, borderColor: p.border, borderRadius: radius.lg, padding: 14, gap: 14 }}>
              <SurfaceGradient />
              {topSets.map(({ set, owned: have, total }) => (
                <Pressable accessibilityRole="button" key={set.id} onPress={() => nav.navigate('Tabs', { screen: 'Explore', params: { setId: set.id, at: Date.now() } })} style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text numberOfLines={1} style={{ fontFamily: HEADING, fontSize: 14, color: p.text, flex: 1 }}>
                      {setName(set.id, set.name)}
                    </Text>
                    <Muted style={{ fontSize: 12 }}>{total - have ? (total - have === 1 ? 'Falta 1' : `Faltam ${total - have}`) : 'Completa'}</Muted>
                  </View>
                  <ProgressBar value={have} total={total} />
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
