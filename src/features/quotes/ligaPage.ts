import { LANG_NAMES, type Condition, type Lang } from '../../types';
import { pagePrices, type LigaFinish, type PageFinish, type PagePrice } from '../../lib/format';

/**
 * `lang`: the language every offer in `byCond` is of, when the page told the language of its offers
 * and one was asked for. `about`: the conditions whose price is an estimate (see PagePrice).
 */
export type LigaSummary = { min: number; avg?: number; max?: number; byCond: Partial<Record<Condition, number>>; lang?: Lang; about?: Condition[] };
/** What the copy to price is like beyond its finish, and what the page told of each offer besides its text. */
export type LigaAsk = { lang?: Lang; offers?: string[]; data?: PageData; /** The card is the Prize Pack print: the page has to be of that edition. */ prizePack?: boolean };

/**
 * What a card page lists of the card in its own script (seen on 2026-12-31): the range of each extra
 * (`p`, `m`, `g`: lowest, average, highest), all the offers, not only the first ones shown, and the
 * names of its codes. An offer has its condition (`q`), language (`l`), extras (`x`), price (`v`, 0 when
 * the page shows it as a picture), whether it is graded (`g`) and the kind of sale (`s`, 1 for a plain one).
 */
export type PageData = {
  code?: string;
  num?: string;
  price: Record<string, { p?: string; m?: string; g?: string }>;
  names?: Record<string, string>;
  langs?: Record<string, string>;
  stock: { q: number; l: number; x: string; v: number; g?: number; s?: number }[];
};
/** A card a list of the store shows: its address, and the text about it. */
export type PageLink = { u: string; t: string };

const PRIZE_PACK = /prize\s*pack/i;

/** True when a card page is of a Prize Pack edition: its title, above the prices, says so. */
export const isPrizePackPage = (text: string): boolean => PRIZE_PACK.test(text.slice(0, Math.max(0, text.search(/Pre[çc]o M[ée]dio/i))));

/**
 * What a card page of Liga Pokémon says about prices: the range it states (the price named "menor"
 * or "mínimo", with "médio" and "maior") and the lowest offer of each condition in its list of stores.
 * Null when the page has neither, which is when the person has to pick the price by eye.
 */
export function ligaSummary(text: string, finish: LigaFinish = 'normal', ask: LigaAsk = {}): LigaSummary | null {
  // The regular edition must never stand for the stamped print.
  if (ask.prizePack && !isPrizePackPage(text)) return null;
  const card = cardPage(text, finish, ask);
  if (card !== undefined) return card;
  if (finish === 'foil' || finish === 'foil-holo') finish = 'holo';
  if (finish === 'only') finish = 'normal';
  const prices = pagePrices(text, 200);
  const named = (re: RegExp) => prices.find((x) => x.label && re.test(x.label))?.value;
  const offers = prices.filter((x) => !x.label);
  // When the stores say which copies are foil, only the offers of the finish asked for count, and the
  // range of the page, which mixes them, is left aside. When none says, the page is of one finish:
  // fine for the card itself, while its reverse foil is picked by eye.
  const split = offers.some((x) => x.finish && x.finish !== 'normal');
  if (!split && finish === 'reverse') return null;
  const mine = split ? offers.filter((x) => x.finish === finish) : offers;
  const byCond: Partial<Record<Condition, number>> = {};
  for (const x of mine) if (x.cond && !(byCond[x.cond]! <= x.value)) byCond[x.cond] = x.value;
  const lowest = mine.length ? Math.min(...mine.map((x) => x.value)) : undefined;
  const min = split ? lowest : named(/^(menor|m[íi]nimo)$/i) ?? lowest;
  if (!min) return null;
  return split ? { min, byCond } : { min, avg: named(/^m[ée]dio$/i), max: named(/^(maior|m[áa]ximo)$/i), byCond };
}

const ORDER: Condition[] = ['M', 'NM', 'SP', 'MP', 'HP', 'D'];
const money = (s: string) => parseFloat(s.replace(/\./g, '').replace(',', '.'));
const PRICE = /R\$\s*([\d.]+,\d{2})/g;
const COND_LINE = /^\s*(NM|SP|MP|HP|M|D)\s*$/m;
/** The letter of each finish in the range of a card page: "N", "F" and, for reverse foil, "RF" (seen on 2026-12-28). */
const RANGE_NAMES = ['Menor', 'Médio', 'Maior'];
const RANGE_LABELS: Record<string, PageFinish> = { N: 'normal', F: 'holo', R: 'reverse', RF: 'reverse', RH: 'reverse', RV: 'reverse' };

/**
 * The prices of the card page of Liga Pokémon as it was in December 2026 (text a buyer copied from
 * the app): under "Preço Médio" a line per finish, a letter ("N", "F") then the lowest, average and
 * highest price; then one block per store offer ending in "Comprar", with the condition on a line of
 * its own, "Foil" or "Reverse Foil" when the copy is, and its price (the old and the new one on a
 * sale: the new one counts). Many offers show their price as a picture, so their text has none and
 * they are left out. Undefined when the text is not of this page.
 */
export function cardPagePrices(text: string, hints?: string[], prizePack?: boolean): PagePrice[] | undefined {
  const start = text.search(/Pre[çc]o M[ée]dio/i);
  // The offers come after "Lojas Vendendo"; each one from its "#006" line up to its "Comprar".
  const list = text.search(/Lojas Vendendo/i);
  const blocks = text
    .slice(Math.max(0, list))
    .split(/^\s*Comprar\s*$/m)
    .slice(0, -1)
    .map((b) => b.slice(Math.max(0, b.search(/^\s*#\S+\s*$(?![\s\S]*^\s*#\S+\s*$)/m))));
  if (start < 0 && !blocks.length) return undefined;
  const out: PagePrice[] = [];
  if (start >= 0) {
    const end = text.slice(start).search(/Vendas nos|Marketplace|Lojas Vendendo/i);
    const lines = text.slice(start, end < 0 ? undefined : start + end).split('\n').map((l) => l.trim());
    lines.forEach((line, i) => {
      const finish = RANGE_LABELS[line];
      if (!finish) return;
      lines.slice(i + 1, i + 4).forEach((l, j) => {
        const value = l.match(/^R\$\s*([\d.]+,\d{2})$/)?.[1];
        if (value) out.push({ label: RANGE_NAMES[j], finish, value: money(value) });
      });
    });
  }
  // The language of each offer is not in its text: it comes apart, one entry per offer, and only
  // counts when the entries are as many as the offers.
  const langs = hints?.length === blocks.length ? hints.map(offerLang) : [];
  const offers = blocks.map((block, i) => {
    const price = [...block.matchAll(PRICE)].pop()?.[1];
    const cond = block.match(COND_LINE)?.[1] as Condition | undefined;
    const finish: PageFinish = /reverse/i.test(block) ? 'reverse' : /\b(foil|holo)\b/i.test(block) ? 'holo' : 'normal';
    return { cond, finish, lang: langs[i], value: price ? money(price) : 0 } as PagePrice;
  });
  // Should the list mix editions, each offer names its own: the stamped ones and the regular ones stay apart.
  const stamped = blocks.map((b) => PRIZE_PACK.test(b));
  // The list comes from the lowest price up. While the written prices agree with that, an offer with
  // its price in a picture costs at most the next written one, which stands for it.
  const written = offers.filter((x) => x.value > 0).map((x) => x.value);
  if (written.every((v, i) => !i || v >= written[i - 1])) {
    let next = 0;
    for (let i = offers.length - 1; i >= 0; i--) {
      if (offers[i].value > 0) next = offers[i].value;
      else if (next) offers[i] = { ...offers[i], value: next, about: true };
    }
  }
  out.push(...offers.filter((x, i) => x.value > 0 && (prizePack === undefined || !stamped.includes(!stamped[0]) || stamped[i] === prizePack)));
  return out;
}

/** The extras of the store that are a finish. Any other one ("Promo", "Shattered Holo") is a print apart. */
const EXTRAS: Record<string, PageFinish> = { '0': 'normal', '2': 'holo', '3': 'reverse' };

/**
 * The prices of a card page from what its script lists. The text of the page shows the range of the
 * normal print and of one foil only, "F", which on a card with both is the plain foil and not the
 * reverse; and only the first offers, the cheapest ones. Here each finish has its own range, and every
 * offer its language. An offer shown as a picture is still not read: as in the text, it stands for the
 * next price written, except the first one of a finish, which costs the lowest price of its range.
 */
export function dataPrices(data: PageData): PagePrice[] {
  const out: PagePrice[] = [];
  const lowest: Partial<Record<PageFinish, number>> = {};
  for (const [extra, range] of Object.entries(data.price)) {
    const finish = EXTRAS[extra];
    if (!finish) continue;
    [range.p, range.m, range.g].forEach((v, i) => {
      const value = parseFloat(v ?? '');
      if (value > 0) out.push({ label: RANGE_NAMES[i], finish, value });
      if (value > 0 && !i) lowest[finish] = value;
    });
  }
  const written = data.stock.filter((x) => x.v > 0).map((x) => x.v);
  const sorted = written.every((v, i) => !i || v >= written[i - 1]);
  const bound: number[] = [];
  let next = 0;
  for (let i = data.stock.length - 1; i >= 0; i--) {
    if (data.stock[i].v > 0) next = data.stock[i].v;
    bound[i] = next;
  }
  const seen = new Set<PageFinish>();
  data.stock.forEach((x, i) => {
    const finish = EXTRAS[x.x];
    if (!finish || x.g || (x.s ?? 1) !== 1) return;
    const first = !seen.has(finish);
    seen.add(finish);
    const cond = ORDER[x.q - 1];
    const lang = offerLang(data.langs?.[x.l] ?? '');
    const offer = { cond, finish, lang };
    if (x.v > 0) return out.push({ ...offer, value: x.v });
    if (!sorted) return;
    const low = lowest[finish];
    if (first && low && (!bound[i] || low <= bound[i])) out.push({ ...offer, value: low });
    else if (bound[i]) out.push({ ...offer, value: bound[i], about: true });
  });
  return out;
}

/** The prices of a card page: from its script when that was read, from its text otherwise. */
const allPrices = (text: string, ask: Pick<LigaAsk, 'offers' | 'data' | 'prizePack'>): PagePrice[] | undefined => {
  const listed = ask.data && dataPrices(ask.data);
  return listed?.length ? listed : cardPagePrices(text, ask.offers, ask.prizePack);
};

/**
 * The prices of the finish asked for. "foil" is the second print of a card with two: every foil offer,
 * reverse or not, and the range of the reverse foil ("RF") when the page has one, else the foil one ("F").
 */
const ofFinish = (all: PagePrice[], finish: LigaFinish, listed = false): PagePrice[] => {
  if (finish === 'only') {
    // A card of one finish: the store may file it as normal or as foil.
    const normal = all.filter((x) => x.finish === 'normal');
    if (listed) {
      // With every offer at hand, the card is under the finish most stores file it by: one offer filed
      // by mistake as normal does not stand for the many in foil (Lileep SCR 145, seen on 2027-01-02).
      const offers = (f: PageFinish) => all.filter((x) => x.finish === f && !x.label).length;
      const most = (['normal', 'holo', 'reverse'] as const).reduce((a, b) => (offers(b) > offers(a) ? b : a));
      if (offers(most)) return all.filter((x) => x.finish === most);
    }
    return normal.length ? normal : all;
  }
  if (listed && (finish === 'foil' || finish === 'foil-holo')) {
    // Each foil has a range of its own. A store may file the foil of the card under the other one, so
    // that one stands for it when the page has nothing under its own.
    const own: PageFinish = finish === 'foil' ? 'reverse' : 'holo';
    const other: PageFinish = finish === 'foil' ? 'holo' : 'reverse';
    const mine = all.filter((x) => x.finish === own);
    return mine.length ? mine : all.filter((x) => x.finish === other);
  }
  if (finish !== 'foil' && finish !== 'foil-holo') return all.filter((x) => x.finish === finish);
  const range: PageFinish = all.some((x) => x.label && x.finish === 'reverse') ? 'reverse' : 'holo';
  return all.filter((x) => (x.label ? x.finish === range : x.finish !== 'normal'));
};

const plainName = (s: string) => s.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

/**
 * The card a page is of, when it is not the one asked for ("Bronzong (064/084)"): the title of a card
 * page carries the numbering. Undefined when the page is of the card, or does not tell. The number
 * has to match, and with it the size of the set or the name, as the sizes of the card database are
 * not always the ones of the store.
 */
export function otherCard(text: string, label?: string): string | undefined {
  // Cards that share a number in a Prize Pack get a letter after it, which the card itself does not have: "(036b/90)".
  const TITLE = /([^\n\r()]*?)\s*\(\s*([A-Z]*)0*(\d+)[a-z]?\s*\/\s*0*(\d+|∞)\s*\)/g;
  const end = text.search(/Pre[çc]o M[ée]dio/i);
  const read = (s: string) => [...s.matchAll(TITLE)].map((m) => ({ title: m[0].trim(), name: plainName(m[1]), number: `${m[2]}${m[3]}`, size: m[4] }));
  const want = label ? read(label)[0] : undefined;
  if (!want || end < 0) return undefined;
  const titles = read(text.slice(0, end));
  if (!titles.length || titles.some((t) => t.number === want.number && (t.size === want.size || t.name === want.name))) return undefined;
  // The title is the last numbering before the prices.
  return titles[titles.length - 1].title;
}

/** True when the store answered that it has no such card. */
export const foundNothing = (text: string): boolean => /nenhum item encontrado/i.test(text) && !/Lojas Vendendo/i.test(text);

/** The edition of a card: its name as the card database writes it, in English, and its code. */
export type Edition = { name?: string; code?: string };

/**
 * The page of the card in a list of the store. Two expansions can have a card with the same name and
 * numbering ("Weedle (001/086)" is in Holon Research Tower and in Chaos Rising), and then the address
 * by name and number opens a list, which writes each edition in English. Undefined when the text is of
 * no such list, or the list does not have the edition: nothing is guessed.
 */
export function listedPage(text: string, links: PageLink[] | undefined, uri: string, label?: string, edition?: Edition): string | undefined {
  if (!label || !edition?.name || /Pre[çc]o M[ée]dio\s*\n|Lojas Vendendo/i.test(text)) return undefined;
  const name = plainName(edition.name);
  const want = plainName(label);
  const names = (t: string) => t.split('\n').some((l) => plainName(l) === name);
  // The name and the numbering come on two lines, and the edition on the next one.
  const inList = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!inList.some((l, i) => plainName(l) === name && plainName(inList.slice(Math.max(0, i - 2), i).join(' ')) === want)) return undefined;
  const mine = [...new Set((links ?? []).filter((l) => names(l.t) && plainName(l.t).includes(want)).map((l) => l.u))].filter((u) => !!ligaPageToKeep(u) && !sameLigaPage(u, uri));
  if (mine.length) return mine.length === 1 ? mine[0] : undefined;
  // No address of its own in what was read: the store takes the edition by its code, most times the one of the card.
  return edition.code && !/[?&]ed=/.test(uri) ? `${uri}&ed=${encodeURIComponent(edition.code)}` : undefined;
}

const LANG_WORDS: [RegExp, Lang][] = [
  [/portugu/i, 'PT'], [/ingl[eê]s|english/i, 'EN'], [/japon|japanese/i, 'JP'], [/chin[eê]s|chinese/i, 'ZH'], [/corean|korean/i, 'KO'],
  [/espanhol|spanish/i, 'ES'], [/franc[eê]s|french/i, 'FR'], [/alem[aã]o|german/i, 'DE'], [/italian/i, 'IT'],
];
const LANG_CODES: Record<string, Lang> = { ptbr: 'PT', 'pt-br': 'PT', br: 'PT', pt: 'PT', us: 'EN', en: 'EN', gb: 'EN', uk: 'EN', jp: 'JP', ja: 'JP', cn: 'ZH', zh: 'ZH', kr: 'KO', ko: 'KO', es: 'ES', fr: 'FR', de: 'DE', it: 'IT' };

/**
 * The language of an offer, from what its row carries besides text (the title of its flag, the name
 * of the picture or of its style). Undefined when the row names no language, or more than one.
 */
export function offerLang(hint: string): Lang | undefined {
  const found = new Set<Lang>();
  for (const [re, lang] of LANG_WORDS) if (re.test(hint)) found.add(lang);
  if (!found.size) {
    // A flag named by a code ("flags/br.png", "flag-us"): only in the parts that speak of a flag or a language.
    for (const part of hint.toLowerCase().split('|')) {
      if (!/flag|bandeira|idioma|lang/.test(part)) continue;
      for (const m of part.matchAll(/(?:^|[\/_.\s-])(ptbr|pt-br|br|pt|us|en|gb|uk|jp|ja|cn|zh|kr|ko|es|fr|de|it)(?=[._\s-]|$)/g)) found.add(LANG_CODES[m[1]]);
    }
  }
  return found.size === 1 ? [...found][0] : undefined;
}

/**
 * The prices a page shows for one finish: on a card page only that finish, on another page, or with
 * no finish (a card with more than one foil), all of them.
 */
export function pricesFor(text: string, finish: LigaFinish | undefined, hints?: string[], data?: PageData): PagePrice[] {
  const card = allPrices(text, { offers: hints, data })?.filter((x) => !x.about);
  return card ? (finish ? ofFinish(card, finish, !!data) : card) : pagePrices(text, 200);
}

/** ligaSummary of a card page; null when it has no price of this finish, undefined when it is no card page. */
function cardPage(text: string, finish: LigaFinish, ask: LigaAsk): LigaSummary | null | undefined {
  const all = allPrices(text, ask);
  if (!all) return undefined;
  // Offers of a foil with a pattern (Poké Ball, Master Ball): the card has more than one foil, which
  // only a filter of the page tells apart, so its foils are priced by hand.
  const patterns = ask.data ? Object.keys(ask.data.price).map((x) => ask.data?.names?.[x] ?? '') : [];
  if (finish !== 'normal' && finish !== 'only' && /(pok[eé]|master)\s*ball/i.test([text.slice(Math.max(0, text.search(/Lojas Vendendo/i))), ...patterns].join('\n'))) return null;
  const mine = ofFinish(all, finish, !!ask.data);
  const named = (label: string) => mine.find((x) => x.label === label)?.value;
  // When the page tells the language of its offers, only the ones in the language of the copy count.
  const told = !!ask.lang && all.some((x) => !x.label && x.lang);
  const offers = mine.filter((x) => !x.label && (!told || x.lang === ask.lang));
  const best: Partial<Record<Condition, PagePrice>> = {};
  for (const x of offers) {
    const b = x.cond && best[x.cond];
    // The lowest of each condition; of two alike, the one whose price is written.
    if (x.cond && (!b || x.value < b.value || (x.value === b.value && b.about && !x.about))) best[x.cond] = x;
  }
  const byCond: Partial<Record<Condition, number>> = {};
  for (const c of ORDER) if (best[c]) byCond[c] = best[c]!.value;
  const about = ORDER.filter((c) => best[c]?.about);
  const min = named('Menor') ?? (offers.length ? Math.min(...offers.map((x) => x.value)) : undefined);
  if (!min) return null;
  const more = { ...(told ? { lang: ask.lang } : {}), ...(about.length ? { about } : {}) };
  return named('Menor') ? { min, avg: named('Médio'), max: named('Maior'), byCond, ...more } : { min, byCond, ...more };
}


/**
 * The price for a copy in one condition: the lowest offer in it; when there is none, the lowest offer
 * in a better condition (a near mint copy is not sold for the price of a played one); only then the
 * lowest of the page. `cond` says which condition the price is of.
 */
export function priceFor(q: { byCond?: Partial<Record<Condition, number>>; min?: number; brl?: number }, cond: Condition): { brl?: number; cond?: Condition } {
  const exact = q.byCond?.[cond];
  if (exact) return { brl: exact, cond };
  const better = ORDER.slice(0, ORDER.indexOf(cond))
    .map((c) => [c, q.byCond?.[c]] as const)
    .filter((x): x is readonly [Condition, number] => !!x[1])
    .sort((a, b) => a[1] - b[1])[0];
  if (better) return { brl: better[1], cond: better[0] };
  return { brl: q.min ?? q.brl, cond: undefined };
}

/** True when the price is of an offer in the condition asked for, and written: anything else is an approximation. */
export const isExact = (q: { auto?: boolean; cond?: Condition; about?: Condition[] }): boolean => !q.auto || (!!q.cond && !q.about?.includes(q.cond));

/**
 * The address to keep for a card priced by hand on `url`: a page of one card at Liga Pokémon. A
 * search lists many cards, so its lowest price is not the one of this card and it is not kept.
 */
export const ligaPageToKeep = (url?: string): string | undefined => {
  const m = url?.trim().match(/^https:\/\/(?:[\w-]+\.)?ligapokemon\.com\.br\/[^\s]*$/i);
  if (!m || /view=cards(\/|%2F)search/i.test(m[0]) || !/view=cards(\/|%2F)card\b/i.test(m[0])) return undefined;
  return m[0];
};

/** True when two addresses of the store name the same page, whatever the encoding of the name. */
export const sameLigaPage = (a?: string, b?: string): boolean => {
  if (!a || !b) return false;
  const norm = (u: string) => {
    try {
      return decodeURIComponent(u.replace(/\+/g, ' ')).replace(/#.*$/, '').replace(/^https:\/\/(www\.)?/i, '').toLowerCase();
    } catch {
      return u.toLowerCase();
    }
  };
  return norm(a) === norm(b);
};

/**
 * What a quote read from the page stands for, next to the condition and the language asked for: the
 * exact offer, or what took its place when the page had none.
 */
export function quoteNote(q: { cond?: Condition; lang?: Lang; about?: Condition[]; byCond?: Partial<Record<Condition, number>> }, cond: Condition): string {
  const inLang = q.lang ? ` em ${LANG_NAMES[q.lang].replace(/ \(.*\)$/, '').toLowerCase()}` : '';
  if (q.cond && q.cond !== cond) return `Sem anúncio ${cond}${inLang} na Liga · menor preço ${q.cond}${inLang}, estado melhor`;
  if (q.cond) return `Menor preço ${q.cond}${inLang} na Liga Pokémon${q.about?.includes(q.cond) ? ' · aproximado, o anúncio mostra o preço em imagem' : ''}`;
  const any = q.lang ? 'em qualquer estado e idioma' : 'em qualquer estado';
  return Object.keys(q.byCond ?? {}).length || q.lang ? `Sem anúncio ${cond}${inLang} na Liga · menor preço ${any}` : `Menor preço na Liga Pokémon, ${any}`;
}

/**
 * True when what the store answered is its check that a person is browsing, not the page asked
 * for. The app never answers that check: it shows the page so the person can.
 */
export const isHumanCheck = (text: string): boolean =>
  /just a moment|performing security verification|verif(y|ies|ying) (that )?you are not a (ro)?bot|(executando|realizando) (a )?verifica[çc][ãa]o de seguran[çc]a|verifica(r|ndo)? se voc[êe] n[ãa]o [ée] um (ro)?b[ôo]t?|verif(y|ying) you are human|verifique se voc[êe] [ée] humano|confirme que voc[êe] [ée] humano|verificando se voc[êe] [ée] humano|checking your browser|needs to review the security of your connection|precisa (analisar|verificar) a seguran[çc]a da sua conex[ãa]o|cf-turnstile|attention required/i.test(
    text,
  );
