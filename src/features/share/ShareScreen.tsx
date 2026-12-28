import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RNShare, { Social } from '../../native/share';
import { captureRef } from 'react-native-view-shot';
import { listSets } from '../../data/tcgdex';
import { EnergyPattern } from '../../ui/EnergyPattern';
import { Logo } from '../../ui/Logo';
import { CardPicker } from '../cards/CardPicker';
import { alert, menu } from '../../ui/Dialog';
import { Button, CardImage, Card_, Chip, Empty, H2, IconButton, Muted, Screen, Title, toast } from '../../ui/ui';
import type { ShareItem, ShareKind, StackProps } from '../../navigation';
import { useDeckUsage } from '../../hooks';
import { useLocalNames } from '../../data/local';
import { DEFAULT_SELL_TEMPLATE, useStore } from '../../store';
import { HEADING, usePalette } from '../../ui/theme';
import type { Card, ShareField, ShareTextMode } from '../../types';
import { ensureDetails } from '../cards/details';
import { shareCardPhoto } from './sharePhoto';
import { cardCode, conditionLegend, count, fmtBRL, isEnergySet, isPromoSet, ligaShoppingList, offerDetails, plainList, simpleList } from '../../lib/format';
import { printName } from '../cards/finishes';

const MAX_IN_IMAGE = 40;
/** Cards per image offered when a list is split; 0 keeps everything in one image. */
const PER_IMAGE = [6, 9, 12, 20, 0];

/** `at`: where the entry is in the list as it came, before sorting. */
type Entry = Omit<ShareItem, 'cardId'> & { card: Card; at: number };

const BADGE: Record<ShareKind, string> = { want: 'PROCURO', trade: 'TROCO', sell: 'VENDO', have: 'TENHO' };
const ACCENT: Record<ShareKind, string> = { want: '#4C8DFF', trade: '#FFD23F', sell: '#3DDC97', have: '#C4A5FF' };
// Darker accents keep prices and badges readable on the light image.
const ACCENT_LIGHT: Record<ShareKind, string> = { want: '#2F5BFF', trade: '#A86E00', sell: '#0B8554', have: '#6B3FD4' };
/** Titles the screen gives by itself, for a list and for one card; a title typed by the person is kept. */
const TITLES: Record<ShareKind, [string, string]> = {
  want: ['Cartas que procuro', 'Procuro esta carta'],
  trade: ['Cartas para troca', 'Troco esta carta'],
  sell: ['Cartas à venda', 'Vendo esta carta'],
  have: ['Minhas cartas', 'Tenho esta carta'],
};
const HAVE_TEMPLATE = 'Olha o que eu tenho:\n\n{lista}';

/** Colors of the shared image, which has its own theme, apart from the app's. */
const IMAGE_THEMES = {
  dark: { bg: '#0A0F1F', text: '#F4F6FF', muted: '#9AA6C7', pattern: 'rgba(255,255,255,0.06)', onAccent: '#0A0F1F' },
  light: { bg: '#FFFFFF', text: '#0E1430', muted: '#5B6688', pattern: 'rgba(14,20,48,0.06)', onAccent: '#FFFFFF' },
} as const;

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

export function ShareScreen({ route, navigation }: StackProps<'Share'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cards = useStore((s) => s.cards);
  const settings = useStore((s) => s.settings);
  const [kind, setKind] = useState(route.params.kind);
  const [title, setTitle] = useState(route.params.title);
  const [busy, setBusy] = useState<string | null>(null);
  const shots = useRef<(React.ComponentRef<typeof View> | null)[]>([]);
  // What the person took out of or put into each kind of list on this screen, before sending.
  // With a `saveKey` (the missing cards of a deck, or of all decks), the changed list is kept and comes back the next time.
  const saveKey = route.params.saveKey;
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
  const entries = useMemo(() => {
    const hidden = new Set(hideKey.split(','));
    // Sorted by the name that is shown, which may be the one in the language of the screen.
    const shown = (c: Card) => (cardLang !== 'EN' && !c.db ? localNames?.[c.origin ?? c.id] : undefined) ?? c.name;
    return items
      .map(({ cardId, ...rest }, at) => ({ ...rest, at, card: cards[cardId] }))
      .filter((e): e is Entry => !!e.card)
      .sort((a, b) => shown(a.card).localeCompare(shown(b.card)) || (a.lang ?? '').localeCompare(b.lang ?? ''))
      .map((e) => ({
        ...e,
        price: hidden.has('price') ? undefined : e.price,
        condition: hidden.has('condition') ? undefined : e.condition,
        lang: hidden.has('lang') ? undefined : e.lang,
        finish: hidden.has('finish') ? undefined : e.finish,
      }));
  }, [items, cards, localNames, cardLang, hideKey]);
  // One card alone gets a picture that fills the image.
  const single = entries.length === 1;

  // The sale total only makes sense when every card has a price.
  const total = entries.reduce((a, e) => a + (e.price ?? 0) * e.qty, 0);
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
  // Once the person edits the text, it is theirs: later data must not overwrite it.
  const edited = useRef(false);

  // Rarity and set name come with the full card details, which may still be loading.
  useEffect(() => {
    ensureDetails(entries.map((e) => e.card));
  }, [entries]);
  useEffect(() => {
    if (!edited.current) setMessage(buildMessage(kind));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, hideKey]);

  // Offered cards that a built deck would miss.
  const usage = useDeckUsage();
  const decks = useStore((s) => s.decks);
  const fromDecks = useMemo(() => {
    const ids = new Set(entries.map((e) => e.card.id));
    const names = new Set<string>();
    const cardsHit = new Set<string>();
    for (const d of decks) {
      for (const [cardId, use] of usage.get(d.id) ?? []) {
        const qty = d.cards.find((c) => c.cardId === cardId)?.qty ?? 0;
        if (ids.has(cardId) && use.trade > 0 && use.avail < qty) {
          names.add(d.name);
          cardsHit.add(cardId);
        }
      }
    }
    return { decks: Array.from(names), cards: cardsHit.size };
  }, [entries, usage, decks]);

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
  const pages: Entry[][] = [];
  if (split) for (let i = 0; i < entries.length; i += perImage) pages.push(entries.slice(i, i + perImage));
  else pages.push(entries.slice(0, MAX_IN_IMAGE));
  const most = Math.max(...pages.map((pg) => pg.length));
  const cols = most <= 4 ? 2 : most <= 12 ? 3 : 4;
  const imgW = width - 40;
  const gap = 10;
  const tileW = single ? Math.round((imgW - 32) * 0.64) : Math.floor((imgW - 32 - gap * (cols - 1)) / cols);
  const img = IMAGE_THEMES[imageTheme];
  const accent = (imageTheme === 'light' ? ACCENT_LIGHT : ACCENT)[kind];

  // The small line under the name of a card in the image: its code and what is said about the copy.
  const tileLine = (e: Entry) =>
    [shows('code') ? cardCode(e.card) : '', kind === 'want' ? '' : kind === 'have' ? (e.lang ?? '') : offerDetails({ finish: e.finish, lang: e.lang, condition: e.condition })]
      .filter(Boolean)
      .join(' · ');

  const capture = async () => {
    const uris: string[] = [];
    for (let i = 0; i < pages.length; i++) {
      const view = shots.current[i];
      if (view) uris.push(await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile' }));
    }
    return uris;
  };

  const send = async (whatsapp: boolean) => {
    setBusy(whatsapp ? 'wa' : 'other');
    try {
      const uris = await capture();
      const message = outgoing;
      if (message) await Clipboard.setStringAsync(message);
      // One image goes as `url`; several go together as `urls`, which Android delivers as an album.
      const files = uris.length > 1 ? { urls: uris } : { url: uris[0] };
      if (whatsapp) {
        try {
          await RNShare.shareSingle({ social: Social.Whatsapp, ...files, type: 'image/png', message, filename: 'pokedeck.png' });
        } catch {
          await RNShare.open({ ...files, type: 'image/png', message, failOnCancel: false });
        }
      } else {
        await RNShare.open({ ...files, type: 'image/png', message, failOnCancel: false });
      }
      if (message) toast(uris.length > 1 ? 'A mensagem foi copiada: cole na conversa depois das imagens.' : 'A mensagem também foi copiada, é só colar se precisar.', true);
    } catch (e) {
      alert('Não deu para compartilhar', (e as Error).message);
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

  const setQty = (at: number, qty: number) => setItems(items.map((it, i) => (i === at ? { ...it, qty } : it)).filter((it) => it.qty > 0));
  const onTile = (e: Entry) =>
    menu(local.name(e.card), [
      { text: 'Mais uma', icon: 'plus', onPress: () => setQty(e.at, e.qty + 1) },
      ...(e.qty > 1 ? [{ text: 'Menos uma', icon: 'minus' as const, onPress: () => setQty(e.at, e.qty - 1) }] : []),
      { text: 'Tirar da lista', icon: 'trash', style: 'destructive', onPress: () => setQty(e.at, 0) },
    ], `${cardCode(e.card)} · ${e.qty} nesta lista. Muda só o que vai ser enviado.`);
  const add = (card: Card) => {
    // A plain copy joins the entry of the same card that says nothing about language or condition.
    const i = items.findIndex((it) => it.cardId === card.id && !it.lang && !it.condition && !it.finish);
    setItems(i >= 0 ? items.map((it, j) => (j === i ? { ...it, qty: it.qty + 1 } : it)) : [...items, { cardId: card.id, qty: 1 }]);
    toast(`${card.name} entrou na lista`);
  };

  const proxy = () => navigation.navigate('Proxy', { title, items: entries.map((e) => ({ cardId: e.card.id, qty: e.qty })) });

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

        {!entries.length ? (
          <Empty icon="share" title="Nenhuma carta para compartilhar" text="Marque cartas como Quero ou para troca e venda primeiro, ou adicione aqui.">
            <Button small label="Adicionar carta" icon="plus" onPress={() => setAdding(true)} />
            {changed[kind] ? <Button small label="Voltar à original" variant="secondary" onPress={resetItems} /> : null}
          </Empty>
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label="Procurando" color="blue" active={kind === 'want'} onPress={() => switchKind('want')} />
              <Chip label="Para troca" color="orange" active={kind === 'trade'} onPress={() => switchKind('trade')} />
              <Chip label="Vendendo" color="green" active={kind === 'sell'} onPress={() => switchKind('sell')} />
              <Chip label="Tenho" active={kind === 'have'} onPress={() => switchKind('have')} />
            </View>
            {offering && fromDecks.cards ? (
              <View style={{ backgroundColor: p.warnBg, borderRadius: 12, padding: 10 }}>
                <Text style={{ color: p.warnText, fontSize: 13 }}>
                  {`${fromDecks.cards} ${fromDecks.cards === 1 ? 'carta desta lista faz' : 'cartas desta lista fazem'} falta em ${fromDecks.decks.length === 1 ? 'um deck' : 'decks'} (${fromDecks.decks.join(', ')}). Se sair, o deck fica incompleto.`}
                </Text>
              </View>
            ) : null}
            {kind === 'sell' && shows('price') && !allPriced ? (
              <Muted>Algumas cartas estão sem preço. Abra a carta e preencha em "Para troca ou venda".</Muted>
            ) : null}

            {pages.map((pg, pi) => (
              <View
                key={pi}
                ref={(v) => {
                  shots.current[pi] = v;
                }}
                collapsable={false}
                style={{ width: imgW, backgroundColor: img.bg, borderRadius: 20, overflow: 'hidden', padding: 16, gap: 14 }}
              >
                <EnergyPattern color={img.pattern} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Logo size={34} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: HEADING, fontSize: 18, color: img.text }} numberOfLines={2}>
                      {title}
                    </Text>
                    <Text style={{ fontSize: 12, color: img.muted }}>
                      {pages.length > 1
                        ? `Imagem ${pi + 1} de ${pages.length} · ${count(entries.length, 'carta', 'cartas')}`
                        : single
                          ? [local.setName(entries[0].card.setId, entries[0].card.setName), printName(entries[0].card)].filter(Boolean).join(' · ')
                          : `${entries.reduce((a, e) => a + e.qty, 0)} cartas · ${entries.length} diferentes`}
                    </Text>
                  </View>
                  <View style={{ backgroundColor: accent, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: img.onAccent }}>{BADGE[kind]}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap, justifyContent: single ? 'center' : 'flex-start' }}>
                  {pg.map((e) => (
                    <Pressable key={`${e.card.id}|${pi}|${pg.indexOf(e)}`} onPress={() => onTile(e)} accessibilityLabel={`${local.name(e.card)} na lista`} style={{ width: tileW, gap: 3 }}>
                      <View>
                        <CardImage card={e.card} label={local.name(e.card)} quality={cols <= 3 ? 'high' : 'low'} style={{ borderRadius: 6 }} />
                        <View style={{ position: 'absolute', right: 4, top: 4, backgroundColor: accent, borderRadius: 999, minWidth: 24, height: 24, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ fontSize: 12, fontWeight: '800', color: img.onAccent }}>{e.qty}x</Text>
                        </View>
                      </View>
                      <Text numberOfLines={1} style={{ fontSize: cols >= 4 ? 9 : 11, fontWeight: '700', color: img.text }}>
                        {local.name(e.card)}
                      </Text>
                      {tileLine(e) ? (
                        <Text numberOfLines={1} style={{ fontSize: cols >= 4 ? 8 : 10, color: img.muted }}>
                          {tileLine(e)}
                        </Text>
                      ) : null}
                      {offering && e.price ? (
                        <Text numberOfLines={1} style={{ fontSize: cols >= 4 ? 10 : 12, fontWeight: '800', color: accent }}>
                          {fmtBRL(e.price)}
                        </Text>
                      ) : null}
                    </Pressable>
                  ))}
                </View>
                {!split && entries.length > MAX_IN_IMAGE ? (
                  <Text style={{ fontSize: 12, color: img.muted }}>e mais {entries.length - MAX_IN_IMAGE} cartas na mensagem</Text>
                ) : null}
                {/* The total and the legend close the list, so they go on the last image only. */}
                {pi === pages.length - 1 && kind === 'sell' && allPriced ? (
                  <Text style={{ fontFamily: HEADING, fontSize: 15, color: img.text, textAlign: 'right' }}>Total: {fmtBRL(total)}</Text>
                ) : null}
                {pi === pages.length - 1 && legend ? <Text style={{ fontSize: 11, color: img.muted }}>{legend}</Text> : null}
              </View>
            ))}

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Muted style={{ flex: 1 }}>Toque numa carta para tirar da lista ou mudar a quantidade.</Muted>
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
                style={{ height: 46, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.bg, color: p.text, paddingHorizontal: 14, fontSize: 15 }}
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

            <Button label="Enviar no WhatsApp" icon="share" variant="accent" loading={busy === 'wa'} onPress={() => send(true)} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label="Outros apps" icon="share" variant="secondary" style={{ flex: 1 }} loading={busy === 'other'} onPress={() => send(false)} />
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
                    alert('Não deu para compartilhar a foto', (e as Error).message);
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
      <CardPicker visible={adding} hint="Toque para pôr uma cópia na lista." onPick={add} onClose={() => setAdding(false)} />
    </Screen>
  );
}
