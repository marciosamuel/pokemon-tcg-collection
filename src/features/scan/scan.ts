import TextRecognition from '@react-native-ml-kit/text-recognition';
import { findEverywhere } from '../../data/printed';
import { findByCode, normName } from '../../data/tcgdex';
import { CODE_NAMES, normalizeCode } from '../../data/setCodes';
import type { Card, Lang } from '../../types';

/** `print`: numbering read on a print the database does not have, whose international card stands for it. */
/** `lang`: language of the database the card came from, when it is not the international one. */
export type ScanHit = { card: Card; score: number; reason: string; print?: string; lang?: Lang };

const NOISE = /^(hp|ps|basic|b[aá]sico|stage|est[aá]gio|evolves|evolui|trainer|treinador|item|supporter|apoiador|stadium|est[aá]dio|energy|energia|weakness|fraqueza|resistance|resist[eê]ncia|retreat|recuo)\b/i;

function nameGuesses(lines: string[]): string[] {
  return lines
    .slice(0, 6)
    .map((l) => l.replace(/\b(HP|PS)\s*\d+.*$/i, '').trim())
    .filter((l) => l.length >= 3 && /[a-zA-Z]{3}/.test(l) && !NOISE.test(l));
}

/** Read the card photo and try to identify it. */
export async function scanCard(uri: string): Promise<{ text: string; hits: ScanHit[] }> {
  const result = await TextRecognition.recognize(uri);
  const text = result.text;
  const lines = result.blocks.flatMap((b) => b.lines.map((l) => l.text.trim())).filter(Boolean);
  const flat = text.replace(/\s+/g, ' ');
  const guesses = nameGuesses(lines);
  const hits: ScanHit[] = [];
  const add = (card: Card | null, score: number, reason: string, print?: string, lang?: Lang) => {
    if (!card || hits.some((h) => h.card.id === card.id)) return;
    const bonus = guesses.some((g) => normName(card.name).includes(normName(g)) || normName(g).includes(normName(card.name))) ? 50 : 0;
    hits.push({ card, score: score + bonus, reason, print, lang });
  };

  // 1) "DLR EN 069/217" or "DLR 069/217"
  const codeRe = /\b([A-Z0-9]{3})\s*(?:EN|PT|ES|FR|DE|IT)?\s*([A-Z]{0,3}\d{1,3})\s*\/\s*([A-Z]{0,3}\d{2,3})\b/g;
  for (const m of flat.matchAll(codeRe)) {
    const code = normalizeCode(m[1]);
    if (!CODE_NAMES[code]) continue;
    add(await findByCode(code, m[2]).catch(() => null), 100, `${code} ${m[2]}`);
  }
  // 2) promos without total, e.g. "SVP EN 085", "MEP 036"
  for (const m of flat.matchAll(/\b(SVP|MEP)\s*(?:EN|PT)?\s*(\d{1,3})\b/g)) {
    add(await findByCode(m[1], m[2]).catch(() => null), 90, `${m[1]} ${m[2]}`);
  }
  // 3) Only "069/217", which is all a Japanese or Chinese card gives: every database is asked for
  // that numbering, and the set lists of the wiki name the prints no database has.
  if (!hits.length) {
    for (const m of [...flat.matchAll(/\b([A-Z]{0,3}\d{1,3})\s*\/\s*(\d{2,3})\b/g)].slice(0, 3)) {
      for (const h of await findEverywhere(m[1], m[2]).catch(() => [])) {
        add(h.card, h.print ? 30 : h.lang ? 35 : 40, `${m[1]}/${m[2]} · ${h.source}`, h.print, h.lang);
      }
      if (hits.length) break;
    }
  }
  hits.sort((a, b) => b.score - a.score);
  return { text, hits: hits.slice(0, 8) };
}

export { nameGuesses };
