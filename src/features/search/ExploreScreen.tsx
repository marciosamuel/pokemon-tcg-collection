import { useFocusEffect } from 'expo-router';
import { useNavigation, useRoute } from '../../navigation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { ActivityIndicator, BackHandler, FlatList, Keyboard, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CARD_DBS,
  cardFromBrief,
  cardsNamed,
  filterSet,
  findByCode,
  findByPrinted,
  findInSet,
  getSet,
  langForDb,
  listSeries,
  listSets,
  normName,
  searchByEnglishName,
  searchByFilters,
  searchByLocalName,
  searchByName,
  type CardDb,
  type Serie,
  type SetBrief,
} from '../../data/tcgdex';
import { PRIZE_SERIE, inPrizeSeries, listPrizePacks, prizeFinder, prizeNumber, prizePackCards, type PrizeFinder } from '../../data/prizePacks';
import { useQuotes } from '../quotes/quotes';
import { chineseQuery, findChinese } from '../../data/chineseSets';
import { findEverywhere, type PrintHit } from '../../data/printed';
import { CardFilterSheet, activeCardFilters, type OwnFilter } from '../cards/CardFilterSheet';
import { DEFAULT_COVER } from '../binders/Cover';
import { DeckTray } from '../decks/DeckTray';
import { menu, toastUndo } from '../../ui/Dialog';
import { tick } from '../../ui/haptics';
import { Icon } from '../../ui/Icon';
import { LigaNames, lastLigaText, ligaPrintSearch } from '../quotes/LigaAuto';
import { ScrollTopButton, useScrollTop } from '../../ui/ScrollTop';
import { TypeBar } from '../cards/TypeBar';
import { cardQuickMenu, setMenu } from '../cards/quickMenu';
import { SkeletonGrid } from '../../ui/motion';
import { SerieTile } from './SerieTile';
import { SetTile } from './SetTile';
import { TypeScenes } from './TypeScenes';
import { ActiveFilterChips, FilterButton } from '../cards/FilterControls';
import { CardRow } from '../../ui/CardRow';
import { useCardColumns, ViewOptions } from '../../ui/ViewOptions';
import { SetHits } from './SetHits';
import { matchSets } from './matchSets';
import { Body, Button, Chip, Empty, H2, IconButton, Input, Muted, ProgressBar, Screen, Title, toast, ViewToggle } from '../../ui/ui';
import { CardCell, CardGrid, type CardGridRef } from '../../ui/CardGrid';
import { useDeckCounts, useDeckUsage, useOwnedPrintCounts, usePlayPool, useGridWidth, useLayout, useStable, useOwnedIndex, useSetProgress } from '../../hooks';
import type { RootStackParamList } from '../../navigation';
import { localName, useCardLang, useLocalSerieNames, useLocalSetNames } from '../../data/local';
import { useStore } from '../../store';
import { HEADING, usePalette } from '../../ui/theme';
import { LANG_NAMES, type Card, type Lang, type Layout } from '../../types';
import { countCardFilters, filterParams, isBasicEnergy, isEx, isMega, noCardFilters, passes, readsCards, type CardFilters } from '../cards/cardFilters';
import { COPY_LIMIT, fitsCopyLimit } from '../decks/deckRules';
import { builderFilters, capMineFirst, KINDS, kindOf, toggleKind, toggleType } from '../decks/builderFilters';
import { isReady } from '../decks/deckState';
import { ensureDetails, skipDetails } from '../cards/details';
import { useVersions } from '../cards/useVersions';
import type { Version } from '../cards/versions';
import { VersionsButton, VersionsSheet } from '../cards/VersionsSheet';
import { splitStandard, useStandard } from '../decks/legality';
import { databaseEnergyName } from '../../lib/energyNames';
import { byText, fold, hasText } from '../../lib/text';
import { isPatternStamp, printLabel, withFoils, withPrints } from '../cards/finishes';
import { MARKS, TERMS } from '../../ui/terms';
import { count } from '../../lib/format';
import { baseId, deckPrints, printQty } from '../decks/deckPrints';
import { gain } from '../collection/arrival';

const CODE_QUERY = /^([a-z0-9]{2,7}(?:-[a-z]{2})?)[\s-]+([a-z]{0,4}\d+[a-z]?)$/i;
// What is printed in the corner of the card, with or without the name before it: "121/103", "Ditto (121/103)".
const PRINTED_QUERY = /^(.*?)\s*\(?\s*(\d{1,3})\s*\/\s*(\d{2,3})\s*\)?$/;
// A list by filters alone can be the whole database: only the newest cards of it are drawn.
const LIST_CAP = 600;

type Order = 'default' | 'owned' | 'name' | 'number';
const ORDERS: [Order, string][] = [
  ['default', 'Padrão'],
  ['owned', 'Na coleção primeiro'],
  ['name', 'Nome'],
  ['number', 'Número'],
];
const numberOf = (c: Card) => parseInt(c.number.match(/\d+/)?.[0] ?? '9999', 10);

/** Search every card (owned or not). Also works as a picker for a deck or a collection. */
export function ExploreScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const route = useRoute<'Search'>();
  const deckId = route.params?.deckId;
  const inUse = useDeckCounts();
  const listId = route.params?.listId;
  const slot = route.params?.slot;
  const tempFor = route.params?.tempFor;
  const picker = !!deckId || !!listId;
  // The trade binder has no list of its own: a card goes into it by having a copy offered.
  const toTrade = useStore((s) => !!listId && s.lists.find((l) => l.id === listId)?.kind === 'trade');
  const [query, setQuery] = useState(route.params?.initial ?? '');
  const [results, setResults] = useState<Card[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sets, setSets] = useState<SetBrief[]>([]);
  const [openSet, setOpenSet] = useState<SetBrief | null>(null);
  // The expansions grouped by series: the list starts at the series, and each one opens its expansions.
  // Null while the database has not told its series, or has none: then every expansion is listed at once.
  const [series, setSeries] = useState<Serie[] | null>(null);
  // The Prize Packs, one collection per series, from the lists of the wiki.
  const [prize, setPrize] = useState<SetBrief[]>([]);
  // Finds the Prize Pack prints of the cards listed, once the lists of the series were read.
  const [prizes, setPrizes] = useState<PrizeFinder>();
  const [openSerie, setOpenSerie] = useState<Serie | null>(null);
  const serieName = useLocalSerieNames();
  const [own, setOwn] = useState<OwnFilter>('all');
  // A deck is built first with the cards the person has.
  const [order, setOrder] = useState<Order>(deckId ? 'owned' : 'default');
  // The deck under the search, open over the lower part of the screen or closed to one line.
  const [trayOpen, setTrayOpen] = useState(false);
  // How tall the deck being built stands at the bottom, so nothing is drawn under it.
  const [trayHeight, setTrayHeight] = useState(0);
  // Filters as in the deck builder of TCG Live: type, energy of the attacks, stage, Mega, ex, Standard.
  const [filters, setFilters] = useState<CardFilters>(deckId ? builderFilters : noCardFilters);
  const [showFilters, setShowFilters] = useState(false);
  // Building a deck, the expansions are looked through without letting go of the filters.
  const [bySet, setBySet] = useState(false);
  // Cards that were found but left out, for a deck only takes what can be played in Standard.
  const [outside, setOutside] = useState<Card[]>([]);
  // One card for all its prints, or each print by itself; each use of the screen keeps its own choice.
  const groupKey = deckId ? 'deck' : 'search';
  const grouped = useStore((s) => s.settings.groupVersions?.[groupKey]) ?? !!deckId;
  // The print picked by hand to stand for its card, by the card it plays as, and the card whose prints are open.
  const [faces, setFaces] = useState<Record<string, string>>({});
  const [openVersion, setOpenVersion] = useState<Version | null>(null);
  // Prints picked from outside the list, which take part in it from then on.
  const [extra, setExtra] = useState<Card[]>([]);
  // How the list on the screen was narrowed: by the database ('server'), or still to be checked card
  // by card as their details are read ('client'). Null for a list the filters do not apply to.
  const [narrowed, setNarrowed] = useState<'server' | 'client' | null>(null);
  // How many cards passed the filters, when only the newest of them are listed.
  const [total, setTotal] = useState(0);
  // Quick marking: a tap adds one copy, so a whole expansion can be checked off without opening each card.
  const [quick, setQuick] = useState(false);
  const defaultLang = useStore((s) => s.settings.defaultLang);
  const progress = useSetProgress();
  const setW = useGridWidth(2);
  const [seriesLayout, toggleSeries] = useLayout('series');
  const [setsLayout, toggleSets] = useLayout('sets', 'grid');
  const rowW = useGridWidth(1);
  const [db, setDb] = useState<CardDb>('en');
  const cardLang = useCardLang();
  const setName = useLocalSetNames();
  // The Asian databases miss many cards. When one is not there, the international print is marked
  // in that language instead: `asLang` keeps the language while the international cards are shown.
  const [asLang, setAsLang] = useState<Lang | undefined>();
  // Set when a Chinese numbering was answered with the Japanese print of the same number.
  const [fromJa, setFromJa] = useState(false);
  // Set when a name was not in the Asian database and the international prints are shown instead.
  const [intl, setIntl] = useState(false);
  // A numbering alone is looked up in every database at once: where each card of the answer came from.
  const [found, setFound] = useState<Record<string, PrintHit> | null>(null);
  // Numbering typed for an Asian print the database does not have ("018/208"). It goes with the
  // international card picked next, so the stores are asked for that print.
  const [print, setPrint] = useState<string | undefined>();
  // A numbering the databases do not know is asked to Liga Pokémon, whose search finds prints of any language.
  const [ask, setAsk] = useState<{ print: string; state: 'reading' | 'failed' } | null>(null);
  // True while `asLang` was chosen by the app, for a numbering no database had; it leaves with that search.
  const autoLang = useRef(false);
  const markLang = asLang ?? langForDb(db);
  const idx = useOwnedIndex();
  // To play, a foil or stamped copy counts for the card it is a print of.
  const pool = usePlayPool();
  const printCounts = useOwnedPrintCounts();
  const states = useStore((s) => s.states);
  const deck = useStore((s) => s.decks.find((d) => d.id === deckId));
  const { columns, gap, width: w } = useCardColumns();
  const cardLayout = useStore((s) => s.settings.layouts?.search) ?? 'grid';
  const asList = cardLayout === 'list';
  const setCardLayout = (l: Layout) => useStore.getState().setSettings({ layouts: { ...useStore.getState().settings.layouts, search: l } });
  const seq = useRef(0);
  // The Asian databases describe their cards in their own words, which the filters do not read.
  const f = db === 'en' ? filters : noCardFilters;
  const active = countCardFilters(f) > 0;
  const fKey = JSON.stringify(f);
  // The filters a deck starts with are where "back" ends, not one more step of it.
  const atStart = !!deckId && fKey === JSON.stringify(builderFilters);
  // Nothing typed and no expansion open: the filters alone ask the whole database.
  const everywhere = active && !bySet && !query.trim() && !openSet;
  // The cards of an Asian database are checked one by one, by the mark each one has.
  const standardOnly = !!deckId && filters.standard;
  const asianStandard = standardOnly && db !== 'en';
  const standard = useStandard(standardOnly, idx, !loading, results);
  // A filter picked among the expansions asks for the cards it is about.
  const narrow = (next: CardFilters) => {
    setFilters(next);
    if (!openSet) setBySet(false);
  };

  useEffect(() => {
    let alive = true;
    setSets([]);
    setSeries(null);
    setOpenSerie(null);
    listSets(db)
      .then((s) => alive && setSets([...s].reverse()))
      .catch(() => undefined);
    listSeries(db)
      .then((g) => alive && setSeries(g.length > 1 ? g : null))
      .catch(() => undefined);
    setPrize([]);
    if (db === 'en') {
      listPrizePacks().then((s) => alive && setPrize(s));
      prizeFinder()
        .then((find) => alive && setPrizes(() => find))
        .catch(() => undefined);
    }
    return () => {
      alive = false;
    };
  }, [db]);

  // Opening an expansion from another screen (home progress list).
  const wantedSet = route.params?.setId;
  const wantedAt = route.params?.at;
  // Each request is answered once: after that the person is free to go back or change database.
  const answered = useRef('');
  useEffect(() => {
    const request = `${wantedSet}:${wantedAt}`;
    if (!wantedSet || answered.current === request) return;
    // The card page asks for the expansion of a card, which may be in an Asian database.
    const wantedDb = (CARD_DBS.find((d) => d.id === route.params?.db)?.id ?? 'en') as CardDb;
    if (db !== wantedDb) {
      setDb(wantedDb);
      return;
    }
    const hit = sets.find((s) => s.id === wantedSet);
    if (hit) {
      answered.current = request;
      setQuery('');
      setOpenSet(hit);
      // "Back" then shows the other expansions of the same series.
      setOpenSerie(series?.find((g) => g.sets.some((x) => x.id === hit.id)) ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedSet, wantedAt, sets]);
  // A deck in Standard is not offered expansions with nothing it could take. The cards of a Prize Pack
  // are prints of the ones in the expansions, and a deck counts them as those.
  const playable = standardOnly && db === 'en' ? standard.sets : null;
  const playableSets = useMemo(() => (playable ? sets.filter((s) => playable.has(s.id)) : sets), [sets, playable]);
  const packs = useMemo(() => (standardOnly ? [] : prize), [standardOnly, prize]);
  // The series may arrive after the expansion was opened from another screen.
  // The Prize Packs come after the expansions: they reprint cards of them.
  const allSeries = useMemo(() => {
    const some = series && playable ? series.map((g) => ({ ...g, sets: g.sets.filter((s) => playable.has(s.id)) })).filter((g) => g.sets.length) : series;
    return some && packs.length ? [...some, { id: PRIZE_SERIE, name: 'Play! Pokémon Prize Pack', sets: packs }] : some;
  }, [series, packs, playable]);
  useEffect(() => {
    if (allSeries && openSet && !openSerie) setOpenSerie(allSeries.find((g) => g.sets.some((x) => x.id === openSet.id)) ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allSeries]);
  // How many cards of an expansion are owned; for a Prize Pack, its stamped prints.
  const ownedIn = (setId: string) => {
    const n = prizeNumber(setId);
    if (!n) return progress.get(setId) ?? 0;
    let count = 0;
    for (const [id, o] of idx) if (o.qty > 0 && inPrizeSeries(id, n)) count++;
    return count;
  };

  const changeDb = (next: CardDb) => {
    if (next === db) return;
    setOpenSet(null);
    setResults([]);
    setAsLang(undefined);
    setPrint(undefined);
    setDb(next);
  };
  const toInternational = () => {
    const lang = langForDb(db);
    setOpenSet(null);
    setResults([]);
    // A local name or a numbering of the Asian print finds nothing in the international database.
    const typed = query.trim().match(PRINTED_QUERY);
    if (typed) setPrint(`${typed[2]}/${typed[3]}`);
    if (!/^[\x20-\x7e]*$/.test(query) || typed) setQuery(typed?.[1].trim() ?? '');
    setDb('en');
    setAsLang(lang);
  };

  // "Back" first undoes what was typed or opened here, and only then leaves the screen.
  // One level at a time: the search or the expansion first, then the series.
  const searching = !!query || !!openSet;
  const canReset = searching || (active && !atStart && !bySet) || !!openSerie || (bySet && active);
  const reset = useCallback(() => {
    if (!searching) {
      if (openSerie && (bySet || !active)) return setOpenSerie(null);
      if (bySet && active) return setBySet(false);
      return active && !atStart ? setFilters(deckId ? builderFilters : noCardFilters) : setOpenSerie(null);
    }
    setQuery('');
    setOpenSet(null);
    if (autoLang.current) {
      autoLang.current = false;
      setAsLang(undefined);
      setPrint(undefined);
    }
  }, [searching, active, atStart, deckId, bySet, openSerie]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (trayOpen) {
          setTrayOpen(false);
          return true;
        }
        if (!canReset) return false;
        reset();
        return true;
      });
      return () => sub.remove();
    }, [trayOpen, canReset, reset]),
  );
  // Tapping the Buscar tab again while it is open goes back to the list of sets.
  useEffect(() => {
    if (picker) return;
    return (nav as unknown as { addListener: (e: string, cb: () => void) => () => void }).addListener('tabPress', () => {
      if (nav.isFocused()) reset();
    });
  }, [nav, picker, reset]);

  useEffect(() => {
    const q = query.trim();
    const my = ++seq.current;
    setAsk(null);
    setOutside([]);
    if (!q && !openSet && (!active || bySet)) {
      setResults([]);
      setError(null);
      setNarrowed(null);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        let cards: Card[] = [];
        let how: 'server' | 'client' | null = null;
        let all = 0;
        // A card asked for by its code or numbering skips the other filters, but not the format of the deck.
        let direct = false;
        if (!q && !openSet) {
          // What can be told from a line of the list is told before the cut, so the cut keeps the right cards.
          const mine = (id: string) => (pool.get(id)?.qty ?? 0) > 0;
          // Owning only a foil or stamped print of a card is enough for it to be listed.
          const minePrint = new Set([...idx].filter(([id, o]) => o.qty > 0 && id.includes('~')).map(([id]) => id.split('~')[0]));
          const briefs = (await searchByFilters(filterParams(f))).filter((b) => (!f.mega || isMega(b.name)) && (!f.ex || isEx(b.name)) && (own === 'all' || (own === 'have' ? mine(b.id) || minePrint.has(b.id) : !mine(b.id))));
          all = briefs.length;
          cards = await Promise.all((deckId ? capMineFirst(briefs, LIST_CAP, mine) : briefs.slice(0, LIST_CAP)).map((b) => cardFromBrief(b)));
          how = 'server';
          if (my === seq.current) {
            setFromJa(false);
            setIntl(false);
            setFound(null);
          }
        } else if (!q && openSet && prizeNumber(openSet.id)) {
          // A Prize Pack: its cards come from the list of the wiki, as stamped prints of the cards they reproduce.
          cards = (await prizePackCards(prizeNumber(openSet.id)!)).cards;
          how = active ? 'client' : null;
          if (my === seq.current) {
            setFromJa(false);
            setIntl(false);
            setFound(null);
          }
        } else if (!q && openSet) {
          const set = await getSet(openSet.id, db);
          let briefs = set.cards;
          if (active) {
            // The database says which cards of the set pass. If it cannot, each card is read instead.
            const ids = await filterSet(openSet.id, filterParams(f)).catch(() => null);
            if (ids?.size) briefs = briefs.filter((b) => ids.has(b.id));
            how = ids?.size ? 'server' : 'client';
          }
          cards = await Promise.all(briefs.map((b) => cardFromBrief(b, set.name, db)));
          // The notes about a search do not belong to the cards of a set.
          if (my === seq.current) {
            setFromJa(false);
            setIntl(false);
            setFound(null);
          }
        } else {
          const m = q.match(CODE_QUERY);
          const printed = q.match(PRINTED_QUERY);
          const chinese = chineseQuery(q);
          let name = q;
          let ja = false;
          let international = false;
          let missed: string | undefined;
          let everywhere: Record<string, PrintHit> | null = null;
          direct = !!chinese || !!m || !!printed;
          if (chinese) {
            // The code of a simplified Chinese set ("CSV4C 125"), from any tab.
            name = '';
            const answer = await findChinese(chinese);
            cards = answer.hits.map((h) => h.card);
            everywhere = Object.fromEntries(answer.hits.map((h) => [h.card.id, h]));
            if (my === seq.current) {
              setPrint(!cards.length || answer.hits.some((h) => h.print) ? answer.print : undefined);
              if (!cards.length && answer.print) setAsk({ print: answer.print, state: 'reading' });
              if (!cards.length && db === 'en') {
                setAsLang('ZH');
                autoLang.current = true;
              } else if (autoLang.current) {
                autoLang.current = false;
                setAsLang(undefined);
              }
            }
          } else if (m) {
            const hit = db === 'en' ? await findByCode(m[1], m[2]) : await findInSet(m[1], m[2], db);
            if (hit) cards = [hit];
          } else if (printed && !printed[1].trim()) {
            // Only the numbering, the one thing that reads the same on a card in any language:
            // every card that carries it comes up, whatever the database and the tab.
            name = '';
            const hits = await findEverywhere(printed[2], printed[3], db);
            cards = hits.map((h) => h.card);
            everywhere = Object.fromEntries(hits.map((h) => [h.card.id, h]));
            if (!hits.length || hits.some((h) => h.print)) missed = `${printed[2]}/${printed[3]}`;
            if (my === seq.current) {
              // The numbering of the last search is the only one kept; one that was found needs no keeping.
              setPrint(missed);
              if (!hits.length) {
                setAsk({ print: missed!, state: 'reading' });
                // No database has it: most likely a Chinese print, which is how the card found next goes in.
                if (db === 'en') {
                  setAsLang('ZH');
                  autoLang.current = true;
                }
              } else if (autoLang.current) {
                autoLang.current = false;
                setAsLang(undefined);
              }
            }
            missed = undefined;
          } else if (printed) {
            name = printed[1].trim();
            cards = await findByPrinted(printed[2], parseInt(printed[3], 10), db);
            // Chinese prints often keep the numbering of the Japanese set, which the database knows better.
            // From the international tab, the name search below is the better second try.
            if (!cards.length && db !== 'ja' && db !== 'en') {
              cards = await findByPrinted(printed[2], parseInt(printed[3], 10), 'ja');
              ja = cards.length > 0;
            }
            const named = db === 'en' ? cards.filter((c) => normName(c.name).includes(normName(name))) : [];
            if (named.length) cards = named;
            if (!cards.length && db !== 'en') missed = `${printed[2]}/${printed[3]}`;
          }
          if (!cards.length && name) {
            direct = false;
            // The mark that says "Standard" may be missing from a basic Energy, which is always legal:
            // Energy cards are asked for without it and checked one by one.
            const energy = f.standard && /energ/i.test(name);
            let briefs = await searchByName(name, active ? 300 : 120, db, active ? filterParams(energy ? { ...f, standard: false } : f, true) : '');
            if (active) how = energy ? 'client' : 'server';
            // Asian databases only know local names, so a name typed in English goes through the Pokédex number.
            if (!briefs.length && db !== 'en' && /^[\x20-\x7e]+$/.test(name)) briefs = await searchByEnglishName(name, db);
            cards = await Promise.all(briefs.map((b) => cardFromBrief(b, undefined, db)));
            // A name typed in the language of the screen ("Ordens do Chefe") is looked up in that language.
            if (!cards.length && db === 'en' && cardLang !== 'EN') {
              cards = await searchByLocalName(name, cardLang);
              // The search in Portuguese knows nothing of the filters: these cards are checked one by one.
              if (active) how = 'client';
            }
            // Not in the Asian database: the international prints are shown, to be marked in that language.
            if (!cards.length && db !== 'en' && !/[\u3000-\u9fff\uac00-\ud7af]/.test(name)) {
              cards = await Promise.all((await searchByName(name, 120)).map((b) => cardFromBrief(b)));
              if (!cards.length && cardLang !== 'EN') cards = await searchByLocalName(name, cardLang);
              international = cards.length > 0;
            }
          }
          if (my === seq.current) {
            setFromJa(ja);
            setIntl(international);
            setFound(everywhere);
            if (missed) setPrint(missed);
          }
        }
        if (asianStandard && !how) how = 'client';
        if (direct && standardOnly && cards.length) {
          const split = await splitStandard(cards);
          if (my !== seq.current) return;
          useStore.getState().upsertCards(split.legal);
          cards = split.legal;
          how = null;
          setOutside(split.out);
        }
        if (my !== seq.current) return;
        useStore.getState().upsertCards(cards);
        setResults(cards);
        setNarrowed(how);
        setTotal(all);
        setError(null);
      } catch (e) {
        if (my !== seq.current) return;
        setError((e as Error).message);
        setResults([]);
        setNarrowed(null);
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, openSet, db, cardLang, fKey, bySet, standardOnly, everywhere ? own : '']);

  // The details arrive in the store as they are read: the list is judged with what is known now.
  // The finishes of each card are shown too, and they are known once the card was read.
  const known = useStore((s) => s.cards);
  const { listed: judged, unread } = useMemo(() => {
    if (!narrowed) return { listed: results.map((r) => (known[r.id]?.variants ? known[r.id] : r)), unread: [] as Card[] };
    const ok: Card[] = [];
    const wait: Card[] = [];
    // What the database already narrowed is trusted until the card says otherwise. What it cannot
    // be asked for sure (attacks, Ability, retreat, weakness, HP, rarity) always waits for the card.
    const trusted = narrowed === 'server' && !readsCards(f);
    for (const r of results) {
      const c = known[r.id] ?? r;
      // The Asian databases do not have the mark of every card: one without it stays.
      const verdict = asianStandard ? (c.detailed && !c.regulationMark ? true : passes(c, { ...noCardFilters, standard: true })) : passes(c, f);
      if (verdict === true || (verdict === undefined && trusted)) ok.push(c);
      else if (verdict === undefined) wait.push(c);
    }
    return { listed: ok, unread: wait };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, known, narrowed, fKey, asianStandard]);
  // An old print of a card that is still in the format can be played: the ones the person has join the list.
  const listed = useMemo(() => {
    if (!standard.old.length || db !== 'en' || !narrowed) return judged;
    const q = fold(query.trim());
    const there = new Set(judged.map((c) => c.id));
    const rest = { ...f, standard: false };
    const old = standard.old.map((c) => known?.[c.id] ?? c).filter((c) => !there.has(c.id) && (!openSet || !!q || c.setId === openSet.id) && passes(c, rest) === true && (!q || hasText(c.name, q) || hasText(localName(c), q)));
    return old.length ? [...judged, ...old] : judged;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [judged, known, standard.old, db, narrowed, query, openSet, fKey]);
  // Each card is asked for once per list; "Tentar de novo" asks again for the ones that failed.
  const tried = useRef(new Set<string>());
  const [reading, setReading] = useState(false);
  useEffect(() => {
    const asked = tried.current;
    return () => {
      skipDetails(asked);
      tried.current = new Set();
    };
  }, [results]);
  const readNow = useCallback(() => {
    const need = unread.filter((c) => !tried.current.has(c.id));
    if (!need.length) return;
    for (const c of need) tried.current.add(c.id);
    setReading(true);
    ensureDetails(need, () => setReading(false), true);
  }, [unread]);
  useEffect(readNow, [readNow]);
  // Which finishes each card came in is in its details: the cards in sight are read once.
  const foilsAsked = useRef(new Set<string>());
  useEffect(() => {
    if (loading) return;
    const need = listed.filter((c) => !c.db && !c.origin && !c.variants && !foilsAsked.current.has(c.id));
    if (!need.length) return;
    for (const c of need) foilsAsked.current.add(c.id);
    ensureDetails(need);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, listed.map((c) => c.id).join(',')]);

  // Language a copy of this card gets: the one chosen here, or the one of the database it came from.
  const langOf = (c: Card): Lang | undefined => {
    const hit = found?.[c.origin ?? c.id];
    if (asLang || !hit) return markLang;
    // From a Chinese tab, the Japanese print with the same numbering stands for the Chinese card.
    return hit.lang === 'JP' && db.startsWith('zh') ? 'ZH' : hit.lang;
  };
  // The numbering typed for an Asian print goes with the international card that stands for it,
  // whatever the tab: it is what the stores are asked for. The last one typed wins.
  // One numbering is of one copy. After a search by the numbering it goes with the cards that stand
  // for that print. After a search by name it goes with the first card opened or marked and is not
  // kept for the next one: any card of any later search would get it. A numbering the screen no
  // longer shows is kept nowhere.
  const keepPrint = (c: Card) => {
    const hit = found?.[c.origin ?? c.id];
    if (!printShown || !print || c.db || (found && !hit?.print)) return;
    useQuotes.getState().setPrint(c.id, print);
    if (!found) setPrint(undefined);
  };
  // What Liga Pokémon calls the numbering: the international cards of that name stand for the print.
  const onLiga = async (names: string[]) => {
    const asked = ask?.print;
    const my = seq.current;
    const hits: PrintHit[] = [];
    for (const raw of names.slice(0, 3)) {
      // The store writes "Mew-VMAX" and "Magnetic M Energy"; the database, "Mew VMAX" and "Magnetic Metal Energy".
      const name = databaseEnergyName(raw.replace(/-(V|VMAX|VSTAR|GX|EX)$/, ' $1'));
      let cards = (await cardsNamed(name, 24).catch(() => [] as Card[])).filter((c) => normName(c.name) === normName(name));
      if (!cards.length) cards = (await searchByLocalName(name, 'PT').catch(() => [] as Card[])).slice(0, 12);
      for (const card of cards) {
        if (!hits.some((h) => h.card.id === card.id)) hits.push({ card, source: `Liga · ${raw}`, lang: langForDb(db) ?? 'ZH', print: asked, standsFor: raw });
      }
    }
    if (my !== seq.current) return;
    const fresh = hits.filter((h) => !results.some((r) => r.id === h.card.id));
    if (!asked || !fresh.length) return setAsk((a) => (a ? { ...a, state: 'failed' } : a));
    useStore.getState().upsertCards(fresh.map((h) => h.card));
    setResults([...results, ...fresh.map((h) => h.card)]);
    setFound({ ...(found ?? {}), ...Object.fromEntries(fresh.map((h) => [h.card.id, h])) });
    setPrint(asked);
    setAsk(null);
  };
  // As in a deck builder: a tap puts one copy in, up to four of the same name.
  // Notes stay above the deck, whose count and buttons they would cover.
  const overTray = trayHeight ? trayHeight + 12 : undefined;
  // Copies of one card taken out one tap after the other come back together.
  const taking = useRef<{ cardId: string; qty: number; at: number } | null>(null);
  const putIn = (c: Card) => {
    // Read from the store: taps can come faster than the screen is drawn.
    const now = useStore.getState().decks.find((d) => d.id === deckId);
    if (!now) return;
    if (isReady(now)) return toast('Deck pronto: volte para Em teste para mexer nas cartas.', false, overTray);
    if (!fitsCopyLimit(now, useStore.getState().cards, c)) return toast(`${localName(c)} já tem ${COPY_LIMIT} cópias no deck, o máximo pelas regras.`, false, overTray);
    tick();
    taking.current = null;
    useStore.getState().upsertCards([c]);
    useStore.getState().setDeckQty(now.id, c.id, printQty(now, c.id, printCounts) + 1);
  };
  const takeOut = (c: Card) => {
    const now = useStore.getState().decks.find((d) => d.id === deckId);
    const cur = now ? printQty(now, c.id, printCounts) : 0;
    if (!now || !cur) return;
    if (isReady(now)) return toast('Deck pronto: volte para Em teste para mexer nas cartas.', false, overTray);
    tick();
    useStore.getState().setDeckQty(now.id, c.id, cur - 1);
    const run = taking.current;
    const from = run && run.cardId === c.id && Date.now() - run.at < 4000 ? run.qty : cur;
    taking.current = { cardId: c.id, qty: from, at: Date.now() };
    if (cur === 1) toastUndo(from > 1 ? `${localName(c)} saiu do deck (${from} cópias)` : `${localName(c)} saiu do deck`, () => useStore.getState().setDeckQty(now.id, c.id, from), overTray);
  };
  const onTile = (c: Card) => {
    if (deckId && deck) {
      putIn(c);
    } else if (listId && tempFor) {
      // Chosen to hold a pocket until its own card arrives.
      if (c.id === tempFor) return toast('Esta já é a carta oficial do bolso');
      useStore.getState().upsertCards([c]);
      useStore.getState().setTemp(listId, tempFor, c.id);
      toast(`${localName(c)} fica no bolso por enquanto`);
      nav.goBack();
    } else if (listId && slot !== undefined) {
      // Chosen for one pocket of the binder: it takes that place and the search closes.
      const order = [...(useStore.getState().lists.find((l) => l.id === listId)?.order ?? [])];
      if (slot < order.length) order[slot] = c.id;
      else order.push(c.id);
      useStore.getState().upsertCards([c]);
      useStore.getState().arrangeList(listId, order);
      toast(`${localName(c)} no bolso`);
      nav.goBack();
    } else if (listId && toTrade) {
      keepPrint(c);
      useStore.getState().upsertCards([c]);
      // A copy at hand is the one offered; with none left, the card in the binder is one more in the collection.
      const free = Object.values(useStore.getState().owned).find((o) => o.cardId === c.id && o.qty > o.trade);
      const offered = (idx.get(c.id)?.trade ?? 0) + 1;
      useStore.getState().addTrade(c.id, free?.lang ?? langOf(c) ?? defaultLang, 1);
      toast(`${localName(c)}: ${offered} para troca${free ? '' : ', também na coleção'}`);
    } else if (listId) {
      const on = !states[c.id]?.lists.includes(listId);
      useStore.getState().toggleList(c.id, listId, on);
      toast(on ? `${localName(c)} adicionada` : `${localName(c)} removida`);
    } else if (quick) {
      const cur = idx.get(c.id)?.qty ?? 0;
      keepPrint(c);
      if (c.origin) useStore.getState().upsertCards([c]);
      const undo = gain(c.id, langOf(c) ?? defaultLang, 1);
      toastUndo(`${localName(c)}: ${cur + 1} na coleção${langOf(c) ? ` (${langOf(c)})` : ''}`, undo);
    } else {
      keepPrint(c);
      // The page of a finish, and the ones the arrows go on to, need the prints in the store.
      useStore.getState().upsertCards(shown.filter((x) => x.origin));
      nav.navigate('Card', { cardId: c.id, lang: langOf(c), around });
    }
  };
  const onHold = (c: Card) => {
    // Whatever a tap does here (open, count, put in a deck), holding a card opens its shortcuts, as in every list.
    if (!picker) keepPrint(c);
    cardQuickMenu(c, () => nav.navigate('Card', { cardId: c.id, lang: langOf(c), around: picker ? undefined : around }), [], langOf(c));
  };

  // Normal basic Energy counts as owned without being marked.
  const has = (c: Card) => (idx.get(c.id)?.qty ?? 0) > 0 || isBasicEnergy(c);
  // As in TCG Live, the foil and reverse foil of a card are cards of their own, beside it.
  // The stamped prints were never made in Chinese, Japanese or Korean, so marking in those shows only the finishes.
  // An open expansion leaves the Prize Pack prints out: they have expansions of their own, and the search by name or number finds them.
  const inSet = !!openSet && !query.trim();
  const finder = inSet ? undefined : prizes;
  const printsOf = (c: Card) => (['ZH', 'JP', 'KO'].includes(langOf(c) ?? '') ? withFoils([c]) : withPrints([c], finder));
  const every = useMemo(
    () => listed.flatMap(printsOf),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listed, finder, asLang, db, found],
  );
  // The stamped prints sit beside their card, but an expansion is complete without them.
  const ofSet = every.filter((c) => !c.origin || !c.stamp || isPatternStamp(c.stamp) || !!prizeNumber(openSet?.id ?? ''));
  const passed = own === 'all' ? every : every.filter((c) => (own === 'have' ? has(c) : !has(c)));
  const passedIds = passed.map((c) => c.id).join(',');
  const kept = useMemo(() => {
    const names = new Set(passed.map((c) => c.name));
    const more = grouped ? extra.filter((c) => names.has(c.name) && !passed.some((x) => x.id === c.id)) : [];
    return more.length ? [...passed, ...more] : passed;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passedIds, every, grouped, extra]);
  const shown = useMemo(() => {
    if (order === 'default') return kept;
    const by: Record<Exclude<Order, 'default'>, (a: Card, b: Card) => number> = {
      owned: (a, b) => Number(has(b)) - Number(has(a)),
      name: (a, b) => byText(localName(a), localName(b)) || numberOf(a) - numberOf(b),
      number: (a, b) => numberOf(a) - numberOf(b) || a.setId.localeCompare(b.setId),
    };
    // Array.prototype.sort is stable, so cards that tie keep the order they came in.
    return [...kept].sort(by[order]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kept, order, idx]);
  // Prints of the same card under one of them: the one picked, the one in the deck, or the one there are more copies of.
  const inDeckPrints = useMemo(() => (deck ? deckPrints(deck, printCounts) : undefined), [deck, printCounts]);
  const inDeckQty = (id: string) => inDeckPrints?.find((x) => x.cardId === id)?.qty ?? 0;
  const { cells, versionOf } = useVersions(shown, grouped, faces, inDeckPrints, idx);
  const toggleGrouped = () => {
    const s = useStore.getState();
    s.setSettings({ groupVersions: { ...s.settings.groupVersions, [groupKey]: !grouped } });
  };
  // Another print of the card: in a deck, the copies already there change with it.
  const pickVersion = (c: Card, prints: Card[]) => {
    const v = openVersion;
    if (!v) return;
    setOpenVersion(null);
    useStore.getState().upsertCards([c]);
    if (!deckId || !deck) return onTile(c);
    if (isReady(deck)) return toast('Deck pronto: volte para Em teste para mexer nas cartas.', false, overTray);
    setFaces({ ...faces, [v.key]: c.id });
    // A print the list did not have takes the place of the ones it is of.
    if (!shown.some((x) => x.id === c.id)) setExtra((now) => [...now.filter((x) => x.id !== c.id), c]);
    const before = deck.cards;
    const moved = prints.filter((x) => x.id !== c.id && inDeckQty(x.id) > 0);
    const copies = moved.reduce((n, x) => n + inDeckQty(x.id), 0);
    if (!copies) return;
    tick();
    for (const x of moved) useStore.getState().swapInDeck(deck.id, x.id, c.id, inDeckQty(x.id));
    toastUndo(`${localName(c)}: ${copies === 1 ? '1 cópia trocada' : `${copies} cópias trocadas`} para ${c.setCode} ${c.number}`, () => useStore.getState().updateDeck(deck.id, { cards: before }), overTray);
  };
  // The card page can go on to the next card of what is listed here.
  const around = cells.map((c) => c.id);
  const haveCount = ofSet.filter(has).length;
  // The cards of the list whatever their print, which is what an expansion says it has.
  const setCards = new Set(ofSet.map((c) => baseId(c.id))).size;
  const cellCount = cells.length === 1 ? '1 carta' : `${cells.length} ${inSet && !grouped && every.length > setCards ? 'versões' : 'cartas'}`;
  const browsing = !query.trim() && !openSet && (!active || bySet);
  const chosen = activeCardFilters(f);
  const dbLabel = (CARD_DBS.find((d) => d.id === db)?.label ?? '').toLowerCase();
  // The international database is where the cards in the language of the screen are, so it carries that name.
  const chipLabel = (d: (typeof CARD_DBS)[number]) => (d.id === 'en' && cardLang !== 'EN' ? `${LANG_NAMES[cardLang as Lang].replace(/\s*\(.*/, '')} · internacional` : d.label);
  const typedChinese = chineseQuery(query);
  const onlyNumber = !!print && (!!typedChinese || query.trim().replace(/[()\s]/g, '') === print);
  // What the search in every database has to say about its answer.
  const hits = found && !browsing ? results.map((c) => found[c.id]).filter(Boolean) : [];
  const byLiga = (h: PrintHit) => h.source.startsWith('Liga · ');
  const standIns = Array.from(new Set(hits.filter((h) => !byLiga(h)).map((h) => h.standsFor).filter(Boolean)));
  const ligaSays = Array.from(new Set(hits.filter(byLiga).map((h) => h.standsFor)));
  // The numbering is on the screen, with the note that the card opened next keeps it.
  const printShown = !!print && !!(markLang || standIns.length || ligaSays.length) && (!onlyNumber || results.length > 0);
  const inBases = hits.filter((h) => !byLiga(h));
  // Where each card came from is only worth a line when the answer mixes databases.
  const mixed = hits.some((h) => h.source !== 'Internacional');
  const numbered = !!found && !browsing && (typedChinese ? !!print : !!query.trim().match(PRINTED_QUERY));
  const typedPrint = typedChinese ? (print ?? '') : (query.trim().match(PRINTED_QUERY) ?? []).slice(2, 4).join('/');
  const japanese = hits.some((h) => h.lang === 'JP' && !h.print);
  const standLang = asLang ?? hits.find((h) => h.print)?.lang ?? 'ZH';

  const nameOfSerie = (g: Serie) => (g.id ? (db === 'en' ? serieName(g.id, g.name) : g.name) : 'Outras expansões');

  const searchField = (
    <Input
      icon="search"
      placeholder="Carta, expansão ou código"
      value={query}
      onChangeText={setQuery}
      autoCorrect={false}
      autoCapitalize="none"
      returnKeyType="search"
    />
  );
  const filterButton = (
    <FilterButton count={chosen.length} label={active ? `Filtros (${chosen.length})` : 'Filtros'} onPress={() => setShowFilters(true)} />
  );
  // Every database stays in sight: a row that scrolled sideways hid the way back to the first one.
  const bases = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {CARD_DBS.map((d) => (
        <Chip key={d.id} label={chipLabel(d)} active={db === d.id} onPress={() => changeDb(d.id)} />
      ))}
    </View>
  );
  // With cards on the screen the databases take one chip, and the choice opens from it.
  const baseChip = (
    <Chip
      compact
      label={chipLabel(CARD_DBS.find((d) => d.id === db) ?? CARD_DBS[0])}
      accessibilityLabel="Escolher a base de cartas"
      onPress={() => menu('Base de cartas', CARD_DBS.map((d) => ({ text: d.id === db ? `✓ ${chipLabel(d)}` : chipLabel(d), onPress: () => changeDb(d.id) })))}
    />
  );
  const orderChip = (
    <Chip
      compact
      label={`Ordem: ${order === 'owned' ? TERMS.have : ORDERS.find(([k]) => k === order)?.[1]}`}
      accessibilityLabel="Ordenar as cartas"
      onPress={() =>
        menu(
          'Ordenar as cartas',
          ORDERS.map(([k, text]) => ({ text: k === order ? `✓ ${text}` : text, onPress: () => setOrder(k) })),
          inSet ? 'Padrão é a ordem da expansão.' : 'Padrão é a ordem em que a base responde.',
        )
      }
    />
  );
  const groupChip = (
    <Chip
      compact
      label={grouped ? 'Agrupadas' : 'Soltas'}
      active={grouped}
      accessibilityLabel={grouped ? 'Mostrar cada versão solta' : 'Agrupar as versões da mesma carta'}
      onPress={toggleGrouped}
    />
  );
  const versionsSheet = openVersion ? (
    <VersionsSheet
      version={openVersion}
      printsOf={printsOf}
      hint={deckId ? 'Toque na que você quer usar. As cópias já no deck trocam junto.' : quick ? 'Toque soma 1 na coleção.' : listId ? 'Toque na que você quer.' : 'Toque abre a carta.'}
      owned={(c) => idx.get(c.id)?.qty ?? 0}
      inDeck={deckId ? (c) => inDeckQty(c.id) : undefined}
      onPick={pickVersion}
      onClose={() => setOpenVersion(null)}
    />
  ) : null;
  const heading = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <H2>{series && !openSerie ? 'Séries' : 'Expansões'}</H2>
      {series && !openSerie ? <ViewToggle layout={seriesLayout} onToggle={toggleSeries} /> : <ViewToggle layout={setsLayout} onToggle={toggleSets} />}
    </View>
  );
  // One field for everything: the expansions the text is about come over the cards it finds.
  const setNameOf = (set: SetBrief) => (db === 'en' ? setName(set.id, set.name) : set.name);
  const setHits = matchSets(query, [...playableSets, ...packs], setNameOf, allSeries ?? [], nameOfSerie);
  const openHit = (set: SetBrief) => {
    Keyboard.dismiss();
    setQuery('');
    setOpenSet(set);
    setOpenSerie(allSeries?.find((g) => g.sets.some((x) => x.id === set.id)) ?? null);
  };
  // What the search has to say about its answer.
  const notes = (
    <>
      {setHits.length ? <SetHits sets={setHits} nameOf={setNameOf} ownedIn={ownedIn} onOpen={openHit} /> : null}
      {fromJa && !browsing && results.length ? (
        <Muted style={{ fontSize: 12 }}>Esta numeração não está na base chinesa. Abaixo está a impressão japonesa com a mesma numeração; ela entra na coleção como {markLang ?? 'JP'}.</Muted>
      ) : null}
      {hits.length ? (
        <View style={{ gap: 6 }}>
          <Muted style={{ fontSize: 12 }}>
            {[
              !inBases.length || typedChinese ? '' : inBases.some((h) => h.source !== 'Internacional') ? 'Cartas com essa numeração em todas as bases. A mesma carta em vários idiomas aparece uma vez só.' : 'Só a base internacional tem essa numeração. A carta é a mesma em português, inglês, espanhol e nos outros idiomas dela.',
              standIns.length ? `A base não tem a figura de ${standIns.join(' nem de ')}, então aparece a versão internacional: ao marcar, ela entra como ${standLang} com a numeração guardada.` : '',
              ligaSays.length ? `Na Liga Pokémon, essa numeração é de ${ligaSays.join(' ou ')}. Abaixo estão as versões internacionais: toque na que tem a mesma figura, e ela entra como ${standLang} com a numeração guardada.` : '',
            ]
              .filter(Boolean)
              .join(' ')}
          </Muted>
          {japanese && !asLang && !db.startsWith('zh') ? (
            <View style={{ flexDirection: 'row' }}>
              <Chip label="A minha é chinesa: marcar como ZH" onPress={() => setAsLang('ZH')} />
            </View>
          ) : null}
        </View>
      ) : null}
      {intl && !browsing && results.length ? (
        <Muted style={{ fontSize: 12 }}>
          Não está na base em {dbLabel}. Estas são as versões internacionais: a que você marcar entra como {markLang}.
        </Muted>
      ) : null}
      {printShown ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Chip label={`Numeração ${print}  ✕`} color="yellow" active onPress={() => setPrint(undefined)} />
          <Muted style={{ fontSize: 12, flex: 1 }}>{browsing ? 'Agora digite o nome da carta, em português ou inglês.' : 'Fica guardada na carta que você abrir, para a Liga achar essa impressão.'}</Muted>
        </View>
      ) : null}
      {asLang ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Chip label={`Marcando como ${asLang}  ✕`} color="yellow" active onPress={() => setAsLang(undefined)} />
          <Muted style={{ fontSize: 12, flex: 1 }}>O que você marcar entra como {LANG_NAMES[asLang]}.</Muted>
        </View>
      ) : null}
    </>
  );
  // Cards still being read, and a list too long to be shown whole.
  const status = (
    <>
      {unread.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {reading ? <ActivityIndicator size="small" color={p.link} /> : null}
          <Muted style={{ fontSize: 12, flex: 1 }}>
            {reading
              ? `Lendo as cartas: ${unread.length === 1 ? 'falta 1' : `faltam ${unread.length}`}. As que passam nos filtros vão aparecendo.`
              : `Não foi possível ler ${unread.length === 1 ? '1 carta' : `${unread.length} cartas`}, então ${unread.length === 1 ? 'ela ficou' : 'elas ficaram'} de fora.`}
          </Muted>
          {!reading ? (
            <Chip
              compact
              label="Tentar de novo"
              onPress={() => {
                tried.current = new Set();
                readNow();
              }}
            />
          ) : null}
        </View>
      ) : null}
      {everywhere && !loading && total > results.length ? (
        <Muted style={{ fontSize: 12 }}>
          {readsCards(f)
            ? `Filtro aplicado nas ${results.length} mais novas de ${total}. Escolha também tipo, estágio ou Standard, ou digite um nome.`
            : `As ${results.length} mais novas de ${total}. Para ver outras, filtre mais ou digite um nome.`}
        </Muted>
      ) : null}
    </>
  );

  // Building a deck, the top is only what narrows the search: the rest of the screen is for the cards
  // that can go in and for the deck itself.
  const kind = kindOf(filters);
  const countText = loading ? 'Buscando…' : cellCount;
  const setTitle = openSet && !query.trim() ? (db === 'en' ? setName(openSet.id, openSet.name) : openSet.name) : browsing && openSerie ? nameOfSerie(openSerie) : '';
  const extras = chosen.filter((c) => (trayOpen ? c.key !== 'std' : !(c.key === 'std' || c.key.startsWith('t:') || (kind && /^(c|tr|e):/.test(c.key)))));
  const kindRow = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
      <Chip compact icon={MARKS.have} label={TERMS.have} color="green" active={own === 'have'} onPress={() => setOwn(own === 'have' ? 'all' : 'have')} />
      <Chip compact label="Standard" active={filters.standard} onPress={() => setFilters({ ...filters, standard: !filters.standard })} />
      {KINDS.map((k) => (
        <Chip key={k.key} compact label={k.label} accessibilityLabel={`Só ${k.label}`} active={kind === k.key} onPress={() => narrow(toggleKind(filters, k.key))} />
      ))}
    </ScrollView>
  );
  const builderPinned = (
    <View style={{ gap: 10, paddingHorizontal: 20, paddingTop: insets.top + 10, paddingBottom: 10 }}>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginLeft: -10 }}>
        <IconButton icon="back" label="Voltar" onPress={() => (canReset ? reset() : nav.goBack())} />
        <View style={{ flex: 1 }}>{searchField}</View>
        {db === 'en' ? filterButton : null}
      </View>
      {db === 'en' && !trayOpen ? kindRow : null}
    </View>
  );
  const builderScrolled = (
    <View style={{ gap: 10, paddingBottom: 10 }}>
      {db === 'en' && !trayOpen ? <TypeBar active={filters.types} onToggle={(t) => narrow(toggleType(filters, t))} /> : null}
      {(extras.length || own === 'missing') && !browsing ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {own === 'missing' ? <Chip compact label="Faltando  ✕" accessibilityLabel="Remover o filtro Faltando" onPress={() => setOwn('all')} /> : null}
          {extras.map((c) => (
            <Chip key={c.key} compact label={`${c.label}  ✕`} dot={c.dot} accessibilityLabel={`Remover o filtro ${c.label}`} onPress={() => setFilters(c.without)} />
          ))}
        </View>
      ) : null}
      {(browsing || db !== 'en') && !inSet ? bases : null}
      {setTitle ? <H2>{setTitle}</H2> : null}
      {notes}
      {browsing ? (
        <>
          {openSerie ? null : heading}
          {/* The way back from the expansions to every card of the format. */}
          {db === 'en' ? (
            <View style={{ flexDirection: 'row' }}>
              <Chip compact label="Ver todas as cartas do Standard" onPress={() => narrow(builderFilters)} />
            </View>
          ) : null}
        </>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
          <Muted>{countText}</Muted>
          {everywhere ? (
            <Chip
              compact
              label="Por expansão"
              accessibilityLabel="Procurar por expansão"
              onPress={() => {
                setTrayOpen(false);
                setBySet(true);
              }}
            />
          ) : null}
          {shown.length > 1 ? groupChip : null}
          {shown.length > 1 ? orderChip : null}
          </ScrollView>
          <ViewOptions layout={cardLayout} onLayout={setCardLayout} />
        </View>
      )}
      {browsing ? null : status}
    </View>
  );

  const titleText = openSet && !query.trim() ? (db === 'en' ? setName(openSet.id, openSet.name) : openSet.name) : browsing && openSerie ? nameOfSerie(openSerie) : deckId ? 'Adicionar ao deck' : listId ? (tempFor ? 'Carta temporária' : slot !== undefined ? 'Carta para o bolso' : toTrade ? 'Adicionar para troca' : 'Adicionar ao fichário') : 'Buscar';
  const hintText = picker ? (tempFor ? 'Toque na carta que fica no bolso até a oficial chegar.' : slot !== undefined ? 'Toque na carta que vai ocupar o bolso.' : deckId ? 'Toque adiciona 1 ao deck. Segure para os atalhos.' : toTrade ? 'Toque adiciona 1 cópia para troca. Segure para os atalhos.' : 'Toque para adicionar. Segure para os atalhos.') : quick && !browsing ? 'Toque soma 1 na coleção. Segure para os atalhos.' : browsing && series && !openSerie ? 'Toque numa série para ver as expansões dela.' : browsing ? 'Toque numa expansão para abrir. Segure para mais opções.' : 'Toque abre a carta. Segure para os atalhos.';
  // Only the search and one row of tools stay on the screen. All the rest goes up with the list,
  // so that scrolling leaves the space to the cards.
  const classicPinned = (
    <View style={{ gap: 10, paddingHorizontal: 20, paddingTop: insets.top + 12, paddingBottom: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginLeft: picker || canReset ? -10 : 0 }}>
        {picker || canReset ? <IconButton icon="back" label="Voltar" onPress={() => (canReset ? reset() : nav.goBack())} /> : null}
        <View style={{ flex: 1 }}>{searchField}</View>
        {db === 'en' ? filterButton : null}
      </View>
      {!browsing ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1, marginLeft: -20 }} contentContainerStyle={{ gap: 8, paddingLeft: 20, alignItems: 'center' }}>
            {/* What is switched on comes first: a tap takes one filter away, or all of them. */}
            <ActiveFilterChips items={chosen.map((c) => ({ key: c.key, label: c.label, dot: c.dot, onRemove: () => setFilters(c.without) }))} onClear={() => setFilters(noCardFilters)} />
            {!picker ? <Chip compact label={quick ? '✓ Marcando rápido' : 'Marcar rápido'} color="yellow" active={quick} onPress={() => setQuick(!quick)} /> : null}
            <Chip compact icon={MARKS.have} label={TERMS.have} color="green" active={own === 'have'} onPress={() => setOwn(own === 'have' ? 'all' : 'have')} />
            <Chip compact label={TERMS.missing} color="pink" active={own === 'missing'} onPress={() => setOwn(own === 'missing' ? 'all' : 'missing')} />
            {shown.length > 1 ? orderChip : null}
            {shown.length > 1 ? groupChip : null}
            {inSet ? null : baseChip}
          </ScrollView>
          <ViewOptions layout={cardLayout} onLayout={setCardLayout} />
        </View>
      ) : null}
    </View>
  );
  const classicScrolled = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      {(browsing ? !!openSerie : inSet) || picker ? (
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Title>{titleText}</Title>
            </View>
            {browsing ? null : <Muted>{countText}</Muted>}
          </View>
          <Muted>{hintText}</Muted>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Muted style={{ flex: 1 }}>{hintText}</Muted>
          {browsing ? null : <Muted>{countText}</Muted>}
        </View>
      )}
      {inSet && !loading && ofSet.length ? (
        <View style={{ gap: 2 }}>
          <ProgressBar value={haveCount} total={ofSet.length} what={ofSet.length > setCards ? 'versões' : undefined} />
          {every.length > setCards ? (
            <Muted style={{ fontSize: 12 }}>
              {[
                count(setCards, 'carta', 'cartas'),
                ofSet.length > setCards ? `${ofSet.length} versões com foil e reverse` : '',
                every.length > ofSet.length ? `${every.length - ofSet.length} com selo, fora desta conta` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </Muted>
          ) : null}
        </View>
      ) : null}
      {db === 'en' ? (
        // Before anything is asked for, the types are places to walk into; after that, one row of buttons.
        browsing && !picker && !openSerie ? <TypeScenes onPick={(t) => setFilters({ ...filters, types: [t] })} /> : <TypeBar active={filters.types} onToggle={(t) => setFilters({ ...filters, types: filters.types.includes(t) ? filters.types.filter((x) => x !== t) : [...filters.types, t] })} />
      ) : null}
      {browsing ? (
        <>
          {bases}
          <Muted style={{ fontSize: 12 }}>
            {db !== 'en' ? 'Busque pelo nome em inglês, no idioma da carta ou pelo código (SV9 001). ' : ''}A numeração do canto da carta (121/103) acha a carta em qualquer idioma, em todas as bases.
          </Muted>
        </>
      ) : null}
      {notes}
      {browsing ? heading : status}
    </View>
  );

  const building = !!(deckId && deck);
  const pinned = building ? builderPinned : classicPinned;
  const scrolled = building ? builderScrolled : classicScrolled;

  // One list is on the screen at a time (series, expansions or cards): the button serves whichever it is.
  const listRef = useRef<FlatList<any>>(null);
  const gridRef = useRef<CardGridRef<Card>>(null);
  const top = useScrollTop();
  const resetTop = top.reset;
  useEffect(resetTop, [resetTop, browsing, openSerie, openSet]);
  const topButton = <ScrollTopButton visible={top.far} bottom={16 + (deckId && deck ? trayHeight : 0)} onPress={() => { listRef.current?.scrollToOffset({ offset: 0, animated: true }); gridRef.current?.scrollToOffset({ offset: 0, animated: true }); }} />;
  // The deck being built stays in sight under the search, as in a deck builder.
  const allCards = useStore((s) => (deckId ? s.cards : null));
  const usage = useDeckUsage().get(deckId ?? '');
  const tray =
    deckId && deck ? (
      <View onLayout={(e) => setTrayHeight(e.nativeEvent.layout.height)}>
        <DeckTray
          deck={deck}
          cards={allCards ?? {}}
          color={deck.color || DEFAULT_COVER}
          usage={usage}
          open={trayOpen}
          onToggle={setTrayOpen}
          onAdd={putIn}
          onRemove={takeOut}
          onOpen={(c) => nav.navigate('Card', { cardId: c.id })}
          onDone={() => nav.goBack()}
        />
      </View>
    ) : null;

  const filterSheet = (
    <CardFilterSheet
      visible={showFilters}
      onClose={() => setShowFilters(false)}
      filters={filters}
      onChange={narrow}
      own={own}
      onOwn={setOwn}
      ownHint={browsing ? 'Vale para a lista de cartas que estiver aberta: uma expansão, uma busca ou os filtros acima.' : undefined}
    />
  );

  const held = useMemo(() => new Map([...inUse].filter(([, n]) => n.ready).map(([id, n]) => [id, { ready: n.ready, test: 0 }])), [inUse]);
  const pressCard = useStable(onTile);
  const holdCard = useStable(onHold);
  const cellData = useMemo(() => ({ idx, states, deck, inUse, found, mixed, inSet, versionOf }), [idx, states, deck, inUse, found, mixed, inSet, versionOf]);
  // The search field lives outside the lists: swapping the list must not remount it, or the keyboard closes.
  const pad = { paddingHorizontal: 20, paddingBottom: 40 };

  if (browsing && allSeries && !openSerie) {
    return (
      <Screen>
        {pinned}
        {filterSheet}
        <FlatList
          key={`series-${seriesLayout}`}
          style={{ flex: 1 }}
          contentContainerStyle={pad}
          ListHeaderComponent={scrolled}
          data={allSeries}
          numColumns={seriesLayout === 'grid' ? 2 : 1}
          columnWrapperStyle={seriesLayout === 'grid' ? { gap: 12 } : undefined}
          keyExtractor={(g) => g.id || 'rest'}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          renderItem={({ item }) => (
            <SerieTile width={seriesLayout === 'grid' ? setW : undefined} serie={item} name={item.id === PRIZE_SERIE ? item.name : nameOfSerie(item)} started={item.sets.filter((x) => ownedIn(x.id) > 0).length} onPress={() => setOpenSerie(item)} />
          )}
        />
        {tray}
      </Screen>
    );
  }

  if (browsing) {
    return (
      <Screen>
        {pinned}
        {filterSheet}
        <FlatList
          key={`sets-${setsLayout}`}
          ref={listRef}
          onScroll={top.onScroll}
          scrollEventThrottle={top.scrollEventThrottle}
          style={{ flex: 1 }}
          contentContainerStyle={pad}
          ListHeaderComponent={scrolled}
          data={openSerie ? (allSeries?.find((g) => g.id === openSerie.id) ?? openSerie).sets : [...playableSets, ...packs]}
          numColumns={setsLayout === 'grid' ? 2 : 1}
          columnWrapperStyle={setsLayout === 'grid' ? { gap: 12 } : undefined}
          keyExtractor={(s) => s.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          ListEmptyComponent={<ActivityIndicator color={p.link} />}
          renderItem={({ item }) => (
            <SetTile
              set={item}
              db={db}
              owned={ownedIn(item.id)}
              width={setsLayout === 'grid' ? setW : rowW}
              row={setsLayout !== 'grid'}
              onPress={() => setOpenSet(item)}
              onLongPress={
                picker || db !== 'en' || prizeNumber(item.id)
                  ? undefined
                  : () =>
                      setMenu(item, nav, {
                        open: () => setOpenSet(item),
                        quick: () => {
                          setOpenSet(item);
                          setQuick(true);
                        },
                      })
              }
            />
          )}
        />
        {topButton}
        {tray}
      </Screen>
    );
  }

  return (
    <Screen>
      {pinned}
      {filterSheet}
      {versionsSheet}
      {ask?.state === 'reading' ? <LigaNames print={ask.print} onDone={onLiga} /> : null}
      <CardGrid
        key={asList ? 'results-list' : `results-${columns}`}
        listRef={gridRef}
        onScroll={top.onScroll}
        scrollEventThrottle={top.scrollEventThrottle}
        style={{ flex: 1 }}
        contentContainerStyle={pad}
        ListHeaderComponent={scrolled}
        data={cells}
        // Cards that join the list above must not push it down: a new list opens at its top.
        maintainVisibleContentPosition={{ disabled: true }}
        columns={asList ? 1 : columns}
        gap={asList ? 8 : gap}
        // What a cell shows also comes from the collection, the deck and the binder being filled.
        extraData={cellData}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListEmptyComponent={
          loading ? (
            <SkeletonGrid width={w} columns={columns} gap={gap} />
          ) : error ? (
            <Empty icon="alert" title="Sem conexão com a base de cartas" text={error} />
          ) : unread.length && reading ? (
            <ActivityIndicator color={p.link} style={{ marginTop: 24 }} />
          ) : outside.length ? (
            <Empty
              icon="search"
              title="Fora do Standard"
              text={`${localName(outside[0])} (${outside[0].setCode} ${outside[0].number}) não vale na rotação atual e não tem reimpressão que valha.`}
            >
              <Button small variant="secondary" label="Mostrar mesmo assim" onPress={() => setFilters({ ...filters, standard: false })} />
            </Empty>
          ) : standardOnly && narrowed && !setHits.length && !inSet && own === 'all' && (asianStandard || atStart) ? (
            <Empty icon="search" title="Nenhuma carta válida no Standard" text="Nenhuma carta com esse nome vale na rotação atual.">
              <Button small variant="secondary" label="Procurar fora do Standard" onPress={() => setFilters({ ...filters, standard: false })} />
            </Empty>
          ) : narrowed && !setHits.length ? (
            <Empty icon="search" title="Nada com esses filtros" text={own !== 'all' ? `Nenhuma carta que você ${own === 'have' ? 'tem' : 'não tem'} passa nos filtros escolhidos${inSet ? ' nesta expansão' : ''}.` : `Nenhuma carta passa nos filtros escolhidos${inSet ? ' nesta expansão' : query.trim() ? ' com esse nome' : ''}.`}>
              <Button
                small
                variant="secondary"
                label="Limpar os filtros"
                onPress={() => {
                  setFilters(deckId ? builderFilters : noCardFilters);
                  setOwn('all');
                }}
              />
            </Empty>
          ) : onlyNumber || (inSet && db !== 'en') ? (
            <Empty
              icon="search"
              title={inSet ? 'Expansão sem cartas na base' : `Não achei a ${print}`}
              text={
                inSet
                  ? `A base em ${dbLabel} conhece esta expansão, mas ainda não tem as cartas dela. Digite o nome da carta, em português ou inglês: aparecem as versões internacionais, e a que você marcar entra como ${langForDb(db)}.`
                  : ask?.state === 'reading'
                    ? 'Nenhuma base tem essa numeração. Perguntando à Liga Pokémon de qual carta ela é…'
                    : `Nenhuma base tem essa numeração, nem a internacional, nem a japonesa, nem as chinesas${ask ? ', e não foi possível ler a resposta da Liga' : ''}. Digite o nome da carta, em português ou inglês: aparecem as versões internacionais, e a que você marcar entra como ${markLang ?? 'ZH'}, com a numeração ${print} guardada para a Liga.`
              }
            >
              {ask?.state === 'reading' ? <ActivityIndicator color={p.link} /> : null}
              <Button small label="Digitar o nome da carta" icon="search" onPress={() => (inSet ? reset() : setQuery(''))} />
              {!inSet && print && ask?.state !== 'reading' ? <Button small variant="secondary" icon="link" label={`Ver a ${print} na Liga`} onPress={() => Linking.openURL(ligaPrintSearch(print))} /> : null}
              {ask?.state === 'failed' && lastLigaText ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Copiar o que a Liga mostrou"
                  hitSlop={8}
                  onPress={async () => {
                    await Clipboard.setStringAsync(`${ligaPrintSearch(ask.print)}\n${lastLigaText}`);
                    toast('Texto da página copiado. Cole na conversa para ajustar a leitura.', true);
                  }}
                >
                  <Body style={{ fontSize: 12, fontWeight: '600', color: p.link }}>Copiar o que a Liga mostrou</Body>
                </Pressable>
              ) : null}
            </Empty>
          ) : db !== 'en' ? (
            <Empty icon="search" title="Nada encontrado" text={`Não achei na base em ${dbLabel} nem na internacional. Tente o nome da carta em inglês ou em português.`} />
          ) : (
            <Empty icon="search" title={setHits.length ? 'Nenhuma carta com esse nome' : 'Nada encontrado'} text={setHits.length ? 'A expansão que você digitou está aqui em cima.' : "Tente o nome em inglês, o código da coleção (MEG 131) ou a numeração impressa (068/217). Carta chinesa também sai pelo código dela (CSV4C 125)."} />
          )
        }
        ListFooterComponent={
          numbered && !picker && !loading && shown.length && !ligaSays.length ? (
            // The card may be a print no database has, under a numbering another card also carries.
            <View style={{ alignItems: 'center', gap: 8, paddingTop: 24 }}>
              {ask?.state === 'reading' ? (
                <>
                  <ActivityIndicator color={p.link} />
                  <Muted style={{ textAlign: 'center' }}>Perguntando à Liga Pokémon…</Muted>
                </>
              ) : ask?.state === 'failed' ? (
                <>
                  <Muted style={{ textAlign: 'center' }}>A Liga não mostrou outra carta com essa numeração.</Muted>
                  <Button small variant="secondary" icon="link" label={`Ver a ${typedPrint} na Liga`} onPress={() => Linking.openURL(ligaPrintSearch(typedPrint))} />
                </>
              ) : (
                <>
                  <Muted style={{ textAlign: 'center' }}>Não é nenhuma dessas?</Muted>
                  <Button small variant="secondary" icon="search" label="Perguntar à Liga Pokémon" onPress={() => setAsk({ print: typedPrint, state: 'reading' })} />
                </>
              )}
            </View>
          ) : db !== 'en' && !intl && !found && !picker && !loading && shown.length ? (
            <View style={{ alignItems: 'center', gap: 8, paddingTop: 24 }}>
              <Muted style={{ textAlign: 'center' }}>Não achou a sua? A base em {dbLabel} é incompleta.</Muted>
              <Button small variant="secondary" label={`Marcar a versão internacional como ${langForDb(db)}`} icon="globe" onPress={toInternational} />
            </View>
          ) : undefined
        }
        renderCell={(item) => {
          const prints = versionOf.get(item.id)?.prints ?? [];
          // A card that stands for its prints counts the copies of all of them.
          const inDeck = prints.length ? prints.reduce((n, c) => n + inDeckQty(c.id), 0) : inDeckQty(item.id);
          // Building a deck, the count over the card is of the print a tap puts in.
          const have = prints.length > 1 && !deckId ? prints.reduce((n, c) => n + (idx.get(c.id)?.qty ?? 0), 0) : idx.get(item.id)?.qty;
          const inList = listId ? states[item.id]?.lists.includes(listId) : false;
          return (
            <View style={asList ? { width: '100%' } : undefined}>
              {asList ? (
                <CardRow card={item} owned={have} dim={inSet && !has(item) && !have} trade={idx.get(item.id)?.trade} want={states[item.id]?.want} coming={states[item.id]?.coming} inUse={deckId ? held.get(baseId(item.id)) : inUse.get(item.id)} note={mixed ? found?.[item.id]?.source : undefined} onPressCard={pressCard} onHoldCard={holdCard} />
              ) : (
              <CardCell
                card={item}
                width={w}
                owned={have}
                // Inside an expansion, missing cards are faded so the owned ones stand out.
                dim={inSet && !has(item) && !have}
                trade={idx.get(item.id)?.trade}
                want={states[item.id]?.want}
                coming={states[item.id]?.coming}
                cornerTaken={!!(inDeck && deckId)}
                // Building a deck, what matters is what a ready deck already holds.
                inUse={deckId ? held.get(baseId(item.id)) : inUse.get(item.id)}
                onPressCard={pressCard}
                onHoldCard={holdCard}
                note={mixed ? found?.[item.id]?.source : undefined}
              />
              )}
              {prints.length > 1 ? <VersionsButton name={localName(item)} count={prints.length} width={w} onPress={() => setOpenVersion(versionOf.get(item.id)!)} /> : null}
              {inDeck && deckId ? (
                // How many copies the deck has, on a button that takes one out.
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remover 1 ${localName(item)} do deck`}
                  hitSlop={6}
                  onPress={() => takeOut(inDeckQty(item.id) ? item : prints.find((c) => inDeckQty(c.id)) ?? item)}
                  style={({ pressed }) => ({ position: 'absolute', left: 4, top: 4, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: p.accent, borderRadius: 999, paddingHorizontal: 9, height: 28, opacity: pressed ? 0.75 : 1 })}
                >
                  <Body style={{ fontSize: 16, lineHeight: 18, fontWeight: '800', color: p.onAccent }}>−</Body>
                  <Body style={{ fontSize: 13, fontWeight: '800', color: p.onAccent }}>{inDeck}</Body>
                </Pressable>
              ) : inList ? (
                <View style={{ position: 'absolute', left: 4, top: 4, backgroundColor: p.accent, borderRadius: 999, paddingHorizontal: 8, height: 22, justifyContent: 'center' }}>
                  <Body style={{ fontSize: 12, fontWeight: '700', color: p.onAccent }}>✓</Body>
                </View>
              ) : null}
            </View>
          );
        }}
      />
      {topButton}
      {tray}
    </Screen>
  );
}
