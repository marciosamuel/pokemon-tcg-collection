import { useEffect, useMemo, useState } from 'react';
import { fetchCard, normName, searchByFilters, setIdFromCardId } from '../../data/tcgdex';
import { useStore } from '../../store';
import type { Card } from '../../types';
import { filterParams, inStandard, noCardFilters } from '../cards/cardFilters';
import { ensureDetails } from '../cards/details';
import { playKey, playName } from '../cards/versions';
import { baseId } from './deckPrints';

/**
 * What can be played in Standard. A card is legal by its regulation mark, and an old print is legal
 * too while the same card has a print with a mark of the format.
 */
const STANDARD = filterParams({ ...noCardFilters, standard: true });

let index: { at: number; names: Map<string, string[]>; sets: Set<string> } | null = null;
/** The names with a print of the format, and the expansions that have one. The answer of the database is kept for a while. */
async function standardIndex() {
  if (index && Date.now() - index.at < 60 * 60 * 1000) return index;
  const names = new Map<string, string[]>();
  const sets = new Set<string>();
  const briefs = await searchByFilters(STANDARD);
  // An empty answer is a failure of the database, not a format without cards.
  if (!briefs.length) throw new Error('TCGdex: no card of the format');
  for (const b of briefs) {
    const name = normName(b.name);
    names.set(name, [...(names.get(name) ?? []), b.id]);
    sets.add(setIdFromCardId(b.id));
  }
  index = { at: Date.now(), names, sets };
  return index;
}

/** A card with its text, from the collection when it was read before. */
async function read(id: string): Promise<Card> {
  const known = useStore.getState().cards[id];
  return known?.detailed && playKey(known) ? known : (await fetchCard(id)).card;
}

/** Runs `work` over a list a few at a time, so a long list does not hold what the screen is asking for. */
async function few<T, R>(list: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(list.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (next < list.length) {
        const i = next++;
        out[i] = await work(list[i]);
      }
    }),
  );
  return out;
}

const answers = new Map<string, boolean>();
/** Whether a card without a mark of the format has the same card reprinted with one. Rejects when the database cannot tell. */
async function hasLegalReprint(card: Card): Promise<boolean> {
  if (card.db) return false;
  const id = card.origin ?? card.id;
  const known = answers.get(id);
  if (known !== undefined) return known;
  const { names } = await standardIndex();
  const twins = names.get(playName(card)) ?? names.get(normName(card.name)) ?? [];
  let ok = false;
  if (twins.length) {
    const mine = card.category && playKey(card) ? card : await read(id);
    if (mine.category !== 'Pokemon') ok = !!mine.category;
    else for (const t of twins) if ((ok = playKey(await read(t)) === playKey(mine))) break;
  }
  answers.set(id, ok);
  return ok;
}

/** The cards that can be played in Standard and the ones that cannot. A card that could not be read stays in. */
export async function splitStandard(cards: Card[]): Promise<{ legal: Card[]; out: Card[] }> {
  const verdicts = await Promise.all(
    cards.map(async (c) => {
      try {
        const full = c.detailed ? c : { ...(await fetchCard(c.origin ?? c.id, c.db as never)).card, id: c.id };
        // The Asian databases do not have the mark of every card.
        return inStandard(full) || (!!c.db && !full.regulationMark) || (await hasLegalReprint(full));
      } catch {
        return true;
      }
    }),
  );
  return { legal: cards.filter((_, i) => verdicts[i]), out: cards.filter((_, i) => !verdicts[i]) };
}

/**
 * Of these cards, the ones out of Standard: an old mark and no reprint of the format. A card being
 * checked is not in it yet; one that cannot be checked goes by its mark.
 */
export function useOutOfStandard(cards: Card[]): { ids: Set<string>; checked: boolean } {
  const old = cards.filter((c) => c.regulationMark && !inStandard(c));
  const key = old.map((c) => c.id).join(',');
  const [out, setOut] = useState<{ key: string; ids: string[] }>({ key: '', ids: [] });
  useEffect(() => {
    if (!key) return;
    let alive = true;
    Promise.all(old.map((c) => hasLegalReprint(c).catch(() => false))).then((ok) => alive && setOut({ key, ids: old.filter((_, i) => !ok[i]).map((c) => c.id) }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return useMemo(() => ({ ids: new Set(out.key === key ? out.ids : []), checked: !key || out.key === key }), [out, key]);
}

/**
 * For the deck builder: the expansions with a card of the format, and the old prints the person has
 * that are still legal. Those are looked for once the screen has its list (`idle`).
 */
export function useStandard(on: boolean, owned: Map<string, { qty: number }>, idle: boolean): { sets: Set<string> | null; old: Card[] } {
  const [sets, setSets] = useState<Set<string> | null>(null);
  const [old, setOld] = useState<Card[]>([]);
  useEffect(() => {
    if (!on || !idle) return;
    let alive = true;
    (async () => {
      const { names, sets: legal } = await standardIndex();
      if (alive) setSets(legal);
      const cards = useStore.getState().cards;
      // A copy that only exists as a foil or stamped print is a copy of its card.
      const mine = [...new Set([...owned].filter(([, o]) => o.qty > 0).map(([id]) => baseId(id)))].map((id) => cards[id]);
      // A card not read yet is told by its id: the prints with a mark of the format are in the answer.
      const maybe = mine.filter((c): c is Card => !!c && !c.db && !c.origin && !inStandard(c) && !!names.get(playName(c)) && !names.get(playName(c))!.includes(c.id));
      const ok = await few(maybe, (c) => (alive ? hasLegalReprint(c).catch(() => false) : Promise.resolve(false)));
      const legalOld = maybe.filter((_, i) => ok[i]);
      ensureDetails(legalOld, undefined, true);
      if (alive) setOld(legalOld);
    })().catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [on, owned, idle]);
  return { sets: on ? sets : null, old };
}
