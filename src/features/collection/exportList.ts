import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useStore } from '../../store';
import type { Card, Owned } from '../../types';
import { listSets } from '../../data/tcgdex';
import { cardCode, fmtBRL, isEnergySet, isPromoSet, ligaShoppingList } from '../../lib/format';
import { printName } from '../cards/finishes';

/** What a list is exported from: the cards picked, each with the number of copies the screen shows. */
export type ExportRow = { card: Card; qty: number };

/** One line per card, "2 Honchkrow DLR 068": the format Importar lista and TCG Live read. */
export const listText = (rows: ExportRow[]) => rows.map((r) => `${r.qty} ${r.card.name} ${cardCode(r.card)}`).join('\n');

/** The cards as "Compra por Lista" of Liga Pokémon takes them. */
export async function listLiga(rows: ExportRow[]): Promise<string> {
  const sets = new Map((await listSets().catch(() => [])).map((x) => [x.id, x]));
  return ligaShoppingList(
    rows.map((r) => {
      const set = r.card.db ? undefined : sets.get(r.card.setId);
      return { qty: r.qty, name: r.card.name, number: r.card.number, official: set?.cardCount?.official, promo: isPromoSet(set), energies: isEnergySet(set) };
    }),
  );
}

const copiesOf = (cardId: string): Owned[] => Object.values(useStore.getState().owned).filter((o) => o.cardId === cardId && o.qty > 0);

/** One line per card and language, with the expansion and, for copies offered, condition and price. */
export function listDetailed(rows: ExportRow[]): string {
  const out: string[] = [];
  for (const r of rows) {
    const head = `${r.card.name} (${cardCode(r.card)})${r.card.setName ? ` · ${r.card.setName}` : ''}${printName(r.card) ? ` · ${printName(r.card)}` : ''}`;
    const copies = copiesOf(r.card.id);
    if (!copies.length) out.push(`• ${r.qty}x ${head}`);
    for (const o of copies) {
      const offer = o.trade > 0 ? [`${o.trade} para troca ou venda`, o.condition, o.finish && o.finish !== 'normal' ? o.finish : '', o.price ? fmtBRL(o.price) : ''].filter(Boolean).join(' · ') : '';
      out.push(`• ${o.qty}x ${head} · ${o.lang}${offer ? `\n   ${offer}` : ''}`);
    }
  }
  return out.join('\n');
}

/** A spreadsheet of the cards, one row per language, with the columns Importar lista reads back. */
export function listCsv(rows: ExportRow[]): string {
  const states = useStore.getState().states;
  const q = (s: string) => (/[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const out = ['qty,name,set,number,lang,trade,want,condition,price,finish,expansion,rarity,stamp,foil,reverse'];
  for (const r of rows) {
    const c = r.card;
    const tail = [q(c.setName ?? ''), q(c.rarity ?? ''), q(printName(c) ?? '')];
    const copies = copiesOf(c.id);
    const want = states[c.id]?.want ?? 0;
    if (!copies.length) out.push([0, q(c.name), c.setCode, c.number, '', 0, want, '', '', '', ...tail, 0, 0].join(','));
    copies.forEach((o, i) => out.push([o.qty, q(c.name), c.setCode, c.number, o.lang, o.trade, i ? 0 : want, o.condition ?? '', o.price ?? '', o.finish ?? '', ...tail, o.foil ?? 0, o.reverse ?? 0].join(',')));
  }
  return out.join('\n');
}

/** Hands a spreadsheet file to the phone's share sheet (save, send by WhatsApp, e-mail...). */
export async function shareCsv(csv: string, title: string): Promise<void> {
  const stamp = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `pokedeck-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lista'}-${stamp}.csv`);
  if (file.exists) file.delete();
  file.create();
  // The mark at the start makes spreadsheet apps read the accents right.
  await file.write(`﻿${csv}`);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Salvar a lista de cartas' });
}
