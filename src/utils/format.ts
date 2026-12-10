import type { Card, Category } from '../types';

export const padNumber = (n: string) => (/^\d+$/.test(n) ? n.padStart(3, '0') : n);

export const cardCode = (c: Pick<Card, 'setCode' | 'number'>) => `${c.setCode} ${padNumber(c.number)}`;

/** One line in TCG Live import format: "4 Inkay DLR 68". */
export const tcgLiveLine = (qty: number, c: Card) => `${qty} ${c.name} ${c.setCode} ${c.number.replace(/^0+(?=\d)/, '')}`;

export const categoryLabel: Record<Category, string> = { Pokemon: 'Pokémon', Trainer: 'Treinador', Energy: 'Energia' };

export function exportTcgLive(entries: { card: Card; qty: number }[]): string {
  const groups: Record<Category, { card: Card; qty: number }[]> = { Pokemon: [], Trainer: [], Energy: [] };
  for (const e of entries) groups[e.card.category ?? 'Pokemon'].push(e);
  const sum = (xs: { qty: number }[]) => xs.reduce((a, b) => a + b.qty, 0);
  const parts: string[] = [];
  const head: Record<Category, string> = { Pokemon: 'Pokémon', Trainer: 'Trainer', Energy: 'Energy' };
  (['Pokemon', 'Trainer', 'Energy'] as Category[]).forEach((k) => {
    if (!groups[k].length) return;
    parts.push(`${head[k]}: ${sum(groups[k])}`);
    for (const e of groups[k]) parts.push(tcgLiveLine(e.qty, e.card));
    parts.push('');
  });
  parts.push(`Total Cards: ${sum(entries)}`);
  return parts.join('\n');
}

export function plainList(entries: { card: Card; qty: number; extra?: string }[]): string {
  return entries.map((e) => `• ${e.qty}x ${e.card.name} (${cardCode(e.card)})${e.extra ? ` ${e.extra}` : ''}`).join('\n');
}

export const ligaUrl = (name: string) =>
  `https://www.ligapokemon.com.br/?view=cards/search&card=${encodeURIComponent(name)}`;

export const mypUrl = (name: string) =>
  `https://mypcards.com/pokemon?ProdutoSearch%5Bquery%5D=${encodeURIComponent(name)}`;

export const fmtMoney = (v: number | undefined, unit: string) =>
  v === undefined || v === null || Number.isNaN(v)
    ? '—'
    : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: unit || 'USD' }).format(v);
