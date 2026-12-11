import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { imageCandidates } from '../api/tcgdex';
import type { Card } from '../types';

export type ProxyOptions = {
  /** Print language (EN, PT, ...). Cards with no image in it come out in English. */
  lang?: string;
  /** Black and white with extra contrast, to save ink and keep the text readable. */
  gray?: boolean;
  /** Space between cards, in mm, so they are easier to cut. */
  gapMm?: number;
};

export const CARD_W = 63;
export const CARD_H = 88;
export const PAGE_W = 210;
export const PAGE_H = 297;
export const PER_PAGE = 9;

/** First image URL that really answers, so the PDF never waits on a broken link. */
async function workingImage(urls: string[]): Promise<string | undefined> {
  for (const url of urls) {
    try {
      const head = await fetch(url, { method: 'HEAD' });
      if (head.ok) return url;
      // Some hosts refuse HEAD; a plain request settles it.
      if (head.status !== 404) {
        const get = await fetch(url);
        if (get.ok) return url;
      }
    } catch {
      // try the next one
    }
  }
  return undefined;
}

/**
 * Build a printable A4 PDF with real-size cards (63 x 88 mm), 9 per page,
 * with a thin outline to cut along.
 */
export async function makeProxyPdf(
  entries: { card: Card; qty: number }[],
  title: string,
  opts: ProxyOptions = {},
  onProgress?: (done: number, total: number) => void,
): Promise<string> {
  const gap = Math.max(0, Math.min(6, opts.gapMm ?? 2));
  // One lookup per different card, a few at a time.
  const unique = Array.from(new Map(entries.map((e) => [e.card.id, e.card])).values());
  const found = new Map<string, string | undefined>();
  let next = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < unique.length) {
        const card = unique[next++];
        found.set(card.id, await workingImage(imageCandidates(card, 'high', 'webp', opts.lang)));
        onProgress?.(++done, unique.length);
      }
    }),
  );

  // A card whose links could not be checked still gets them all, tried one after the other on the page.
  const imgs: { src?: string; rest: string[]; name: string }[] = [];
  for (const e of entries) {
    const ok = found.get(e.card.id);
    const all = imageCandidates(e.card, 'high', 'webp', opts.lang);
    const im = ok ? { src: ok, rest: [], name: e.card.name } : { src: all[0], rest: all.slice(1), name: e.card.name };
    for (let i = 0; i < e.qty; i++) imgs.push(im);
  }

  const pages: string[] = [];
  for (let i = 0; i < imgs.length; i += PER_PAGE) {
    const cells = imgs
      .slice(i, i + PER_PAGE)
      .map((im) =>
        im.src
          ? `<div class="c"><img src="${im.src}" alt="${escapeHtml(im.name)}" data-alt="${im.rest.join(' ')}" onerror="next(this)"/></div>`
          : `<div class="c empty"><span>${escapeHtml(im.name)}</span></div>`,
      )
      .join('');
    pages.push(`<section class="p">${cells}</section>`);
  }

  const padX = (PAGE_W - 3 * CARD_W - 2 * gap) / 2;
  const padY = (PAGE_H - 3 * CARD_H - 2 * gap) / 2;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
@page { size: A4; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: sans-serif; }
.p { width: ${PAGE_W}mm; height: ${PAGE_H}mm; padding: ${padY}mm ${padX}mm; display: grid; grid-template-columns: repeat(3, ${CARD_W}mm); grid-auto-rows: ${CARD_H}mm; gap: ${gap}mm; page-break-after: always; }
.c { width: ${CARD_W}mm; height: ${CARD_H}mm; outline: 0.1mm solid #999; overflow: hidden; }
.c img { width: 100%; height: 100%; object-fit: cover; display: block;${opts.gray ? ' filter: grayscale(1) contrast(1.2) brightness(1.06);' : ''} }
.empty { display: flex; align-items: center; justify-content: center; text-align: center; padding: 6mm; font-size: 14pt; border: 0.3mm dashed #888; }
</style>
<script>
function next(img) {
  var rest = (img.getAttribute('data-alt') || '').split(' ').filter(Boolean);
  if (rest.length) { img.setAttribute('data-alt', rest.slice(1).join(' ')); img.src = rest[0]; return; }
  var cell = img.parentNode; cell.className = 'c empty'; cell.innerHTML = '<span></span>'; cell.firstChild.textContent = img.alt;
}
</script></head><body>${pages.join('')}</body></html>`;

  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  return uri;
}

export async function shareProxyPdf(
  entries: { card: Card; qty: number }[],
  title: string,
  opts: ProxyOptions = {},
  onProgress?: (done: number, total: number) => void,
) {
  const uri = await makeProxyPdf(entries, title, opts, onProgress);
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title, UTI: 'com.adobe.pdf' });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
