import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { HiddenPage } from '../../native/hiddenPage';
import { WebView, type WebViewMessageEvent } from '../../native/webview';
import type { Lang } from '../../types';
import type { LigaFinish } from '../../lib/format';
import { READ_PAGE } from './pageScripts';
import { otherPadding } from './edition';
import { foundNothing, isHumanCheck, ligaSummary, listedPage, otherCard, type Edition, type LigaSummary, type PageData, type PageLink } from './ligaPage';
import type { LigaReading } from './keepReading';

/** The text of a page with what its offers carry besides text, for a report of a reading that failed. */
export const pageReport = (text: string, offers?: string[]) =>
  `${text.slice(0, 7000)}${offers?.length ? `\n\nAnúncios (o que cada um traz além do texto):\n${offers.map((o, i) => `${i + 1}. ${o}`).join('\n').slice(0, 5000)}` : ''}`;

export { ligaSummary, type LigaSummary } from './ligaPage';

/** What the last page read on its own said, to report a card whose price was not found. */
export let lastLigaText = '';

/** How much longer a page that last showed the check of the store gets before the run stops for it. */
const CHECK_WAIT = 12000;

/**
 * Reads the price of a card at Liga Pokémon without showing the page: the page loads in a browser
 * of the phone kept out of sight, and `onDone` gets the prices (of the offers in `lang`, when the page
 * tells the language of each), or null after `timeout` ms without them. With `label` ("Bronzong (064/084)"),
 * a page of another card is refused. The page as it was read comes last, for the other finishes on it.
 */
export function LigaAuto({ uri, onDone, timeout = 15000, finish: kind = 'normal', lang, label, edition, prizePack = false, away = false }: { uri: string; /** Tells the card apart when the store lists more than one under the same name and numbering. */ edition?: Edition; /** The page has to load with the app out of sight too. */ away?: boolean; label?: string; /** The print asked for is the one of a Prize Pack. */ prizePack?: boolean; onDone: (found: LigaSummary | null, pageText: string, reading?: LigaReading) => void; timeout?: number; finish?: LigaFinish; /** Language of the copy to price. */ lang?: Lang }) {
  const web = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const done = useRef(false);
  // What this page last showed, handed over with the result: it tells a page without a price from a check of the store.
  const seen = useRef('');
  const reading = useRef<LigaReading | undefined>(undefined);
  // A range without the list of stores: kept while the list may still arrive.
  const range = useRef<LigaSummary | null>(null);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // The page of the card, when the address asked for opened a list with it.
  const [listed, setListed] = useState<{ from: string; to: string } | null>(null);
  const at = listed?.from === uri ? listed.to : uri;
  const finish = (found: LigaSummary | null) => {
    if (done.current) return;
    done.current = true;
    onDone(found, seen.current, reading.current);
  };
  useEffect(() => {
    done.current = false;
    range.current = null;
    seen.current = '';
    reading.current = undefined;
    lastLigaText = '';
    let t = setTimeout(() => {
      // The check may be over with the page of the card still on its way, which says nothing until it
      // is there. A check that is still up after this stays the answer, and is for the person.
      if (away && isHumanCheck(seen.current)) t = setTimeout(() => finish(range.current), CHECK_WAIT);
      else finish(range.current);
    }, timeout);
    return () => {
      clearTimeout(t);
      clearTimeout(wait.current);
      done.current = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, timeout, away]);

  const onData = (data: string) => {
    try {
      const { text, offers, data: facts, links } = JSON.parse(data) as { text?: string; offers?: string[]; data?: PageData; links?: PageLink[] };
      if (!text || done.current) return;
      lastLigaText = seen.current = pageReport(text, offers);
      reading.current = { text, offers, data: facts, opened: at };
      const next = at === uri ? (listedPage(text, links, uri, label, edition) ?? (foundNothing(text) ? otherPadding(uri) : undefined)) : undefined;
      if (next) return setListed({ from: uri, to: next });
      if (otherCard(text, label)) return finish(null);
      // The code of the card is not always the one of the store: another edition that opened by it is no answer.
      if (at !== uri && facts?.code && edition?.code && at === `${uri}&ed=${encodeURIComponent(edition.code)}` && facts.code !== edition.code) return finish(null);
      const found = ligaSummary(text, kind, { lang, offers, data: facts, prizePack });
      if (!found) return;
      // The offers, which say the condition of each copy, come a little after the rest of the page.
      if (Object.keys(found.byCond).length || facts) return finish(found);
      if (!range.current) wait.current = setTimeout(() => finish(range.current), 6000);
      range.current = found;
    } catch {
      // Not a message of ours.
    }
  };

  if (away) return <HiddenPage uri={at} script={READ_PAGE} onMessage={onData} />;
  return (
    // Zero height hides the page; the browser inside keeps a real size so the page lays out as usual.
    <View style={{ height: 0, overflow: 'hidden' }} pointerEvents="none">
      <WebView
        ref={web as never}
        source={{ uri: at }}
        style={{ width: 360, height: 640 }}
        injectedJavaScript={READ_PAGE}
        onLoadEnd={() => web.current?.injectJavaScript(READ_PAGE)}
        onMessage={(e: WebViewMessageEvent) => onData(e.nativeEvent.data)}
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
