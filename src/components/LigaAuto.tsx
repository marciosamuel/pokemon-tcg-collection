import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { WebView, type WebViewMessageEvent } from '../native/webview';
import type { Condition } from '../types';
import { pagePrices } from '../utils/format';

/** Sends the text of the page to the app, more than once because the offers arrive after the page. */
export const READ_PAGE = `(function () {
  function send() {
    try {
      var text = document.body ? document.body.innerText : '';
      window.ReactNativeWebView.postMessage(JSON.stringify({ text: text.slice(0, 60000), url: location.href }));
    } catch (e) {}
  }
  send();
  setTimeout(send, 1500);
  setTimeout(send, 4000);
  setTimeout(send, 7000);
})();
true;`;

export type LigaSummary = { min: number; avg?: number; max?: number; byCond: Partial<Record<Condition, number>> };

/**
 * What a card page of Liga Pokémon says about prices: the range it states (the price named "menor"
 * or "mínimo", with "médio" and "maior") and the lowest offer of each condition in its list of stores.
 * Null when the page has neither, which is when the person has to pick the price by eye.
 */
export function ligaSummary(text: string): LigaSummary | null {
  const prices = pagePrices(text, 200);
  const named = (re: RegExp) => prices.find((x) => x.label && re.test(x.label))?.value;
  const byCond: Partial<Record<Condition, number>> = {};
  for (const x of prices) if (x.cond && !(byCond[x.cond]! <= x.value)) byCond[x.cond] = x.value;
  const offers = Object.values(byCond);
  const min = named(/^(menor|m[íi]nimo)$/i) ?? (offers.length ? Math.min(...offers) : undefined);
  if (!min) return null;
  return { min, avg: named(/^m[ée]dio$/i), max: named(/^(maior|m[áa]ximo)$/i), byCond };
}

/** What the last page read on its own said, to report a card whose price was not found. */
export let lastLigaText = '';

/**
 * Reads the price of a card at Liga Pokémon without showing the page: the page loads in a browser
 * of the phone kept out of sight, and `onDone` gets the prices, or null after `timeout` ms without them.
 */
export function LigaAuto({ uri, onDone, timeout = 15000 }: { uri: string; onDone: (found: LigaSummary | null) => void; timeout?: number }) {
  const web = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const done = useRef(false);
  // A range without the list of stores: kept while the list may still arrive.
  const range = useRef<LigaSummary | null>(null);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const finish = (found: LigaSummary | null) => {
    if (done.current) return;
    done.current = true;
    onDone(found);
  };
  useEffect(() => {
    done.current = false;
    range.current = null;
    lastLigaText = '';
    const t = setTimeout(() => finish(range.current), timeout);
    return () => {
      clearTimeout(t);
      clearTimeout(wait.current);
      done.current = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uri, timeout]);

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const { text } = JSON.parse(e.nativeEvent.data) as { text?: string };
      if (!text) return;
      lastLigaText = text.slice(0, 6000);
      const found = ligaSummary(text);
      if (!found) return;
      // The offers, which say the condition of each copy, come a little after the rest of the page.
      if (Object.keys(found.byCond).length) return finish(found);
      if (!range.current) wait.current = setTimeout(() => finish(range.current), 6000);
      range.current = found;
    } catch {
      // Not a message of ours.
    }
  };

  return (
    // Zero height hides the page; the browser inside keeps a real size so the page lays out as usual.
    <View style={{ height: 0, overflow: 'hidden' }} pointerEvents="none">
      <WebView
        ref={web as never}
        source={{ uri }}
        style={{ width: 360, height: 640 }}
        injectedJavaScript={READ_PAGE}
        onLoadEnd={() => web.current?.injectJavaScript(READ_PAGE)}
        onMessage={onMessage}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
      />
    </View>
  );
}
