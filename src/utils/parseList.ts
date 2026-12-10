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
};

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

export function parseList(text: string): { lines: ParsedLine[]; skipped: string[] } {
  const lines: ParsedLine[] = [];
  const skipped: string[] = [];
  const rows = text.split(/\r?\n/);
  let csvCols: string[] | null = null;

  for (const rowRaw of rows) {
    const row = rowRaw.replace(/^[\s•\-*·]+/, '').trim();
    if (!row) continue;
    if (/^##|^\/\//.test(row)) continue;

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
        });
        continue;
      }
    }

    if (HEADER.test(row)) continue;

    let work = row;
    let lang: string | undefined;
    const lm = work.match(LANG_TAG);
    if (lm && work.length - lm[0].length > 3) {
      lang = lm[1].toUpperCase().replace('PT-BR', 'PT');
      work = work.slice(0, work.length - lm[0].length).trim();
    }

    // Default quantity 1 when the line starts with a name.
    const qm = work.match(/^(\d+)\s*[xX]?\s+(.*)$/);
    const qty = qm ? parseInt(qm[1], 10) : 1;
    const rest = (qm ? qm[2] : work).trim();

    // "Name (DLR 68)", "Name [DLR-068]", "Name (DLR 068/217)"
    let m = rest.match(/^(.+?)\s*[(\[]\s*([A-Z0-9]{2,4}(?:-[A-Z]{2})?)\s*[-\s#]\s*([A-Z]{0,4}\d+[a-z]?)(?:\s*\/\s*\d+)?\s*[)\]]\s*$/i);
    if (m) {
      lines.push({ raw: rowRaw, qty, name: m[1].trim(), code: m[2].toUpperCase(), number: m[3], lang });
      continue;
    }
    // "Name DLR 68" (TCG Live), "Name PR-SW SWSH144"
    m = rest.match(/^(.+?)\s+([A-Z0-9]{2,4}(?:-[A-Z]{2})?)\s+#?([A-Z]{0,4}\d+[a-z]?)$/);
    if (m && /[A-Z]/.test(m[2])) {
      lines.push({ raw: rowRaw, qty, name: m[1].trim(), code: m[2].toUpperCase(), number: m[3], lang });
      continue;
    }
    // "Name 068/217" or "Name (068/217)"
    m = rest.match(/^(.+?)\s*\(?\s*([A-Z]{0,3}\d{1,3})\s*\/\s*([A-Z]{0,3}\d{2,3})\s*\)?$/i);
    if (m) {
      lines.push({ raw: rowRaw, qty, name: m[1].trim(), number: m[2], total: m[3], lang });
      continue;
    }
    // Only a name
    if (/[a-zA-ZÀ-ú]{2,}/.test(rest)) {
      lines.push({ raw: rowRaw, qty, name: rest, lang });
      continue;
    }
    skipped.push(rowRaw);
  }
  return { lines, skipped };
}
