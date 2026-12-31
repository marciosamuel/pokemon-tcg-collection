import { create } from 'zustand';
import type { Card } from '../../types';
import type { QuoteScope } from './queue';

/**
 * The run of quotes in course: one list of cards, priced one after the other. It lives outside the
 * screens, so it goes on while the person uses the rest of the app; QuoteRunner does the work and
 * QuoteAllScreen shows it. `auto`: started by the app itself.
 */
export type RunScope = QuoteScope | 'list' | 'auto';
/** Why a run stopped by itself: the store asked for its check or several cards in a row had no price. */
export type Stop = { cardId: string; why: 'check' | 'streak' };
/** Cards in a row without a price that stop a run: the store may be asking for its check. */
export const STREAK = 3;
export type Failure = { cardId: string; why: 'page' | 'price' | 'other' };

type Runner = {
  /** Counts the runs, so what a page of the run before still answers does not move this one. */
  run: number;
  scope?: RunScope;
  queue: Card[];
  at: number;
  running: boolean;
  /** A quote taken after this moment is of this run; an older one is what the run came to renew. */
  since: number;
  stop: Stop | null;
  failed: Failure[];
  start: (scope: RunScope, queue: Card[]) => void;
  next: () => void;
  fail: (f: Failure) => void;
  halt: (stop: Stop) => void;
  pause: () => void;
  resume: () => void;
};

export const useRunner = create<Runner>()((set) => ({
  run: 0,
  queue: [],
  at: 0,
  running: false,
  since: 0,
  stop: null,
  failed: [],
  start: (scope, queue) => set((s) => ({ run: s.run + 1, scope, queue, at: 0, running: true, since: Date.now(), stop: null, failed: [] })),
  next: () => set((s) => ({ at: s.at + 1 })),
  fail: (f) => set((s) => ({ failed: [...s.failed, f] })),
  halt: (stop) => set({ stop, running: false }),
  pause: () => set({ running: false }),
  resume: () => set({ stop: null, running: true }),
}));

/** Whether there are cards still to go in the run in course, stopped or not. */
export const unfinished = (s: Pick<Runner, 'at' | 'queue'>): boolean => s.at < s.queue.length;

/** The person got past the check of the store on one of its pages: the run that waited for it goes on. */
export const checkPassed = (): void => {
  const s = useRunner.getState();
  if (s.stop?.why === 'check') s.resume();
};
