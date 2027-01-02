import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, PanResponder, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { brlRates, isExact, priceFor, quoteNote, useQuotes } from '../quotes/quotes';
import { LigaAuto, lastLigaText, type LigaSummary } from '../quotes/LigaAuto';
import { logPlain, logRead } from '../quotes/quoteLog';
import { keepSiblings, keepSummary, type LigaReading } from '../quotes/keepReading';
import { isHumanCheck, otherCard } from '../quotes/ligaPage';
import { fetchCard, langForDb, localCard, type CardDb, type CardDetail, type Pricing } from '../../data/tcgdex';
import { ROTATING_NEXT } from '../../data/setCodes';
import { useOutOfStandard } from '../decks/legality';
import { inStandard } from './cardFilters';
import { Icon } from '../../ui/Icon';
import { ColorGradient } from '../../ui/Gradient';
import { Scene } from '../../ui/Scene';
import { CoverStatusBar, useCoverScroll } from '../../ui/CoverStatusBar';
import { sceneOf } from '../../ui/scenes';
import { alert, menu, toast, toastUndo } from '../../ui/Dialog';
import { arrive } from '../collection/arrival';
import { haptic } from './quickMenu';
import { Body, Button, CardImage, Card_, Chip, H2, IconButton, Input, Muted, Stepper, Title } from '../../ui/ui';
import type { ShareKind, StackProps } from '../../navigation';
import { ligaEdition, PRINT, readsAlone, useLigaPrint } from '../quotes/liga';
import { useLocalNames } from '../../data/local';
import { offerItems, ownedKey, useStore } from '../../store';
import { useLanding } from '../../ui/flight';
import { Bump } from '../../ui/motion';
import { HEADING, onColor, TYPE_COLORS, typeColor, usePalette } from '../../ui/theme';
import { CONDITIONS, CONDITION_LABELS, FINISHES, FINISH_LABELS, LANG_NAMES, LANGS, type Card, type Condition, type Lang } from '../../types';
import { FOIL_LABELS, extraFoils, foilCard, foilId, isPatternStamp, ligaFinish, onlyFoil, printLabel, secondReverse, variantsOf } from './finishes';
import { useOwnedPrintCounts } from '../../hooks';
import { printQty } from '../decks/deckPrints';
import { isReady } from '../decks/deckState';
import { energyNameIn } from '../../lib/energyNames';
import { cardCode, categoryLabel, fmtBRL, fmtMoney, mypUrl, rarityLabel, stamp } from '../../lib/format';
import { fillEmptyPrices } from '../collection/offers';
import { knownStamps } from './knownStamps';
import { ANNIVERSARY, LEAGUE, restamp, stampedCard } from './stamps';
import { isBasicEnergy } from './cardFilters';
import { energyWords } from './energyWords';
import { CardPlace, prizePacks } from './CardPlace';
import { MARKS, TERMS } from '../../ui/terms';

const typeLabel = (type?: string) => TYPE_COLORS.find((t) => t.key === type)?.label ?? type ?? '';

function priceRows(pricing?: Pricing, rates?: { USD: number; EUR: number } | null, kind?: 'normal' | 'holo' | 'reverse'): { label: string; value: string }[] {
  if (!pricing) return [];
  // Each finish is its own card, with its own price: only the prices of this finish are shown.
  const fits = (variant: string) =>
    !kind ? true : kind === 'reverse' ? /reverse/i.test(variant) : kind === 'holo' ? /holo/i.test(variant) && !/reverse/i.test(variant) : !/holo/i.test(variant);
  // Each price also shows in reais, at the exchange rate of the day.
  const money = (v: number, unit: string) => {
    const rate = unit === 'USD' ? rates?.USD : unit === 'EUR' ? rates?.EUR : undefined;
    return rate ? `${fmtMoney(v, unit)} ≈ ${fmtBRL(v * rate)}` : fmtMoney(v, unit);
  };
  const rows: { label: string; value: string }[] = [];
  const tp = pricing.tcgplayer as Record<string, unknown> | undefined;
  if (tp) {
    const unit = (tp.unit as string) || 'USD';
    for (const [variant, v] of Object.entries(tp)) {
      if (!v || typeof v !== 'object' || !fits(variant)) continue;
      const o = v as Record<string, number>;
      const price = o.marketPrice ?? o.midPrice ?? o.lowPrice;
      if (price !== undefined) rows.push({ label: `TCGplayer (${variant})`, value: money(price, unit) });
    }
  }
  const cm = pricing.cardmarket as Record<string, unknown> | undefined;
  if (cm) {
    const unit = (cm.unit as string) || 'EUR';
    // Cardmarket keeps the reverse foil of a card under "-holo".
    const at = (k: string) => (kind === 'reverse' ? cm[`${k}-holo`] : cm[k]) as number | undefined;
    const trend = at('trend') ?? at('avg') ?? at('low');
    if (trend !== undefined) rows.push({ label: 'Cardmarket (tendência)', value: money(trend, unit) });
    const low = at('low');
    if (low !== undefined) rows.push({ label: 'Cardmarket (mínimo)', value: money(low, unit) });
  }
  return rows;
}

/** Asking price field. Keeps the typed text locally so "5," is not rewritten while typing. */
function PriceInput({ value, onChange }: { value?: number; onChange: (v?: number) => void }) {
  const p = usePalette();
  const [text, setText] = useState(value ? String(value).replace('.', ',') : '');
  // A price set from outside the field ("Usar a cotação") has to show in it; what is being typed stays as typed.
  useEffect(() => {
    const typed = parseFloat(text.replace(/\./g, '').replace(',', '.'));
    const shown = Number.isFinite(typed) && typed > 0 ? Math.round(typed * 100) / 100 : undefined;
    if (shown !== value) setText(value ? value.toFixed(2).replace('.', ',') : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Muted>Preço por carta</Muted>
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          height: 42,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: p.border,
          backgroundColor: p.bg,
          paddingHorizontal: 12,
        }}
      >
        <Body style={{ fontWeight: '600' }}>R$</Body>
        <TextInput
          value={text}
          placeholder="0,00"
          placeholderTextColor={p.muted}
          keyboardType="decimal-pad"
          onChangeText={(t) => {
            setText(t);
            const n = parseFloat(t.replace(/\./g, '').replace(',', '.'));
            onChange(Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : undefined);
          }}
          style={{ flex: 1, minWidth: 0, color: p.text, fontSize: 15, padding: 0 }}
        />
      </View>
    </View>
  );
}

/** Round arrow beside the picture, to go to the next or the previous card of the list. */
function TurnButton({ icon, label, color, onPress }: { icon: 'chevron' | 'chevronLeft'; label: string; color: string; onPress: () => void }) {
  const soft = color === '#FFFFFF' ? 'rgba(255,255,255,' : 'rgba(10,15,31,';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={10}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: `${soft}${pressed ? 0.32 : 0.16})` })}
    >
      <Icon name={icon} size={22} color={color} />
    </Pressable>
  );
}

// Stamps a card can come with, for the prints the app does not know by itself.
const STAMPS = [ANNIVERSARY, 'Prize Pack', 'Pré-lançamento', 'Staff', 'Pokémon Center', LEAGUE, 'Promo'];

export function CardScreen({ route, navigation }: StackProps<'Card'>) {
  const p = usePalette();
  // `lang`: the search asked for this card in one language (a Chinese or Japanese print of it).
  const { cardId, lang: askedLang, around } = route.params;
  // Place of this card in the list the person came from, to go to the one before and the one after.
  const at = around ? around.indexOf(cardId) : -1;
  const before = at > 0 ? around![at - 1] : undefined;
  const after = at >= 0 ? around![at + 1] : undefined;
  const turn = useRef({ before, after });
  turn.current = { before, after };
  const go = (dir: 1 | -1) => {
    const next = dir > 0 ? turn.current.after : turn.current.before;
    if (!next) return;
    haptic();
    // The page is replaced, so "back" still returns to the list.
    navigation.replace('Card', { cardId: next, lang: askedLang, around, dir, db: useStore.getState().cards[cardId]?.db });
  };
  // Dragging the picture sideways turns to the next card, as in a pile of cards.
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) > 56) go(g.dx < 0 ? 1 : -1);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const card = useStore((s) => s.cards[cardId]);
  const owned = useStore((s) => s.owned);
  const st = useStore((s) => s.states[cardId]);
  const lists = useStore((s) => s.lists);
  const decks = useStore((s) => s.decks);
  const printCounts = useOwnedPrintCounts();
  const defaultLang = useStore((s) => s.settings.defaultLang);
  const { addOwned, addTrade, setOffer, setWant, setComing, toggleList, setDeckQty, upsertCards } = useStore.getState();
  const [pricing, setPricing] = useState<Pricing | undefined>();
  const [loading, setLoading] = useState(true);
  const [extra, setExtra] = useState<{ detail?: CardDetail }>({});
  const [zoom, setZoom] = useState(false);
  const landing = useLanding(cardId, card);
  const insets = useSafeAreaInsets();
  const clock = useCoverScroll();
  const { width } = useWindowDimensions();

  useEffect(() => {
    let alive = true;
    // A card reached by the arrows may not be known yet: the page it came from says which database it is in.
    const known = useStore.getState().cards[cardId];
    // A stamped print (Prize Pack) has the data of the card it reproduces.
    fetchCard(known?.origin ?? cardId, (known?.db ?? route.params.db) as CardDb | undefined)
      .then(({ card: c, detail }) => {
        if (!alive) return;
        upsertCards([known ? restamp(c, known) : c]);
        setPricing(detail.pricing);
        setExtra({ detail });
      })
      .catch(() => undefined)
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [cardId, upsertCards]);

  // Name and text in the language of the screen, when the card was printed in it.
  const local = useLocalNames();
  const [localText, setLocalText] = useState<CardDetail | null>(null);
  const international = !useStore((s) => s.cards[cardId]?.db);
  useEffect(() => {
    setLocalText(null);
    if (local.lang === 'EN' || !international) return;
    let alive = true;
    localCard(useStore.getState().cards[cardId]?.origin ?? cardId, local.lang)
      .then((d) => alive && setLocalText(d))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [cardId, local.lang, international]);

  // Price in reais: the one the person kept from Liga Pokémon; the prices from abroad are converted.
  const ligaQuote = useQuotes((s) => s.liga[cardId]);
  const pickedCond = useQuotes((s) => s.conds[cardId]);
  const [rates, setRates] = useState<{ USD: number; EUR: number } | null>(null);
  // The page of this exact print at Liga: its name in English and the numbering printed on it.
  const liga = useLigaPrint(card);
  // A Prize Pack is an edition of its own at the store, with its own page. Any other stamp is picked by
  // eye on the page of the card, where the app could not tell the editions apart.
  // A foil print is on the page of its card too, in the offers that say "Foil" or "Reverse", unless
  // the card has more than one foil, which only a filter of the page tells apart.
  const ligaFinishOf = card ? ligaFinish(card) : undefined;
  // The page the person priced the card on by hand comes before the one built from name and numbering.
  const keptPage = useQuotes((s) => s.pages[cardId]);
  const ligaPage = card && readsAlone(card) ? (keptPage ?? liga.page) : undefined;
  const [printText, setPrintText] = useState(liga.print ?? '');
  useEffect(() => {
    setPrintText(liga.print ?? '');
  }, [liga.print]);
  // 'reading': the page is loading out of sight; 'failed': it named no lowest price, so the person picks one.
  const [ligaState, setLigaState] = useState<'idle' | 'reading' | 'failed'>('idle');
  const wantCond = useRef<Condition>('NM');
  const tried = useRef(false);
  // A card without a quote gets one as its page opens; after that, only when asked.
  useEffect(() => {
    if (!ligaPage || tried.current) return;
    tried.current = true;
    if (!useQuotes.getState().liga[cardId]) setLigaState('reading');
  }, [ligaPage, cardId]);
  // Back from the page opened after a failed reading, where the person may have answered the
  // check of the store: the price is read again, unless it was picked there.
  const retry = useRef(false);
  useEffect(
    () =>
      navigation.addListener('focus', () => {
        if (!retry.current) return;
        retry.current = false;
        if (!useQuotes.getState().liga[cardId]) setLigaState('reading');
        else setLigaState('idle');
      }),
    [navigation, cardId],
  );
  const quoteAtLiga = () => {
    if (ligaPage) return setLigaState('reading');
    if (card) logPlain(card, !readsAlone(card) ? 'eye' : !liga.search ? 'name' : 'number', { from: 'card', lang: shownLangs[0] });
    navigation.navigate('LigaQuote', { cardId });
  };
  // The page the person kept was chosen by eye, so only the one the app builds is checked against the card.
  const ligaLabel = keptPage ? undefined : liga.label;
  // The card the page turned out to be of, when it was not this one.
  const [wrongCard, setWrongCard] = useState<string | undefined>();
  const onLigaRead = (found: LigaSummary | null, pageText: string, reading?: LigaReading) => {
    setWrongCard(found || !reading ? undefined : otherCard(reading.text, ligaLabel));
    if (found) keepSummary(cardId, found, wantCond.current);
    if (card && ligaPage) logRead(card, !!found, pageText, reading, { from: 'card', lang: shownLangs[0], uri: ligaPage, label: ligaLabel, edition: { name: card.setName, code: card.setCode }, prizePack: !!ligaEdition(card) });
    if (!found) return setLigaState('failed');
    // The other finishes are on the same page: no need to load it again for them.
    if (card && ligaPage && reading) void keepSiblings(card, ligaPage, reading, [], 'card');
    setLigaState('idle');
  };
  useEffect(() => {
    let alive = true;
    brlRates().then((r) => alive && setRates(r));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId]);


  const mine = useMemo(() => Object.values(owned).filter((o) => o.cardId === cardId), [owned, cardId]);
  // Stamped prints of this card the collection knows: the ones owned, wanted or just marked here.
  const allCards = useStore((s) => s.cards);
  const stamped = useMemo(
    () => Object.values(allCards).filter((c) => c.origin === cardId && (Object.values(owned).some((o) => o.cardId === c.id) || !!useStore.getState().states[c.id])),
    [allCards, owned, cardId],
  );
  // Prize Pack prints of this card, as the wiki lists them.
  const [packs, setPacks] = useState<Card[]>([]);
  // Foil and reverse foil prints the card came in, the stamped ones that exist, then any other the collection knows.
  const versions = useMemo(() => {
    if (!card || card.origin || card.db) return [];
    // A basic Energy is counted only in foil, so its foil print is offered even before the card was read.
    const kinds = extraFoils(card).length || !isBasicEnergy(card) ? extraFoils(card) : (['holo'] as const);
    // A card printed in two reverse foils shows both; the second keeps the name of its pattern once a list gave it one.
    const second = secondReverse(card);
    const out = [...kinds.map((k) => allCards[foilId(card.id, k)] ?? foilCard(card, k)), ...(second ? [allCards[second.id] ?? second] : [])];
    out.push(...knownStamps(card), ...packs);
    return [...out, ...stamped.filter((c) => !out.some((o) => o.id === c.id))];
  }, [card, allCards, stamped, packs]);
  const known = !!card && !card.origin && !card.db;
  useEffect(() => {
    let alive = true;
    setPacks([]);
    if (known && card)
      prizePacks(card)
        .then((found) => alive && setPacks(found))
        .catch(() => undefined);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId, known]);
  const langsShown = useMemo(() => {
    const set = new Set<Lang>(mine.map((m) => m.lang));
    // A card from an Asian database starts in that language.
    if (!set.size) set.add(askedLang ?? langForDb(card?.db) ?? defaultLang);
    return LANGS.filter((l) => set.has(l));
  }, [mine, defaultLang, card?.db, askedLang]);
  const [extraLangs, setExtraLangs] = useState<Lang[]>(askedLang ? [askedLang] : []);
  const shownLangs = LANGS.filter((l) => langsShown.includes(l) || extraLangs.includes(l));

  // The quote is for one condition: near mint, unless another is picked here.
  const cond: Condition = pickedCond ?? 'NM';
  wantCond.current = cond;
  useEffect(() => {
    // In braces: the store hands back a promise, which React would take for a cleanup.
    useQuotes.getState().reprice(cardId, cond);
  }, [cardId, cond, ligaQuote?.at]);

  // A quote just taken, or a copy just put up for trade or sale, fills the price that is still empty.
  // Only then: a price cleared by hand stays cleared.
  const offered = mine.filter((o) => o.trade > 0).map((o) => o.lang).join(',');
  const lastSeen = useRef({ at: ligaQuote?.at, offered });
  useEffect(() => {
    const was = lastSeen.current;
    lastSeen.current = { at: ligaQuote?.at, offered };
    const quoted = !!ligaQuote && ligaQuote.at !== was.at;
    const added = offered.split(',').some((l) => l && !was.offered.split(',').includes(l));
    if (!quoted && !added) return;
    const price = fillEmptyPrices(cardId);
    if (price) toast(`Preço da carta preenchido com a cotação: ${fmtBRL(price)}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ligaQuote?.at, offered]);

  const standard = useOutOfStandard(useMemo(() => (card ? [card] : []), [card]));

  if (!card) {
    return (
      <View style={{ flex: 1, backgroundColor: p.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={p.link} />
      </View>
    );
  }

  const mark = card.regulationMark;
  const rotating = mark && ROTATING_NEXT.includes(mark);
  const illegal = standard.ids.has(card.id);
  // An old print of a card that is still in the format.
  const reprinted = !illegal && !inStandard(card);
  const shape = variantsOf(card);
  const prices = priceRows(pricing, rates, card.foil ?? (shape ? (shape.normal ? 'normal' : 'holo') : undefined));
  const qtyOf = (lang: Lang) => owned[ownedKey(cardId, lang)]?.qty ?? 0;
  const tradeOf = (lang: Lang) => owned[ownedKey(cardId, lang)]?.trade ?? 0;

  const addToDeck = () => {
    if (!decks.length) {
      alert('Nenhum deck', 'Crie um deck na aba Decks primeiro.');
      return;
    }
    // A ready deck is locked, so only the ones being tested take a card.
    const open = decks.filter((d) => !isReady(d));
    if (!open.length) {
      alert('Só há decks prontos', 'Deck pronto tem a lista travada. Abra o deck e volte para Em teste para adicionar esta carta.');
      return;
    }
    menu(
      'Adicionar ao deck',
      open.map((d) => ({
        text: d.name,
        icon: 'decks' as const,
        onPress: () => {
          const cur = printQty(d, cardId, printCounts);
          setDeckQty(d.id, cardId, cur + 1);
          toast(`${card.name}: ${cur + 1} em ${d.name}`);
        },
      })),
    );
  };

  const tint = typeColor(card.types?.[0]) ?? (card.category === 'Energy' ? '#B8922A' : card.category === 'Trainer' ? '#3C4566' : '#26304F');
  // A Pokémon stands in the place of its type; other cards keep the wash of their kind.
  const scene = card.types?.[0] ? sceneOf(undefined, card.types[0]) : undefined;
  const onTint = scene ? '#FFFFFF' : onColor(tint);
  const heroW = Math.min(Math.round(width * 0.52), 300);
  const totalOwned = mine.reduce((a, o) => a + o.qty, 0);
  const endless = isBasicEnergy(card);
  // Decks that use this card; ready ones add up, since each holds its own copies.
  const inDecks = decks
    .map((d) => ({ id: d.id, name: d.name, built: isReady(d), qty: printQty(d, cardId, printCounts) }))
    .filter((d) => d.qty > 0);
  const deckNeed = inDecks.filter((d) => d.built).reduce((a, d) => a + d.qty, 0);
  // Every copy has one place: a ready deck, the trade pile or the free ones.
  const totalTrade = mine.reduce((a, o) => a + o.trade, 0);
  const short = Math.max(0, deckNeed + totalTrade - totalOwned);
  // The three counters at the top are also the fastest way to change them.
  const mainLang = askedLang ?? langForDb(card.db) ?? defaultLang;
  const bumpOwned = (d: number) => {
    const from = d > 0 ? undefined : mine.find((o) => o.lang === mainLang && o.qty > 0) ?? mine.find((o) => o.qty > 0);
    if (d < 0 && !from) return;
    // Normal basic Energy is not counted: the quick mark of one goes to its foil print.
    if (endless) return bumpStamped(foilCard(card, 'holo'), d);
    addOwned(cardId, from?.lang ?? mainLang, d);
    // A copy gained takes one from Quero: say so, as the number changes without a tap on it.
    const want = st?.want ?? 0;
    const coming = st?.coming ?? 0;
    // One that was on its way answers no wish: it left the list when it was bought.
    toast(d > 0 && coming > 0 ? `${totalOwned + d} na coleção, ${Math.max(0, coming - d)} a caminho` : d > 0 && want > 0 ? `${totalOwned + d} na coleção, ${Math.max(0, want - d)} na lista de desejos` : `${totalOwned + d} na coleção`);
  };
  const stampedQty = (id: string) => Object.values(owned).reduce((a, o) => a + (o.cardId === id ? o.qty : 0), 0);
  const bumpStamped = (print: Card, d: number) => {
    const from = d > 0 ? undefined : Object.values(owned).find((o) => o.cardId === print.id && o.qty > 0);
    if (d < 0 && !from) return;
    upsertCards([print]);
    addOwned(print.id, from?.lang ?? mainLang, d);
    if (d > 0) toast(`${printLabel(print)}: ${stampedQty(print.id) + d} na coleção`);
  };
  const bumpTrade = (d: number) => {
    const from = d > 0 ? mine.find((o) => o.qty > o.trade) : mine.find((o) => o.trade > 0);
    if (!from) return d > 0 ? toast(totalOwned ? 'Todas as cópias já estão para troca ou venda' : 'Primeiro adicione a carta à coleção') : undefined;
    addTrade(cardId, from.lang, d);
    toast(`${totalTrade + d} para troca ou venda`);
  };
  const bumpWant = (d: number) => {
    const next = Math.max(0, (st?.want ?? 0) + d);
    if (next === (st?.want ?? 0)) return;
    setWant(cardId, next);
    toast(`${next} na lista de desejos`);
  };
  // The share screen opens on what the card is to the person, with the other kinds one tap away:
  // each kind has its own picture (badge, language, condition, price).
  const shareCard = () => {
    const offers = offerItems(owned, new Set([cardId]));
    const one = [{ cardId, qty: 1 }];
    const kind: ShareKind = totalTrade > 0 ? 'trade' : totalOwned > 0 ? 'have' : 'want';
    const byKind = {
      have: mine.filter((o) => o.qty > 0).length ? mine.filter((o) => o.qty > 0).map((o) => ({ cardId, qty: o.qty, lang: o.lang })) : one,
      want: [{ cardId, qty: Math.max(1, st?.want ?? 0) }],
      trade: offers.length ? offers : one,
      sell: offers.length ? offers : one,
    };
    const titles = { want: 'Procuro esta carta', trade: 'Troco esta carta', sell: 'Vendo esta carta', have: 'Tenho esta carta' };
    navigation.navigate('Share', { kind, title: titles[kind], items: byKind[kind], byKind });
  };
  const going = ligaQuote?.brl;
  const otherConds = CONDITIONS.filter((c) => c !== ligaQuote?.cond && ligaQuote?.byCond?.[c]);
  // The price of a copy in another condition, when the page had an offer in it.
  const goingFor = (c: Condition = 'NM'): number => (ligaQuote?.auto ? priceFor(ligaQuote, c).brl : undefined) ?? going ?? 0;
  // A Chinese, Japanese or Korean copy kept as the international card has its own numbering, which is how the stores list it.
  const asianCopy = international && (!!liga.print || shownLangs.some((l) => l === 'ZH' || l === 'JP' || l === 'KO'));
  const onPrint = (t: string) => {
    setPrintText(t);
    const m = t.match(PRINT);
    if (m) useQuotes.getState().setPrint(cardId, `${m[1]}/${m[2]}`);
    else if (!t.trim()) useQuotes.getState().setPrint(cardId);
  };
  const facts = [
    card.category ? categoryLabel[card.category] : undefined,
    card.types?.map((t) => typeLabel(t)).join(' / '),
    localText?.stage ?? extra.detail?.stage,
    extra.detail?.hp ? `${extra.detail.hp} HP` : undefined,
    rarityLabel(card.rarity),
  ].filter(Boolean);
  // The local text only replaces words: costs, damage and types stay the English ones the app draws from.
  const text: CardDetail | undefined =
    extra.detail && localText
      ? {
          ...extra.detail,
          evolveFrom: localText.evolveFrom ?? extra.detail.evolveFrom,
          effect: localText.effect ?? extra.detail.effect,
          abilities: extra.detail.abilities?.map((a, i) => ({ ...a, ...(localText.abilities?.[i] ? { type: localText.abilities[i].type ?? a.type, name: localText.abilities[i].name ?? a.name, effect: localText.abilities[i].effect ?? a.effect } : null) })),
          attacks: extra.detail.attacks?.map((a, i) => ({ ...a, name: localText.attacks?.[i]?.name ?? a.name, effect: localText.attacks?.[i]?.effect ?? a.effect })),
        }
      : extra.detail;
  const hasText = !!(text?.abilities?.length || text?.attacks?.length || text?.effect || text?.weaknesses?.length || text?.retreat !== undefined);

  return (
    <View ref={landing.root} collapsable={false} style={{ flex: 1, backgroundColor: p.bg }}>
    <CoverStatusBar ink={onTint} gone={clock.gone} />
    <ScrollView {...clock.scroll} contentContainerStyle={{ paddingBottom: 60 }}>
      <View onLayout={clock.onLayout} {...(at >= 0 ? swipe.panHandlers : null)} style={{ backgroundColor: tint, paddingTop: insets.top + 8, paddingBottom: 26, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' }}>
        {scene ? <Scene scene={scene} scrim /> : <ColorGradient color={tint} />}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 }}>
          {/* Both sides take the same room, so the code stays in the middle. */}
          <View style={{ width: 96 }}>
            <IconButton glass={!!scene} icon="back" label="Voltar" color={onTint} onPress={() => navigation.goBack()} />
          </View>
          <View style={{ alignItems: 'center', paddingHorizontal: 14, paddingVertical: 4, borderRadius: 999, backgroundColor: scene ? 'rgba(11,16,36,0.55)' : 'transparent' }}>
            <Text style={{ fontFamily: HEADING, fontSize: 15, color: onTint }}>{cardCode(card)}</Text>
            {at >= 0 && around!.length > 1 ? (
              <Text style={{ fontSize: 11, color: onTint, opacity: 0.75 }}>
                {at + 1} de {around!.length}
              </Text>
            ) : null}
          </View>
          <View style={{ width: 96, flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            <IconButton glass={!!scene} icon="share" label="Compartilhar esta carta" color={onTint} onPress={shareCard} />
            <IconButton glass={!!scene} icon="search" label="Ver outras versões" color={onTint} onPress={() => navigation.navigate('Search', { initial: card.name })} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
          {/* The arrows sit beside the picture; a card at the end of the list has only one. */}
          <View style={{ flex: 1, alignItems: 'center' }}>{before ? <TurnButton icon="chevronLeft" label="Carta anterior" color={onTint} onPress={() => go(-1)} /> : null}</View>
          <Pressable ref={landing.hero} onLayout={landing.onHeroLayout} accessibilityRole="button" accessibilityLabel="Ampliar carta" onPress={() => setZoom(true)} style={{ elevation: landing.flying ? 0 : 12, opacity: landing.flying ? 0 : 1 }}>
            <CardImage card={card} quality="high" style={{ width: heroW, borderRadius: heroW / 22 }} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>{after ? <TurnButton icon="chevron" label="Próxima carta" color={onTint} onPress={() => go(1)} /> : null}</View>
        </View>
      </View>

      <View style={{ padding: 20, gap: 16 }}>
        <View style={{ gap: 6 }}>
          <Title style={{ fontSize: 26 }}>{(international ? energyNameIn(local.lang, card.name) : undefined) ?? localText?.name ?? local.name(card)}</Title>
          <Muted>
            {local.setName(card.setId, card.setName) ?? card.setId} · {cardCode(card)}
          </Muted>
          {card.stamp || card.foil || onlyFoil(card) ? (
            <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: card.foil || onlyFoil(card) ? '#FFD23F' : p.accent }}>
              <Body style={{ fontSize: 12, fontWeight: '700', color: card.foil || onlyFoil(card) ? '#0A0F1F' : p.onAccent }}>{card.stamp && !isPatternStamp(card.stamp) ? `Selo ${card.stamp}${card.foil ? ` · ${FOIL_LABELS[card.foil]}` : ''}` : card.foil ? printLabel(card) : 'Foil'}</Body>
            </View>
          ) : null}
          {facts.length ? <Body style={{ fontSize: 13 }}>{facts.join(' · ')}</Body> : null}
          {text?.evolveFrom ? <Muted style={{ fontSize: 12 }}>Evolui de {text.evolveFrom}</Muted> : null}
          {text?.illustrator ? <Muted style={{ fontSize: 12 }}>Ilustração: {text.illustrator}</Muted> : null}
          {mark ? (
            <View
              style={{
                alignSelf: 'flex-start',
                marginTop: 2,
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: rotating || illegal ? p.warnBg : p.surface2,
              }}
            >
              <Body style={{ fontSize: 12, fontWeight: '600', color: rotating || illegal ? p.warnText : p.text }}>
                Marca {mark}
                {illegal ? ' · fora do Standard' : reprinted ? (standard.checked ? ' · vale no Standard, tem reimpressão' : '') : rotating ? ' · sai na próxima rotação' : ' · Standard'}
              </Body>
            </View>
          ) : null}
        </View>

        <CardPlace
          card={card}
          onGo={(id, list, dir) => navigation.replace('Card', { cardId: id, lang: askedLang, around: list ?? around, dir, db: card.db })}
          onOpenSet={() => navigation.navigate('Tabs', { screen: 'Explore', params: { setId: card.setId, at: Date.now(), db: card.db } })}
        />

        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {(
              [
                [TERMS.haveShort, MARKS.have, endless && !totalOwned ? '∞' : totalOwned, p.dark ? '#F4F6FF' : '#0E1430', bumpOwned],
                [TERMS.tradeShort, MARKS.trade, totalTrade, '#FF9F43', bumpTrade],
                [TERMS.wantShort, MARKS.want, st?.want ?? 0, '#4C8DFF', bumpWant],
              ] as const
            ).map(([label, icon, value, color, bump]) => {
              const ink = value ? (p.dark || icon === MARKS.have ? color : icon === MARKS.trade ? '#934708' : '#2447C9') : p.muted;
              return (
              <View key={label} style={{ flex: 1, borderRadius: 20, backgroundColor: p.surface, paddingTop: 10, paddingBottom: 8, paddingHorizontal: 6, alignItems: 'center', gap: 6 }}>
                <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Icon name={icon} size={20} color={ink} />
                  <Bump value={value}>
                    <Text style={{ fontFamily: HEADING, fontSize: 24, color: ink }}>{value}</Text>
                  </Bump>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {([-1, 1] as const).map((d) => (
                    <Pressable
                      key={d}
                      accessibilityRole="button"
                      accessibilityLabel={`${d > 0 ? 'Aumentar' : 'Diminuir'} ${label}`}
                      disabled={d < 0 && (!value || value === '∞')}
                      hitSlop={{ top: 4, bottom: 6, left: 3, right: 3 }}
                      onPress={() => bump(d)}
                      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, backgroundColor: d > 0 ? p.accent : p.surface2, alignItems: 'center', justifyContent: 'center', opacity: d < 0 && (!value || value === '∞') ? 0.4 : pressed ? 0.7 : 1 })}
                    >
                      <Icon name={d > 0 ? 'plus' : 'minus'} size={18} color={d > 0 ? p.onAccent : p.text} />
                    </Pressable>
                  ))}
                </View>
              </View>
              );
            })}
          </View>
          {endless || askedLang ? (
            <Muted style={{ fontSize: 11, textAlign: 'center' }}>
              {[endless ? 'Energia básica normal não precisa marcar: conta como sem limite. O número da coleção soma só as foil.' : '', askedLang ? `As cópias novas entram em ${askedLang}.` : ''].filter(Boolean).join(' ')}
            </Muted>
          ) : null}
        </View>

      {endless ? null : (
        <Card_>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <H2 icon={MARKS.coming}>{TERMS.coming}</H2>
            <Stepper label={TERMS.coming} value={st?.coming ?? 0} onChange={(v) => setComing(cardId, v)} />
          </View>
          {st?.coming ? (
            <Button
              label={st.coming === 1 ? 'Chegou' : `Chegaram as ${st.coming}`}
              icon="check"
              onPress={() => {
                const n = st.coming ?? 0;
                toastUndo(`${n === 1 ? '1 cópia foi' : `${n} cópias foram`} para a coleção`, arrive([card], mainLang));
              }}
            />
          ) : (
            <Muted style={{ fontSize: 12 }}>Comprou e ainda não chegou? Marque aqui: ela sai da lista de desejos e do que falta nos decks.</Muted>
          )}
        </Card_>
      )}

      <Card_>
        <H2 icon={MARKS.have}>{TERMS.have}</H2>
        {shownLangs.map((lang) => (
          <View key={lang} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Body style={{ fontWeight: '600', width: 70 }}>{lang}</Body>
              {endless ? <Muted>Sem limite</Muted> : <Stepper label={lang} value={qtyOf(lang)} onChange={(v) => addOwned(cardId, lang, v - qtyOf(lang))} />}
            </View>
          </View>
        ))}
        {LANGS.some((l) => !shownLangs.includes(l)) ? (
          <View style={{ flexDirection: 'row' }}>
            <Chip
              label="+ Outro idioma"
              onPress={() =>
                menu(
                  'Adicionar cópia em outro idioma',
                  LANGS.filter((l) => !shownLangs.includes(l)).map((l) => ({ text: LANG_NAMES[l], icon: 'globe' as const, onPress: () => setExtraLangs([...extraLangs, l]) })),
                  'O idioma entra na lista e você marca quantas cópias tem.',
                )
              }
            />
          </View>
        ) : null}
        {!card.origin && !card.db ? (
          // The same card in foil, reverse foil or with a stamp is another print to own: each is a card of its own.
          <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: p.border, paddingTop: 12 }}>
            <Muted style={{ fontWeight: '600', letterSpacing: 0.5 }}>OUTRAS VERSÕES</Muted>
            {versions.map((sc) => (
              <View key={sc.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Pressable
                  accessibilityRole="button"
                  style={{ flex: 1 }}
                  hitSlop={6}
                  accessibilityLabel={`Abrir a versão ${printLabel(sc)}`}
                  onPress={() => {
                    upsertCards([sc]);
                    navigation.push('Card', { cardId: sc.id, lang: askedLang });
                  }}
                >
                  <Body style={{ fontWeight: '600', color: p.link }}>{printLabel(sc)}</Body>
                </Pressable>
                <Stepper label={printLabel(sc)} value={stampedQty(sc.id)} onChange={(v) => bumpStamped(sc, v - stampedQty(sc.id))} />
              </View>
            ))}
            <View style={{ flexDirection: 'row' }}>
              <Chip
                label="+ Marcar uma com selo"
                onPress={() =>
                  menu(
                    'Qual selo a sua carta tem?',
                    STAMPS.map((series) => ({
                      text: series,
                      icon: 'tag' as const,
                      // The same stamp comes in more than one finish, each a print of its own.
                      onPress: () =>
                        menu(
                          `${series}: qual acabamento?`,
                          ([undefined, 'holo', 'reverse'] as const).map((foil) => ({
                            text: foil ? FOIL_LABELS[foil] : 'Sem foil',
                            icon: 'tag' as const,
                            onPress: () => bumpStamped(stampedCard(card, series, foil), 1),
                          })),
                        ),
                    })),
                    'Entra na coleção como uma impressão à parte, com quantidade e preço próprios, e conta no deck como esta carta.',
                  )
                }
              />
            </View>
          </View>
        ) : null}
      </Card_>

      <Card_>
        <H2 icon={MARKS.trade}>{TERMS.trade}</H2>
        {totalTrade > 0 && short > 0 ? (
          <View style={{ backgroundColor: p.warnBg, borderRadius: 12, padding: 10 }}>
            <Text style={{ color: p.warnText, fontSize: 13 }}>
              {`${deckNeed} ${deckNeed === 1 ? 'cópia está' : 'cópias estão'} em decks prontos (${inDecks.filter((d) => d.built).map((d) => d.name).join(', ')}). Com ${totalTrade} para troca ou venda, ${short === 1 ? 'falta 1 cópia' : `faltam ${short} cópias`} nos decks.`}
            </Text>
          </View>
        ) : null}
        {shownLangs.map((lang) => {
          const offer = owned[ownedKey(cardId, lang)];
          return (
            <View key={lang} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Body style={{ fontWeight: '600', width: 70 }}>{lang}</Body>
                <Stepper value={tradeOf(lang)} onChange={(v) => addTrade(cardId, lang, v - tradeOf(lang))} />
              </View>
              {offer && offer.trade > 0 ? (
                <>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {CONDITIONS.map((c) => (
                      <Chip
                        key={c}
                        label={c}
                        color="orange"
                        active={(offer.condition ?? 'NM') === c}
                        onPress={() => setOffer(cardId, lang, { condition: c })}
                      />
                    ))}
                  </View>
                  <Muted style={{ fontSize: 12 }}>
                    {`Estado: ${offer.condition ?? 'NM'}, ${CONDITION_LABELS[offer.condition ?? 'NM'].toLowerCase()}`}
                  </Muted>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {FINISHES.map((f) => (
                      <Chip
                        key={f}
                        label={FINISH_LABELS[f]}
                        color="blue"
                        active={(offer.finish ?? 'normal') === f}
                        onPress={() => setOffer(cardId, lang, { finish: f })}
                      />
                    ))}
                  </View>
                  <PriceInput value={offer.price} onChange={(price) => setOffer(cardId, lang, { price })} />
                  {goingFor(offer.condition) > 0 && !offer.price ? (
                    <View style={{ flexDirection: 'row' }}>
                      <Chip label={`Usar a cotação: ${fmtBRL(goingFor(offer.condition))}`} color="green" onPress={() => setOffer(cardId, lang, { price: goingFor(offer.condition) })} />
                    </View>
                  ) : null}
                </>
              ) : null}
            </View>
          );
        })}
        {totalTrade > 0 ? (
          <Muted style={{ fontSize: 12 }}>
            Estados: {CONDITIONS.map((c) => `${c} ${CONDITION_LABELS[c].toLowerCase()}`).join(' · ')}. Tudo isso vai na lista que você compartilha no WhatsApp.
          </Muted>
        ) : (
          <Muted style={{ fontSize: 12 }}>{totalOwned ? 'Marque quantas cópias você oferece e escolha estado, acabamento e preço.' : 'Primeiro adicione à coleção as cópias que você tem.'}</Muted>
        )}
      </Card_>

      <Card_>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <H2 icon={MARKS.want}>{TERMS.want}</H2>
          <Stepper value={st?.want ?? 0} onChange={(v) => setWant(cardId, v)} />
        </View>
      </Card_>

      <Card_>
        <H2>Fichários</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {lists
            .filter((l) => (l.kind ?? 'custom') === 'custom')
            .map((l) => {
              const on = !!st?.lists.includes(l.id);
              return <Chip key={l.id} label={(on ? '✓ ' : '') + l.name} dot={l.color} active={on} onPress={() => toggleList(cardId, l.id)} />;
            })}
          <Chip label="+ Novo fichário" onPress={() => navigation.navigate('ListEdit', {})} />
        </View>
      </Card_>

      {hasText && text ? (
        <Card_>
          <H2>Texto da carta</H2>
          {text.abilities?.map((ab, i) => (
            <View key={`ab${i}`} style={{ gap: 2 }}>
              <Body style={{ fontWeight: '700' }}>
                {ab.type ?? 'Ability'}: {ab.name}
              </Body>
              {ab.effect ? <Muted>{energyWords(ab.effect)}</Muted> : null}
            </View>
          ))}
          {text.attacks?.map((at, i) => (
            <View key={`at${i}`} style={{ gap: 3 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 3 }}>
                  {(at.cost ?? []).map((c, j) => (
                    <View key={j} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: typeColor(c) ?? p.muted, borderWidth: 1, borderColor: p.border }} />
                  ))}
                </View>
                <Body style={{ fontWeight: '700', flex: 1 }}>{at.name}</Body>
                {at.damage !== undefined && at.damage !== '' ? <Text style={{ fontFamily: HEADING, fontSize: 16, color: p.text }}>{at.damage}</Text> : null}
              </View>
              {at.effect ? <Muted>{energyWords(at.effect)}</Muted> : null}
            </View>
          ))}
          {text.effect ? <Muted>{energyWords(text.effect)}</Muted> : null}
          <Muted style={{ fontSize: 12 }}>
            {[
              text.weaknesses?.length ? `Fraqueza: ${text.weaknesses.map((w) => `${typeLabel(w.type)} ${w.value ?? ''}`.trim()).join(', ')}` : undefined,
              text.resistances?.length ? `Resistência: ${text.resistances.map((w) => `${typeLabel(w.type)} ${w.value ?? ''}`.trim()).join(', ')}` : undefined,
              text.retreat !== undefined ? `Recuo: ${text.retreat}` : undefined,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Muted>
        </Card_>
      ) : null}

      <Card_>
        <H2>Cotação</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          <Muted style={{ fontSize: 12 }}>Estado:</Muted>
          {CONDITIONS.map((c) => (
            <Chip key={c} compact label={c} accessibilityLabel={`Cotar no estado ${c}`} active={cond === c} onPress={() => useQuotes.getState().setCond(cardId, c)} />
          ))}
        </View>
        {ligaQuote ? (
          <View style={{ backgroundColor: p.surface2, borderRadius: 14, padding: 12, gap: 2 }}>
            <Text style={{ fontFamily: HEADING, fontSize: 24, color: p.text }}>{`${isExact(ligaQuote) ? '' : '≈ '}${fmtBRL(ligaQuote.brl)}`}</Text>
            <Muted style={{ fontSize: 12 }}>
              {!ligaQuote.auto
                ? `Liga Pokémon · preço${ligaQuote.cond ? ` ${ligaQuote.cond}` : ''} que você escolheu`
                : quoteNote(ligaQuote, cond)}{' '}
              · {stamp(ligaQuote.at)}
            </Muted>
            {ligaQuote.auto && !ligaQuote.lang ? <Muted style={{ fontSize: 12 }}>Idioma não conferido: a página não disse o idioma de cada anúncio.</Muted> : null}
            {ligaQuote.auto && otherConds.length ? (
              <Muted style={{ fontSize: 12 }}>{otherConds.map((c) => `${c} ${fmtBRL(ligaQuote.byCond![c]!)}`).join(' · ')}</Muted>
            ) : ligaQuote.auto && (ligaQuote.avg || ligaQuote.max) ? (
              <Muted style={{ fontSize: 12 }}>
                {[ligaQuote.avg ? `Médio ${fmtBRL(ligaQuote.avg)}` : '', ligaQuote.max ? `Maior ${fmtBRL(ligaQuote.max)}` : ''].filter(Boolean).join(' · ')}
              </Muted>
            ) : null}
          </View>
        ) : null}
        {/* The page of the card at Liga loads out of sight and the app reads its lowest price. */}
        {ligaState === 'reading' && ligaPage ? <LigaAuto uri={ligaPage} onDone={onLigaRead} label={ligaLabel} edition={{ name: card.setName, code: card.setCode }} prizePack={!!ligaEdition(card)} finish={ligaFinishOf} lang={shownLangs[0]} /> : null}
        <Button
          small
          variant="secondary"
          icon={ligaQuote ? 'refresh' : 'search'}
          label={ligaState === 'reading' ? 'Buscando o preço na Liga…' : ligaQuote ? 'Atualizar cotação' : 'Cotar na Liga Pokémon'}
          loading={ligaState === 'reading'}
          onPress={quoteAtLiga}
        />
        {ligaState === 'failed' ? (
          <>
            <Muted style={{ fontSize: 12 }}>
              {isHumanCheck(lastLigaText)
                ? 'A Liga pediu a verificação de que é uma pessoa navegando. Abra a página e passe pela verificação: o preço aparece lá para você tocar, ou volte e eu leio de novo.'
                : wrongCard
                  ? `A Liga abriu a página de outra carta, ${wrongCard}, e não gravei o preço dela. Abra a página e procure a sua:`
                  : 'Não foi possível ler o preço na página da Liga. Abra a página e escolha o preço olhando:'}
            </Muted>
            <Button
              small
              icon="search"
              label="Abrir a página da Liga"
              onPress={() => {
                retry.current = isHumanCheck(lastLigaText);
                navigation.navigate('LigaQuote', { cardId });
              }}
            />
            {lastLigaText ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Copiar o que a Liga mostrou"
                hitSlop={8}
                onPress={async () => {
                  await Clipboard.setStringAsync(`${card.name} ${cardCode(card)}\n${ligaPage ?? ''}\n${lastLigaText}`);
                  toast('Texto da página copiado. Cole na conversa para ajustar a leitura.', true);
                }}
              >
                <Body style={{ fontSize: 12, fontWeight: '600', color: p.link }}>Copiar o que a Liga mostrou</Body>
              </Pressable>
            ) : null}
          </>
        ) : ligaQuote && ligaState === 'idle' ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Escolher outro preço na página da Liga" hitSlop={8} onPress={() => navigation.navigate('LigaQuote', { cardId })}>
            <Body style={{ fontSize: 12, fontWeight: '600', color: p.link }}>Escolher outro preço na página da Liga</Body>
          </Pressable>
        ) : null}
        {keptPage ? <Muted style={{ fontSize: 12 }}>{ligaPage ? 'A cotação desta carta é lida na página da Liga que você gravou.' : 'A página da Liga que você gravou abre direto ao cotar.'}</Muted> : null}
        {card.stamp && !ligaPage ? <Muted style={{ fontSize: 12 }}>Na página da Liga, escolha a edição {card.stamp} para ver o preço desta impressão com selo.</Muted> : null}
        {liga.label && (asianCopy || !international) ? <Muted style={{ fontSize: 12 }}>Na Liga: {liga.label}</Muted> : null}
        {asianCopy ? (
          <View style={{ gap: 6 }}>
            <Muted style={{ fontSize: 12 }}>Sua cópia é de uma impressão asiática? Digite a numeração do canto da carta para a Liga cotar essa impressão.</Muted>
            <Input accessibilityLabel="Numeração da sua impressão" placeholder="Numeração da sua carta (ex.: 018/208)" value={printText} onChangeText={onPrint} autoCorrect={false} />
          </View>
        ) : null}
        {loading ? <ActivityIndicator color={p.link} /> : null}
        {prices.length ? <Muted style={{ fontSize: 12 }}>Lá fora{rates ? ', com o câmbio de hoje' : ''}:</Muted> : null}
        {prices.map((r) => (
          <View key={r.label} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Muted>{r.label}</Muted>
            <Body style={{ fontWeight: '600' }}>{r.value}</Body>
          </View>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Ver na MYP Cards" hitSlop={8} onPress={() => Linking.openURL(mypUrl(card.name))}>
          <Body style={{ fontSize: 12, fontWeight: '600', color: p.link }}>Ver também na MYP Cards</Body>
        </Pressable>
      </Card_>

      {inDecks.length ? (
        <Card_>
          <H2>Nos decks</H2>
          {inDecks.map((d) => (
            <Pressable accessibilityRole="button" key={d.id} onPress={() => navigation.navigate('Deck', { deckId: d.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Body style={{ flex: 1 }} numberOfLines={1}>
                {d.name}
              </Body>
              <Muted>
                {d.qty}x · {d.built ? 'pronto' : 'em teste'}
              </Muted>
              <Icon name="chevron" size={16} color={p.muted} />
            </Pressable>
          ))}
          <Muted style={{ color: short ? p.warnText : p.muted }}>
            {`${deckNeed} em uso em decks prontos${totalTrade ? `, ${totalTrade} para troca ou venda` : ''} e você tem ${totalOwned}: `}
            {short ? (short === 1 ? 'falta 1 cópia.' : `faltam ${short} cópias.`) : totalOwned - deckNeed - totalTrade === 1 ? 'sobra 1 livre.' : `sobram ${totalOwned - deckNeed - totalTrade} livres.`}
          </Muted>
        </Card_>
      ) : null}

      <Button icon="decks" variant="secondary" label="Adicionar a um deck" onPress={addToDeck} />
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Search', { initial: card.name })} style={{ alignItems: 'center', padding: 8 }}>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Icon name="search" size={16} color={p.link} />
          <Body style={{ color: p.link, fontWeight: '600' }}>Ver outras versões de {local.name(card)}</Body>
        </View>
      </Pressable>
      </View>
    </ScrollView>
    {landing.overlay}
    <Modal visible={zoom} transparent animationType="fade" onRequestClose={() => setZoom(false)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Fechar"
        onPress={() => setZoom(false)}
        style={{ flex: 1, backgroundColor: 'rgba(5,8,18,0.94)', alignItems: 'center', justifyContent: 'center' }}
      >
        <CardImage card={card} quality="high" style={{ width: Math.min(width - 32, 480), borderRadius: 18 }} />
        <Text style={{ color: '#9AA6C7', marginTop: 14, fontSize: 13 }}>Toque para fechar</Text>
      </Pressable>
    </Modal>
    </View>
  );
}
