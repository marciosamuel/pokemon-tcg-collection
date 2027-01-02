import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ligaPageToKeep, sameLigaPage, useQuotes } from './quotes';
import { ligaPrintSearch, pageReport } from './LigaAuto';
import { READ_PAGE, READ_STRUCTURE } from './pageScripts';
import { Body, Button, Chip, IconButton, Muted, Screen, Title, toast } from '../../ui/ui';
import { ligaEdition, useLigaPrint } from './liga';
import { logPlain } from './quoteLog';
import { checkPassed } from './runner';
import { useLocalNames } from '../../data/local';
import { WebView, type WebViewMessageEvent } from '../../native/webview';
import type { StackProps } from '../../navigation';
import { useStore } from '../../store';
import { usePalette } from '../../ui/theme';
import type { Condition } from '../../types';
import { ligaFinish } from '../cards/finishes';
import { cardCode, fmtBRL, ligaUrl, type PagePrice } from '../../lib/format';
import { isHumanCheck, pricesFor, type PageData } from './ligaPage';

const FINISH_NAMES = { normal: 'normal', holo: 'foil', reverse: 'reverse' } as const;

/**
 * Liga Pokémon does not let an app read its prices, so the person reads them: the page of the card
 * opens here, the prices found in it turn into buttons, and one tap keeps the price as the quote.
 */
export function LigaQuoteScreen({ route, navigation }: StackProps<'LigaQuote'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { cardId } = route.params;
  const card = useStore((s) => s.cards[cardId]);
  const local = useLocalNames();
  const saved = useQuotes((s) => s.liga[cardId]);
  const [byName, setByName] = useState(false);
  // The search of the store by the numbering alone, which is how a Chinese print is found there.
  const [byNumber, setByNumber] = useState(false);
  const [found, setFound] = useState<PagePrice[]>([]);
  const pageText = useRef('');
  const structure = useRef('');
  const wanted = useQuotes((s) => s.conds[cardId]);
  const [text, setText] = useState(saved ? String(saved.brl).replace('.', ',') : '');
  const web = useRef<{ injectJavaScript: (js: string) => void } | null>(null);

  const liga = useLigaPrint(card);
  const exact = liga.page;
  // The page the person priced this card on before: it opens first, in place of the one the app builds.
  const kept = useQuotes((s) => s.pages[cardId]);
  const uri = !card ? '' : byNumber && liga.print ? ligaPrintSearch(liga.print) : kept && !byName ? kept : exact && !byName ? exact : (liga.search ?? ligaUrl(card.name));
  // Where the browser below is now: the person may have followed a link from a search to the card.
  const here = useRef(uri);
  useEffect(() => {
    here.current = uri;
  }, [uri]);

  if (!card) return null;

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const { text: page, url, offers, data, structure: shape } = JSON.parse(e.nativeEvent.data) as { data?: PageData; structure?: string; text?: string; url?: string; offers?: string[] };
      if (shape !== undefined) {
        structure.current = shape;
        return;
      }
      if (url) here.current = url;
      // A page of the store instead of its check: a run of quotes that waited for the person goes on.
      if (page && page.length > 80 && !isHumanCheck(page)) checkPassed();
      if (page) pageText.current = pageReport(page, offers);
      // Only the prices of this finish: a foil and a normal copy are priced apart.
      const prices = pricesFor(page ?? '', card.stamp && !ligaEdition(card) ? undefined : ligaFinish(card), offers, data);
      // From the cheapest up. An offer that tells its condition stands for the same value without one.
      const list = prices.filter((x) => x.cond || x.label || !prices.some((o) => o !== x && o.value === x.value && o.finish === x.finish));
      if (prices.length) setFound(list.sort((a, b) => a.value - b.value).slice(0, 30));
    } catch {
      // Not a message of ours.
    }
  };
  const save = (value?: number, cond?: Condition) => {
    const typed = parseFloat(text.replace(/\./g, '').replace(',', '.'));
    const brl = value ?? (Number.isFinite(typed) && typed > 0 ? Math.round(typed * 100) / 100 : undefined);
    if (!brl) return toast('Digite o preço ou toque num dos valores da página.');
    useQuotes.getState().setLiga(cardId, brl, { cond });
    logPlain(card, 'hand', { uri: here.current, brl, cond });
    if (cond) useQuotes.getState().setCond(cardId, cond);
    // The page priced on is kept, so the next readings of the price go straight to it. The page the
    // app builds by itself needs no keeping, and a search is not the page of a card.
    const page = ligaPageToKeep(here.current);
    const own = !!page && !sameLigaPage(page, exact);
    if (own) useQuotes.getState().setPage(cardId, page);
    else if (page) useQuotes.getState().setPage(cardId, undefined);
    toast(`${local.name(card)}: ${fmtBRL(brl)}${cond ? ` (${cond})` : ''} na Liga${own ? '. Link da página gravado' : ''}`);
    navigation.goBack();
  };

  // A card with more than one foil shows the prices of all: each one then says which print it is of.
  const mixed = new Set(found.map((f) => f.finish).filter(Boolean)).size > 1;

  return (
    <Screen>
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 12, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
          <View style={{ flex: 1 }}>
            <Title style={{ fontSize: 22 }}>Cotar na Liga</Title>
            <Muted numberOfLines={1}>
              {local.name(card)} · {cardCode(card)}
            </Muted>
          </View>
          <IconButton icon="link" label="Abrir no navegador" onPress={() => Linking.openURL(uri)} />
        </View>
        {found.length ? (
          <>
            <Muted style={{ fontSize: 12 }}>Preços da página, do menor para o maior, com o estado de cada anúncio. Toque no que vale para a sua carta:</Muted>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
              {found.map((f, i) => (
                <Chip key={`${f.value}-${i}`} color={f.cond && f.cond === wanted ? 'yellow' : 'green'} label={[f.label, f.cond, f.lang, mixed && f.finish ? FINISH_NAMES[f.finish] : undefined, fmtBRL(f.value)].filter(Boolean).join(' ')} onPress={() => save(f.value, f.cond)} />
              ))}
            </ScrollView>
          </>
        ) : (
          <Muted style={{ fontSize: 12 }}>
            {kept ? 'Esta é a página que você gravou para esta carta. ' : ''}Veja o preço na página abaixo e digite aqui. Se a página mostrar os preços, eles aparecem como botões. Se ela pedir uma verificação, passe por ela ali mesmo.
          </Muted>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, borderRadius: 12, borderWidth: 1, borderColor: p.border, backgroundColor: p.bg, paddingHorizontal: 12 }}>
            <Body style={{ fontWeight: '600' }}>R$</Body>
            <TextInput
              value={text}
              onChangeText={setText}
              accessibilityLabel="Preço na Liga"
              placeholder="0,00"
              placeholderTextColor={p.muted}
              keyboardType="decimal-pad"
              returnKeyType="done"
              onSubmitEditing={() => save()}
              style={{ flex: 1, color: p.text, fontSize: 15, padding: 0 }}
            />
          </View>
          <Button small label="Salvar" onPress={() => save()} />
          {saved ? (
            <Button
              small
              variant="ghost"
              label="Apagar"
              onPress={() => {
                useQuotes.getState().setLiga(cardId, undefined);
                toast('Cotação da Liga apagada');
                navigation.goBack();
              }}
            />
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(exact || kept) && !byNumber ? <Chip label={byName ? (kept ? 'Voltar para a página gravada' : `Voltar para ${liga.label}`) : 'Não achou? Buscar só pelo nome'} onPress={() => setByName(!byName)} /> : null}
          {kept ? (
            <Chip
              label="Esquecer o link gravado"
              onPress={() => {
                useQuotes.getState().setPage(cardId, undefined);
                toast('Link gravado apagado. A cotação volta a procurar a carta pelo nome e número.');
              }}
            />
          ) : null}
          {liga.print ? <Chip label={byNumber ? 'Voltar para a página da carta' : `Buscar pelo número ${liga.print}`} onPress={() => setByNumber(!byNumber)} /> : null}
          {/* The text the app read, to paste in the chat when a price or a condition was read wrong. */}
          <Chip
            label="Copiar o texto da página"
            onPress={async () => {
              // The page answers in a moment with how it is built, which its text does not show.
              structure.current = '';
              web.current?.injectJavaScript(READ_STRUCTURE);
              await new Promise((done) => setTimeout(done, 700));
              await Clipboard.setStringAsync(`${card.name} ${cardCode(card)}\n${uri}\n${pageText.current.slice(0, 12000)}${structure.current ? `\n\nComo a página é feita:\n${structure.current}` : ''}`);
              toast('Texto da página copiado. Cole na conversa para ajustar a leitura.', true);
            }}
          />
        </View>
      </View>
      <WebView
        ref={web as never}
        source={{ uri }}
        style={{ flex: 1, backgroundColor: '#FFFFFF' }}
        injectedJavaScript={READ_PAGE}
        onLoadEnd={() => web.current?.injectJavaScript(READ_PAGE)}
        onMessage={onMessage}
        onNavigationStateChange={(e) => {
          if (e.url) here.current = e.url;
        }}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
      />
    </Screen>
  );
}
