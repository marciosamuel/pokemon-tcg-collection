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
export type ListMeta = { deck?: string; binder?: string; columns?: number; rows?: number };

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
