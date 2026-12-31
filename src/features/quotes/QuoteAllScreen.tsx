import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { ActivityIndicator, AppState, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isExact, useQuotes } from './quotes';
import { copyLang, keepSiblings, keepSummary, type LigaReading } from './keepReading';
import { otherCard } from './ligaPage';
import { SCOPES, quoteQueue, type QuoteScope } from './queue';
import { useDeckNeeds } from '../../hooks';
import { LigaAuto, type LigaSummary } from './LigaAuto';
import { ligaFinish } from '../cards/finishes';
import { Body, Button, Card_, Chip, H2, IconButton, Muted, ProgressBar, Screen, Title } from '../../ui/ui';
import { isHumanCheck, ligaEdition, ligaPrintOf, readsAlone } from './liga';
import { useLocalNames } from '../../data/local';
import type { StackProps } from '../../navigation';
import { useStore } from '../../store';
import { usePalette } from '../../ui/theme';
import type { Card } from '../../types';
import { cardCode, count, fmtBRL } from '../../lib/format';
import { fillEmptyPrices } from '../collection/offers';
import { TERMS } from '../../ui/terms';

/** Why the queue stopped by itself: the store asked for its check, or several cards in a row had no price. */
type Stop = { cardId: string; why: 'check' | 'streak' };
/** Rest between two cards, so the store gets its pages at the pace of someone browsing. */
const REST = 1200;
const STREAK = 3;
/** Name of this screen's hold on the display, so that letting go of it leaves any other hold alone. */
const AWAKE = 'quote-all';

const SCOPE_LABELS: Record<QuoteScope, string> = { missing: 'Na coleção, sem preço', old: 'Preço com mais de 7 dias', want: TERMS.want, decks: 'Faltantes dos decks' };
const SCOPE_TITLES: Record<QuoteScope, string> = { missing: 'Cotar as que faltam', old: 'Atualizar cotações', want: 'Cotar a lista de desejos', decks: 'Cotar faltantes dos decks' };

const queueOf = (scope: QuoteScope, lacking: string[]): Card[] => {
  const { owned, cards, states } = useStore.getState();
  const { liga, pages } = useQuotes.getState();
  return quoteQueue(scope, { cards, owned, states, liga, pages, lacking, now: Date.now(), alone: readsAlone });
};

/** The cards of a list given by another screen that have no quote yet. */
const listed = (ids: string[]): Card[] => {
  const { cards } = useStore.getState();
  const { liga } = useQuotes.getState();
  return Array.from(new Set(ids)).filter((id) => !liga[id] && cards[id]).map((id) => cards[id]);
};

/**
 * Quotes at Liga Pokémon, one after the other, the cards of a scope (see QuoteScope). Each page loads
 * out of sight, as on the page of a card. When the store asks for its check that a person is
 * browsing, the queue stops and the page is shown, for the person to answer it.
 */
export function QuoteAllScreen({ navigation, route }: StackProps<'QuoteAll'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const local = useLocalNames();
  const liga = useQuotes((s) => s.liga);
  const { rows: needs } = useDeckNeeds();
  const lacking = useMemo(() => needs.filter((r) => r.missing > 0).map((r) => r.cardId), [needs]);
  const ids = route.params?.ids;
  const [scope, setScope] = useState<QuoteScope>(route.params?.scope ?? 'missing');
  const [queue, setQueue] = useState(() => (ids ? listed(ids) : queueOf(scope, lacking)));
  // A quote taken after this moment is of this run; an older one is what the run came to renew.
  const [since, setSince] = useState(() => Date.now());
  const fresh = useCallback((cardId: string) => (useQuotes.getState().liga[cardId]?.at ?? 0) >= since, [since]);
  const [at, setAt] = useState(0);
  const [running, setRunning] = useState(true);
  const [stop, setStop] = useState<Stop | null>(null);
  // Page of the card being quoted; `try` makes a second attempt at the same card load again.
  const [page, setPage] = useState<{ cardId: string; uri: string; label?: string; try: number } | null>(null);
  // Cards that left the queue without a price: no page of their own at the store, or a page without one.
  const [failed, setFailed] = useState<{ cardId: string; why: 'page' | 'price' | 'other' }[]>([]);
  // Finishes whose page was read for another finish of the card and had no price for them.
  const known = useRef(new Set<string>());
  const streak = useRef(0);
  const tries = useRef(0);
  const card = at < queue.length ? queue[at] : undefined;
  const done = !card;
  // Whether the app is in front. With the display locked or another app in front, Android stops the
  // hidden page and the timers, so a card read then would only look like a card without a price.
  const [front, setFront] = useState(() => AppState.currentState !== 'background');

  // The display stays on while the queue runs: a locked phone stops the hidden pages.
  const working = running && !done;
  useEffect(() => {
    if (!working) return;
    activateKeepAwakeAsync(AWAKE).catch(() => {});
    return () => {
      deactivateKeepAwake(AWAKE).catch(() => {});
    };
  }, [working]);

  // Locked anyway (the power button) or left for another app: the card in turn is given up without
  // counting as a failure, and it is read again from the start when the app is back in front.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const here = state !== 'background';
      setFront(here);
      if (!here) setPage(null);
    });
    return () => sub.remove();
  }, []);

  const next = useCallback(() => {
    setPage(null);
    setAt((i) => i + 1);
  }, []);

  // Counts the lists started, so what a page of the list before still answers does not move this one.
  const run = useRef(0);
  const pick = (to: QuoteScope) => {
    run.current++;
    setScope(to);
    setQueue(queueOf(to, lacking));
    setSince(Date.now());
    setAt(0);
    setPage(null);
    setFailed([]);
    setStop(null);
    setRunning(true);
    known.current.clear();
    streak.current = 0;
  };

  // Finds the page of the card in turn, after a short rest.
  useEffect(() => {
    if (!running || !front || !card || page) return;
    // Quoted meanwhile: by hand, on the page opened from here, or with another finish of the card.
    if (fresh(card.id)) return next();
    if (known.current.has(card.id)) {
      setFailed((f) => [...f, { cardId: card.id, why: 'price' }]);
      return next();
    }
    let alive = true;
    const t = setTimeout(
      () => {
        ligaPrintOf(card).then((print) => {
          if (!alive) return;
          // A stamp that is not of a Prize Pack has no page of its own, and the foils of a card with
          // more than one cannot be told apart.
          // The page the person priced the card on by hand is read in place of the one built here.
          const kept = useQuotes.getState().pages[card.id];
          const uri = kept ?? print.page;
          if (!uri || !readsAlone(card)) {
            setFailed((f) => [...f, { cardId: card.id, why: 'page' }]);
            return next();
          }
          setPage({ cardId: card.id, uri, label: kept ? undefined : print.label, try: ++tries.current });
        });
      },
      at === 0 ? 0 : REST,
    );
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [running, front, card, page, at, next, fresh]);

  const onRead = async (found: LigaSummary | null, pageText: string, reading?: LigaReading) => {
    if (!card || !page || page.cardId !== card.id) return;
    // A page that ran out of time while the app was away says nothing about the card: read it again.
    if (!found && AppState.currentState === 'background') return setPage(null);
    if (found) {
      keepSummary(card.id, found);
      fillEmptyPrices(card.id);
      streak.current = 0;
      // The other finishes are on the same page: priced now, they need no visit of their own.
      const mine = run.current;
      if (reading) for (const id of await keepSiblings(card, page.uri, reading, queue.map((c) => c.id)).catch(() => [])) known.current.add(id);
      return mine === run.current ? next() : undefined;
    }
    if (isHumanCheck(pageText)) {
      // The same card is tried again once the person has answered the check.
      setPage(null);
      setRunning(false);
      return setStop({ cardId: card.id, why: 'check' });
    }
    if (reading && otherCard(reading.text, page.label)) {
      // The store answered, with another card: nothing is kept, and it is no sign of a check.
      setFailed((f) => [...f, { cardId: card.id, why: 'other' }]);
      return next();
    }
    setFailed((f) => [...f, { cardId: card.id, why: 'price' }]);
    if (++streak.current >= STREAK) {
      streak.current = 0;
      setRunning(false);
      setStop({ cardId: card.id, why: 'streak' });
    }
    next();
  };

  // Back from the page of the store: the queue goes on by itself.
  const away = useRef(false);
  useEffect(
    () =>
      navigation.addListener('focus', () => {
        if (!away.current) return;
        away.current = false;
        setStop(null);
        setRunning(true);
      }),
    [navigation],
  );
  const openPage = (cardId: string, resume: boolean) => {
    away.current = resume;
    navigation.navigate('LigaQuote', { cardId });
  };

  const quoted = useMemo(() => queue.filter((c) => (liga[c.id]?.at ?? 0) >= since), [queue, liga, since]);
  const left = failed.filter((f) => (liga[f.cardId]?.at ?? 0) < since);
  const name = (id: string) => {
    const c = queue.find((x) => x.id === id);
    return c ? `${local.name(c)} · ${cardCode(c)}` : id;
  };

  return (
    <Screen>
      {page && running && front ? <LigaAuto key={`${page.cardId}-${page.try}`} uri={page.uri} onDone={onRead} finish={card ? ligaFinish(card) : undefined} lang={card ? copyLang(card.id) : undefined} label={page.label} prizePack={!!card && !!ligaEdition(card)} /> : null}
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: insets.bottom + 32, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
          <View style={{ flex: 1 }}>
            <Title style={{ fontSize: 22 }}>{ids ? SCOPE_TITLES.missing : SCOPE_TITLES[scope]}</Title>
            <Muted>Preço de cada carta na Liga Pokémon, uma após a outra.</Muted>
          </View>
        </View>

        {!ids ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SCOPES.map((x) => (
              <Chip key={x} label={SCOPE_LABELS[x]} active={x === scope} onPress={() => (x === scope && !done ? undefined : pick(x))} />
            ))}
          </View>
        ) : null}

        {!queue.length ? (
          <Card_>
            <H2>Tudo cotado</H2>
            <Muted>
              {ids || scope === 'missing'
                ? 'Todas estas cartas já têm cotação. Para atualizar uma, abra a carta e toque em "Atualizar cotação".'
                : scope === 'old'
                  ? 'Nenhuma cotação que o app sabe reler tem mais de 7 dias. O preço que você escolheu à mão só é trocado quando o link da página ficou gravado.'
                  : scope === 'want'
                    ? 'Nenhuma carta da lista de desejos está sem cotação ou com cotação de mais de 7 dias.'
                    : 'Nenhuma carta que falta nos decks está sem cotação ou com cotação de mais de 7 dias.'}
            </Muted>
          </Card_>
        ) : (
          <Card_>
            <H2>{done ? 'Terminei' : stop ? 'Parei aqui' : running ? `Carta ${at + 1} de ${queue.length}` : 'Em pausa'}</H2>
            <ProgressBar value={Math.min(at, queue.length)} total={queue.length} label={false} />
            {done ? (
              <Muted>{quoted.length ? 'Os totais do app já contam com as cartas cotadas agora.' : 'Nenhuma carta ganhou cotação desta vez.'}</Muted>
            ) : stop ? (
              <>
                <Muted>
                  {stop.why === 'check'
                    ? 'A Liga pediu a verificação de que é uma pessoa navegando. Abra a página, passe pela verificação e volte: a cotação continua de onde parou.'
                    : `${STREAK} cartas seguidas ficaram sem preço. A Liga pode estar pedindo uma verificação. Abra a página para conferir e volte: a cotação continua de onde parou.`}
                </Muted>
                <Button icon="search" label="Abrir a página da Liga" onPress={() => openPage(stop.cardId, true)} />
                <Button
                  small
                  variant="secondary"
                  label="Continuar sem abrir"
                  onPress={() => {
                    setStop(null);
                    setRunning(true);
                  }}
                />
              </>
            ) : (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {running ? <ActivityIndicator color={p.link} /> : null}
                  <Body style={{ flex: 1 }} numberOfLines={2}>
                    {running ? `Buscando o preço de ${name(card.id)}…` : `A próxima é ${name(card.id)}.`}
                  </Body>
                </View>
                <Button small variant="secondary" label={running ? 'Pausar' : 'Continuar'} onPress={() => setRunning(!running)} />
                <Muted style={{ fontSize: 12 }}>A tela do celular fica ligada enquanto a cotação roda, para ela não parar no bloqueio. Se você bloquear ou sair do app, a cotação espera e continua sozinha quando você voltar. O que já foi cotado fica guardado.</Muted>
              </>
            )}
          </Card_>
        )}

        {left.length ? (
          <Card_>
            <H2>{count(left.length, 'carta sem preço novo', 'cartas sem preço novo')}</H2>
            <Muted>Toque numa para ver a página dela na Liga e escolher o preço.</Muted>
            {left.map((f) => (
              <Pressable
                accessibilityRole="button"
                key={f.cardId}
                accessibilityLabel={`Abrir ${name(f.cardId)} na Liga`}
                onPress={() => openPage(f.cardId, false)}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}
              >
                <View style={{ flex: 1 }}>
                  <Body style={{ fontWeight: '600' }}>{name(f.cardId)}</Body>
                  <Muted style={{ fontSize: 12 }}>{f.why === 'page' ? 'Sem página própria na Liga: procure pelo nome' : f.why === 'other' ? 'A Liga abriu outra carta: nada foi gravado' : 'A página não mostrou o preço'}</Muted>
                </View>
                <Body style={{ fontSize: 13, fontWeight: '700', color: p.link }}>Abrir</Body>
              </Pressable>
            ))}
          </Card_>
        ) : null}

        {quoted.length ? (
          <Card_>
            <H2>{count(quoted.length, 'carta cotada agora', 'cartas cotadas agora')}</H2>
            {quoted
              .slice()
              .reverse()
              .map((c) => (
                <Pressable
                  accessibilityRole="button"
                  key={c.id}
                  accessibilityLabel={`Abrir ${name(c.id)}`}
                  onPress={() => navigation.navigate('Card', { cardId: c.id, around: quoted.map((x) => x.id) })}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, opacity: pressed ? 0.6 : 1 })}
                >
                  <Body style={{ flex: 1 }} numberOfLines={1}>
                    {name(c.id)}
                  </Body>
                  <Body style={{ fontWeight: '700' }}>{`${isExact(liga[c.id]) ? '' : '≈ '}${fmtBRL(liga[c.id].brl)}${liga[c.id].cond ? ` · ${liga[c.id].cond}` : ''}`}</Body>
                </Pressable>
              ))}
          </Card_>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
