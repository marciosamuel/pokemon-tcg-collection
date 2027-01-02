// Checks the log of the quotes: why a card got no price, and the text that is copied.
// Run: npm test -- quotelog
import { readFileSync } from 'node:fs';
import type { PageData } from '../src/features/quotes/ligaPage';
import { addEntry, EXCERPTS, LOG_SIZE, logText, pageExcerpt, pageFacts, whyNot, type LogEntry } from '../src/features/quotes/quoteLogText';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};
const has = (name: string, text: string, ...parts: string[]) => eq(name, parts.filter((x) => !text.includes(x)), []);

const bronzong = readFileSync(new URL('./fixtures/liga-bronzong-pbl-064.txt', import.meta.url), 'utf8');
const weedle = readFileSync(new URL('./fixtures/liga-list-weedle-001.txt', import.meta.url), 'utf8');
const uri = 'https://www.ligapokemon.com.br/?view=cards/card&card=x&num=1';
const why = (text: string, more: Partial<Parameters<typeof whyNot>[2]> = {}, data?: PageData, opened = uri) => whyNot(text, text ? { text, data, opened } : undefined, { uri, ...more });

eq('a page that never answered', why(''), { result: 'silent' });
eq('the check of the store', why('www.ligapokemon.com.br\nPerforming security verification'), { result: 'check' });
eq('another card', why('Bronzong (064/084)\nPreço Médio', { label: 'Pikachu (025/084)' }), { result: 'other', detail: 'Bronzong (064/084)' });
eq('a list in place of a card', why(weedle, { label: 'Weedle (001/086)' }), { result: 'list' });
eq('a card the store does not have there', why('Pokemon Marketplace\nItens encontrados\nNenhum item encontrado com a busca realizada.\nMagcargo do Ethan (036/182)'), { result: 'none' });
eq('the regular edition in place of the Prize Pack', why(bronzong, { prizePack: true }), { result: 'pack' });
eq('the card, without a price for the finish', why(bronzong, { label: 'Bronzong (064/084)' }), { result: 'price' });
const data: PageData = {
  code: 'HRT', names: { '0': 'Normal', '3': 'Reverse Foil' }, langs: { '8': 'Português', '2': 'Inglês' },
  price: { '0': { p: '0.16', m: '1.12', g: '7.10' }, '3': { p: '0.75', m: '3.78', g: '7.00' } },
  stock: [{ x: '0', q: 2, l: 8, v: 0.16 }, { x: '0', q: 2, l: 8, v: 0.5 }, { x: '3', q: 3, l: 2, v: 0.75 }],
};
eq('another edition opened by the code of the card', why('Preço Médio', { edition: { code: 'CRI' } }, data, `${uri}&ed=CRI`), { result: 'other', detail: 'edição HRT' });
eq('what the page lists', pageFacts(data), 'Faixas (edição HRT): Normal 0.16/1.12/7.10; Reverse Foil 0.75/3.78/7.00\nAnúncios (3): normal PT NM 2x desde R$ 0,16; reverse EN SP 1x desde R$ 0,75');
eq('nothing of the person goes in the piece of the page', pageExcerpt('Olá, Fulano\nfulano@mail.com\nMinha conta\nWeedle (001/086)\nPreço Médio\nN'), 'Weedle (001/086) | Preço Médio | N');

const e = (i: number, more: Partial<LogEntry> = {}): LogEntry => ({ at: new Date(2027, 0, 1, 10, i % 60).getTime(), card: `Card ${i}`, result: 'price', excerpt: 'x', ...more });
let log: LogEntry[] = [];
for (let i = 0; i < LOG_SIZE + 5; i++) log = addEntry(log, e(i));
eq('only the latest attempts are kept, the newest first', [log.length, log[0].card], [LOG_SIZE, `Card ${LOG_SIZE + 4}`]);
eq('only the latest failures keep a piece of the page', log.filter((x) => x.excerpt).length, EXCERPTS);

const text = logText(
  [
    e(3, { card: 'Pikachu SVI 063', result: 'list', finish: 'foil', lang: 'JP', want: 'NM', from: 'queue', uri, excerpt: 'Nenhum resultado' }),
    e(2, { result: 'ok', brl: 2.5, want: 'NM', cond: 'NM', priceLang: 'PT', excerpt: undefined }),
    e(1, { result: 'ok', brl: 1, want: 'NM', excerpt: undefined }),
  ],
  '3.8.0',
  new Date(2027, 0, 1, 12, 0).getTime(),
);
has('the header and the count', text, 'Pokédeck 3.8.0, 01/01 12:00', '2x preço achado', '1x não abriu a página de uma carta');
has('a failure in full', text, '01/01 10:03 | Pikachu SVI 063 | reverse foil, Japonês, NM | fila', uri, 'Página: Nenhum resultado');
has('the price found, and the one that is not exact', text, '\n  R$ 2,50 (NM PT)', '≈ R$ 1,00 (menor da página, qualquer estado e idioma)');
has('a finish its name already says is not repeated', logText([e(1, { card: 'Centiskorch PBL 010 Reverse foil', finish: 'foil', lang: 'PT', want: 'SP' })], '3.8.0'), 'Reverse foil | Português, SP');
eq('failures come first', text.indexOf('Falhas (') < text.indexOf('Com preço'), true);

if (failed) process.exit(1);
