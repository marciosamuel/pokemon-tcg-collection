import { NavigationContext } from 'expo-router/react-navigation';
import { useCallback, useContext, useSyncExternalStore } from 'react';
import type { StoreApi } from 'zustand';

/**
 * Reads a store from a screen, and draws the screen again only while it is the one in sight.
 *
 * The five tabs and the pages under the open one stay mounted, and all of them read the
 * collection: with 1,500 cards, one more copy of a card made every one of them work out its
 * numbers and draw itself again, out of sight. A screen that is covered now waits, and catches up
 * once when it comes back. What lives outside the screens (dialogs, the card sheet) always follows.
 */
export function useOnScreen<S, T>(store: Pick<StoreApi<S>, 'getState' | 'getInitialState' | 'subscribe'>, selector: (state: S) => T): T {
  const nav = useContext(NavigationContext);
  const subscribe = useCallback(
    (changed: () => void) => {
      if (!nav) return store.subscribe(changed);
      let missed = false;
      const offStore = store.subscribe(() => {
        if (nav.isFocused()) changed();
        else missed = true;
      });
      const offFocus = nav.addListener('focus', () => {
        if (!missed) return;
        missed = false;
        changed();
      });
      return () => {
        offStore();
        offFocus();
      };
    },
    [store, nav],
  );
  return useSyncExternalStore(
    subscribe,
    () => selector(store.getState()),
    () => selector(store.getInitialState()),
  );
}
