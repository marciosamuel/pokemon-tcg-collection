/**
 * Tolerant parser for card lists pasted from TCG Live, Liga Pokémon, Limitless,
 * proxy sites or the project's CSV format (qty,name,set,number,...).
 */
export type ParsedLine = {
  raw: string;
  qty: number;
  name: string;
  code?: string;
  number?: string;
  total?: string;
  lang?: string;
  /** Copies already owned, from a "[x]" checkbox or a CSV "have" column. */
  have?: number;
  /** An empty binder pocket ("(vago)"), kept so the page layout stays aligned. */
  blank?: boolean;
  /** The finish named after the card, "(reverse)" or "(foil)": that print is a card of its own. */
  finish?: 'holo' | 'reverse';
  /** The stamp named after the card, "(selo: 1st Edition)": the stamped print is a card of its own. */
  stamp?: string;
  /** The card that sits in the pocket for now, from "(por enquanto: Name COD 12)" after the card of the pocket. */
  temp?: ParsedLine;
};

/** Destination written in the file itself: "# Deck: Name" or "# Fichário: Name". */
export type ListMeta = {
  deck?: string;
  binder?: string;
  columns?: number;
  rows?: number;
  /** "# Cor: #2F7FD8": the color of the cover. */
  color?: string;
  /** "# Capa: Totodile ASC 41": the card on the cover; "# Capa 2:" is the second card of a deck cover. */
  cover?: ParsedLine;
  cover2?: ParsedLine;
  /** "# Estilo da capa: pokemon": a deck cover that shows the Pokémon alone instead of the card art. */
  coverStyle?: 'art' | 'pokemon';
  /** "# Modelo: Vault X 9-Pocket": the physical binder. A color may follow the name: "Vault X | #112233". */
  model?: ListAccessory;
  /** "# Shield: Dragon Shield Matte" and "# Deckbox: Ultimate Guard Boulder". */
  sleeve?: ListAccessory;
  deckbox?: ListAccessory;
  /** "# Pronto: sim" (or the older "# Montado: sim"): a ready deck, which holds its copies and is locked. */
  built?: boolean;
  /** "# Página 3: Croconaw": the title of a binder page, by its position (0 is the first page). */
  pages?: Record<number, string>;
};

/** An accessory in a file: its color, its name, or both ("# Shield: #D4283C" is enough). */
export type ListAccessory = { name: string; color?: string };

const HEX = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/i;

/** "Vault X Exo-Tec | #112233" -> name and color; "#112233" alone -> the color, with no name. */
function accessory(text: string): ListAccessory | undefined {
  const color = text.match(HEX)?.[0];
  const name = (color ? text.replace(color, '') : text).replace(/[\s|()\-–·,]+$/, '').trim();
  return name || color ? { name, ...(color ? { color: color.toUpperCase() } : null) } : undefined;
}

/**
 * The header lines that carry the look of a binder or a deck. True when the row was one of them.
 * Free comments that only happen to start the same way ("# Capa dura") have no colon and are left alone.
 */
function readConfig(row: string, meta: ListMeta): boolean {
  const m = row.match(/^#+\s*([a-zà-ú ]+?)\s*(\d+)?\s*[:：]\s*(.+)$/i);
  if (!m) return false;
  const key = m[1].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const n = m[2];
  const value = m[3].trim();
  if (key === 'cor' || key === 'color') {
    const hex = value.match(HEX)?.[0];
    if (hex) meta.color = hex.toUpperCase();
    return !!hex;
  }
  if (key === 'capa' || key === 'cover') {
    const card = parseList(value).lines[0];
    if (!card || card.blank) return false;
    if (n === '2') meta.cover2 = card;
    else meta.cover = card;
    return true;
  }
  if (key === 'estilo da capa' || key === 'cover style') {
    meta.coverStyle = /pok/i.test(value) ? 'pokemon' : 'art';
    return true;
  }
  if (key === 'modelo' || key === 'model') return !!(meta.model = accessory(value));
  if (key === 'shield' || key === 'sleeve' || key === 'shields' || key === 'sleeves') return !!(meta.sleeve = accessory(value));
  if (key === 'deckbox' || key === 'deck box') return !!(meta.deckbox = accessory(value));
  if (key === 'pronto' || key === 'montado' || key === 'built') {
    meta.built = !/^(n|false|0)/i.test(value);
    return true;
  }
  if ((key === 'pagina' || key === 'page') && n) {
    (meta.pages ??= {})[Number(n) - 1] = value;
    return true;
  }
  return false;
}

// "Umbreon VMAX EVS 215 (por enquanto: Umbreon MEG 63)": the second card holds the pocket until the first one arrives.
const TEMP = /\s*\(\s*(?:por enquanto|tempor[aá]ri[ao]|temp)\s*:\s*(.+)\)\s*$/i;
const BLANK = /^\(?\s*(?:bolso\s+)?(?:vago|vazio|blank|empty)\s*\)?$/i;

// "Totodile ASC 41 (reverse)", "... (foil)", "... (selo: 1st Edition)": which print of the card the line means.
const PRINT = /\s*\(\s*(reverse(?:\s+(?:foil|holo))?|foil|holo(?:foil)?|(?:selo|stamp|carimbo)\s*:\s*[^()]+?)\s*\)\s*$/i;

/** Takes the print marks off the end of a line: the finish and the stamp they name, and the line without them. */
function takePrint(text: string): { text: string; finish?: 'holo' | 'reverse'; stamp?: string } {
  let finish: 'holo' | 'reverse' | undefined;
  let stamp: string | undefined;
  let m: RegExpMatchArray | null;
  while ((m = text.match(PRINT))) {
    const mark = m[1];
    if (/^reverse/i.test(mark)) finish = 'reverse';
    else if (/^(foil|holo)/i.test(mark)) finish ??= 'holo';
    else stamp = mark.replace(/^[^:]+:\s*/, '').trim();
    text = text.slice(0, m.index).trim();
  }
  return { text, finish, stamp };
}

const HEADER =
  /^(pok[eé]mon|trainers?|treinador(?:es)?|energy|energia(?:s)?|energies|total(?: cards| de cartas)?|cartas?)\s*[:(\-–]?\s*\d*\s*\)?\s*$/i;

const LANG_TAG = /\s*[\[(]?\b(PT|EN|JP|ZH|KO|ES|FR|DE|IT|PT-BR)\b[\])]?\s*$/i;

function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if ((ch === ',' || ch === ';') && !q) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export function parseList(text: string): { lines: ParsedLine[]; skipped: string[]; meta: ListMeta } {
  const lines: ParsedLine[] = [];
  const skipped: string[] = [];
  const meta: ListMeta = {};
  const rows = text.split(/\r?\n/);
  let csvCols: string[] | null = null;
  // Stand-ins read on a row, by the position the card of that row takes in `lines`.
  const temps: { at: number; raw: string; temp: ParsedLine }[] = [];

  for (const rowRaw of rows) {
    let row = rowRaw.replace(/^[\s•\-*·]+/, '').trim();
    if (!row) continue;
    const tm = /^#|^\/\//.test(row) ? null : row.match(TEMP);
    if (tm) {
      const temp = parseList(tm[1]).lines[0];
      if (temp && !temp.blank) temps.push({ at: lines.length, raw: rowRaw, temp });
      row = row.slice(0, tm.index).trim();
      if (!row) continue;
    }
    // Comment lines; two of them name where the list should go.
    const mm = row.match(/^#+\s*(deck|fich[aá]rio|binder)\s*:\s*(.+)$/i);
    if (mm) {
      if (/^deck$/i.test(mm[1])) meta.deck = mm[2].trim();
      else meta.binder = mm[2].trim();
      continue;
    }
    // "# Bolsos: 4x3" gives the page layout (columns x rows).
    const lay = row.match(/^#+\s*(?:bolsos|layout|pockets)\s*:\s*(\d)\s*x\s*(\d)/i);
    if (lay) {
      meta.columns = Number(lay[1]);
      meta.rows = Number(lay[2]);
      continue;
    }
    if (/^#/.test(row) && readConfig(row, meta)) continue;
    if (/^#|^\/\//.test(row)) continue;
    if (BLANK.test(row)) {
      lines.push({ raw: rowRaw, qty: 1, name: '', blank: true });
      continue;
    }
    // Checklist boxes: "[x]" means the card is already owned.
    let have: number | undefined;
    const box = row.match(/^\[\s*([xX ]?)\s*\]\s*(.*)$/);
    if (box) {
      have = box[1].trim() ? 1 : 0;
      row = box[2].trim();
      if (!row) continue;
    }

    // CSV with header
    if (/^qty\s*[,;]\s*name/i.test(row)) {
      csvCols = splitCsv(row.toLowerCase());
      continue;
    }
    if (csvCols && /[,;]/.test(row)) {
      const cells = splitCsv(row);
      const get = (k: string) => cells[csvCols!.indexOf(k)] ?? '';
      const qty = parseInt(get('qty'), 10);
      const name = get('name');
      if (name) {
        lines.push({
          raw: rowRaw,
          qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
          name,
          code: get('set') || undefined,
          number: get('number') || undefined,
          lang: get('lang') || get('idioma') || undefined,
          have: parseInt(get('have') || get('tenho'), 10) || undefined,
        });
        continue;
      }
    }

    if (HEADER.test(row)) continue;

    // The print marks may come before or after the language.
    const first = takePrint(row);
    let work = first.text;
    let lang: string | undefined;
    const lm = work.match(LANG_TAG);
    if (lm && work.length - lm[0].length > 3) {
      lang = lm[1].toUpperCase().replace('PT-BR', 'PT');
      work = work.slice(0, work.length - lm[0].length).trim();
    }
    const second = takePrint(work);
    work = second.text;
    const print = { finish: first.finish ?? second.finish, stamp: first.stamp ?? second.stamp };

    // Default quantity 1 when the line starts with a name.
    const qm = work.match(/^(\d+)\s*[xX]?\s+(.*)$/);
    const qty = qm ? parseInt(qm[1], 10) : 1;
    const rest = (qm ? qm[2] : work).trim();

    // "Name (DLR 68)", "Name [DLR-068]", "Name (DLR 068/217)"
    let m = rest.match(/^(.+?)\s*[(\[]\s*([A-Z0-9]{2,4}(?:-[A-Z]{2})?)\s*[-\s#]\s*([A-Z]{0,4}\d+[a-z]?)(?:\s*\/\s*\d+)?\s*[)\]]\s*$/i);
    if (m) {
      lines.push({ raw: rowRaw, qty, name: m[1].trim(), code: m[2].toUpperCase(), number: m[3], lang, have: have ? qty : have, ...print });
      continue;
    }
    // "Name DLR 68" (TCG Live), "Name PR-SW SWSH144"
    m = rest.match(/^(.+?)\s+([A-Z0-9]{2,4}(?:-[A-Z]{2})?)\s+#?([A-Z]{0,4}\d+[a-z]?)$/);
    if (m && /[A-Z]/.test(m[2])) {
      lines.push({ raw: rowRaw, qty, name: m[1].trim(), code: m[2].toUpperCase(), number: m[3], lang, have: have ? qty : have, ...print });
      continue;
    }
    // "Name 068/217" or "Name (068/217)"
    m = rest.match(/^(.+?)\s*\(?\s*([A-Z]{0,3}\d{1,3})\s*\/\s*([A-Z]{0,3}\d{2,3})\s*\)?$/i);
    if (m) {
      lines.push({ raw: rowRaw, qty, name: m[1].trim(), number: m[2], total: m[3], lang, have: have ? qty : have, ...print });
      continue;
    }
    // Only a name
    if (/[a-zA-ZÀ-ú]{2,}/.test(rest)) {
      lines.push({ raw: rowRaw, qty, name: rest, lang, have: have ? qty : have, ...print });
      continue;
    }
    skipped.push(rowRaw);
  }
  for (const t of temps) if (lines[t.at]?.raw === t.raw && !lines[t.at].blank) lines[t.at].temp = t.temp;
  return { lines, skipped, meta };
}
