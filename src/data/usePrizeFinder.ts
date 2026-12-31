import { useEffect, useState } from 'react';
import { prizeFinder, type PrizeFinder } from './prizePacks';

/** The finder of the Prize Pack prints, once its lists were read; asked only while `on`. Without a connection there is none. */
export function usePrizeFinder(on: boolean): PrizeFinder | undefined {
  const [finder, setFinder] = useState<PrizeFinder>();
  useEffect(() => {
    if (!on || finder) return;
    let alive = true;
    prizeFinder()
      .then((f) => alive && setFinder(() => f))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [on, finder]);
  return finder;
}
