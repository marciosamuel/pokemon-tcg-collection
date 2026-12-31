import { cacheGet, cacheSet } from './cache';
import type { Card, Category, Lang } from '../types';
import { CLASSIC_30C, CODE_NAMES, normalizeCode } from './setCodes';
import { databaseEnergyName, energiesNamed } from '../lib/energyNames';
import { accentedForms, englishAccents } from '../lib/text';

const API = 'https://api.tcgdex.net/v2';
const DAY = 24 * 60 * 60 * 1000;

/**
 * Card databases. "en" holds the international sets; the others hold the Asian releases, with their own set ids.
 * Korean is left out: TCGdex lists its sets but has almost no cards in them.
 */
export const CARD_DBS = [
  { id: 'en', label: 'Internacional', lang: undefined },
  { id: 'ja', label: 'Japonês', lang: 'JP' },
  { id: 'zh-tw', label: 'Chinês tradicional', lang: 'ZH' },
  { id: 'zh-cn', label: 'Chinês simplificado', lang: 'ZH' },
] as const;
export type CardDb = (typeof CARD_DBS)[number]['id'];

/** Collection language that matches a card database, if any. */
export const langForDb = (db?: string): Lang | undefined => CARD_DBS.find((d) => d.id === db)?.lang;

/** Series that are not the physical card game (TCG Pocket). */
const DIGITAL_SERIES = ['tcgp'];

export type SetBrief = {
  id: string;
  name: string;
  logo?: string;
  symbol?: string;
  cardCount?: { total?: number; official?: number };
};

export type CardBrief = { id: string; localId: string; name: string; image?: string };

export type SetDetail = SetBrief & {
  tcgOnline?: string;
  abbreviation?: { official?: string };
  releaseDate?: string;
  serie?: { id: string; name: string };
  legal?: { standard?: boolean; expanded?: boolean };
  cards: CardBrief[];
};

export type Pricing = {
  cardmarket?: { avg?: number; low?: number; trend?: number; unit?: string; updated?: string } & Record<string, unknown>;
  tcgplayer?: { unit?: string; updated?: string } & Record<string, unknown>;
};

export type CardDetail = {
  id: string;
  localId: string;
  name: string;
  image?: string;
  category?: string;
  rarity?: string;
  regulationMark?: string;
  types?: string[];
  stage?: string;
  trainerType?: string;
  energyType?: string;
  hp?: number;
  dexId?: number[];
  illustrator?: string;
  evolveFrom?: string;
  effect?: string;
  abilities?: { type?: string; name?: string; effect?: string }[];
  attacks?: { cost?: string[]; name?: string; effect?: string; damage?: string | number }[];
  weaknesses?: { type?: string; value?: string }[];
  resistances?: { type?: string; value?: string }[];
  retreat?: number;
  variants?: { normal?: boolean; holo?: boolean; reverse?: boolean; firstEdition?: boolean; wPromo?: boolean };
  set: { id: string; name: string };
  legal?: { standard?: boolean; expanded?: boolean };
  pricing?: Pricing;
};

const mem = new Map<string, { at: number; data: unknown }>();

async function cachedJson<T>(path: string, ttl: number, db: string = 'en'): Promise<T> {
  const key = db === 'en' ? `tcgdex:${path}` : `tcgdex:${db}:${path}`;
  const hit = mem.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.data as T;
  try {
    const raw = await cacheGet(key);
    if (raw) {
      const parsed = JSON.parse(raw) as { at: number; data: T };
      if (Date.now() - parsed.at < ttl) {
        mem.set(key, parsed);
        return parsed.data;
      }
    }
  } catch {
    // ignore cache errors
  }
  try {
    const data = await fetchJson<T>(path, db);
    const entry = { at: Date.now(), data };
    mem.set(key, entry);
    void cacheSet(key, JSON.stringify(entry));
    return data;
  } catch (e) {
    // Offline: fall back to a stale cached copy if we have one.
    const raw = await cacheGet(key).catch(() => null);
    if (raw) return (JSON.parse(raw) as { data: T }).data;
    throw e;
  }
}

/**
 * The card database did not answer: no internet, a connection that dropped, or a server in trouble.
 * It says nothing about the card, unlike a 404, so asking again may well work.
 */
export class NoAnswerError extends Error {}

const noAnswer = (e: unknown) => new NoAnswerError(e instanceof Error ? e.message : String(e));

async function fetchJson<T>(path: string, db: string = 'en'): Promise<T> {
  const res = await fetch(`${API}/${db}${path}`).catch((e: unknown) => {
    throw noAnswer(e);
  });
  if (!res.ok) {
    const message = `TCGdex ${res.status} em ${path}`;
    throw res.status >= 500 || res.status === 429 || res.status === 408 ? new NoAnswerError(message) : new Error(message);
  }
  // An answer cut in the middle is no answer either.
  return (await res.json().catch((e: unknown) => {
    throw noAnswer(e);
  })) as T;
}

export function imageUrl(image: string | undefined, quality: 'low' | 'high' = 'low', ext: 'webp' | 'png' | 'jpg' = 'webp') {
  return image ? `${image}/${quality}.${ext}` : undefined;
}

const LIMITLESS = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci';
/** TCGdex folders that hold each print language. */
// Portuguese: `pt` has the card game; `pt-br` answers too, but only with TCG Pocket, so it comes last.
export const LOCAL_PRINTS: Record<string, string[]> = { PT: ['pt', 'pt-br'], ES: ['es'], FR: ['fr'], DE: ['de'], IT: ['it'] };
/** Languages a proxy can be printed in. */
export const PRINT_LANGS = ['EN', 'PT', 'ES', 'FR', 'DE', 'IT'] as const;
const ASSETS = 'https://assets.tcgdex.net';

type ImageRef = Pick<Card, 'image' | 'db' | 'setId' | 'setCode' | 'number' | 'serieId' | 'setName'>;

const PTCGIO = 'https://images.pokemontcg.io';

/**
 * The folder of a set at the Pokémon TCG API image host, for the small sets the other sources have
 * no picture of: the McDonald's collections ("mcd16") and the first Trainer Kits ("tk1a").
 */
export function ptcgioSet(card: Partial<Pick<Card, 'setId' | 'setName'>>): string | undefined {
  const name = card.setName ?? '';
  const year = (name.match(/20(\d\d)/) ?? card.setId?.match(/^20(\d\d)/))?.[1];
  if ((/mc\s*donald/i.test(name) || /^20\d\d(bw|xy|sm|swsh|sv)/i.test(card.setId ?? '')) && year) return `mcd${year}`;
  if (/ex trainer kit/i.test(name)) {
    const second = /kit\s*2/i.test(name);
    if (/latias|plusle/i.test(name)) return second ? 'tk2a' : 'tk1a';
    if (/latios|minun/i.test(name)) return second ? 'tk2b' : 'tk1b';
  }
  return undefined;
}

/** Sword & Shield sets with a gallery numbered apart (TG01 to TG30, GG01 to GG70), by TCG Live code and by TCGdex id. */
const GALLERY_SETS: Record<string, string> = {
  BRS: 'swsh9tg', SWSH9: 'swsh9tg',
  ASR: 'swsh10tg', SWSH10: 'swsh10tg',
  LOR: 'swsh11tg', SWSH11: 'swsh11tg',
  SIT: 'swsh12tg', SWSH12: 'swsh12tg',
  CRZ: 'swsh12pt5gg', 'SWSH12.5': 'swsh12pt5gg',
};

/**
 * The code of the set a gallery belongs to. The card database keeps each gallery as a set of its
 * own, with a code like "BRS:TG" or "CRZ:GG"; a list writes the code of the main set ("BRS").
 */
const mainCode = (code: string) => code.trim().toUpperCase().replace(/[:\s-]?(TG|GG)$/, '');

/**
 * Trainer Gallery and Galarian Gallery cards ("LOR TG04", "CRZ:GG GG16"): the Pokémon TCG API image
 * host keeps them in a folder of their own, with the number as printed ("swsh11tg/TG04").
 */
export function galleryImage(card: Partial<Pick<Card, 'setId' | 'setCode' | 'number'>>, quality: 'low' | 'high' = 'low'): string | undefined {
  const m = (card.number ?? '').trim().toUpperCase().match(/^(TG|GG)0*(\d{1,2})$/);
  if (!m) return undefined;
  // The id of the gallery set is the one of the main set with "tg" or "gg" after it, however it is written.
  const id = (card.setId ?? '').toUpperCase().replace(/PT5/, '.5').replace(/[^A-Z0-9.]?(TG|GG)$/, '');
  const folder = GALLERY_SETS[mainCode(card.setCode ?? '')] ?? GALLERY_SETS[id];
  if (!folder || (m[1] === 'GG') !== folder.endsWith('gg')) return undefined;
  return `${PTCGIO}/${folder}/${m[1]}${m[2].padStart(2, '0')}${quality === 'high' ? '_hires' : ''}.png`;
}

/**
 * Image URLs to try for a card, best first. TCGdex has no image for promos, energies and most
 * Chinese cards, so the list goes on with a second source and, for Asian cards, the Japanese print.
 */
export function imageCandidates(
  card: Partial<ImageRef>,
  quality: 'low' | 'high' = 'low',
  ext: 'webp' | 'png' = 'webp',
  /** Print language wanted for an international card (PT, ES, FR, DE, IT). English always closes the list. */
  lang?: string,
): string[] {
  const out: string[] = [];
  const own = imageUrl(card.image, quality, ext);
  const db = card.db ?? 'en';
  const num = card.number ?? '';
  // A gallery card is filed under the code of its main set ("BRS:TG TG22" is BRS_TG22).
  const code = /^(TG|GG)\d\d$/.test(num) ? mainCode(card.setCode ?? '') : (card.setCode ?? '');
  // Gallery numbers (TG04, GG01) are written there as printed, like the Classic Collection ones.
  // "TM" is Team Magma vs Team Aqua in the lists of the app and Triumphant at Limitless, where the first one is "MA".
  const magma = code === 'TM' && (card.setId === 'ex4' || /magma/i.test(card.setName ?? ''));
  const shelf = magma ? 'MA' : code;
  const onLimitless = db === 'en' && /^[A-Z0-9]{2,4}$/.test(code) && /^(\d+|CC\d+|(TG|GG)\d\d)$/.test(num);
  // Plain numbers are padded to three digits; Classic Collection ones (CC9) go as they are.
  const limitless = (l: string) => `${LIMITLESS}/${shelf}/${shelf}_${/^\d+$/.test(num) ? num.padStart(3, '0') : num}_R_${l}_${quality === 'high' ? 'LG' : 'SM'}.png`;
  const local = lang && lang !== 'EN' ? LOCAL_PRINTS[lang] : undefined;
  if (db === 'en' && local) {
    if (onLimitless) out.push(limitless(lang!));
    // TCGdex keeps one folder per language with the same path.
    if (own?.includes('/en/')) for (const l of local) out.push(own.replace('/en/', `/${l}/`));
  }
  if (own) out.push(own);
  if (db === 'en') {
    if (onLimitless) out.push(limitless('EN'));
    const gallery = galleryImage(card, quality);
    if (gallery) out.push(gallery);
    // The Scarlet & Violet promos, which the card database often has no picture of.
    if (code === 'SVP' && /^\d+$/.test(num)) out.push(`${PTCGIO}/svp/${num.replace(/^0+(?=\d)/, '')}${quality === 'high' ? '_hires' : ''}.png`);
    const folder = ptcgioSet(card);
    if (folder && num) out.push(`${PTCGIO}/${folder}/${num.replace(/^0+(?=\d)/, '')}${quality === 'high' ? '_hires' : ''}.png`);
  } else if (card.serieId && card.setId && card.number && db !== 'ja') {
    out.push(`${ASSETS}/ja/${card.serieId}/${card.setId}/${card.number}/${quality}.${ext}`);
  }
  return out;
}

export function setIdFromCardId(cardId: string): string {
  const i = cardId.lastIndexOf('-');
  return i > 0 ? cardId.slice(0, i) : cardId;
}

export const normNumber = (s: string) => s.trim().toUpperCase().replace(/^0+(?=\d)/, '');
const normed = new Map<string, string>();
/** Only letters and digits, without accents. Kept by name: comparing a deck with the collection asks for thousands of them. */
const normName = (s: string): string => {
  let out = normed.get(s);
  if (out === undefined) {
    out = s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
    if (normed.size > 20000) normed.clear();
    normed.set(s, out);
  }
  return out;
};

let digitalSets: Set<string> | null = null;

/** Ids of sets that belong to digital-only series, so they can be left out of the physical collection. */
async function digitalSetIds(): Promise<Set<string>> {
  if (digitalSets) return digitalSets;
  const ids = new Set<string>();
  for (const serie of DIGITAL_SERIES) {
    try {
      const d = await cachedJson<{ sets?: { id: string }[] }>(`/series/${serie}`, 7 * DAY);
      for (const s of d.sets ?? []) ids.add(s.id);
    } catch {
      // Without the list we simply keep every set.
    }
  }
  if (ids.size) digitalSets = ids;
  return ids;
}

/** Physical sets of a database, oldest first for the international one. */
export async function listSets(db: CardDb = 'en'): Promise<SetBrief[]> {
  const sets = await cachedJson<SetBrief[]>('/sets', 2 * DAY, db);
  if (db !== 'en') return sets;
  const digital = await digitalSetIds();
  return digital.size ? sets.filter((s) => !digital.has(s.id)) : sets;
}

/** A series ("Mega Evolution", "Scarlet & Violet") with its sets, newest first. */
export type Serie = { id: string; name: string; logo?: string; sets: SetBrief[] };

/**
 * The physical sets of a database grouped by series, the series of the newest set first. A set no
 * series lists goes into a last group without an id. Throws when the database has no list of series.
 */
export async function listSeries(db: CardDb = 'en'): Promise<Serie[]> {
  const sets = await listSets(db);
  const briefs = await cachedJson<{ id: string; name: string; logo?: string }[]>('/series', 7 * DAY, db);
  if (!Array.isArray(briefs) || !briefs.length) throw new Error('no series');
  // Position in release order, to sort the sets inside a series and the series among themselves.
  const order = new Map(sets.map((x, i) => [x.id, i]));
  const byId = new Map(sets.map((x) => [x.id, x]));
  const placed = new Set<string>();
  const series = await Promise.all(
    briefs
      .filter((b) => !DIGITAL_SERIES.includes(b.id))
      .map(async (b): Promise<Serie> => {
        const d = await cachedJson<{ sets?: { id: string }[] }>(`/series/${encodeURIComponent(b.id)}`, 7 * DAY, db).catch(() => null);
        const own = (d?.sets ?? []).map((x) => byId.get(x.id)).filter((x): x is SetBrief => !!x);
        return { id: b.id, name: b.name, logo: b.logo, sets: own };
      }),
  );
  for (const g of series) {
    // A set listed twice stays in the first series that has it.
    g.sets = g.sets.filter((x) => !placed.has(x.id) && !!placed.add(x.id));
    g.sets.sort((a, b) => (order.get(b.id) ?? 0) - (order.get(a.id) ?? 0));
  }
  const newest = (g: Serie) => order.get(g.sets[0]?.id ?? '') ?? -1;
  const out = series.filter((g) => g.sets.length).sort((a, b) => newest(b) - newest(a));
  const rest = sets.filter((x) => !placed.has(x.id)).reverse();
  if (rest.length) out.push({ id: '', name: '', sets: rest });
  return out;
}

export async function getSet(id: string, db: CardDb = 'en'): Promise<SetDetail> {
  return cachedJson<SetDetail>(`/sets/${encodeURIComponent(id)}`, 3 * DAY, db);
}

export async function getCardDetail(id: string, db: CardDb = 'en'): Promise<CardDetail> {
  return cachedJson<CardDetail>(`/cards/${encodeURIComponent(id)}`, 1 * DAY, db);
}

/** Position of each set in release order (newer = bigger). */
export async function setOrder(db: CardDb = 'en'): Promise<Map<string, number>> {
  const sets = await listSets(db);
  return new Map(sets.map((s, i) => [s.id, i]));
}

// ---- Set code resolution ----

const CODE_MAP_KEY = 'pokedeck:codeMap:v1';
let codeMap: Record<string, string[]> | null = null;
let setToCode: Record<string, string> | null = null;
/** The reading of the codes of every set: one for everybody who asks, done again when some set did not answer. */
let scan: Promise<boolean> | null = null;

async function loadCodeMap() {
  if (codeMap) return;
  try {
    const raw = await cacheGet(CODE_MAP_KEY);
    codeMap = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
  } catch {
    codeMap = {};
  }
  setToCode = {};
  for (const [code, ids] of Object.entries(codeMap)) for (const id of ids) setToCode[id] = code;
}

function remember(code: string, ids: string[]) {
  if (!codeMap || !setToCode) return;
  codeMap[code] = Array.from(new Set([...(codeMap[code] ?? []), ...ids]));
  for (const id of ids) setToCode[id] = code;
  void cacheSet(CODE_MAP_KEY, JSON.stringify(codeMap));
}

/**
 * TCGdex set ids for a TCG Live code (e.g. "DLR"). The first is the main set. Throws a
 * NoAnswerError when the code was not found but some set could not be read.
 */
export async function resolveSetIds(rawCode: string): Promise<string[]> {
  await loadCodeMap();
  const code = normalizeCode(rawCode);
  const known = codeMap![code] ?? [];
  const names = CODE_NAMES[code];
  if (known.length && !names) return known;
  // With no list of sets, what is known from before still answers.
  const sets = await listSets().catch((e: unknown) => {
    if (known.length) return null;
    throw e;
  });
  if (!sets) return known;
  if (names) {
    // The set named in the table always comes first: the codes remembered are in the order the sets were
    // seen, and a side set ("30th Celebration: Classic Collection") may carry the code of the main one.
    const wanted = names.map(normName);
    const exact = sets.filter((s) => wanted.includes(normName(s.name)));
    const prefix = sets.filter((s) => !exact.includes(s) && wanted.some((w) => normName(s.name).startsWith(w)));
    const ids = Array.from(new Set([...exact.map((s) => s.id), ...known, ...prefix.map((s) => s.id)]));
    if (ids.length) {
      if (ids.some((id) => !known.includes(id))) remember(code, ids);
      return ids;
    }
  }
  // Fall back to the tcgOnline field (works for older sets).
  scan ??= scanTcgOnline(sets);
  const mine = scan;
  const complete = await mine;
  if (!complete && scan === mine) scan = null;
  if (codeMap![code]?.length) return codeMap![code];
  if (!complete) throw new NoAnswerError(`TCGdex: nem todas as expansões responderam ao procurar ${code}`);
  return [];
}

/** Reads the code of every set that has none yet. False when some set did not answer. */
async function scanTcgOnline(sets: SetBrief[]): Promise<boolean> {
  let complete = true;
  const pending = [...sets].reverse();
  const workers = Array.from({ length: 6 }, async () => {
    while (pending.length) {
      const s = pending.shift()!;
      if (setToCode![s.id]) continue;
      try {
        const d = await getSet(s.id);
        const abbr = d.abbreviation?.official ?? d.tcgOnline;
        if (abbr) remember(normalizeCode(abbr), [d.id]);
      } catch (e) {
        if (e instanceof NoAnswerError) complete = false;
      }
    }
  });
  await Promise.all(workers);
  return complete;
}

/** Best-effort TCG Live code for a TCGdex set id. */
export async function codeForSet(setId: string): Promise<string> {
  await loadCodeMap();
  if (setToCode![setId]) return setToCode![setId];
  try {
    const sets = await listSets();
    const s = sets.find((x) => x.id === setId);
    if (s) {
      const n = normName(s.name);
      for (const [code, names] of Object.entries(CODE_NAMES)) {
        if (names.some((x) => normName(x) === n)) {
          remember(code, [setId]);
          return code;
        }
      }
    }
    const d = await getSet(setId);
    const abbr = d.abbreviation?.official ?? d.tcgOnline;
    if (abbr) {
      const code = normalizeCode(abbr);
      remember(code, [setId]);
      return code;
    }
  } catch {
    // ignore
  }
  return setId.toUpperCase();
}

// ---- Cards ----

function toCategory(c?: string): Category | undefined {
  if (!c) return undefined;
  if (c.startsWith('Pok')) return 'Pokemon';
  if (c.startsWith('Trainer')) return 'Trainer';
  if (c.startsWith('Energy')) return 'Energy';
  return undefined;
}

let classicSets: Promise<Set<string>> | null = null;

/** Ids of the 30th Celebration Classic Collection set (see CLASSIC_30C). */
function classic30Sets(): Promise<Set<string>> {
  classicSets ??= listSets()
    // The 25th anniversary set ("Celebrations") has a Classic Collection too, with numbers of its own.
    .then((sets) => new Set(sets.filter((s) => /classiccollection/.test(normName(s.name)) && !/^celebrations/.test(normName(s.name))).map((s) => s.id)))
    .catch(() => {
      classicSets = null;
      return new Set<string>();
    });
  return classicSets;
}

/** "CC9" for a Classic Collection card, found by its name; undefined for every other card. */
async function classicNumber(setId: string, cardId: string, name: string): Promise<string | undefined> {
  if (!(await classic30Sets()).has(setId)) return undefined;
  const slots = CLASSIC_30C[normName(name)];
  if (!slots) return undefined;
  if (slots.length === 1) return slots[0];
  // Two cards with one name (the halves of a LEGEND) keep the order they have in the set.
  const same = await getSet(setId)
    .then((s) => s.cards.filter((c) => normName(c.name) === normName(name)).map((c) => c.id))
    .catch(() => [cardId]);
  return slots[Math.max(0, same.indexOf(cardId))] ?? slots[0];
}

/** Classic Collection cards go by their 30C number, which is also where their picture is. */
async function withClassic(card: Card): Promise<Card> {
  if (card.db) return card;
  const cc = await classicNumber(card.setId, card.id, card.name);
  return cc ? { ...card, setCode: '30C', number: cc } : card;
}

/** Cards saved before the Classic Collection had its own numbers, brought up to date. */
export async function refreshClassicCards(cards: Card[]): Promise<Card[]> {
  const ids = await classic30Sets();
  const stale = cards.filter((c) => !c.db && ids.has(c.setId) && !/^CC\d+$/.test(c.number));
  const fixed = await Promise.all(stale.map(withClassic));
  return fixed.filter((c, i) => c.number !== stale[i].number);
}

export function cardFromDetail(d: CardDetail, setCode: string, db: CardDb = 'en'): Card {
  const pokemon = toCategory(d.category) === 'Pokemon';
  return {
    ...(db !== 'en' ? { db } : null),
    id: d.id,
    name: d.name,
    setId: d.set.id,
    setName: d.set.name,
    setCode,
    number: d.localId,
    image: d.image,
    category: toCategory(d.category),
    regulationMark: d.regulationMark,
    rarity: d.rarity,
    types: d.types,
    stage: d.stage,
    ...(pokemon
      ? {
          costs: Array.from(new Set((d.attacks ?? []).flatMap((a) => a.cost ?? []))),
          ability: (d.abilities ?? []).length > 0,
          retreat: d.retreat ?? 0,
          weak: (d.weaknesses ?? []).map((w) => w.type).filter((t): t is string => !!t),
          hp: typeof d.hp === 'number' ? d.hp : parseInt(String(d.hp ?? ''), 10) || undefined,
          moves: [...(d.abilities ?? []).map((a) => a.name ?? ''), ...(d.attacks ?? []).map((a) => `${a.name ?? ''} ${String(a.damage ?? '').replace(/\D/g, '')}`)].map((x) => x.trim().toLowerCase()).join('|'),
        }
      : null),
    trainerType: d.trainerType,
    energyType: d.energyType,
    dexId: d.dexId,
    ...(d.variants ? { variants: { normal: !!d.variants.normal, holo: !!d.variants.holo, reverse: !!d.variants.reverse } } : null),
    detailed: true,
  };
}

export async function cardFromBrief(b: CardBrief, setName?: string, db: CardDb = 'en'): Promise<Card> {
  const setId = setIdFromCardId(b.id);
  let serieId: string | undefined;
  if (db !== 'en' && !b.image) {
    // The series id lets the app borrow the Japanese image of the same card.
    serieId = await getSet(setId, db)
      .then((s) => s.serie?.id)
      .catch(() => undefined);
  }
  return withClassic({
    ...(db !== 'en' ? { db } : null),
    ...(serieId ? { serieId } : null),
    id: b.id,
    name: b.name,
    setId,
    setName,
    // Asian sets have no TCG Live code: their own id is what is printed on the card.
    setCode: db === 'en' ? await codeForSet(setId) : setId.toUpperCase(),
    number: b.localId,
    image: b.image,
  });
}

/** Fetch full detail and return an enriched Card. */
export async function fetchCard(id: string, db: CardDb = 'en'): Promise<{ card: Card; detail: CardDetail }> {
  const detail = await getCardDetail(id, db);
  const code = db === 'en' ? await codeForSet(detail.set.id) : detail.set.id.toUpperCase();
  return { card: await withClassic(cardFromDetail(detail, code, db)), detail };
}

/** Find a card by set id + number in an Asian database, e.g. ("SV9", "001"). */
export async function findInSet(setId: string, number: string, db: CardDb): Promise<Card | null> {
  const sets = await listSets(db);
  const match = sets.find((s) => s.id.toLowerCase() === setId.toLowerCase());
  if (!match) return null;
  const set = await getSet(match.id, db);
  const hit = set.cards.find((c) => normNumber(c.localId) === normNumber(number));
  return hit ? cardFromBrief(hit, set.name, db) : null;
}

/**
 * Find a card by TCG Live code + number, e.g. ("DLR", "69"). Nothing means the database has no such
 * card; when it did not answer, a NoAnswerError is thrown.
 */
export async function findByCode(code: string, number: string): Promise<Card | null> {
  const ids = await resolveSetIds(code);
  const n = normNumber(number);
  const anniversary = normalizeCode(code) === '30C';
  // "30C CC9": the Classic Collection is looked up by the name behind that number.
  if (anniversary && /^CC\d+$/.test(n)) {
    const names = Object.keys(CLASSIC_30C).filter((k) => CLASSIC_30C[k].includes(n));
    for (const id of names.length ? await classic30Sets() : []) {
      const set = await getSet(id).catch(missing);
      for (const b of set?.cards.filter((c) => names.includes(normName(c.name))) ?? []) {
        const card = await cardFromBrief(b, set!.name);
        if (card.number === n) return card;
      }
    }
    return null;
  }
  // Without "CC" it is a card of the main set: the database numbers the Classic Collection from 1 to 30 too.
  const classic = anniversary ? await classic30Sets() : undefined;
  for (const id of ids) {
    if (classic?.has(id)) continue;
    // The next set is only tried when this one has no such card: with no answer, it could give another print.
    const set = await getSet(id).catch(missing);
    const hit = set?.cards.find((c) => normNumber(c.localId) === n);
    if (hit) {
      const card = await cardFromBrief(hit, set!.name);
      return { ...card, setCode: normalizeCode(code) };
    }
  }
  return null;
}

/** For a `catch`: something the database says it does not have is nothing; no answer goes on as an error. */
function missing(e: unknown): null {
  if (e instanceof NoAnswerError) throw e;
  return null;
}

/** Search cards by name across every set. Newest prints first. */
/**
 * Cards by a piece of their name. `filters` narrows the list on the side of the database
 * ("types=Water&stage=Stage2", see `filterParams`).
 */
export async function searchByName(query: string, limit = 120, db: CardDb = 'en', filters = ''): Promise<CardBrief[]> {
  const q = query.trim();
  // One CJK character is already a meaningful query; one Latin letter is not.
  if (q.length < (db === 'en' ? 2 : 1)) return [];
  const named = (text: string) => fetchJson<CardBrief[]>(`/cards?name=like:${encodeURIComponent(text)}${filters ? `&${filters}` : ''}&pagination:page=1&pagination:itemsPerPage=${limit}`, db);
  // The database only finds the exact letters: "pokemon" is also asked as "pokémon".
  const accented = db === 'en' ? englishAccents(q) : undefined;
  let accentError: unknown;
  const [plain, withAccent] = await Promise.all([
    named(q),
    accented
      ? named(accented).catch((e: unknown) => {
          accentError = e;
          return [] as CardBrief[];
        })
      : Promise.resolve([] as CardBrief[]),
  ]);
  const found = [...withAccent, ...plain.filter((c) => !withAccent.some((x) => x.id === c.id))];
  // Nothing found while one of the two questions went without an answer is not "no such card".
  if (!found.length && accentError instanceof NoAnswerError) throw accentError;
  const order = await setOrder(db).catch(() => new Map<string, number>());
  // Cards from sets we do not list (TCG Pocket) are not part of a physical collection.
  const res = db === 'en' && order.size ? found.filter((c) => order.has(setIdFromCardId(c.id))) : found;
  return [...res].sort((a, b) => {
    const sa = order.get(setIdFromCardId(a.id)) ?? -1;
    const sb = order.get(setIdFromCardId(b.id)) ?? -1;
    if (sa !== sb) return sb - sa;
    return byNumber(a.localId, b.localId);
  });
}

// The last answers to a list by filters: changing "tenho / não tenho" asks for the same list again.
const filtered = new Map<string, { at: number; data: CardBrief[] }>();

/**
 * Order of the numbers of a set: 2 before 10, and the plain ones before "TG01". Written out because
 * `localeCompare` with numbers is slow on the phone, and a list by filters has thousands of cards.
 */
export function byNumber(a: string, b: string): number {
  const [, wa, na, ra] = a.match(/^(\D*)(\d*)(.*)$/)!;
  const [, wb, nb, rb] = b.match(/^(\D*)(\d*)(.*)$/)!;
  if (wa !== wb) return wa < wb ? -1 : 1;
  return Number(na) - Number(nb) || (ra === rb ? 0 : ra < rb ? -1 : 1);
}

const KEEP_FILTERED = 24 * 60 * 60 * 1000;
const asking = new Map<string, Promise<CardBrief[]>>();
/** One question at a time for each list. The list of the format, which every deck starts from, is kept on the phone for a day. */
function askFiltered(filters: string): Promise<CardBrief[]> {
  const same = asking.get(filters);
  if (same) return same;
  const long = /^regulationMark=[^&]*$/.test(filters);
  const key = `tcgdex:filter:${filters}`;
  const now = (async () => {
    if (long) {
      const kept = await cacheGet(key).then((raw) => (raw ? (JSON.parse(raw) as { at: number; data: CardBrief[] }) : null)).catch(() => null);
      if (kept && Date.now() - kept.at < KEEP_FILTERED) return kept.data;
    }
    const data = await fetchJson<CardBrief[]>(`/cards?${filters}`);
    if (!Array.isArray(data)) return [];
    if (long && data.length) void cacheSet(key, JSON.stringify({ at: Date.now(), data: data.map(({ id, localId, name, image }) => ({ id, localId, name, image })) }));
    return data;
  })().finally(() => asking.delete(filters));
  asking.set(filters, now);
  return now;
}

/**
 * Every card of the international database that passes these filters ("types=Water&stage=Stage2"),
 * newest sets first. The database answers with name and number only, so the list is light even
 * when it is long.
 */
export async function searchByFilters(filters: string): Promise<CardBrief[]> {
  const hit = filtered.get(filters);
  let found = hit && Date.now() - hit.at < 10 * 60 * 1000 ? hit.data : undefined;
  if (!found) {
    found = await askFiltered(filters);
    if (filtered.size > 8) filtered.clear();
    filtered.set(filters, { at: Date.now(), data: found });
  }
  const order = await setOrder().catch(() => new Map<string, number>());
  // Cards from sets we do not list (TCG Pocket) are not part of a physical collection.
  const res = order.size ? found.filter((c) => order.has(setIdFromCardId(c.id))) : found;
  return [...res].sort((a, b) => {
    const sa = order.get(setIdFromCardId(a.id)) ?? -1;
    const sb = order.get(setIdFromCardId(b.id)) ?? -1;
    if (sa !== sb) return sb - sa;
    return byNumber(a.localId, b.localId);
  });
}

/** Ids of the cards of one set that pass these filters, as the database tells them. */
export async function filterSet(setId: string, filters: string): Promise<Set<string>> {
  const data = await fetchJson<CardBrief[]>(`/cards?set.id=${encodeURIComponent(`eq:${setId}`)}&${filters}`);
  if (!Array.isArray(data)) throw new Error('TCGdex: unexpected answer to a filtered list');
  return new Set(data.map((c) => c.id));
}

/**
 * Cards of one Pokémon in an Asian database, found through its English name: the name is looked up
 * in the international database to get the Pokédex number, which is the same everywhere.
 */
export async function searchByEnglishName(query: string, db: CardDb, limit = 120): Promise<CardBrief[]> {
  const en = await searchByName(query, 20);
  for (const brief of en.slice(0, 4)) {
    const dex = await getCardDetail(brief.id)
      .then((d) => d.dexId?.[0])
      .catch(() => undefined);
    if (!dex) continue;
    return fetchJson<CardBrief[]>(`/cards?dexId=${dex}&pagination:page=1&pagination:itemsPerPage=${limit}`, db);
  }
  return [];
}

const SUFFIX = /\s?(ex|EX|GX|VMAX|VSTAR|V)$/;

/**
 * English name of a card from an Asian database, which Brazilian stores use for every print.
 * It comes from the international cards of the same Pokédex number, keeping the kind of card (ex, V...).
 */
export async function englishName(card: Pick<Card, 'name' | 'dexId' | 'db'>): Promise<string | undefined> {
  if (!card.db) return card.name;
  const dex = card.dexId?.[0];
  if (!dex) return undefined;
  const briefs = await cachedJson<CardBrief[]>(`/cards?dexId=${dex}&pagination:page=1&pagination:itemsPerPage=100`, 30 * DAY).catch(() => []);
  const kind = card.name.match(SUFFIX)?.[1];
  const names = briefs.map((b) => b.name).filter((n) => (n.match(SUFFIX)?.[1] ?? '') === (kind ?? ''));
  // The plain name of the Pokémon is the one most cards carry ("Zorua", not "N's Zorua").
  const tally = new Map<string, number>();
  for (const n of names) tally.set(n, (tally.get(n) ?? 0) + 1);
  return [...tally.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0]?.[0];
}

/** International cards with exactly this English name ("Iron Leaves ex"), newest first as the database lists them. */
export async function cardsNamed(name: string, limit = 40): Promise<Card[]> {
  // The search finds pieces of names ("Rika" is in every "Erika's ..."), so it is asked for more than it keeps.
  const briefs = await searchByName(name, 250);
  const exact = briefs.filter((b) => normName(b.name.replace(/\s*\([^)]*\)$/, '')) === normName(name));
  return Promise.all((exact.length ? exact : briefs).slice(0, limit).map((b) => cardFromBrief(b)));
}

/** Sets whose official printed count equals `total` (for "123/217" style numbers). */
export async function setsWithOfficialCount(total: number): Promise<SetBrief[]> {
  const sets = await listSets();
  return sets.filter((s) => s.cardCount?.official === total).reverse();
}

/**
 * Cards found by what is printed in the corner, e.g. "121/103": every set of that size is checked
 * for that number. Works in any database.
 */
export async function findByPrinted(number: string, total: number, db: CardDb = 'en', max = 8): Promise<Card[]> {
  // Newest sets first: when many sets have the same size, the recent ones are the likely answer.
  const sets = (await listSets(db)).filter((s) => s.cardCount?.official === total).reverse().slice(0, max);
  const n = normNumber(number);
  const found = await Promise.all(
    sets.map(async (s) => {
      const set = await getSet(s.id, db).catch(() => null);
      const hit = set?.cards.find((c) => normNumber(c.localId) === n);
      return hit && set ? cardFromBrief(hit, set.name, db) : null;
    }),
  );
  return found.filter((c): c is Card => !!c);
}

// ---- International cards in another language (Portuguese, Spanish...) ----
// The ids are the same in every language of the international database, so a card keeps its
// English data and only borrows the name, the text and the picture of the other language.

const noLocal = new Map<string, number>();

/** Runs `load` in each folder of the language until one has the data. A 404 is remembered for a few days. */
async function inLocal<T>(lang: string, path: string, ttl: number): Promise<T | null> {
  for (const folder of LOCAL_PRINTS[lang] ?? []) {
    const miss = `tcgdex:${folder}:none:${path}`;
    let at = noLocal.get(miss);
    if (at === undefined) {
      at = Number(await cacheGet(miss).catch(() => null)) || 0;
      noLocal.set(miss, at);
    }
    if (Date.now() - at < 3 * DAY) continue;
    try {
      return await cachedJson<T>(path, ttl, folder);
    } catch (e) {
      if (/TCGdex 404/.test((e as Error).message)) {
        noLocal.set(miss, Date.now());
        void cacheSet(miss, String(Date.now()));
      }
    }
  }
  return null;
}

/** One set in a print language: its name and the names of its cards. Null when the set was not released in it. */
export const localSet = (setId: string, lang: string) => inLocal<SetDetail>(lang, `/sets/${encodeURIComponent(setId)}`, 7 * DAY);

/** Names of every set in a print language. */
export const localSets = (lang: string) => inLocal<SetBrief[]>(lang, '/sets', 7 * DAY);

/** Names of every series in a print language. */
export const localSeries = (lang: string) => inLocal<{ id: string; name: string }[]>(lang, '/series', 7 * DAY);

/** Full detail (name, attacks, abilities) of one card in a print language. */
export const localCard = (cardId: string, lang: string) => inLocal<CardDetail>(lang, `/cards/${encodeURIComponent(cardId)}`, 7 * DAY);

/**
 * Names in a print language by English name, read off every card the two databases share. With it,
 * a card of a set that was not put into the language still shows the name its other prints have
 * there ("Team Rocket's Murkrow" of one set and "Murkrow da Equipe Rocket" of another are one name).
 */
export async function localNameBook(lang: string): Promise<Record<string, string>> {
  const key = `tcgdex:names:${lang}`;
  const hit = mem.get(key);
  if (hit && Date.now() - hit.at < 7 * DAY) return hit.data as Record<string, string>;
  let saved: { at: number; data: Record<string, string> } | null = null;
  try {
    const raw = await cacheGet(key);
    saved = raw ? (JSON.parse(raw) as { at: number; data: Record<string, string> }) : null;
  } catch {
    // ignore cache errors
  }
  if (saved && Date.now() - saved.at < 7 * DAY) {
    mem.set(key, saved);
    return saved.data;
  }
  try {
    const local: CardBrief[] = [];
    for (const folder of LOCAL_PRINTS[lang] ?? []) local.push(...(await fetchJson<CardBrief[]>('/cards', folder).catch(() => [])));
    if (!local.length) throw new Error(`TCGdex sem cartas em ${lang}`);
    const english = new Map((await fetchJson<CardBrief[]>('/cards')).map((c) => [c.id, c.name]));
    // An English name goes by the name most of its prints carry in the language.
    const votes = new Map<string, Map<string, number>>();
    for (const c of local) {
      const name = english.get(c.id);
      if (!name || !c.name || c.name === name) continue;
      const k = normName(name);
      if (!votes.has(k)) votes.set(k, new Map());
      votes.get(k)!.set(c.name, (votes.get(k)!.get(c.name) ?? 0) + 1);
    }
    const data: Record<string, string> = {};
    for (const [k, v] of votes) data[k] = [...v].sort((a, b) => b[1] - a[1])[0][0];
    const entry = { at: Date.now(), data };
    mem.set(key, entry);
    void cacheSet(key, JSON.stringify(entry));
    return data;
  } catch (e) {
    if (saved) return saved.data;
    throw e;
  }
}

/** Cards whose name in a print language has the text, as English cards. */
export async function searchByLocalName(query: string, lang: string, limit = 60): Promise<Card[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  let found: CardBrief[] = [];
  for (const folder of LOCAL_PRINTS[lang] ?? []) {
    found = await fetchJson<CardBrief[]>(`/cards?name=like:${encodeURIComponent(q)}&pagination:page=1&pagination:itemsPerPage=${limit}`, folder).catch(() => []);
    if (found.length) break;
  }
  if (!found.length) {
    // Typed without the accents ("energia de agua"): the names of the language say how it is written.
    const book = await localNameBook(lang).catch(() => ({}) as Record<string, string>);
    for (const form of accentedForms(q, Object.values(book))) {
      for (const folder of LOCAL_PRINTS[lang] ?? []) {
        const more = await fetchJson<CardBrief[]>(`/cards?name=like:${encodeURIComponent(form)}&pagination:page=1&pagination:itemsPerPage=${limit}`, folder).catch(() => [] as CardBrief[]);
        found.push(...more.filter((c) => !found.some((x) => x.id === c.id)));
        if (more.length) break;
      }
    }
  }
  const order = await setOrder().catch(() => new Map<string, number>());
  const known = found.filter((c) => order.has(setIdFromCardId(c.id)));
  known.sort((a, b) => (order.get(setIdFromCardId(b.id)) ?? 0) - (order.get(setIdFromCardId(a.id)) ?? 0) || a.localId.localeCompare(b.localId, undefined, { numeric: true }));
  const out: Card[] = [];
  for (const b of known) {
    // The English card of the same id is the one the collection keeps.
    const set = await getSet(setIdFromCardId(b.id)).catch(() => null);
    const en = set?.cards.find((c) => c.id === b.id);
    if (en && set) out.push(await cardFromBrief(en, set.name));
  }
  // The other prints of the same cards, in sets that were not put into the language.
  const names = Array.from(new Set(out.map((c) => c.name))).slice(0, 4);
  // An Energy typed by its name at the store ("Energia M Magnética"), which the database does not know.
  if (!names.length && lang === 'PT') names.push(...energiesNamed(q).slice(0, 4).map(databaseEnergyName));
  for (const name of names) {
    for (const b of await searchByName(name, 60).catch(() => [] as CardBrief[])) {
      if (normName(b.name) === normName(name) && !out.some((c) => c.id === b.id)) out.push(await cardFromBrief(b));
    }
  }
  return out;
}

export { normName };
