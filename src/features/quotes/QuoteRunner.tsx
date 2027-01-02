import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import React, { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { allowNotices, clearNotice, hold, letGo, notice, onNoticeTap, quotesAlone, tell } from '../../native/behind';
import { navigation } from '../../navigation';
import { useStore } from '../../store';
import { flushStorage } from '../../store/storage';
import { alert, toast } from '../../ui/Dialog';
import { cardCode } from '../../lib/format';
import { ligaFinish } from '../cards/finishes';
import { fillEmptyPrices } from '../collection/offers';
import { copyLang, keepSiblings, keepSummary, type LigaReading } from './keepReading';
import { ligaEdition, ligaPrintOf, readsAlone } from './liga';
import { logPlain, logRead } from './quoteLog';
import { LigaAuto, type LigaSummary } from './LigaAuto';
import { isHumanCheck, otherCard } from './ligaPage';
import { AUTO_EVERY, autoQueue } from './queue';
import { useQuotes } from './quotes';
import { STREAK, useRunner, type Failure } from './runner';

/** Rest between two cards, so the store gets its pages at the pace of someone browsing; longer when nobody is waiting. */
const REST = 1200;
const AUTO_REST = 5000;
/** The app opens in peace before it starts to quote by itself. */
const AUTO_WAIT = 8000;
/** Name of the hold on the display, so that letting go of it leaves any other hold alone. */
const AWAKE = 'quote-all';

/** Starts a run by itself when one is due: at most one in AUTO_EVERY, and never over another. */
function startAlone() {
  const { settings, cards, owned, states } = useStore.getState();
  const { liga, pages, tried, autoAt } = useQuotes.getState();
  const s = useRunner.getState();
  const now = Date.now();
  if (settings.autoQuote === false || !quotesAlone() || AppState.currentState !== 'active') return;
  if (s.running && s.at < s.queue.length) return;
  if (s.stop?.why === 'check' || now - (autoAt ?? 0) < AUTO_EVERY) return;
  const queue = autoQueue({ cards, owned, states, liga, pages, lacking: [], now, alone: readsAlone }, tried);
  if (!queue.length) return;
  if (settings.autoQuoteTold) return s.start('auto', queue);
  // The first time, it says what it is about to do before Android asks about notifications. Closed
  // without an answer it quotes nothing, and asks again when the next run would be due.
  useQuotes.getState().setAutoAt(now);
  const answer = (autoQuote: boolean) => useStore.getState().setSettings({ autoQuoteTold: true, autoQuote });
  alert(
    'Cotação automática',
    'O Pokédeck agora atualiza sozinho os preços da Liga, algumas cartas por vez, mesmo com o app minimizado. Quando a Liga pedir a verificação de que é uma pessoa, ele para e avisa numa notificação. Você pode desligar em Ajustes.',
    [
      { text: 'Desligar', style: 'cancel', onPress: () => answer(false) },
      {
        text: 'Pode cotar',
        onPress: () => {
          answer(true);
          void allowNotices(true).then(() => useRunner.getState().start('auto', queue));
        },
      },
    ],
  );
}

/** Does the run of quotes (see runner.ts), at the root of the app so that no screen ends it. */
export function QuoteRunner() {
  const { run, scope, queue, at, running, since } = useRunner();
  const card = at < queue.length ? queue[at] : undefined;
  const working = running && !!card;
  const auto = scope === 'auto';
  // Page of the card in turn; `try` makes a second attempt at the same card load again.
  const [page, setPage] = useState<{ cardId: string; run: number; uri: string; label?: string; try: number } | null>(null);
  // Finishes whose page was read for another finish of the card and had no price for them.
  const known = useRef(new Set<string>());
  // Cards in a row without a price. They only count as tried once a page after them shows the store was answering.
  const streak = useRef<string[]>([]);
  const tries = useRef(0);
  const [front, setFront] = useState(() => AppState.currentState !== 'background');
  // Whether Android lets the run go on out of sight. Without it, a page read with the display
  // locked or another app in front would only look like a card without a price.
  const [held, setHeld] = useState(false);
  const holding = useRef(false);

  useEffect(() => {
    known.current.clear();
    streak.current = [];
    setPage(null);
  }, [run]);

  useEffect(() => {
    if (!working) return;
    let alive = true;
    const lost = () => {
      holding.current = false;
      if (alive) setHeld(false);
    };
    clearNotice();
    void hold('Cotando na Liga', 'Começando…', lost).then((ok) => {
      if (!alive) return;
      holding.current = ok;
      setHeld(ok);
      // No service: the display stays on instead, for a run the person asked for.
      if (!ok && !auto) activateKeepAwakeAsync(AWAKE).catch(() => {});
    });
    return () => {
      alive = false;
      lost();
      setHeld(false);
      void letGo(flushStorage);
      deactivateKeepAwake(AWAKE).catch(() => {});
    };
  }, [working, auto]);

  // Out of sight without the service, the card in turn is given up without counting as a failure,
  // and it is read again from the start when the app is back in front.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setFront(state !== 'background'));
    return () => sub.remove();
  }, []);
  const able = front || held;
  useEffect(() => {
    if (!able) setPage(null);
  }, [able]);

  // By itself: a while after the app opens, and whenever it comes back to the front.
  useEffect(() => {
    if (!front) return;
    const t = setTimeout(startAlone, AUTO_WAIT);
    return () => clearTimeout(t);
  }, [front]);
  // A run the app started counts from when it ended or stopped: cut short, it goes on at the next opening.
  const ended = auto && !running && at < queue.length ? 'stopped' : auto && !!queue.length && !card ? 'done' : undefined;
  useEffect(() => {
    if (ended) useQuotes.getState().setAutoAt(Date.now());
  }, [ended, run]);

  // The notice of the check was tapped: the page opens, and the run goes on once the person is past it.
  useEffect(
    () =>
      onNoticeTap((cardId) => {
        // Android closed the app meanwhile: with the run gone, a new one starts by itself.
        if (!useRunner.getState().stop) useQuotes.getState().setAutoAt(0);
        setTimeout(() => navigation.navigate('LigaQuote', { cardId }), 300);
      }),
    [],
  );

  // Finds the page of the card in turn, after a short rest.
  useEffect(() => {
    if (!working || !able || !card || page) return;
    const { next, fail } = useRunner.getState();
    const skip = (why: Failure['why']) => {
      useQuotes.getState().setTried(card.id);
      fail({ cardId: card.id, why });
      next();
    };
    // Quoted meanwhile: by hand, on the page opened from here, or with another finish of the card.
    if ((useQuotes.getState().liga[card.id]?.at ?? 0) >= since) return next();
    if (known.current.has(card.id)) return skip('price');
    let alive = true;
    const t = setTimeout(
      () => {
        tell(`Carta ${at + 1} de ${queue.length}: ${card.name} · ${cardCode(card)}`, at, queue.length);
        void ligaPrintOf(card).then((print) => {
          if (!alive) return;
          // A stamp that is not of a Prize Pack has no page of its own, and the foils of a card with
          // more than one cannot be told apart.
          // The page the person priced the card on by hand is read in place of the one built here.
          const kept = useQuotes.getState().pages[card.id];
          const uri = kept ?? print.page;
          if (!uri || !readsAlone(card)) {
            logPlain(card, !readsAlone(card) ? 'eye' : !print.search ? 'name' : 'number', { from: auto ? 'auto' : 'queue', lang: copyLang(card.id) });
            return skip('page');
          }
          setPage({ cardId: card.id, run, uri, label: kept ? undefined : print.label, try: ++tries.current });
        });
      },
      at === 0 ? 0 : auto ? AUTO_REST : REST,
    );
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [working, able, card, page, at, since, run, auto, queue.length]);

  const onRead = async (found: LigaSummary | null, pageText: string, reading?: LigaReading) => {
    if (!card || !page || page.cardId !== card.id || page.run !== run) return;
    // A page that ran out of time while the app was held says nothing about the card: read it again.
    if (!found && AppState.currentState === 'background' && !holding.current) return setPage(null);
    const s = useRunner.getState();
    const go = () => {
      if (useRunner.getState().run !== run) return;
      setPage(null);
      s.next();
    };
    const answered = () => {
      for (const id of streak.current) useQuotes.getState().setTried(id);
      streak.current = [];
    };
    const away = AppState.currentState !== 'active';
    const from = auto ? 'auto' : 'queue';
    if (found) keepSummary(card.id, found);
    logRead(card, !!found, pageText, reading, { from, lang: copyLang(card.id), uri: page.uri, label: page.label, edition: { name: card.setName, code: card.setCode }, prizePack: !!ligaEdition(card) });
    if (found) {
      fillEmptyPrices(card.id);
      answered();
      // The other finishes are on the same page: priced now, they need no visit of their own.
      if (reading) for (const id of await keepSiblings(card, page.uri, reading, queue.map((c) => c.id), from).catch(() => [])) known.current.add(id);
      return go();
    }
    if (isHumanCheck(pageText)) {
      // The same card is tried again once the person has answered the check.
      setPage(null);
      s.halt({ cardId: card.id, why: 'check' });
      if (away) void notice('A Liga pediu a verificação', 'Toque para passar por ela. A cotação continua de onde parou.', card.id);
      else if (auto) toast('A Liga pediu a verificação de que é uma pessoa. Toque em Cotações, no Início, para passar por ela.', true);
      return;
    }
    if (reading && otherCard(reading.text, page.label)) {
      // The store answered, with another card: nothing is kept, and it is no sign of a check.
      answered();
      useQuotes.getState().setTried(card.id);
      s.fail({ cardId: card.id, why: 'other' });
      return go();
    }
    s.fail({ cardId: card.id, why: 'price' });
    streak.current.push(card.id);
    if (streak.current.length >= STREAK) {
      // It may be the store that is not answering, so these cards are not put aside.
      streak.current = [];
      s.halt({ cardId: card.id, why: 'streak' });
      if (away) void notice('A cotação parou', `${STREAK} cartas seguidas vieram sem preço. Toque para abrir a página da Liga e continuar.`, card.id);
      else if (auto) toast('A cotação parou: várias cartas seguidas sem preço. Toque em Cotações, no Início, para ver.', true);
    } else if (at + 1 >= queue.length) answered();
    go();
  };

  if (!page || !card || !working || !able) return null;
  return <LigaAuto away key={`${page.cardId}-${page.try}`} uri={page.uri} onDone={onRead} finish={ligaFinish(card)} lang={copyLang(card.id)} label={page.label} edition={{ name: card.setName, code: card.setCode }} prizePack={!!ligaEdition(card)} />;
}
