import React, { useEffect, useMemo, useRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isExact, useQuotes } from './quotes';
import { SCOPES, quoteQueue, type QuoteScope } from './queue';
import { STREAK, unfinished, useRunner, type RunScope } from './runner';
import { useDeckNeeds } from '../../hooks';
import { allowNotices } from '../../native/behind';
import { Body, Button, Card_, Chip, H2, IconButton, Muted, ProgressBar, Screen, Title } from '../../ui/ui';
import { readsAlone } from './liga';
import { copyQuoteLog } from './quoteLog';
import { useLocalNames } from '../../data/local';
import type { StackProps } from '../../navigation';
import { useStore } from '../../store';
import { usePalette } from '../../ui/theme';
import type { Card } from '../../types';
import { cardCode, count, fmtBRL } from '../../lib/format';
import { TERMS } from '../../ui/terms';

const SCOPE_LABELS: Record<QuoteScope, string> = { missing: 'Na coleção, sem preço', old: 'Preço com mais de 7 dias', want: TERMS.want, decks: 'Faltantes dos decks' };
const SCOPE_TITLES: Record<RunScope, string> = { list: 'Cotar as que faltam', auto: 'Cotação automática', missing: 'Cotar as que faltam', old: 'Atualizar cotações', want: 'Cotar a lista de desejos', decks: 'Cotar faltantes dos decks' };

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
 * Quotes at Liga Pokémon, one after the other, the cards of a scope (see QuoteScope). The work is of
 * QuoteRunner, at the root of the app: this screen starts a run and shows how it goes. When the store
 * asks for its check that a person is browsing, the run stops and the page is shown, for the person
 * to answer it.
 */
export function QuoteAllScreen({ navigation, route }: StackProps<'QuoteAll'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const local = useLocalNames();
  const liga = useQuotes((s) => s.liga);
  const { rows: needs } = useDeckNeeds();
  const lacking = useMemo(() => needs.filter((r) => r.missing > 0).map((r) => r.cardId), [needs]);
  const ids = route.params?.ids;
  const asked = route.params?.scope;
  const { scope = 'missing', queue, at, running, since, stop, failed, start, pause, resume } = useRunner();
  const card = at < queue.length ? queue[at] : undefined;
  const done = !card;

  const pick = (to: QuoteScope) => {
    start(to, queueOf(to, lacking));
    void allowNotices(true);
  };
  // Opened with a list or a scope, it starts that run; opened with none, it shows the one in course.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (ids) start('list', listed(ids));
    else if (asked || !unfinished(useRunner.getState())) pick(asked ?? 'missing');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back from the page of the store: the queue goes on by itself.
  const away = useRef(false);
  useEffect(
    () =>
      navigation.addListener('focus', () => {
        if (!away.current) return;
        away.current = false;
        resume();
      }),
    [navigation, resume],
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
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: insets.bottom + 32, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
          <View style={{ flex: 1 }}>
            <Title style={{ fontSize: 22 }}>{SCOPE_TITLES[scope]}</Title>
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
              {scope === 'list' || scope === 'auto' || scope === 'missing'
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
                  onPress={resume}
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
                <Button small variant="secondary" label={running ? 'Pausar' : 'Continuar'} onPress={running ? pause : resume} />
                <Muted style={{ fontSize: 12 }}>Pode usar o resto do app, minimizar ou bloquear a tela: a cotação continua, com uma notificação que mostra o andamento. Se a Liga pedir a verificação, você é avisado. Fechado na lista de apps recentes, o app para; o que já foi cotado fica guardado.</Muted>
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

        <Button small variant="ghost" icon="copy" label="Copiar log da cotação" onPress={() => void copyQuoteLog()} />
      </ScrollView>
    </Screen>
  );
}
