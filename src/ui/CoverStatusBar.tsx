import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';

/** How far a page scrolls before its cover is no longer behind the clock. */
export const COVER_GONE = 160;

/**
 * The clock and the icons of the phone in the color that reads over the cover at the top of a page.
 * `ink` is the color of the text over that cover. Once the cover was scrolled away, or another
 * screen came to the front, they go back to the color of the theme (see src/app/_layout.tsx).
 */
export function CoverStatusBar({ ink, gone }: { ink: string; gone: boolean }) {
  const focused = useIsFocused();
  return focused && !gone ? <StatusBar style={ink.toUpperCase() === '#FFFFFF' ? 'light' : 'dark'} /> : null;
}
