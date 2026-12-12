import * as Linking from 'expo-linking';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuotes } from '../api/quotes';
import { listSets } from '../api/tcgdex';
import { Body, Button, Chip, IconButton, Muted, Screen, Title, toast } from '../components/ui';
import { useLocalNames } from '../local';
import { WebView, type WebViewMessageEvent } from '../native/webview';
import type { StackProps } from '../navigation';
import { useStore } from '../store';
import { usePalette } from '../theme';
import { cardCode, fmtBRL, ligaCardUrl, ligaName, ligaUrl, pagePrices } from '../utils/format';

// Sends the text of the page to the app, more than once because the offers arrive after the page.
const READ_PAGE = `(function () {
  function send() {
    try {
      var text = document.body ? document.body.innerText : '';
      window.ReactNativeWebView.postMessage(JSON.stringify({ text: text.slice(0, 30000), url: location.href }));
    } catch (e) {}
  }
  send();
  setTimeout(send, 1500);
  setTimeout(send, 4000);
})();
true;`;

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
  const [size, setSize] = useState<number | undefined>();
  const [byName, setByName] = useState(false);
  const [found, setFound] = useState<{ label?: string; value: number }[]>([]);
  const [text, setText] = useState(saved ? String(saved.brl).replace('.', ',') : '');
  const web = useRef<{ injectJavaScript: (js: string) => void } | null>(null);

  const setId = card?.setId;
  const asian = !!card?.db;
  useEffect(() => {
    if (!setId || asian) return;
    let alive = true;
    listSets()
      .then((sets) => alive && setSize(sets.find((x) => x.id === setId)?.cardCount?.official))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [setId, asian]);

  const exact = card ? ligaName(card, size) : undefined;
  const uri = useMemo(() => (!card ? '' : exact && !byName ? ligaCardUrl(exact, card.number) : ligaUrl(card.name)), [card, exact, byName]);

  if (!card) return null;

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const { text: page } = JSON.parse(e.nativeEvent.data) as { text?: string };
      const prices = pagePrices(page ?? '', 40);
      // From the cheapest up, one button per value; a value with a name (menor, médio, maior) keeps it.
      const byValue = new Map<number, { label?: string; value: number }>();
      for (const x of prices) if (!byValue.has(x.value) || (x.label && !byValue.get(x.value)!.label)) byValue.set(x.value, x);
      if (prices.length) setFound(Array.from(byValue.values()).sort((a, b) => a.value - b.value).slice(0, 24));
    } catch {
      // Not a message of ours.
    }
  };
  const save = (value?: number) => {
    const typed = parseFloat(text.replace(/\./g, '').replace(',', '.'));
    const brl = value ?? (Number.isFinite(typed) && typed > 0 ? Math.round(typed * 100) / 100 : undefined);
    if (!brl) return toast('Digite o preço ou toque num dos valores da página.');
    useQuotes.getState().setLiga(cardId, brl);
    toast(`${local.name(card)}: ${fmtBRL(brl)} na Liga`);
    navigation.goBack();
  };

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
            <Muted style={{ fontSize: 12 }}>Preços da página, do menor para o maior. Toque no que vale para a sua carta:</Muted>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
              {found.map((f, i) => (
                <Chip key={`${f.value}-${i}`} color="green" label={`${f.label ? `${f.label} ` : ''}${fmtBRL(f.value)}`} onPress={() => save(f.value)} />
              ))}
            </ScrollView>
          </>
        ) : (
          <Muted style={{ fontSize: 12 }}>Veja o preço na página abaixo e digite aqui. Se a página mostrar os preços, eles aparecem como botões.</Muted>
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
        {exact ? (
          <View style={{ flexDirection: 'row' }}>
            <Chip label={byName ? `Voltar para ${exact}` : 'Não achou? Buscar só pelo nome'} onPress={() => setByName(!byName)} />
          </View>
        ) : null}
      </View>
      <WebView
        ref={web as never}
        source={{ uri }}
        style={{ flex: 1, backgroundColor: '#FFFFFF' }}
        injectedJavaScript={READ_PAGE}
        onLoadEnd={() => web.current?.injectJavaScript(READ_PAGE)}
        onMessage={onMessage}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
      />
    </Screen>
  );
}
