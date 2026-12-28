/**
 * The deck list a player hands to the organizer of an official tournament. No native imports here,
 * so the text and the pages can be built and checked outside the app.
 *
 * The Play! Pokémon deck list form (the one of the 2026 season, read on 2026-12-28) asks for the player's name, Player ID,
 * date of birth (MM/DD/YYYY), age division and format; for each Pokémon its quantity, name, set,
 * collector number and regulation mark; and for Trainer and Energy cards only quantity and name.
 */
import type { Card, Category } from '../../types';
import { padNumber } from '../../lib/format';

export const DIVISIONS = ['Junior', 'Senior', 'Masters'] as const;
export type Division = (typeof DIVISIONS)[number];
export const DIVISION_LABELS: Record<Division, string> = { Junior: 'Júnior', Senior: 'Sênior', Masters: 'Master' };

/** What the form asks about the player; kept in the settings, so it is typed once. */
export type Player = {
  name?: string;
  /** Player ID of the Play! Pokémon account. */
  id?: string;
  /** Date of birth as typed in Brazil: DD/MM/YYYY. */
  birth?: string;
  division?: Division;
};

export type TournamentEntry = { card: Card; qty: number };
export type TournamentRow = { qty: number; name: string; set: string; number: string; mark: string };
export type TournamentList = Record<Category, TournamentRow[]>;

const CATS: Category[] = ['Pokemon', 'Trainer', 'Energy'];
const HEADS: Record<Category, string> = { Pokemon: 'Pokémon', Trainer: 'Trainer', Energy: 'Energy' };

/** "24121990" or "24/12/1990" as "24/12/1990", while it is typed. */
export const maskDate = (text: string) => {
  const d = text.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
};

/** A whole DD/MM/YYYY date that exists. */
export const validBirth = (birth?: string): boolean => {
  const m = birth?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return false;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  return y > 1900 && date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d;
};

/** The date the way the form asks for it: MM/DD/YYYY. Empty when it is not a whole date. */
export const birthUS = (birth?: string) => (validBirth(birth) ? birth!.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$2/$1/$3') : '');

/**
 * The rows of the list, by kind of card and in the order of the deck. Copies of one print are
 * added up: a foil and a normal copy of the same card are one row, since both carry the same set
 * and number. Each print keeps its own row, so the list says exactly which cards are in the deck.
 */
export function tournamentRows(entries: TournamentEntry[]): TournamentList {
  const out: TournamentList = { Pokemon: [], Trainer: [], Energy: [] };
  for (const e of entries) {
    if (e.qty <= 0) continue;
    const rows = out[e.card.category ?? 'Pokemon'];
    const number = padNumber(e.card.number);
    const same = rows.find((r) => r.name === e.card.name && r.set === e.card.setCode && r.number === number);
    if (same) same.qty += e.qty;
    else rows.push({ qty: e.qty, name: e.card.name, set: e.card.setCode, number, mark: e.card.regulationMark ?? '' });
  }
  return out;
}

/** Rows of one name added up, for the parts of the form that ask only for quantity and name. */
export function byName(rows: TournamentRow[]): TournamentRow[] {
  const out: TournamentRow[] = [];
  for (const r of rows) {
    const same = out.find((o) => o.name === r.name);
    if (same) same.qty += r.qty;
    else out.push({ ...r });
  }
  return out;
}

const sum = (rows: { qty: number }[]) => rows.reduce((a, r) => a + r.qty, 0);
export const listTotal = (list: TournamentList) => CATS.reduce((a, c) => a + sum(list[c]), 0);

/**
 * The list as a message: who the player is, then every card with its set and number, in the lines
 * TCG Live and the deck builders read ("4 Inkay DLR 60").
 */
export function tournamentText(deckName: string, player: Player, list: TournamentList): string {
  const head = [
    `Lista de deck: ${deckName}`,
    player.name ? `Jogador: ${player.name}` : '',
    player.id ? `Player ID: ${player.id}` : '',
    validBirth(player.birth) ? `Nascimento: ${player.birth}` : '',
    player.division ? `Divisão: ${DIVISION_LABELS[player.division]}` : '',
    'Formato: Standard',
  ].filter(Boolean);
  const parts: string[] = [...head, ''];
  for (const c of CATS) {
    if (!list[c].length) continue;
    parts.push(`${HEADS[c]}: ${sum(list[c])}`);
    for (const r of list[c]) parts.push(`${r.qty} ${r.name} ${r.set} ${r.number.replace(/^0+(?=\d)/, '')}`);
    parts.push('');
  }
  parts.push(`Total Cards: ${listTotal(list)}`);
  return parts.join('\n');
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const table = (cat: Category, rows: TournamentRow[]) =>
  rows.length
    ? `<table>
<thead><tr><th colspan="5" class="t"><span>${HEADS[cat]}</span><span>Total: ${sum(rows)}</span></th></tr>
<tr><th class="q">QTY</th><th>NAME</th><th class="c">SET</th><th class="c">COLL. #</th><th class="c">REG</th></tr></thead>
<tbody>${rows.map((r) => `<tr><td class="q">${r.qty}</td><td>${esc(r.name)}</td><td class="c">${esc(r.set)}</td><td class="c">${esc(r.number)}</td><td class="c">${esc(r.mark)}</td></tr>`).join('')}</tbody>
</table>`
    : '';

const STYLE = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; font-family: Helvetica, Arial, sans-serif; color: #000; }
.p { width: 190mm; margin: 0 auto; padding-top: 10mm; }
h1 { font-size: 15pt; margin: 0 0 1mm; }
.sub { font-size: 8pt; color: #333; margin: 0 0 4mm; }
.cols { display: flex; gap: 4mm; align-items: flex-start; }
.cols > div { flex: 1; display: flex; flex-direction: column; gap: 4mm; }
table { width: 100%; border-collapse: collapse; font-size: 9pt; }
th, td { border: .25mm solid #000; padding: .6mm 1.4mm; height: 5.6mm; text-align: left; }
th { font-size: 6.5pt; letter-spacing: .3pt; background: #e6e6e6; }
th.t { font-size: 10pt; background: #000; color: #fff; letter-spacing: 0; }
th.t span:last-child { float: right; font-size: 8pt; font-weight: normal; }
.q { width: 9mm; text-align: center; }
.c { width: 13mm; text-align: center; }
.foot { margin-top: 4mm; font-size: 8pt; display: flex; justify-content: space-between; }
`;

/**
 * Where the Play! Pokémon deck list form (US Letter, 612 x 792 pt) takes what is written on it, in
 * points from its top left corner. Measured on the form of the 2026 season; see `deckListFormImage.ts`.
 */
export const FORM = {
  width: 612,
  height: 792,
  /** Baseline of the line with the player's name, Player ID and date of birth. */
  whoY: 80,
  name: { x: 90, w: 144 },
  id: { x: 278, w: 93 },
  birth: { month: 488.6, day: 520, year: 546 },
  /** Centre of each check box. */
  standard: { x: 159.5, y: 50.3 },
  divisions: { Junior: { x: 378.6, y: 113.1 }, Senior: { x: 378.6, y: 126.6 }, Masters: { x: 378.6, y: 140.1 } } as Record<Division, { x: number; y: number }>,
  /** The rows of each part: where the first one starts, how tall each is and how many there are. */
  rows: { Pokemon: { y: 195.7, n: 10 }, Trainer: { y: 371.8, n: 18 }, Energy: { y: 653.2, n: 4 } } as Record<Category, { y: number; n: number }>,
  rowH: 13.09,
  /** Columns: left edge and width. The name of a Trainer or an Energy card has the row to itself. */
  qty: { x: 257.9, w: 36 },
  nameCol: { x: 298, w: 165 },
  wideName: { x: 298, w: 276 },
  set: { x: 466, w: 36 },
  coll: { x: 502.7, w: 36 },
  reg: { x: 540, w: 36 },
};

/** The year of birth each age division starts at, as printed on the form of the 2026 season. */
export const divisionOf = (birth?: string): Division | undefined => {
  if (!validBirth(birth)) return undefined;
  const year = Number(birth!.slice(6));
  return year >= 2014 ? 'Junior' : year >= 2010 ? 'Senior' : 'Masters';
};

const FORM_STYLE = `
@page { size: 612pt 792pt; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; font-family: Helvetica, Arial, sans-serif; color: #000; }
.p { position: relative; width: 612pt; height: 791pt; overflow: hidden; }
.p > img { position: absolute; left: 0; top: 0; width: 612pt; height: 792pt; }
.x { position: absolute; white-space: nowrap; overflow: hidden; }
.c { text-align: center; }
`;

/** One piece of writing on the form: its left edge, the top of its line, its width and the height of the line. */
const put = (text: string, x: number, top: number, w: number, h: number, size: number, center = false) =>
  text ? `<div class="x${center ? ' c' : ''}" style="left:${x.toFixed(1)}pt;top:${top.toFixed(2)}pt;width:${w}pt;height:${h.toFixed(2)}pt;line-height:${h.toFixed(2)}pt;font-size:${size.toFixed(1)}pt">${esc(text)}</div>` : '';

/**
 * The rows of one part of the form. A list that fits takes one row of the form each; a longer one
 * (the form has 10 rows of Pokémon, 18 of Trainers and 4 of Energy) is written closer together in
 * the same space, in smaller letters, so nothing is left out.
 */
function formRows(cat: Category, rows: TournamentRow[]): string {
  const { y, n } = FORM.rows[cat];
  const h = rows.length > n ? (FORM.rowH * n) / rows.length : FORM.rowH;
  const size = Math.min(9, h * 0.72);
  const full = cat === 'Pokemon';
  const name = full ? FORM.nameCol : FORM.wideName;
  return rows
    .map((r, i) => {
      const top = y + i * h;
      return [
        put(String(r.qty), FORM.qty.x, top, FORM.qty.w, h, size, true),
        put(r.name, name.x, top, name.w, h, size),
        full ? put(r.set, FORM.set.x, top, FORM.set.w, h, size, true) : '',
        full ? put(r.number, FORM.coll.x, top, FORM.coll.w, h, size, true) : '',
        full ? put(r.mark, FORM.reg.x, top, FORM.reg.w, h, size, true) : '',
      ].join('');
    })
    .join('\n');
}

const cross = (at: { x: number; y: number }) => put('X', at.x - 5, at.y - 5, 10, 10, 9, true);

/**
 * The Play! Pokémon deck list form filled in: the list is written over the picture of the form
 * (`background`), in its own rows and columns. As the form asks, set, collector number and
 * regulation mark go on the Pokémon; Trainer and Energy cards go by name and quantity.
 */
export function tournamentFormHtml(player: Player, list: TournamentList, background: string): string {
  const us = birthUS(player.birth);
  const top = FORM.whoY - 10;
  const division = player.division ?? divisionOf(player.birth);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Deck List</title><style>${FORM_STYLE}</style></head><body><div class="p">
<img src="${background}" alt="">
${cross(FORM.standard)}
${put(player.name ?? '', FORM.name.x, top, FORM.name.w, 12, 10)}
${put(player.id ?? '', FORM.id.x, top, FORM.id.w, 12, 10)}
${us ? put(us.slice(0, 2), FORM.birth.month, top, 21, 12, 10, true) + put(us.slice(3, 5), FORM.birth.day, top, 17, 12, 10, true) + put(us.slice(6), FORM.birth.year, top, 29, 12, 10, true) : ''}
${division ? cross(FORM.divisions[division]) : ''}
${formRows('Pokemon', list.Pokemon)}
${formRows('Trainer', byName(list.Trainer))}
${formRows('Energy', byName(list.Energy))}
</div></body></html>`;
}

/** A plain page with the whole list: every card with its set, number and regulation mark. */
export function tournamentListHtml(deckName: string, player: Player, list: TournamentList): string {
  const who = [
    player.name ? `Jogador: ${player.name}` : '',
    player.id ? `Player ID: ${player.id}` : '',
    validBirth(player.birth) ? `Nascimento: ${player.birth}` : '',
    player.division ? `Divisão: ${DIVISION_LABELS[player.division]}` : '',
    'Formato: Standard',
  ].filter(Boolean);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(deckName)}</title><style>${STYLE}</style></head><body><div class="p">
<h1>${esc(deckName)}</h1>
<p class="sub">${who.map(esc).join(' &nbsp;·&nbsp; ')}</p>
<div class="cols">
<div>${table('Pokemon', list.Pokemon)}${table('Energy', list.Energy)}</div>
<div>${table('Trainer', list.Trainer)}</div>
</div>
<div class="foot"><span>Total: ${listTotal(list)} cartas</span><span>Pokédeck</span></div>
</div></body></html>`;
}
