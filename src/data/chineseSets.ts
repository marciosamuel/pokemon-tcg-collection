import type { CardDb } from './tcgdex';
import { findInSet } from './tcgdex';
import { standIns, type PrintHit } from './printed';
import { entriesOf, padPrint, type Entry } from './wiki';

/**
 * Search by the code printed on a simplified Chinese card ("CSV4C 125"). The card database lists
 * these sets without their cards, so the numbering is looked up in the set list of the wiki.
 */

/** The page of each set at the wiki, and how many cards its numbering counts ("125/129"). */
const SETS: Record<string, { page: string; total?: string }> = {
  CSV1: { page: 'Ancient Times, Future Progress', total: '127' },
  CSV2: { page: 'Miracle Journey', total: '128' },
  CSV3: { page: 'Fearless Terastal', total: '130' },
  CSV4: { page: 'Bonus Round', total: '129' },
  CSV5: { page: 'Ardent Obsidian', total: '129' },
  CSV6: { page: 'Arcane Truth', total: '128' },
  CSV7: { page: 'Blade Awakening', total: '204' },
  CSV8: { page: 'Sparkling Fable', total: '207' },
  CSV9: { page: 'Stellar Crystal', total: '208' },
  'CSV9.5': { page: 'Terastal Gathering', total: '208' },
  CSV10: { page: 'Together in Pursuit of Glory', total: '222' },
  // Two sets on one page, with the same numbering: a search shows the card of each.
  'CSV10.5': { page: 'Black Bolt Surge/White Flare Burst' },
  'CSV10.6': { page: 'Black Bolt Surge/White Flare Burst' },
  CS5: { page: 'Gallant Galaxy' },
  CS6: { page: 'Marine Shadow' },
  '151': { page: 'Collection 151', total: '151' },
};

export type ChineseQuery = {
  /** The code without the final C: "CSV4", "CSV9.5", "CS5A". */
  code: string;
  number: string;
  /** What comes after the slash, when it was typed or the set is known. */
  total?: string;
};

const QUERY = /^(CSM|CSV|CS)\s?(\d{1,2}(?:\.\d)?)([A-C]{0,2})[\s-]+(\d{1,3})(?:\s*\/\s*(\d{2,3}))?$/i;
const QUERY_151 = /^151\s?C[\s-]+(\d{1,3})(?:\s*\/\s*(\d{2,3}))?$/i;

/** Reads "csv4 125", "CSV4C 125/129", "CSV9.5C 018"; undefined for anything else. */
export function chineseQuery(text: string): ChineseQuery | undefined {
  const q = text.trim();
  const m151 = q.match(QUERY_151);
  if (m151) return { code: '151', number: m151[1], total: m151[2] ?? SETS['151'].total };
  const m = q.match(QUERY);
  if (!m) return undefined;
  // Every code ends in C on the card; the letter before it is the half of a double set (CS5aC, CS5bC).
  const code = `${m[1]}${m[2]}${m[3].replace(/C$/i, '')}`.toUpperCase();
  return { code, number: m[4], total: m[5] ?? SETS[code]?.total };
}

const whole = (code: string) => code.replace(/[A-C]$/, '');

async function setList(code: string): Promise<{ name: string; entries: Entry[] } | null> {
  const known = SETS[code] ?? SETS[whole(code)];
  if (known) return { name: known.page, entries: await entriesOf(`${known.page} (ATCG)`) };
  // The wiki redirects some codes to the page of their set.
  const entries = await entriesOf(whole(code));
  return entries.length ? { name: `${code}C`, entries } : null;
}

/**
 * The international cards that stand for this Chinese print, and its whole numbering. Without hits
 * the numbering is still told when it is known, so the store can be asked for it.
 */
export async function findChinese(q: ChineseQuery): Promise<{ hits: PrintHit[]; print?: string }> {
  const n = padPrint(q.number);
  const list = await setList(q.code).catch(() => null);
  const rows = (list?.entries ?? []).filter((e, i, all) => e.n === n && all.findIndex((x) => x.n === n && x.name === e.name) === i);
  const total = rows[0]?.t ?? q.total;
  const print = total ? `${n}/${total}` : undefined;
  const hits: PrintHit[] = [];
  for (const row of rows) {
    const cards = await standIns(row.name, row.rarity, row.mark);
    for (const card of cards) {
      if (hits.some((h) => h.card.id === card.id)) continue;
      hits.push({ card, source: `Chinesa · ${list!.name}`, lang: 'ZH', print: `${row.n}/${row.t}`, standsFor: `${row.name} (${list!.name})` });
    }
  }
  if (!hits.length) {
    const db: CardDb = 'zh-cn';
    const own = await findInSet(`${q.code}C`, n, db).catch(() => null);
    if (own) hits.push({ card: own, source: 'Chinesa', lang: 'ZH' });
  }
  return { hits, print };
}
