import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { WebView, type WebViewMessageEvent } from '../native/webview';
import type { PageFinish } from '../utils/format';
import { ligaSummary, type LigaSummary } from '../utils/ligaPage';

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

export { ligaSummary, type LigaSummary } from '../utils/ligaPage';

/** What the last page read on its own said, to report a card whose price was not found. */
export let lastLigaText = '';

/**
 * Reads the price of a card at Liga Pokémon without showing the page: the page loads in a browser
 * of the phone kept out of sight, and `onDone` gets the prices, or null after `timeout` ms without them.
 */
export function LigaAuto({ uri, onDone, timeout = 15000, finish: kind = 'normal' }: { uri: string; onDone: (found: LigaSummary | null, pageText: string) => void; timeout?: number; finish?: PageFinish }) {
  const web = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const done = useRef(false);
  // What this page last showed, handed over with the result: it tells a page without a price from a check of the store.
  const seen = useRef('');
  // A range without the list of stores: kept while the list may still arrive.
  const range = useRef<LigaSummary | null>(null);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const finish = (found: LigaSummary | null) => {
    if (done.current) return;
    done.current = true;
    onDone(found, seen.current);
  };
  useEffect(() => {
    done.current = false;
    range.current = null;
    seen.current = '';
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
      lastLigaText = seen.current = text.slice(0, 6000);
      const found = ligaSummary(text, kind);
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

/** Search of Liga Pokémon by a numbering alone ("123/124"), which finds the prints of any language. */
export const ligaPrintSearch = (print: string) => `https://www.ligapokemon.com.br/?view=cards/search&card=${encodeURIComponent(print)}`;

/**
 * Names of the cards a page of Liga Pokémon lists with a numbering: the store writes each print as
 * "Name (123/124)". A name in two languages ("Nome / Name") gives both.
 */
export function ligaNames(text: string, print: string): string[] {
  const [n, t] = print.split('/').map((x) => parseInt(x, 10));
  if (!n || !t) return [];
  const re = new RegExp(`([^\\n\\r()]{2,80}?)\\s*\\(\\s*0*${n}\\s*/\\s*0*${t}\\s*\\)`, 'g');
  const out: string[] = [];
  for (const m of text.matchAll(re)) {
    // Cells of a table come on one line, split by tabs: the name is the last of them.
    const cell = m[1].split('\t').pop() ?? '';
    for (const part of cell.split(' / ')) {
      const name = part.replace(/^[\s\d.#:-]+/, '').trim();
      if (name.length >= 2 && /\p{L}/u.test(name) && !out.includes(name)) out.push(name);
    }
  }
  return out.slice(0, 4);
}

/**
 * Asks Liga Pokémon which cards carry a numbering, without showing the page: `onDone` gets the
 * names the search listed, or none after `timeout` ms.
 */
export function LigaNames({ print, onDone, timeout = 14000 }: { print: string; onDone: (names: string[]) => void; timeout?: number }) {
  const web = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const done = useRef(false);
  const finish = (names: string[]) => {
    if (done.current) return;
    done.current = true;
    onDone(names);
  };
  useEffect(() => {
    done.current = false;
    lastLigaText = '';
    const t = setTimeout(() => finish([]), timeout);
    return () => {
      clearTimeout(t);
      done.current = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [print, timeout]);
  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const { text } = JSON.parse(e.nativeEvent.data) as { text?: string };
      if (!text) return;
      lastLigaText = text.slice(0, 6000);
      const names = ligaNames(text, print);
      if (names.length) finish(names);
    } catch {
      // Not a message of ours.
    }
  };
  return (
    <View style={{ height: 0, overflow: 'hidden' }} pointerEvents="none">
      <WebView
        ref={web as never}
        source={{ uri: ligaPrintSearch(print) }}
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
