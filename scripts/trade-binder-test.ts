// Checks of the binder that fills itself with the cards for trade or sale.
// Run: npx tsx scripts/trade-binder-test.ts
import type { Owned, Settings, UserList } from '../src/types';
import { isAutomatic, offersByCard, withoutOfferedCopy, withTradeBinder } from '../src/features/binders/tradeBinder';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

const own = (cardId: string, lang: 'PT' | 'EN', qty: number, trade: number, price?: number): Owned => ({ cardId, lang, qty, trade, ...(price ? { price } : null) });
const owned: Record<string, Owned> = {
  'a|PT': own('a', 'PT', 3, 2, 10),
  'a|EN': own('a', 'EN', 1, 1, 8),
  'b|PT': own('b', 'PT', 4, 0, 5),
  'c|PT': own('c', 'PT', 1, 1),
};
const offers = offersByCard(owned);
eq('only cards with offered copies', Array.from(offers.keys()), ['a', 'c']);
eq('languages add up, with the lowest price', offers.get('a'), { qty: 3, total: 28, unpriced: 0, price: 8 });
eq('a card without a price is counted as such', offers.get('c'), { qty: 1, total: 0, unpriced: 1 });
eq('a copy sold leaves the pile and the collection', withoutOfferedCopy(owned, 'a|PT')['a|PT'], { ...owned['a|PT'], qty: 2, trade: 1 });
eq('the last copy leaves no row', 'c|PT' in withoutOfferedCopy(owned, 'c|PT'), false);
eq('a card not offered is not touched', withoutOfferedCopy(owned, 'b|PT') === owned, true);
eq('automatic binders', [isAutomatic({ kind: 'trade' }), isAutomatic({ kind: 'master' }), isAutomatic({ kind: 'custom' }), isAutomatic({})], [true, true, false, false]);

// A backup from before the trade binder gets it as it is restored.
const old = { lists: [{ id: 'dark', name: 'Dark', color: '#000' }] as UserList[], settings: { theme: 'dark' } as unknown as Settings };
const restored = withTradeBinder(old);
eq('an old backup gets the binder', restored.lists.map((l) => [l.name, l.kind, l.pockets, l.columns]), [['Dark', null, null, null], ['Troca e venda', 'trade', 12, 4]]);
eq('only once', withTradeBinder(restored) === restored, true);
eq('deleted, it stays deleted', withTradeBinder({ ...restored, lists: old.lists }).lists.length, 1);
eq('one that exists is not doubled', withTradeBinder({ ...restored, settings: old.settings }).lists.length, 2);

process.exit(failed ? 1 : 0);
