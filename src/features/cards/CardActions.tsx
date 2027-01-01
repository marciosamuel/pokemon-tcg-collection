import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { langForDb } from '../../data/tcgdex';
import { useLocalName } from '../../data/local';
import { cardCode, count, fmtBRL } from '../../lib/format';
import { navigation } from '../../navigation';
import { useStore } from '../../store';
import type { Card, Lang } from '../../types';
import { menu, toast, toastUndo, type DialogAction } from '../../ui/Dialog';
import { tick, thud } from '../../ui/haptics';
import { Icon, type IconName } from '../../ui/Icon';
import { Sheet, SheetAction } from '../../ui/Sheet';
import { HEADING, TYPE_COLORS, usePalette } from '../../ui/theme';
import { radius, space, type as text } from '../../ui/tokens';
import { CardImage, Stepper } from '../../ui/ui';
import { useOwnedPrintCounts } from '../../hooks';
import { printQty } from '../decks/deckPrints';
import { isReady } from '../decks/deckState';
import { useQuotes } from '../quotes/quotes';
import { arrive } from '../collection/arrival';
import { isBasicEnergy } from './cardFilters';
import { FOIL_LABELS, printLabel } from './finishes';
import { MARKS, TERMS } from '../../ui/terms';

type Request = {
  card: Card;
  /** Opens the page of the card from where it was pressed, so the arrows there follow that list. */
  openCard: () => void;
  /** What only makes sense where the card was pressed (a pocket of a binder, a line of a deck). */
  extra: DialogAction[];
  /** The language a new copy is marked in, when the place the card was pressed says one. */
  lang?: Lang;
};

let show: ((r: Request | null) => void) | null = null;

/**
 * The one sheet of actions of a card, the same wherever a card is held: how many copies there are,
 * wanted and offered, and the ways out to a deck, a binder, the price and a share.
 */
export function openCardActions(card: Card, openCard: () => void, extra: DialogAction[] = [], lang?: Lang) {
  thud();
  show?.({ card, openCard, extra, lang });
}

/** A count with its name and what it means, and the two buttons that change it. */
function Row({ icon, title, hint, onHint, value, onChange, label }: { icon: IconName; title: string; hint?: string; /** Makes the hint a button. It keeps its line, so nothing moves under the finger. */ onHint?: () => void; value: number; onChange: (v: number) => void; label: string }) {
  const p = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.md }}>
      <Icon name={icon} size={18} color={p.muted} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: p.text, fontSize: text.body, fontWeight: '600' }}>{title}</Text>
        {hint && onHint ? (
          <Pressable accessibilityRole="button" accessibilityLabel={hint} onPress={onHint} hitSlop={{ top: 6, bottom: 12, left: 36, right: 4 }} style={({ pressed }) => ({ alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1 })}>
            <Text numberOfLines={1} style={{ color: p.link, fontSize: text.small, fontWeight: '700' }}>{hint}</Text>
          </Pressable>
        ) : hint ? <Text style={{ color: p.muted, fontSize: text.small }}>{hint}</Text> : null}
      </View>
      <Stepper value={value} onChange={onChange} label={label} />
    </View>
  );
}

/** One of the ways out, side by side at the bottom of the sheet. */
function Way({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minHeight: 64, borderRadius: radius.md, borderWidth: 1, borderColor: p.border, backgroundColor: pressed ? p.surface2 : p.bg, alignItems: 'center', justifyContent: 'center', gap: space.xs })}
    >
      <Icon name={icon} size={18} color={p.link} />
      <Text numberOfLines={1} style={{ color: p.text, fontSize: text.small, fontWeight: '600' }}>
        {label}
      </Text>
    </Pressable>
  );
}

function Content({ request, close }: { request: Request; close: () => void }) {
  const p = usePalette();
  const { extra, openCard } = request;
  // The card as the store knows it now: its details may have arrived after the press.
  const card = useStore((s) => s.cards[request.card.id]) ?? request.card;
  const name = useLocalName(card);
  const defaultLang = useStore((s) => s.settings.defaultLang);
  const lang = request.lang ?? langForDb(card.db) ?? defaultLang;
  const owned = useStore((s) => s.owned);
  const want = useStore((s) => s.states[card.id]?.want ?? 0);
  const coming = useStore((s) => s.states[card.id]?.coming ?? 0);
  const decks = useStore((s) => s.decks);
  const printCounts = useOwnedPrintCounts();
  const lists = useStore((s) => s.lists);
  const inLists = useStore((s) => s.states[card.id]?.lists);
  const brl = useQuotes((s) => s.liga[card.id]?.brl);

  const mine = Object.values(owned).filter((o) => o.cardId === card.id && o.qty > 0);
  const have = mine.reduce((a, o) => a + o.qty, 0);
  const trade = mine.reduce((a, o) => a + o.trade, 0);
  const endless = isBasicEnergy(card);
  const inDecks = decks.filter((d) => printQty(d, card.id, printCounts) > 0).length;
  const open = decks.filter((d) => !isReady(d));
  const binders = lists.filter((l) => (l.kind ?? 'custom') === 'custom');
  const typeName = TYPE_COLORS.find((t) => t.key === card.types?.[0])?.label;
  const finish = printLabel(card) ?? (card.foil ? FOIL_LABELS[card.foil] : undefined);

  const store = useStore.getState;
  const setHave = (next: number) => {
    tick();
    if (next > have) {
      store().upsertCards([card]);
      return store().addOwned(card.id, lang, next - have);
    }
    // Copies come off the language new ones go to first, then whichever still holds one.
    let left = have - next;
    for (const o of [...mine].sort((a, b) => Number(b.lang === lang) - Number(a.lang === lang))) {
      const take = Math.min(left, o.qty);
      if (take) store().addOwned(card.id, o.lang, -take);
      left -= take;
      if (!left) break;
    }
  };
  const setWant = (next: number) => {
    tick();
    store().upsertCards([card]);
    store().setWant(card.id, next);
  };
  const setComing = (next: number) => {
    tick();
    store().upsertCards([card]);
    store().setComing(card.id, next);
  };
  const setTrade = (next: number) => {
    if (next > trade) {
      // A copy offered is a copy owned: it comes from one that is not offered yet.
      const free = mine.find((o) => o.qty > o.trade);
      if (!free) return toast('Adicione a carta à coleção antes de oferecer para troca.');
      tick();
      return store().addTrade(card.id, free.lang, 1);
    }
    const offered = mine.find((o) => o.trade > 0);
    if (offered) {
      tick();
      store().addTrade(card.id, offered.lang, -1);
    }
  };
  // Leaves the sheet before going anywhere: a screen or a menu must not open under it.
  const leave = (then: () => void) => () => {
    close();
    then();
  };
  const toDeck = () =>
    menu(
      `${name} em qual deck?`,
      open.map((d) => ({
        text: d.name,
        icon: 'decks' as const,
        onPress: () => {
          const cur = printQty(d, card.id, printCounts);
          store().upsertCards([card]);
          store().setDeckQty(d.id, card.id, cur + 1);
          tick();
          toast(`${name}: ${cur + 1} em ${d.name}`);
        },
      })),
    );
  const toBinder = () =>
    menu(
      `${name} em qual fichário?`,
      binders.map((l) => {
        const on = !!inLists?.includes(l.id);
        return {
          text: `${on ? '✓ ' : ''}${l.name}`,
          icon: 'book' as const,
          onPress: () => {
            store().upsertCards([card]);
            store().toggleList(card.id, l.id, !on);
            toast(on ? `${name} saiu de ${l.name}` : `${name} em ${l.name}`);
          },
        };
      }),
    );

  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', gap: space.md, paddingHorizontal: space.sm }}>
        <View style={{ width: 64 }}>
          <CardImage card={card} label={name} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={2} style={{ fontFamily: HEADING, fontSize: text.h2, color: p.text }}>
            {name}
          </Text>
          <Text style={{ color: p.muted, fontSize: text.small }}>
            {[cardCode(card), card.regulationMark ? `marca ${card.regulationMark}` : '', typeName, finish].filter(Boolean).join(' · ')}
          </Text>
          <Text style={{ color: p.muted, fontSize: text.small }}>
            {[brl ? `${fmtBRL(brl)} na Liga` : 'Sem cotação', inDecks ? `Em ${count(inDecks, 'deck', 'decks')}` : ''].filter(Boolean).join(' · ')}
          </Text>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={leave(openCard)} style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32 }}>
            <Text style={{ color: p.link, fontSize: text.label, fontWeight: '700' }}>Abrir a carta</Text>
            <Icon name="chevron" size={14} color={p.link} />
          </Pressable>
        </View>
      </View>

      <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: p.border, backgroundColor: p.bg, paddingVertical: space.xs }}>
        {endless ? (
          <View style={{ minHeight: 52, paddingHorizontal: space.md, justifyContent: 'center' }}>
            <Text style={{ color: p.text, fontSize: text.body, fontWeight: '600' }}>Na coleção ∞</Text>
            <Text style={{ color: p.muted, fontSize: text.small }}>Energia básica normal não precisa ser contada.</Text>
          </View>
        ) : (
          <Row icon={MARKS.have} title={TERMS.have} hint={`Novas cópias entram em ${lang}`} value={have} onChange={setHave} label="na coleção" />
        )}
        <Row icon={MARKS.want} title={TERMS.want} value={want} onChange={setWant} label="na lista de desejos" />
        {endless ? null : (
          <Row
            icon={MARKS.coming}
            title={TERMS.coming}
            hint={coming ? (coming === 1 ? 'Marcar que chegou' : `Marcar que as ${coming} chegaram`) : 'Comprei, não chegou'}
            // The notice with the undo shows on the screen, under this sheet.
            onHint={coming ? leave(() => toastUndo(`${name}: ${coming === 1 ? '1 cópia foi' : `${coming} cópias foram`} para a coleção`, arrive([card], lang))) : undefined}
            value={coming}
            onChange={setComing}
            label="a caminho"
          />
        )}
        <Row icon={MARKS.trade} title={TERMS.trade} hint={trade ? 'Condição e preço na página da carta' : undefined} value={trade} onChange={setTrade} label="Para troca ou venda" />
      </View>

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {open.length ? <Way icon="decks" label="Deck" onPress={leave(toDeck)} /> : null}
        {binders.length ? <Way icon="book" label="Fichário" onPress={leave(toBinder)} /> : null}
        <Way icon="dollar" label="Cotar" onPress={leave(() => navigation.navigate('LigaQuote', { cardId: card.id }))} />
        <Way
          icon="share"
          label="Enviar"
          onPress={leave(() => {
            store().upsertCards([card]);
            navigation.navigate('Share', { kind: have ? 'have' : 'want', title: name, items: [{ cardId: card.id, qty: Math.max(1, have ? have : want) }] });
          })}
        />
      </View>

      {extra.length ? (
        <View>
          {extra.map((a) => (
            <SheetAction key={a.text} icon={a.icon ?? 'chevron'} text={a.text} destructive={a.style === 'destructive'} onPress={leave(() => a.onPress?.())} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Mounted once, at the root of the app. */
export function CardActionsHost() {
  const [request, setRequest] = useState<Request | null>(null);
  useEffect(() => {
    show = setRequest;
    return () => {
      show = null;
    };
  }, []);
  const close = () => setRequest(null);
  return (
    <Sheet visible={!!request} onClose={close}>
      {request ? <Content request={request} close={close} /> : null}
    </Sheet>
  );
}
