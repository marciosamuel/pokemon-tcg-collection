import type { RefObject } from 'react';

/** Web stub for the automated UI checks: the "picture" is the text the view had when it was taken. */
export const captureJpeg = async (view: RefObject<unknown>): Promise<string> => (view.current as HTMLElement | null)?.innerText ?? '';
