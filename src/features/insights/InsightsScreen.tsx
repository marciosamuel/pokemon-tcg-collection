import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ROTATING_NEXT } from '../../data/setCodes';
import { useLocalNames } from '../../data/local';
import { useDeckCounts, useListProgress, useOwnedIndex } from '../../hooks';
import { cardCode, count, fmtBRL } from '../../lib/format';
import type { StackProps } from '../../navigation';
import { useStore } from '../../store';
import type { Card, UserList } from '../../types';
import { toast } from '../../ui/Dialog';
import { CoverStatusBar, useCoverScroll } from '../../ui/CoverStatusBar';
import { Icon } from '../../ui/Icon';
import { Scene } from '../../ui/Scene';
import type { SceneKey } from '../../ui/scenes';
import { DISPLAY, HEADING, TYPE_COLORS, usePalette } from '../../ui/theme';
import { GUTTER, radius, space, type as text } from '../../ui/tokens';
import { Button, Card_, Chip, Empty, H2, IconButton, Muted, Screen } from '../../ui/ui';
import { isBasicEnergy } from '../cards/cardFilters';
import { sortDecks } from '../decks/deckState';
import { openingTotals } from '../openings/openings';
import { useOpenings } from '../openings/store';
import { isExact, useQuotes } from '../quotes/quotes';
import { Bars, Columns, Keys, Ledger, LineChart, marks, Scores, Split } from './charts';
import { insightTabs, shareInsights } from './exportSheet';
import { dayOf } from './history';
import { allMoney, balance, byDeck, byFoe, byKind, byMonth, daysAgo, daysFrom, ENOUGH, fmtDay, MONEY_KINDS, MONTH_NAMES, movers, scoreAll, shift, spareCopies, topShare, totalOf, worstFoe, type Money, type Tournament } from './math';
import { MoneySheet } from './MoneySheet';
import { useRecords } from './records';
import { SpareSheet, type Spare } from './SpareSheet';
import { useHistory } from './store';
import { TournamentSheet } from './TournamentSheet';

export type InsightTab = 'value' | 'money' | 'tournaments' | 'cards';
const TABS: { key: InsightTab; label: string; scene: SceneKey }[] = [
  { key: 'value', label: 'Valor', scene: 'Dragon' },
  { key: 'money', label: 'Gastos', scene: 'Metal' },
  { key: 'tournaments', label: 'Torneios', scene: 'Fighting' },
  { key: 'cards', label: 'Cartas', scene: 'Psychic' },
];

const RANGES = [
  { label: '30 dias', days: 30 },
  { label: '6 meses', days: 182 },
  { label: 'Tudo', days: 0 },
];

const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmtBRL(Math.abs(v))}`;
const percent = (v: number) => `${Math.round(v * 100)}%`;

type Mine = { card: Card; qty: number; trade: number; price?: number };

/** The cards owned with their price, the ones worth the most first. */
function useMine(): Mine[] {
  const idx = useOwnedIndex();
  const cards = useStore((s) => s.cards);
  const liga = useQuotes((s) => s.liga);
  return useMemo(() => {
    const out: Mine[] = [];
    for (const [id, o] of idx) if (cards[id] && o.qty > 0) out.push({ card: cards[id], qty: o.qty, trade: o.trade, price: liga[id]?.brl });
    return out.sort((a, b) => (b.price ?? 0) * b.qty - (a.price ?? 0) * a.qty);
  }, [idx, cards, liga]);
}

/** Spare copies, counted for a card and its foil and stamped prints together, since they play as one. */
function useSpares(mine: Mine[]): Spare[] {
  const inDecks = useDeckCounts();
  const states = useStore((s) => s.states);
  const lists = useStore((s) => s.lists);
  return useMemo(() => {
    // A trade binder holds what is on offer: being in it does not keep a card.
    const kept = new Set(lists.filter((l) => l.kind !== 'trade').map((l) => l.id));
    const groups = new Map<string, Mine[]>();
    for (const m of mine) {
      if (isBasicEnergy(m.card)) continue;
      const base = m.card.origin ?? m.card.id;
      groups.set(base, [...(groups.get(base) ?? []), m]);
    }
    const out: Spare[] = [];
    for (const [base, prints] of groups) {
      const ids = new Set([base, ...prints.map((x) => x.card.id)]);
      const used = Array.from(ids).reduce((a, id) => a + Math.max(inDecks.get(id)?.ready ?? 0, inDecks.get(id)?.test ?? 0), 0);
      const binder = Array.from(ids).some((id) => states[id]?.lists.some((l) => kept.has(l)));
      let left = spareCopies(prints.reduce((a, x) => a + x.qty, 0), prints.reduce((a, x) => a + x.trade, 0), used, binder);
      // The best print is the one to keep, so the cheapest go first.
      for (const x of [...prints].sort((a, b) => (a.price ?? 0) - (b.price ?? 0))) {
        const n = Math.min(left, x.qty - x.trade);
        if (n <= 0) continue;
        left -= n;
        out.push({ card: x.card, qty: n, price: x.price });
      }
    }
    return out.sort((a, b) => (b.price ?? 0) * b.qty - (a.price ?? 0) * a.qty);
  }, [mine, inDecks, states, lists]);
}

type Head = { small: string; title: string; note: string };

function useMoney(): Money[] {
  const money = useRecords((s) => s.money);
  const tournaments = useRecords((s) => s.tournaments);
  const openings = useOpenings((s) => s.openings);
  return useMemo(() => allMoney(money, openings, tournaments), [money, openings, tournaments]);
}

/** The value of each day, today's as it is now and not as it was when the app opened. */
function useDays(total: number, now: number) {
  const h = useHistory();
  return useMemo(() => {
    const today = dayOf(now);
    const last = h.days[h.days.length - 1];
    if (!last) return h.days;
    const current = { ...last, day: today, value: total, moved: h.moved, fixed: h.fixed, found: h.found };
    return [...(last.day === today ? h.days.slice(0, -1) : h.days), current];
  }, [h, total, now]);
}

/** A row that says one thing and its amount. */
function Row({ title, note, value, hint, color, first, onPress }: { title: string; note: string; value: string; hint?: string; color?: string; first: boolean; onPress?: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, borderTopWidth: first ? 0 : 1, borderTopColor: p.border, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={{ color: p.text, fontSize: 15, fontWeight: '600' }}>
          {title}
        </Text>
        <Muted numberOfLines={1}>{note}</Muted>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Text style={{ color: p.text, fontSize: 15, fontWeight: '600' }}>{value}</Text>
        {hint ? <Text style={{ color: color ?? p.muted, fontSize: 13 }}>{hint}</Text> : null}
      </View>
      {onPress ? <Icon name="chevron" size={16} color={p.muted} /> : null}
    </Pressable>
  );
}

function ValueTab({ now, mine, total, days, navigation }: { now: number; mine: Mine[]; total: number; days: ReturnType<typeof useDays>; navigation: StackProps<'Insights'>['navigation'] }) {
  const p = usePalette();
  const m = marks(p);
  const prices = useHistory((s) => s.prices);
  const cards = useStore((s) => s.cards);
  const [range, setRange] = useState(1);
  const [open, setOpen] = useState(false);
  const spares = useSpares(mine);
  const spareValue = spares.reduce((a, s) => a + (s.price ?? 0) * s.qty, 0);
  const picked = RANGES[range].days;
  const shown = useMemo(() => (picked ? daysFrom(days, dayOf(daysAgo(now, picked))) : days), [days, picked, now]);
  const why = useMemo(() => shift(shown), [shown]);
  const local = useLocalNames();
  const moved = useMemo(() => movers(prices, new Set(mine.map((x) => x.card.id)), picked ? daysAgo(now, picked) : 0), [prices, mine, picked, now]);
  const share = topShare(mine.map((x) => (x.price ?? 0) * x.qty));
  const span = RANGES[range].label.toLowerCase();
  const when = picked ? `em ${span}` : 'desde o começo';
  const priced = mine.filter((x) => x.price).length;
  return (
    <>
      <Card_>
        <H2>Valor ao longo do tempo</H2>
        {shown.length > 1 ? (
          <LineChart
            points={shown.map((d) => ({ x: new Date(`${d.day}T12:00:00`).getTime(), value: d.value, says: d.day.split('-').reverse().join('/') }))}
            format={fmtBRL}
            from={shown[0].day.slice(5).split('-').reverse().join('/')}
            to={shown[shown.length - 1].day.slice(5).split('-').reverse().join('/')}
          />
        ) : (
          <Muted>{`O app anota o valor uma vez por dia em que você abre. O primeiro ponto é ${days.length ? 'o de hoje' : 'o do dia em que houver cartas'}; a linha aparece a partir do segundo dia.`}</Muted>
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {RANGES.map((r, i) => (
            <Chip key={r.label} label={r.label} active={range === i} onPress={() => setRange(i)} />
          ))}
        </View>
      </Card_>
      {why && (why.market || why.cards || why.fixed) ? (
        <Card_>
          <H2>{`Por que ${why.total >= 0 ? 'subiu' : 'caiu'} ${when}`}</H2>
          <Ledger
            rows={[
              { label: 'Preço das cartas', value: why.market, text: signed(why.market) },
              { label: 'Cartas que entraram ou saíram', value: why.cards, text: signed(why.cards) },
              ...(why.fixed ? [{ label: 'Preços acertados', value: why.fixed, text: signed(why.fixed) }] : []),
            ]}
          />
          {why.fixed ? <Muted>Preços acertados são de cartas que você já tinha e estavam sem preço, ou com preço aproximado.</Muted> : null}
        </Card_>
      ) : null}
      {moved.length ? (
        <Card_ style={{ gap: 4 }}>
          <H2>Cartas que mais mexeram</H2>
          {moved.map((x, i) => {
            const c = cards[x.cardId];
            const up = x.to > x.from;
            return <Row key={x.cardId} first={!i} title={local.name(c)} note={cardCode(c)} value={fmtBRL(x.to)} hint={`${up ? 'subiu' : 'caiu'} ${fmtBRL(Math.abs(x.to - x.from))}`} color={up ? p.success : p.danger} onPress={() => navigation.navigate('Card', { cardId: x.cardId })} />;
          })}
        </Card_>
      ) : null}
      {spares.length ? (
        <Card_>
          <H2>{spareValue ? `${fmtBRL(spareValue)} parados em cópias que sobram` : 'Você tem cópias que sobram'}</H2>
          <Muted>{`${count(spares.length, 'carta passa', 'cartas passam')} de 4 cópias ou ${spares.length === 1 ? 'está' : 'estão'} fora de todo deck e fichário. Dá para colocar para troca de uma vez.`}</Muted>
          <Button label={spares.length === 1 ? 'Ver a carta' : `Ver as ${spares.length} cartas`} variant="secondary" onPress={() => setOpen(true)} />
        </Card_>
      ) : null}
      {priced > 10 ? (
        <Card_>
          <H2>{`10 cartas são ${percent(share)} do valor`}</H2>
          <Split label={`${percent(share)} do valor em 10 cartas`} parts={[{ value: share, color: m.main }, { value: 1 - share, color: m.rest }]} />
          <Muted>{`${mine.slice(0, 3).map((x) => local.name(x.card)).join(', ')} puxam a lista. São as que mais compensa cotar de novo.`}</Muted>
        </Card_>
      ) : null}
      {!total ? <Button label="Cotar as cartas" icon="dollar" variant="accent" onPress={() => navigation.navigate('QuoteAll', { scope: 'missing' })} /> : null}
      {open ? <SpareSheet spares={spares} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function MoneyTab({ now, money, days, since, navigation }: { now: number; money: Money[]; days: ReturnType<typeof useDays>; since: number; navigation: StackProps<'Insights'>['navigation'] }) {
  const p = usePalette();
  const [sheet, setSheet] = useState<Money | 'new' | null>(null);
  const openings = useOpenings((s) => s.openings);
  const liga = useQuotes((s) => s.liga);
  const [all, setAll] = useState(false);
  const bal = useMemo(() => balance({ days, since }, money), [days, since, money]);
  const months = useMemo(() => byMonth(money, now), [money, now]);
  const kinds = useMemo(() => byKind(money), [money]);
  const paid = useMemo(() => openings.filter((o) => o.cost).map((o) => ({ cost: o.cost!, ...openingTotals(o, liga) })), [openings, liga]);
  const cost = paid.reduce((a, o) => a + o.cost, 0);
  const back = paid.reduce((a, o) => a + o.value, 0);
  const unpriced = paid.reduce((a, o) => a + o.cards - o.priced, 0);
  const top = Math.max(...months.map((x) => x.amount));
  const best = months.find((x) => x.amount === top);
  const busy = months.filter((x) => x.amount).length;
  const spent = kinds.reduce((a, k) => a + k.amount, 0);
  const freight = kinds.find((k) => k.key === 'shipping')?.amount ?? 0;
  const rows = all ? money : money.slice(0, 5);
  const change = (x: Money) => {
    // What came from somewhere else is changed there.
    if (x.id.startsWith('opening:')) navigation.navigate('Opening', { openingId: x.id.slice(8) });
    else if (x.id.startsWith('tournament:')) toast('Esta é a inscrição de um torneio. Mude na aba Torneios.');
    else setSheet(x);
  };
  return (
    <>
      <Button label="Registrar gasto ou venda" icon="plus" variant="accent" onPress={() => setSheet('new')} />
      {bal ? (
        <Card_>
          <H2>A conta</H2>
          <Ledger
            rows={[
              { label: 'Gastou', value: -bal.spent, text: signed(-bal.spent) },
              { label: 'Vendeu', value: bal.sold, text: signed(bal.sold) },
              { label: bal.grew < 0 ? 'Coleção encolheu' : 'Coleção cresceu', value: bal.grew, text: signed(bal.grew) },
            ]}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: p.border, paddingTop: 10 }}>
            <H2>Resultado</H2>
            <H2>{signed(bal.result)}</H2>
          </View>
          <Muted>{`Conta desde ${fmtDay(bal.since)}, quando o app começou a guardar o valor. Usa o preço NM da Liga; vendendo de verdade, costuma render menos.`}</Muted>
        </Card_>
      ) : null}
      {spent ? (
        <>
          <Card_>
            <H2>{busy > 1 && best ? `${MONTH_NAMES[Number(best.key.split('-')[1])]} foi o mês mais caro` : 'Gasto por mês'}</H2>
            <Columns rows={months} />
            <Muted>Últimos 6 meses, em reais.</Muted>
          </Card_>
          <Card_>
            <H2>Para onde foi o dinheiro</H2>
            <Bars rows={kinds.map((k) => ({ label: k.label, value: k.amount, text: fmtBRL(k.amount) }))} />
            {freight / spent >= 0.1 ? <Muted>{`De cada R$ 100, R$ ${Math.round((freight / spent) * 100)} foram de frete. Juntar pedidos na mesma loja reduz isso.`}</Muted> : null}
          </Card_>
        </>
      ) : null}
      {cost ? (
        <Card_>
          <H2>{`Booster devolveu ${percent(back / cost)} do que custou`}</H2>
          <Bars only={[1]} rows={[{ label: 'Pagou', value: cost, text: fmtBRL(cost) }, { label: 'Saiu em cartas', value: back, text: fmtBRL(back) }]} />
          <Muted>{`Das aberturas com valor pago.${unpriced ? ` ${count(unpriced, 'carta ainda está sem preço e não entrou', 'cartas ainda estão sem preço e não entraram')}.` : ''}`}</Muted>
          <Button label="Ver aberturas" variant="secondary" onPress={() => navigation.navigate('Openings')} />
        </Card_>
      ) : null}
      {money.length ? (
        <Card_ style={{ gap: 4 }}>
          <H2>Registros</H2>
          {rows.map((x, i) => (
            <Row
              key={x.id}
              first={!i}
              title={x.side === 'sold' ? 'Venda' : MONEY_KINDS.find((k) => k.key === x.kind)?.label ?? 'Gasto'}
              note={[fmtDay(x.at), x.note].filter(Boolean).join(' · ')}
              value={signed(x.side === 'sold' ? x.amount : -x.amount)}
              onPress={() => change(x)}
            />
          ))}
          {money.length > 5 ? <Button small label={all ? 'Mostrar menos' : `Ver os ${money.length}`} variant="ghost" onPress={() => setAll(!all)} /> : null}
        </Card_>
      ) : (
        <Empty icon="dollar" title="Nenhum gasto ainda" text="Registre a compra, o frete e as vendas. Boosters de Abrir booster e inscrições de torneio entram sozinhos." />
      )}
      {sheet ? <MoneySheet entry={sheet === 'new' ? null : sheet} onClose={() => setSheet(null)} /> : null}
    </>
  );
}

function TournamentsTab({ tournaments }: { tournaments: Tournament[] }) {
  const decks = useStore((s) => s.decks);
  const [sheet, setSheet] = useState<Tournament | 'new' | null>(null);
  const [all, setAll] = useState(false);
  const mine = useMemo(() => byDeck(tournaments, decks), [tournaments, decks]);
  const foes = useMemo(() => byFoe(tournaments), [tournaments]);
  const best = mine.find((d) => d.total >= ENOUGH);
  const worst = worstFoe(foes);
  const sorted = useMemo(() => [...tournaments].sort((a, b) => b.at - a.at), [tournaments]);
  const nameOf = (t: Tournament) => decks.find((d) => d.id === t.deckId)?.name ?? t.deckName;
  return (
    <>
      <Button label="Registrar torneio" icon="plus" variant="accent" onPress={() => setSheet('new')} />
      {mine.length ? (
        <Card_>
          <H2>{mine.length > 1 && best ? `${best.name} é o seu melhor deck` : 'Seus decks'}</H2>
          <Scores rows={mine.slice(0, 6)} />
        </Card_>
      ) : null}
      {foes.length ? (
        <Card_>
          <H2>{worst ? `${worst.name} é quem mais te vence` : 'Contra cada deck'}</H2>
          <Scores rows={foes.slice(0, 6)} />
          <Muted>Com menos de 10 partidas contra um deck, tome o número como pista, não como certeza.</Muted>
        </Card_>
      ) : null}
      {sorted.length ? (
        <Card_ style={{ gap: 4 }}>
          <H2>Últimos torneios</H2>
          {(all ? sorted : sorted.slice(0, 5)).map((t, i) => {
            const s = scoreAll([t]);
            return <Row key={t.id} first={!i} title={nameOf(t)} note={fmtDay(t.at)} value={`${s.win}V ${s.tie}E ${s.loss}D`} hint={count(s.total, 'rodada', 'rodadas')} onPress={() => setSheet(t)} />;
          })}
          {sorted.length > 5 ? <Button small label={all ? 'Mostrar menos' : `Ver os ${sorted.length}`} variant="ghost" onPress={() => setAll(!all)} /> : null}
        </Card_>
      ) : (
        <Empty icon="star" title="Nenhum torneio ainda" text="Registre rodada por rodada: contra quem foi e se deu V, E ou D. O app mostra com qual deck você vai melhor e quem mais te vence." />
      )}
      {sheet ? <TournamentSheet tournament={sheet === 'new' ? null : sheet} onClose={() => setSheet(null)} /> : null}
    </>
  );
}

/** Cards of each deck that carry a mark that rotates next. */
function useRotating() {
  const decks = useStore((s) => s.decks);
  const cards = useStore((s) => s.cards);
  return useMemo(
    () =>
      sortDecks(decks)
        .map((d) => ({
          id: d.id,
          name: d.name,
          total: d.cards.reduce((a, c) => a + c.qty, 0),
          out: d.cards.reduce((a, c) => a + (ROTATING_NEXT.includes(cards[c.cardId]?.regulationMark ?? '') ? c.qty : 0), 0),
        }))
        .filter((d) => d.out > 0)
        .sort((a, b) => b.out - a.out),
    [decks, cards],
  );
}

/** How far a binder is and what the cards that lack would cost, by the quotes the person has. */
function BinderLine({ list, onPress, first }: { list: UserList; onPress: () => void; first: boolean }) {
  const p = usePalette();
  const m = marks(p);
  const [owned, total] = useListProgress(list);
  const states = useStore((s) => s.states);
  const idx = useOwnedIndex();
  const liga = useQuotes((s) => s.liga);
  const lack = useMemo(() => Object.entries(states).filter(([id, st]) => st.lists.includes(list.id) && !(idx.get(id)?.qty ?? 0)).map(([id]) => id), [states, idx, list.id]);
  if (!total) return null;
  const priced = lack.filter((id) => liga[id]);
  const missing = total - owned;
  const price = priced.reduce((a, id) => a + liga[id].brl, 0);
  const says = !missing ? 'Completo' : `${missing === 1 ? 'Falta 1' : `Faltam ${missing}`}${priced.length ? `, ${priced.length === missing ? '' : `${priced.length} com preço: `}${fmtBRL(price)}` : ''}`;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ gap: 6, paddingTop: first ? 0 : 6, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text numberOfLines={1} style={{ flex: 1, color: p.text, fontSize: 15, fontWeight: '600' }}>
          {list.name}
        </Text>
        <Text style={{ color: p.text, fontSize: 14 }}>{percent(owned / total)}</Text>
      </View>
      <Split label={`${owned} de ${total}`} parts={[{ value: owned, color: m.main }, { value: missing, color: m.rest }]} />
      <Muted>{says}</Muted>
    </Pressable>
  );
}

function CardsTab({ mine, rotating, navigation }: { mine: Mine[]; rotating: ReturnType<typeof useRotating>; navigation: StackProps<'Insights'>['navigation'] }) {
  const p = usePalette();
  const m = marks(p);
  const lists = useStore((s) => s.lists);
  const types = useMemo(() => {
    const n = new Map<string, number>();
    for (const x of mine) {
      if (x.card.category && x.card.category !== 'Pokemon') continue;
      const label = TYPE_COLORS.find((t) => t.key === x.card.types?.[0])?.label;
      if (label) n.set(label, (n.get(label) ?? 0) + x.qty);
    }
    return Array.from(n, ([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  }, [mine]);
  // A trade binder has nothing to complete.
  const shownLists = lists.filter((l) => l.kind !== 'trade').slice(0, 8);
  return (
    <>
      {rotating.length ? (
        <Card_>
          <H2>{rotating.length > 1 ? `${rotating[0].name} é o que mais perde` : 'O que sai na rotação'}</H2>
          <Keys items={[[m.main, 'Sai na rotação'], [m.rest, 'Continua']]} />
          {rotating.slice(0, 6).map((d) => (
            <Pressable key={d.id} accessibilityRole="button" onPress={() => navigation.navigate('Deck', { deckId: d.id })} style={({ pressed }) => ({ gap: 6, paddingTop: 4, opacity: pressed ? 0.6 : 1 })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text numberOfLines={1} style={{ flex: 1, color: p.text, fontSize: 15, fontWeight: '600' }}>
                  {d.name}
                </Text>
                <Text style={{ color: p.text, fontSize: 14 }}>{`${d.out === 1 ? 'sai' : 'saem'} ${d.out} de ${d.total}`}</Text>
              </View>
              <Split label={`Saem ${d.out} de ${d.total}`} parts={[{ value: d.out, color: m.main }, { value: d.total - d.out, color: m.rest }]} />
            </Pressable>
          ))}
          <Muted>Se a carta ganhar nova impressão com marca mais recente, ela continua valendo.</Muted>
        </Card_>
      ) : null}
      {types.length ? (
        <Card_>
          <H2>{`${types[0].label} é o tipo que você mais tem`}</H2>
          <Bars only={[0]} rows={types.map((t) => ({ ...t, text: String(t.value) }))} />
          <Muted>Cópias de Pokémon que você tem.</Muted>
        </Card_>
      ) : null}
      {shownLists.length ? (
        <Card_>
          <H2>Seus fichários</H2>
          {shownLists.map((l, i) => (
            <BinderLine key={l.id} list={l} first={!i} onPress={() => navigation.navigate('Binder', { listId: l.id })} />
          ))}
        </Card_>
      ) : null}
    </>
  );
}

/** What the collection is worth, what it cost, how the decks did and what is in it, in charts. */
export function InsightsScreen({ navigation, route }: StackProps<'Insights'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<InsightTab>(route.params?.tab ?? 'value');
  const [busy, setBusy] = useState(false);
  const clock = useCoverScroll();
  const mine = useMine();
  const total = useMemo(() => Math.round(mine.reduce((a, x) => a + (x.price ?? 0) * x.qty, 0) * 100) / 100, [mine]);
  // The moment the screen was opened: what is recent does not change under the finger.
  const [now] = useState(Date.now);
  const days = useDays(total, now);
  const since = useHistory((s) => s.since);
  const money = useMoney();
  const tournaments = useRecords((s) => s.tournaments);
  const rotating = useRotating();
  const liga = useQuotes((s) => s.liga);

  const head = useMemo((): Head => {
    if (tab === 'value') {
      const priced = mine.filter((x) => x.price);
      const month = shift(daysFrom(days, dayOf(daysAgo(now, 30))));
      const about = priced.some((x) => !isExact(liga[x.card.id]));
      const moved = month && Math.abs(month.total) >= 0.01 ? `${month.total > 0 ? 'Subiu' : 'Caiu'} ${fmtBRL(Math.abs(month.total))} em 30 dias. ` : '';
      return { small: 'Sua coleção vale', title: total ? `${about ? '≈ ' : ''}${fmtBRL(total)}` : 'Ainda sem preço', note: `${moved}${priced.length} de ${count(mine.length, 'carta tem', 'cartas têm')} preço.` };
    }
    if (tab === 'money') {
      const b = balance({ days, since }, money);
      if (!money.length || !b) return { small: 'Gastos e vendas', title: 'Quanto a coleção custou', note: 'Registre o primeiro gasto para ver a conta.' };
      if (!b.spent && !b.sold) return { small: 'Gastos e vendas', title: `${fmtBRL(totalOf(money, 'spent'))} em gastos`, note: `O lucro ou prejuízo conta a partir de ${fmtDay(b.since)}.` };
      return {
        small: `Desde ${fmtDay(b.since)}`,
        title: b.result ? `${fmtBRL(Math.abs(b.result))} ${b.result > 0 ? 'de lucro' : 'no prejuízo'}` : 'Nem lucro nem prejuízo',
        note: `Você gastou ${fmtBRL(b.spent)} e a coleção ${b.grew < 0 ? 'encolheu' : 'cresceu'} ${fmtBRL(Math.abs(b.grew))}.`,
      };
    }
    if (tab === 'tournaments') {
      const s = scoreAll(tournaments);
      if (!s.total) return { small: 'Torneios', title: 'Como seus decks vão', note: 'Registre um torneio para começar.' };
      return { small: `${count(tournaments.length, 'torneio', 'torneios')}, ${count(s.total, 'partida', 'partidas')}`, title: `Você venceu ${percent(s.rate)}`, note: `${count(s.win, 'vitória', 'vitórias')}, ${count(s.tie, 'empate', 'empates')} e ${count(s.loss, 'derrota', 'derrotas')}.` };
    }
    const out = rotating.reduce((a, d) => a + d.out, 0);
    const copies = mine.reduce((a, x) => a + x.qty, 0);
    const small = `${count(copies, 'carta', 'cartas')}, ${count(mine.length, 'diferente', 'diferentes')}`;
    return out
      ? { small, title: `${count(out, 'carta dos seus decks sai', 'cartas dos seus decks saem')} na rotação`, note: `São as de marca ${ROTATING_NEXT.join(' e ')}, a próxima a sair do Standard.` }
      : { small, title: 'O que você tem', note: 'Nenhum deck seu tem carta que sai na próxima rotação.' };
  }, [tab, mine, total, days, since, money, tournaments, rotating, liga, now]);

  const share = async () => {
    setBusy(true);
    try {
      await shareInsights(
        insightTabs({
          cards: mine.map((x) => ({ name: x.card.name, code: cardCode(x.card), set: x.card.setName ?? '', qty: x.qty, price: x.price })),
          days,
          money,
          tournaments,
          balance: balance({ days, since }, money),
        }),
      );
    } catch {
      toast('Não foi possível criar a planilha.', true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <CoverStatusBar ink="#FFFFFF" gone={clock.gone} />
      {/* The panels with fields are opened from inside this list. Without "handled" here the first tap on one of their buttons would only close the keyboard. */}
      <ScrollView keyboardShouldPersistTaps="handled" {...clock.scroll} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        <View onLayout={clock.onLayout} style={{ backgroundColor: '#0B1024', minHeight: 272 + insets.top, paddingTop: insets.top + 12, paddingHorizontal: GUTTER, paddingBottom: 32 + space.lg, justifyContent: 'space-between', gap: space.xl }}>
          <Scene scene={TABS.find((t) => t.key === tab)!.scene} scrim />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <IconButton glass icon="back" label="Voltar" color="#FFFFFF" onPress={() => navigation.goBack()} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Exportar planilha"
              accessibilityState={{ busy }}
              disabled={busy}
              onPress={() => void share()}
              style={({ pressed }) => ({ height: 44, paddingHorizontal: 16, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(11,16,36,0.55)', opacity: pressed || busy ? 0.7 : 1 })}
            >
              <Icon name="upload" size={18} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '600' }}>Planilha</Text>
            </Pressable>
          </View>
          <View style={{ gap: 4 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 14 }}>{head.small}</Text>
            <Text accessibilityRole="header" adjustsFontSizeToFit numberOfLines={2} style={{ color: '#FFFFFF', fontFamily: DISPLAY, fontSize: head.title.length > 16 ? 27 : 38, lineHeight: head.title.length > 16 ? 32 : 44, letterSpacing: -0.5 }}>
              {head.title}
            </Text>
            <Text style={{ color: '#FFFFFF', fontSize: 14, lineHeight: 20 }}>{head.note}</Text>
          </View>
        </View>
        <View style={{ marginTop: -32, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.bg, paddingTop: space.lg, paddingHorizontal: GUTTER, gap: 14 }}>
          <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 4, gap: 2, borderRadius: radius.pill, backgroundColor: p.surface }}>
            {TABS.map((t) => {
              const on = t.key === tab;
              return (
                <Pressable key={t.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setTab(t.key)} style={{ flex: 1, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? p.text : 'transparent' }}>
                  <Text style={{ fontFamily: on ? HEADING : undefined, fontSize: text.label, fontWeight: '600', color: on ? p.bg : p.text }}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {tab === 'value' ? <ValueTab now={now} mine={mine} total={total} days={days} navigation={navigation} /> : null}
          {tab === 'money' ? <MoneyTab now={now} money={money} days={days} since={since} navigation={navigation} /> : null}
          {tab === 'tournaments' ? <TournamentsTab tournaments={tournaments} /> : null}
          {tab === 'cards' ? <CardsTab mine={mine} rotating={rotating} navigation={navigation} /> : null}
        </View>
      </ScrollView>
    </Screen>
  );
}
