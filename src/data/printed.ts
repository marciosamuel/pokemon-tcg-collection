import type { Card, Lang } from '../types';
import { CARD_DBS, cardsNamed, englishName, fetchCard, findByPrinted, normName, type CardDb } from './tcgdex';
import { wikiPrints } from './wiki';

/**
 * Search by what is printed in the corner of a card ("008/094"), in every database at once.
 * It is the one reference that reads the same on a card in any language, so the answer is every
 * card that carries that numbering: the international ones (one card for all its languages), the
 * Japanese and the Chinese ones. The same card found in two databases comes once.
 */

export type PrintHit = {
  card: Card;
  /** Where the card was found, for the line under it: "Internacional", "Japonesa e chinesa", "Chinesa · Terastal Gathering". */
  source: string;
  /** Language a copy marked from this result gets. None for the international cards, which follow the usual language. */
  lang?: Lang;
  /** The numbering, when an international card stands for an Asian print the databases do not have. */
  print?: string;
  /** For a stand-in: the card and the set of the print it stands for ("Iron Leaves ex (Terastal Gathering)"). */
  standsFor?: string;
};

/** Rarity letters of the Asian sets and how the international database calls the same rarity. */
const RARITY: Record<string, string[]> = {
  C: ['common'],
  U: ['uncommon'],
  R: ['rare', 'holo rare', 'rare holo'],
  RR: ['double rare', 'holo rare v', 'rare holo v'],
  RRR: ['holo rare vmax', 'holo rare vstar', 'rare holo vmax', 'rare holo vstar'],
  SR: ['ultra rare', 'full art trainer'],
  AR: ['illustration rare'],
  SAR: ['special illustration rare'],
  HR: ['secret rare', 'hyper rare'],
  UR: ['hyper rare', 'secret rare'],
  MUR: ['mega hyper rare'],
  ACE: ['ace spec rare'],
  S: ['shiny rare'],
  SSR: ['shiny ultra rare'],
  K: ['radiant rare'],
  A: ['amazing rare'],
  BWR: ['black white rare'],
};

/**
 * International cards that can stand for a print known only by name. With the rarity of the print,
 * only the cards of that rarity stay, which usually leaves the one with the same picture. The
 * regulation mark, when known, is stronger: a rarity may differ between the Chinese set and ours.
 */
export async function standIns(name: string, rarity?: string, mark?: string): Promise<Card[]> {
  const cards = await cardsNamed(name, 40);
  const want = RARITY[(rarity ?? '').toUpperCase()];
  if ((!want && !mark) || cards.length < 2) return cards;
  const detailed = await Promise.all(
    cards.map((c) =>
      fetchCard(c.id)
        .then((r) => ({ ...c, ...r.card }))
        .catch(() => c),
    ),
  );
  const marked = mark ? detailed.filter((c) => c.regulationMark === mark) : [];
  const pool = marked.length ? marked : detailed;
  const same = want ? pool.filter((c) => want.includes((c.rarity ?? '').toLowerCase())) : [];
  return same.length ? same : pool;
}

/** Whether two cards of different Asian databases, already with the same numbering, are the same card. */
function sameCard(a: Card, b: Card): boolean {
  if (a.setId.toLowerCase() === b.setId.toLowerCase()) return true;
  const da = a.dexId?.[0];
  const db = b.dexId?.[0];
  if (da || db) return da === db;
  return !!a.category && a.category !== 'Pokemon' && a.category === b.category && a.trainerType === b.trainerType;
}

type Group = { card: Card; dbs: CardDb[]; english?: string; chinese?: boolean };

/**
 * Every card with this numbering. `first` is the database of the open tab: its cards come first,
 * and a failure there (no connection) is the one that is reported.
 */
export async function findEverywhere(number: string, total: string, first: CardDb = 'en'): Promise<PrintHit[]> {
  const size = parseInt(total, 10);
  const print = `${number}/${total}`;
  const dbs: CardDb[] = [first, ...CARD_DBS.map((d) => d.id).filter((id) => id !== first)];
  const [wiki, ...lists] = await Promise.allSettled([wikiPrints(number, total), ...dbs.map((db) => findByPrinted(number, size, db, db === 'en' ? 8 : 16))]);
  if (lists[0].status === 'rejected') throw lists[0].reason;

  const groups: Group[] = [];
  for (let i = 0; i < dbs.length; i++) {
    const db = dbs[i];
    const list = lists[i];
    if (list.status !== 'fulfilled') continue;
    if (db === 'en') {
      for (const card of list.value as Card[]) groups.push({ card, dbs: ['en'], english: card.name });
      continue;
    }
    // The Pokédex number, which tells the same card apart in two databases, comes with the full card.
    const cards = await Promise.all(
      (list.value as Card[]).map((c) =>
        fetchCard(c.id, db)
          .then((r) => ({ ...c, ...r.card, image: r.card.image ?? c.image }))
          .catch(() => c),
      ),
    );
    for (const card of cards) {
      const twin = groups.find((g) => !!g.card.db && !g.dbs.includes(db) && sameCard(g.card, card));
      if (!twin) groups.push({ card, dbs: [db] });
      else {
        twin.dbs.push(db);
        // The one with a picture is the one worth showing.
        if (!twin.card.image && card.image) twin.card = card;
      }
    }
  }
  await Promise.all(
    groups
      .filter((g) => !g.english)
      .map(async (g) => {
        g.english = await englishName(g.card).catch(() => undefined);
      }),
  );

  const hits: PrintHit[] = groups.map((g) => {
    if (g.dbs[0] === 'en') return { card: g.card, source: 'Internacional' };
    const japanese = g.dbs.includes('ja');
    return { card: g.card, source: japanese ? 'Japonesa' : 'Chinesa', lang: japanese ? 'JP' : 'ZH' };
  });

  // The set lists of the wiki know the prints no database has, such as the simplified Chinese sets.
  const covered = groups.some((g) => g.dbs.includes('en') || g.dbs.includes('ja'));
  const prints = wiki.status === 'fulfilled' ? wiki.value.filter((w, i, all) => all.findIndex((x) => x.name === w.name && x.set === w.set) === i).slice(0, 4) : [];
  for (const w of prints) {
    const at = groups.findIndex((g) => g.english && normName(g.english) === normName(w.name));
    if (at >= 0) {
      // Already shown: the Chinese print of a card the Japanese database has is the same card.
      if (w.asian && hits[at].lang === 'JP') groups[at].chinese = true;
      continue;
    }
    // Sets released in the West and in Japan are in the databases, so their lists add nothing then.
    if (!w.asian && covered) continue;
    const cards = await standIns(w.name, w.rarity).catch(() => [] as Card[]);
    for (const card of cards) {
      if (hits.some((h) => h.card.id === card.id)) continue;
      hits.push({ card, source: w.asian ? `Chinesa · ${w.set}` : w.set, lang: w.asian ? 'ZH' : 'JP', print, standsFor: `${w.name} (${w.set})` });
    }
  }
  groups.forEach((g, i) => {
    if (hits[i].lang === 'JP' && (g.chinese || g.dbs.some((d) => d.startsWith('zh')))) hits[i].source = 'Japonesa e chinesa';
  });
  return hits;
}
