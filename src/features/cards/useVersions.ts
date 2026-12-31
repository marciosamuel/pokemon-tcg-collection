import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, DeckCard } from '../../types';
import { ensureDetails, skipDetails } from './details';
import { faceOf, groupVersions, playKey, unreadTwins, type Version } from './versions';

/**
 * A list of cards with the prints of each one together (see `groupVersions`). Cards with the same
 * name are told apart by their text, which is read once and kept. `cells` is what the list
 * shows, one print of each, and `versionOf` has the prints behind it; not grouped, the list is as it came.
 */
export function useVersions(cards: Card[], on: boolean, faces: Record<string, string>, deck: DeckCard[] | undefined, owned: Map<string, { qty: number }>): { cells: Card[]; versionOf: Map<string, Version> } {
  const asked = useRef(new Set<string>());
  // While cards are read the groups stay as they were: they settle once, not at every card that arrives.
  const [before, setBefore] = useState<Map<string, string | undefined> | null>(null);
  useEffect(() => {
    if (!on) return;
    const need = unreadTwins(cards).filter((c) => !asked.current.has(c.id));
    if (!need.length) return;
    for (const c of need) asked.current.add(c.id);
    const now = new Map(cards.map((c) => [c.id, playKey(c)]));
    setBefore(now);
    ensureDetails(need, () => setBefore((cur) => (cur === now ? null : cur)), true);
  }, [on, cards]);
  // Nobody waits for the cards of a screen that was left.
  useEffect(() => {
    const ids = asked.current;
    return () => skipDetails(ids);
  }, []);
  return useMemo(() => {
    if (!on) return { cells: cards, versionOf: new Map() };
    const held = new Map(deck?.map((x) => [x.cardId, x.qty]));
    const versions = groupVersions(cards, (key, prints) => faceOf(prints, faces[key], (id) => held.get(id) ?? 0, (id) => owned.get(id)?.qty ?? 0), (c) => (before?.has(c.id) ? before.get(c.id) : playKey(c)));
    return { cells: versions.map((v) => v.face), versionOf: new Map(versions.map((v) => [v.face.id, v])) };
  }, [on, cards, faces, deck, owned, before]);
}
