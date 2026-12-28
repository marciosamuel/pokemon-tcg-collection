/** Layout of the proxy sheet. No native imports here, so the page can be built and measured outside the app. */

/** A standard card, in mm. */
export const CARD_W = 63;
export const CARD_H = 88;
/** An A4 sheet, in mm. */
export const PAGE_W = 210;
export const PAGE_H = 297;
export const COLS = 3;
export const ROWS = 3;
export const PER_PAGE = COLS * ROWS;
export const DEFAULT_GAP_MM = 1;
/** Room kept on each side of the cards for the cut marks, in mm. */
const MARKS_MM = 6;
/** Length of the line printed under the cards to check the scale with a ruler, in mm. */
export const RULER_MM = 50;

/**
 * Black and white print: lighter backgrounds first, then a steeper contrast,
 * so pale areas go white and text goes black.
 */
export const GRAY_FILTER = 'grayscale(1) brightness(1.15) contrast(1.4)';

export type SheetImage = {
  /** First image to try. Without it the cell shows the name. */
  src?: string;
  /** Other addresses, tried in order when the first fails. */
  rest: string[];
  name: string;
};

export type SheetOptions = {
  gray?: boolean;
  gapMm?: number;
};

/**
 * The printable page: A4 sheets of 3 x 3 real-size cards.
 *
 * The block of cards, with its cut marks around it, is narrower and shorter than the paper and is centred on it. Nothing
 * is as large as the page itself: a box even a hair wider than the paper makes the print
 * engine shrink the whole sheet, and the cards with it.
 */
export function proxySheetHtml(imgs: SheetImage[], title: string, opts: SheetOptions = {}): string {
  const gap = opts.gapMm ?? DEFAULT_GAP_MM;
  const gridW = COLS * CARD_W + (COLS - 1) * gap;
  const gridH = ROWS * CARD_H + (ROWS - 1) * gap;
  const padY = (PAGE_H - gridH) / 2;

  // Cut marks: a short line outside the block of cards at every edge of a card, on the four sides,
  // so a ruler or a guillotine can be lined up from one side of the sheet to the other.
  const edges = (n: number, size: number) =>
    Array.from(new Set(Array.from({ length: n }, (_, i) => [i * (size + gap), i * (size + gap) + size]).flat()));
  const marks = [
    ...edges(COLS, CARD_W).flatMap((x) => [padY - 4.5, padY + gridH + 1].map((y) => `<i class="m" style="left:${MARKS_MM + x - 0.1}mm;top:${y}mm;width:0.2mm;height:3.5mm"></i>`)),
    ...edges(ROWS, CARD_H).flatMap((y) => [MARKS_MM - 4.5, MARKS_MM + gridW + 1].map((x) => `<i class="m" style="left:${x}mm;top:${padY + y - 0.1}mm;width:3.5mm;height:0.2mm"></i>`)),
  ].join('');

  const pages: string[] = [];
  for (let i = 0; i < imgs.length; i += PER_PAGE) {
    const cells = imgs
      .slice(i, i + PER_PAGE)
      .map((im) =>
        im.src
          ? `<div class="c"><img src="${escapeHtml(im.src)}" alt="${escapeHtml(im.name)}" data-alt="${escapeHtml(im.rest.join(' '))}" onerror="next(this)"/></div>`
          : `<div class="c empty"><span>${escapeHtml(im.name)}</span></div>`,
      )
      .join('');
    pages.push(
      `<section class="p">${marks}<div class="g">${cells}</div><div class="r"><i></i><span>${RULER_MM} mm · imprimir em 100% (tamanho real)</span></div></section>`,
    );
  }

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
@page { size: ${PAGE_W}mm ${PAGE_H}mm; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; font-family: sans-serif; }
.p { position: relative; width: ${gridW + 2 * MARKS_MM}mm; height: ${padY + gridH + 11}mm; margin: 0 auto; padding: ${padY}mm ${MARKS_MM}mm 0; overflow: hidden; break-after: page; page-break-after: always; break-inside: avoid; page-break-inside: avoid; }
.p:last-child { break-after: auto; page-break-after: auto; }
.g { width: ${gridW}mm; height: ${gridH}mm; display: grid; grid-template-columns: repeat(${COLS}, ${CARD_W}mm); grid-auto-rows: ${CARD_H}mm; gap: ${gap}mm; align-content: start; }
.c { width: ${CARD_W}mm; height: ${CARD_H}mm; outline: 0.1mm solid #999; overflow: hidden; }
.c img { width: ${CARD_W}mm; height: ${CARD_H}mm; object-fit: fill; display: block;${opts.gray ? ` filter: ${GRAY_FILTER};` : ''} }
.empty { display: flex; align-items: center; justify-content: center; text-align: center; padding: 6mm; font-size: 14pt; border: 0.3mm dashed #888; }
.m { position: absolute; display: block; background: #000; }
.r { height: 6mm; margin-top: 5mm; display: flex; align-items: center; gap: 2mm; font-size: 6pt; color: #666; }
.r i { display: block; width: ${RULER_MM}mm; height: 1.5mm; border: 0.2mm solid #666; border-top: 0; }
</style>
<script>
function next(img) {
  var rest = (img.getAttribute('data-alt') || '').split(' ').filter(Boolean);
  if (rest.length) { img.setAttribute('data-alt', rest.slice(1).join(' ')); img.src = rest[0]; return; }
  var cell = img.parentNode; cell.className = 'c empty'; cell.innerHTML = '<span></span>'; cell.firstChild.textContent = img.alt;
}
</script></head><body>${pages.join('')}</body></html>`;
}

/**
 * Where everything is on the sheet, in mm from the top left of the paper, for the preview on
 * screen to draw the same sheet as the PDF: the nine places for cards, the cut marks and the ruler.
 */
export function sheetGeometry(gapMm: number = DEFAULT_GAP_MM) {
  const gridW = COLS * CARD_W + (COLS - 1) * gapMm;
  const gridH = ROWS * CARD_H + (ROWS - 1) * gapMm;
  const left = (PAGE_W - gridW) / 2;
  const top = (PAGE_H - gridH) / 2;
  const edges = (n: number, size: number) => Array.from(new Set(Array.from({ length: n }, (_, i) => [i * (size + gapMm), i * (size + gapMm) + size]).flat()));
  return {
    cards: Array.from({ length: PER_PAGE }, (_, i) => ({ x: left + (i % COLS) * (CARD_W + gapMm), y: top + Math.floor(i / COLS) * (CARD_H + gapMm) })),
    marks: [
      ...edges(COLS, CARD_W).flatMap((x) => [top - 4.5, top + gridH + 1].map((y) => ({ x: left + x - 0.1, y, w: 0.2, h: 3.5 }))),
      ...edges(ROWS, CARD_H).flatMap((y) => [left - 4.5, left + gridW + 1].map((x) => ({ x, y: top + y - 0.1, w: 3.5, h: 0.2 }))),
    ],
    ruler: { x: left, y: top + gridH + 7.25, w: RULER_MM, h: 1.5 },
  };
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
