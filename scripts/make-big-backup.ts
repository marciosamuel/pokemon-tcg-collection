// Writes a made up backup of a big collection, to measure the app with: cards of real expansions, invented copies.
// Run: npx tsx scripts/make-big-backup.ts <file.zip> [cards]
import { writeFileSync } from 'node:fs';
import type { Card } from '../src/types';
import type { PersistedData } from '../src/store';
import { packBackup } from '../src/features/settings/backupFile';

const [out, many = '1500'] = process.argv.slice(2);
// Expansion of the database, its code, and how many cards are printed in it.
const SETS: [string, string, string, number][] = [
  ['sv01', 'SVI', 'Scarlet & Violet', 198], ['sv02', 'PAL', 'Paldea Evolved', 193], ['sv03', 'OBF', 'Obsidian Flames', 197], ['sv04', 'PAR', 'Paradox Rift', 182],
  ['sv05', 'TEF', 'Temporal Forces', 162], ['sv06', 'TWM', 'Twilight Masquerade', 167], ['sv07', 'SCR', 'Stellar Crown', 142], ['sv08', 'SSP', 'Surging Sparks', 191], ['sv09', 'JTG', 'Journey Together', 159],
];
const TYPES = ['Grass', 'Fire', 'Water', 'Lightning', 'Psychic', 'Fighting', 'Darkness', 'Metal', 'Colorless'];
const cards: Record<string, Card> = {};
for (const [setId, setCode, setName, size] of SETS) {
  for (let i = 1; i <= size && Object.keys(cards).length < Number(many); i++) {
    const number = String(i).padStart(3, '0');
    const id = `${setId}-${number}`;
    cards[id] = { id, name: `${setName} ${number}`, setId, setCode, setName, number, image: `https://assets.tcgdex.net/en/sv/${setId}/${number}`, category: i % 6 === 0 ? 'Trainer' : 'Pokemon', regulationMark: 'GHI'[i % 3], rarity: i % 5 ? 'Common' : 'Rare', types: i % 6 ? [TYPES[i % 9]] : undefined, stage: 'Basic', costs: i % 6 ? [TYPES[i % 9]] : undefined, hp: 60 + (i % 9) * 10, retreat: 1, weak: ['Fire'], dexId: i % 6 ? [i] : undefined, detailed: true, variants: { normal: true, reverse: true, holo: false } } as Card;
  }
}
const ids = Object.keys(cards);
const data = {
  cards,
  owned: Object.fromEntries(ids.map((cardId, i) => [`${cardId}|PT`, { cardId, lang: 'PT', qty: 1 + (i % 4), trade: i % 7 === 0 ? 1 : 0, condition: 'NM' }])),
  states: Object.fromEntries(ids.map((id, i) => [id, { want: i % 25 === 0 ? 1 : 0, lists: i % 5 === 0 ? [`l${i % 6}`] : [], addedAt: 1 }])),
  lists: Array.from({ length: 6 }, (_, i) => ({ id: `l${i}`, name: `Fichário ${i + 1}`, color: '#1F4E63', kind: 'custom', pockets: 9, columns: 3, sort: 'pokedex' })),
  decks: Array.from({ length: 12 }, (_, d) => ({ id: `d${d}`, name: `Deck ${d + 1}`, color: '#2B6BE0', createdAt: 1, updatedAt: 1, cards: Array.from({ length: 15 }, (_, k) => ({ cardId: ids[(d * 97 + k * 13) % ids.length], qty: 4 })) })),
  settings: { theme: 'dark', defaultLang: 'PT', seenV2: true, foilsSplit: true, printsChecked: true },
} as unknown as PersistedData;
const ligaQuotes = Object.fromEntries(ids.map((id, i) => [id, { brl: 0.5 + (i % 40), at: 1 }])) as never;
void packBackup(data, { ligaQuotes, ligaPrints: {}, ligaPages: {}, openings: [] }).then((bytes) => {
  writeFileSync(out, bytes);
  console.log(`${ids.length} cards, ${bytes.length} bytes`);
});
