/**
 * Where the collection is kept on the phone.
 *
 * It used to live in the same small database as the cache of the card searches (AsyncStorage,
 * 6 MB on Android). When the cache filled that database, every save of the collection failed
 * without a word and the app reopened on the last state that had fit. So the collection now has
 * files of its own, with no size limit, written in a way a crash cannot spoil:
 *
 * - two slots, `<name>.a.json` and `<name>.b.json`, written in turns, each starting with a
 *   counter. A save never touches the slot that holds the last good state, and reading takes the
 *   slot with the highest counter that is whole.
 * - a failed save is reported (`onError`) instead of swallowed, and tried again with the next one.
 */

export type Disk = {
  /** Text of a file, or null when it is not there. */
  read: (file: string) => Promise<string | null>;
  /** Replaces a file with this text. */
  write: (file: string, text: string) => Promise<void>;
};

export type Saved = { at: number; bytes: number };

export type SlotStorage = {
  getItem: (name: string) => Promise<string | null>;
  /** `value` may be a function that writes the text: it is only called when the file is written. */
  setItem: (name: string, value: string | (() => string)) => void;
  removeItem: (name: string) => Promise<void>;
  /** Writes right away what is waiting to be saved. */
  flush: () => Promise<void>;
  /** When each store was last written, for the screen that shows it. */
  saved: Record<string, Saved>;
  /** Stores that were read from the old place this time, because they had no files yet. */
  moved: Set<string>;
};

const SLOTS = ['a', 'b'] as const;
const slotFile = (name: string, slot: string) => `${name}.${slot}.json`;

/** A slot as it was read: its counter and the state in it, or null when it is missing or cut short. */
function parseSlot(text: string | null): { seq: number; value: string } | null {
  if (!text) return null;
  const br = text.indexOf('\n');
  const seq = Number(text.slice(0, br));
  const value = text.slice(br + 1);
  if (br < 1 || !Number.isFinite(seq) || !value) return null;
  try {
    JSON.parse(value);
  } catch {
    // A save that was interrupted halfway.
    return null;
  }
  return { seq, value };
}

export function slotStorage(
  disk: Disk,
  /** The old place, read once when there are no files yet. */
  legacy: { getItem: (name: string) => Promise<string | null> },
  onError: (e: Error) => void,
  delay = 300,
): SlotStorage {
  const seqs = new Map<string, number>();
  // What waits to be written. A function is turned into text at the moment of writing, so a burst
  // of changes costs one serialization and not one per change.
  const waiting = new Map<string, string | (() => string)>();
  const saved: Record<string, Saved> = {};
  const moved = new Set<string>();
  // Stores whose saved state was already read. Before that the app only holds its empty starting
  // state, and writing it could bury the real one.
  const loaded = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain: Promise<void> = Promise.resolve();

  const writeOne = async (name: string, value: string) => {
    const seq = (seqs.get(name) ?? 0) + 1;
    await disk.write(slotFile(name, SLOTS[seq % 2]), `${seq}\n${value}`);
    seqs.set(name, seq);
    saved[name] = { at: Date.now(), bytes: value.length };
  };

  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    chain = chain.then(async () => {
      for (const [name, value] of Array.from(waiting)) {
        try {
          await writeOne(name, typeof value === 'function' ? value() : value);
          // Something newer may have arrived while this was being written; it stays for the next turn.
          if (waiting.get(name) === value) waiting.delete(name);
        } catch (e) {
          onError(e as Error);
        }
      }
    });
    return chain;
  };

  return {
    saved,
    moved,
    flush,
    getItem: async (name) => {
      const slots = await Promise.all(SLOTS.map((s) => disk.read(slotFile(name, s)).then(parseSlot, () => null)));
      const best = slots.filter((s): s is { seq: number; value: string } => !!s).sort((a, b) => b.seq - a.seq)[0];
      if (best) {
        seqs.set(name, best.seq);
        loaded.add(name);
        return best.value;
      }
      let old: string | null;
      try {
        old = await legacy.getItem(name);
      } catch (e) {
        // What is there could not be read: nothing is written over it in this run.
        onError(e as Error);
        throw e;
      }
      if (old) moved.add(name);
      loaded.add(name);
      return old;
    },
    setItem: (name, value) => {
      if (!loaded.has(name)) return;
      waiting.set(name, value);
      if (!timer) timer = setTimeout(flush, delay);
    },
    removeItem: async (name) => {
      waiting.delete(name);
      await Promise.all(SLOTS.map((s) => disk.write(slotFile(name, s), '').catch(() => undefined)));
    },
  };
}
