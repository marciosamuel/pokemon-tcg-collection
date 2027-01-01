import { ligaEnergyName } from './energyNames';
import { CONDITION_LABELS, FINISH_LABELS, type Card, type Category, type Condition, type Finish, type Lang } from '../types';
import { printName } from '../features/cards/finishes';

export const padNumber = (n: string) => (/^\d+$/.test(n) ? n.padStart(3, '0') : n);

export const cardCode = (c: Pick<Card, 'setCode' | 'number'>) => `${c.setCode} ${padNumber(c.number)}`;

/** One line in TCG Live import format: "4 Inkay DLR 68". */
export const tcgLiveLine = (qty: number, c: Card) => `${qty} ${c.name} ${c.setCode} ${c.number.replace(/^0+(?=\d)/, '')}`;

export const categoryLabel: Record<Category, string> = { Pokemon: 'Pokémon', Trainer: 'Treinador', Energy: 'Energia' };

export function exportTcgLive(entries: { card: Card; qty: number }[], line: (qty: number, c: Card) => string = tcgLiveLine): string {
  const groups: Record<Category, { card: Card; qty: number }[]> = { Pokemon: [], Trainer: [], Energy: [] };
  for (const e of entries) groups[e.card.category ?? 'Pokemon'].push(e);
  const sum = (xs: { qty: number }[]) => xs.reduce((a, b) => a + b.qty, 0);
  const parts: string[] = [];
  const head: Record<Category, string> = { Pokemon: 'Pokémon', Trainer: 'Trainer', Energy: 'Energy' };
  (['Pokemon', 'Trainer', 'Energy'] as Category[]).forEach((k) => {
    if (!groups[k].length) return;
    parts.push(`${head[k]}: ${sum(groups[k])}`);
    for (const e of groups[k]) parts.push(line(e.qty, e.card));
    parts.push('');
  });
  parts.push(`Total Cards: ${sum(entries)}`);
  return parts.join('\n');
}

export const fmtBRL = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

const RARITY_PT: Record<string, string> = {
  common: 'Comum',
  uncommon: 'Incomum',
  rare: 'Rara',
  'holo rare': 'Rara Holo',
  'rare holo': 'Rara Holo',
  'double rare': 'Rara Dupla',
  'ultra rare': 'Ultra Rara',
  'illustration rare': 'Ilustração Rara',
  'special illustration rare': 'Ilustração Rara Especial',
  'hyper rare': 'Hiper Rara',
  'mega hyper rare': 'Mega Hiper Rara',
  'shiny rare': 'Rara Brilhante',
  'shiny ultra rare': 'Ultra Rara Brilhante',
  'ace spec rare': 'ACE SPEC',
  'black white rare': 'Rara Preto e Branco',
  promo: 'Promo',
  none: '',
};

/** Rarity in Portuguese; unknown rarities stay as the API names them. */
export const rarityLabel = (rarity?: string) => (rarity ? RARITY_PT[rarity.toLowerCase()] ?? rarity : '');

export type OfferInfo = { lang?: string; condition?: Condition; finish?: Finish; price?: number };

/** "Foil · PT · NM · R$ 5,00" for an offered card; empty when nothing was filled in. */
export function offerDetails(e: OfferInfo): string {
  return [e.finish && e.finish !== 'normal' ? FINISH_LABELS[e.finish] : undefined, e.lang, e.condition, e.price ? fmtBRL(e.price) : undefined]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Text list for a message. Each card takes one line with name, code and set, and offered cards
 * get a second line with rarity, finish, language, condition and price.
 */
export function plainList(entries: ({ card: Card; qty: number } & OfferInfo)[], code = true): string {
  return entries
    .map((e) => {
      const head = `• ${e.qty}x ${e.card.name}${code ? ` (${cardCode(e.card)})` : ''}${e.card.setName ? ` · ${e.card.setName}` : ''}${printName(e.card) ? ` · ${printName(e.card)}` : ''}`;
      const isOffer = !!(e.lang || e.condition || e.finish || e.price);
      const details = isOffer ? [rarityLabel(e.card.rarity), offerDetails(e)].filter(Boolean).join(' · ') : '';
      return details ? `${head}\n   ${details}` : head;
    })
    .join('\n');
}

/** One short line per card: quantity, name, code and, when there is one, the price. */
export function simpleList(entries: ({ card: Card; qty: number } & OfferInfo)[], code = true): string {
  return entries.map((e) => `• ${e.qty}x ${e.card.name}${code ? ` (${cardCode(e.card)})` : ''}${printName(e.card) ? ` · ${printName(e.card)}` : ''}${e.price ? ` · ${fmtBRL(e.price)}` : ''}`).join('\n');
}

/** "Estado: NM = praticamente nova, SP = pouco jogada" for the conditions that appear in a list. */
export function conditionLegend(entries: OfferInfo[]): string {
  const used = Array.from(new Set(entries.map((e) => e.condition).filter((c): c is Condition => !!c)));
  if (!used.length) return '';
  const order = Object.keys(CONDITION_LABELS) as Condition[];
  used.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return `Estado: ${used.map((c) => `${c} = ${CONDITION_LABELS[c].toLowerCase()}`).join(', ')}`;
}

/**
 * Liga Pokémon writes the older mechanics with a hyphen and in capitals: "Mew-VMAX", "Pikachu-V",
 * "Arceus-VSTAR", "Charizard-GX", "Mewtwo-EX". Today's lowercase "ex" stays as it is ("Pikachu ex").
 */
export const ligaCardName = (name: string) =>
  // A basic energy has no "Basic" there, and the type of a special one is a letter.
  ligaEnergyName(name)
    .replace(/[ -](VMAX|VSTAR|V-UNION|V|GX)$/i, (_, s: string) => `-${s.toUpperCase()}`)
    .replace(/[ -]EX$/, '-EX');

export const ligaUrl = (name: string) =>
  `https://www.ligapokemon.com.br/?view=cards/search&card=${encodeURIComponent(ligaCardName(name))}`;

/** A set of promotional cards, which has no size: Liga Pokémon writes its numbering as "118/∞". */
export const isPromoSet = (set?: { id: string; name?: string }): boolean =>
  !!set && (/promo/i.test(set.name ?? '') || /^(basep|np|dpp|hgssp|bwp|xyp|smp|swshp|svp|mep)$/i.test(set.id));

/**
 * The set of basic energies of the Mega Evolution series. Liga Pokémon lists its 16 cards as two
 * designs of 8: "Water Energy (Mega Evolution) (MEE003/008)" and, from 009 on,
 * "Water Energy (30th Celebration) (MEE011/008)" (seen at the store on 2026-12-14).
 */
export const isEnergySet = (set?: { id: string; name?: string }): boolean => !!set && (/^mee$/i.test(set.id) || /mega evolution energ/i.test(set.name ?? ''));

const ENERGY_SET_SIZE = 8;
const energyNumber = (number: string) => `MEE${String(parseInt(number, 10)).padStart(3, '0')}`;

/** The number Liga Pokémon files a card under: the printed one, or "MEE011" for those energies. */
export const ligaNumber = (number: string, energies?: boolean) => (energies && /^\d+$/.test(number) ? energyNumber(number) : number);

/** "(005/048)" as printed on the card, or "(118/∞)" for a promo. Empty without a plain number or a size. */
const ligaNumbering = (number: string, official?: number, promo?: boolean, energies?: boolean): string => {
  if (!/^\d+$/.test(number)) return '';
  if (energies) return ` (${parseInt(number, 10) > ENERGY_SET_SIZE ? '30th Celebration' : 'Mega Evolution'}) (${energyNumber(number)}/${String(ENERGY_SET_SIZE).padStart(3, '0')})`;
  if (promo) return ` (${number}/∞)`;
  return official ? ` (${number}/${String(official).padStart(number.length, '0')})` : '';
};

/**
 * "Pikachu (005/048)": the way Liga Pokémon names one exact print, with the number as it is printed
 * and the size of the set, or "Pikachu (118/∞)" for a promo. Undefined when the card has no plain
 * number (galleries, old promos).
 */
export function ligaName(card: Pick<Card, 'name' | 'number'>, official?: number, promo?: boolean, energies?: boolean): string | undefined {
  const numbering = ligaNumbering(card.number, official, promo, energies);
  return numbering ? `${ligaCardName(card.name)}${numbering}` : undefined;
}

/** "Compra por Lista" of Liga Pokémon, where a list is pasted (it asks for a login). */
export const LIGA_LIST_URL = 'https://www.ligapokemon.com.br/?view=cards/lista';

/** What Liga Pokémon reads after each line of a list: the condition and the languages that will do. */
export const LIGA_LIST_TAGS = '[qualidade=nm][idioma=pten]';

/**
 * Lines for "Compra por Lista" of Liga Pokémon: quantity, name, printed number and the tags, as in
 * "1 Larry's Skill (139/131) [qualidade=nm][idioma=pten]" (format given by a buyer on 2026-12-14).
 * A card without a plain number goes by its name alone.
 */
export function ligaShoppingList(rows: { qty: number; name: string; number: string; official?: number; promo?: boolean; energies?: boolean }[]): string {
  return rows.map((r) => `${r.qty} ${ligaCardName(r.name)}${ligaNumbering(r.number, r.official, r.promo, r.energies)} ${LIGA_LIST_TAGS}`).join('\n');
}

/** The finish an offer is of: "normal" when its row names none. */
export type PageFinish = 'normal' | 'holo' | 'reverse';
/**
 * The finish a card is looked up by at Liga: one of the page's; "foil", the second print of a card with
 * two, which is its reverse foil, or "foil-holo" when it is a plain foil; or "only", for a card of one
 * finish: whichever the page has.
 */
export type LigaFinish = PageFinish | 'foil' | 'foil-holo' | 'only';
/**
 * `lang`: the language of the copy offered, when the page told it. `about`: the offer shows its price
 * as a picture, and `value` is the next price written in a list sorted from the lowest (so at most that).
 */
export type PagePrice = { label?: string; cond?: Condition; finish?: PageFinish; lang?: Lang; about?: boolean; value: number };

const finishIn = (row: string): PageFinish => (/reverse/i.test(row) ? 'reverse' : /\b(foil|holo|holofoil)\b/i.test(row) ? 'holo' : 'normal');

const COND_TOKEN = /(?:^|[^A-Za-zÀ-ú0-9])(NM|SP|MP|HP|M|D)(?![A-Za-zÀ-ú0-9])/g;
const lastCond = (chunk: string) => [...chunk.matchAll(COND_TOKEN)].pop()?.[1] as Condition | undefined;
const firstCond = (chunk: string) => chunk.matchAll(COND_TOKEN).next().value?.[1] as Condition | undefined;

/**
 * Prices in reais found in the text of a store page, in the order they appear and without repeats.
 * A price right after "menor", "médio" or "maior" keeps that word as its label. The other prices are
 * offers, and each one takes the condition (M, NM, SP, MP, HP, D) written in its row: before the
 * price when the first offer has one there, after it otherwise.
 */
export function pagePrices(text: string, max = 12): PagePrice[] {
  const found: { label?: string; value: number; start: number; end: number }[] = [];
  for (const m of text.matchAll(/R\$\s*([\d.]+,\d{2})/g)) {
    const value = parseFloat(m[1].replace(/\./g, '').replace(',', '.'));
    if (!(value > 0)) continue;
    const before = text.slice(Math.max(0, m.index - 40), m.index).toLowerCase();
    const word = before.match(/(menor|m[ée]dio|maior|m[íi]nimo|m[áa]ximo)[^a-zà-ú]*$/)?.[1];
    found.push({ label: word ? word[0].toUpperCase() + word.slice(1) : undefined, value, start: m.index, end: m.index + m[0].length });
  }
  // What is written between one price and the next, which is where the rest of a row is.
  const gap = (i: number) => text.slice(Math.max(i ? found[i - 1].end : 0, found[i].start - 200), found[i].start);
  const offers = found.map((f, i) => (f.label ? -1 : i)).filter((i) => i >= 0);
  const condFirst = offers.length ? !!lastCond(gap(offers[0])) : true;
  const out: PagePrice[] = [];
  let prev: Condition | undefined;
  let prevFinish: PageFinish | undefined;
  found.forEach((f, i) => {
    let cond: Condition | undefined;
    let finish: PageFinish | undefined;
    if (!f.label) {
      const mine = gap(i);
      if (condFirst) {
        // Two prices side by side are the old and the new price of one row.
        const same = i && !found[i - 1].label && !/[A-Za-zÀ-ú]/.test(mine);
        cond = lastCond(mine) ?? (same ? prev : undefined);
        // The finish is written in the row too, before the price ("NM Português Foil").
        finish = same ? prevFinish : finishIn(mine.slice(Math.max(0, mine.length - 120)));
      } else {
        const next = i + 1 < found.length ? text.slice(f.end, Math.min(found[i + 1].start, f.end + 200)) : text.slice(f.end, f.end + 200);
        cond = firstCond(next);
        finish = finishIn(next.slice(0, 120));
      }
      prev = cond;
      prevFinish = finish;
    }
    if (out.length < max && !out.some((o) => o.value === f.value && o.label === f.label && o.cond === cond && o.finish === finish)) out.push({ label: f.label, cond, finish, value: f.value });
  });
  return out;
}

/** The page of one exact card at Liga Pokémon, e.g. "?view=cards/card&card=Pikachu ex (057/191)&num=057". */
export const ligaCardUrl = (label: string, number: string) =>
  `https://www.ligapokemon.com.br/?view=cards/card&card=${encodeURIComponent(label)}&num=${encodeURIComponent(number)}`;

export const mypUrl = (name: string) =>
  `https://mypcards.com/pokemon?ProdutoSearch%5Bquery%5D=${encodeURIComponent(name)}`;

export const fmtMoney = (v: number | undefined, unit: string) =>
  v === undefined || v === null || Number.isNaN(v)
    ? '—'
    : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: unit || 'USD' }).format(v);

/** "1 carta" / "3 cartas": a count with the right singular or plural word. */
export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The day and time for the name of a file, by the clock of the phone: "2026-12-31-11-47". */
export function fileTime(at = Date.now()): string {
  const d = new Date(at);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join('-');
}

/** "hoje às 21:58", "ontem às 09:10", "03/12/2026 às 18:00": the day and time something happened. */
export function stamp(at: number): string {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, '0');
  const time = `${two(d.getHours())}:${two(d.getMinutes())}`;
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(new Date()) - day(d)) / 86400000);
  if (days === 0) return `hoje às ${time}`;
  if (days === 1) return `ontem às ${time}`;
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} às ${time}`;
}

/** "agora", "há 12 min", "há 3 h", "há 2 dias": how long ago something happened. */
export function ago(at: number): string {
  const min = Math.floor((Date.now() - at) / 60000);
  if (min < 2) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'há 1 dia' : `há ${d} dias`;
}
