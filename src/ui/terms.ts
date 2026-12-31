import type { IconName } from './Icon';

/**
 * The words for where a card is, the same on every screen. The short ones are for the marks over a card.
 * Only what the screen shows: storage keys, backups and the files the app reads keep their own names.
 */
export const TERMS = {
  have: 'Na coleção',
  haveShort: 'Coleção',
  want: 'Lista de desejos',
  wantShort: 'Desejos',
  coming: 'A caminho',
  missing: 'Faltando',
  trade: 'Para troca ou venda',
  tradeShort: 'Troca',
} as const;

/** One icon for each place a card can be, the same on every screen. Over a card and in counters it stands alone. */
export const MARKS = { have: 'collection', want: 'heart', coming: 'truck', trade: 'trade' } as const satisfies Record<string, IconName>;
