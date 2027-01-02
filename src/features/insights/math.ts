import type { Deck, Opening } from '../../types';
import type { History, PricePoint, ValuePoint } from './history';

/** The sums behind the charts. Plain data and arithmetic, checked by `npm test`. */

export const MONEY_KINDS = [
  { key: 'cards', label: 'Cartas', plural: 'Cartas avulsas' },
  { key: 'booster', label: 'Booster', plural: 'Boosters' },
  { key: 'shipping', label: 'Frete', plural: 'Frete' },
  { key: 'entry', label: 'Inscrição', plural: 'Inscrições' },
  { key: 'gear', label: 'Acessório', plural: 'Acessórios' },
  { key: 'other', label: 'Outro', plural: 'Outros' },
] as const;
export type MoneyKind = (typeof MONEY_KINDS)[number]['key'];

/** Money that went out (`spent`) or came in (`sold`), in BRL. */
export type Money = { id: string; side: 'spent' | 'sold'; kind: MoneyKind; amount: number; at: number; note?: string };

export type Outcome = 'win' | 'tie' | 'loss';
export type Round = { foe: string; result: Outcome };
export type Tournament = { id: string; at: number; /** The deck in the app, while it exists; the name stays when it is gone. */ deckId?: string; deckName: string; entry?: number; rounds: Round[] };

const round = (v: number) => Math.round(v * 100) / 100;
const DAY = 24 * 60 * 60 * 1000;

/** Everything that moved money: what was written down, the boosters opened and the tournament entries. */
export function allMoney(money: Money[], openings: Pick<Opening, 'id' | 'cost' | 'at' | 'setName' | 'boosters'>[], tournaments: Tournament[]): Money[] {
  return [
    ...money,
    ...openings.filter((o) => o.cost).map((o): Money => ({ id: `opening:${o.id}`, side: 'spent', kind: 'booster', amount: o.cost!, at: o.at, note: o.boosters?.map((b) => b.setName).join(' + ') || o.setName })),
    ...tournaments.filter((t) => t.entry).map((t): Money => ({ id: `tournament:${t.id}`, side: 'spent', kind: 'entry', amount: t.entry!, at: t.at, note: t.deckName })),
  ].sort((a, b) => b.at - a.at);
}

export const totalOf = (money: Money[], side: Money['side'], since = 0): number => round(money.reduce((a, m) => a + (m.side === side && m.at >= since ? m.amount : 0), 0));

export type Balance = { since: number; spent: number; sold: number; grew: number; result: number };

/**
 * Profit or loss since the app began to keep the value of the collection: what was sold and what
 * the collection grew, less what was spent. Money from before that day is left out, because what
 * it bought is already in the first value; so are first prices of cards that were already there.
 */
export function balance(h: Pick<History, 'days' | 'since'>, money: Money[]): Balance | undefined {
  const first = h.days[0];
  const last = h.days[h.days.length - 1];
  if (!first) return undefined;
  const start = new Date(h.since);
  start.setHours(0, 0, 0, 0);
  const since = start.getTime();
  const spent = totalOf(money, 'spent', since);
  const sold = totalOf(money, 'sold', since);
  const grew = round(last.value - first.value - (last.found - first.found));
  return { since, spent, sold, grew, result: round(sold + grew - spent) };
}

export type Month = { key: string; label: string; amount: number };
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const MONTH_NAMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/** What was spent in each of the last `n` months, the months with nothing included. */
export function byMonth(money: Money[], now: number, n = 6): Month[] {
  const today = new Date(now);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - (n - 1 - i), 1);
    const amount = money.reduce((a, m) => {
      const at = new Date(m.at);
      return a + (m.side === 'spent' && at.getFullYear() === d.getFullYear() && at.getMonth() === d.getMonth() ? m.amount : 0);
    }, 0);
    return { key: `${d.getFullYear()}-${d.getMonth()}`, label: MONTHS[d.getMonth()], amount: round(amount) };
  });
}

/** What was spent on each kind of thing, the largest first. */
export function byKind(money: Money[]): { key: MoneyKind; label: string; amount: number }[] {
  return MONEY_KINDS.map((k) => ({ key: k.key, label: k.plural, amount: totalOf(money.filter((m) => m.kind === k.key), 'spent') }))
    .filter((k) => k.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}

export type Score = { name: string; win: number; tie: number; loss: number; total: number; /** Wins out of the matches played, 0 to 1. */ rate: number };

const score = (name: string, rounds: Round[]): Score => {
  const n = (r: Outcome) => rounds.filter((x) => x.result === r).length;
  const win = n('win');
  return { name, win, tie: n('tie'), loss: n('loss'), total: rounds.length, rate: rounds.length ? win / rounds.length : 0 };
};

export const scoreAll = (t: Tournament[]): Score => score('', t.flatMap((x) => x.rounds));

/** Names that differ only in capitals or spaces are one deck; the spelling used last is shown. */
const sameName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

function grouped(rows: { id: string; name: string; round: Round }[]): Score[] {
  const groups = new Map<string, { name: string; rounds: Round[] }>();
  for (const r of rows) {
    const g = groups.get(r.id) ?? { name: r.name, rounds: [] };
    g.name = r.name.trim().replace(/\s+/g, ' ');
    g.rounds.push(r.round);
    groups.set(r.id, g);
  }
  return Array.from(groups.values()).map((g) => score(g.name, g.rounds));
}

const byDate = (t: Tournament[]) => [...t].sort((a, b) => a.at - b.at);

/** How each deck did, the best rate first. A deck renamed in the app goes by its name now. */
export function byDeck(t: Tournament[], decks: Pick<Deck, 'id' | 'name'>[]): Score[] {
  const named = new Map(decks.map((d) => [d.id, d.name]));
  return grouped(byDate(t).flatMap((x) => {
    const name = (x.deckId && named.get(x.deckId)) || x.deckName;
    return x.rounds.map((r) => ({ id: sameName(name), name, round: r }));
  })).sort((a, b) => b.rate - a.rate || b.total - a.total);
}

/** How the matches went against each deck, the ones met the most first. */
export const byFoe = (t: Tournament[]): Score[] =>
  grouped(byDate(t).flatMap((x) => x.rounds.filter((r) => r.foe.trim()).map((r) => ({ id: sameName(r.foe), name: r.foe, round: r })))).sort((a, b) => b.total - a.total || a.rate - b.rate);

/** Matches it takes for a rate to be put in a title. */
export const ENOUGH = 3;

/** The foe that wins the most of its matches, among the ones met often enough. */
export const worstFoe = (foes: Score[]): Score | undefined =>
  foes.filter((f) => f.total >= ENOUGH && f.loss > f.win).sort((a, b) => b.loss / b.total - a.loss / a.total || b.total - a.total)[0];

/** The days from `since` on, with the last one before it as the place the line starts. */
export function daysFrom(days: ValuePoint[], since: string): ValuePoint[] {
  const i = days.findIndex((d) => d.day >= since);
  if (i < 0) return days.slice(-1);
  return days.slice(i > 0 && days[i].day > since ? i - 1 : i);
}

export type Shift = { total: number; /** What prices did. */ market: number; /** Cards that came in or left. */ cards: number; /** Better readings and first prices of old cards: no gain and no loss. */ fixed: number };

/** Why the value changed between the first and the last of these days. */
export function shift(days: ValuePoint[]): Shift | undefined {
  if (days.length < 2) return undefined;
  const a = days[0];
  const b = days[days.length - 1];
  const total = round(b.value - a.value);
  const market = round(b.moved - a.moved);
  const fixed = round(b.fixed - a.fixed + b.found - a.found);
  return { total, market, fixed, cards: round(total - market - fixed) };
}

export type Mover = { cardId: string; from: number; to: number };

/** The owned cards whose price changed the most in BRL since `since`, up or down. Estimates are left out. */
export function movers(prices: Record<string, PricePoint[]>, owned: Set<string>, since: number, n = 4): Mover[] {
  const out: Mover[] = [];
  for (const id of owned) {
    const exact = prices[id]?.filter((p) => !p[2]);
    if (!exact || exact.length < 2) continue;
    const to = exact[exact.length - 1];
    if (to[0] < since) continue;
    let from = exact[0];
    for (const p of exact) if (p[0] <= since) from = p;
    if (from !== to && from[1] !== to[1]) out.push({ cardId: id, from: from[1], to: to[1] });
  }
  return out.sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from)).slice(0, n);
}

/** The share of the value held by the `n` cards worth the most, 0 to 1. */
export function topShare(values: number[], n = 10): number {
  const total = values.reduce((a, v) => a + v, 0);
  if (!total) return 0;
  return [...values].sort((a, b) => b - a).slice(0, n).reduce((a, v) => a + v, 0) / total;
}

/**
 * Copies nothing is waiting for: past the four a deck can take, or all of them when the card is in
 * no deck and in no binder. Copies already offered for trade are not counted again.
 */
export function spareCopies(qty: number, trade: number, inDecks: number, inBinder: boolean): number {
  const keep = inDecks || inBinder ? Math.max(4, inDecks) : 0;
  return Math.max(0, qty - trade - keep);
}

/** "09/12/2026" (or "9/12", of the year `now` is in) at noon, as a time; undefined when it is no date. */
export function parseDay(text: string, now: number): number | undefined {
  const m = text.trim().match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/);
  if (!m) return undefined;
  const y = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : new Date(now).getFullYear();
  const d = new Date(y, Number(m[2]) - 1, Number(m[1]), 12);
  return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[1]) ? d.getTime() : undefined;
}

export function fmtDay(at: number): string {
  const d = new Date(at);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export const daysAgo = (now: number, n: number) => now - n * DAY;
