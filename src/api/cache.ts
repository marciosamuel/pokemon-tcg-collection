import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Cache of what the card databases answered. It lives in AsyncStorage, which on Android is a
 * database with a size limit: once full, nothing else fits. Nothing here is the user's data, so
 * when a write fails the whole cache is thrown away and the write is tried once more.
 */
const PREFIXES = ['tcgdex:', 'wiki:'];

export const cacheGet = (key: string): Promise<string | null> => AsyncStorage.getItem(key);

let purging: Promise<number> | null = null;

/** Removes everything the app only keeps to avoid asking the internet again. Returns how many entries left. */
export function purgeCache(): Promise<number> {
  purging ??= (async () => {
    try {
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => PREFIXES.some((p) => k.startsWith(p)));
      // In batches: one huge statement can itself fail on a full database.
      for (let i = 0; i < keys.length; i += 100) await AsyncStorage.multiRemove(keys.slice(i, i + 100));
      return keys.length;
    } catch {
      return 0;
    } finally {
      purging = null;
    }
  })();
  return purging;
}

/** Keeps an answer for later. Never throws: a cache that cannot be written is only slower. */
export async function cacheSet(key: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    await purgeCache();
    await AsyncStorage.setItem(key, value).catch(() => undefined);
  }
}
