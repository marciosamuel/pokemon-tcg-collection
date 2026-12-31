import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { HiddenPage } from '../../native/hiddenPage';
import { WebView, type WebViewMessageEvent } from '../../native/webview';
import type { Lang } from '../../types';
import type { LigaFinish } from '../../lib/format';
import { ligaSummary, otherCard, type LigaSummary } from './ligaPage';
import type { LigaReading } from './keepReading';

/**
 * Sends the text of the page to the app, more than once because the offers arrive after the page.
 * The language of an offer is a flag, not text, so with the text goes one entry per offer (each ends
 * at its "Comprar") with what its row carries besides text: titles, picture names, flag styles.
 */
export const READ_PAGE = `(function () {
  function offers() {
    var out = [], cur = [], all = document.body.getElementsByTagName('*');
    var attrs = ['title', 'alt', 'aria-label', 'data-original-title', 'data-tooltip', 'data-lang', 'data-idioma', 'data-language'];
    for (var i = 0; i < all.length && out.length < 80; i++) {
      var el = all[i];
      if (!el.children.length) {
        var t = (el.textContent || '').replace(/\\s+/g, ' ').trim();
        if (/^Lojas Vendendo$/i.test(t)) { out = []; cur = []; continue; }
        if (t === 'Comprar' && el.getClientRects().length) { out.push(cur.join(' | ').slice(0, 400)); cur = []; continue; }
      }
      for (var j = 0; j < attrs.length; j++) {
        var v = el.getAttribute(attrs[j]);
        if (v) cur.push(v);
      }
      if (el.tagName === 'IMG') {
        var src = el.getAttribute('src') || el.getAttribute('data-src') || '';
        if (src && src.indexOf('data:') !== 0) cur.push('img:' + src.split('?')[0].slice(-60));
      }
      var c = typeof el.className === 'string' ? el.className : '';
      if (/flag|idioma|lang|bandeira/i.test(c)) cur.push('class:' + c);
    }
    return out;
  }
  function send() {
    try {
      var text = document.body ? document.body.innerText : '';
      var rows = [];
      try { rows = offers(); } catch (e) {}
      window.ReactNativeWebView.postMessage(JSON.stringify({ text: text.slice(0, 60000), url: location.href, offers: rows }));
    } catch (e) {}
  }
  send();
  setTimeout(send, 1500);
  setTimeout(send, 4000);
  setTimeout(send, 7000);
})();
true;`;

/** The text of a page with what its offers carry besides text, for a report of a reading that failed. */
export const pageReport = (text: string, offers?: string[]) =>
  `${text.slice(0, 7000)}${offers?.length ? `\n\nAnúncios (o que cada um traz além do texto):\n${offers.map((o, i) => `${i + 1}. ${o}`).join('\n').slice(0, 5000)}` : ''}`;

/**
 * What the reading still does not know of the page: the lists of offers its scripts carry, two rows of
 * offers and the filters, as they are written. Only asked for by "Copiar o texto da página", for the
 * person to paste in a report.
 */
export const READ_STRUCTURE = `(function () {
  var out = [];
  function add(name, value) { out.push('## ' + name + '\\n' + String(value).replace(/\\s+/g, ' ')); }
  try {
    var seen = {}, scripts = document.scripts;
    for (var i = 0; i < scripts.length && out.length < 12; i++) {
      var re = /(?:var|let|const)\\s+(\\w*(?:card|stock|estoque|preco|price|idioma|lang|quali|extra|edic|edit)\\w*)\\s*=\\s*([\\[{][\\s\\S]{0,900})/gi, m;
      while ((m = re.exec(scripts[i].textContent || '')) && out.length < 12) {
        if (seen[m[1]]) continue;
        seen[m[1]] = 1;
        add('script ' + m[1], m[2]);
      }
    }
    var leaves = document.body.getElementsByTagName('*'), rows = 0, filters = {};
    for (var j = 0; j < leaves.length; j++) {
      var el = leaves[j];
      if (el.children.length) continue;
      var t = (el.textContent || '').trim();
      if (t === 'Comprar' && rows < 2 && el.getClientRects().length) {
        var row = el;
        while (row.parentElement && !/#\\S+/.test(row.textContent || '')) row = row.parentElement;
        rows++;
        add('anuncio ' + rows, row.outerHTML.slice(0, 2500));
      }
      if (/^(Extras|Qualidades|Idiomas)$/.test(t) && !filters[t] && el.parentElement) {
        filters[t] = 1;
        var box = el.parentElement.parentElement || el.parentElement;
        add('filtro ' + t, box.outerHTML.slice(0, 1500));
      }
      if (/^ver mais$/i.test(t) && !filters.more && rows) { filters.more = 1; add('ver mais', (el.parentElement || el).outerHTML.slice(0, 600)); }
    }
  } catch (e) { add('erro', e); }
  window.ReactNativeWebView.postMessage(JSON.stringify({ structure: out.join('\\n').slice(0, 16000) }));
})();
true;`;

export { ligaSummary, type LigaSummary } from './ligaPage';

/** What the last page read on its own said, to report a card whose price was not found. */
export let lastLigaText = '';

/**
 * Reads the price of a card at Liga Pokémon without showing the page: the page loads in a browser
 * of the phone kept out of sight, and `onDone` gets the prices (of the offers in `lang`, when the page
 * tells the language of each), or null after `timeout` ms without them. With `label` ("Bronzong (064/084)"),
 * a page of another card is refused. The page as it was read comes last, for the other finishes on it.
 */
export function LigaAuto({ uri, onDone, timeout = 15000, finish: kind = 'normal', lang, label, prizePack = false, away = false }: { uri: string; /** The page has to load with the app out of sight too. */ away?: boolean; label?: string; /** The print asked for is the one of a Prize Pack. */ prizePack?: boolean; onDone: (found: LigaSummary | null, pageText: string, reading?: LigaReading) => void; timeout?: number; finish?: LigaFinish; /** Language of the copy to price. */ lang?: Lang }) {
  const web = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const done = useRef(false);
  // What this page last showed, handed over with the result: it tells a page without a price from a check of the store.
  const seen = useRef('');
  const reading = useRef<LigaReading | undefined>(undefined);
  // A range without the list of stores: kept while the list may still arrive.
  const range = useRef<LigaSummary | null>(null);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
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
    const t = setTimeout(() => finish(range.current), timeout);
    return () => {
      clearTimeout(t);
      clearTimeout(wait.current);
      done.current = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uri, timeout]);

  const onData = (data: string) => {
    try {
      const { text, offers } = JSON.parse(data) as { text?: string; offers?: string[] };
      if (!text) return;
      lastLigaText = seen.current = pageReport(text, offers);
      reading.current = { text, offers };
      if (otherCard(text, label)) return finish(null);
      const found = ligaSummary(text, kind, { lang, offers, prizePack });
      if (!found) return;
      // The offers, which say the condition of each copy, come a little after the rest of the page.
      if (Object.keys(found.byCond).length) return finish(found);
      if (!range.current) wait.current = setTimeout(() => finish(range.current), 6000);
      range.current = found;
    } catch {
      // Not a message of ours.
    }
  };

  if (away) return <HiddenPage uri={uri} script={READ_PAGE} onMessage={onData} />;
  return (
    // Zero height hides the page; the browser inside keeps a real size so the page lays out as usual.
    <View style={{ height: 0, overflow: 'hidden' }} pointerEvents="none">
      <WebView
        ref={web as never}
        source={{ uri }}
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
