import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Set lists of Bulbapedia, read through the public API of the wiki. The card database has no
 * cards for the simplified Chinese sets (and misses some others), but the wiki lists every set with
 * the numbering printed on the cards and their names in English, which is enough to tell which
 * card a numbering like "018/208" is.
 */

const API = 'https://bulbapedia.bulbagarden.net/w/api.php?format=json&origin=*&';
const DAY = 24 * 60 * 60 * 1000;

/** One card of a set list: what is printed in the corner, its name in English and its rarity. */
type Entry = { n: string; t: string; name: string; rarity?: string };

export type WikiPrint = {
  /** Name of the card in English, e.g. "Iron Leaves ex". */
  name: string;
  /** Name of the set in English, e.g. "Terastal Gathering". */
  set: string;
  /** True for a set released only in Asia outside Japan (Chinese, Thai, Indonesian...). */
  asian: boolean;
  rarity?: string;
};

const pad = (s: string) => (/^\d+$/.test(s) ? s.padStart(3, '0') : s.toUpperCase());

/** The rows of the set lists in the wikitext of a page. */
export function setListEntries(wikitext: string): Entry[] {
  const out: Entry[] = [];
  // Rows start with the template; two of them can share a line.
  for (const row of wikitext.split(/\{\{setlist\/entry\|/i).slice(1)) {
    // A list of reprints (Prize Packs) puts the symbol of the original set before the numbering.
    const num = row.match(/^\s*(?:\[\[[^\]]*\]\]\s*)*([A-Za-z]{0,3}\d{1,3})\s*\/\s*(\d{2,3})\s*\|/);
    if (!num) continue;
    const line = row.split('\n')[0];
    // The name is the card page linked from the row: {{TCG ID|Set|Name|18}} or [[Name (Set 18)|...]].
    const name = (line.match(/\{\{TCG ID\|[^|{}]*\|([^|{}]+)\|/) ?? line.match(/\[\[([^\]|]+?)\s*\([^()|\]]*\d+\)\s*[|\]]/))?.[1]?.trim();
    if (!name) continue;
    const rarity = line.match(/\|\s*([^|{}\n]*?)\s*\}\}\s*$/)?.[1];
    out.push({ n: pad(num[1]), t: pad(num[2]), name, rarity: rarity && rarity !== '-' ? rarity : undefined });
  }
  return out;
}

const mem = new Map<string, Entry[]>();

async function entriesOf(title: string): Promise<Entry[]> {
  const hit = mem.get(title);
  if (hit) return hit;
  const key = `wiki:set:${title}`;
  try {
    const raw = await AsyncStorage.getItem(key);
    const saved = raw ? (JSON.parse(raw) as { at: number; entries: Entry[] }) : null;
    if (saved && Date.now() - saved.at < 14 * DAY) {
      mem.set(title, saved.entries);
      return saved.entries;
    }
  } catch {
    // A broken cache entry is read again from the wiki.
  }
  const res = await fetch(`${API}action=parse&prop=wikitext&redirects=1&page=${encodeURIComponent(title)}`);
  if (!res.ok) throw new Error(`Bulbapedia ${res.status}`);
  const body = (await res.json()) as { parse?: { wikitext?: { '*'?: string } } };
  const entries = setListEntries(body.parse?.wikitext?.['*'] ?? '');
  mem.set(title, entries);
  AsyncStorage.setItem(key, JSON.stringify({ at: Date.now(), entries })).catch(() => undefined);
  return entries;
}

/**
 * The cards that carry a printed numbering ("018", "208"), from the set lists of the wiki: the
 * pages that mention the numbering are found with its search, then read. More than one answer
 * when two sets have the same size.
 */
export async function wikiPrints(number: string, total: string, max = 5): Promise<WikiPrint[]> {
  const n = pad(number);
  const t = pad(total);
  const query = `insource:"${n}/${t}" insource:"setlist/entry"`;
  const res = await fetch(`${API}action=query&list=search&srnamespace=0&srlimit=${max}&srsearch=${encodeURIComponent(query)}`);
  if (!res.ok) throw new Error(`Bulbapedia ${res.status}`);
  const body = (await res.json()) as { query?: { search?: { title: string }[] } };
  const out: WikiPrint[] = [];
  for (const { title } of body.query?.search ?? []) {
    const entries = await entriesOf(title).catch(() => [] as Entry[]);
    for (const e of entries) {
      if (e.n !== n || e.t !== t) continue;
      const set = title.replace(/\s*\((A?TCG)\)\s*$/, '');
      if (!out.some((o) => o.name === e.name && o.set === set)) out.push({ name: e.name, set, asian: /\(ATCG\)\s*$/.test(title), rarity: e.rarity });
    }
  }
  return out;
}
