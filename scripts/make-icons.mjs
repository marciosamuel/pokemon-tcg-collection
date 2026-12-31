// Generates the app icons from the vector mark. Run: node scripts/make-icons.mjs
// Same shapes as src/ui/Logo.tsx, on the 108 grid of the Android adaptive icon.
import sharp from 'sharp';

const INK = '#0B1024';
const COLORS = { back: '#2E7BFF', middle: '#37B45A', top: '#F0384B', card: '#FFFFFF', button: '#FFCB1F', ink: INK };
// Android tints the monochrome layer by its alpha: here black is a hole and grey is half see-through.
const MASK = { back: '#777', middle: '#777', top: '#FFF', card: '#FFF', button: '#FFF', ink: '#000' };

const cards = (c) => {
  const edge = `stroke="${c.ink}" stroke-width="3"`;
  return `<g transform="translate(8.68 6.48) scale(0.88)">
<rect x="28" y="30" width="34" height="42" rx="6" fill="${c.back}" ${edge} transform="rotate(-20 50 60)"/>
<rect x="31" y="31" width="33" height="46" rx="6" fill="${c.middle}" ${edge} transform="rotate(-5 52 58)"/>
<g transform="rotate(10 57 54)">
<rect x="38" y="28" width="38" height="52" rx="7" fill="${c.card}"/>
<path d="M38 54V35A7 7 0 0 1 45 28H69A7 7 0 0 1 76 35V54Z" fill="${c.top}"/>
<path d="M43 36A4 4 0 0 1 47 33H56" fill="none" stroke="#FFF" stroke-width="2.6" stroke-linecap="round" stroke-opacity=".75"/>
<rect x="38" y="51.5" width="38" height="5" fill="${c.ink}"/>
<circle cx="57" cy="54" r="9" fill="${c.card}" stroke="${c.ink}" stroke-width="4"/>
<circle cx="57" cy="54" r="3.6" fill="${c.button}"/>
<rect x="38" y="28" width="38" height="52" rx="7" fill="none" ${edge}/>
</g></g>`;
};
const tile = '<rect width="108" height="108" fill="#FFCB1F"/><path d="M108 0V108H0Z" fill="#FFB800"/>';
const mono = `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="108" height="108">${cards(MASK)}</mask><rect width="108" height="108" fill="#FFF" mask="url(#m)"/>`;

const svg = (body, box) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="${box}">${body}</svg>`;
const LAYER = '0 0 108 108'; // Whole adaptive layer; the launcher crops it.
const ICON = '18 18 72 72'; // The part of the layer that shows.
const out = (name, s, size = 1024) => sharp(Buffer.from(s)).resize(size, size).png().toFile(`assets/${name}`);

await out('icon.png', svg(tile + cards(COLORS), ICON));
await out('android-icon-foreground.png', svg(cards(COLORS), LAYER));
await out('android-icon-background.png', svg(tile, LAYER));
await out('android-icon-monochrome.png', svg(mono, LAYER));
await out('splash-icon.png', svg(cards(COLORS), '10 10 88 88'));
await out('favicon.png', svg(tile + cards(COLORS), ICON), 64);
// The status bar shows only the alpha of this one, very small: the mark fills it.
await out('notification-icon.png', svg(mono, '21 25 58 58'), 96);
console.log('icons written');
