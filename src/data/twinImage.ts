import type { Card } from '../types';
import { cacheGet, cacheSet } from './cache';
import { sameGame } from './samePrints';
import { getCardDetail, imageUrl, normName, searchByName, type CardBrief, type CardDetail } from './tcgdex';

/**
 * The picture of another print of the same card, for a card no source has a picture of. A Trainer
 * Kit or a promo reprint is the card of a main set with another numbering ("Totodile TK3M 008" is
 * "Totodile MT 106"), so its twin shows the same art. Asked only after every other source failed.
 */

const DAY = 24 * 60 * 60 * 1000;

type Ref = Pick<Card, 'name'> & Partial<Pick<Card, 'id' | 'origin' | 'db' | 'category'>>;

/** Prints with the same name and a picture, the card itself left out. */
export function twinCandidates(card: Ref, briefs: CardBrief[]): CardBrief[] {
  const id = card.origin ?? card.id;
  return briefs.filter((b) => b.image && b.id !== id && normName(b.name) === normName(card.name));
}

/** The first candidate that plays the same as `mine`: same kind, HP, attacks and abilities. */
export function pickTwin(mine: CardDetail, others: CardDetail[]): CardDetail | undefined {
  return others.find((d) => d.image && sameGame(d) === sameGame(mine));
}

const mem = new Map<string, string | null>();
const asking = new Map<string, Promise<string | undefined>>();

/** URL of the picture of a twin print; nothing when the card has none. */
export function twinImage(card: Ref, quality: 'low' | 'high' = 'low'): Promise<string | undefined> {
  const id = card.origin ?? card.id;
  if (!id || card.db) return Promise.resolve(undefined);
  const key = `tcgdex:twin:${id}`;
  const url = (base: string | null | undefined) => imageUrl(base ?? undefined, quality);
  if (mem.has(key)) return Promise.resolve(url(mem.get(key)));
  let job = asking.get(key);
  if (!job) {
    job = look(key, id, card).finally(() => asking.delete(key));
    asking.set(key, job);
  }
  return job.then(url);
}

async function look(key: string, id: string, card: Ref): Promise<string | undefined> {
  try {
    const raw = await cacheGet(key);
    const saved = raw ? (JSON.parse(raw) as { at: number; image: string | null }) : null;
    // A miss is asked again after a week: the database gains pictures slowly.
    if (saved && Date.now() - saved.at < (saved.image ? 60 : 7) * DAY) {
      mem.set(key, saved.image);
      return saved.image ?? undefined;
    }
  } catch {
    // A broken cache entry is asked again.
  }
  try {
    const named = twinCandidates(card, await searchByName(card.name, 40)).slice(0, 12);
    let image: string | null = null;
    if (named.length) {
      const mine = await getCardDetail(id);
      if (mine.category !== 'Pokemon') image = named[0].image ?? null;
      else {
        const others = await Promise.all(named.map((b) => getCardDetail(b.id).catch(() => null)));
        image = pickTwin(mine, others.filter((d): d is CardDetail => !!d))?.image ?? null;
      }
    }
    mem.set(key, image);
    void cacheSet(key, JSON.stringify({ at: Date.now(), image }));
    return image ?? undefined;
  } catch {
    // Offline: nothing is kept, so the next time asks again.
    return undefined;
  }
}
