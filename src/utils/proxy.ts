import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { imageCandidates } from '../api/tcgdex';
import type { Card } from '../types';

/**
 * Build a printable A4 PDF with real-size cards (63 x 88 mm), 9 per page,
 * with thin cut marks between them.
 */
export async function makeProxyPdf(entries: { card: Card; qty: number }[], title: string): Promise<string> {
  const imgs: { src?: string; alt?: string; name: string }[] = [];
  for (const e of entries) {
    const [src, alt] = imageCandidates(e.card, 'high', 'png');
    for (let i = 0; i < e.qty; i++) imgs.push({ src, alt, name: e.card.name });
  }

  const pages: string[] = [];
  for (let i = 0; i < imgs.length; i += 9) {
    const cells = imgs
      .slice(i, i + 9)
      .map((im) =>
        im.src
          ? `<div class="c"><img src="${im.src}"${im.alt ? ` onerror="this.onerror=null;this.src='${im.alt}'"` : ''}/></div>`
          : `<div class="c empty"><span>${escapeHtml(im.name)}</span></div>`,
      )
      .join('');
    pages.push(`<section class="p">${cells}</section>`);
  }

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; font-family: sans-serif; }
.p { width: 210mm; height: 297mm; padding: 13.5mm 9.5mm; display: grid; grid-template-columns: repeat(3, 63mm); grid-auto-rows: 88mm; gap: 0.5mm; page-break-after: always; }
.c { width: 63mm; height: 88mm; outline: 0.1mm solid #bbb; overflow: hidden; }
.c img { width: 100%; height: 100%; object-fit: cover; display: block; }
.empty { display: flex; align-items: center; justify-content: center; text-align: center; padding: 6mm; font-size: 14pt; border: 0.3mm dashed #888; }
</style></head><body>${pages.join('')}</body></html>`;

  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  return uri;
}

export async function shareProxyPdf(entries: { card: Card; qty: number }[], title: string) {
  const uri = await makeProxyPdf(entries, title);
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title, UTI: 'com.adobe.pdf' });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
