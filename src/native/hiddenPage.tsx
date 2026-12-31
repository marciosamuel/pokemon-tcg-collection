import { requireOptionalNativeModule, type NativeModule } from 'expo';
import { useEffect, useRef } from 'react';

type Events = { onPage: (e: { id: number; data: string }) => void };
declare class LigaReader extends NativeModule<Events> {
  open(id: number, url: string, script: string): Promise<void>;
  close(): Promise<void>;
}
const reader = requireOptionalNativeModule<LigaReader>('LigaReader');
let last = 0;

/**
 * A page loaded out of sight, one at a time, that also loads with the app behind another one or the
 * display locked: it is no view of React Native, which mounts none by then (see modules/liga-reader).
 * `script` runs once the page is there, and `onMessage` gets what it posts.
 */
export function HiddenPage({ uri, script, onMessage }: { uri: string; script: string; onMessage: (data: string) => void }) {
  const listen = useRef(onMessage);
  useEffect(() => {
    listen.current = onMessage;
  });
  useEffect(() => {
    if (!reader) return;
    const id = ++last;
    const sub = reader.addListener('onPage', (e) => {
      if (e.id === id) listen.current(e.data);
    });
    // A page that does not open is one that never answers: whoever asked for it has a time limit.
    reader.open(id, uri, script).catch(() => undefined);
    return () => {
      sub.remove();
      // The next page may be open already, and it took the place of this one.
      if (id === last) reader.close().catch(() => undefined);
    };
  }, [uri, script]);
  return null;
}
