import type { LigaFinish } from '../../lib/format';
import { LANG_NAMES, type Condition, type Lang } from '../../types';
import { dataPrices, isHumanCheck, foundNothing, isPrizePackPage, otherCard, type Edition, type PageData } from './ligaPage';

/**
 * How an attempt to price a card ended. `ok`: priced; `hand`: the person picked the price. The others
 * are why there is no price: `eye` the app does not read this print by itself, `name` and `number` the
 * address could not be built, `silent` the page did not answer, `check` the store asked for its check,
 * `none` the store
 * knows no such card, `list` the address opened no page of a card, `other` it opened another card, `pack` the regular
 * edition in place of the Prize Pack, `price` the page has no price for this finish.
 */
export type QuoteResult = 'ok' | 'hand' | 'eye' | 'name' | 'number' | 'silent' | 'check' | 'none' | 'list' | 'other' | 'pack' | 'price';

export type LogEntry = {
  at: number;
  card: string;
  result: QuoteResult;
  /** Who asked: the run of quotes, the one the app starts, or the page of the card. */
  from?: 'queue' | 'auto' | 'card';
  finish?: LigaFinish;
  lang?: Lang;
  /** Condition asked for. */
  want?: Condition;
  uri?: string;
  /** The page that was read, when the address asked for opened a list and the app followed it. */
  opened?: string;
  brl?: number;
  /** Condition and language the price is of; without a condition it is the lowest of the page. */
  cond?: Condition;
  priceLang?: Lang;
  about?: boolean;
  /** Name of the other card that opened. */
  detail?: string;
  /** What the script of the page lists: ranges and offers, in a line or two. */
  facts?: string;
  /** A piece of the page, for a failure. */
  excerpt?: string;
};

/** Attempts kept, and how many of the latest failures keep a piece of their page. */
export const LOG_SIZE = 200;
export const EXCERPTS = 20;

type Reading = { text: string; data?: PageData; opened?: string };
type Asked = { uri: string; label?: string; edition?: Edition; prizePack?: boolean };

/** Why a page that was read gave no price. `seen` is the last text of the page, '' when it never answered. */
export function whyNot(seen: string, reading: Reading | undefined, ask: Asked): { result: QuoteResult; detail?: string } {
  const text = reading?.text ?? seen;
  if (!text.trim()) return { result: 'silent' };
  if (isHumanCheck(text)) return { result: 'check' };
  if (foundNothing(text)) return { result: 'none' };
  const other = otherCard(text, ask.label);
  if (other) return { result: 'other', detail: other };
  const code = reading?.data?.code;
  // The same test LigaAuto refuses an edition by.
  if (code && ask.edition?.code && code !== ask.edition.code && reading?.opened === `${ask.uri}&ed=${encodeURIComponent(ask.edition.code)}`) return { result: 'other', detail: `edição ${code}` };
  if (!reading?.data && !/Pre[çc]o M[ée]dio\s*(\n|$)|Lojas Vendendo/i.test(text)) return { result: 'list' };
  if (ask.prizePack && !isPrizePackPage(text)) return { result: 'pack' };
  return { result: 'price' };
}

const FINISH_WORDS: Record<string, string> = { normal: 'normal', holo: 'foil', reverse: 'reverse', foil: 'reverse foil', 'foil-holo': 'foil', only: 'única' };
const brl = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`;

/** The ranges and the offers a page lists, grouped by finish, language and condition, each with its lowest price. */
export function pageFacts(data?: PageData): string | undefined {
  if (!data) return undefined;
  const ranges = Object.entries(data.price).map(([x, r]) => `${data.names?.[x] || `extra ${x}`} ${r.p ?? '?'}/${r.m ?? '?'}/${r.g ?? '?'}`);
  const groups = new Map<string, { n: number; low?: number; about?: boolean }>();
  for (const o of dataPrices(data)) {
    if (o.label) continue;
    const key = [FINISH_WORDS[o.finish ?? 'normal'], o.lang ?? '??', o.cond ?? '??'].join(' ');
    const g = groups.get(key) ?? { n: 0 };
    if (g.low === undefined || o.value < g.low) Object.assign(g, { low: o.value, about: o.about });
    g.n++;
    groups.set(key, g);
  }
  const offers = [...groups].slice(0, 14).map(([k, g]) => `${k} ${g.n}x desde ${g.about ? '≈' : ''}${brl(g.low ?? 0)}`);
  return [
    `Faixas${data.code ? ` (edição ${data.code})` : ''}: ${ranges.join('; ') || 'nenhuma'}`,
    `Anúncios (${data.stock.length}): ${offers.join('; ') || 'nenhum com preço'}${groups.size > 14 ? '; …' : ''}`,
  ].join('\n');
}

/** A piece of a page, around its prices when it has them, without the lines that may speak of the person. */
export function pageExcerpt(text: string): string | undefined {
  const at = text.search(/Pre[çc]o M[ée]dio/i);
  const lines = text
    .slice(Math.max(0, at - 300), at < 0 ? 4000 : at + 1200)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/\S@\S|(^|\s)ol[áa](?![a-zà-ú])|bem[- ]vind|minha conta|meus? (dados|pedidos|perfil)|\bsair\b/i.test(l));
  return lines.join(' | ').slice(0, 800) || undefined;
}

const REASONS: Record<QuoteResult, string> = {
  ok: 'preço achado',
  hand: 'preço escolhido à mão',
  eye: 'o app não lê esta versão sozinho (selo ou mais de um foil)',
  name: 'sem nome em inglês para procurar na Liga',
  number: 'sem numeração para montar o endereço (ou a coleção não carregou)',
  silent: 'a página não respondeu a tempo',
  check: 'a Liga pediu a verificação',
  none: 'a Liga não achou esta carta neste endereço',
  list: 'não abriu a página de uma carta (lista, busca vazia ou erro)',
  other: 'abriu outra carta',
  pack: 'abriu a edição comum, não a do Prize Pack',
  price: 'a página não tem preço para este acabamento',
};
const FROM = { queue: 'fila', auto: 'automática', card: 'tela da carta' } as const;

const when = (at: number) => {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`;
};
const good = (e: LogEntry) => e.result === 'ok' || e.result === 'hand';

function outcome(e: LogEntry): string {
  if (!good(e)) return `${REASONS[e.result]}${e.detail ? `: ${e.detail}` : ''}`;
  const price = brl(e.brl ?? 0);
  if (e.result === 'hand') return `${price}${e.cond ? ` ${e.cond}` : ''}, ${REASONS.hand}`;
  const of = e.cond ? [e.cond, e.priceLang ?? 'idioma não conferido'].join(' ') : 'menor da página, qualquer estado e idioma';
  return `${e.about || !e.cond || e.cond !== e.want ? '≈ ' : ''}${price} (${of}${e.about ? ', preço em imagem' : ''})`;
}

/** The finish asked for, unless the name of the print already says it. */
const finishWord = (e: LogEntry) => {
  const word = e.finish && FINISH_WORDS[e.finish];
  return word && e.card.toLowerCase().includes(word) ? undefined : word;
};

const line = (e: LogEntry) =>
  `${when(e.at)} | ${e.card} | ${[finishWord(e), e.lang && LANG_NAMES[e.lang].replace(/ \(.*\)$/, ''), e.want].filter(Boolean).join(', ')}${e.from ? ` | ${FROM[e.from]}` : ''}\n  ${outcome(e)}`;

const more = (e: LogEntry) =>
  [e.uri, e.opened && e.opened !== e.uri && `abriu: ${e.opened}`, ...(e.facts?.split('\n') ?? []), e.excerpt && `Página: ${e.excerpt}`]
    .filter(Boolean)
    .map((l) => `\n  ${l}`)
    .join('');

/** The log as a text to paste in a chat: a count of each result, then the failures in full, then the prices found. */
export function logText(entries: LogEntry[], version: string, now = Date.now()): string {
  const tally = new Map<QuoteResult, number>();
  for (const e of entries) tally.set(e.result, (tally.get(e.result) ?? 0) + 1);
  const bad = entries.filter((e) => !good(e));
  const fine = entries.filter(good);
  return [
    `Log da cotação, Pokédeck ${version}, ${when(now)}`,
    [...tally].sort((a, b) => b[1] - a[1]).map(([r, n]) => `${n}x ${REASONS[r]}`).join('\n'),
    bad.length ? `Falhas (da mais nova para a mais antiga)\n\n${bad.map((e) => line(e) + more(e)).join('\n\n')}` : '',
    fine.length ? `Com preço\n\n${fine.map((e) => line(e) + more(e)).join('\n\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** Adds an attempt, the newest first; only the latest failures keep a piece of their page. */
export function addEntry(entries: LogEntry[], e: LogEntry): LogEntry[] {
  let pieces = 0;
  return [e, ...entries].slice(0, LOG_SIZE).map((x) => (x.excerpt && ++pieces > EXCERPTS ? { ...x, excerpt: undefined } : x));
}
