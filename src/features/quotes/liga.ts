import { useEffect, useState } from 'react';
import { useQuotes } from './quotes';
import { englishName, listSets, type CardDb } from '../../data/tcgdex';
import type { Card } from '../../types';
import { ligaEdition } from './edition';
import { isEnergySet, isPromoSet, ligaCardName, ligaCardUrl, ligaName, ligaNumber, ligaUrl } from '../../lib/format';

export { ligaEdition, readsAlone } from './edition';

/** The page of a print, in the edition of its Prize Pack when it is of one. */
const pageOf = (card: Card, label: string, number: string) => {
  const ed = ligaEdition(card);
  return `${ligaCardUrl(label, number)}${ed ? `&ed=${ed}` : ''}`;
};

/** "018/208": a numbering as it is printed in the corner of a card. */
export const PRINT = /^\s*(\d{1,3})\s*\/\s*(\d{2,3})\s*$/;

export type LigaPrint = {
  /** "Iron Leaves ex (018/208)": the name Liga Pokémon gives this exact print. */
  label?: string;
  /** Page of this exact print. Undefined while the name or the size of the set is not known. */
  page?: string;
  /** Search by the name alone, for when the exact page is not there. */
  search?: string;
  /** Numbering of the person's own copy, when it is not the one of the card in the app. */
  print?: string;
};

/**
 * Where a card is at Liga Pokémon. The store names every print in English with the numbering
 * printed on it, so a card from an Asian database goes by its English name, and a Chinese or
 * Japanese copy kept as the international card goes by the numbering the person typed for it.
 */
export function useLigaPrint(card?: Card): LigaPrint {
  const print = useQuotes((s) => (card ? s.prints[card.id] : undefined));
  // The size of the set, or that it is a set of promos, which has none.
  const [size, setSize] = useState<{ official?: number; promo: boolean; energies: boolean } | undefined>();
  const [english, setEnglish] = useState<string | undefined>();
  const db = card?.db as CardDb | undefined;
  const setId = card?.setId;
  const name = card?.name;
  const dex = card?.dexId?.[0];

  useEffect(() => {
    setSize(undefined);
    if (!setId) return;
    let alive = true;
    listSets(db ?? 'en')
      .then((sets) => {
        const set = sets.find((x) => x.id === setId);
        if (alive) setSize({ official: set?.cardCount?.official, promo: !db && isPromoSet(set ?? { id: setId }), energies: !db && isEnergySet(set ?? { id: setId }) });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [setId, db]);

  useEffect(() => {
    setEnglish(undefined);
    if (!db || !name) return;
    let alive = true;
    englishName({ name, dexId: dex ? [dex] : undefined, db })
      .then((n) => alive && setEnglish(n))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [db, name, dex]);

  if (!card) return {};
  const storeName = db ? english : card.name;
  if (!storeName) return { print };
  const typed = print?.match(PRINT);
  const label = typed ? `${ligaCardName(storeName)} (${typed[1]}/${typed[2]})` : ligaName({ name: storeName, number: card.number }, size?.official, size?.promo, size?.energies);
  return { label, page: label ? pageOf(card, label, typed ? typed[1] : ligaNumber(card.number, size?.energies)) : undefined, search: ligaUrl(storeName), print };
}

/** The same as `useLigaPrint`, outside a screen: where a card is at Liga Pokémon, asked once. */
export async function ligaPrintOf(card: Card): Promise<LigaPrint> {
  const print = useQuotes.getState().prints[card.id];
  const db = card.db as CardDb | undefined;
  const storeName = db ? await englishName({ name: card.name, dexId: card.dexId?.[0] ? [card.dexId[0]] : undefined, db }).catch(() => undefined) : card.name;
  if (!storeName) return { print };
  const set = await listSets(db ?? 'en')
    .then((sets) => sets.find((x) => x.id === card.setId))
    .catch(() => undefined);
  const typed = print?.match(PRINT);
  const energies = !db && isEnergySet(set ?? { id: card.setId });
  const label = typed
    ? `${ligaCardName(storeName)} (${typed[1]}/${typed[2]})`
    : ligaName({ name: storeName, number: card.number }, set?.cardCount?.official, !db && isPromoSet(set ?? { id: card.setId }), energies);
  return { label, page: label ? pageOf(card, label, typed ? typed[1] : ligaNumber(card.number, energies)) : undefined, search: ligaUrl(storeName), print };
}

/**
 * True when what the store answered is its check that a person is browsing, not the page asked
 * for. The app never answers that check: it shows the page so the person can.
 */
export const isHumanCheck = (text: string): boolean =>
  /just a moment|verif(y|ying) you are human|verifique se voc[êe] [ée] humano|confirme que voc[êe] [ée] humano|verificando se voc[êe] [ée] humano|checking your browser|needs to review the security of your connection|precisa (analisar|verificar) a seguran[çc]a da sua conex[ãa]o|cf-turnstile|attention required/i.test(
    text,
  );
