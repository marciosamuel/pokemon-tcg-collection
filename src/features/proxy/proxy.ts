import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { imageCandidates } from '../../data/tcgdex';
import { twinImage } from '../../data/twinImage';
import { wikiImage } from '../../data/wikiImage';
import type { Card } from '../../types';
import { DEFAULT_GAP_MM, proxySheetHtml, type SheetImage } from './proxySheet';

export type ProxyOptions = {
  /** Print language (EN, PT, ...). Cards with no image in it come out in English. */
  lang?: string;
  /** Black and white with extra contrast, to save ink and keep the text readable. */
  gray?: boolean;
  /** Space between cards, in mm, so they are easier to cut. */
  gapMm?: number;
};

export { CARD_H, CARD_W, DEFAULT_GAP_MM, GRAY_FILTER, PAGE_H, PAGE_W, PER_PAGE, sheetGeometry } from './proxySheet';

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
 * Build a printable A4 PDF with real-size cards (63 x 88 mm), 3 columns by 3 rows,
 * 1 mm apart unless asked otherwise, with a thin outline to cut along.
 */
export async function makeProxyPdf(
  entries: { card: Card; qty: number }[],
  title: string,
  opts: ProxyOptions = {},
  onProgress?: (done: number, total: number) => void,
): Promise<string> {
  const gap = Math.max(0, Math.min(6, opts.gapMm ?? DEFAULT_GAP_MM));
  // One lookup per different card, a few at a time.
  const unique = Array.from(new Map(entries.map((e) => [e.card.id, e.card])).values());
  const found = new Map<string, string | undefined>();
  let next = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < unique.length) {
        const card = unique[next++];
        // A card no source has a picture of (McDonald's, Trainer Kits) is printed from the picture of the wiki.
        found.set(card.id, (await workingImage(imageCandidates(card, 'high', 'webp', opts.lang))) ?? (await wikiImage(card, 800).catch(() => undefined)) ?? (await twinImage(card, 'high').catch(() => undefined)));
        onProgress?.(++done, unique.length);
      }
    }),
  );

  // A card whose links could not be checked still gets them all, tried one after the other on the page.
  const imgs: SheetImage[] = [];
  for (const e of entries) {
    const ok = found.get(e.card.id);
    const all = imageCandidates(e.card, 'high', 'webp', opts.lang);
    const im = ok ? { src: ok, rest: [], name: e.card.name } : { src: all[0], rest: all.slice(1), name: e.card.name };
    for (let i = 0; i < e.qty; i++) imgs.push(im);
  }

  const html = proxySheetHtml(imgs, title, { gray: opts.gray, gapMm: gap });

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
