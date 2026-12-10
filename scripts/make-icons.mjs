// Generates the app icons from the vector logo. Run: node scripts/make-icons.mjs
import sharp from 'sharp';

const logo = (scale, dx, dy) => `
<g transform="translate(${dx} ${dy}) scale(${scale})">
  <rect x="12" y="18" width="38" height="54" rx="7" fill="#FF5468" transform="rotate(-14 31 45)"/>
  <rect x="22" y="15" width="38" height="54" rx="7" fill="#4C8DFF" transform="rotate(-3 41 42)"/>
  <g transform="rotate(8 52 39)">
    <rect x="33" y="12" width="38" height="54" rx="7" fill="#FFD23F"/>
    <path d="M56 22L45 41h9l-6 16 15-21h-9l5-14z" fill="#0A0F1F"/>
  </g>
</g>`;
const mono = (scale, dx, dy) => `
<g transform="translate(${dx} ${dy}) scale(${scale})" fill="#FFFFFF">
  <rect x="12" y="18" width="38" height="54" rx="7" opacity="0.45" transform="rotate(-14 31 45)"/>
  <rect x="22" y="15" width="38" height="54" rx="7" opacity="0.7" transform="rotate(-3 41 42)"/>
  <rect x="33" y="12" width="38" height="54" rx="7" transform="rotate(8 52 39)"/>
</g>`;
const svg = (body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}${body}</svg>`;

const out = async (name, s, size = 1024) => sharp(Buffer.from(s)).resize(size, size).png().toFile(`assets/${name}`);

// Full icon: logo fills ~70% of the canvas. Adaptive foreground: ~52% (safe zone).
await out('icon.png', svg(logo(8.6, 150, 160), '#0A0F1F'));
await out('android-icon-foreground.png', svg(logo(6.2, 252, 262)));
await out('android-icon-background.png', svg('', '#0A0F1F'));
await out('android-icon-monochrome.png', svg(mono(6.2, 252, 262)));
await out('splash-icon.png', svg(logo(8.6, 150, 160)));
await out('favicon.png', svg(logo(8.6, 150, 160), '#0A0F1F'), 64);
console.log('icons written');
