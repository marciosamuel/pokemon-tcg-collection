import { useEffect, useState } from 'react';
import { useQuotes } from './api/quotes';
import { englishName, listSets, type CardDb } from './api/tcgdex';
import type { Card } from './types';
import { ligaCardName, ligaCardUrl, ligaName, ligaUrl } from './utils/format';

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
  const [size, setSize] = useState<number | undefined>();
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
      .then((sets) => alive && setSize(sets.find((x) => x.id === setId)?.cardCount?.official))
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
  const label = typed ? `${ligaCardName(storeName)} (${typed[1]}/${typed[2]})` : ligaName({ name: storeName, number: card.number }, size);
  return { label, page: label ? ligaCardUrl(label, typed ? typed[1] : card.number) : undefined, search: ligaUrl(storeName), print };
}
