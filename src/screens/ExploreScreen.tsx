import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CARD_DBS,
  cardFromBrief,
  findByCode,
  findByPrinted,
  findInSet,
  getSet,
  langForDb,
  listSets,
  normName,
  searchByEnglishName,
  searchByLocalName,
  searchByName,
  type CardDb,
  type SetBrief,
} from '../api/tcgdex';
import { useQuotes } from '../api/quotes';
import { findEverywhere, type PrintHit } from '../api/printed';
import { cardQuickMenu, setMenu } from '../components/quickMenu';
import { SetTile } from '../components/SetTile';
import { Body, Button, CardTile, Chip, Empty, H2, IconButton, Input, Muted, ProgressBar, Screen, Title, toast } from '../components/ui';
import { useGridWidth, useOwnedIndex, useSetProgress } from '../hooks';
import type { RootStackParamList } from '../navigation';
import { localName, useCardLang, useLocalSetNames } from '../local';
import { useStore } from '../store';
import { HEADING, usePalette } from '../theme';
import { LANG_NAMES, type Card, type Lang } from '../types';

const CODE_QUERY = /^([a-z0-9]{2,7}(?:-[a-z]{2})?)[\s-]+([a-z]{0,4}\d+[a-z]?)$/i;
// What is printed in the corner of the card, with or without the name before it: "121/103", "Ditto (121/103)".
const PRINTED_QUERY = /^(.*?)\s*\(?\s*(\d{1,3})\s*\/\s*(\d{2,3})\s*\)?$/;

/** Search every card (owned or not). Also works as a picker for a deck or a collection. */
export function ExploreScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'Search'>>();
  const deckId = route.params?.deckId;
  const listId = route.params?.listId;
  const slot = route.params?.slot;
  const picker = !!deckId || !!listId;
  const [query, setQuery] = useState(route.params?.initial ?? '');
  const [results, setResults] = useState<Card[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sets, setSets] = useState<SetBrief[]>([]);
  const [openSet, setOpenSet] = useState<SetBrief | null>(null);
  const [own, setOwn] = useState<'all' | 'have' | 'missing'>('all');
  // Quick marking: a tap adds one copy, so a whole expansion can be checked off without opening each card.
  const [quick, setQuick] = useState(false);
  const defaultLang = useStore((s) => s.settings.defaultLang);
  const progress = useSetProgress();
  const setW = useGridWidth(2);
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
  const markLang = asLang ?? langForDb(db);
  const idx = useOwnedIndex();
  const states = useStore((s) => s.states);
  const deck = useStore((s) => s.decks.find((d) => d.id === deckId));
  const w = useGridWidth(3);
  const seq = useRef(0);

  useEffect(() => {
    let alive = true;
    setSets([]);
    listSets(db)
      .then((s) => alive && setSets([...s].reverse()))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [db]);

  // Opening an expansion from another screen (home progress list).
  const wantedSet = route.params?.setId;
  const wantedAt = route.params?.at;
  useEffect(() => {
    if (!wantedSet) return;
    if (db !== 'en') {
      setDb('en');
      return;
    }
    const hit = sets.find((s) => s.id === wantedSet);
    if (hit) {
      setQuery('');
      setOpenSet(hit);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedSet, wantedAt, sets]);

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
  const canReset = !!query || !!openSet;
  const reset = useCallback(() => {
    setQuery('');
    setOpenSet(null);
  }, []);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!canReset) return false;
        reset();
        return true;
      });
      return () => sub.remove();
    }, [canReset, reset]),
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
    if (!q && !openSet) {
      setResults([]);
      setError(null);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        let cards: Card[] = [];
        if (!q && openSet) {
          const set = await getSet(openSet.id, db);
          cards = await Promise.all(set.cards.map((b) => cardFromBrief(b, set.name, db)));
          // The notes about a search do not belong to the cards of a set.
          if (my === seq.current) {
            setFromJa(false);
            setIntl(false);
            setFound(null);
          }
        } else {
          const m = q.match(CODE_QUERY);
          const printed = q.match(PRINTED_QUERY);
          let name = q;
          let ja = false;
          let international = false;
          let missed: string | undefined;
          let everywhere: Record<string, PrintHit> | null = null;
          if (m) {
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
            let briefs = await searchByName(name, 120, db);
            // Asian databases only know local names, so a name typed in English goes through the Pokédex number.
            if (!briefs.length && db !== 'en' && /^[\x20-\x7e]+$/.test(name)) briefs = await searchByEnglishName(name, db);
            cards = await Promise.all(briefs.map((b) => cardFromBrief(b, undefined, db)));
            // A name typed in the language of the screen ("Ordens do Chefe") is looked up in that language.
            if (!cards.length && db === 'en' && cardLang !== 'EN') cards = await searchByLocalName(name, cardLang);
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
        if (my !== seq.current) return;
        useStore.getState().upsertCards(cards);
        setResults(cards);
        setError(null);
      } catch (e) {
        if (my !== seq.current) return;
        setError((e as Error).message);
        setResults([]);
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [query, openSet, db, cardLang]);

  // Language a copy of this card gets: the one chosen here, or the one of the database it came from.
  const langOf = (c: Card): Lang | undefined => {
    const hit = found?.[c.id];
    if (asLang || !hit) return markLang;
    // From a Chinese tab, the Japanese print with the same numbering stands for the Chinese card.
    return hit.lang === 'JP' && db.startsWith('zh') ? 'ZH' : hit.lang;
  };
  // The numbering typed for an Asian print goes with the international card that stands for it.
  const keepPrint = (c: Card) => {
    const hit = found?.[c.id];
    if (print && langOf(c) && !c.db && (!found || hit?.print) && !useQuotes.getState().prints[c.id]) useQuotes.getState().setPrint(c.id, print);
  };
  const onTile = (c: Card) => {
    if (deckId && deck) {
      const cur = deck.cards.find((x) => x.cardId === c.id)?.qty ?? 0;
      useStore.getState().setDeckQty(deckId, c.id, cur + 1);
      toast(`${localName(c)}: ${cur + 1} no deck`);
    } else if (listId && slot !== undefined) {
      // Chosen for one pocket of the binder: it takes that place and the search closes.
      const order = [...(useStore.getState().lists.find((l) => l.id === listId)?.order ?? [])];
      if (slot < order.length) order[slot] = c.id;
      else order.push(c.id);
      useStore.getState().upsertCards([c]);
      useStore.getState().arrangeList(listId, order);
      toast(`${localName(c)} no bolso`);
      nav.goBack();
    } else if (listId) {
      const on = !states[c.id]?.lists.includes(listId);
      useStore.getState().toggleList(c.id, listId, on);
      toast(on ? `${localName(c)} adicionada` : `${localName(c)} removida`);
    } else if (quick) {
      const cur = idx.get(c.id)?.qty ?? 0;
      keepPrint(c);
      useStore.getState().addOwned(c.id, langOf(c) ?? defaultLang, 1);
      toast(`${localName(c)}: tenho ${cur + 1}${langOf(c) ? ` (${langOf(c)})` : ''}`);
    } else {
      keepPrint(c);
      nav.navigate('Card', { cardId: c.id, lang: langOf(c), around });
    }
  };
  const onHold = (c: Card) => {
    if (picker) return nav.navigate('Card', { cardId: c.id });
    if (!quick) {
      keepPrint(c);
      return cardQuickMenu(c, () => nav.navigate('Card', { cardId: c.id, lang: langOf(c), around }), [], langOf(c));
    }
    // Take one copy back, from whichever language holds it.
    const mine = Object.values(useStore.getState().owned).find((o) => o.cardId === c.id && o.qty > 0);
    if (!mine) return nav.navigate('Card', { cardId: c.id });
    useStore.getState().addOwned(c.id, mine.lang, -1);
    toast(`${localName(c)}: tenho ${Math.max(0, (idx.get(c.id)?.qty ?? 1) - 1)}`);
  };

  const has = (c: Card) => (idx.get(c.id)?.qty ?? 0) > 0;
  const shown = own === 'all' ? results : results.filter((c) => (own === 'have' ? has(c) : !has(c)));
  // The card page can go on to the next card of what is listed here.
  const around = shown.map((c) => c.id);
  const haveCount = results.filter(has).length;
  const inSet = !!openSet && !query.trim();
  const browsing = !query.trim() && !openSet;
  const dbLabel = (CARD_DBS.find((d) => d.id === db)?.label ?? '').toLowerCase();
  // The international database is where the cards in the language of the screen are, so it carries that name.
  const chipLabel = (d: (typeof CARD_DBS)[number]) => (d.id === 'en' && cardLang !== 'EN' ? `${LANG_NAMES[cardLang as Lang].replace(/\s*\(.*/, '')} · internacional` : d.label);
  const onlyNumber = !!print && query.trim().replace(/[()\s]/g, '') === print;
  // What the search in every database has to say about its answer.
  const hits = found && !browsing ? results.map((c) => found[c.id]).filter(Boolean) : [];
  const standIns = Array.from(new Set(hits.map((h) => h.standsFor).filter(Boolean)));
  // Where each card came from is only worth a line when the answer mixes databases.
  const mixed = hits.some((h) => h.source !== 'Internacional');
  const japanese = hits.some((h) => h.lang === 'JP' && !h.print);
  const standLang = asLang ?? hits.find((h) => h.print)?.lang ?? 'ZH';

  const header = (
    <View style={{ gap: 12, paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {picker || canReset ? (
          <IconButton icon="back" label="Voltar" onPress={() => (canReset ? reset() : nav.goBack())} />
        ) : null}
        <View style={{ flex: 1 }}>
          <Title>{openSet && !query.trim() ? (db === 'en' ? setName(openSet.id, openSet.name) : openSet.name) : deckId ? 'Adicionar ao deck' : listId ? (slot !== undefined ? 'Carta para o bolso' : 'Adicionar ao fichário') : 'Buscar'}</Title>
          <Muted>{picker ? (slot !== undefined ? 'Toque na carta que vai ocupar o bolso.' : 'Toque para adicionar. Segure para ver a carta.') : quick && !browsing ? 'Toque soma 1 em Tenho. Segure para tirar 1.' : browsing ? 'Toque numa expansão para abrir. Segure para mais opções.' : 'Toque abre a carta. Segure para os atalhos.'}</Muted>
        </View>
      </View>
      <Input
        icon="search"
        placeholder="Nome ou código (ex.: Umbreon, DLR 69)"
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
      />
      {/* Inside an expansion the database is already chosen, so the row gives its space to the cards. */}
      {!inSet ? (
        // Every database stays in sight: a row that scrolled sideways hid the way back to the first one.
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {CARD_DBS.map((d) => (
            <Chip key={d.id} label={chipLabel(d)} active={db === d.id} onPress={() => changeDb(d.id)} />
          ))}
        </View>
      ) : null}
      {!inSet && !hits.length ? (
        <Muted style={{ fontSize: 12 }}>
          {db !== 'en' ? 'Busque pelo nome em inglês, no idioma da carta ou pelo código (SV9 001). ' : ''}A numeração do canto da carta (121/103) acha a carta em qualquer idioma, em todas as bases.
        </Muted>
      ) : null}
      {fromJa && !browsing && results.length ? (
        <Muted style={{ fontSize: 12 }}>Esta numeração não está na base chinesa. Abaixo está a impressão japonesa com a mesma numeração; ela entra na coleção como {markLang ?? 'JP'}.</Muted>
      ) : null}
      {hits.length ? (
        <View style={{ gap: 6 }}>
          <Muted style={{ fontSize: 12 }}>
            {mixed ? 'Cartas com essa numeração em todas as bases. A mesma carta em vários idiomas aparece uma vez só.' : 'Só a base internacional tem essa numeração. A carta é a mesma em português, inglês, espanhol e nos outros idiomas dela.'}
            {standIns.length ? ` A base não tem a figura de ${standIns.join(' nem de ')}, então aparece a versão internacional: ao marcar, ela entra como ${standLang} com a numeração guardada.` : ''}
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
      {print && (markLang || standIns.length) && (!onlyNumber || results.length > 0) ? (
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
      {!browsing ? (
        <View style={{ gap: 10 }}>
          {inSet && !loading && results.length ? <ProgressBar value={haveCount} total={results.length} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Chip label="Todas" active={own === 'all'} onPress={() => setOwn('all')} />
            <Chip label="Tenho" color="green" active={own === 'have'} onPress={() => setOwn('have')} />
            <Chip label="Não tenho" color="pink" active={own === 'missing'} onPress={() => setOwn('missing')} />
            <View style={{ flex: 1 }} />
            <Muted>{loading ? 'Buscando…' : shown.length === 1 ? '1 carta' : `${shown.length} cartas`}</Muted>
          </View>
          {!picker ? (
            <View style={{ flexDirection: 'row' }}>
              <Chip label={quick ? '✓ Marcando rápido' : 'Marcar rápido'} color="yellow" active={quick} onPress={() => setQuick(!quick)} />
            </View>
          ) : null}
        </View>
      ) : (
        <H2>Expansões</H2>
      )}
    </View>
  );

  // The search field lives outside the lists: swapping the list must not remount it, or the keyboard closes.
  const pad = { paddingHorizontal: 20, paddingBottom: 40 };

  if (browsing) {
    return (
      <Screen>
        {header}
        <FlatList
          key="sets"
          style={{ flex: 1 }}
          contentContainerStyle={pad}
          data={sets}
          numColumns={2}
          columnWrapperStyle={{ gap: 12 }}
          keyExtractor={(s) => s.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          ListEmptyComponent={<ActivityIndicator color={p.link} />}
          renderItem={({ item }) => (
            <SetTile
              set={item}
              db={db}
              owned={progress.get(item.id) ?? 0}
              width={setW}
              onPress={() => setOpenSet(item)}
              onLongPress={
                picker || db !== 'en'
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
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      <FlatList
        key="results"
        style={{ flex: 1 }}
        contentContainerStyle={pad}
        data={shown}
        numColumns={3}
        columnWrapperStyle={{ gap: 12 }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={p.link} style={{ marginTop: 24 }} />
          ) : error ? (
            <Empty icon="alert" title="Sem conexão com a base de cartas" text={error} />
          ) : db !== 'en' ? (
            onlyNumber || inSet ? (
              <Empty
                icon="search"
                title={inSet ? 'Expansão sem cartas na base' : `Não achei a ${print}`}
                text={`${inSet ? `A base em ${dbLabel} conhece esta expansão, mas ainda não tem as cartas dela` : 'Nenhuma base tem essa numeração, nem a internacional, nem a japonesa, nem as chinesas'}. Digite o nome da carta, em português ou inglês: aparecem as versões internacionais, e a que você marcar entra como ${langForDb(db)}${inSet ? '' : `, com a numeração ${print} guardada para a Liga`}.`}
              >
                <Button small label="Digitar o nome da carta" icon="search" onPress={() => (inSet ? reset() : setQuery(''))} />
              </Empty>
            ) : (
              <Empty icon="search" title="Nada encontrado" text={`Não achei na base em ${dbLabel} nem na internacional. Tente o nome da carta em inglês ou em português.`} />
            )
          ) : onlyNumber ? (
            <Empty icon="search" title={`Não achei a ${print}`} text="Nenhuma base tem essa numeração, nem a internacional, nem a japonesa, nem as chinesas. Confira os números ou busque pelo nome da carta." />
          ) : (
            <Empty icon="search" title="Nada encontrado" text="Tente o nome em inglês, o código da coleção (MEG 131) ou a numeração impressa (068/217)." />
          )
        }
        ListFooterComponent={
          db !== 'en' && !intl && !found && !picker && !loading && shown.length ? (
            <View style={{ alignItems: 'center', gap: 8, paddingTop: 24 }}>
              <Muted style={{ textAlign: 'center' }}>Não achou a sua? A base em {dbLabel} é incompleta.</Muted>
              <Button small variant="secondary" label={`Marcar a versão internacional como ${langForDb(db)}`} icon="globe" onPress={toInternational} />
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const inDeck = deck?.cards.find((x) => x.cardId === item.id)?.qty;
          const inList = listId ? states[item.id]?.lists.includes(listId) : false;
          return (
            <View>
              <CardTile
                card={item}
                width={w}
                owned={idx.get(item.id)?.qty}
                // Inside an expansion, missing cards are faded so the owned ones stand out.
                dim={inSet && !has(item)}
                trade={idx.get(item.id)?.trade}
                want={states[item.id]?.want}
                onPress={() => onTile(item)}
                onLongPress={() => onHold(item)}
                note={mixed ? found?.[item.id]?.source : undefined}
              />
              {inDeck || inList ? (
                <View style={{ position: 'absolute', left: 4, top: 4, backgroundColor: p.accent, borderRadius: 999, paddingHorizontal: 8, height: 22, justifyContent: 'center' }}>
                  <Body style={{ fontSize: 12, fontWeight: '700', color: p.onAccent }}>{inDeck ? `${inDeck}x` : '✓'}</Body>
                </View>
              ) : null}
            </View>
          );
        }}
      />
    </Screen>
  );
}
