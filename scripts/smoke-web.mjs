// UI smoke test in a browser with mocked APIs.
// 1) npx expo export --platform web --output-dir /tmp/web  2) node scripts/smoke-web.mjs (needs playwright)

import { chromium } from 'playwright';
import http from 'http';
import fs from 'fs';
import path from 'path';

const root = '/tmp/web';
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.ttf': 'font/ttf', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(root, 'index.html');
  res.writeHead(200, { 'content-type': mime[path.extname(p)] ?? 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(8099);

const sets = [
  { id: 'me01', name: 'Mega Evolution', cardCount: { total: 188, official: 132 } },
  { id: 'me05', name: 'Delta Reign', cardCount: { total: 250, official: 217 } },
  { id: 'me03c', name: '30th Celebration: Classic Collection', cardCount: { total: 4, official: 4 } },
];
// Classic Collection cards keep the numbers of their original prints in the database.
const classic = [['4', 'Charizard'], ['19', 'Dark Tyranitar'], ['99', 'Darkrai & Cresselia LEGEND'], ['100', 'Darkrai & Cresselia LEGEND']].map(([n, name]) => ({ id: `me03c-${n}`, localId: n, name }));
const names = ['Inkay', 'Mega Malamar ex', 'Sableye', 'Umbreon', 'Ultra Ball', 'Boss\'s Orders', 'Darkness Energy', 'Murkrow', 'Honchkrow', 'Absol', 'Zorua', 'Zoroark', 'Deino', 'Hydreigon'];
const pt = { "Colress's Tenacity": 'Tenacidade do Colress', 'Mega Evolution': 'Megaevolução', "Boss's Orders": 'Ordens do Chefe', 'Darkness Energy': 'Energia de Escuridão' };
// An expansion out of Standard, answered from the step that needs it on: one card reprinted since, one never.
const oldCards = [{ id: 'swsh1-001', localId: '001', name: 'Dubwool' }, { id: 'swsh1-062', localId: '062', name: 'Sableye' }, { id: 'swsh1-065', localId: '065', name: "Boss's Orders" }];
// The card whose league print the app knows, answered from the step that looks for it on.
const fable = [{ id: 'sv06.5-057', localId: '057', name: "Colress's Tenacity" }];
// The promos, which have no size, answered from the step that opens a box with one on.
const promoCards = [{ id: 'mep-024', localId: '024', name: 'Pikachu' }, { id: 'mep-025', localId: '025', name: 'Mega Kangaskhan ex' }];
const setCards = (id) => id === 'mep' ? promoCards : id === 'swsh1' ? oldCards : id === 'sv06.5' ? fable : id === 'me03c' ? classic : names.map((n, i) => ({ id: `${id}-${String(60 + i).padStart(3, '0')}`, localId: String(60 + i).padStart(3, '0'), name: n }));
const detail = (id) => {
  const [sid, num] = id.split('-');
  if (sid === 'swsh1') return { ...detail(num === '065' ? 'me01-065' : 'me01-062'), id, localId: num, name: oldCards.find((c) => c.id === id)?.name, regulationMark: 'D', set: { id: sid, name: 'Sword & Shield' } };
  if (sid === 'mep') return { ...detail('me01-062'), id, localId: num, name: promoCards.find((c) => c.id === id)?.name, rarity: 'Promo', set: { id: sid, name: 'MEP Black Star Promos' } };
  if (sid === 'sv06.5') return { ...detail('me01-065'), id, localId: num, name: fable[0].name, rarity: 'Uncommon', regulationMark: 'H', set: { id: sid, name: 'Shrouded Fable' } };
  const i = parseInt(num, 10) - 60;
  const s = sets.find((x) => x.id === sid);
  return { id, localId: num, name: sid === 'M6a' ? 'メタモン' : (sid === 'me03c' && classic.find((c) => c.id === id)?.name) || (names[i] ?? 'Card'), category: i === 4 || i === 5 ? 'Trainer' : i === 6 ? 'Energy' : 'Pokemon', rarity: sid === 'me05' && i === 9 ? 'Double rare' : i === 2 ? 'Common' : undefined, regulationMark: i % 3 === 0 ? 'H' : 'J', types: [i === 13 ? 'Dragon' : 'Darkness'], dexId: [600 + i], hp: i === 13 ? 160 : 70, abilities: i === 3 ? [{ type: 'Ability', name: 'Dark Shade', effect: 'Test.' }] : undefined, trainerType: i === 4 ? 'Item' : i === 5 ? 'Supporter' : undefined, energyType: i === 6 ? 'Normal' : undefined, variants: sid === 'me05' && i === 2 ? { normal: true, holo: false, reverse: true } : i === 1 ? { normal: false, holo: true, reverse: false } : { normal: true, holo: false, reverse: false }, stage: i === 13 ? 'Stage2' : i === 1 || i === 8 || i === 11 ? 'Stage1' : 'Basic', illustrator: 'Test', attacks: [{ cost: [i === 13 ? 'Psychic' : 'Darkness', 'Colorless'], name: 'Night Slash', damage: 60, effect: 'Switch this Pokémon with 1 of your Benched Pokémon.' }], weaknesses: [{ type: i === 13 ? 'Fighting' : 'Grass', value: '×2' }], retreat: i === 13 ? 3 : i === 3 ? undefined : 1, set: { id: sid, name: s?.name ?? 'Set JA' }, pricing: { cardmarket: { unit: 'EUR', trend: 1.23, low: 0.5 }, tcgplayer: { unit: 'USD', normal: { marketPrice: 2.5 } } } };
};

// The list of series is only answered from the step that checks it on: until then the expansions come in one list.
let seriesOn = false;
// A name the card database does not answer for, as when the internet drops in the middle of an import.
let dropped = '';
const browser = await chromium.launch();
const T = 6000;
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: process.argv[2] ?? 'dark', permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage(); page.setDefaultTimeout(6000);
// What the embedded browser would read on a card page of Liga Pokémon (see src/native/webview.web.tsx).
await page.addInitScript(() => { globalThis.__PAGE_TEXT__ = 'Honchkrow (068/217) Delta Reign Preço Menor R$ 1,90 Médio R$ 3,10 Maior R$ 9,90 Lojas Toca do Corvo SP 2 unid. R$ 1,90 Covil Sombrio NM 1 unid. R$ 2,40 Ninho Negro NM 4 unid. R$ 3,80'; });
// The search of Liga Pokémon by a numbering: it knows a Chinese print no database has.
// With `smoke-block` set, the store answers its check that a person is browsing instead of the page of a card.
// Counts the holds on the display, to check that the queue of quotes keeps the phone from locking.
await page.addInitScript(() => { globalThis.__AWAKE__ = { held: 0, asked: 0 }; Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { const w = globalThis.__AWAKE__; w.held++; w.asked++; return { release: async () => { w.held--; } }; } } }); });
await page.addInitScript(() => { globalThis.__PAGE_TEXT_FOR__ = (uri) => (uri.includes('&ed=PPPS9') ? 'Play! Pokémon Prize Pack Series Nine\nPreço Médio\nN\nR$ 5,10\nR$ 6,00\nR$ 9,00\nF\nR$ 12,00\nR$ 15,00\nR$ 20,00\nLojas Vendendo\nC\n#001\nPlay! Pokémon Prize Pack Series Nine\nNM\nR$ 5,10\nComprar\n' : uri.includes('cards/search') && uri.includes('123%2F124') ? 'Liga Pokémon\nBusca\nZorua (123/124)\nColeção chinesa\nR$ 5,00' : localStorage.getItem('smoke-block') && uri.includes('view=cards/card') ? 'Just a moment...\nVerifying you are human. This may take a few seconds.\nligapokemon.com.br needs to review the security of your connection before proceeding.' : undefined); });
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message + ' ' + (e.stack ?? '').split('\n').slice(0, 6).join(' | ')));
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text().slice(0, 300)); });
await page.route('https://api.tcgdex.net/**', (route) => {
  const u = new URL(route.request().url());
  const lang = u.pathname.split('/')[2];
  // Portuguese: nothing under pt-br (404, so the app moves on to pt), names of a few cards and of one set under pt.
  if (lang === 'pt-br') return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
  if (lang === 'pt') {
    const p = u.pathname.replace('/v2/pt', '');
    // Delta Reign has one card nobody put into Portuguese: it goes by the name its print of the other set has.
    const ptCards = (id) => setCards(id).map((c) => ({ ...c, name: id === 'me05' && c.name === "Boss's Orders" ? c.name : pt[c.name] ?? c.name }));
    let body;
    if (p === '/sets') body = sets.map((x) => ({ ...x, name: pt[x.name] ?? x.name }));
    else if (p === '/series') body = seriesOn ? [{ id: 'me', name: 'Megaevolução' }] : null;
    else if (p.startsWith('/sets/')) { const id = p.split('/')[2]; const x = sets.find((y) => y.id === id); body = x ? { ...x, name: pt[x.name] ?? x.name, cards: ptCards(id) } : null; }
    else if (p === '/cards') { const q = (u.searchParams.get('name') ?? '').replace('like:', '').toLowerCase(); body = sets.flatMap((x) => ptCards(x.id)).filter((c) => c.name.toLowerCase().includes(q)); }
    else if (p.startsWith('/cards/')) { const d = detail(p.split('/')[2]); body = { ...d, name: pt[d.name] ?? d.name, stage: 'Básico', attacks: [{ cost: ['Escuridão', 'Incolor'], name: 'Corte Noturno', damage: 60, effect: 'Troque este Pokémon por 1 dos seus Pokémon no Banco.' }] }; }
    return route.fulfill({ status: body ? 200 : 404, contentType: 'application/json', body: JSON.stringify(body ?? {}) });
  }
  if (dropped && decodeURIComponent(u.search).includes(`like:${dropped}`)) return route.abort();
  const asian = !u.pathname.startsWith('/v2/en');
  const p = u.pathname.replace(/^\/v2\/[a-z-]+/, '');
  let body;
  // The Japanese database has the 103-card set, which the traditional Chinese one shares; the simplified Chinese one
  // misses it, and its name search finds nothing. A Japanese set has the size of Delta Reign, with other cards.
  if (p === '/sets') body = asian ? [{ id: 'SV9', name: 'Set JA', cardCount: { total: 100, official: 100 } }, ...(lang === 'ja' || lang === 'zh-tw' ? [{ id: 'M6a', name: '30th Celebration JA', cardCount: { total: 130, official: 103 } }] : []), ...(lang === 'ja' ? [{ id: 'SVJ', name: 'Coleção 217', cardCount: { total: 230, official: 217 } }] : [])] : sets;
  else if (p === '/sets/M6a') body = { id: 'M6a', name: '30th Celebration JA', cardCount: { total: 130, official: 103 }, cards: [{ id: 'M6a-121', localId: '121', name: lang === 'zh-tw' ? '百變怪' : 'メタモン' }] };
  else if (p === '/cards' && lang === 'zh-cn') body = [];
  else if (p === '/series') body = seriesOn && !asian ? [{ id: 'me', name: 'Mega Evolution' }, { id: 'cel', name: 'Celebrations' }] : undefined;
  else if (p.startsWith('/series/')) body = { sets: seriesOn ? sets.filter((x) => (p.endsWith('/me') ? ['me01', 'me05'] : p.endsWith('/cel') ? ['me03c'] : []).includes(x.id)) : [] };
  else if (p.startsWith('/sets/')) { const id = p.split('/')[2]; const s = sets.find((x) => x.id === id); body = { ...s, releaseDate: '2026-11-06', abbreviation: { official: id === 'me05' ? 'DLR' : id === 'swsh1' ? 'SSH' : id === 'sv06.5' ? 'SFA' : 'MEG' }, serie: { id: 'me', name: 'Mega Evolution' }, cards: setCards(id) }; }
  else if (p === '/cards') {
    // The filters of the database: a contains test without capitals, `|` between the values that will do.
    const any = (k) => { const v = (u.searchParams.get(k) ?? '').replace(/^(like|eq):/, '').toLowerCase(); return v ? v.split('|') : null; };
    const [name, cat, types, stage, mark, sid, trainer, rarity] = ['name', 'category', 'types', 'stage', 'regulationMark', 'set.id', 'trainerType', 'rarity'].map(any);
    const [abilities, hp, energy] = ['abilities', 'hp', 'energyType'].map((k) => u.searchParams.get(k));
    const has = (list, value) => !list || list.some((x) => String(value ?? '').toLowerCase().includes(x));
    body = sets.flatMap((s) => setCards(s.id)).filter((c) => has(name, c.name)).filter((c) => {
      if (!cat && !types && !stage && !mark && !sid && !trainer && !rarity && !abilities && !hp && !energy) return true;
      const d = detail(c.id);
      if (abilities === 'notnull:' && !d.abilities) return false;
      if (hp?.startsWith('gte:') && !(d.hp >= Number(hp.slice(4)))) return false;
      if (hp?.startsWith('lte:') && !(d.hp <= Number(hp.slice(4)))) return false;
      if (energy === 'not:special' && d.energyType === 'Special') return false;
      if (energy === 'special' && d.energyType !== 'Special') return false;
      return has(trainer, d.trainerType) && has(rarity, d.rarity) && has(cat, d.category) && has(types, d.category === 'Pokemon' ? d.types.join(',') : '') && has(stage, d.category === 'Pokemon' ? d.stage : '') && has(mark, d.regulationMark) && (!sid || sid.includes(d.set.id.toLowerCase()));
    });
  }
  else if (p.startsWith('/cards/')) body = detail(p.split('/')[2]);
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body ?? {}) });
});
// Bulbapedia: its search finds the set page that lists a numbering, and the page has the set list.
await page.route('https://bulbapedia.bulbagarden.net/**', (route) => {
  const u = new URL(route.request().url());
  const asked = u.searchParams.get('srsearch') ?? '';
  const prize = 'Play! Pokémon Prize Pack Series Nine (TCG)';
  const lists = {
    [prize]: '== Card list ==\n{{Setlist/entry|[[Image:SetSymbolDelta Reign.png|x18px|link=Delta Reign (TCG)]] 069/217|I|{{TCG ID|Delta Reign|Absol|69}}|Darkness||Rare|Standard Set}}\n{{Setlist/entry|[[Image:SetSymbolDelta Reign.png|x18px|link=Delta Reign (TCG)]] 069/217|I|{{TCG ID|Delta Reign|Absol D|69}}|Darkness||Rare|Standard Set Foil}}\n{{Setlist/entry|[[Image:SetSymbolDelta Reign.png|x18px|link=Delta Reign (TCG)]] 062/217|I|{{TCG ID|Delta Reign|Sableye|62}}|Darkness||Common|Standard Set Foil}}\n{{Setlist/entry|[[Image:SetSymbolNowhere.png|x18px|link=Nowhere (TCG)]] 001/100|I|{{TCG ID|Nowhere|Missingno|1}}|Colorless||Common|Standard Set}}\n{{setlist/footer}}',
    'Play! Pokémon Prize Pack Series Eight (TCG)': '== Card list ==\n{{Setlist/entry|[[Image:SetSymbolDelta Reign.png|x18px|link=Delta Reign (TCG)]] 063/217|H|{{TCG ID|Delta Reign|Umbreon|63}}|Darkness||Rare|Standard Set Foil}}\n{{setlist/footer}}',
    'Terastal Gathering (ATCG)': '== Card list ==\n{{setlist/header|title=Terastal Gathering}}\n{{setlist/entry|017/208|G|{{TCG ID|Terastal Gathering|Wo-Chien|17}}|Grass||R}}\n{{setlist/entry|018/208|H|{{TCG ID|Terastal Gathering|Absol|18}}|Darkness||RR}}\n{{Setlist/entry|070/208|F|[[Zorua V (Terastal Gathering 70)|Zorua]]{{TCGV}}|Darkness||SR}}\n{{setlist/footer}}',
    'Bonus Round (ATCG)': '== Card list ==\n{{setlist/entry|001/129|G|{{TCG ID|Bonus Round|Sableye|1}}|Grass||C}}\n{{setlist/entry|125/129|G|{{TCG ID|Bonus Round|Absol|125}}|Supporter||U}}\n{{setlist/footer}}',
  };
  const body = u.searchParams.get('list') === 'search'
    ? { query: { search: asked.includes('"018/208"') ? [{ title: 'Terastal Gathering (ATCG)' }] : asked.includes('"069/217"') ? [{ title: prize }] : [] } }
    : { parse: { wikitext: { '*': lists[u.searchParams.get('page')] ?? '' } } };
  route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
});
await page.route('https://api.frankfurter.dev/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ date: '2026-12-11', base: 'USD', quote: 'BRL', rate: 5.5 }) }));
await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tag_name: 'v1.0.0', assets: [] }) }));
await page.route('https://assets.tcgdex.net/**', (r) => r.abort());
await page.route('https://d1wx537rtdixyy.cloudfront.net/**', (r) => r.abort());
await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
await page.route('https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/**', (r) => r.abort());

const shot = async (name) => { await page.waitForTimeout(700); await page.screenshot({ path: `/tmp/smoke/${name}.png` }); };
// Hidden tabs stay in the DOM, so only visible matches count.
const seen = (text, exact = true) => page.getByText(text, { exact }).filter({ visible: true }).last();
const tap = async (text, opts = {}) => { await page.getByText(text, { exact: opts.exact ?? true }).first().click(); };
const tapSeen = async (text) => { await seen(text).click(); };
// How a screen shows its cards: the choice is behind one button, the same everywhere.
const cardsAs = async (choice) => {
  await page.getByLabel('Como ver as cartas').filter({ visible: true }).last().click();
  await page.getByLabel(choice, { exact: true }).filter({ visible: true }).last().click();
  await page.getByText('Cartas por linha na grade').waitFor({ state: 'detached' }); await page.waitForTimeout(300);
};
// What leaves a deck, a binder or the collection is behind one button.
const send = async (text) => { await seen('Exportar ou compartilhar').click(); await seen(text).click(); };
const steps = [];
// A third argument runs only the steps whose name matches it: `node scripts/smoke-web.mjs dark '^28-'`.
const only = process.argv[3];
const step = async (name, fn) => { if (only && !new RegExp(only).test(name)) return; try { await fn(); await shot(name); steps.push('ok ' + name); console.log('ok ' + name); } catch (e) { await page.screenshot({ path: `/tmp/smoke/FAIL-${name}.png` }).catch(() => undefined); console.log('FAIL ' + name + ': ' + e.message.split('\n').slice(0, 3).join(' | ')); steps.push('FAIL ' + name + ': ' + e.message.split('\n').slice(0, 3).join(' | ')); await shot(name + '-fail').catch(() => {}); } };

await page.goto('http://localhost:8099/');
await step('01-home', async () => { await page.getByText('Fichários').first().waitFor({ timeout: 8000 }); });
await step('02-import', async () => {
  await page.getByText('Importar lista', { exact: true }).last().click();
  await tap('Exemplo');
  await tap('Procurar cartas');
  await page.getByText('encontradas', { exact: false }).waitFor({ timeout: 10000 });
});
await step('03-import-done', async () => { await tap('Adicionar à coleção'); await page.getByText('Importação concluída').waitFor(); await tap('OK'); await page.getByText('Fichários').first().waitFor(); });
await step('04-collection', async () => { await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await tap('Coleção'); });
await step('04b-quick-menu', async () => {
  // A long press on a card opens the shortcuts without leaving the grid.
  const box = await seen('Ultra Ball').boundingBox();
  const hold = async () => {
    await page.getByText('Abrir a carta').waitFor({ state: 'detached' }); await page.waitForTimeout(400);
    await page.mouse.move(box.x + 5, box.y + 5); await page.mouse.down(); await page.waitForTimeout(600); await page.mouse.up();
  };
  // The sheet of the card: the counts change in place, and it closes by its own button.
  const sheet = (name) => page.getByLabel(name, { exact: true }).filter({ visible: true }).last();
  await hold(); await seen('Abrir a carta').waitFor(); await seen('Novas cópias entram em PT').waitFor();
  await sheet('Aumentar na lista de desejos').click(); await sheet('Diminuir na lista de desejos').click();
  await sheet('Aumentar na coleção').click(); await sheet('Diminuir na coleção').click();
  await seen('Fichário').waitFor(); await seen('Cotar').waitFor(); await seen('Enviar').waitFor();
  await shot('04b-quick-menu-open'); await tapSeen('Fechar');
  await page.getByText('Abrir a carta').waitFor({ state: 'detached' });
  if (await page.getByText('Cotação', { exact: true }).filter({ visible: true }).count()) throw new Error('the long press should not open the card');
});
await step('04c-collection-quick-mark', async () => {
  // Quick marking in the collection: a tap adds one copy, and "Desfazer" takes it back.
  await page.getByLabel('Marcar rápido', { exact: true }).filter({ visible: true }).last().click();
  await seen('Ultra Ball').click(); await seen('Ultra Ball: 5 na coleção').waitFor(); await page.getByLabel('Coleção 5', { exact: true }).filter({ visible: true }).first().waitFor();
  await tapSeen('Desfazer'); await page.getByLabel('Coleção 5', { exact: true }).filter({ visible: true }).first().waitFor({ state: 'detached' });
  await page.getByLabel('Marcar rápido', { exact: true }).filter({ visible: true }).last().click();
});
await step('05a-next-card', async () => {
  // The card page goes to the next and the previous card of the list it was opened from, without going back.
  await tap('Honchkrow'); await page.getByText('Cotação', { exact: true }).waitFor();
  const place = page.getByText(/^\d+ de \d+$/).filter({ visible: true }).last();
  const [n, total] = (await place.innerText()).split(' de ').map(Number);
  if (total < 2) throw new Error('list of one card: ' + total);
  const [there, back, m] = n < total ? ['Próxima carta', 'Carta anterior', n + 1] : ['Carta anterior', 'Próxima carta', n - 1];
  await page.getByLabel(there, { exact: true }).filter({ visible: true }).last().click();
  await seen(`${m} de ${total}`).waitFor(); await page.getByText('Cotação', { exact: true }).filter({ visible: true }).last().waitFor(); await shot('05a-turned');
  await page.getByLabel(back, { exact: true }).filter({ visible: true }).last().click();
  await seen(`${n} de ${total}`).waitFor(); await seen('Honchkrow').waitFor();
  // "Back" returns to the list, not to the cards passed on the way.
  await page.getByLabel('Voltar').filter({ visible: true }).last().click();
  await page.getByText('Cotação', { exact: true }).waitFor({ state: 'detached' });
});
await step('04d-collection-view', async () => {
  // A list, then four in a row, then the three it starts with; the choice outlives the screen.
  await cardsAs('Ver em lista'); await page.getByLabel('Atalhos de Ultra Ball').filter({ visible: true }).waitFor(); await shot('04d-list');
  await page.getByLabel('Atalhos de Ultra Ball').filter({ visible: true }).click(); await seen('Abrir a carta').waitFor(); await tapSeen('Fechar'); await page.getByText('Abrir a carta').waitFor({ state: 'detached' }); await page.waitForTimeout(400);
  await cardsAs('4 cartas por linha'); await shot('04d-four');
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await tap('Coleção');
  const five = await seen('Ultra Ball').boundingBox(); if (five.width > 80) throw new Error('five in a row should be kept');
  await cardsAs('3 cartas por linha');
  // A filter shows under the search, and one tap clears them all.
  await page.getByLabel('Ordenar e filtrar').filter({ visible: true }).click(); await page.getByLabel('Pokémon ex', { exact: true }).filter({ visible: true }).click(); await tapSeen('Ver 0 cartas');
  await page.getByLabel('Remover o filtro ex').filter({ visible: true }).waitFor(); await shot('04d-filter');
  await page.getByLabel('Limpar os filtros').filter({ visible: true }).click(); await seen('Ultra Ball').waitFor();
});
await step('05-card', async () => { await tap('Honchkrow'); await page.getByText('Cotação', { exact: true }).waitFor(); await page.getByText('≈ R$ 13,75', { exact: false }).first().waitFor(); });
await step('05b-liga-quote', async () => {
  // The card had no quote, so the app read the page of Liga Pokémon on its own: the lowest offer in
  // near mint, which is the condition asked for when no copy is offered, and what the other conditions cost.
  await seen('Menor preço NM na Liga Pokémon · hoje às', false).waitFor(); await seen('R$ 2,40').first().waitFor();
  await seen('SP R$ 1,90').waitFor(); await seen('Idioma não conferido', false).waitFor(); await shot('05b-liga-auto');
  // Another condition is priced from what the page had; one without offers gets the lowest price of all.
  await page.getByLabel('Cotar no estado SP').filter({ visible: true }).click();
  await seen('Menor preço SP na Liga Pokémon · hoje às', false).waitFor(); await seen('R$ 1,90').first().waitFor(); await seen('NM R$ 2,40').waitFor();
  // One without offers gets the lowest offer of a better condition.
  await page.getByLabel('Cotar no estado HP').filter({ visible: true }).click();
  await seen('Sem anúncio HP na Liga · menor preço SP, estado melhor · hoje às', false).waitFor(); await shot('05b-liga-no-offer');
  await page.getByLabel('Cotar no estado NM').filter({ visible: true }).click();
  await seen('Menor preço NM na Liga Pokémon · hoje às', false).waitFor();
  // Another price is picked on the page itself, where the prices in it turn into buttons.
  await tapSeen('Escolher outro preço na página da Liga'); await seen('Cotar na Liga').waitFor();
  await seen('?view=cards/card&card=Honchkrow%20(068%2F217)&num=068', false).waitFor();
  await seen('Menor R$ 1,90').waitFor(); await seen('Maior R$ 9,90').waitFor(); await seen('Copiar o texto da página').waitFor(); await shot('05b-liga-page');
  // The buttons go from the cheapest to the dearest, each offer with its condition.
  const chips = await page.getByText(/R\$\s[\d.,]+$/).filter({ visible: true }).allInnerTexts();
  const values = chips.map((t) => parseFloat(t.replace(/.*R\$\s*/, '').replace('.', '').replace(',', '.')));
  if (values.length !== 6 || values.some((v, i) => i && v < values[i - 1])) throw new Error('prices not sorted: ' + chips.join(' | '));
  await tapSeen('NM R$ 3,80');
  await seen('Liga Pokémon · preço NM que você escolheu · hoje às', false).waitFor(); await seen('R$ 3,80').first().waitFor();
  // Typing a price by hand replaces it.
  await tapSeen('Escolher outro preço na página da Liga'); await seen('Cotar na Liga').waitFor();
  await page.getByLabel('Preço na Liga').filter({ visible: true }).fill('4,5'); await tapSeen('Salvar');
  await seen('R$ 4,50').first().waitFor();
  // The button that is always there reads the page again.
  await tapSeen('Atualizar cotação');
  await seen('Menor preço NM na Liga Pokémon · hoje às', false).waitFor(); await seen('R$ 2,40').first().waitFor();
  // A price kept on another page of the store (reached from the search by name) keeps the address of that page.
  await page.evaluate(() => { globalThis.__PAGE_URL_FOR__ = (uri) => (uri.includes('cards/search') && uri.includes('Honchkrow') ? 'https://www.ligapokemon.com.br/?view=cards/card&card=Honchkrow%20(068%2F217)&ed=DRI&num=068' : undefined); });
  await tapSeen('Escolher outro preço na página da Liga'); await seen('Cotar na Liga').waitFor();
  await tapSeen('Não achou? Buscar só pelo nome'); await seen('?view=cards/search&card=Honchkrow', false).waitFor(); await page.waitForTimeout(150);
  await page.getByLabel('Preço na Liga').filter({ visible: true }).fill('7'); await tapSeen('Salvar');
  await seen('Link da página gravado', false).waitFor(); await seen('R$ 7,00').first().waitFor();
  await seen('A cotação desta carta é lida na página da Liga que você gravou.').waitFor(); await shot('05c-liga-kept-page');
  // The page kept is the one that opens from then on, and the one the price is read from.
  await tapSeen('Escolher outro preço na página da Liga'); await seen('Cotar na Liga').waitFor();
  await seen('&ed=DRI&num=068', false).waitFor(); await seen('Esquecer o link gravado').waitFor(); await shot('05c-liga-kept-open');
  // Forgetting it brings back the page built from the name and the numbering.
  await tapSeen('Esquecer o link gravado'); await seen('?view=cards/card&card=Honchkrow%20(068%2F217)&num=068', false).waitFor();
  if (await seen('Esquecer o link gravado').count()) throw new Error('kept page still offered');
  await page.evaluate(() => { delete globalThis.__PAGE_URL_FOR__; });
  await page.getByLabel('Voltar').filter({ visible: true }).last().click();
  await tapSeen('Atualizar cotação'); await seen('Menor preço NM na Liga Pokémon · hoje às', false).waitFor();
});
await step('05c-share-card', async () => {
  // The card is shared from its page: the picture comes with what the card is to the person, and the other kinds are a tap away.
  await page.getByLabel('Compartilhar esta carta').filter({ visible: true }).last().click();
  await seen('TENHO').waitFor(); await seen('Tenho esta carta').first().waitFor(); await seen('Compartilhar só a foto da carta').waitFor();
  await shot('05c-share-have');
  await tapSeen('Lista de desejos'); await seen('PROCURO').waitFor(); await seen('Procuro esta carta').first().waitFor();
  await tapSeen('Vendendo'); await seen('VENDO').waitFor(); await shot('05c-share-sell');
  await page.getByLabel('Voltar').filter({ visible: true }).last().click();
  await page.getByText('Cotação', { exact: true }).filter({ visible: true }).last().waitFor();
});
await step('06-card-list', async () => { await page.getByText('Dark', { exact: true }).last().click(); await page.getByText('Favoritos', { exact: true }).last().click(); });
await step('06b-offer', async () => {
  // After the stepper of "Tenho" comes the trade/sale stepper of the first language.
  await page.getByLabel('Aumentar').nth(1).click();
  await page.getByText('NM', { exact: true }).first().click();
  // The quote kept from Liga fills the empty price of the copy just offered, and the field shows it.
  await seen('Preço da carta preenchido com a cotação: R$ 2,40').waitFor();
  const auto = await page.getByPlaceholder('0,00').inputValue();
  if (auto !== '2,40') throw new Error('price field after offering a quoted card: "' + auto + '"');
  // A price cleared by hand stays cleared, with the quote one tap away.
  await page.getByPlaceholder('0,00').fill('');
  await seen('Usar a cotação: R$ 2,40').click();
  await page.waitForTimeout(300);
  const filled = await page.getByPlaceholder('0,00').inputValue();
  if (filled !== '2,40') throw new Error('price field after "Usar a cotação": "' + filled + '"');
  await page.getByPlaceholder('0,00').fill('12,50');
  await page.getByText('Estado: NM, praticamente nova').waitFor();
  await page.getByText('Foil', { exact: true }).last().click();
});
await step('06b2-language-menu', async () => {
  await tap('+ Outro idioma'); await seen('Adicionar cópia em outro idioma').waitFor(); await tapSeen('Inglês (EN)');
  await seen('EN').waitFor();
});
await step('06c-sell-share', async () => {
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Vender cartas');
  await page.getByText('VENDO').waitFor();
  const msg = await page.locator('textarea').last().inputValue();
  if (!/Honchkrow \(DLR 068\) · Delta Reign\n\s+(Comum · )?Foil · PT · NM · R\$\s12,50/.test(msg) || !/Total: R\$\s12,50/.test(msg) || !/Estado: NM = praticamente nova/.test(msg)) throw new Error('sale message: ' + msg);
  await tap('Para troca');
  const msg2 = await page.locator('textarea').last().inputValue();
  if (!/Foil · PT · NM · R\$\s12,50/.test(msg2) || /Total/.test(msg2)) throw new Error('trade message: ' + msg2);
});
await step('06c2-share-fields', async () => {
  // The person picks what goes with each card: the price leaves the image and the text, and comes back.
  await seen('O que vai de cada carta').waitFor();
  const priced = () => page.getByText(/^R\$\s/).filter({ visible: true }).count();
  const message = () => page.locator('textarea').last().inputValue();
  if (!(await priced()) || !(await message()).includes('R$')) throw new Error('a priced card was expected: ' + (await message()));
  await tapSeen('Preço'); await page.waitForTimeout(400);
  if (await priced()) throw new Error('the price stayed in the image');
  if ((await message()).includes('R$') || !/Foil · PT · NM/.test(await message())) throw new Error('text without the price: ' + (await message()));
  await tapSeen('Código'); await tapSeen('Estado'); await page.waitForTimeout(400);
  if (/\(DLR 068\)|NM/.test(await message()) || !/Foil · PT/.test(await message())) throw new Error('text without code and condition: ' + (await message()));
  await shot('06c2-share-bare');
  await tapSeen('Preço'); await tapSeen('Código'); await tapSeen('Estado'); await page.waitForTimeout(400);
  if (!(await priced()) || !/Honchkrow \(DLR 068\)/.test(await message()) || !/Foil · PT · NM · R\$\s12,50/.test(await message())) throw new Error('what was left out did not come back: ' + (await message()));
});
await step('06d-share-options', async () => {
  await tap('Simples');
  const simple = await page.locator('textarea').last().inputValue();
  if (!/• 1x Honchkrow \(DLR 068\) · R\$\s12,50/.test(simple) || /Estado:|Delta Reign/.test(simple)) throw new Error('simple message: ' + simple);
  await tap('Sem texto');
  await page.getByText('Vai só a imagem.').waitFor();
  if (await page.locator('textarea').count()) throw new Error('text box still shown without text');
  if (await page.getByText('Copiar texto').count()) throw new Error('copy button shown without text');
  await tap('Personalizado');
  await page.locator('textarea').last().fill('Oi! {simples}');
  await tap('Imagem clara');
  await page.waitForTimeout(300);
  // The choice is remembered for the next share.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Vender cartas'); await page.getByText('VENDO').waitFor();
  await tap('Para troca');
  const kept = await page.locator('textarea').last().inputValue();
  if (kept !== 'Oi! {simples}') throw new Error('custom text not kept: ' + kept);
});
await step('06e-share-reset', async () => { await tap('Completo'); await tap('Imagem escura'); await page.locator('textarea').last().waitFor(); });
await step('07-binder', async () => { await page.goBack(); await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await tap('Dark'); await page.getByText('Página 1 de 1').waitFor({ timeout: 8000 }); });
await step('08-deck-import', async () => {
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByRole('tab', { name: 'Decks' }).click(); await seen('formato Standard', false).waitFor(); await tapSeen('Importar lista'); await tap('Exemplo'); await tap('Procurar cartas');
  await page.getByText('encontradas', { exact: false }).waitFor({ timeout: 10000 });
  await tap('Criar deck');
  await page.getByText('Adicionar cartas').waitFor();
});
await step('09-explore', async () => { await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await tap('Buscar'); await seen('DLR · 2026 · 250 cartas').waitFor(); await tapSeen('Delta Reign'); await page.getByText('Hydreigon').first().waitFor(); });
await step('09b-search-focus', async () => {
  // The search field must keep focus when the list under it switches between sets and results.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await tap('Buscar');
  const input = page.getByPlaceholder('Carta, expansão ou código');
  await input.click();
  await page.keyboard.type('h');
  await page.getByText('Faltando', { exact: true }).waitFor();
  const focused = () => page.evaluate(() => document.activeElement?.tagName === 'INPUT');
  if (!(await focused())) throw new Error('search field lost focus after the first letter');
  await page.keyboard.type('on');
  await page.getByText('Honchkrow').first().waitFor();
  await page.keyboard.press('Backspace'); await page.keyboard.press('Backspace'); await page.keyboard.press('Backspace');
  await page.getByText('Expansões').waitFor();
  if (!(await focused())) throw new Error('search field lost focus after clearing');
  // Back arrow and clear button bring the list of sets back.
  await tapSeen('Delta Reign'); await page.getByText('Hydreigon').first().waitFor();
  await page.getByLabel('Voltar').filter({ visible: true }).last().click(); await page.getByText('Expansões').waitFor();
  await input.fill('abs'); await page.getByText('Absol').first().waitFor();
  await page.getByLabel('Limpar').first().click(); await page.getByText('Expansões').waitFor();
  // Asian database: sets come from another endpoint.
  await tap('Japonês'); await page.getByText('Set JA').waitFor();
  // The way back is always in sight, under the name of the language of the screen.
  await tapSeen('Português · internacional'); await seen('Delta Reign').waitFor();
});
await step('09c-quick-mark', async () => {
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Buscar'); await seen('DLR · 2026 · 250 cartas').waitFor(); await tapSeen('Delta Reign'); await page.getByText('Deino').first().waitFor();
  await tap('Marcar rápido');
  await page.getByText('Toque soma 1 na coleção. Segure para os atalhos.').waitFor();
  await tapSeen('Deino'); await tapSeen('Deino');
  await page.getByLabel('Coleção 2', { exact: true }).filter({ visible: true }).first().waitFor();
  await tap('✓ Marcando rápido');
});
await step('09d-classic-collection', async () => {
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Buscar'); await seen('30th Celebration: Classic Collection').waitFor(); await tapSeen('30th Celebration: Classic Collection');
  // Shown with the 30C numbers the cards are sold under, not the ones of the original prints.
  for (const code of ['30C CC2', '30C CC9', '30C CC16', '30C CC17']) await seen(code, false).waitFor();
  await page.getByPlaceholder('Carta, expansão ou código').filter({ visible: true }).fill('30C CC9');
  // The count alone is not enough: the trade binder on the home screen, kept under this one, also says "1 carta".
  await seen('Buscando…').waitFor({ state: 'hidden' }).catch(() => undefined);
  await page.waitForTimeout(800);
  await seen('Dark Tyranitar').waitFor();
  if (await page.getByText('Charizard', { exact: true }).filter({ visible: true }).count()) throw new Error('the code search should find one card');
});
await step('09e-chinese-card', async () => {
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Buscar'); await seen('Delta Reign').waitFor();
  const input = page.getByPlaceholder('Carta, expansão ou código').filter({ visible: true });
  const hold = async (loc) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(600); await page.mouse.up(); };
  const back = () => page.getByLabel('Voltar').filter({ visible: true }).last().click();
  // The numbering printed on a Chinese card is looked up in every database: the Japanese and the
  // traditional Chinese ones have the same card, which comes once and is marked as Chinese from this tab.
  await tapSeen('Chinês simplificado'); await seen('Set JA').waitFor();
  await input.fill('121/103');
  await seen('Cartas com essa numeração em todas as bases.', false).waitFor(); await seen('メタモン').waitFor();
  await seen('Japonesa e chinesa').waitFor(); await seen('1 carta').waitFor();
  await shot('09e-japanese-print');
  await seen('メタモン').click(); await seen('As cópias novas entram em ZH.').waitFor();
  await page.getByLabel('Aumentar Coleção', { exact: true }).filter({ visible: true }).first().click(); await seen('1 na coleção').waitFor();
  await back(); await seen('Chinês simplificado').waitFor();
  // A name the Chinese database does not know: the international prints come up on their own, kept as Chinese.
  await input.fill('Absol');
  await seen('Estas são as versões internacionais: a que você marcar entra como ZH.', false).waitFor(); await seen('Absol').waitFor();
  await shot('09e-not-in-database'); await page.waitForTimeout(400);
  await hold(seen('Absol'));
  await seen('Novas cópias entram em ZH').waitFor(); await shot('09e-mark-as-chinese');
  await page.getByLabel('Aumentar na coleção', { exact: true }).filter({ visible: true }).last().click(); await tapSeen('Fechar');
  await page.getByText('Abrir a carta').waitFor({ state: 'detached' }); await page.waitForTimeout(400);
  // A numbering nobody knows: it is kept and goes with the card found by name.
  await input.fill('019/208');
  await seen('Não achei a 019/208').waitFor(); await shot('09e-numbering-missed');
  await tapSeen('Digitar o nome da carta');
  await seen('Numeração 019/208  ✕').waitFor(); await seen('Agora digite o nome da carta, em português ou inglês.').waitFor();
  await input.fill('Absol'); await seen('Absol').waitFor(); await page.waitForTimeout(400);
  await seen('Absol').click(); await seen('As cópias novas entram em ZH.').waitFor();
  await seen('Na Liga: Absol (019/208)').waitFor();
  const kept = await page.getByLabel('Numeração da sua impressão').filter({ visible: true }).inputValue();
  if (kept !== '019/208') throw new Error('numbering not kept: ' + kept);
  await shot('09e-chinese-print');
  // One numbering is of one copy: it went with the card picked by name, and the next card opened does not get it.
  await back(); await page.getByText('Numeração 019/208  ✕').waitFor({ state: 'detached' });
  const others = page.getByText('Absol', { exact: true }).filter({ visible: true });
  if ((await others.count()) < 2) throw new Error('two cards named Absol were expected: ' + (await others.count()));
  await others.first().click(); await seen('Cotação').waitFor(); await page.waitForTimeout(500);
  if (await page.getByText('Na Liga: Absol (019/208)').filter({ visible: true }).count()) throw new Error('the numbering of one card went to the next one opened');
  await back();
  // A numbering of a simplified Chinese set, which no card database has: the set list of the wiki
  // says which card it is, and the international print of the same rarity stands for it.
  await input.fill('018/208');
  await seen('A base não tem a figura de Absol (Terastal Gathering)', false).waitFor(); await seen('Absol').waitFor();
  await seen('Chinesa · Terastal Gathering').waitFor(); await seen('1 carta').waitFor();
  await seen('Numeração 018/208  ✕').waitFor(); await shot('09e-chinese-numbering');
  // The same from the international tab: the card still goes in as Chinese, with its numbering.
  await page.getByLabel('Escolher a base de cartas').filter({ visible: true }).last().click(); await page.waitForTimeout(400); await tapSeen('Português · internacional'); await page.waitForTimeout(400); await seen('Delta Reign').waitFor();
  await input.fill('018/208');
  await seen('Chinesa · Terastal Gathering').waitFor(); await seen('Numeração 018/208  ✕').waitFor();
  await shot('09e-chinese-from-international'); await page.waitForTimeout(400);
  await seen('Absol').click(); await seen('As cópias novas entram em ZH.').waitFor();
  await seen('Na Liga: Absol (018/208)').waitFor();
  await back(); await seen('Numeração 018/208  ✕').waitFor();
  // The code printed on a Chinese card, with or without its last letter or the total of the set.
  for (const typed of ['csv4 125', 'CSV4C 125/129']) {
    await input.fill(''); await seen('Delta Reign').waitFor(); await input.fill(typed);
    await seen('Chinesa · Bonus Round').waitFor(); await seen('Numeração 125/129  ✕').waitFor();
  }
  await shot('09e-chinese-code');
  await seen('Absol').click(); await seen('As cópias novas entram em ZH.').waitFor();
  await seen('Na Liga: Absol (125/129)').waitFor(); await back(); await seen('Numeração 125/129  ✕').waitFor();
  // A number the set list does not have: Liga Pokémon is asked by the whole numbering.
  await input.fill('csv4 126'); await seen('Não achei a 126/129').waitFor();
  // A numbering two databases have for different cards: both come, each saying where it is from.
  await input.fill('068/217');
  await seen('2 cartas').waitFor(); await seen('Internacional').waitFor(); await seen('Japonesa').waitFor();
  await shot('09e-every-database');
  await tapSeen('A minha é chinesa: marcar como ZH'); await seen('Marcando como ZH  ✕').waitFor();
  await tapSeen('Marcando como ZH  ✕'); await page.getByText('Marcando como ZH  ✕').waitFor({ state: 'detached' });
  // A numbering only the international database has: one card for all its languages, with nothing to tell apart.
  await input.fill('069/132');
  await seen('Só a base internacional tem essa numeração.', false).waitFor(); await seen('1 carta').waitFor();
  if (await page.getByText('Internacional', { exact: true }).filter({ visible: true }).count()) throw new Error('one database: no line under the card');
  // And a numbering nobody has, from this tab: Liga Pokémon is asked, and here it has no answer.
  await input.fill('019/208'); await seen('Não achei a 019/208').waitFor();
  await seen('Perguntando à Liga Pokémon de qual carta ela é', false).waitFor();
  // A numbering only the store knows: the international cards of the name it gives stand for the print,
  // which goes in as Chinese with the numbering, whatever the tab.
  await input.fill('123/124');
  await seen('Na Liga Pokémon, essa numeração é de Zorua.', false).waitFor(); await seen('2 cartas').waitFor();
  await seen('Liga · Zorua').first().waitFor(); await seen('Numeração 123/124  ✕').waitFor(); await seen('Marcando como ZH  ✕').waitFor();
  await shot('09e-asked-liga'); await page.waitForTimeout(400);
  await seen('Zorua').first().click(); await seen('As cópias novas entram em ZH.').waitFor();
  await seen('Na Liga: Zorua (123/124)').waitFor();
  await back(); await seen('Numeração 123/124  ✕').waitFor();
  // The same numbering search works in the international database, with the name before it.
  await input.fill('Honchkrow (068/217)');
  await seen('1 carta').waitFor(); await seen('Honchkrow').waitFor();
});
await step('09g-card-place', async () => {
  // The card page says where the card sits: its expansion, the cards beside it and its other prints.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Buscar'); await seen('Delta Reign').waitFor();
  const input = page.getByPlaceholder('Carta, expansão ou código').filter({ visible: true });
  await input.fill('DLR 68'); await seen('Honchkrow').waitFor(); await page.waitForTimeout(400);
  await seen('Honchkrow').click();
  const label = (t) => page.getByLabel(t).filter({ visible: true }).last();
  await label('Abrir a expansão Delta Reign').waitFor(); await seen('Carta 9 de 14 · toque para abrir a expansão').waitFor();
  // The same card in another expansion is one tap away, and the way back too.
  await seen('Esta carta também saiu assim.', false).waitFor(); await shot('09g-place');
  await label('Ir para MEG 068').click(); await label('Abrir a expansão Megaevolução').waitFor();
  await label('Ir para DLR 068').click(); await label('Abrir a expansão Delta Reign').waitFor();
  // The next card of the expansion, which also came in a Prize Pack, and back.
  await label('Próxima carta da expansão').click(); await seen('Carta 10 de 14 · toque para abrir a expansão').waitFor();
  await shot('09g-next-in-set');
  // The Prize Pack print of it is a card of its own, with its own count; the one without the stamp is a tap away.
  await page.getByLabel('Ir para Prize Pack 9', { exact: true }).filter({ visible: true }).last().click(); await seen('Selo Prize Pack Series Nine').waitFor();
  // Its price is read on the page of its own edition at the store.
  await seen('Menor preço NM na Liga Pokémon · hoje às', false).waitFor(); await seen('R$ 5,10').first().waitFor();
  const owned = page.getByLabel('Aumentar Coleção', { exact: true }).filter({ visible: true }).first();
  await owned.click(); await seen('1 na coleção').first().waitFor(); await shot('09g-prize-pack');
  await page.getByLabel('Diminuir Coleção', { exact: true }).filter({ visible: true }).first().click();
  await seen('0 na coleção').first().waitFor();
  // The same series has it in foil too, as a print apart.
  await label('Ir para Prize Pack 9 · Foil').click(); await seen('Selo Prize Pack Series Nine · Foil').waitFor(); await seen('≈ R$ 12,00').first().waitFor({ timeout: 12000 }); await shot('09g-prize-pack-foil');
  await label('Ir para DLR 069 sem selo').click(); await page.getByText('Selo Prize Pack Series Nine · Foil').waitFor({ state: 'detached' });
  await seen('OUTRAS VERSÕES').scrollIntoViewIfNeeded(); await label('Abrir a versão Prize Pack 9 · Foil').waitFor(); await shot('09g-versions');
  await seen('Carta 10 de 14 · toque para abrir a expansão').waitFor();
  await label('Carta anterior da expansão').click(); await seen('Carta 9 de 14 · toque para abrir a expansão').waitFor();
  // And the expansion itself.
  await label('Abrir a expansão Delta Reign').click();
  await seen('Marcar rápido').waitFor(); await seen('Hydreigon').waitFor(); await shot('09g-expansion');
});
await step('09f-portuguese', async () => {
  // Cards and sets show in the language of the screen (Portuguese by default), over the English data.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Buscar'); await seen('Megaevolução').waitFor();
  const input = page.getByPlaceholder('Carta, expansão ou código').filter({ visible: true });
  // A name typed in Portuguese finds the card; the tile shows the Portuguese name.
  await input.fill('ordens do');
  await seen('Ordens do Chefe').first().waitFor(); await shot('09f-search-portuguese');
  await seen('Ordens do Chefe').first().click();
  await seen('Corte Noturno').waitFor(); await seen('Troque este Pokémon por 1 dos seus Pokémon no Banco.').waitFor();
  await seen('Básico', false).waitFor(); await shot('09f-card-portuguese');
  // English is one tap away in the settings, and the English name comes back.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByLabel('Ajustes').click(); await seen('Cartas mostradas em').waitFor();
  await tapSeen('Inglês');
  await page.getByLabel('Voltar').filter({ visible: true }).last().click();
  await tap('Buscar'); await seen('Mega Evolution').waitFor();
  await page.getByPlaceholder('Carta, expansão ou código').filter({ visible: true }).fill('boss');
  await seen("Boss's Orders").first().waitFor();
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByLabel('Ajustes').click(); await tapSeen('Português');
});
await step('10-master', async () => {
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Novo fichário'); await tap('Master set'); await tapSeen('Delta Reign'); await tap('Criar fichário');
  await page.getByText('Página 1 de 2').waitFor({ timeout: 8000 });
});
await step('10b-deck', async () => {
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await tap('Deck importado'); await page.getByText('Adicionar cartas').waitFor();
  // The deck opens with the figures of its cards, one tab per kind of card.
  await page.getByLabel('Honchkrow no deck').filter({ visible: true }).first().waitFor();
  await seen('Todas · ', false).waitFor(); await seen('Pokémon · ', false).waitFor();
  await shot('10b0-deck-grid');
  // A tap on a card opens what can be done to it in this deck, not the page of the card.
  await page.getByLabel('Honchkrow no deck').filter({ visible: true }).first().click();
  await seen('Cópias no deck').waitFor(); await seen('Ver a carta').waitFor(); await seen('Remover do deck', false).waitFor();
  await shot('10b0-deck-sheet');
  await tapSeen('Fechar');
  await page.getByText('Cópias no deck').waitFor({ state: 'detached' });
  // The steps below use the list, which keeps the buttons of each card in sight.
  await cardsAs('Ver em lista');
});
await step('10b1-deck-colors', async () => {
  await page.getByLabel('Personalizar capa').filter({ visible: true }).click();
  await page.getByText('COR DO SHIELD').waitFor();
  if (await page.getByPlaceholder('Ex.: Dragon Shield Matte Blue').count()) throw new Error('the deck still asks for a sleeve name');
  await page.getByLabel('Cor #D4283C').first().click();
  await page.getByLabel('Cor #F2B705').nth(1).click();
  // The button that closes the panel, not the "Pronto" state of the deck under it.
  await tapSeen('Pronto');
  await page.getByText('COR DO SHIELD').waitFor({ state: 'detached' });
  await page.waitForTimeout(500);
});
await step('10b2-deck-menu', async () => {
  await page.getByLabel('Mais opções').click();
  await page.getByText('Excluir deck').waitFor();
  // A tap outside closes the menu without choosing anything.
  await page.getByLabel('Fechar').click({ position: { x: 20, y: 20 } });
  await page.getByText('Excluir deck').waitFor({ state: 'detached' });
  await page.getByLabel('Mais opções').click();
  await tap('Excluir deck');
  await page.getByText('Excluir este deck?').waitFor();
  await page.waitForTimeout(600); await page.screenshot({ path: '/tmp/smoke/10b3-confirm.png' });
  await tap('Cancelar');
  await page.getByText('Excluir este deck?').waitFor({ state: 'detached' });
  await page.getByLabel('Mais opções').click();
  await page.getByText('Duplicar').waitFor();
});
await step('10b4-menu-closed', async () => { await tap('Cancelar'); await page.getByText('Duplicar').waitFor({ state: 'detached' }); });
await step('10b5-deck-mark', async () => {
  const vis = (label) => page.getByLabel(label).filter({ visible: true });
  // One more Absol than owned: the deck now misses a copy.
  // The Honchkrow offered for trade earlier is not counted for the deck.
  await page.getByText('1 cópia que este deck usa está marcada para troca ou venda', { exact: false }).waitFor();
  await page.getByText('1 para troca ou venda', { exact: true }).waitFor();
  await vis('Aumentar').nth(1).click();
  await page.getByText('falta 1 · marcar').last().click();
  await page.getByText('Falta 1 cópia para o deck. Entra na coleção como PT.').waitFor();
  await tap('Adicionar à coleção');
  await page.waitForTimeout(300);
  if ((await page.getByText('falta 1 · marcar').count()) !== 1) throw new Error('Absol should be owned now, Honchkrow still short');
  await vis('Aumentar').nth(1).click();
  await tap('Adicionar faltantes à coleção');
  await page.getByText('Adicionar as faltantes à coleção?').waitFor();
  await tap('Marcar');
  await page.getByText('Adicionar faltantes à coleção').waitFor({ state: 'detached' });
});
await step('10b6-proxy', async () => {
  await send('Proxy do deck');
  await page.getByText('13 cartas · 2 folhas A4').waitFor();
  await tap('PT'); await tap('Preto e branco'); await tap('2 mm');
  await page.getByLabel('Honchkrow na folha').first().click();
  await page.getByText('DLR 068 · 4 cópias na folha').waitFor();
  await tap('Remover esta cópia');
  await page.getByText('12 cartas · 2 folhas A4').waitFor();
  await tap('Adicionar');
  await page.getByPlaceholder('Nome ou código (ex.: Ultra Ball, MEG 131)').fill('Umbreon');
  await page.getByLabel('Umbreon DLR 063').click();
  await page.getByText('13 cartas · 2 folhas A4').waitFor();
  await page.getByLabel('Fechar busca').click();
  await page.getByLabel('Umbreon na folha').first().click();
  await tap('Trocar a arte');
  await page.getByText('Outras versões de Umbreon. Toque na que quer imprimir.').waitFor();
  await page.waitForTimeout(700); await page.screenshot({ path: '/tmp/smoke/10b7-art.png' });
  await page.getByLabel('Umbreon MEG 063').click();
  await page.getByLabel('Umbreon MEG 063').waitFor({ state: 'detached' });
  await page.waitForTimeout(700);
  await page.getByText('Folha 1 de 2').scrollIntoViewIfNeeded();
  // The sheet on screen has the three columns of the PDF: the first three cards share a row.
  const boxes = await page.getByLabel(/ na folha$/).evaluateAll((els) => els.slice(0, 4).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]; }));
  if (!(boxes[0][1] === boxes[1][1] && boxes[1][1] === boxes[2][1] && boxes[0][0] < boxes[1][0] && boxes[1][0] < boxes[2][0] && boxes[3][1] > boxes[0][1])) throw new Error('the preview should have three columns: ' + JSON.stringify(boxes));
});
await step('10b8-shared-cards', async () => {
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Deck importado'); await page.getByText('Adicionar cartas').waitFor();
  // A deck starts in testing. Ready, its list is locked: nothing to add, change or take out.
  await seen('Em teste: pode mexer à vontade', false).waitFor();
  await tapSeen('Pronto');
  await seen('Deck pronto: as cartas daqui contam como em uso', false).waitFor();
  if (await page.getByText('Adicionar cartas', { exact: true }).filter({ visible: true }).count()) throw new Error('a ready deck still offers to add cards');
  await page.getByLabel('Honchkrow no deck').filter({ visible: true }).first().click();
  await seen('Deck pronto: para trocar ou remover esta carta', false).waitFor();
  if (await page.getByText('Remover do deck', { exact: false }).filter({ visible: true }).count()) throw new Error('a ready deck still lets a card be taken out');
  await shot('10b8-ready-sheet');
  await page.mouse.click(215, 60);
  await page.getByText('Cópias no deck').waitFor({ state: 'detached' });
  await page.getByLabel('Mais opções').filter({ visible: true }).click();
  if (await page.getByText('Importar lista para este deck').filter({ visible: true }).count()) throw new Error('a ready deck still offers to import a list');
  await tap('Duplicar');
  // The copy is a deck in testing: what the ready deck holds counts as missing here.
  await seen('Deck importado (cópia)').waitFor();
  await page.getByText('em uso em deck pronto (Deck importado)', { exact: false }).waitFor();
  await seen('4 em uso em Deck importado · 1 para troca ou venda').waitFor();
  await page.getByText('Faltam 13', { exact: true }).filter({ visible: true }).first().waitFor();
  await page.screenshot({ path: '/tmp/smoke/10b9-shared.png' });
  // The cards say where they are: copies in the ready deck and copies asked for by the tested one.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await seen('Pronto').waitFor(); await seen('Em teste').waitFor();
  await shot('10b9-home-states');
  await page.getByText('Coleção', { exact: true }).last().click();
  await page.getByText(/^Em uso \d+x$/).filter({ visible: true }).first().waitFor();
  await page.getByText(/^Teste \d+x$/).filter({ visible: true }).first().waitFor();
  await shot('10b9-in-use-marks');
  // Back in testing, the first deck frees its cards and the copy has all it asks for.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Deck importado'); await seen('Deck pronto: as cartas daqui contam como em uso', false).waitFor();
  await tapSeen('Em teste');
  await page.getByText('Adicionar cartas').filter({ visible: true }).first().waitFor();
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Deck importado (cópia)');
  await page.getByText('Todas na coleção').filter({ visible: true }).first().waitFor();
  if (await page.getByText('em uso em deck pronto', { exact: false }).filter({ visible: true }).count()) throw new Error('a deck in testing still holds cards');
});
await step('10b10-shopping-list', async () => {
  // Ready or in testing, the Decks tab adds up what is left to buy for all the decks.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  // The home screen has the same card, with the request and the proxy one tap away.
  await seen('Faltantes de todos os decks').scrollIntoViewIfNeeded();
  await shot('10b10-home-card');
  await tapSeen('Imprimir proxy');
  await seen('12 cartas · 2 folhas A4').waitFor();
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tapSeen('Pedir as cartas');
  await seen('12 cartas · 3 diferentes').waitFor();
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Decks', { exact: true }).last().click();
  await seen('Faltantes de todos os decks').waitFor();
  await seen('Pedir as cartas').waitFor();
  await shot('10b10-decks-tab');
  await tapSeen('Faltantes de todos os decks');
  // Every deck added up, and each owned copy counted once.
  await seen('Faltantes dos decks').waitFor();
  await seen('Decks na soma').waitFor();
  await shot('10b10-needs');
  await seen('2 decks: faltam 12 cópias de 3 cartas.', false).waitFor();
  await seen('DLR 069 · Precisa 10 · 5 na coleção · 1 em outra edição · faltam 4').waitFor();
  // Without the copy, the first deck is covered by the collection.
  await page.getByLabel('Deck importado (cópia) na soma').filter({ visible: true }).click();
  await shot('10b10-needs-one-deck');
  await seen('Você tem tudo que estes decks pedem ao mesmo tempo.', false).waitFor();
  await page.getByLabel('Deck importado (cópia) na soma').filter({ visible: true }).click();
  // The missing cards go to the clipboard in the format of Liga Pokémon, and its page opens.
  await ctx.route('https://www.ligapokemon.com.br/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: 'Liga' }));
  const [liga] = await Promise.all([ctx.waitForEvent('page'), tapSeen('Copiar e abrir a Liga')]);
  if (!liga.url().includes('view=cards/lista')) throw new Error('wrong page of Liga: ' + liga.url());
  await liga.close();
  const bought = (await page.evaluate(() => navigator.clipboard.readText())).split('\n');
  const copies = bought.reduce((a, l) => a + parseInt(l, 10), 0);
  if (bought.length !== 3 || copies !== 12 || !bought.every((l) => /^\d+ .+ \(\d+\/\d+\) \[qualidade=nm\]\[idioma=pten\]$/.test(l))) throw new Error('Liga list of the needs: ' + bought.join(' | '));
  await tapSeen('Pedir faltantes');
  await page.getByText('Faltam para os meus decks').first().waitFor();
  await seen('PROCURO').waitFor();
  await seen('12 cartas · 3 diferentes').waitFor();
});
await step('10c-binder-dark', async () => { await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await tap('Dark'); await page.getByText('Página 1 de 1').waitFor(); });
await step('10d-master-again', async () => { await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await tap('Delta Reign'); await page.getByText('Página 1 de 2').waitFor(); });
await step('11-share', async () => {
  await send('Pedir as que faltam (WhatsApp)'); await page.getByText('Enviar no WhatsApp').waitFor();
  // The same list, in the format of "Compra por Lista" of Liga Pokémon: English name, printed number and the tags.
  await tapSeen('Copiar para a Compra por Lista da Liga'); await seen('Lista copiada. Cole na Compra por Lista da Liga.').waitFor();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  for (const line of ["1 Boss's Orders (065/217) [qualidade=nm][idioma=pten]", '1 Hydreigon (073/217) [qualidade=nm][idioma=pten]']) if (!text.split('\n').includes(line)) throw new Error('Liga list without "' + line + '": ' + text);
});
await step('11b-binder-import', async () => {
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('# Fichário: Pikachu\n# Bolsos: 2x2\n# Página 1\n[x] 1 Inkay DLR 60\n(vago)\n[ ] 1 Sableye DLR 62\n1 Naoexiste XYZ 999\n// row\n[x] 1 Umbreon DLR 63');
  await page.getByText('4 linhas reconhecidas · 4 cartas · 2 na coleção · 1 bolso vago').waitFor();
  // The binder of the file does not exist yet: it is made with the import, without another tap.
  await seen('Novo fichário Pikachu').waitFor();
  await tap('Procurar cartas');
  await page.getByText('3 de 4 encontradas').waitFor({ timeout: 10000 });
  await tap('Criar o fichário');
  // The app's own dialog, which leads straight to the binder.
  await page.getByText('Importação concluída').waitFor();
  await tap('Abrir fichário');
  await page.getByText('Página 1 de 2').waitFor({ timeout: 8000 });
  const blanks = await page.getByText('vago', { exact: true }).filter({ visible: true }).count();
  if (blanks !== 2) throw new Error('blank pockets on page 1: ' + blanks);
});
await step('11c-binder-pages', async () => {
  await page.getByLabel('Próxima página').click(); await seen('Página 2 de 2').waitFor();
  await page.getByLabel('Ir para a página').click(); await tapSeen('Página 1 · Inkay'); await seen('Página 1 de 2').waitFor();
  // Half way through a drag the page stands up on its left edge over the next one.
  // (The drags start below the card name: with a mouse, a drag over text selects it instead.)
  await page.waitForTimeout(400); // the list of pages is still fading out over the binder
  const box = await seen('Inkay').boundingBox();
  const y = box.y + 80;
  await page.mouse.move(box.x + 120, y); await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + 120 - i * 20, y);
  await shot('11c-flip');
  await page.mouse.up(); await seen('Página 2 de 2').waitFor();
  await shot('11c-page2');
  // A short drag back that does not go far enough leaves the page where it was, and opens no card.
  await page.mouse.move(100, y); await page.mouse.down();
  for (let i = 1; i <= 6; i++) { await page.mouse.move(100 + i * 6, y); await page.waitForTimeout(120); }
  await page.mouse.up(); await page.waitForTimeout(500);
  await seen('Página 2 de 2').waitFor();
  await page.getByLabel('Página anterior').click(); await seen('Página 1 de 2').waitFor(); await page.waitForTimeout(500);
});
await step('11d-binder-organize', async () => {
  const blanks = () => page.getByText('vago', { exact: true }).filter({ visible: true }).count();
  await tap('Organizar');
  await seen('Inkay').click(); await seen('Inkay · bolso 1').waitFor();
  await tap('Trocar de lugar'); await seen('Sableye').click(); await seen('Bolsos trocados de lugar').waitFor();
  await page.getByLabel('Bolso vago').filter({ visible: true }).first().click(); await seen('Bolso vago · bolso 2').waitFor();
  await page.getByLabel('Adicionar carta', { exact: true }).click(); await seen('Carta para o bolso').waitFor();
  await page.getByPlaceholder('Carta, expansão ou código').filter({ visible: true }).fill('Zorua');
  await seen('DLR 070', false).waitFor(); await seen('Zorua').click();
  await seen('Página 1 de 2').waitFor();
  if ((await blanks()) !== 1) throw new Error('the card should fill one blank pocket: ' + (await blanks()));
  await shot('11d-organize-bar');
  await seen('Zorua').click(); await seen('Zorua · bolso 2').waitFor();
  await page.getByLabel('Remover', { exact: true }).click(); await tapSeen('Remover e deixar o bolso vago');
  await page.getByText('Zorua', { exact: true }).filter({ visible: true }).first().waitFor({ state: 'detached' });
  if ((await blanks()) !== 2) throw new Error('taking the card out should leave a blank pocket: ' + (await blanks()));
  await page.getByLabel('Concluir').click(); await seen('Organizar').waitFor();
});
await step('11e-blank-pocket', async () => {
  // Outside the organize mode a tap on an empty pocket asks for the card that goes there.
  await page.getByLabel('Bolso vago').filter({ visible: true }).first().click();
  await seen('Carta para o bolso').waitFor();
  await page.getByPlaceholder('Carta, expansão ou código').filter({ visible: true }).fill('Murkrow');
  await seen('DLR 067', false).waitFor(); await seen('Murkrow').click();
  await seen('Página 1 de 2').waitFor(); await seen('Murkrow').waitFor();
});
await step('11f-binder-round-trip', async () => {
  await send('Copiar lista do fichário'); await seen('Lista do fichário copiada').waitFor();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const want = '# Fichário: Pikachu\n# Bolsos: 2x2\n# Cor: #3B5BDB\n\n# Página 1\n[ ] 1 Sableye DLR 62\n[ ] 1 Murkrow MEG 67\n[x] 1 Inkay DLR 60\n(vago)\n\n# Página 2\n[x] 1 Umbreon DLR 63';
  if (text !== want) throw new Error('exported binder: ' + JSON.stringify(text));
  // Edited outside: Murkrow leaves, Umbreon comes first, and the file goes back in.
  const edited = '# Fichário: Pikachu\n# Bolsos: 2x2\n[x] 1 Umbreon DLR 63\n[ ] 1 Sableye DLR 62\n[x] 1 Inkay DLR 60';
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill(edited);
  await seen('O fichário fica igual ao arquivo', false).waitFor();
  await tap('Procurar cartas'); await page.getByText('3 de 3 encontradas').waitFor({ timeout: 10000 });
  await tap('Atualizar o fichário'); await tap('Abrir fichário');
  await seen('Página 1 de 1').waitFor({ timeout: 8000 });
  await seen('3 de 3 cartas', false).waitFor().catch(async () => { await seen('2 de 3 cartas').waitFor(); });
  if (await page.getByText('Murkrow', { exact: true }).filter({ visible: true }).count()) throw new Error('Murkrow should have left the binder');
  if (await page.getByText('vago', { exact: true }).filter({ visible: true }).count()) throw new Error('no blank pocket was in the file');
});
await step('11g-deck-reimport', async () => {
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('# Deck: deck importado\n[x] 4 Inkay DLR 60\n2 Umbreon DLR 63');
  await seen('O deck "Deck importado" já existe', false).waitFor();
  await tap('Procurar cartas'); await page.getByText('2 de 2 encontradas').waitFor({ timeout: 10000 });
  await tap('Atualizar o deck');
  await seen('6 de 60').waitFor(); await seen('Falta 1').waitFor();
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Decks', { exact: true }).last().click();
  await seen('2 decks · formato Standard', false).waitFor();
});
await step('11h-hold-everywhere', async () => {
  const hold = async (loc) => { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(600); await page.mouse.up(); };
  const closed = async () => { await tapSeen('Cancelar'); await page.getByText('Cancelar', { exact: true }).waitFor({ state: 'detached' }); await page.waitForTimeout(400); };
  // A deck in the list.
  await hold(page.getByLabel('Deck importado', { exact: true }).filter({ visible: true }).last());
  await seen('Copiar para o TCG Live').waitFor(); await seen('Excluir deck').waitFor(); await shot('11h-deck-menu'); await closed();
  // A binder on the home screen, then one of its pockets.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await seen('Favoritos').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await hold(seen('Favoritos'));
  await seen('Importar lista para ele').waitFor(); await tapSeen('Abrir'); await seen('Página 1 de 1').waitFor({ timeout: 8000 });
  await hold(seen('Honchkrow'));
  await seen('Trocar a carta deste bolso').waitFor(); await seen('Remover do fichário').waitFor(); await shot('11h-pocket-menu'); await tapSeen('Fechar'); await page.getByText('Abrir a carta').waitFor({ state: 'detached' }); await page.waitForTimeout(400);
  // The counters of the card page: one button adds a copy, the other takes it back.
  await seen('Honchkrow').click(); await page.getByText('Cotação', { exact: true }).waitFor();
  const counter = (name) => page.getByLabel(name, { exact: true }).filter({ visible: true }).first();
  const [want, lessWant] = [counter('Aumentar Desejos'), counter('Diminuir Desejos')];
  await want.click(); await seen('1 na lista de desejos').waitFor();
  await page.waitForTimeout(500); await lessWant.click(); await seen('0 na lista de desejos').waitFor();
  // A copy marked as owned takes one from the wanted two.
  await page.waitForTimeout(500); await want.click(); await seen('1 na lista de desejos').waitFor();
  await page.waitForTimeout(500); await want.click(); await seen('2 na lista de desejos').waitFor();
  const [have, lessHave] = [counter('Aumentar Coleção'), counter('Diminuir Coleção')];
  await page.waitForTimeout(500); await have.click(); await seen(/^\d+ na coleção, 1 na lista de desejos$/).waitFor();
  await page.getByLabel('Desejos: 1').filter({ visible: true }).last().waitFor(); await shot('11i-have-takes-from-want');
  await page.waitForTimeout(500); await lessHave.click(); await lessWant.click(); await seen('0 na lista de desejos').waitFor();
  // An expansion in the search.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Buscar'); await seen('Megaevolução').waitFor(); await page.waitForTimeout(400);
  // The type scenes push the expansions down, so bring it to the middle of the screen.
  await seen('Megaevolução').evaluate((el) => el.scrollIntoView({ block: 'center' })); await page.waitForTimeout(400);
  await hold(seen('Megaevolução'));
  await seen('Criar fichário master set').waitFor(); await tapSeen('Marcar rápido o que está na coleção');
  await seen('✓ Marcando rápido').waitFor();
});
await step('11i-share-in-pages', async () => {
  // A long list is split into several images instead of one very tall image.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Buscar'); await seen('Megaevolução').waitFor(); await page.waitForTimeout(400);
  // The type scenes push the expansions down, so bring it to the middle of the screen.
  await seen('Megaevolução').evaluate((el) => el.scrollIntoView({ block: 'center' })); await page.waitForTimeout(400);
  const b = await seen('Megaevolução').boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(600); await page.mouse.up();
  await tapSeen('Criar fichário master set'); await seen('Página 1 de 2').waitFor({ timeout: 8000 });
  await send('Pedir as que faltam (WhatsApp)'); await page.getByText('Enviar no WhatsApp').waitFor();
  await seen('A lista vai em 2 imagens, enviadas juntas.', false).waitFor();
  await seen('Imagem 1 de 2 · 13 cartas').waitFor(); await tapSeen('Próxima'); await seen('Imagem 2 de 2 · 13 cartas').waitFor();
  await shot('11i-two-images');
  await tapSeen('6'); await seen('A lista vai em 3 imagens, enviadas juntas.', false).waitFor();
  await tapSeen('Uma imagem só'); await seen('A lista vai numa imagem só.', false).waitFor();
  if (await page.getByText('Imagem 1 de', { exact: false }).filter({ visible: true }).count()) throw new Error('one image should not be numbered');
  await tapSeen('9'); await seen(/^Imagem \d de 2/).waitFor();
});
await step('11j-collection-value', async () => {
  // The cards quoted at Liga Pokémon add up on the home screen.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await seen('Valor da coleção na Liga').waitFor();
  await page.getByText(/Pelas suas cotações da Liga: \d+ de \d+ cartas cotadas\./).filter({ visible: true }).last().waitFor(); await seen('Última atualização: hoje às', false).waitFor();
  await seen('≈ R$', false).first().waitFor();
  await shot('11j-value');
});
await step('11k-export-list', async () => {
  // A list of cards leaves the app whole or with the cards picked one by one.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Coleção'); await tapSeen('Enviar');
  await seen(/^Exportar ou compartilhar \d+ cartas$/).waitFor(); await shot('11k-export-menu');
  await tapSeen('Escolher só algumas cartas'); await seen('0 escolhidas').waitFor();
  await seen('Honchkrow').first().click(); await seen('Umbreon').first().click();
  await seen('2 escolhidas').waitFor(); await shot('11k-picking');
  await tapSeen('Enviar'); await seen('Exportar ou compartilhar 2 cartas').waitFor(); await shot('11k-export-ways');
  await tapSeen('Copiar lista simples'); await seen('Lista copiada: 2 cartas').waitFor();
  const picked = (await page.evaluate(() => navigator.clipboard.readText())).split('\n');
  if (picked.length !== 2 || !picked.some((l) => /^\d+ Honchkrow DLR 068$/.test(l)) || !picked.some((l) => /^\d+ Umbreon [A-Z]{3} 063$/.test(l))) throw new Error('picked list: ' + picked.join(' | '));
  await page.getByText('2 escolhidas').waitFor({ state: 'detached' });
  // Everything on the screen, with the language of each copy.
  await tapSeen('Enviar');
  await tapSeen('Copiar lista com idioma, estado e preço');
  const all = await page.evaluate(() => navigator.clipboard.readText());
  if (!/• \d+x Honchkrow \(DLR 068\) · Delta Reign · PT/.test(all) || all.split('\n').length < 5) throw new Error('detailed list: ' + all);
});
await step('12-settings', async () => { await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await page.getByLabel('Ajustes').click(); await page.getByText('Backup').waitFor(); });
await step('13-scan', async () => { await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await tap('Escanear'); await page.getByText('Tirar foto').waitFor(); });
await step('14-home-final', async () => { await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); });
await step('15-decks-tab', async () => { await page.getByText('Decks', { exact: true }).last().click(); await page.getByText('Novo deck').first().waitFor(); });
await step('16-lists', async () => { await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await page.getByLabel('Ver todos: Fichários').first().click(); await page.waitForTimeout(500); });
await step('17-list-edit', async () => { await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await page.getByLabel('Ver todos: Fichários').first().click(); await tapSeen('Novo fichário'); await page.getByText('Criar fichário').waitFor(); });
await step('18-filters', async () => { await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await tap('Coleção'); await page.getByLabel('Ordenar e filtrar').first().click(); await page.waitForTimeout(500); });
await step('19-home-bottom', async () => { await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await page.getByText('Vender cartas').scrollIntoViewIfNeeded(); });
await step('20-stray-note', async () => {
  // A card that has a quote but is not in the collection: what a lost save leaves behind.
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('pokedeck-quotes-v1'));
    raw.state.liga['me01-071'] = { brl: 7.5, at: Date.now() };
    localStorage.setItem('pokedeck-quotes-v1', JSON.stringify(raw));
  });
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  if (await page.getByText('Cartas que podem ter sumido').count()) throw new Error('note shown before it was asked for');
  await page.getByLabel('Ajustes').click(); await page.getByText('Backup').waitFor();
  await seen('Copiar log da cotação').scrollIntoViewIfNeeded(); await shot('20-log-settings');
  await tapSeen('Ver cartas cotadas que não estão na coleção'); await seen('O aviso com essas cartas está no Início.').waitFor();
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await seen('Cartas que podem ter sumido').waitFor(); await seen('cotação ou numeração guardada', false).waitFor(); await shot('20-stray-home');
  await tapSeen('Ver as cartas'); await seen('Zoroark').first().waitFor(); await seen('Megaevolução', false).first().waitFor(); await shot('20-stray-card');
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tapSeen('Dispensar'); await page.getByText('Cartas que podem ter sumido').waitFor({ state: 'detached' });
  // Only the cards of the collection are written to the phone, not every card that passed on the screen.
  const kept = await page.evaluate(() => { const st = JSON.parse(localStorage.getItem('pokedeck-store-v1')).state; return { cards: Object.keys(st.cards).length, states: Object.keys(st.states).length, missing: Object.values(st.owned).filter((o) => !st.cards[o.cardId]).length }; });
  if (kept.missing || kept.cards > kept.states + 5 || !kept.cards) throw new Error('saved cards: ' + JSON.stringify(kept));
});
await step('21-quote-all', async () => {
  // The home screen quotes, one after the other, the owned cards that have no quote.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  const before = await page.getByText(/Pelas suas cotações da Liga: \d+ de \d+ cartas cotadas\./).filter({ visible: true }).last().innerText();
  const [, had, all] = before.match(/: (\d+) de (\d+) /).map(Number);
  if (had >= all) throw new Error('nothing left to quote: ' + before);
  // The store answers with its check: the queue stops and offers the page, for the person to answer it.
  await page.evaluate(() => localStorage.setItem('smoke-block', '1'));
  await page.getByText(/^Cotar as \d+$|^Cotar a que falta$/).filter({ visible: true }).click();
  await seen('Cotar as que faltam').waitFor(); await seen(`Carta 1 de ${all - had}`).waitFor(); await shot('21-quoting');
  // The display is held on while the queue runs, and let go when it stops.
  await page.waitForFunction(() => globalThis.__AWAKE__.held === 1);
  await seen('Pode usar o resto do app, minimizar ou bloquear a tela', false).waitFor();
  await seen('Parei aqui').waitFor({ timeout: 40000 }); await seen('A Liga pediu a verificação', false).waitFor(); await shot('21-check');
  await page.waitForFunction(() => globalThis.__AWAKE__.held === 0);
  await tapSeen('Abrir a página da Liga'); await seen('Cotar na Liga').waitFor(); await seen('Se ela pedir uma verificação', false).count();
  // Answered: back on the queue, it goes on by itself from the same card.
  await page.evaluate(() => localStorage.removeItem('smoke-block'));
  await page.getByLabel('Voltar').filter({ visible: true }).last().click();
  await seen('Terminei').waitFor({ timeout: 25000 }); await seen(/^\d+ cartas? cotadas? agora$/).waitFor(); await shot('21-done');
  // The log tells how each card went, the check of the store among them.
  await tapSeen('Copiar log da cotação'); await seen('Log da cotação copiado. Cole na conversa.').waitFor();
  const log = await page.evaluate(() => navigator.clipboard.readText());
  for (const part of ['Log da cotação, Pokédeck', 'a Liga pediu a verificação', 'Com preço', 'ligapokemon.com.br', ' | fila']) if (!log.includes(part)) throw new Error(`log without "${part}": ${log.slice(0, 600)}`);
  console.log(log.slice(0, 1500).replace(/^/gm, 'LOG '));
  const awake = await page.evaluate(() => globalThis.__AWAKE__);
  if (awake.held !== 0 || awake.asked < 2) throw new Error('display hold: ' + JSON.stringify(awake));
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  const after = await page.getByText(/Pelas suas cotações da Liga: \d+ de \d+ cartas cotadas\./).filter({ visible: true }).last().innerText();
  if (Number(after.match(/: (\d+) de/)[1]) <= had) throw new Error('no new quote: ' + after);
  await shot('21-home');
});
await step('21b-quote-old', async () => {
  // Quotes older than a week are read again, the oldest first; the other lists are a tap away.
  await page.waitForTimeout(1500);
  const aged = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('pokedeck-quotes-v1'));
    const owned = Object.values(JSON.parse(localStorage.getItem('pokedeck-quotes-v1')).state.liga).length;
    for (const q of Object.values(raw.state.liga)) if (q.auto) { q.at = Date.now() - 9 * 86400000; q.brl = 0.5; }
    localStorage.setItem('pokedeck-quotes-v1', JSON.stringify(raw));
    return owned;
  });
  if (!aged) throw new Error('no quote to age');
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText(/^(Cotar as \d+|Cotar a que falta|Atualizar \d+)$/).filter({ visible: true }).click();
  await tapSeen('Preço com mais de 7 dias'); await seen('Atualizar cotações').waitFor(); await seen(/^Carta \d+ de \d+$/).waitFor(); await shot('21b-old');
  await seen('Terminei').waitFor({ timeout: 40000 }); await seen(/^\d+ cartas? cotadas? agora$/).waitFor(); await shot('21b-old-done');
  await tapSeen('Preço com mais de 7 dias'); await seen('Tudo cotado').waitFor();
  await tapSeen('Lista de desejos'); await seen('Cotar a lista de desejos').waitFor();
  await tapSeen('Faltantes dos decks'); await seen('Cotar faltantes dos decks').waitFor(); await shot('21b-decks');
});
await step('21c-quote-alone', async () => {
  // The app quotes by itself a while after it opens, on any screen, with the service that keeps it going.
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('pokedeck-quotes-v1'));
    for (const q of Object.values(raw.state.liga)) if (q.auto) q.at = Date.now() - 9 * 86400000;
    raw.state.autoAt = 0; raw.state.tried = {};
    localStorage.setItem('pokedeck-quotes-v1', JSON.stringify(raw));
    localStorage.setItem('smoke-auto', '1'); localStorage.setItem('smoke-block', '1');
  });
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await seen('Cotação automática').waitFor({ timeout: 15000 }); await shot('21c-told');
  // Closed without an answer: nothing is quoted, and it asks again when the next run is due.
  await page.keyboard.press('Escape'); await seen('Cotação automática').waitFor({ state: 'detached' });
  await page.waitForTimeout(500);
  if (await page.evaluate(() => globalThis.__BEHIND__?.held)) throw new Error('quoted without an answer');
  await page.evaluate(() => { const raw = JSON.parse(localStorage.getItem('pokedeck-quotes-v1')); raw.state.autoAt = 0; localStorage.setItem('pokedeck-quotes-v1', JSON.stringify(raw)); });
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await seen('Cotação automática').waitFor({ timeout: 15000 }); await tapSeen('Pode cotar');
  await page.waitForFunction(() => globalThis.__BEHIND__?.held === true);
  // The store asks for its check: the run stops, lets the service go, and the home screen leads to it.
  await seen('Verificar na Liga').waitFor({ timeout: 45000 }); await shot('21c-check');
  await page.waitForFunction(() => globalThis.__BEHIND__.held === false);
  // Tapping the notice opens the page of the card; past the check, the run goes on by itself.
  await page.evaluate(() => { localStorage.removeItem('smoke-block'); globalThis.__BEHIND__.tap(Object.keys(JSON.parse(localStorage.getItem('pokedeck-quotes-v1')).state.liga)[0]); });
  await seen('Cotar na Liga').waitFor(); await page.waitForFunction(() => globalThis.__BEHIND__.held === true, undefined, { timeout: 15000 });
  await page.getByLabel('Voltar').filter({ visible: true }).last().click();
  await seen(/^Cotando \d+ de \d+$/).waitFor(); await shot('21c-home');
  await seen(/^Cotando \d+ de \d+$/).click(); await seen('Pausar').waitFor(); await shot('21c-run');
  await tapSeen('Pausar'); await page.waitForFunction(() => globalThis.__BEHIND__.held === false);
  await page.evaluate(() => localStorage.removeItem('smoke-auto'));
});
await step('22-series', async () => {
  // The expansions come grouped: a list of series, and each series opens its expansions.
  seriesOn = true;
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('tcgdex:') && k.includes('/series')) localStorage.removeItem(k); });
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Buscar'); await seen('Megaevolução').waitFor(); await seen('Celebrations').waitFor();
  await seen('2 expansões · você tem cartas de', false).waitFor(); await seen('Toque numa série para ver as expansões dela.').waitFor();
  if (await page.getByText(/· 250 cartas$/).filter({ visible: true }).count()) throw new Error('expansions listed beside the series');
  // The series of the newest expansion comes first, whatever the order the database lists them in.
  const rows = await page.getByLabel(/^Abrir a série /).filter({ visible: true }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  // The Prize Packs come after the expansions.
  if (rows[0] !== 'Abrir a série Celebrations' || rows[1] !== 'Abrir a série Megaevolução' || rows[2] !== 'Abrir a série Play! Pokémon Prize Pack' || rows.length !== 3) throw new Error('series order: ' + rows.join(' | '));
  await shot('22-series-list');
  await tapSeen('Megaevolução'); await seen(/· 250 cartas$/).waitFor(); await seen('Toque numa expansão para abrir. Segure para mais opções.').waitFor();
  if (await page.getByText(/· 4 cartas$/).filter({ visible: true }).count()) throw new Error('expansion of another series listed');
  await shot('22-series-sets');
  // Back goes one level at a time: expansion, series, list of series.
  await tapSeen('Delta Reign'); await page.getByText('Hydreigon').first().waitFor();
  await page.getByLabel('Voltar').filter({ visible: true }).last().click(); await seen('Megaevolução').waitFor(); await seen(/· 250 cartas$/).waitFor();
  await page.getByLabel('Voltar').filter({ visible: true }).last().click(); await seen('Celebrations').waitFor(); await seen('Séries').waitFor();
  await tapSeen('Celebrations'); await seen(/· 4 cartas$/).waitFor(); await tapSeen('30th Celebration: Classic Collection'); await seen('Charizard').first().waitFor();
  // An expansion opened from the home screen goes back to the other expansions of its series.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Delta Reign').filter({ visible: true }).last().scrollIntoViewIfNeeded(); await page.getByText('Delta Reign').filter({ visible: true }).last().click();
  await page.getByText('Hydreigon').first().waitFor();
  await page.getByLabel('Voltar').filter({ visible: true }).last().click(); await seen(/· 250 cartas$/).waitFor(); await seen('Megaevolução').waitFor();
});
await step('23-binder-temp', async () => {
  // A pocket is for one card and, until the person has it, another card sits there.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('# Fichário: Reserva\n# Bolsos: 2x2\n1 Zoroark DLR 71 (por enquanto: Inkay DLR 60)\n1 Hydreigon MEG 73');
  await page.getByText('2 linhas reconhecidas · 2 cartas').waitFor();
  await tap('Procurar cartas');
  await page.getByText('2 de 2 encontradas').waitFor({ timeout: 10000 }); await seen('· por enquanto Inkay', false).waitFor(); await shot('23-import');
  await tap('Criar o fichário'); await seen('1 bolso com carta temporária', false).waitFor(); await tap('Abrir fichário');
  await seen('Página 1 de 1').waitFor({ timeout: 8000 });
  const temp = page.getByLabel('Carta temporária no bolso de Zoroark').filter({ visible: true });
  await temp.waitFor(); await seen('TEMPORÁRIA').waitFor(); await seen('1 bolso com temporária').waitFor(); await seen('0 de 2 cartas').waitFor();
  await shot('23-binder-today');
  // The binder as it is meant to be: each pocket shows its own card.
  await tapSeen('Ver as oficiais'); await temp.waitFor({ state: 'detached' }); await seen('Você está vendo a carta oficial de cada bolso.', false).waitFor(); await shot('23-binder-official');
  await tapSeen('Ver as oficiais'); await temp.waitFor();
  // The stand-in goes out with the list and comes back with it.
  await send('Copiar lista do fichário'); await seen('Lista do fichário copiada').waitFor();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  if (!text.split('\n').includes('[ ] 1 Zoroark DLR 71 (por enquanto: Inkay DLR 60)')) throw new Error('exported binder: ' + JSON.stringify(text));
  // Holding the pocket shows the card it is for, with the lines of the stand-in.
  await page.waitForTimeout(400); // the menu is still fading out over the pocket
  const b = await temp.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(600); await page.mouse.up();
  await seen('Ver a temporária: Inkay').waitFor(); await seen('A temporária vira a oficial deste bolso').waitFor(); await shot('23-menu');
  await tapSeen('Remover a carta temporária'); await temp.waitFor({ state: 'detached' });
  if (await page.getByText('1 bolso com temporária').filter({ visible: true }).count()) throw new Error('stand-in still counted');
});

await step('24-binder-again', async () => {
  // A file imported over a binder that already has cards makes the binder equal to the file, and a long
  // list of found cards is cut short and never gets a wash taller than a phone can paint.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  const lines = [...Array(14).keys()].map((i) => `1 Card DLR ${60 + i}`).concat([...Array(13).keys()].map((i) => `1 Card MEG ${60 + i}`));
  lines[0] += ' (por enquanto: Sableye MEG 73)';
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('# Fichário: Reserva\n# Bolsos: 2x2\n' + lines.join('\n'));
  await page.getByText('27 linhas reconhecidas · 27 cartas').waitFor();
  if (await page.getByText('Novo fichário Reserva').count()) throw new Error('the binder of step 23 should be there');
  await tap('Procurar cartas'); await page.getByText('27 de 27 encontradas').waitFor({ timeout: 15000 });
  const rows = () => page.getByText(/^1x /).filter({ visible: true }).count();
  if ((await rows()) !== 12) throw new Error('rows before asking for all: ' + (await rows()));
  await shot('24-import-short');
  await tap('Ver todas as 27 cartas'); await page.waitForTimeout(400);
  if ((await rows()) !== 27) throw new Error('rows after asking for all: ' + (await rows()));
  const tallest = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('svg')].map((x) => x.getBoundingClientRect().height)));
  if (tallest > 900) throw new Error('a wash ' + tallest + ' px tall was painted');
  await tap('Atualizar o fichário'); await seen('27 cartas no fichário, 1 bolso com carta temporária', false).waitFor(); await tap('Abrir fichário');
  await seen('Página 1 de 7').waitFor({ timeout: 8000 }); await seen(/ de 27 cartas$/).waitFor();
});
await step('25-deck-swap', async () => {
  const importList = async (text, done) => {
    await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
    await page.getByText('Importar lista', { exact: true }).last().click();
    await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill(text);
    await tap('Procurar cartas'); await page.getByText('2 de 2 encontradas').waitFor({ timeout: 10000 });
    await tap(done);
  };
  // Two cards of Mega Evolution in the collection, and a deck that lists their prints of Delta Reign.
  await importList('2 Zorua MEG 70\n1 Zoroark MEG 71', 'Adicionar à coleção');
  await page.getByText('Importação concluída').waitFor(); await tap('OK');
  await importList('# Deck: Teste troca\n2 Zorua DLR 70\n1 Zoroark DLR 71', 'Criar deck');
  await page.getByText('Adicionar cartas').waitFor();
  await seen('Faltam 2 cartas que você tem em outra edição').waitFor();
  await seen('falta DLR 070 · você tem MEG 070').waitFor();
  await shot('25-swap-offer');
  // One of them from the panel of the card.
  await cardsAs('Ver em grade');
  await seen('Faltam · 3').waitFor();
  await page.getByLabel('Zoroark no deck').filter({ visible: true }).first().click();
  await seen('Trocar 1 por MEG 071').waitFor();
  await shot('25-swap-sheet');
  await tapSeen('Trocar 1 por MEG 071');
  await seen('Falta 1 carta que você tem em outra edição').waitFor();
  await seen('Faltam · 2').waitFor();
  // The other from the card above the list.
  await tapSeen('Trocar pela que está na coleção');
  await page.getByText('que você tem em outra edição', { exact: false }).waitFor({ state: 'detached' });
  await page.getByText('Faltam · ', { exact: false }).waitFor({ state: 'detached' });
  await seen('Todas na coleção').waitFor();
  const cards = await page.evaluate(() => JSON.parse(localStorage.getItem('pokedeck-store-v1')).state.decks.find((d) => d.name === 'Teste troca').cards.map((c) => `${c.qty} ${c.cardId}`).join(', '));
  if (!/^2 \S+-070, 1 \S+-071$/.test(cards) || cards.includes('me05')) throw new Error('the deck should list the prints of the collection: ' + cards);
});
await step('25b-deck-art', async () => {
  // By hand: any other print of the same card, owned or not, for all the copies or for one.
  await page.getByLabel('Zorua no deck').filter({ visible: true }).first().click();
  await tapSeen('Trocar por outra versão');
  await page.getByText('Outras versões de Zorua. Toque na que o deck vai usar.').waitFor();
  // Each print says how many copies the collection has of it.
  await page.getByText('2 na coleção', { exact: true }).waitFor(); await page.getByText('fora da coleção', { exact: true }).first().waitFor();
  await shot('25b-art-picker');
  await page.getByLabel('Zorua DLR 070').click();
  await page.getByText('Trocar por DLR 070').waitFor();
  await tap('Só 1 cópia');
  await seen('Faltam · 1').waitFor();
  const cards = await page.evaluate(() => JSON.parse(localStorage.getItem('pokedeck-store-v1')).state.decks.find((d) => d.name === 'Teste troca').cards.map((c) => `${c.qty} ${c.cardId}`).join(', '));
  if (!/^1 \S+-070, 1 me05-070, 1 \S+-071$/.test(cards)) throw new Error('one copy of Zorua should be the Delta Reign print: ' + cards);
});
await step('25c-share-edit', async () => {
  // The list of what the deck misses can change before it is sent.
  await send(/^Pedir as faltantes/);
  await page.getByText('Toque numa carta para remover da lista ou mudar a quantidade.').waitFor();
  await page.getByLabel('Zorua na lista').click();
  await tap('Mais uma');
  await tap('Adicionar carta');
  await page.getByPlaceholder('Nome ou código (ex.: Ultra Ball, MEG 131)').fill('Umbreon');
  await page.getByLabel('Umbreon DLR 063').click();
  await page.getByLabel('Fechar busca').click();
  await page.getByText('3 cartas · 2 diferentes').waitFor();
  await shot('25c-share-added');
  await page.getByLabel('Zorua na lista').click();
  await tap('Remover da lista');
  await page.getByLabel('Zorua na lista').waitFor({ state: 'detached' });
  await page.getByLabel('Umbreon na lista').click();
  await tap('Remover da lista');
  await page.getByText('Nenhuma carta para compartilhar').waitFor();
  // The changed list of a deck is kept: it comes back as it was left, until the person asks for the original.
  await page.getByLabel('Voltar').filter({ visible: true }).last().click();
  await send(/^Pedir as faltantes/);
  await page.getByText('Nenhuma carta para compartilhar').waitFor();
  await tap('Voltar à original');
  await page.getByLabel('Zorua na lista').waitFor();
  await page.getByText('Voltar à original').waitFor({ state: 'detached' });
  const saved = await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('pokedeck-store-v1')).state.settings.shareSaved ?? {}));
  if (saved !== '{}') throw new Error('the kept list should be gone: ' + saved);
  await page.getByLabel('Voltar').filter({ visible: true }).last().click();
});
await step('25d-deck-cover', async () => {
  // The cover of a deck: a second card picked by hand, and the Pokémon alone instead of the art of the card.
  const deck = () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('pokedeck-store-v1')).state.decks.find((x) => x.name === 'Teste troca'); return `${d.coverCardId2} ${d.coverStyle}`; });
  await page.getByLabel('Personalizar capa').filter({ visible: true }).click();
  await seen('SEGUNDA CARTA DA CAPA').waitFor(); await seen('Automática: o Pokémon com mais cópias no deck').waitFor();
  await page.waitForTimeout(700);
  await tapSeen('Escolher a segunda');
  await seen('Segunda carta da capa').waitFor();
  await page.getByLabel(/^Zoroark .* como segunda$/).first().click();
  await seen('Voltar à automática').waitFor();
  await tapSeen('Pokémon sem fundo');
  await seen('A arte oficial do Pokémon', false).waitFor();
  await shot('25d-cover-panel');
  const got = await deck();
  if (!/^\S+-071 pokemon$/.test(got)) throw new Error('the deck should keep the second card and the style: ' + got);
  await tapSeen('Voltar à automática');
  if (!/^undefined pokemon$/.test(await deck())) throw new Error('the second card should be automatic again: ' + (await deck()));
});
await step('26-cover-pick', async () => {
  // The featured card of a binder: first thing of the cover panel, then a search and a grid of all its cards.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByLabel('Ver todos: Fichários').first().click(); await tapSeen('Reserva'); await seen('Página 1 de 7').waitFor({ timeout: 8000 });
  await page.getByLabel('Personalizar capa').filter({ visible: true }).click();
  await seen('CARTA EM DESTAQUE').waitFor(); await seen('Nenhuma carta na capa').waitFor();
  // The panel slides in: its places are only right once it has stopped.
  await page.waitForTimeout(700);
  const top = async (text) => (await seen(text).boundingBox()).y;
  if ((await top('CARTA EM DESTAQUE')) > (await top('POR TIPO'))) throw new Error('the featured card should come before the colors');
  await shot('26-cover-panel');
  await tapSeen('Escolher a carta');
  await seen('27 cartas. Toque na que vai na capa.').waitFor();
  await shot('26-cover-grid');
  await page.getByPlaceholder('Nome ou código', { exact: false }).fill('hydrei');
  await seen(/^\d+ de 27 cartas$/).waitFor();
  const hits = page.getByLabel(/^Hydreigon .* como destaque$/).filter({ visible: true });
  await hits.first().waitFor();
  if ((await page.getByLabel(/ como destaque$/).filter({ visible: true }).count()) !== (await hits.count())) throw new Error('the search should leave only Hydreigon');
  await page.getByPlaceholder('Nome ou código', { exact: false }).fill('dlr 73');
  await page.getByLabel('Hydreigon DLR 073 como destaque').filter({ visible: true }).click();
  // Back on the panel, with the card chosen.
  await seen('Trocar a carta').waitFor(); await seen('DLR 073').waitFor();
  const cover = await page.evaluate(() => JSON.parse(localStorage.getItem('pokedeck-store-v1')).state.lists.find((l) => l.name === 'Reserva').coverCardId);
  if (cover !== 'me05-073') throw new Error('cover card: ' + cover);
  await tapSeen('Remover'); await seen('Nenhuma carta na capa').waitFor();
  await tapSeen('Pronto');
});
await step('27-search-accents', async () => {
  // A name typed without its accents finds the card, in the search of the databases and in the collection.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('1 Darkness Energy MEG 66');
  await tap('Procurar cartas'); await page.getByText('1 de 1 encontradas').waitFor({ timeout: 10000 });
  await tap('Adicionar à coleção'); await page.getByText('Importação concluída').waitFor(); await tap('OK');
  await page.getByText('Fichários').first().waitFor();
  await tap('Buscar');
  const input = page.getByPlaceholder('Carta, expansão ou código').filter({ visible: true });
  await input.fill('energia de escuridao');
  await seen('Energia de Escuridão').first().waitFor({ timeout: 10000 }); await shot('27-search-no-accent');
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Coleção');
  const mine = page.getByPlaceholder('Nome ou código').filter({ visible: true });
  await mine.fill('ESCURIDAO');
  await seen('Energia de Escuridão').first().waitFor(); await shot('27-collection-no-accent');
  await mine.fill('escuridaox');
  await page.getByText('Energia de Escuridão').filter({ visible: true }).first().waitFor({ state: 'detached' });
});
await step('28-filters', async () => {
  // Filters as in the deck builder of TCG Live: alone they ask the whole database, and they also narrow an expansion and a name.
  // Back at the list of series or of expansions, whichever the database gave.
  const browsing = () => seen('Toque numa', false).waitFor();
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('1 Hydreigon DLR 73\n1 Inkay DLR 60');
  await tap('Procurar cartas'); await page.getByText('2 de 2 encontradas').waitFor({ timeout: 10000 });
  await tap('Adicionar à coleção'); await page.getByText('Importação concluída').waitFor(); await tap('OK');
  await page.getByText('Fichários').first().waitFor();
  await tap('Buscar'); await browsing();
  const label = (text) => page.getByLabel(text, { exact: true }).filter({ visible: true }).last();
  const gone = (text) => page.getByText(text, { exact: true }).filter({ visible: true }).first().waitFor({ state: 'detached' });
  const count = async (n) => { await seen(n === 1 ? '1 carta' : `${n} cartas`).waitFor({ timeout: 10000 }); };
  // The type of the Pokémon, asked to the database.
  await label('Filtros').click(); await seen('Filtrar as cartas').waitFor(); await shot('28-filter-sheet');
  await label('Pokémon de Dragão').click(); await tapSeen('Fechar');
  await count(2); await seen('Hydreigon').waitFor(); await gone('Sableye'); await shot('28-filter-type');
  // With a stage no Dragon has, nothing is left, and the filters can be cleared from there.
  await label('Filtros (1)').click(); await tapSeen('Estágio 1'); await tapSeen('Fechar');
  await seen('Nada com esses filtros').waitFor({ timeout: 10000 }); await shot('28-filter-none');
  await tapSeen('Limpar os filtros'); await browsing();
  // The energy of the attacks is read from each card.
  await label('Filtros').click(); await label('Ataque com Psíquico').click(); await tapSeen('Fechar');
  await count(2); await seen('Hydreigon').waitFor(); await gone('Sableye'); await shot('28-filter-attack');
  await label('Remover o filtro Ataque: Psíquico').click(); await browsing();
  // Mega and ex come from the name.
  await label('Filtros').click(); await tapSeen('Mega'); await label('Pokémon ex').click(); await tapSeen('Fechar');
  await count(2); await seen('Mega Malamar ex').waitFor(); await gone('Hydreigon');
  await label('Remover o filtro Mega').click(); await label('Remover o filtro ex').click(); await browsing();
  // Inside an expansion and with a name typed.
  await label('Filtros').click(); await tapSeen('Estágio 2'); await tapSeen('Fechar'); await count(2);
  const input = page.getByPlaceholder('Carta, expansão ou código').filter({ visible: true });
  await input.fill('zor'); await seen('Nada com esses filtros').waitFor({ timeout: 10000 });
  await label('Filtros (1)').click(); await tapSeen('Estágio 2'); await tapSeen('Estágio 1'); await tapSeen('Fechar');
  await count(2); await seen('Zoroark').waitFor(); await shot('28-filter-name');
  await input.fill('');
  await label('Filtros (1)').click(); await tapSeen('Estágio 1'); await tapSeen('Estágio 2'); await label('Só as que estão na coleção').click(); await tapSeen('Fechar');
  await count(1); await seen('Hydreigon').waitFor(); await shot('28-filter-have');
  await label('Filtros (1)').click(); await tapSeen('Limpar os filtros'); await tapSeen('Fechar'); await browsing();
  if (await seen('Séries').count()) await tapSeen('Megaevolução');
  await tapSeen('Delta Reign'); await seen('Sableye').waitFor();
  await label('Filtros').click(); await tapSeen('Estágio 2'); await tapSeen('Fechar');
  await count(1); await seen('Hydreigon').waitFor(); await gone('Sableye'); await shot('28-filter-set');
  // The collection has the same filters.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Coleção'); await seen('Inkay').waitFor();
  const inkays = () => page.getByText('Inkay', { exact: true }).filter({ visible: true }).count();
  const before = await inkays();
  await label('Ordenar e filtrar').click(); await label('Pokémon de Dragão').click(); await label('Ataque com Psíquico').click(); await label('Pronto').click();
  await seen('Hydreigon').waitFor({ timeout: 10000 });
  for (let i = 0; i < 20 && (await inkays()) >= before; i++) await page.waitForTimeout(200);
  if ((await inkays()) >= before) throw new Error('the collection should leave Inkay out');
  await shot('28-filter-collection');
});
await step('29-filters-play', async () => {
  // What only the text of the card tells (Ability, retreat, HP, weakness, rarity) is read card by card.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Buscar');
  const browsing = () => seen('Toque numa', false).waitFor();
  await browsing();
  const label = (text) => page.getByLabel(text, { exact: true }).filter({ visible: true }).last();
  const chip = async (text) => { const byLabel = label(text); if (await byLabel.count()) await byLabel.click(); else await tapSeen(text); };
  // Umbreon and Absol also come in their Prize Pack prints of the mocked lists.
  // One filter at a time: switch it on, count what is left, look for one card, take the filter away.
  const only = async (pick, n, card, shown = pick) => {
    await label('Filtros').click(); await seen('Filtrar as cartas').waitFor(); await chip(pick); await tapSeen('Fechar');
    await seen(n === 1 ? '1 carta' : `${n} cartas`).waitFor({ timeout: 15000 }); await seen(card).first().waitFor();
    await shot(`29-${pick.replace(/\W+/g, '-').toLowerCase()}`);
    await label(`Remover o filtro ${shown}`).click(); await browsing();
  };
  await only('Com habilidade', 3, 'Umbreon');
  await only('Recuo 3', 2, 'Hydreigon');
  await only('Recuo 0', 3, 'Umbreon');
  await only('PS 130 a 200', 2, 'Hydreigon', 'PS 130 a 200');
  await only('Fraco a Luta', 2, 'Hydreigon');
  await only('Apoiador', 2, 'Ordens do Chefe');
  await only('Energia Básica', 2, 'Energia de Escuridão', 'Energia básica');
  await only('Dupla rara', 3, 'Absol');
  // Without an Ability: every Pokémon but the two Umbreon.
  await label('Filtros').click(); await chip('Sem habilidade'); await chip('Recuo 3'); await tapSeen('Fechar');
  await seen('2 cartas').waitFor({ timeout: 15000 }); await seen('Hydreigon').first().waitFor();
  await label('Filtros (2)').click(); await tapSeen('Limpar os filtros'); await tapSeen('Fechar'); await browsing();
});
await step('30-scroll-top', async () => {
  // A long list gets a button that takes it back to its top.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Buscar');
  await seen('Toque numa', false).waitFor();
  if (await seen('Séries').count()) await tapSeen('Megaevolução');
  await tapSeen('Delta Reign'); await seen('Sableye').waitFor();
  const button = page.getByLabel('Voltar ao topo', { exact: true }).filter({ visible: true });
  if (await button.count()) throw new Error('the button should wait for the list to be scrolled');
  await page.mouse.move(195, 650); await page.mouse.wheel(0, 900);
  await button.first().waitFor(); await shot('30-scroll-far');
  await button.first().click();
  await button.first().waitFor({ state: 'detached' });
  await seen('Inkay').first().waitFor();
});
await step('31-finishes', async () => {
  // As in TCG Live, the reverse foil of a card is a card of its own, beside it, marked and opened apart.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Buscar'); await seen('Toque numa', false).waitFor();
  if (await seen('Séries').count()) await tapSeen('Megaevolução');
  await tapSeen('Delta Reign'); await seen('Sableye').waitFor();
  const label = (text) => page.getByLabel(text, { exact: true }).filter({ visible: true }).last();
  await seen('Reverse foil').waitFor({ timeout: 10000 }); // The Prize Pack prints have expansions of their own, so this one leaves them out.
  await seen('15 versões').waitFor(); if (await seen('Prize Pack', false).count()) throw new Error('Prize Pack inside the expansion');
  await shot('31-reverse-tile');
  // Marking fast: a tap on the reverse foil counts that print.
  await tapSeen('Marcar rápido'); await seen('Reverse foil').click(); await seen('Sableye: 1 na coleção').waitFor();
  await tapSeen('✓ Marcando rápido');
  // The page of the card has no finish rows: the other prints are listed to open or to count.
  await page.getByText('Sableye', { exact: true }).filter({ visible: true }).first().click(); await seen('Para troca ou venda').waitFor();
  await seen('OUTRAS VERSÕES').waitFor();
  if (await page.getByText('Normal', { exact: true }).filter({ visible: true }).count()) throw new Error('the card page should not split its copies by finish');
  await label('Aumentar Reverse foil').click();
  await shot('31-card-versions');
  await label('Abrir a versão Reverse foil').click();
  await page.getByLabel('Coleção: 2').filter({ visible: true }).waitFor();
  await seen('Sableye DLR 062 normal', false).waitFor().catch(() => undefined);
  await shot('31-reverse-card');
  // A stamped print is still marked from the page of the card.
  await page.getByLabel('Voltar').filter({ visible: true }).last().click(); await seen('OUTRAS VERSÕES').waitFor();
  await tapSeen('+ Marcar uma com selo'); await seen('Qual selo a sua carta tem?').waitFor(); await shot('31-stamp-menu');
  await tapSeen('Staff'); await seen('Staff: qual acabamento?').waitFor(); await tapSeen('Sem foil'); await label('Aumentar Staff').waitFor();
  await page.getByLabel('Voltar').filter({ visible: true }).last().click(); await seen('Sableye').first().waitFor();
  // Basic Energy: nothing to count for the normal print, its foil is offered on its page.
  await page.getByLabel('Coleção ∞', { exact: true }).filter({ visible: true }).first().waitFor(); await shot('31-energy-tile');
  await tapSeen('Energia de Escuridão'); await seen('Sem limite').waitFor();
  await label('Aumentar Foil').click(); await seen('Foil: 1 na coleção').waitFor(); await shot('31-energy-card');
  // The collection lists the reverse foil as a card of its own.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Coleção'); await seen('Reverse foil').first().waitFor(); await shot('31-collection');
});
await step('32-deck-builder', async () => {
  // Building a deck as in a deck builder: the deck stays in sight under the search, a tap puts one copy in and a tap takes one out.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('# Deck: Montando\n1 Inkay DLR 60\n1 Ultra Ball DLR 64');
  await tap('Procurar cartas'); await page.getByText('2 de 2 encontradas').waitFor({ timeout: 10000 });
  await tap('Criar deck'); await seen('Adicionar cartas').waitFor(); await tapSeen('Adicionar cartas');
  const label = (text) => page.getByLabel(text, { exact: true }).filter({ visible: true }).last();
  const tile = (name) => page.getByText(name, { exact: true }).filter({ visible: true }).first();
  const count = (n) => page.getByLabel(new RegExp(`^Montando: ${n} de 60`)).filter({ visible: true }).last().waitFor();
  // The builder opens on the cards of the format, with no expansion to choose first.
  await count(2); await seen('Pokémon 1 · Treinador 1').waitFor(); await seen('Sableye').first().waitFor(); await shot('32-deck-start');
  const counter = await seen(/^\d+ cartas$/).boundingBox(); if (counter.height > 30) throw new Error('the count is squeezed: ' + JSON.stringify(counter));
  // One kind at a time.
  await label('Só Item').click(); await seen('Umbreon').waitFor({ state: 'detached' }); await tile('Ultra Ball').waitFor();
  await label('Só Energia básica').click(); await tile('Energia de Escuridão').waitFor(); await shot('32-deck-kind');
  await label('Só Energia básica').click();
  // By expansion, and back from it.
  await label('Procurar por expansão').click();
  if (await seen('Séries').count()) await tapSeen('Megaevolução');
  await tapSeen('Delta Reign'); await seen('Sableye').first().waitFor();
  for (let n = 3; n <= 6; n++) { await tile('Sableye').click(); await count(n); }
  // A fifth copy of a name is refused.
  await tile('Sableye').click(); await seen('já tem 4 cópias no deck', false).waitFor();
  await count(6); await shot('32-deck-tray');
  // One out from the card of the search. The row of the deck only opens it, as a tap does everywhere.
  await label('Remover 1 Sableye do deck').click(); await count(5);
  await label('Sableye: 3 no deck').click(); await label('Remover 1 Sableye').click(); await count(4);
  await page.getByLabel(/Fechar as cartas do deck$/).filter({ visible: true }).last().click(); await label('Sableye: 2 no deck').waitFor();
  // Basic Energy has no limit.
  for (let n = 5; n <= 9; n++) { await tile('Energia de Escuridão').click(); await count(n); }
  await seen('Pokémon 3 · Treinador 1 · Energia 5').waitFor(); await shot('32-deck-energy');
  // The deck opens over the lower part, with the search still above it.
  await page.getByLabel(/Abrir as cartas do deck$/).filter({ visible: true }).last().click();
  await label('Adicionar mais 1 Sableye').click(); await count(10); await label('Remover 1 Sableye').click(); await count(9);
  await label('Remover 1 Inkay').click(); await count(8); await seen('Inkay saiu do deck').waitFor(); await tapSeen('Desfazer'); await count(9);
  await shot('32-deck-open');
  await page.getByLabel(/^Do deck: Energia/).filter({ visible: true }).last().click(); await label('Adicionar mais 1 Sableye').waitFor({ state: 'detached' });
  // More copies than the collection has: the deck says which ones are missing.
  await page.getByLabel(/^Do deck: Todas/).filter({ visible: true }).last().click();
  await label('Adicionar mais 1 Sableye').click(); await count(10); await label('Adicionar mais 1 Sableye').click(); await count(11);
  await page.getByLabel(/^Do deck: Faltam/).filter({ visible: true }).last().click(); await label('Adicionar mais 1 Sableye').waitFor(); await shot('32-deck-missing');
  await label('Remover 1 Sableye').click(); await count(10); await page.getByLabel(/^Do deck: Todas/).filter({ visible: true }).last().click(); await label('Remover 1 Sableye').click(); await count(9);
  await page.getByPlaceholder('Carta, expansão', { exact: false }).filter({ visible: true }).last().fill('Umbreon'); await tile('Umbreon').click(); await count(10);
  await label('Remover 1 Umbreon do deck').click(); await count(9);
  await label('Limpar').click(); await tile('Absol').waitFor();
  await page.getByLabel(/Fechar as cartas do deck$/).filter({ visible: true }).last().click();
  // The cards of the search in another order.
  const above = async (a, b) => (await tile(a).boundingBox()).y < (await tile(b).boundingBox()).y;
  await label('Ordenar as cartas').click(); await shot('32-order-menu'); await tapSeen('Número'); await seen('Ordem: Número').waitFor();
  if (await above('Absol', 'Inkay')) throw new Error('by number, Inkay comes before Absol');
  await label('Ordenar as cartas').click(); await tapSeen('Nome'); await seen('Ordem: Nome').waitFor();
  if (!(await above('Absol', 'Inkay'))) throw new Error('by name, Absol comes before Inkay');
  await shot('32-order-name');
  await tapSeen('Pronto'); await seen('Adicionar cartas').waitFor();
  const cards = await page.evaluate(() => JSON.parse(localStorage.getItem('pokedeck-store-v1')).state.decks.find((d) => d.name === 'Montando').cards.map((c) => c.qty).sort().join(','));
  if (cards !== '1,1,2,5') throw new Error('the deck should hold 1, 1, 2 and 5 copies: ' + cards);
});
await step('33-type-bar', async () => {
  // The types in one row: a tap filters, another lets go.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Buscar'); const browsing = () => seen('Toque numa', false).waitFor(); await browsing();
  const label = (text) => page.getByLabel(text, { exact: true }).filter({ visible: true }).last();
  await label('Tipo Dragão').click();
  await seen('2 cartas').waitFor({ timeout: 10000 }); await seen('Hydreigon').first().waitFor(); await shot('33-type-search');
  // The chosen type can be out of sight in its row, so it is also among the active filters, like on every screen of cards.
  await label('Remover o filtro Dragão').click(); await browsing();
  await label('Tipo Dragão').click(); await seen('2 cartas').waitFor({ timeout: 10000 });
  await label('Tipo Dragão').click(); await browsing();
  // The same row in the collection.
  await tap('Coleção'); await seen('Absol').first().waitFor();
  const absols = () => page.getByText('Absol', { exact: true }).filter({ visible: true }).count();
  // The search stays mounted behind the collection, so the row of the collection is the first of the two.
  const mine = page.getByLabel('Tipo Dragão', { exact: true }).filter({ visible: true }).first();
  await mine.click();
  for (let i = 0; i < 50 && (await absols()) > 0; i++) await page.waitForTimeout(200);
  if (await absols()) throw new Error('with Dragon chosen, Absol should leave the collection');
  await shot('33-type-collection');
  await mine.click(); await seen('Absol').first().waitFor();
});

await step('34-prize-packs', async () => {
  // Each Prize Pack series is a collection of its own, with the stamped prints of the cards it reprinted.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Buscar'); await seen('Toque numa', false).waitFor();
  if (await seen('Séries').count()) { await seen('Play! Pokémon Prize Pack').waitFor({ timeout: 10000 }); await shot('34-prize-serie'); await tapSeen('Play! Pokémon Prize Pack'); }
  await seen('Prize Pack 8').waitFor({ timeout: 10000 });
  await tapSeen('Prize Pack 9'); await seen('Absol').first().waitFor({ timeout: 10000 });
  await seen('3 versões').waitFor(); await seen('Prize Pack 9 · Foil').waitFor();
  await shot('34-prize-cards');
  await tapSeen('Marcar rápido'); await seen('Prize Pack 9 · Foil').click(); await seen('Sableye: 1 na coleção').waitFor();
  await tapSeen('✓ Marcando rápido');
  await page.getByText('Sableye', { exact: true }).filter({ visible: true }).first().click();
  await seen('Selo Prize Pack Series Nine · Foil').waitFor(); await page.getByLabel('Coleção: 1').filter({ visible: true }).waitFor();
  await shot('34-prize-card');
});

await step('35-deck-import-into', async () => {
  // A list pasted into a deck that has cards: only what is new, everything in its place, or copies on top.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  const box = () => page.getByPlaceholder('Cole a lista aqui', { exact: false });
  await box().fill('# Deck: Editando\n2 Inkay DLR 60\n1 Umbreon DLR 63');
  await tap('Procurar cartas'); await page.getByText('2 de 2 encontradas').waitFor({ timeout: 10000 });
  await tap('Criar deck'); await seen('3 de 60').waitFor();
  await tapSeen('Importar'); await seen('Só adicionar novas').waitFor(); await seen('Deck Editando').waitFor();
  await box().fill('4 Inkay DLR 60\n2 Sableye DLR 62');
  await tapSeen('Procurar cartas'); await seen('2 de 2 encontradas').waitFor({ timeout: 10000 });
  await seen('2 cartas novas entram; 1 carta da lista já está no deck e não muda. O deck fica com 5 cartas.').waitFor();
  await shot('35-deck-import-new');
  await tapSeen('Adicionar ao deck'); await seen('5 de 60').waitFor(); await seen('2 cartas novas no deck').waitFor();
  // The whole deck in place of what was there.
  await tapSeen('Importar'); await tapSeen('Substituir tudo');
  await box().fill('4 Inkay DLR 60\n2 Sableye DLR 62');
  await tapSeen('Procurar cartas'); await seen('2 de 2 encontradas').waitFor({ timeout: 10000 });
  await seen('O deck fica com 6 cartas; 1 carta de hoje sai dele.').waitFor();
  await shot('35-deck-import-replace');
  await tapSeen('Atualizar o deck'); await seen('6 de 60').waitFor();
  // Copies on top of the ones the deck has.
  await tapSeen('Importar'); await tapSeen('Somar cópias');
  await box().fill('1 Sableye DLR 62');
  await tapSeen('Procurar cartas'); await seen('1 de 1 encontradas').waitFor({ timeout: 10000 });
  await tapSeen('Adicionar ao deck'); await seen('7 de 60').waitFor();
  // The deck's menu leads to the same place.
  await page.getByLabel('Mais opções').filter({ visible: true }).last().click(); await seen('Importar lista para este deck').waitFor();
});

await step('35b-opening-box', async () => {
  // A box: the promo it brought, and boosters of more than one expansion, each with how many came.
  const label = (text) => page.getByLabel(text, { exact: true }).filter({ visible: true }).last();
  const promoSet = { id: 'mep', name: 'MEP Black Star Promos', cardCount: { total: 2, official: 2 } };
  sets.unshift(promoSet);
  try {
    await page.evaluate(() => localStorage.clear());
    await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
    await tapSeen('Abrir booster'); await tapSeen('Abrir coleção com promo');
    await seen('O que você abriu').waitFor(); await shot('35b-box-new');
    await tapSeen('Marcar a carta promo');
    await page.getByPlaceholder('Número ou nome da carta').fill('25');
    await seen('Mega Kangaskhan ex').click(); await seen('Tirei 1').waitFor(); await shot('35b-box-promo');
    await page.getByPlaceholder('Número ou nome da carta').fill('');
    await label('Mudar os detalhes da abertura').click(); await seen('Promo: Mega Kangaskhan ex').waitFor();
    await tapSeen('Adicionar boosters'); await label('Megaevolução').click();
    await tapSeen('Boosters de outra expansão'); await label('Delta Reign').click();
    await label('Aumentar Boosters de Megaevolução').click(); await label('Aumentar Boosters de Megaevolução').click();
    await seen('Boosters de cada expansão (4 no total)').waitFor();
    await page.getByPlaceholder('0,00').fill('199,90'); await shot('35b-box-filled');
    await label('Fechar os detalhes').click(); await seen('Coleção / combo · 4 boosters · paguei R$ 199,90 · PT').waitFor();
    // Each expansion is one tap away, and the cards of both stay in the same opening.
    await seen('Honchkrow').click(); await seen('Tirei 1').waitFor();
    await label('Cartas de Megaevolução').click(); await page.getByText('Tirei 1', { exact: true }).filter({ visible: true }).waitFor({ state: 'detached' });
    await seen('Absol').click(); await seen('Tirei 1').waitFor(); await shot('35b-box-cards');
    await tapSeen('Tirei · 3'); await seen('3 cartas saíram', false).waitFor(); await seen('Promo · ', false).waitFor(); await shot('35b-box-pulls');
    const o = await page.evaluate(() => JSON.parse(localStorage.getItem('pokedeck-openings-v1')).state.openings[0]);
    if (o.packs !== 4 || o.boosters.map((b) => b.packs).join() !== '3,1' || o.pulls.filter((x) => x.promo).map((x) => x.cardId).join() !== 'mep-025') throw new Error(`the box was not kept as told: ${JSON.stringify(o)}`);
    await label('Voltar').click(); await seen('Mega Kangaskhan ex · Coleção / combo').waitFor(); await shot('35b-box-list');
  } finally {
    sets.splice(sets.indexOf(promoSet), 1);
  }
});

await step('36-openings', async () => {
  // Opening a booster: the expansion is picked once and each card that came out is one tap, with what they are worth against what was paid.
  const label = (text) => page.getByLabel(text, { exact: true }).filter({ visible: true }).last();
  // An empty app: the quotes the steps before kept would stand in for the prices checked here.
  await page.evaluate(() => localStorage.clear());
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tapSeen('Abrir booster'); await seen('Nenhuma abertura ainda').waitFor(); await shot('36-openings-empty');
  await tapSeen('Abrir booster'); await seen('De qual expansão?').waitFor(); await shot('36-opening-set');
  await page.getByPlaceholder('Nome da expansão').fill('delta');
  await label('Delta Reign').click(); await seen('Gastei').waitFor();
  await seen('Honchkrow').waitFor({ timeout: 10000 });
  await page.getByPlaceholder('0,00').fill('24,90');
  // By the number of the card, then by a tap on it; two copies of one card and one of another.
  await page.getByPlaceholder('Número ou nome da carta').fill('68');
  await tapSeen('Honchkrow'); await seen('Tirei 1').waitFor();
  await tapSeen('Honchkrow'); await seen('Tirei 2').waitFor();
  await page.getByPlaceholder('Número ou nome da carta').fill('absol');
  await tapSeen('Absol'); await seen('Tirei 1').waitFor();
  await page.getByPlaceholder('Número ou nome da carta').fill('');
  // Only the quotes from Liga count: before them the cards are worth nothing yet, and the screen says so.
  await seen('R$ 0,00').waitFor(); await seen('Saldo parcial').waitFor();
  // The form folds into one line, so the cards are close to the top.
  await label('Fechar os detalhes').click(); await seen('Booster · 1 booster · paguei R$ 24,90 · PT').waitFor();
  await shot('36-opening-cards');
  await tapSeen('Tirei · 3'); await seen('Sem cotação').first().waitFor(); await seen('As 2 que faltam ainda não entraram na conta', false).waitFor(); await shot('36-opening-pulls');
  // Taking one copy back, from the opening and from the collection.
  await label('Remover 1 Honchkrow').click(); await seen('Tirei · 2').waitFor();
  // Holding a card opens the same shortcuts as everywhere else.
  await seen('Honchkrow').click({ delay: 600 }); await seen('Remover 1 desta abertura').waitFor(); await tapSeen('Fechar');
  await page.getByText('Remover 1 desta abertura').waitFor({ state: 'detached' }); await page.waitForTimeout(400);
  // Only the two cards of the opening are quoted, at R$ 2,40 each.
  await tapSeen('Cotar 2 cartas na Liga'); await seen('2 cartas cotadas agora').waitFor({ timeout: 15000 });
  await label('Voltar').click(); await seen('Valeu a pena?').waitFor(); await seen('R$ 4,80').waitFor(); await seen('Prejuízo').waitFor(); await seen('R$ 20,10').waitFor(); await seen('2 de 2 cartas diferentes cotadas', false).waitFor(); await shot('36-opening-quoted');
  // The history adds the openings up, and the cards are in the collection.
  await label('Voltar').click(); await seen('No total').waitFor(); await seen('Booster · Delta Reign').waitFor(); await shot('36-openings-list');
  await label('Voltar').click(); await tap('Coleção'); await seen('Honchkrow').first().waitFor();
});

await step('37-price-on-cards', async () => {
  // A card with a quote from Liga shows its price over its picture, and in the menu of a long press.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await tap('Coleção');
  await seen('Honchkrow').first().waitFor();
  await page.getByLabel(/Cotação R\$\s2,40/).filter({ visible: true }).first().waitFor();
  await seen('Honchkrow').first().click({ delay: 600 });
  await seen('Abrir a carta').waitFor(); await seen(/R\$\s2,40 na Liga/).waitFor();
});

await step('38-binder-file-config', async () => {
  // A binder file carries the look of the binder and the titles of its pages, and the binder is made by the import.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('# Fichário: Sonhos\n# Bolsos: 2x2\n# Cor: #D4283C\n# Capa: Umbreon DLR 63\n# Modelo: Vault X Exo-Tec | #112233\n# Shield: Dragon Shield\n# Página 1: Linha do Inkay\n1 Inkay DLR 60\n1 Sableye DLR 62 (reverse)\n1 Zorua DLR 70\n(vago)\n# Página 2: Lobos\n1 Zoroark DLR 71');
  await seen('Novo fichário Sonhos').waitFor();
  await seen('O arquivo traz também: páginas de 2x2, cor, capa, modelo, shield e títulos de 2 páginas.').waitFor();
  await tap('Procurar cartas'); await page.getByText('4 de 4 encontradas').waitFor({ timeout: 10000 }); await shot('38-import');
  await tap('Criar o fichário'); await tap('Abrir fichário');
  await seen('Página 1 de 2').waitFor({ timeout: 8000 }); await seen('Linha do Inkay').waitFor(); await seen('Vault X Exo-Tec', false).waitFor(); await shot('38-binder');
  await page.getByLabel('Ir para a página').click(); await seen('Página 1 · Linha do Inkay').waitFor(); await tapSeen('Página 2 · Lobos'); await seen('Lobos').waitFor();
  // The title of a page is typed while organizing.
  await tap('Organizar');
  const title = page.getByLabel('Título da página').filter({ visible: true });
  await title.fill('Raposas'); await title.press('Enter');
  await page.getByLabel('Concluir').click(); await seen('Raposas').waitFor();
  // Everything goes out with the list, each card in its print, and reads back the same.
  await send('Copiar lista do fichário'); await seen('Lista do fichário copiada').waitFor();
  const text = (await page.evaluate(() => navigator.clipboard.readText())).replaceAll('[x]', '[ ]');
  const want = '# Fichário: Sonhos\n# Bolsos: 2x2\n# Cor: #D4283C\n# Capa: Umbreon DLR 63\n# Modelo: Vault X Exo-Tec | #112233\n# Shield: Dragon Shield | #0A0F1F\n\n# Página 1: Linha do Inkay\n[ ] 1 Inkay DLR 60\n[ ] 1 Sableye DLR 62 (reverse)\n[ ] 1 Zorua DLR 70\n(vago)\n\n# Página 2: Raposas\n[ ] 1 Zoroark DLR 71';
  if (text !== want) throw new Error('exported binder: ' + JSON.stringify(text));
  // Proxies of what the binder still waits for.
  await send('Proxy das que faltam'); await seen(/cartas? · 1 folha A4/).waitFor(); await shot('38-proxy');
});

await step('39-deck-file-config', async () => {
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('# Deck: Configurado\n# Cor: #7A4A2B\n# Capa: Umbreon DLR 63\n# Estilo da capa: pokemon\n# Shield: Dragon Shield Matte | #D4283C\n# Deckbox: Boulder\n# Pronto: sim\n2 Inkay DLR 60\n1 Umbreon DLR 63');
  await seen('O arquivo traz também: cor, capa, estilo da capa, shield, deckbox e pronto.').waitFor();
  await tap('Procurar cartas'); await page.getByText('2 de 2 encontradas').waitFor({ timeout: 10000 });
  await tap('Criar deck'); await seen('Configurado').waitFor(); await seen('Deck pronto: as cartas daqui contam como em uso', false).waitFor(); await shot('39-deck');
  await send('Copiar com a capa e o nome do deck');
  await seen('Lista copiada. Importar de volta atualiza este deck.').waitFor();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const head = '# Deck: Configurado\n# Cor: #7A4A2B\n# Capa: Umbreon DLR 63\n# Estilo da capa: pokemon\n# Shield: Dragon Shield Matte | #D4283C\n# Deckbox: Boulder | #0A0F1F\n# Pronto: sim\n\n';
  if (!text.startsWith(head) || !text.includes('2 Inkay DLR 60')) throw new Error('exported deck: ' + JSON.stringify(text));
});

await step('40-import-into-filled-binder', async () => {
  // A binder that already has cards offers the import itself, and a file with another name renames it.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Sonhos'); await seen('Página 1 de 2').waitFor({ timeout: 8000 });
  await tap('Importar lista para este fichário');
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('# Fichário: Sonhos de verdade\n# Bolsos: 2x2\n# Cor: #3FA65A\n# Página 1: Só o Umbreon\n1 Umbreon DLR 63\n1 Inkay DLR 60');
  await seen('passa a ter esse nome', false).waitFor();
  if (await page.getByText('Novo fichário Sonhos de verdade').count()) throw new Error('the file should go into the open binder');
  await tap('Procurar cartas'); await page.getByText('2 de 2 encontradas').waitFor({ timeout: 10000 });
  await tap('Atualizar o fichário'); await tap('Abrir fichário');
  await seen('Sonhos de verdade').waitFor({ timeout: 8000 }); await seen('Página 1 de 1').waitFor(); await seen('Só o Umbreon').waitFor();
  if (await page.getByText('Zoroark', { exact: true }).filter({ visible: true }).count()) throw new Error('Zoroark should have left the binder');
  // A plain list, without the name of a binder, comes after what is there. The chip at the top leads to the same place.
  await page.getByText('Importar lista', { exact: true }).filter({ visible: true }).first().click();
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('1 Zorua DLR 70\n1 Zoroark DLR 71\n1 Deino DLR 72');
  await seen('As cartas do arquivo entram depois das que já estão no fichário', false).waitFor();
  await tap('Procurar cartas'); await page.getByText('3 de 3 encontradas').waitFor({ timeout: 10000 });
  await tap('Adicionar ao fichário'); await tap('Abrir fichário');
  await seen('Página 1 de 2').waitFor({ timeout: 8000 }); await seen(/de 5 cartas/).waitFor();
});

await step('41-favorite-decks', async () => {
  // A favorite deck carries a star, and the Decks tab can show only the favorites.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Decks', { exact: true }).last().click(); await seen('Novo deck').waitFor();
  if (await page.getByText(/^Favoritos · /).filter({ visible: true }).count()) throw new Error('no deck is a favorite yet');
  const all = await page.getByLabel('Deck favorito').filter({ visible: true }).count();
  if (all) throw new Error('a deck already shows the star');
  await tapSeen('Configurado'); await page.getByLabel('Favoritar deck').filter({ visible: true }).click();
  await seen('Deck favorito: fica no topo da lista de decks').waitFor();
  await page.getByLabel('Remover dos favoritos').filter({ visible: true }).waitFor();
  await shot('41-deck-star');
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Decks', { exact: true }).last().click(); await seen('Novo deck').waitFor();
  await page.getByLabel('Deck favorito').filter({ visible: true }).first().waitFor();
  // The favorite comes first in the list.
  const names = await page.getByLabel(/^(Configurado|Deck importado)/).filter({ visible: true }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  if (names[0] !== 'Configurado') throw new Error('the favorite deck should come first: ' + JSON.stringify(names));
  await shot('41-decks-list');
  await tapSeen('Favoritos · 1');
  await seen('Configurado').waitFor();
  if (await page.getByLabel('Deck importado', { exact: true }).filter({ visible: true }).count()) throw new Error('only favorites should be listed');
});
await step('43-grid-views', async () => {
  // Decks, binders, the cards the decks miss and the series can be seen as a grid, and the choice is kept.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Decks', { exact: true }).last().click(); await page.getByText('Novo deck').first().waitFor();
  await page.getByLabel('Ver em grade').filter({ visible: true }).first().click(); await page.getByLabel('Ver em lista').filter({ visible: true }).first().waitFor();
  await shot('43-decks-grid');
  await tapSeen('Faltantes de todos os decks'); await seen('Faltantes dos decks').waitFor();
  await cardsAs('Ver em grade'); await seen(/^(Falta 1|Faltam \d+) de \d+$/).waitFor();
  await shot('43-needs-grid');
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByLabel('Ver todos: Fichários').first().click(); await page.getByLabel('Ver em grade').filter({ visible: true }).last().click(); await page.getByLabel(/^Mais opções de/).filter({ visible: true }).first().waitFor();
  await shot('43-binders-grid');
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Buscar'); await seen('Séries').waitFor(); await page.getByLabel('Ver em grade').filter({ visible: true }).last().click();
  await seen('2 expansões · você tem de', false).waitFor();
  await shot('43-series-grid');
  // The choice survives a reload.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Decks', { exact: true }).last().click(); await page.getByLabel('Ver em lista').filter({ visible: true }).first().waitFor();
});
await step('44-collection-by-edition', async () => {
  // The collection as its editions: each one opens the cards of it, and the way back is on the screen.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Coleção'); await tapSeen('Por expansão');
  await seen('Toque numa para ver as suas cartas dela', false).waitFor(); await seen('Delta Reign').waitFor();
  await shot('44-editions');
  await tapSeen('Delta Reign'); await page.getByLabel('Voltar às expansões').filter({ visible: true }).waitFor();
  await seen(/^DLR · /).waitFor();
  await shot('44-edition-open');
  await page.getByLabel('Voltar às expansões').filter({ visible: true }).click(); await seen('Toque numa para ver as suas cartas dela', false).waitFor();
  await tapSeen('Por carta'); await seen('Toque abre a carta. Segure para os atalhos.').waitFor();
});

await step('42-tournament-list', async () => {
  // The list a deck is registered with at a tournament: the player's data is kept, and the text names each print.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Decks', { exact: true }).last().click(); await seen('formato Standard', false).waitFor(); await page.getByLabel('Configurado', { exact: true }).filter({ visible: true }).last().click();
  await send('Lista de torneio'); await seen('Seus dados').waitFor();
  await seen('O deck tem 3 cartas. A lista de torneio precisa ter exatamente 60.', false).waitFor();
  await page.getByPlaceholder('Nome do jogador').fill('Ash Ketchum');
  await page.getByPlaceholder('Player ID').fill('12a34567');
  await page.getByPlaceholder('Nascimento (DD/MM/AAAA)').fill('24122011');
  if ((await page.getByPlaceholder('Nascimento (DD/MM/AAAA)').inputValue()) !== '24/12/2011') throw new Error('the date should get its slashes');
  await seen('Divisão: Sênior', false).waitFor();
  await tapSeen('Master'); await seen('Divisão: Master', false).waitFor();
  await tapSeen('Copiar');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const want = 'Lista de deck: Configurado\nJogador: Ash Ketchum\nPlayer ID: 1234567\nNascimento: 24/12/2011\nDivisão: Master\nFormato: Standard\n\nPokémon: 3\n2 Inkay DLR 60\n1 Umbreon DLR 63\n\nTotal Cards: 3';
  if (text !== want) throw new Error('tournament text: ' + JSON.stringify(text));
  await seen('Enviar ficha').waitFor(); await seen('Imprimir ficha').waitFor(); await seen('Enviar PDF').waitFor(); await seen('Imprimir PDF').waitFor();
  // The data stays for the next deck.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Decks', { exact: true }).last().click(); await seen('formato Standard', false).waitFor(); await page.getByLabel('Configurado', { exact: true }).filter({ visible: true }).last().click(); await send('Lista de torneio');
  await seen('Jogador: Ash Ketchum', false).waitFor();
});

await step('45-stamps', async () => {
  // The same stamp in two finishes, and the 30 years stamp: prints of their own that keep the set and the number.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('1 Zorua DLR 70 (selo: 30 anos) (reverse)\n1 Zoroark DLR 71 (selo: 30th Anniversary) (reverse)');
  await tap('Procurar cartas'); await page.getByText('2 de 2 encontradas').waitFor({ timeout: 10000 });
  await tap('Adicionar à coleção'); await page.getByText('Importação concluída').waitFor(); await tap('OK');
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Coleção', { exact: true }).last().click();
  await seen('30 anos · Reverse foil').waitFor(); await shot('45-stamps-grid');
  await seen('30 anos · Reverse foil').click(); await seen('Selo 30 anos · Reverse foil').waitFor(); await shot('45-stamp-card');
  // Marked by hand, the stamp and then the finish.
  const label = (t) => page.getByLabel(t).filter({ visible: true }).last();
  await label(/^Ir para DLR 07[01] sem selo$/).click(); await seen('+ Marcar uma com selo').click();
  await tapSeen('Prize Pack'); await seen('Prize Pack: qual acabamento?').waitFor(); await shot('45-stamp-finish');
  await tapSeen('Foil'); await label('Abrir a versão Prize Pack · Foil').waitFor(); await label('Abrir a versão 30 anos · Reverse foil').waitFor();
});

await step('46-share-filters', async () => {
  // A long list of wanted cards: only one image is drawn at a time, and filters pick what goes.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByRole('tab', { name: 'Decks' }).click(); await seen('formato Standard', false).waitFor(); await tapSeen('Importar lista');
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('# Deck: Para pedir\n2 Inkay DLR 60\n1 Ultra Ball DLR 64');
  await tap('Procurar cartas'); await page.getByText('2 de 2 encontradas').waitFor({ timeout: 10000 }); await tap('Criar deck'); await seen('Para pedir').waitFor();
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  const all = [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73].flatMap((n) => ['DLR', 'MEG'].map((c) => `1 Card ${c} ${n}`));
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill(all.join('\n'));
  await tapSeen('Lista de desejos'); await tap('Procurar cartas'); await page.getByText('encontradas', { exact: false }).waitFor({ timeout: 10000 });
  await tap('Adicionar à lista de desejos'); await page.getByText('Importação concluída').waitFor(); await tap('OK');
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await tap('Pedir cartas'); await seen('PROCURO').waitFor(); await seen('Filtrar').waitFor();
  const total = Number((await seen(/^Imagem 1 de/).innerText()).match(/· (\d+)/)[1]);
  if (total < 28) throw new Error('a long list was expected: ' + total);
  const tiles = () => page.getByLabel(/ na lista$/).filter({ visible: true }).count();
  if ((await tiles()) > 9) throw new Error('more than one image drawn: ' + (await tiles()));
  await seen('Ver e editar o texto todo').waitFor();
  await tapSeen('Próxima'); await seen(/^Imagem 2 de/).waitFor(); await shot('46-share-long');
  const label = (t) => page.getByLabel(t, { exact: true }).filter({ visible: true }).last();
  await tapSeen('Filtrar'); await seen('Quais cartas vão').waitFor(); await seen('DECKS').waitFor(); await shot('46-share-filter-panel');
  // One Pokémon.
  await label('Pokémon Umbreon').click(); await seen(/^2 de \d+ cartas/).waitFor();
  await tapSeen('Fechar'); await seen(/^Vão 2 de/).waitFor(); await shot('46-share-filtered');
  let text = await page.locator('textarea').last().inputValue();
  if (!/Umbreon/.test(text) || /Sableye/.test(text)) throw new Error('text of the filtered list: ' + text);
  await label('Remover o filtro Umbreon').click(); await seen(/^Imagem 1 de/).waitFor();
  // A deck, then a type nothing in it has.
  await tapSeen('Filtrar'); await label('Deck Para pedir').click(); await tapSeen('Fechar'); await seen(/^Vão \d+ de/).waitFor();
  const inDeck = Number((await seen(/^Vão \d+ de/).innerText()).match(/\d+/)[0]);
  if (inDeck !== 3) throw new Error('cards of the deck: ' + inDeck);
  await tapSeen('Filtrar'); await label('Pokémon de Água').click(); await tapSeen('Fechar'); await seen('Nenhuma carta passa nos filtros').waitFor();
  await tapSeen('Limpar os filtros'); await seen(/^Imagem 1 de/).waitFor();
  // Every image is made, one after the other, and the text goes to the clipboard.
  await page.evaluate(() => { globalThis.__SHARED__ = []; });
  await tapSeen('Outros apps'); await seen(/^Preparando a imagem \d+ de/).waitFor(); await seen('A mensagem foi copiada: cole na conversa depois das imagens.').waitFor({ timeout: 60000 });
  const sent = await page.evaluate(() => globalThis.__SHARED__);
  const count = Math.ceil(total / 9);
  if (sent.length !== 1 || sent[0].length !== count || sent[0].some((text, i) => !text.includes(`Imagem ${i + 1} de ${count}`))) throw new Error('images sent: ' + JSON.stringify(sent) + ' for ' + total);
  await seen(/^Imagem 1 de/).waitFor();
  // Stopped halfway, nothing is sent.
  await tapSeen('Outros apps'); await tapSeen('Parar'); await seen('Parar').waitFor({ state: 'detached' }); await page.waitForTimeout(500);
  if ((await page.evaluate(() => globalThis.__SHARED__.length)) !== 1) throw new Error('sent after it was stopped');
});

await step('47-one-search', async () => {
  // Cards and expansions answer to the same field: by name in any of the two languages, and by the code.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await tap('Buscar');
  const input = page.getByPlaceholder('Carta, expansão ou código').filter({ visible: true }).last();
  const hit = (name) => page.getByLabel(`Abrir a expansão ${name}`, { exact: true }).filter({ visible: true }).last();
  await input.fill('megaevo'); await hit('Megaevolução').waitFor(); await shot('47-set-by-name');
  await input.fill('dlr'); await hit('Delta Reign').waitFor(); await seen('A expansão que você digitou está aqui em cima.').waitFor();
  await hit('Delta Reign').click(); await seen('Sableye').first().waitFor(); await shot('47-set-open');
  if ((await input.inputValue()) !== '') throw new Error('the field should be empty inside the expansion');
  await input.fill('Umbreon'); await seen('Umbreon').first().waitFor();
  if (await page.getByLabel(/^Abrir a expansão/).filter({ visible: true }).count()) throw new Error('no expansion is called Umbreon');
});

await step('48-card-from-picture', async () => {
  // The page of a card opens from the picture that was pressed, and shows its own picture in the end.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await tap('Buscar');
  await page.getByPlaceholder('Carta, expansão ou código').filter({ visible: true }).last().fill('Umbreon'); await seen('Umbreon').waitFor(); await page.waitForTimeout(600);
  await page.evaluate(() => {
    globalThis.__FLIGHT__ = [];
    let left = 90;
    const look = () => {
      const el = document.querySelector('[data-testid="card-flight"]');
      if (el) { const b = el.getBoundingClientRect(); globalThis.__FLIGHT__.push([b.x, b.y, b.width].map(Math.round)); }
      if (left--) requestAnimationFrame(look);
    };
    look();
  });
  const name = await seen('Umbreon').boundingBox(); await seen('Umbreon').click(); await page.waitForTimeout(1200);
  const hero = page.getByLabel('Ampliar carta').filter({ visible: true }).last();
  const end = await hero.boundingBox();
  const path = await page.evaluate(() => globalThis.__FLIGHT__);
  if (path.length < 3) throw new Error('the picture did not travel: ' + JSON.stringify(path));
  const [first, last] = [path[0], path[path.length - 1]];
  if (Math.abs(first[1] + 170 - name.y) > 60 || Math.abs(last[1] - end.y) > 12 || Math.abs(last[2] - end.width) > 8) throw new Error(`from ${first} to ${last}, page at ${JSON.stringify(end)}`);
  if ((await hero.evaluate((el) => getComputedStyle(el).opacity)) !== '1' || (await page.getByTestId('card-flight').count())) throw new Error('the picture of the page should be back');
});

await step('49-standard-deck', async () => {
  // A deck only takes what can be played: a card by its mark, or an old print of one that was reprinted.
  sets.unshift({ id: 'swsh1', name: 'Sword & Shield', cardCount: { total: 216, official: 202 } });
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('tcgdex:') && !k.includes('/cards/')) localStorage.removeItem(k); });
  const open = async (what) => {
    await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
    await page.getByText('Importar lista', { exact: true }).last().click();
    await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill(what); await tap('Procurar cartas');
    await page.getByText('encontrada', { exact: false }).first().waitFor({ timeout: 10000 });
  };
  await open("2 Sableye SSH 62\n3 Boss's Orders SSH 65"); await tapSeen('Na coleção'); await tap('Adicionar à coleção'); await page.getByText('Importação concluída').waitFor(); await tap('OK');
  await open('# Deck: Rotação\n1 Ultra Ball DLR 64'); await tap('Criar deck'); await seen('Adicionar cartas').waitFor(); await tapSeen('Adicionar cartas');
  const label = (text) => page.getByLabel(text, { exact: true }).filter({ visible: true }).last();
  const input = page.getByPlaceholder('Carta, expansão', { exact: false }).filter({ visible: true }).last();
  const count = (n) => page.getByLabel(new RegExp(`^Rotação: ${n} de 60`)).filter({ visible: true }).last().waitFor();
  await count(1);
  await input.fill('Dubwool'); await seen('Nenhuma carta válida no Standard').waitFor(); await shot('49-none-legal');
  await input.fill('SSH 1'); await seen('Fora do Standard').waitFor(); await shot('49-out');
  // An old Trainer the person has is the print shown, though the format has newer ones.
  await input.fill("Boss's"); await seen('SSH 065', false).waitFor(); await page.getByLabel('Coleção 3', { exact: true }).filter({ visible: true }).first().waitFor(); await seen('1 carta').waitFor(); await shot('49-old-trainer');
  await input.fill('SSH 1'); await seen('Fora do Standard').waitFor();
  await tapSeen('Mostrar mesmo assim'); await seen('SSH 001', false).waitFor();
  await tapSeen('Standard'); await seen('Fora do Standard').waitFor();
  await input.fill('SSH 62'); await seen('SSH 062', false).waitFor();
  // The prints of three expansions, with their foil and stamped ones, are one card, shown in the print the person has.
  const versions = () => page.getByLabel(/^Ver as \d+ versões de Sableye/).filter({ visible: true }).last();
  await input.fill('Sableye'); await versions().waitFor(); await seen('1 carta').waitFor(); await seen('SSH 062', false).waitFor(); await shot('49-grouped');
  // By the code, which only the result shows: once in the deck, the name is in the tray too.
  const result = () => seen('SSH 062', false);
  await result().click(); await count(2); await result().click(); await count(3);
  // The sheet opens on as many prints as its button says.
  await page.waitForTimeout(800);
  const said = (await versions().getAttribute('aria-label')).match(/\d+/)[0];
  await versions().click(); await seen(`${said} versões. `, false).waitFor(); await seen('2 no deck').waitFor(); await seen('DLR 062', false).waitFor(); await page.waitForTimeout(400); await shot('49-versions');
  await seen('DLR 062', false).click(); await seen('Sableye: 2 cópias trocadas para DLR 062').waitFor(); await count(3);
  const held = () => page.evaluate(() => JSON.parse(localStorage.getItem('pokedeck-store-v1')).state.decks.find((d) => d.name === 'Rotação').cards.map((c) => `${c.qty} ${c.cardId}`).sort().join(', '));
  await page.waitForTimeout(1200);
  if ((await held()) !== '1 me05-064, 2 me05-062') throw new Error('the copies should change print: ' + (await held()));
  await tapSeen('Desfazer'); await page.waitForTimeout(1200);
  if ((await held()) !== '1 me05-064, 2 swsh1-062') throw new Error('undo should bring the print back: ' + (await held()));
  // Each print by itself, and the choice stays.
  await label('Mostrar cada versão solta').click(); await seen('Prize Pack 9 · Foil').waitFor(); await seen('Reverse foil').first().waitFor(); await label('Agrupar as versões da mesma carta').click(); await seen('1 carta').waitFor();
  // The expansions keep the format too, and back returns to every card.
  await label('Limpar').click(); await label('Procurar por expansão').click(); if (await seen('Séries').count()) await tapSeen('Megaevolução');
  await seen('Delta Reign').waitFor(); if (await seen('Sword & Shield').count()) throw new Error('an expansion out of Standard is offered');
  await shot('49-sets'); await tapSeen('Delta Reign'); await seen('Umbreon').waitFor();
  await tapSeen('Pronto'); await seen('Adicionar cartas').waitFor(); if (await page.getByText('Fora do Standard', { exact: false }).filter({ visible: true }).count()) throw new Error('an old print with a reprint is legal');
  await shot('49-deck');
  // The search has the same button, and starts with each print apart.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await tap('Buscar');
  await page.getByPlaceholder('Carta, expansão ou código').filter({ visible: true }).last().fill('Sableye'); await seen('SSH 062', false).waitFor();
  await label('Agrupar as versões da mesma carta').click(); await seen('1 carta').waitFor(); await page.getByLabel(/^Ver as \d+ versões de Sableye/).filter({ visible: true }).last().click(); await page.waitForTimeout(600); await shot('49-search-versions');
  sets.shift();
});

await step('50-deck-prints', async () => {
  // A deck shows the print each copy is: the ones the person has, or the ones chosen for it.
  const open = async (what) => {
    await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
    await page.getByText('Importar lista', { exact: true }).last().click();
    await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill(what); await tap('Procurar cartas');
    await page.getByText('encontrada', { exact: false }).first().waitFor({ timeout: 10000 });
  };
  await open('2 Umbreon DLR 63 (selo: Prize Pack Series Eight) (foil)'); await tapSeen('Na coleção'); await tap('Adicionar à coleção'); await page.getByText('Importação concluída').waitFor(); await tap('OK');
  await open('# Deck: Versões\n3 Umbreon DLR 63'); await tap('Criar deck'); await seen('Adicionar cartas').waitFor();
  await seen('Prize Pack 8 · Foil').waitFor(); await seen('2x').waitFor(); await shot('50-deck-owned');
  const line = async () => { await page.waitForTimeout(1200); return page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('pokedeck-store-v1')).state.decks.find((d) => d.name === 'Versões').cards)); };
  const is = async (want) => { const got = await line(); if (got !== JSON.stringify(want)) throw new Error(`deck: ${got}, want ${JSON.stringify(want)}`); };
  await is([{ cardId: 'me05-063', qty: 3 }]);
  // In the search every print is there, and a tap puts that one in.
  await tapSeen('Adicionar cartas');
  await page.getByPlaceholder('Carta, expansão', { exact: false }).filter({ visible: true }).last().fill('Umbreon');
  await page.getByLabel('Mostrar cada versão solta', { exact: true }).filter({ visible: true }).last().click();
  await seen('Prize Pack 8 · Foil').waitFor(); await shot('50-deck-search'); await seen('Prize Pack 8 · Foil').click();
  await is([{ cardId: 'me05-063', qty: 4, prints: { 'me05-063': 1, 'me05-063~pp8f': 3 } }]);
  await seen('Prize Pack 8 · Foil').click(); await seen('Umbreon já tem 4 cópias no deck, o máximo pelas regras.').waitFor();
  await page.getByLabel('Agrupar as versões da mesma carta', { exact: true }).filter({ visible: true }).last().click();
  await tapSeen('Pronto'); await seen('Adicionar cartas').waitFor(); await seen('3x').waitFor();
  // The list for the game has the card once, whatever its prints.
  await tapSeen('Exportar ou compartilhar'); await tapSeen('Copiar para o TCG Live'); await page.waitForTimeout(300);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  if ((copied.match(/Umbreon/g) ?? []).length !== 1 || !copied.includes('4 Umbreon DLR')) throw new Error('list for the game: ' + copied);
  // Another print, picked by hand.
  await page.getByLabel('Umbreon no deck').filter({ visible: true }).first().click(); await tapSeen('Trocar por outra versão');
  const print = page.getByLabel('Umbreon DLR 063 Prize Pack 8 · Foil', { exact: true }).filter({ visible: true }).last();
  await print.waitFor({ timeout: 10000 }); await shot('50-deck-picker'); await print.click(); await seen('4x').waitFor();
  await is([{ cardId: 'me05-063', qty: 4, prints: { 'me05-063~pp8f': 4 } }]);
  // A Trainer whose card was never read, only its print, still goes to its own section of the list.
  // The saved data is changed from an empty page, where the app does not write over it.
  await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<p>blank</p>' })); await page.goto('http://localhost:8099/blank.html');
  await page.evaluate(() => {
    const key = 'pokedeck-store-v1'; const saved = JSON.parse(localStorage.getItem(key)); const { cards, decks } = saved.state;
    const { category, trainerType, detailed, ...brief } = cards['me05-064']; cards['me05-064'] = brief;
    cards['me05-064~pp9'] = { ...brief, id: 'me05-064~pp9', origin: 'me05-064', stamp: 'Prize Pack Series Nine' };
    decks.push({ id: 'live', name: 'Seções', cards: [{ cardId: 'me05-064', qty: 1, prints: { 'me05-064~pp9': 1 } }], createdAt: 1, updatedAt: Date.now() });
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await page.getByRole('tab', { name: 'Decks' }).click();
  await seen('formato Standard', false).waitFor(); await page.waitForTimeout(500); await tapSeen('Seções'); await tapSeen('Exportar ou compartilhar'); await tapSeen('Copiar para o TCG Live'); await seen('Lista copiada. Cole em Importar no TCG Live.').waitFor();
  const sections = await page.evaluate(() => navigator.clipboard.readText());
  if (!/^Trainer: 1\n1 Ultra Ball/m.test(sections) || /Pokémon:/.test(sections)) throw new Error('sections: ' + sections); await shot('50-deck-chosen');
});

await step('51-trade-binder', async () => {
  // The trade binder is there without being made, and fills itself with what is marked for trade or sale.
  const open = async () => { await page.goto('http://localhost:8099/binders'); await tapSeen('Troca e venda'); await page.getByText('Fichário · Automático').filter({ visible: true }).last().waitFor(); };
  await open();
  await page.getByLabel('Adicionar cartas').filter({ visible: true }).last().click();
  await seen('Adicionar para troca').waitFor();
  for (const name of ['Zoroark', 'Zorua']) {
    await page.getByPlaceholder('Carta, expansão ou código').filter({ visible: true }).last().fill(name);
    await seen(name).waitFor(); await page.waitForTimeout(600);
    const cell = await seen(name).boundingBox();
    await page.mouse.click(cell.x + 20, cell.y - 60);
    await page.getByText(new RegExp(`${name}: 1 para troca`)).filter({ visible: true }).last().waitFor();
  }
  await open();
  const total = async () => (await page.getByText(/^\d+ cartas? · \d+ cópias?$/).filter({ visible: true }).last().textContent());
  const before = await total();
  await shot('51-trade-binder-open');
  const spot = await seen('Zoroark').boundingBox();
  await page.mouse.move(spot.x + spot.width / 2, spot.y + spot.height / 2); await page.mouse.down(); await page.waitForTimeout(600); await page.mouse.up();
  await seen('Remover da troca').waitFor(); await shot('51-trade-binder-menu');
  await tapSeen('Remover da troca'); await page.waitForTimeout(500);
  const after = await page.getByText(/^\d+ cartas? · \d+ cópias?$/).filter({ visible: true }).last().textContent();
  if (before === after) throw new Error('the card taken off the trade is still in the binder: ' + after);
  await tapSeen('Desfazer'); await page.waitForTimeout(400);
  if ((await total()) !== before) throw new Error('undo did not bring the card back');
  await tapSeen('Enviar cartas para troca'); await seen('Para troca').waitFor();
  // The list goes in the order of the pockets (Pokédex: Zorua first), not by name.
  const sent = await page.locator('textarea').filter({ visible: true }).last().inputValue();
  if (!(sent.indexOf('Zorua') >= 0 && sent.indexOf('Zorua') < sent.indexOf('Zoroark'))) throw new Error('the list is not in the order of the binder: ' + sent);
});

await step('52-league-print', async () => {
  // The league print of Colress's Tenacity: found by its name and in its expansion, and marked from there.
  sets.unshift({ id: 'sv06.5', name: 'Shrouded Fable', cardCount: { total: 99, official: 64 } });
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('tcgdex')) localStorage.removeItem(k); });
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await page.getByRole('tab', { name: 'Buscar' }).click();
  const field = page.getByPlaceholder('Carta, expansão ou código').filter({ visible: true }).last();
  // Grouped, the print is behind the card with the others; loose, it is in the list by itself.
  await field.fill('Colress'); await seen('SFA 057', false).waitFor({ timeout: 10000 });
  const group = page.getByLabel('Agrupar as versões da mesma carta', { exact: true }).filter({ visible: true }).last();
  const loose = page.getByLabel('Mostrar cada versão solta', { exact: true }).filter({ visible: true }).last();
  if (await group.count()) await group.click();
  await seen('3 versões').click(); await seen('Play! Pokémon · Reverse foil').waitFor(); await shot('52-league-sheet'); await page.keyboard.press('Escape');
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await page.getByRole('tab', { name: 'Buscar' }).click();
  await field.fill('Colress'); await loose.click();
  for (const words of ['Colress', 'Tenacidade do Colress', 'SFA 57']) {
    await field.fill(words); await shot('52-search-' + words.replace(/ /g, '-')); await seen('Play! Pokémon · Reverse foil').waitFor({ timeout: 10000 });
  }
  await shot('52-league-search');
  await seen('Play! Pokémon · Reverse foil').click(); await seen('Selo Play! Pokémon · Reverse foil').waitFor(); await shot('52-league-card');
  await page.getByLabel('toque para abrir a expansão', { exact: false }).or(page.getByLabel('Abrir a expansão Shrouded Fable')).filter({ visible: true }).last().click();
  // Open, the expansion still has it, and a tap marks it.
  await seen('Play! Pokémon · Reverse foil').waitFor({ timeout: 10000 }); await seen('1 com selo, fora desta conta', false).waitFor(); await shot('52-league-expansion');
  await tapSeen('Marcar rápido'); await seen('Play! Pokémon · Reverse foil').click(); await seen('Tenacidade do Colress: 1 na coleção', false).waitFor();
  await page.waitForTimeout(1200);
  const owned = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('pokedeck-store-v1')).state.owned).filter((o) => o.cardId.startsWith('sv06.5')).map((o) => `${o.qty} ${o.cardId} ${o.lang}`).join());
  if (owned !== '1 sv06.5-057~playpokmonr PT') throw new Error('league print marked: ' + owned);
});

await step('90-import-no-answer', async () => {
  // A card the internet failed for is not "not found": it is asked again, by itself and then by the button.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('1 Zoroark\n1 Murkrow DLR 67\n1 Naoexiste');
  dropped = 'Zoroark';
  await tap('Procurar cartas'); await seen('A internet falhou ao procurar:').waitFor({ timeout: 15000 });
  await seen('1 de 3 encontradas').waitFor(); await seen('Não encontrei:').waitFor(); await shot('90-no-answer');
  dropped = '';
  await tapSeen('Tentar de novo'); await seen('2 de 3 encontradas').waitFor({ timeout: 10000 });
  if (await page.getByText('A internet falhou', { exact: false }).filter({ visible: true }).count()) throw new Error('the notice should be gone');
});

await step('91-import-name-and-code', async () => {
  // The name says one card and the code another: the person chooses which one goes in.
  const owned = (id) => page.evaluate((x) => { const s = JSON.parse(localStorage.getItem('pokedeck-store-v1')).state; const o = Object.values(s.owned).filter((c) => c.cardId === x); return `${o.reduce((a, c) => a + c.qty, 0)}/${o.reduce((a, c) => a + c.trade, 0)}/${s.states[x]?.want ?? 0}`; }, id);
  const open = async (text) => {
    await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
    await page.getByText('Importar lista', { exact: true }).last().click();
    await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill(text); await tap('Procurar cartas');
  };
  const before = [await owned('me05-67'), await owned('me05-62')];
  await open('2 Sableye DLR 67\n1 Corvo Noturno DLR 67');
  await seen('O nome não bate com o código. Qual carta entra?').waitFor({ timeout: 15000 });
  await seen('Troca').click(); await seen('Adicionar para troca').waitFor();
  await seen('Lista de desejos').click(); await seen('Adicionar à lista de desejos').waitFor(); await shot('91-name-and-code');
  await page.getByText(/^Sableye /).filter({ visible: true }).first().click(); await seen('Deixar de fora').click(); await seen('1 de 2 encontradas').waitFor();
  await seen('Adicionar à lista de desejos').click(); await seen('1 carta adicionada à lista de desejos.').waitFor(); await tap('OK'); await page.waitForTimeout(1200);
  const after = [await owned('me05-67'), await owned('me05-62')];
  if (after[0] !== before[0]) throw new Error(`the card of the code went in: ${before} -> ${after}`);
  // The Portuguese name of a card is not a wrong name.
  await open('1 Ordens do Chefe DLR 65'); await seen('1 de 1 encontradas').waitFor({ timeout: 15000 });
  if (await seen('O nome não bate', false).count()) throw new Error('a Portuguese name was taken for another card');
});

await step('53-coming', async () => {
  const saved = async () => { await page.waitForTimeout(1200); return page.evaluate(() => JSON.parse(localStorage.getItem('pokedeck-store-v1')).state); };
  const counts = async (id) => { const s = await saved(); return `${s.states[id]?.want ?? 0} ${s.states[id]?.coming ?? 0} ${Object.values(s.owned).reduce((a, o) => a + (o.cardId === id ? o.qty : 0), 0)}`; };
  const is = async (id, want, when) => { const got = await counts(id); if (got !== want) throw new Error(`${when}: ${id} has ${got}, want ${want}`); };
  const home = async () => { await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); };
  const bring = async (text) => {
    await page.getByText('Importar lista', { exact: true }).last().click();
    await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill(text); await tap('Procurar cartas');
    await page.getByText('encontrada', { exact: false }).first().waitFor({ timeout: 10000 });
  };
  // A clean count for the two cards of this step.
  await home(); await saved();
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('pokedeck-store-v1')); for (const id of ['me05-072', 'me01-072', 'me05-073']) { for (const k of Object.keys(s.state.owned)) if (s.state.owned[k].cardId.startsWith(id)) delete s.state.owned[k]; if (s.state.states[id]) s.state.states[id].want = 0; } localStorage.setItem('pokedeck-store-v1', JSON.stringify(s)); });
  await home(); await bring('4 Deino DLR 72'); await tapSeen('Lista de desejos'); await tap('Adicionar à lista de desejos'); await page.getByText('Importação concluída').waitFor(); await tap('OK');
  await is('me05-072', '4 0 0', 'wished');
  await home(); await bring('# Deck: A caminho\n3 Deino DLR 72\n1 Hydreigon DLR 73'); await tap('Criar deck'); await seen('Adicionar cartas').waitFor();
  await page.getByLabel('Deino no deck').filter({ visible: true }).first().click(); await tapSeen('Já comprei, está a caminho');
  await is('me05-072', '1 3 0', 'bought for the deck'); await seen(/^3 a caminho( · marcar)?$/).waitFor(); await shot('53-deck');
  // What was bought is not asked for again.
  await send('Pedir as faltantes (1)'); await seen('Já comprei estas cartas').scrollIntoViewIfNeeded(); await shot('53-share');
  await tapSeen('Já comprei estas cartas'); await tapSeen('Já comprei');
  await seen('Cartas a caminho').waitFor(); await is('me05-073', '0 1 0', 'bought from the list');
  await seen('4 cópias compradas', false).waitFor(); await shot('53-screen');
  // One of three arrives, and the undo sends it back.
  const arrived = async () => { await page.getByLabel('Deino: chegou').filter({ visible: true }).click(); await tapSeen('Só 1'); };
  await arrived(); await is('me05-072', '1 2 1', 'one arrived');
  await tapSeen('Desfazer'); await is('me05-072', '1 3 0', 'undone');
  await page.getByText('Deino, 3 a caminho').count();
  await tapSeen('Chegaram todas'); await seen('Chegaram todas?').waitFor(); await tapSeen('Chegaram todas');
  await is('me05-072', '1 0 3', 'all arrived'); await is('me05-073', '0 0 1', 'all arrived');
  await seen('Nenhuma carta a caminho').waitFor(); await shot('53-empty');
  // Each tap on a card of the search says on the card how many are on their way.
  await tapSeen('Adicionar carta'); await page.getByPlaceholder('Nome ou código', { exact: false }).filter({ visible: true }).last().fill('Absol');
  const absol = page.getByLabel(/^Absol DLR 069/).filter({ visible: true }).last();
  await absol.click(); await seen('1 a caminho').waitFor(); await absol.click(); await seen('2 a caminho').waitFor(); await shot('53-add');
  // Marked on the page of the card, it shows on the cards and on the counter of the collection.
  await home(); await bring('2 Hydreigon DLR 73'); await tapSeen('A caminho'); await tap('Marcar como a caminho'); await page.getByText('Importação concluída').waitFor(); await tap('OK');
  await home(); await shot('53-home'); await tap('Coleção'); await seen('Hydreigon').scrollIntoViewIfNeeded(); await shot('53-collection');
  // In the sheet of a held card the buttons stay where they are, so a second tap on + is one more copy.
  const hold = async (name) => { const b = await seen(name).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y - 60); await page.mouse.down(); await page.waitForTimeout(500); await page.mouse.up(); await seen('Abrir a carta').waitFor(); };
  await hold('Deino'); await seen('Comprei, não chegou').waitFor();
  const plus = page.getByLabel('Aumentar a caminho').filter({ visible: true }).last();
  await page.waitForTimeout(500); const at = await plus.boundingBox();
  for (const _ of [1, 2]) { await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2); await page.waitForTimeout(250); }
  await is('me05-072', '0 2 3', 'two taps on +');
  if ((await plus.boundingBox()).y !== at.y) throw new Error('the counters moved');
  await shot('53-sheet'); await tapSeen('Marcar que as 2 chegaram'); await is('me05-072', '0 0 5', 'arrived from the sheet');
  await tapSeen('Desfazer'); await is('me05-072', '0 2 3', 'arrival undone');
  await seen('Hydreigon').click(); await seen('Chegaram as 2').waitFor(); await shot('53-card');
});
await step('54-whats-new-once', async () => {
  // Leaving with the back button counts as having read it.
  const seenV3 = (value) => page.evaluate((v) => { const s = JSON.parse(localStorage.getItem('pokedeck-store-v1')); if (v !== undefined) s.state.settings.seenV3 = v; localStorage.setItem('pokedeck-store-v1', JSON.stringify(s)); return s.state.settings.seenV3; }, value);
  await seenV3(false);
  await page.goto('http://localhost:8099/'); await seen('O que mudou').waitFor({ timeout: 8000 }); await page.waitForTimeout(1200);
  await page.goBack(); await page.waitForTimeout(1200);
  if (!(await seenV3())) throw new Error('going back did not count as seen');
  if (errors.some((e) => e.startsWith('PAGEERROR'))) throw new Error('leaving the screen broke: ' + errors.find((e) => e.startsWith('PAGEERROR')));
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor(); await page.waitForTimeout(1200);
  if (await seen('O que mudou').count()) throw new Error('shown again');
});

await step('55-share-whole-collection', async () => {
  // The whole collection is what the person has: a card only on the wish list is not offered, and the menu says how many go.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('pokedeck-store-v1')); const one = Object.values(s.state.cards)[0];
    s.state.cards['me05-999'] = { ...one, id: 'me05-999', number: '999', name: 'So Desejo' }; s.state.states['me05-999'] = { want: 1, lists: [], addedAt: 1 };
    localStorage.setItem('pokedeck-store-v1', JSON.stringify(s));
  });
  await page.goto('http://localhost:8099/collection'); await seen('Enviar').click(); await page.waitForTimeout(500);
  await page.getByText(/^Imagem e mensagem das \d+ na coleção$/).filter({ visible: true }).last().click(); await seen('TENHO').waitFor();
  if (await seen('PROCURO').count()) throw new Error('the image asks for cards the person has');
  if (await seen('So Desejo').count()) throw new Error('a card on the wish list is offered');
});

await step('56-insights', async () => {
  // Money and matches are written down in two sheets, and the charts and the account follow them.
  await page.goto('http://localhost:8099/insights'); await seen('Valor ao longo do tempo').waitFor(); await shot('56-value');
  const records = () => page.evaluate(() => JSON.parse(localStorage.getItem('pokedeck-records-v1')).state);
  const tab = (name) => page.getByRole('tab', { name, exact: true }).filter({ visible: true }).last().click();
  await tab('Gastos'); await seen('Registrar gasto ou venda').click();
  await tapSeen('Salvar'); await seen('Escreva o valor, como 24,90.').waitFor();
  await page.getByLabel('Quanto, em reais').fill('100,50'); await page.getByLabel('Frete junto').fill('20'); await tapSeen('Salvar');
  await seen('Para onde foi o dinheiro').waitFor(); await shot('56-money');
  const money = (await records()).money.map((m) => [m.kind, m.amount]);
  if (JSON.stringify(money) !== '[["cards",100.5],["shipping",20]]') throw new Error(JSON.stringify(money));
  await tab('Torneios'); await seen('Registrar torneio').click();
  await page.getByLabel('Oponente: Dragapult ex').click(); await page.getByLabel('Rodada 1: Vitória').click();
  // Without a deck of their own the name is asked for, next to the button.
  await seen('Outro').click(); await tapSeen('Salvar torneio'); await seen('Falta o deck, no começo do painel.').waitFor();
  await page.getByLabel('Nome do deck').fill('Emprestado'); await tapSeen('Salvar torneio');
  await seen('Você venceu 100%').waitFor(); await shot('56-tournaments');
  const [t] = (await records()).tournaments;
  if (t.rounds.length !== 1 || t.rounds[0].foe !== 'Dragapult ex' || t.rounds[0].result !== 'win') throw new Error(JSON.stringify(t));
  // What is erased can be taken back for a few seconds.
  await seen('Emprestado').click(); await tapSeen('Apagar'); await seen('Torneio apagado').waitFor();
  if ((await records()).tournaments.length) throw new Error('the tournament was not erased');
  await tapSeen('Desfazer'); await seen('Você venceu 100%').waitFor();
  if (JSON.stringify((await records()).tournaments) !== JSON.stringify([t])) throw new Error('the tournament did not come back as it was');
  await tab('Cartas'); await page.waitForTimeout(300); await shot('56-cards');
});

await step('60-binder-drag', async () => {
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('# Fichário: Arrastar\n# Bolsos: 2x2\n1 Inkay DLR 60\n1 Sableye DLR 62\n1 Umbreon DLR 63\n1 Murkrow DLR 67\n1 Absol DLR 69\n1 Zorua DLR 70');
  await tap('Procurar cartas'); await page.getByText('6 de 6 encontradas').waitFor({ timeout: 10000 });
  await tap('Criar o fichário'); await tap('Abrir fichário'); await seen('Página 1 de 2').waitFor({ timeout: 8000 });
  await tap('Organizar'); await page.waitForTimeout(300);
  const center = async (name) => { const b = await seen(name).boundingBox(); return { x: b.x + b.width / 2, y: b.y + 60 }; };
  const lift = async (name) => { const at = await center(name); await page.mouse.move(at.x, at.y); await page.mouse.down(); await page.waitForTimeout(450); await page.getByTestId('held-pocket').waitFor(); return at; };
  const drop = async (toast) => { await page.mouse.up(); await seen(toast).waitFor(); await page.getByTestId('held-pocket').waitFor({ state: 'detached' }); };
  const order = async (want) => {
    await page.waitForTimeout(300); await send('Copiar lista do fichário'); await page.waitForTimeout(300);
    const text = await page.evaluate(() => navigator.clipboard.readText());
    const got = text.split('\n').filter((l) => /^(\[|\(vago)/.test(l)).map((l) => (l.startsWith('(') ? '_' : l.split(' ').slice(-3)[0])).join(' ');
    if (got !== want) throw new Error(`pockets: ${got}, expected ${want}`);
    await page.getByText('Pedir as que faltam (WhatsApp)').waitFor({ state: 'detached' });
  };
  // Within the page, straight down: the screen must not scroll away with the finger.
  const down = await center('Umbreon'); await lift('Inkay');
  await page.mouse.move(down.x, down.y, { steps: 8 }); await shot('60-dragging'); await drop('Bolso movido');
  // Taken back, while the note is there.
  await tapSeen('Desfazer'); await order('Inkay Sableye Umbreon Murkrow Absol Zorua');
  // To the next page: the card waits at the side, the page turns, and it goes into the pocket it is left on.
  const left = await center('Inkay'); await lift('Sableye');
  await page.mouse.move(384, left.y, { steps: 8 }); await seen('Página 2 de 2').waitFor();
  await page.mouse.move(left.x, left.y, { steps: 8 }); await page.waitForTimeout(400); await shot('60-other-page'); await drop('Bolso movido');
  await order('Inkay Umbreon Murkrow Absol Sableye Zorua');
  // Changing places, and a free pocket past the last card. The last pocket of the page is the free one.
  await tapSeen('Trocar de lugar');
  const from = await lift('Zorua'); await page.mouse.move(from.x, from.y + 240, { steps: 8 }); await drop('Bolsos trocados de lugar');
  await order('Inkay Umbreon Murkrow Absol Sableye _ _ Zorua');
  // Back to the first page.
  await lift('Sableye'); await page.mouse.move(6, left.y, { steps: 8 }); await seen('Página 1 de 2').waitFor();
  await page.mouse.move(left.x, left.y, { steps: 8 }); await drop('Bolsos trocados de lugar');
  await order('Sableye Umbreon Murkrow Absol Inkay _ _ Zorua');
  // Held and let go without moving only picks the pocket.
  await lift('Sableye'); await page.mouse.up(); await seen('Sableye · bolso 1').waitFor();
  await page.getByText('Concluir organização').filter({ visible: true }).click();
  // Outside the organize mode, holding still opens the shortcuts.
  const at = await center('Umbreon'); await page.mouse.move(at.x, at.y); await page.mouse.down(); await page.waitForTimeout(450); await page.mouse.up();
  await seen('Organizar a partir deste bolso').waitFor();
});

await step('61-binder-drag-far', async () => {
  // A low screen and many pages: the card goes past pages that are not drawn yet, and the screen scrolls to the last row.
  await page.goto('http://localhost:8099/'); await page.getByText('Fichários').first().waitFor();
  await page.getByText('Importar lista', { exact: true }).last().click();
  const cards = ['Inkay DLR 60', 'Sableye DLR 62', 'Umbreon DLR 63', 'Murkrow DLR 67', 'Absol DLR 69', 'Zorua DLR 70', 'Zoroark DLR 71', 'Deino DLR 72', 'Hydreigon DLR 73', 'Honchkrow DLR 68'];
  await page.getByPlaceholder('Cole a lista aqui', { exact: false }).fill('# Fichário: Longe\n# Bolsos: 1x2\n' + cards.map((c) => `1 ${c}`).join('\n'));
  await tap('Procurar cartas'); await page.getByText('10 de 10 encontradas').waitFor({ timeout: 10000 });
  await tap('Criar o fichário'); await tap('Abrir fichário'); await seen('Página 1 de 5').waitFor({ timeout: 8000 });
  await tap('Organizar'); await page.waitForTimeout(300);
  const box = await seen('Inkay').boundingBox();
  const x = box.x + box.width / 2; const y = box.y + 20;
  await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(450);
  await page.mouse.move(386, y, { steps: 6 }); await seen('Página 5 de 5').waitFor();
  if (!(await page.locator('[data-testid="held-pocket"]').count())) throw new Error('the card was let go on the way');
  // Waiting at the bottom of the screen brings the second pocket of the page up to the card.
  await page.mouse.move(x, 838, { steps: 6 }); await page.waitForTimeout(1500); await shot('61-scrolled');
  await page.mouse.up(); await seen('Bolso movido').waitFor(); await page.waitForTimeout(300);
  await send('Copiar lista do fichário'); await page.waitForTimeout(300);
  const lines = (await page.evaluate(() => navigator.clipboard.readText())).split('\n').filter((l) => l.startsWith('['));
  if (!lines[9].includes('Inkay') || !lines[0].includes('Sableye')) throw new Error('order: ' + lines.join(' / '));
});


await step('57-drive', async () => {
  // A Drive made up here: the app connects, sends a copy by a tap, and restores it over a later change.
  const files = [];
  let expired = false;
  await page.addInitScript(() => { globalThis.__DRIVE_TOKEN__ = () => 'k'; });
  await page.route('https://www.googleapis.com/**', (route) => {
    const req = route.request();
    const u = new URL(req.url());
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'location' };
    const say = (body, more) => route.fulfill({ status: 200, contentType: 'application/json', headers: { ...headers, ...more }, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (expired) return route.fulfill({ status: 401, headers, body: '{}' });
    const add = (f) => { files.push({ id: `f${files.length}`, createdTime: new Date().toISOString(), ...f }); return say({ id: files.at(-1).id }); };
    if (u.pathname.startsWith('/upload') && req.method() === 'PATCH') { files.find((f) => u.pathname.endsWith(`/${f.id}`)).bytes = req.postDataBuffer(); return say({}); }
    if (u.pathname.startsWith('/upload')) return say({}, { location: `https://www.googleapis.com/session?m=${encodeURIComponent(req.postData())}` });
    if (u.pathname === '/session') return add({ ...JSON.parse(u.searchParams.get('m')), bytes: req.postDataBuffer() });
    if (u.pathname.endsWith('/about')) return say({ user: { emailAddress: 'ash@example.com' } });
    if (req.method() === 'POST') return add(JSON.parse(req.postData()));
    if (req.method() === 'PATCH') return say({});
    const kind = u.searchParams.get('q')?.match(/value='([\w-]+)'/)[1];
    if (kind) return say({ files: files.filter((f) => f.appProperties.pokedeck === kind).reverse().map(({ bytes, ...f }) => f) });
    return route.fulfill({ status: 200, headers, body: files.find((f) => u.pathname.endsWith(`/${f.id}`)).bytes });
  });
  const decks = () => page.evaluate(() => JSON.parse(localStorage.getItem('pokedeck-store-v1')).state.decks.map((d) => d.name));
  await page.goto('http://localhost:8099/settings'); await seen('Conectar ao Google Drive').click();
  await seen('Copiar agora').waitFor(); await shot('57-connected');
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('pokedeck-store-v1')); s.state.decks = [{ id: 'dd', name: 'Do Drive', cards: [], createdAt: 1, updatedAt: 1 }]; localStorage.setItem('pokedeck-store-v1', JSON.stringify(s)); });
  await page.reload(); await seen('Copiar agora').click(); await seen('Cópia guardada no Drive.').waitFor();
  if (files.filter((f) => f.appProperties.pokedeck === 'backup').length !== 1) throw new Error('one copy was expected');
  const texts = files.filter((f) => f.appProperties.pokedeck.startsWith('text-')); if (texts.length !== 3 || !texts.some((f) => String(f.bytes).includes('## Do Drive'))) throw new Error('the texts are not in the Drive');
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('pokedeck-store-v1')); s.state.decks = [{ id: 'dx', name: 'Depois', cards: [], createdAt: 1, updatedAt: 1 }]; localStorage.setItem('pokedeck-store-v1', JSON.stringify(s)); });
  await page.reload(); await seen('Ver cópias').click();
  await seen('Cópias no Google Drive').waitFor(); await shot('57-copies');
  await page.getByText(/1 deck · Navegador/).first().click(); await seen('Restaurar esta cópia?').waitFor(); await shot('57-confirm');
  await tapSeen('Restaurar'); await seen('Cópia restaurada').waitFor(); await tapSeen('OK');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('pokedeck-store-v1')).state.decks.some((d) => d.name === 'Do Drive'));
  if ((await decks()).includes('Depois')) throw new Error('the copy did not take the place of what was there');
  // What was on the phone went to the Drive before the exchange.
  if (files.filter((f) => f.appProperties.pokedeck === 'backup').length !== 2) throw new Error('the phone was not copied before the restore');
  expired = true;
  await seen('Copiar agora').click(); await seen('Não foi possível copiar').waitFor(); await tapSeen('OK');
  await seen('Conectar de novo').waitFor(); await shot('57-expired');
  expired = false;
});

console.log([...new Set(errors)].slice(0, 15).join('\n'));
await browser.close();
server.close();
