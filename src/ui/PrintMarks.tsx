import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet } from 'react-native';
import type { Card } from '../types';
import { ANNIVERSARY, LEAGUE, stampName, stampShort } from '../features/cards/stamps';

const SHEEN = {
  holo: require('../../assets/prints/holo.webp'),
  reverse: require('../../assets/prints/reverse.webp'),
  holoEnergy: require('../../assets/prints/holo-energy.webp'),
  reverseEnergy: require('../../assets/prints/reverse-energy.webp'),
  cosmos: require('../../assets/prints/cosmos.webp'),
};

/** The marks that are a symbol on the card: the picture and its size, in parts of the card. */
const SYMBOL = {
  prize: { source: require('../../assets/prints/prize.webp'), width: '20%', aspectRatio: 132 / 100 },
  thirty: { source: require('../../assets/prints/thirty.webp'), width: '26%', aspectRatio: 132 / 104 },
  // The same logo, large and faded, behind the text.
  league: { source: require('../../assets/prints/prize.webp'), width: '44%', aspectRatio: 132 / 100, opacity: 0.32 },
} as const;

/** Where the symbol ends: just over the lower edge of the art, which is lower on an Energy. */
const BOTTOM = { prize: { card: '54%', energy: '39%' }, thirty: { card: '49%', energy: '34.5%' }, league: { card: '19%', energy: '10%' } } as const;

export type PrintSymbol = keyof typeof SYMBOL;

/** The symbol printed on a stamped card; undefined for the stamps that are words (Staff, 1st Edition). */
export function printSymbol(stamp: string): PrintSymbol | undefined {
  if (/^prize pack/i.test(stampShort(stamp))) return 'prize';
  const name = stampName(stamp);
  return name === ANNIVERSARY ? 'thirty' : name === LEAGUE ? 'league' : undefined;
}

/**
 * The shine of a foil print, since the card databases have one picture for all the finishes: on
 * the art for a foil, around the art for a reverse, dots all over for a Prize Pack foil. One small
 * picture that every card shares, not an SVG, which Android would paint again for each card.
 */
export function FoilSheen({ foil, symbol, energy }: { foil: NonNullable<Card['foil']>; symbol?: PrintSymbol; energy?: boolean }) {
  const kind = foil === 'holo' && symbol === 'prize' ? 'cosmos' : energy ? (`${foil}Energy` as const) : foil;
  return <Image source={SHEEN[kind]} style={StyleSheet.absoluteFill} contentFit="fill" pointerEvents="none" />;
}

/** The symbol of the stamp where the real card has it, at the lower right corner of the art. */
export function SymbolMark({ symbol, energy }: { symbol: PrintSymbol; energy?: boolean }) {
  const { source, ...size } = SYMBOL[symbol];
  return <Image source={source} style={[{ position: 'absolute', right: symbol === 'league' ? '28%' : '3%', bottom: BOTTOM[symbol][energy ? 'energy' : 'card'] }, size]} contentFit="contain" pointerEvents="none" />;
}
