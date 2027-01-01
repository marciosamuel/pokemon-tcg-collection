import type { PersistedData } from '../../store';
import type { Card, UserList } from '../../types';
import { cardCode, count, fmtBRL } from '../../lib/format';
import { printName } from '../cards/finishes';
import { baseId, linesOf } from '../decks/deckPrints';
import { isAutomatic } from '../binders/tradeBinder';
import { binderHeader, cardLine, deckHeader } from '../import/listFile';
import type { BackupExtras } from '../settings/backupFile';

/**
 * The collection as plain text, for who opens the Drive without the app: the person, or an
 * assistant that reads their files there, which cannot open the ZIP. Each file always is the
 * collection of now, written over itself, and the ZIPs are its past.
 */
export type TextDoc = { key: 'collection' | 'decks' | 'binders'; name: string; text: string };

const moment = (at: number) => {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} às ${two(d.getHours())}:${two(d.getMinutes())}`;
};
const byNumber = (a: Card, b: Card) => a.number.localeCompare(b.number, 'en', { numeric: true }) || a.id.localeCompare(b.id);

/** The rows under a heading for each expansion, by name, and by number inside it. */
function bySet(rows: { card: Card; text: string }[]): string[] {
  const sets = new Map<string, { card: Card; text: string }[]>();
  for (const r of rows) {
    const title = `${r.card.setName ?? r.card.setCode} (${r.card.setCode})`;
    sets.set(title, [...(sets.get(title) ?? []), r]);
  }
  return [...sets]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([title, list]) => ['', `### ${title}`, ...list.sort((a, b) => byNumber(a.card, b.card)).map((r) => r.text)]);
}

/** "Honchkrow DLR 068 · Reverse foil": the card and its print. */
const nameOf = (c: Card) => [`${c.name} ${cardCode(c)}`, printName(c)].filter(Boolean).join(' · ');

function collectionText(data: PersistedData, extras: BackupExtras, at: number): string {
  const { cards, owned, states } = data;
  const have = Object.values(owned).filter((o) => o.qty > 0 && cards[o.cardId]);
  const total = have.reduce((n, o) => n + o.qty, 0);
  const priceOf = (id: string) => extras.ligaQuotes?.[id]?.brl;
  const value = have.reduce((n, o) => n + o.qty * (priceOf(o.cardId) ?? 0), 0);
  const pick = (of: 'want' | 'coming') =>
    Object.entries(states).flatMap(([id, s]) => (s[of] && cards[id] ? [{ card: cards[id], text: `${s[of]}x ${nameOf(cards[id])}` }] : []));
  const [want, coming] = [pick('want'), pick('coming')];
  const offers = have
    .filter((o) => o.trade > 0)
    .map((o) => ({ card: cards[o.cardId], text: [`${o.trade}x ${nameOf(cards[o.cardId])}`, o.lang, o.condition, o.price ? `pede ${fmtBRL(o.price)}` : ''].filter(Boolean).join(' · ') }));
  const part = (title: string, rows: { card: Card; text: string }[]) => ['', `## ${title}`, ...(rows.length ? bySet(rows) : ['Nenhuma.'])];
  return [
    '# Coleção atual de Pokémon TCG (Pokedeck)',
    `Atualizado em ${moment(at)} pelo app Pokédeck, que reescreve este arquivo. O que for mudado aqui se perde.`,
    `${count(total, 'cópia', 'cópias')} de ${count(new Set(have.map((o) => o.cardId)).size, 'carta', 'cartas')}. Valor das cartas com cotação da Liga Pokémon: ${fmtBRL(value)}.`,
    'Cada linha: quantidade, nome, código da expansão e número, versão (foil, reverse, selo), idioma e preço de uma cópia na Liga.',
    ...part(
      'Na coleção',
      have.map((o) => ({ card: cards[o.cardId], text: [`${o.qty}x ${nameOf(cards[o.cardId])}`, o.lang, priceOf(o.cardId) ? fmtBRL(priceOf(o.cardId)!) : ''].filter(Boolean).join(' · ') })),
    ),
    ...part('Lista de desejos (ainda não tem)', want),
    ...part('A caminho (compradas, não chegaram)', coming),
    ...part('Para troca ou venda (já contadas na coleção)', offers),
    '',
  ].join('\n');
}

function decksText(data: PersistedData, at: number): string {
  // Copies of a card in any finish or stamp: a deck asks for the card, whatever its print.
  const have = new Map<string, number>();
  for (const o of Object.values(data.owned)) have.set(baseId(o.cardId), (have.get(baseId(o.cardId)) ?? 0) + o.qty);
  const decks = data.decks.map((d) => {
    const lines = linesOf(d, data.cards);
    const total = lines.reduce((n, l) => n + l.qty, 0);
    return [
      '',
      `## ${d.name}`,
      `${count(total, 'carta', 'cartas')}, ${d.built ? 'deck pronto' : 'em teste'}.`,
      ...lines.map(({ card, qty }) => {
        const mine = have.get(baseId(card.id)) ?? 0;
        const basic = card.category === 'Energy' && card.energyType === 'Normal';
        return cardLine(qty, card) + (mine < qty && !basic ? ` · tem ${mine} desta edição` : '');
      }),
    ];
  });
  return ['# Decks atuais de Pokémon TCG (Pokedeck)', `Atualizado em ${moment(at)} pelo app Pokédeck, que reescreve este arquivo. O que for mudado aqui se perde.`, 'Cada linha: quantidade, nome, código da expansão e número.', ...(decks.length ? decks.flat() : ['', 'Nenhum deck.']), ''].join('\n');
}

function bindersText(data: PersistedData, at: number): string {
  const { cards, states, lists } = data;
  const mine = new Set(Object.values(data.owned).filter((o) => o.qty > 0).map((o) => o.cardId));
  const idsOf = (l: UserList): string[] => {
    const inside = Object.entries(states).filter(([, s]) => s.lists.includes(l.id)).map(([id]) => id);
    if (l.sort !== 'custom' || !l.order) return inside;
    const placed = new Set(l.order);
    return [...l.order, ...inside.filter((id) => !placed.has(id))];
  };
  const binders = lists.map((l) => {
    const head = ['', ...binderHeader(l, cards).slice(0, 2).map((s) => s.replace(/^# Fichário: /, '## ').replace(/^# /, ''))];
    if (isAutomatic(l)) return [...head, l.kind === 'trade' ? 'Mostra sozinho as cartas para troca ou venda.' : `Master set de ${l.setName ?? 'uma expansão'}: mostra a expansão inteira.`];
    const rows = idsOf(l).flatMap((id) => {
      if (id.startsWith('blank:')) return ['(vago)'];
      if (!cards[id]) return [];
      const temp = l.temps?.[id] && !mine.has(id) ? cards[l.temps[id]] : undefined;
      return [`[${mine.has(id) ? 'x' : ' '}] ${nameOf(cards[id])}${temp ? ` (por enquanto: ${nameOf(temp)})` : ''}`];
    });
    return [...head, ...(rows.length ? rows : ['Vazio.'])];
  });
  return ['# Fichários atuais de Pokémon TCG (Pokedeck)', `Atualizado em ${moment(at)} pelo app Pokédeck, que reescreve este arquivo. O que for mudado aqui se perde.`, '[x] é carta que já tem, [ ] é carta que falta.', ...binders.flat(), ''].join('\n');
}

export const readableDocs = (data: PersistedData, extras: BackupExtras, at: number): TextDoc[] => [
  { key: 'collection', name: 'Pokédeck - coleção atual.txt', text: collectionText(data, extras, at) },
  { key: 'decks', name: 'Pokédeck - decks atuais.txt', text: decksText(data, at) },
  { key: 'binders', name: 'Pokédeck - fichários atuais.txt', text: bindersText(data, at) },
];
