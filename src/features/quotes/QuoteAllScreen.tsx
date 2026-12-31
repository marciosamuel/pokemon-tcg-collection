import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { ActivityIndicator, AppState, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { priceFor, useQuotes } from './quotes';
import { LigaAuto, type LigaSummary } from './LigaAuto';
import { ligaFinish } from '../cards/finishes';
import { Body, Button, Card_, H2, IconButton, Muted, ProgressBar, Screen, Title } from '../../ui/ui';
import { isHumanCheck, ligaPrintOf } from './liga';
import { useLocalNames } from '../../data/local';
import type { StackProps } from '../../navigation';
import { useStore } from '../../store';
import { usePalette } from '../../ui/theme';
import { LANGS, type Card, type Condition, type Lang } from '../../types';
import { cardCode, count, fmtBRL } from '../../lib/format';
import { fillEmptyPrices } from '../collection/offers';

/** Why the queue stopped by itself: the store asked for its check, or several cards in a row had no price. */
type Stop = { cardId: string; why: 'check' | 'streak' };
/** Rest between two cards, so the store gets its pages at the pace of someone browsing. */
const REST = 1200;
const STREAK = 3;
/** Name of this screen's hold on the display, so that letting go of it leaves any other hold alone. */
const AWAKE = 'quote-all';

/** The owned cards that have no quote yet, in the order they joined the collection. */
function missingQuotes(only?: string[]): Card[] {
  const { owned, cards, states } = useStore.getState();
  const { liga } = useQuotes.getState();
  const ids = new Set<string>();
  for (const o of Object.values(owned)) if (o.qty > 0 && !liga[o.cardId] && cards[o.cardId] && (!only || only.includes(o.cardId))) ids.add(o.cardId);
  return Array.from(ids)
    .sort((a, b) => (states[a]?.addedAt ?? 0) - (states[b]?.addedAt ?? 0))
    .map((id) => cards[id]);
}

/**
 * Quotes at Liga Pokémon, one after the other, every owned card that has no quote. Each page loads
 * out of sight, as on the page of a card. When the store asks for its check that a person is
 * browsing, the queue stops and the page is shown, for the person to answer it.
 */
/** The language of the copy a quote is for: the one of a copy the person has, else the usual one. */
const copyLang = (cardId: string): Lang => {
  const { owned, settings } = useStore.getState();
  const mine = Object.values(owned).filter((o) => o.cardId === cardId && o.qty > 0);
  return LANGS.find((l) => mine.some((o) => o.lang === l)) ?? settings.defaultLang;
};

export function QuoteAllScreen({ navigation, route }: StackProps<'QuoteAll'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const local = useLocalNames();
  const liga = useQuotes((s) => s.liga);
  const [queue] = useState(() => missingQuotes(route.params?.ids));
  const [at, setAt] = useState(0);
  const [running, setRunning] = useState(true);
  const [stop, setStop] = useState<Stop | null>(null);
  // Page of the card being quoted; `try` makes a second attempt at the same card load again.
  const [page, setPage] = useState<{ cardId: string; uri: string; try: number } | null>(null);
  // Cards that left the queue without a price: no page of their own at the store, or a page without one.
  const [failed, setFailed] = useState<{ cardId: string; why: 'page' | 'price' }[]>([]);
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

  // Finds the page of the card in turn, after a short rest.
  useEffect(() => {
    if (!running || !front || !card || page) return;
    // Quoted meanwhile by hand, on the page opened from here.
    if (useQuotes.getState().liga[card.id]) return next();
    let alive = true;
    const t = setTimeout(
      () => {
        ligaPrintOf(card).then((print) => {
          if (!alive) return;
          // A stamped print shares the page of the card it reproduces, where the app cannot tell them
          // apart, and so does a card with more than one foil.
          // The page the person priced the card on by hand is read in place of the one built here.
          const uri = useQuotes.getState().pages[card.id] ?? print.page;
          if (!uri || card.stamp || !ligaFinish(card)) {
            setFailed((f) => [...f, { cardId: card.id, why: 'page' }]);
            return next();
          }
          setPage({ cardId: card.id, uri, try: ++tries.current });
        });
      },
      at === 0 ? 0 : REST,
    );
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [running, front, card, page, at, next]);

  const onRead = (found: LigaSummary | null, pageText: string) => {
    if (!card || !page || page.cardId !== card.id) return;
    // A page that ran out of time while the app was away says nothing about the card: read it again.
    if (!found && AppState.currentState === 'background') return setPage(null);
    if (found) {
      const { conds } = useQuotes.getState();
      const mine = Object.values(useStore.getState().owned).filter((o) => o.cardId === card.id);
      const cond: Condition = conds[card.id] ?? mine.find((o) => o.condition)?.condition ?? 'NM';
      const { brl, cond: of } = priceFor(found, cond);
      useQuotes.getState().setLiga(card.id, brl, { auto: true, cond: of, byCond: found.byCond, lang: found.lang, about: found.about, min: found.min, avg: found.avg, max: found.max });
      fillEmptyPrices(card.id);
      streak.current = 0;
      return next();
    }
    if (isHumanCheck(pageText)) {
      // The same card is tried again once the person has answered the check.
      setPage(null);
      setRunning(false);
      return setStop({ cardId: card.id, why: 'check' });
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

  const quoted = useMemo(() => queue.filter((c) => liga[c.id]), [queue, liga]);
  const left = failed.filter((f) => !liga[f.cardId]);
  const name = (id: string) => {
    const c = queue.find((x) => x.id === id);
    return c ? `${local.name(c)} · ${cardCode(c)}` : id;
  };

  return (
    <Screen>
      {page && running && front ? <LigaAuto key={`${page.cardId}-${page.try}`} uri={page.uri} onDone={onRead} finish={card ? ligaFinish(card) : undefined} lang={card ? copyLang(card.id) : undefined} /> : null}
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: insets.bottom + 32, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
          <View style={{ flex: 1 }}>
            <Title style={{ fontSize: 22 }}>Cotar as que faltam</Title>
            <Muted>Preço de cada carta na Liga Pokémon, uma após a outra.</Muted>
          </View>
        </View>

        {!queue.length ? (
          <Card_>
            <H2>Tudo cotado</H2>
            <Muted>Todas as cartas que você tem já têm cotação. Para atualizar uma, abra a carta e toque em "Atualizar cotação".</Muted>
          </Card_>
        ) : (
          <Card_>
            <H2>{done ? 'Terminei' : stop ? 'Parei aqui' : running ? `Carta ${at + 1} de ${queue.length}` : 'Em pausa'}</H2>
            <ProgressBar value={Math.min(at, queue.length)} total={queue.length} label={false} />
            {done ? (
              <Muted>{quoted.length ? 'O valor da coleção no Início já conta com as cartas cotadas agora.' : 'Nenhuma carta ganhou cotação desta vez.'}</Muted>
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
            <H2>{count(left.length, 'carta sem preço', 'cartas sem preço')}</H2>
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
                  <Muted style={{ fontSize: 12 }}>{f.why === 'page' ? 'Sem página própria na Liga: procure pelo nome' : 'A página não mostrou o preço'}</Muted>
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
                  <Body style={{ fontWeight: '700' }}>{`${fmtBRL(liga[c.id].brl)}${liga[c.id].cond ? ` · ${liga[c.id].cond}` : ''}`}</Body>
                </Pressable>
              ))}
          </Card_>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
