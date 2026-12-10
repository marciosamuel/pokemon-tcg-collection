import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Card, Category } from '../types';
import { CODE_NAMES, normalizeCode } from './setCodes';

const BASE = 'https://api.tcgdex.net/v2/en';
const DAY = 24 * 60 * 60 * 1000;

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
  set: { id: string; name: string };
  legal?: { standard?: boolean; expanded?: boolean };
  pricing?: Pricing;
};

const mem = new Map<string, { at: number; data: unknown }>();

async function cachedJson<T>(path: string, ttl: number): Promise<T> {
  const key = `tcgdex:${path}`;
  const hit = mem.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.data as T;
  try {
    const raw = await AsyncStorage.getItem(key);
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
    const data = await fetchJson<T>(path);
    const entry = { at: Date.now(), data };
    mem.set(key, entry);
    AsyncStorage.setItem(key, JSON.stringify(entry)).catch(() => undefined);
    return data;
  } catch (e) {
    // Offline: fall back to a stale cached copy if we have one.
    const raw = await AsyncStorage.getItem(key).catch(() => null);
    if (raw) return (JSON.parse(raw) as { data: T }).data;
    throw e;
  }
}

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`TCGdex ${res.status} em ${path}`);
  return (await res.json()) as T;
}

export function imageUrl(image: string | undefined, quality: 'low' | 'high' = 'low', ext: 'webp' | 'png' | 'jpg' = 'webp') {
  return image ? `${image}/${quality}.${ext}` : undefined;
}

export function setIdFromCardId(cardId: string): string {
  const i = cardId.lastIndexOf('-');
  return i > 0 ? cardId.slice(0, i) : cardId;
}

export const normNumber = (s: string) => s.trim().toUpperCase().replace(/^0+(?=\d)/, '');
const normName = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');

export async function listSets(): Promise<SetBrief[]> {
  return cachedJson<SetBrief[]>('/sets', 2 * DAY);
}

export async function getSet(id: string): Promise<SetDetail> {
  return cachedJson<SetDetail>(`/sets/${encodeURIComponent(id)}`, 3 * DAY);
}

export async function getCardDetail(id: string): Promise<CardDetail> {
  return cachedJson<CardDetail>(`/cards/${encodeURIComponent(id)}`, 1 * DAY);
}

/** Position of each set in release order (newer = bigger). */
export async function setOrder(): Promise<Map<string, number>> {
  const sets = await listSets();
  return new Map(sets.map((s, i) => [s.id, i]));
}

// ---- Set code resolution ----

const CODE_MAP_KEY = 'pokedeck:codeMap:v1';
let codeMap: Record<string, string[]> | null = null;
let setToCode: Record<string, string> | null = null;
let scanned = false;

async function loadCodeMap() {
  if (codeMap) return;
  try {
    const raw = await AsyncStorage.getItem(CODE_MAP_KEY);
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
  AsyncStorage.setItem(CODE_MAP_KEY, JSON.stringify(codeMap)).catch(() => undefined);
}

/** TCGdex set ids for a TCG Live code (e.g. "DLR"). The first is the main set. */
export async function resolveSetIds(rawCode: string): Promise<string[]> {
  await loadCodeMap();
  const code = normalizeCode(rawCode);
  if (codeMap![code]?.length) return codeMap![code];
  const sets = await listSets();
  const names = CODE_NAMES[code];
  if (names) {
    const wanted = names.map(normName);
    const exact = sets.filter((s) => wanted.includes(normName(s.name)));
    const prefix = sets.filter((s) => !exact.includes(s) && wanted.some((w) => normName(s.name).startsWith(w)));
    const ids = [...exact, ...prefix].map((s) => s.id);
    if (ids.length) {
      remember(code, ids);
      return ids;
    }
  }
  // Fall back to the tcgOnline field (works for older sets).
  if (!scanned) {
    await scanTcgOnline(sets);
    if (codeMap![code]?.length) return codeMap![code];
  }
  return [];
}

async function scanTcgOnline(sets: SetBrief[]) {
  scanned = true;
  const pending = [...sets].reverse();
  const workers = Array.from({ length: 6 }, async () => {
    while (pending.length) {
      const s = pending.shift()!;
      if (setToCode![s.id]) continue;
      try {
        const d = await getSet(s.id);
        if (d.tcgOnline) remember(normalizeCode(d.tcgOnline), [d.id]);
      } catch {
        // ignore
      }
    }
  });
  await Promise.all(workers);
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
    if (d.tcgOnline) {
      const code = normalizeCode(d.tcgOnline);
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

export function cardFromDetail(d: CardDetail, setCode: string): Card {
  return {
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
    trainerType: d.trainerType,
    energyType: d.energyType,
    dexId: d.dexId,
    detailed: true,
  };
}

export async function cardFromBrief(b: CardBrief, setName?: string): Promise<Card> {
  const setId = setIdFromCardId(b.id);
  return {
    id: b.id,
    name: b.name,
    setId,
    setName,
    setCode: await codeForSet(setId),
    number: b.localId,
    image: b.image,
  };
}

/** Fetch full detail and return an enriched Card. */
export async function fetchCard(id: string): Promise<{ card: Card; detail: CardDetail }> {
  const detail = await getCardDetail(id);
  const code = await codeForSet(detail.set.id);
  return { card: cardFromDetail(detail, code), detail };
}

/** Find a card by TCG Live code + number, e.g. ("DLR", "69"). */
export async function findByCode(code: string, number: string): Promise<Card | null> {
  const ids = await resolveSetIds(code);
  const n = normNumber(number);
  for (const id of ids) {
    try {
      const set = await getSet(id);
      const hit = set.cards.find((c) => normNumber(c.localId) === n);
      if (hit) {
        const card = await cardFromBrief(hit, set.name);
        return { ...card, setCode: normalizeCode(code) };
      }
    } catch {
      // try next
    }
  }
  return null;
}

/** Search cards by name across every set. Newest prints first. */
export async function searchByName(query: string, limit = 120): Promise<CardBrief[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const res = await fetchJson<CardBrief[]>(
    `/cards?name=like:${encodeURIComponent(q)}&pagination:page=1&pagination:itemsPerPage=${limit}`,
  );
  const order = await setOrder().catch(() => new Map<string, number>());
  return [...res].sort((a, b) => {
    const sa = order.get(setIdFromCardId(a.id)) ?? -1;
    const sb = order.get(setIdFromCardId(b.id)) ?? -1;
    if (sa !== sb) return sb - sa;
    return a.localId.localeCompare(b.localId, undefined, { numeric: true });
  });
}

/** Sets whose official printed count equals `total` (for "123/217" style numbers). */
export async function setsWithOfficialCount(total: number): Promise<SetBrief[]> {
  const sets = await listSets();
  return sets.filter((s) => s.cardCount?.official === total).reverse();
}

export { normName };
