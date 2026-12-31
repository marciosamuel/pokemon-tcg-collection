import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureJpeg } from '../../native/capture';
import RNShare, { Social } from '../../native/share';
import { useShallow } from 'zustand/react/shallow';
import { listSets } from '../../data/tcgdex';
import { CardPicker } from '../cards/CardPicker';
import { alert, menu } from '../../ui/Dialog';
import { Button, Card_, Chip, Empty, H2, IconButton, Muted, Screen, Title, toast } from '../../ui/ui';
import type { ShareItem, ShareKind, StackProps } from '../../navigation';
import { useDeckUsage, useStable } from '../../hooks';
import { useLocalNames } from '../../data/local';
import { DEFAULT_SELL_TEMPLATE, useStore } from '../../store';
import { usePalette } from '../../ui/theme';
import type { Card, ShareField, ShareTextMode } from '../../types';
import { ensureDetails } from '../cards/details';
import { shareCardPhoto } from './sharePhoto';
import { activeCardFilters } from '../cards/CardFilterSheet';
import { readsCards } from '../cards/cardFilters';
import { countShareFilter, noShareFilter, shareChoices, shareTest, type ShareFilter } from './shareFilter';
import { ShareFilterSheet } from './ShareFilterSheet';
import { SharePage, type Entry, type Settled } from './SharePage';
import { energyNameIn } from '../../lib/energyNames';
import { fold } from '../../lib/text';
import { cardCode, conditionLegend, count, fmtBRL, isEnergySet, isPromoSet, ligaShoppingList, plainList, simpleList } from '../../lib/format';
import { MARKS, TERMS } from '../../ui/terms';

const MAX_IN_IMAGE = 40;
/** Cards per image offered when a list is split; 0 keeps everything in one image. */
const PER_IMAGE = [6, 9, 12, 20, 0];

/** Lines of the message shown before the person asks to see it whole; a text box with hundreds of lines is slow to draw. */
const MANY_ENTRIES = 15;
/** How long an image waits for its pictures, and how long a picture found in no database gets to come from the wiki. */
const PICTURES_MS = 8000;
const LAST_SOURCE_MS = 2500;
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Titles the screen gives by itself, for a list and for one card; a title typed by the person is kept. */
const TITLES: Record<ShareKind, [string, string]> = {
  want: ['Cartas que procuro', 'Procuro esta carta'],
  trade: ['Cartas para troca', 'Troco esta carta'],
  sell: ['Cartas à venda', 'Vendo esta carta'],
  have: ['Minhas cartas', 'Tenho esta carta'],
};
const HAVE_TEMPLATE = 'Olha o que eu tenho:\n\n{lista}';

/** What the person can leave out of the image and of the text, and the kinds of list each one is part of. */
const FIELDS: { id: ShareField; label: string; kinds: ShareKind[] }[] = [
  { id: 'price', label: 'Preço', kinds: ['trade', 'sell'] },
  { id: 'condition', label: 'Estado', kinds: ['trade', 'sell'] },
  { id: 'lang', label: 'Idioma', kinds: ['trade', 'sell', 'have'] },
  { id: 'finish', label: 'Acabamento', kinds: ['trade', 'sell'] },
  { id: 'code', label: 'Código', kinds: ['want', 'trade', 'sell', 'have'] },
];

const TEXT_MODES: { id: ShareTextMode; label: string; hint: string }[] = [
  { id: 'full', label: 'Completo', hint: 'Lista com coleção, raridade, acabamento, idioma, estado e preço.' },
  { id: 'simple', label: 'Simples', hint: 'Uma linha por carta: quantidade, nome, código e preço.' },
  { id: 'none', label: 'Sem texto', hint: 'Vai só a imagem.' },
  { id: 'custom', label: 'Personalizado', hint: 'Seu texto fica guardado. Use {lista} para a lista completa e {simples} para a lista simples.' },
];

/** Says when offered cards would be missed by a ready deck. Apart from the screen, so its sums run only for a trade or sale list. */
function DeckWarning({ ids }: { ids: string[] }) {
  const p = usePalette();
  const usage = useDeckUsage();
  const decks = useStore((s) => s.decks);
  const fromDecks = useMemo(() => {
    const offered = new Set(ids);
    const names = new Set<string>();
    const cardsHit = new Set<string>();
    for (const d of decks) {
      for (const [cardId, use] of usage.get(d.id) ?? []) {
        const qty = d.cards.find((c) => c.cardId === cardId)?.qty ?? 0;
        if (offered.has(cardId) && use.trade > 0 && use.avail < qty) {
          names.add(d.name);
          cardsHit.add(cardId);
        }
      }
    }
    return { decks: Array.from(names), cards: cardsHit.size };
  }, [ids, usage, decks]);
  if (!fromDecks.cards) return null;
  return (
    <View style={{ backgroundColor: p.warnBg, borderRadius: 12, padding: 10 }}>
      <Text style={{ color: p.warnText, fontSize: 13 }}>
        {`${fromDecks.cards} ${fromDecks.cards === 1 ? 'carta desta lista faz' : 'cartas desta lista fazem'} falta em ${fromDecks.decks.length === 1 ? 'um deck' : 'decks'} (${fromDecks.decks.join(', ')}). Se sair, o deck fica incompleto.`}
      </Text>
    </View>
  );
}

export function ShareScreen({ route, navigation }: StackProps<'Share'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const settings = useStore((s) => s.settings);
  const [kind, setKind] = useState(route.params.kind);
  const [title, setTitle] = useState(route.params.title);
  const [busy, setBusy] = useState<string | null>(null);
  // What the person took out of or put into each kind of list on this screen, before sending.
  // With a `saveKey` (the missing cards of a deck, or of all decks), the changed list is kept and comes back the next time.
  const saveKey = route.params.saveKey;
  const inOrder = !!route.params.inOrder;
  const [changed, setChanged] = useState<Partial<Record<ShareKind, ShareItem[]>>>(() => {
    const saved = saveKey ? useStore.getState().settings.shareSaved?.[saveKey] : undefined;
    return saved ? { [route.params.kind]: saved } : {};
  });
  const [adding, setAdding] = useState(false);
  const items = changed[kind] ?? route.params.byKind?.[kind] ?? route.params.items;
  const keep = (next: ShareItem[] | undefined) => {
    if (!saveKey || kind !== route.params.kind) return;
    const { [saveKey]: _old, ...rest } = useStore.getState().settings.shareSaved ?? {};
    useStore.getState().setSettings({ shareSaved: next ? { ...rest, [saveKey]: next.map(({ cardId, qty }) => ({ cardId, qty })) } : rest });
  };
  const setItems = (next: ShareItem[]) => {
    setChanged((c) => ({ ...c, [kind]: next }));
    keep(next);
  };
  const resetItems = () => {
    setChanged(({ [kind]: _mine, ...rest }) => rest);
    keep(undefined);
  };

  const local = useLocalNames();
  const { names: localNames, lang: cardLang } = local;
  // What the person left out of the image and of the text.
  const hideKey = (settings.shareHide ?? []).join(',');
  const shows = (f: ShareField) => !hideKey.split(',').includes(f);
  // Only the cards of this list: the rest of the store changes all the time while details are read.
  const listed = useStore(useShallow((s) => items.map((it) => s.cards[it.cardId])));
  const [filter, setFilter] = useState<ShareFilter>(noShareFilter);
  // The image on screen.
  const [turned, setTurned] = useState(0);
  const [filtering, setFiltering] = useState(false);
  // Once the person edits the text, it is theirs: later data must not overwrite it.
  const edited = useRef(false);
  const changeFilter = (f: ShareFilter) => {
    // The text follows the cards that were picked, or it would ask for the ones left out.
    edited.current = false;
    setFilter(f);
    setTurned(0);
  };
  // Cards added by hand on this screen go whatever the filter says.
  const [byHand, setByHand] = useState<ReadonlySet<string>>(new Set());
  const filters = countShareFilter(filter);
  const allDecks = useStore((s) => s.decks);
  const allLists = useStore((s) => s.lists);
  const states = useStore((s) => s.states);
  // The cards of the decks are only read with the panel open or a filter on.
  const places = useMemo(
    () => (filtering || filters ? { decks: allDecks, lists: allLists, states, cards: useStore.getState().cards } : undefined),
    // `listed` is here so the details that arrive are taken in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filtering, filters, allDecks, allLists, states, listed],
  );
  const choices = useMemo(() => (places ? shareChoices(listed.filter((c) => !!c), places) : { decks: [], lists: [], pokemon: [], sets: [] }), [places, listed]);
  const { kept, waiting } = useMemo(() => {
    if (!filters || !places) return { kept: undefined, waiting: 0 };
    const test = shareTest(filter, places);
    const ids = new Set<string>();
    let unread = 0;
    for (const card of listed) {
      if (!card) continue;
      const ok = byHand.has(card.id) || test(card);
      if (ok) ids.add(card.id);
      else if (ok === undefined) unread++;
    }
    return { kept: ids, waiting: unread };
  }, [filters, filter, places, listed, byHand]);
  const entries = useMemo(() => {
    const hidden = new Set(hideKey.split(','));
    // Sorted by the name that is shown, which may be the one in the language of the screen.
    const shown = (c: Card) => (cardLang !== 'EN' && !c.db ? (energyNameIn(cardLang, c.name) ?? localNames?.[c.origin ?? c.id]) : undefined) ?? c.name;
    const rows: (Entry & { key: string })[] = [];
    items.forEach(({ cardId, ...rest }, at) => {
      const card = listed[at];
      if (!card || (kept && !kept.has(cardId))) return;
      rows.push({
        ...rest,
        at,
        card,
        key: `${fold(shown(card))}|${rest.lang ?? ''}`,
        price: hidden.has('price') ? undefined : rest.price,
        condition: hidden.has('condition') ? undefined : rest.condition,
        lang: hidden.has('lang') ? undefined : rest.lang,
        finish: hidden.has('finish') ? undefined : rest.finish,
      });
    });
    if (inOrder) return rows.map(({ key: _key, ...e }): Entry => e);
    // Folded keys sort without `localeCompare`, which is slow on Android.
    return rows.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.at - b.at)).map(({ key: _key, ...e }): Entry => e);
  }, [items, listed, kept, localNames, cardLang, hideKey, inOrder]);
  // One card alone gets a picture that fills the image.
  const single = entries.length === 1;

  // The sale total only makes sense when every card has a price.
  const total = entries.reduce((a, e) => a + (e.price ?? 0) * e.qty, 0);
  const copies = entries.reduce((a, e) => a + e.qty, 0);
  const allPriced = entries.length > 0 && entries.every((e) => !!e.price);
  const templateFor = (k: ShareKind) =>
    k === 'have' ? HAVE_TEMPLATE : k === 'want' ? settings.whatsappWantTemplate : k === 'sell' ? settings.whatsappSellTemplate ?? DEFAULT_SELL_TEMPLATE : settings.whatsappTradeTemplate;
  const mode: ShareTextMode = settings.shareTextMode ?? 'full';
  const imageTheme = settings.shareImageTheme ?? 'dark';
  const setSettings = useStore((s) => s.setSettings);
  const listText = (k: ShareKind, simple: boolean) => {
    // Prices show on trade and sale lists; a "looking for" list has none.
    // Names go in the language of the screen, the way the people reading the list know the cards.
    const named = entries.map((e) => ({ ...e, card: { ...e.card, name: local.name(e.card), setName: local.setName(e.card.setId, e.card.setName) } }));
    // What is owned says its language, and nothing about condition or price.
    const rows = k === 'want' ? named.map((e) => ({ card: e.card, qty: e.qty })) : k === 'have' ? named.map((e) => ({ card: e.card, qty: e.qty, lang: e.lang ?? undefined })) : named.map((e) => ({ ...e, lang: e.lang ?? undefined }));
    let list = simple ? simpleList(rows, shows('code')) : plainList(rows, shows('code'));
    if (k === 'sell' && allPriced) list += `\n\nTotal: ${fmtBRL(total)}`;
    const legend = k === 'want' || k === 'have' || simple ? '' : conditionLegend(entries);
    if (legend) list += `\n\n${legend}`;
    return list;
  };
  const buildMessage = (k: ShareKind, m: ShareTextMode = mode) => {
    const tpl = templateFor(k);
    const list = listText(k, m === 'simple');
    return tpl.includes('{lista}') ? tpl.replace('{lista}', list) : `${tpl}\n\n${list}`;
  };
  const [message, setMessage] = useState(() => buildMessage(kind));
  // The custom text is kept as typed, with its placeholders, and filled in only when it is sent.
  const custom = settings.shareCustomText?.[kind] ?? '';
  const setCustom = (t: string) => setSettings({ shareCustomText: { ...settings.shareCustomText, [kind]: t } });
  const outgoing =
    mode === 'none'
      ? ''
      : mode === 'custom'
        ? custom.replace(/\{lista\}/g, () => listText(kind, false)).replace(/\{simples\}/g, () => listText(kind, true))
        : message;
  const toggleField = (f: ShareField) => {
    const hidden = settings.shareHide ?? [];
    // The text follows what was picked, as it does when the kind of text changes.
    edited.current = false;
    setSettings({ shareHide: hidden.includes(f) ? hidden.filter((x) => x !== f) : [...hidden, f] });
  };
  const switchMode = (m: ShareTextMode) => {
    edited.current = false;
    setSettings({ shareTextMode: m });
    setMessage(buildMessage(kind, m));
  };
  // Rarity and set name come with the full card details, which may still be loading.
  // The whole list is read, since a filter needs the details of the cards it leaves out too. Each card is asked for once.
  const play = readsCards(filter.card);
  const asked = useRef(new Set<string>());
  useEffect(() => {
    const fresh = listed.filter((c) => !!c && !asked.current.has(`${c.id}|${play}`));
    if (!fresh.length) return;
    for (const c of fresh) asked.current.add(`${c.id}|${play}`);
    ensureDetails(fresh, undefined, play);
  }, [listed, play]);
  useEffect(() => {
    if (!edited.current) setMessage(buildMessage(kind));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, hideKey]);

  const offeredIds = useMemo(() => entries.map((e) => e.card.id), [entries]);
  const offering = kind === 'trade' || kind === 'sell';
  const legend = offering ? conditionLegend(entries) : '';
  const switchKind = (k: ShareKind) => {
    edited.current = false;
    setKind(k);
    setMessage(buildMessage(k));
    if (Object.values(TITLES).flat().includes(title)) setTitle(TITLES[k][Object.values(TITLES).some((t) => t[1] === title) ? 1 : 0]);
  };

  // A long list goes out as several images, each one easy to read, instead of one very tall image.
  const perImage = settings.sharePerImage ?? 9;
  const split = perImage > 0 && entries.length > 12;
  const cut = useMemo(() => {
    if (!split) return [entries.slice(0, MAX_IN_IMAGE)];
    const out: Entry[][] = [];
    for (let i = 0; i < entries.length; i += perImage) out.push(entries.slice(i, i + perImage));
    return out;
  }, [entries, split, perImage]);
  // While the images are made they are the ones there were at the tap, whatever arrives meanwhile.
  const [frozen, setFrozen] = useState<Entry[][] | null>(null);
  const pages = frozen ?? cut;
  const at = Math.min(turned, pages.length - 1);
  const most = Math.max(...pages.map((pg) => pg.length));
  const cols = most <= 4 ? 2 : most <= 12 ? 3 : 4;
  const imgW = width - 40;
  const last = at === pages.length - 1;

  const shot = useRef<React.ComponentRef<typeof View> | null>(null);
  const settled = useRef<Settled>(new Map());
  // The image being made, and the run it belongs to: a new number stops the run.
  const [making, setMaking] = useState<number | null>(null);
  const run = useRef(0);
  const stop = () => {
    run.current++;
  };
  useEffect(() => stop, []);

  /** Waits until every picture of an image is there, or until it is clear that some will not come. */
  const picturesOf = async (page: Entry[], mine: number) => {
    const start = Date.now();
    while (run.current === mine) {
      const got = page.map((e) => settled.current.get(e.at));
      const spent = Date.now() - start;
      if (got.every((x) => x === true) || spent > PICTURES_MS) break;
      if (got.every((x) => x !== undefined) && spent > LAST_SOURCE_MS) break;
      await pause(40);
    }
    // One more frame, so the last picture is painted.
    await pause(60);
  };

  /** Makes the images one by one, each mounted alone. Nothing comes back when the person stopped it. */
  const capture = async (): Promise<string[] | undefined> => {
    const mine = ++run.current;
    const before = at;
    const todo = pages;
    const uris: string[] = [];
    setFrozen(todo);
    try {
      for (let i = 0; i < todo.length; i++) {
        setMaking(i);
        setTurned(i);
        // Lets the screen draw this image before its pictures are waited for.
        await pause(32);
        await picturesOf(todo[i], mine);
        if (run.current !== mine || !shot.current) return undefined;
        // JPEG: photos of cards make a PNG that is slow to write and many times larger.
        uris.push(await captureJpeg(shot));
      }
      return run.current === mine ? uris : undefined;
    } finally {
      setMaking(null);
      setFrozen(null);
      setTurned(before);
    }
  };

  const send = async (whatsapp: boolean) => {
    setBusy(whatsapp ? 'wa' : 'other');
    try {
      const uris = await capture();
      if (!uris) return;
      const message = outgoing;
      if (message) await Clipboard.setStringAsync(message);
      // One image goes as `url`; several go together as `urls`, which Android delivers as an album.
      const files = uris.length > 1 ? { urls: uris } : { url: uris[0] };
      if (whatsapp) {
        try {
          await RNShare.shareSingle({ social: Social.Whatsapp, ...files, type: 'image/jpeg', message, filename: 'pokedeck.jpg' });
        } catch {
          await RNShare.open({ ...files, type: 'image/jpeg', message, failOnCancel: false });
        }
      } else {
        await RNShare.open({ ...files, type: 'image/jpeg', message, failOnCancel: false });
      }
      if (message) toast(uris.length > 1 ? 'A mensagem foi copiada: cole na conversa depois das imagens.' : 'A mensagem também foi copiada, é só colar se precisar.', true);
    } catch (e) {
      alert('Não foi possível compartilhar', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  // Set sizes, for the "(092/101)" that the shopping list of Liga Pokémon asks for.
  // A set of promos has no size: its numbering goes as "(118/∞)".
  const [sizes, setSizes] = useState<Record<string, { official?: number; promo: boolean; energies: boolean }>>({});
  useEffect(() => {
    let alive = true;
    listSets()
      .then((sets) => alive && setSizes(Object.fromEntries(sets.map((s) => [s.id, { official: s.cardCount?.official, promo: isPromoSet(s), energies: isEnergySet(s) }]))))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const copyForLiga = async () => {
    // The store files each card under its English name.
    const rows = entries.map((e) => ({ qty: e.qty, name: e.card.name, number: e.card.number, ...(e.card.db ? undefined : sizes[e.card.setId]) }));
    await Clipboard.setStringAsync(ligaShoppingList(rows));
    const bare = rows.filter((r) => !(r.official || r.promo) || !/^\d+$/.test(r.number)).length;
    toast(bare ? `Lista copiada. ${count(bare, 'carta foi', 'cartas foram')} só com o nome, sem numeração.` : 'Lista copiada. Cole na Compra por Lista da Liga.', true);
  };

  // The cards of this list were bought: they leave the wishes and this list, and wait to arrive.
  const bought = () =>
    alert('Marcar como a caminho?', `${count(copies, 'cópia sai', 'cópias saem')} da lista de desejos e do que falta nos decks até chegar.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Já comprei',
        onPress: () => {
          for (const e of entries) {
            const s = useStore.getState();
            s.setComing(e.card.id, (s.states[e.card.id]?.coming ?? 0) + e.qty);
          }
          navigation.replace('Coming');
        },
      },
    ]);

  const setQty = (at: number, qty: number) => setItems(items.map((it, i) => (i === at ? { ...it, qty } : it)).filter((it) => it.qty > 0));
  const onTile = useStable((e: Entry) =>
    menu(local.name(e.card), [
      { text: 'Mais uma', icon: 'plus', onPress: () => setQty(e.at, e.qty + 1) },
      ...(e.qty > 1 ? [{ text: 'Menos uma', icon: 'minus' as const, onPress: () => setQty(e.at, e.qty - 1) }] : []),
      { text: 'Remover da lista', icon: 'trash', style: 'destructive', onPress: () => setQty(e.at, 0) },
    ], `${cardCode(e.card)} · ${e.qty} nesta lista. Muda só o que vai ser enviado.`),
  );
  const add = (card: Card) => {
    // A plain copy joins the entry of the same card that says nothing about language or condition.
    const i = items.findIndex((it) => it.cardId === card.id && !it.lang && !it.condition && !it.finish);
    setItems(i >= 0 ? items.map((it, j) => (j === i ? { ...it, qty: it.qty + 1 } : it)) : [...items, { cardId: card.id, qty: 1 }]);
    setByHand((s) => new Set(s).add(card.id));
    toast(`${card.name} entrou na lista`);
  };

  const proxy = () => navigation.navigate('Proxy', { title, items: entries.map((e) => ({ cardId: e.card.id, qty: e.qty })) });

  const label = (list: { id: string; name: string }[], id: string) => list.find((x) => x.id === id)?.name ?? '';
  const without = (group: 'decks' | 'lists' | 'pokemon' | 'sets', key: string): ShareFilter => ({ ...filter, [group]: filter[group].filter((x) => x !== key) });
  const active: { key: string; label: string; next: ShareFilter }[] = [
    ...filter.decks.map((id) => ({ key: `d:${id}`, label: label(allDecks, id), next: without('decks', id) })),
    ...filter.lists.map((id) => ({ key: `l:${id}`, label: label(allLists, id), next: without('lists', id) })),
    ...filter.pokemon.map((k) => ({ key: `p:${k}`, label: choices.pokemon.find((c) => c.key === k)?.label ?? k, next: without('pokemon', k) })),
    ...filter.sets.map((k) => ({ key: `e:${k}`, label: choices.sets.find((c) => c.key === k)?.label ?? k, next: without('sets', k) })),
    ...activeCardFilters(filter.card).map((a) => ({ key: `c:${a.key}`, label: a.label, next: { ...filter, card: a.without } })),
  ];
  const filterBar = (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <Button small label="Filtrar" icon="filter" variant={filters ? 'primary' : 'secondary'} onPress={() => setFiltering(true)} />
        {active.map((a) => (
          <Chip key={a.key} compact label={`${a.label}  ✕`} accessibilityLabel={`Remover o filtro ${a.label}`} onPress={() => changeFilter(a.next)} />
        ))}
      </View>
      <Muted>
        {filters ? `Vão ${entries.length} de ${count(listed.length, 'carta', 'cartas')}.` : 'Por deck, fichário, Pokémon, tipo e mais.'}
        {waiting ? ` Lendo os dados de ${count(waiting, 'carta', 'cartas')}.` : ''}
      </Muted>
    </View>
  );
  const [wholeText, setWholeText] = useState(false);
  const foldText = entries.length > MANY_ENTRIES && !wholeText;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: 60, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
          <View style={{ flex: 1 }}>
            <Title>Compartilhar</Title>
            <Muted>Imagem com as cartas e mensagem pronta.</Muted>
          </View>
        </View>

        {!entries.length && filters ? (
          <>
            {filterBar}
            <Empty icon="filter" title="Nenhuma carta passa nos filtros" text={waiting ? 'Os dados de algumas cartas ainda estão chegando.' : 'Remova algum filtro para ver as cartas da lista.'}>
              <Button small label="Limpar os filtros" variant="secondary" onPress={() => changeFilter(noShareFilter)} />
            </Empty>
          </>
        ) : !entries.length ? (
          <Empty icon="share" title="Nenhuma carta para compartilhar" text="Adicione cartas aqui, ou antes marque cartas na lista de desejos ou para troca e venda.">
            <Button small label="Adicionar carta" icon="plus" onPress={() => setAdding(true)} />
            {changed[kind] ? <Button small label="Voltar à original" variant="secondary" onPress={resetItems} /> : null}
          </Empty>
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip icon={MARKS.want} label={TERMS.want} color="blue" active={kind === 'want'} onPress={() => switchKind('want')} />
              <Chip icon={MARKS.trade} label="Para troca" color="orange" active={kind === 'trade'} onPress={() => switchKind('trade')} />
              <Chip label="Vendendo" color="green" active={kind === 'sell'} onPress={() => switchKind('sell')} />
              <Chip icon={MARKS.have} label={TERMS.haveShort} active={kind === 'have'} onPress={() => switchKind('have')} />
            </View>
            {items.length > 1 ? filterBar : null}
            {offering ? <DeckWarning ids={offeredIds} /> : null}
            {kind === 'sell' && shows('price') && !allPriced ? (
              <Muted>Algumas cartas estão sem preço. Abra a carta e preencha em "Para troca ou venda".</Muted>
            ) : null}

            <View style={{ width: imgW, borderRadius: 20, overflow: 'hidden' }}>
              <View ref={shot} collapsable={false}>
                <SharePage
                  key={at}
                  entries={pages[at]}
                  index={at}
                  count={pages.length}
                  different={entries.length}
                  copies={copies}
                  left={split ? 0 : Math.max(0, entries.length - MAX_IN_IMAGE)}
                  cols={cols}
                  width={imgW}
                  title={title}
                  kind={kind}
                  theme={imageTheme}
                  showCode={shows('code')}
                  total={last && kind === 'sell' && allPriced ? `Total: ${fmtBRL(total)}` : undefined}
                  legend={last && legend ? legend : undefined}
                  onTile={onTile}
                  settled={settled}
                />
              </View>
            </View>
            {pages.length > 1 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Button small label="Anterior" variant="secondary" disabled={at === 0 || making !== null} onPress={() => setTurned(at - 1)} />
                <Muted>{`${at + 1} de ${pages.length} imagens`}</Muted>
                <Button small label="Próxima" variant="secondary" disabled={last || making !== null} onPress={() => setTurned(at + 1)} />
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Muted style={{ flex: 1 }}>Toque numa carta para remover da lista ou mudar a quantidade.</Muted>
              <Button small label="Adicionar carta" icon="plus" variant="secondary" onPress={() => setAdding(true)} />
            </View>
            {changed[kind] ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Muted style={{ flex: 1 }}>
                  {saveKey && kind === route.params.kind ? 'Lista mudada por você e guardada: ela não acompanha mais o que falta.' : 'Lista mudada por você.'}
                </Muted>
                <Button small label="Voltar à original" variant="secondary" onPress={resetItems} />
              </View>
            ) : null}

            <Card_>
              <H2>O que vai de cada carta</H2>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {FIELDS.filter((f) => f.kinds.includes(kind)).map((f) => (
                  <Chip key={f.id} label={f.label} active={shows(f.id)} onPress={() => toggleField(f.id)} />
                ))}
              </View>
              <Muted>Vale para a imagem e para o texto. Nome e quantidade vão sempre.</Muted>
            </Card_>

            <Card_>
              <H2>Imagem</H2>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label="Imagem escura" active={imageTheme === 'dark'} onPress={() => setSettings({ shareImageTheme: 'dark' })} />
                <Chip label="Imagem clara" active={imageTheme === 'light'} onPress={() => setSettings({ shareImageTheme: 'light' })} />
              </View>
              {entries.length > 12 ? (
                <>
                  <Muted>{split ? `A lista vai em ${pages.length} imagens, enviadas juntas.` : 'A lista vai numa imagem só.'} Cartas por imagem:</Muted>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {PER_IMAGE.map((n) => (
                      <Chip key={n} label={n ? String(n) : 'Uma imagem só'} active={perImage === n} onPress={() => setSettings({ sharePerImage: n })} />
                    ))}
                  </View>
                </>
              ) : null}
              <TextInput
                value={title}
                onChangeText={setTitle}
                accessibilityLabel="Título da imagem"
                placeholder="Título da imagem"
                placeholderTextColor={p.muted}
                style={{ minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.bg, color: p.text, paddingHorizontal: 14, fontSize: 15 }}
              />
            </Card_>

            <Card_>
              <H2>Texto</H2>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {TEXT_MODES.map((m) => (
                  <Chip key={m.id} label={m.label} active={mode === m.id} onPress={() => switchMode(m.id)} />
                ))}
              </View>
              <Muted>{TEXT_MODES.find((m) => m.id === mode)?.hint}</Muted>
              {mode === 'custom' ? (
                <TextInput
                  multiline
                  value={custom}
                  onChangeText={setCustom}
                  placeholder={'Escreva a sua mensagem.\nEx.: Oi! Olha o que eu tenho:\n{simples}'}
                  placeholderTextColor={p.muted}
                  textAlignVertical="top"
                  style={{ minHeight: 160, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.bg, color: p.text, padding: 12, fontSize: 14 }}
                />
              ) : mode !== 'none' && foldText ? (
                <>
                  <View style={{ borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.bg, padding: 12 }}>
                    <Text numberOfLines={8} style={{ color: p.text, fontSize: 14 }}>
                      {message.split('\n', 8).join('\n')}
                    </Text>
                  </View>
                  <Button small label="Ver e editar o texto todo" variant="secondary" onPress={() => setWholeText(true)} />
                </>
              ) : mode !== 'none' ? (
                <>
                  <TextInput
                    multiline
                    value={message}
                    onChangeText={(t) => {
                      edited.current = true;
                      setMessage(t);
                    }}
                    textAlignVertical="top"
                    style={{ minHeight: 160, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.bg, color: p.text, padding: 12, fontSize: 14 }}
                  />
                  <Muted>A abertura e o fecho do texto podem ser mudados em Ajustes.</Muted>
                </>
              ) : null}
            </Card_>

            {making !== null && pages.length > 1 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Muted style={{ flex: 1 }}>{`Preparando a imagem ${making + 1} de ${pages.length}.`}</Muted>
                <Button small label="Parar" variant="secondary" onPress={stop} />
              </View>
            ) : null}
            <Button label="Enviar no WhatsApp" icon="share" variant="accent" loading={busy === 'wa'} disabled={!!busy} onPress={() => send(true)} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label="Outros apps" icon="share" variant="secondary" style={{ flex: 1 }} loading={busy === 'other'} disabled={!!busy} onPress={() => send(false)} />
              {outgoing ? (
                <Button
                  label="Copiar texto"
                  icon="copy"
                  variant="secondary"
                  style={{ flex: 1 }}
                  onPress={async () => {
                    await Clipboard.setStringAsync(outgoing);
                    toast('Mensagem copiada');
                  }}
                />
              ) : null}
            </View>
            {kind === 'want' ? (
              <Card_>
                <H2>Comprar na Liga Pokémon</H2>
                <Muted>Copia uma carta por linha, como "1 Honchkrow (068/217) [qualidade=nm][idioma=pten]". É só colar na Compra por Lista da Liga.</Muted>
                <Button label="Copiar para a Compra por Lista da Liga" icon="copy" variant="secondary" onPress={copyForLiga} />
                <Button label="Já comprei estas cartas" icon={MARKS.coming} variant="secondary" onPress={bought} />
              </Card_>
            ) : null}
            {single ? (
              <Button
                label="Compartilhar só a foto da carta"
                icon="image"
                variant="secondary"
                loading={busy === 'photo'}
                onPress={async () => {
                  setBusy('photo');
                  try {
                    await shareCardPhoto(entries[0].card, local.name(entries[0].card), cardLang);
                  } catch (e) {
                    alert('Não foi possível compartilhar a foto', (e as Error).message);
                  } finally {
                    setBusy(null);
                  }
                }}
              />
            ) : null}
            <Button label="Proxy destas cartas" icon="printer" variant="secondary" onPress={proxy} />
          </>
        )}
      </ScrollView>
      <ShareFilterSheet visible={filtering} onClose={() => setFiltering(false)} filter={filter} onChange={changeFilter} choices={choices} shown={entries.length} total={listed.length} />
      <CardPicker visible={adding} hint="Toque para adicionar uma cópia na lista." onPick={add} onClose={() => setAdding(false)} />
    </Screen>
  );
}
