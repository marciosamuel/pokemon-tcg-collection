import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Follows a page with a cover at its top. `gone` turns true when the bottom of the cover, whose
 * height is measured (`onLayout`), passes the middle of the clock. Spread `scroll` on the list:
 * scroll events are spaced out, so where the list stopped is read as well.
 */
export function useCoverScroll() {
  const { top } = useSafeAreaInsets();
  const height = useRef(Infinity);
  const [gone, setGone] = useState(false);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    height.current = e.nativeEvent.layout.height;
  }, []);
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => setGone(e.nativeEvent.contentOffset.y > height.current - top / 2),
    [top],
  );
  const scroll = useMemo(() => ({ onScroll, onScrollEndDrag: onScroll, onMomentumScrollEnd: onScroll, scrollEventThrottle: 100 }), [onScroll]);
  return { gone, onLayout, scroll };
}

/**
 * The clock and the icons of the phone in the color that reads over the cover at the top of a page.
 * `ink` is the color of the text over that cover. Once the cover was scrolled away, or another
 * screen came to the front, they go back to the color of the theme (see src/app/_layout.tsx).
 */
export function CoverStatusBar({ ink, gone }: { ink: string; gone: boolean }) {
  const focused = useIsFocused();
  return focused && !gone ? <StatusBar style={ink.toUpperCase() === '#FFFFFF' ? 'light' : 'dark'} /> : null;
}
