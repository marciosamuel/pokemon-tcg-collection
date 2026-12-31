// Draws the marks and shines of src/ui/PrintMarks.tsx as PNG files in the folder given:
//   node scripts/make-print-marks.mjs <folder>
// The files in assets/prints are these, saved as webp (quality 80). Needs Playwright.
import { chromium } from 'playwright';

const folder = process.argv[2];
if (!folder) throw new Error('say the folder to write to');
// Simplified drawings of the marks printed on the cards.
const prize=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 100" width="264" height="200"><defs><clipPath id="c"><rect x="7" y="7" width="118" height="86" rx="5"/></clipPath></defs>
<rect width="132" height="100" rx="11" fill="#0b0b0d"/><rect x="3.5" y="3.5" width="125" height="93" rx="8" fill="#fff"/>
<g clip-path="url(#c)"><rect width="132" height="100" fill="#0b0b0d"/><path d="M48 0H132V100H80L66 40Z" fill="#b3202b"/>
<circle cx="37" cy="37" r="22" fill="#fff"/><path d="M16 31A22 22 0 0 1 56 27L44 31A8 8 0 0 0 29 36L16 42Z" fill="#b3202b"/><circle cx="36" cy="34" r="6" fill="#fff" stroke="#0b0b0d" stroke-width="2.6"/>
<path d="M12 40C8 24 22 8 40 9L52 12L47 18C32 14 20 24 20 36L16 47Z" fill="#fff"/>
<path d="M50 40L72 33L84 42L97 46C104 55 105 66 104 72L112 66L118 70L108 82L99 78L98 100H70L69 60L54 58Z" fill="#fff"/>
<path d="M75 28L83 25C84 16 92 12 100 14C109 16 112 25 109 34L104 44L92 46L85 38L84 30Z" fill="#fff"/></g></svg>`;
const thirty=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 104" width="264" height="208"><g stroke="#fff" stroke-width="5" stroke-linejoin="round" fill="#ffd21f"><path d="M34 50C16 40 4 22 4 6C22 8 40 22 50 38Z"/><path d="M98 50C116 42 128 24 128 8C110 10 92 24 82 38Z"/><ellipse cx="66" cy="68" rx="40" ry="33"/></g>
<path d="M34 50C16 40 4 22 4 6C22 8 40 22 50 38Z M98 50C116 42 128 24 128 8C110 10 92 24 82 38Z" fill="#ffd21f"/><path d="M4 6C4 18 10 29 18 37C18 27 21 18 26 14C19 9 11 6 4 6Z M128 8C128 20 121 32 112 40C113 30 111 20 106 16C113 11 121 8 128 8Z" fill="#17130f"/>
<g font-family="Arial Black,Arial" font-weight="900" font-size="32" fill="#d4282c" text-anchor="middle"><text x="47" y="85">3</text><text x="85" y="85">0</text></g></svg>`;
const W=378,H=528; // The art box of a Pokémon or Trainer card, and the taller one of an Energy.
const art='M26 52H352V254H26Z', tall='M14 68H364V332H14Z';
const rain=(id,a)=>`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="190" y2="120" spreadMethod="repeat">${[['#ff5fc8',0],['#ffd84d',.2],['#6dff9e',.4],['#4fd4ff',.6],['#a67bff',.8],['#ff5fc8',1]].map(([c,o])=>`<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`;
const glint=`<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset=".28" stop-color="#fff" stop-opacity="0"/><stop offset=".42" stop-color="#fff" stop-opacity=".5"/><stop offset=".56" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
let seed=7; const r=()=>(seed=(seed*16807)%2147483647)/2147483647;
const cols=['#fff','#ffe27a','#8fe8ff','#ffa6e6','#b6ffb0','#c9b3ff'];
let dots=''; for(let i=0;i<190;i++){const s=r()<.12?6+r()*7:1.4+r()*3; const x=(r()*W).toFixed(1),y=(r()*H).toFixed(1),c=cols[Math.floor(r()*6)]; dots+=`<circle cx="${x}" cy="${y}" r="${s.toFixed(1)}" fill="${c}" opacity="${(s>5?.38:.85)}"/>`+(s>5?`<circle cx="${x}" cy="${y}" r="${(s*.45).toFixed(1)}" fill="#fff" opacity=".55"/>`:'');}
const svg=b=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${glint}${rain('r',.34)}${rain('s',.2)}<pattern id="p" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="13" height="26" fill="#fff" opacity=".15"/></pattern></defs>${b}</svg>`;
const holo=(art)=>svg(`<path d="${art}" fill="url(#r)"/><path d="${art}" fill="url(#g)"/>`);
const outside=(art)=>`M0 0H${W}V${H}H0Z ${art}`;
const reverse=(art)=>svg(`<path fill-rule="evenodd" d="${outside(art)}" fill="url(#r)"/><path fill-rule="evenodd" d="${outside(art)}" fill="url(#p)"/>`);
const cosmos=svg(`<rect width="${W}" height="${H}" fill="url(#s)"/>${dots}`);
(async()=>{const b=await chromium.launch();const p=await b.newPage();for(const [n,s] of Object.entries({prize,thirty,holo:holo(art),'holo-energy':holo(tall),reverse:reverse(art),'reverse-energy':reverse(tall),cosmos})){const m=s.match(/width="(\d+)" height="(\d+)"/);await p.setViewportSize({width:+m[1],height:+m[2]});await p.setContent(`<body style="margin:0;background:transparent">${s}`);await p.locator('svg').screenshot({path:`${folder}/${n}.png`,omitBackground:true});}
await b.close();})();
