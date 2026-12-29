import type { Card } from '../types';
import { cacheGet, cacheSet } from './cache';

/**
 * The picture of a card from Bulbapedia, for the cards the other sources have no image of: the
 * McDonald's collections, the Trainer Kits and other small sets. The wiki has a page for every
 * card, named "Totodile (Gyarados Half Deck 1)" or "Totodile (McDonald's Collection 2016 5)", and
 * its API gives the picture of the page. A reprint is filed under the page of the card it
 * reproduces, so the picture may show the same card with another numbering.
 */

const API = 'https://bulbapedia.bulbagarden.net/w/api.php?format=json&origin=*&';
const DAY = 24 * 60 * 60 * 1000;

type Ref = Pick<Card, 'name'> & Partial<Pick<Card, 'setName' | 'setCode' | 'number' | 'db'>>;

const plain = (n: string) => n.replace(/^0+(?=\d)/, '');

/** The titles the page of a card may go by on the wiki, most likely first. */
export function wikiTitles(card: Ref): string[] {
  const set = card.setName?.trim();
  if (!set || !card.number || card.db) return [];
  const n = plain(card.number);
  const out: string[] = [];
  const year = set.match(/20\d\d/)?.[0];
  if (/mc\s*donald/i.test(set) && year) out.push(`${card.name} (McDonald's Collection ${year} ${n})`);
  if (/trainer kit/i.test(set)) {
    // "HS Trainer Kit (Gyarados)", "XY Trainer Kit—Sylveon": the half deck is named after its Pokémon.
    const deck = set.match(/\(([^()]+)\)\s*$/)?.[1] ?? set.split(/[\s—–-]+/).pop();
    if (deck && !/^(kit|\d+)$/i.test(deck)) out.push(`${card.name} (${deck.trim()} Half Deck ${n})`);
  }
  // "SVP Black Star Promos" is "SVP Promo" on the wiki, numbered without the letters: "Feraligatr (SVP Promo 213)".
  const promo = set.match(/^(.+?)\s+Black Star Promos$/i)?.[1] ?? (/promo/i.test(set) && /^(SVP|MEP)$/.test(card.setCode ?? '') ? card.setCode : undefined);
  if (promo) out.push(`${card.name} (${promo} Promo ${plain(card.number.replace(/^[A-Za-z]+/, '')) || n})`);
  out.push(`${card.name} (${set} ${n})`);
  return Array.from(new Set(out));
}

const mem = new Map<string, string | null>();
const asking = new Map<string, Promise<string | undefined>>();

/** URL of the picture of the card on the wiki, about `width` px wide; nothing when the wiki has no page for it. */
export function wikiImage(card: Ref, width = 420): Promise<string | undefined> {
  const titles = wikiTitles(card);
  if (!titles.length) return Promise.resolve(undefined);
  const key = `wiki:img:${width}:${titles[0]}`;
  if (mem.has(key)) return Promise.resolve(mem.get(key) ?? undefined);
  let job = asking.get(key);
  if (!job) {
    job = look(key, titles, width).finally(() => asking.delete(key));
    asking.set(key, job);
  }
  return job;
}

async function look(key: string, titles: string[], width: number): Promise<string | undefined> {
  try {
    const raw = await cacheGet(key);
    const saved = raw ? (JSON.parse(raw) as { at: number; url: string | null }) : null;
    // A miss is asked again after a day: the wiki gains pages.
    if (saved && Date.now() - saved.at < (saved.url ? 60 : 1) * DAY) {
      mem.set(key, saved.url);
      return saved.url ?? undefined;
    }
  } catch {
    // A broken cache entry is asked again.
  }
  try {
    const res = await fetch(`${API}action=query&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=${width}&titles=${encodeURIComponent(titles.join('|'))}`);
    if (!res.ok) return undefined;
    const body = (await res.json()) as {
      query?: { normalized?: { from: string; to: string }[]; redirects?: { from: string; to: string }[]; pages?: Record<string, { title: string; thumbnail?: { source?: string } }> };
    };
    const url = pickImage(titles, body.query) ?? null;
    mem.set(key, url);
    void cacheSet(key, JSON.stringify({ at: Date.now(), url }));
    return url ?? undefined;
  } catch {
    // Offline: nothing is kept, so the next time asks again.
    return undefined;
  }
}

/** The picture of the first title that has a page, following the renames the wiki answers with. */
export function pickImage(
  titles: string[],
  query?: { normalized?: { from: string; to: string }[]; redirects?: { from: string; to: string }[]; pages?: Record<string, { title: string; thumbnail?: { source?: string } }> },
): string | undefined {
  const pages = Object.values(query?.pages ?? {});
  const step = (list: { from: string; to: string }[] | undefined, t: string) => list?.find((x) => x.from === t)?.to ?? t;
  for (const title of titles) {
    const final = step(query?.redirects, step(query?.normalized, title));
    const src = pages.find((pg) => pg.title === final)?.thumbnail?.source;
    if (src) return src;
  }
  return undefined;
}
