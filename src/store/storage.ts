import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import { AppState, Platform } from 'react-native';
import type { PersistStorage, StateStorage, StorageValue } from 'zustand/middleware';
import { slotStorage, type Disk, type Saved } from './disk';

/** Files next to the app's own data: they stay through updates and have no size limit. */
const files: Disk = {
  read: async (name) => {
    const file = new File(Paths.document, name);
    return file.exists ? file.text() : null;
  },
  write: async (name, text) => {
    const file = new File(Paths.document, name);
    if (!file.exists) file.create();
    await file.write(text);
  },
};

type Listener = (e: Error) => void;
const listeners = new Set<Listener>();

/** Called when the collection could not be written to the phone. Returns the way to stop listening. */
export function onSaveError(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const slots =
  Platform.OS === 'web' ? null : slotStorage(files, AsyncStorage, (e) => listeners.forEach((fn) => fn(e)));

/**
 * Where the collection and the quotes are kept. On the phone, files of their own (see ./disk);
 * in the browser, where the app only runs for tests, the browser storage.
 */
export const appStorage: StateStorage = slots ?? AsyncStorage;

/**
 * Storage for a persisted store that turns the state into text only when the file is written.
 * The store hands over its state at every change; serializing it each time made a single tap
 * cost as much as the whole collection. `prepare` trims the state right before it is written.
 */
export function lazyStorage<S>(prepare: (state: S) => S = (s) => s): PersistStorage<S> {
  const text = (value: StorageValue<S>) => JSON.stringify({ ...value, state: prepare(value.state) });
  return {
    getItem: async (name) => {
      if (slots) return (await slots.getValue(name)) as StorageValue<S> | null;
      const raw = await appStorage.getItem(name);
      return raw ? (JSON.parse(raw) as StorageValue<S>) : null;
    },
    setItem: (name, value) => (slots ? slots.setItem(name, () => text(value)) : AsyncStorage.setItem(name, text(value))),
    removeItem: (name) => appStorage.removeItem(name),
  };
}

/** When a store was last written to the phone; nothing in the browser. */
export const lastSaved = (name: string): Saved | undefined => slots?.saved[name];

/** True when this store was read from the place older versions used, which happens once. */
export const movedFromOldStorage = (name: string): boolean => !!slots?.moved.has(name);

/** Writes right away whatever is waiting. */
export const flushStorage = (): Promise<void> => slots?.flush() ?? Promise.resolve();

// Leaving the app is the last sure moment to write: Android may end it at any time after that.
if (slots) {
  AppState.addEventListener('change', (state) => {
    if (state !== 'active') void slots.flush();
  });
}
