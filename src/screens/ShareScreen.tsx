import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, ToastAndroid, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RNShare, { Social } from '../native/share';
import { captureRef } from 'react-native-view-shot';
import { EnergyPattern } from '../components/EnergyPattern';
import { Logo } from '../components/Logo';
import { Button, CardImage, Card_, Chip, Empty, H2, IconButton, Muted, Screen, Title } from '../components/ui';
import type { ShareItem, ShareKind, StackProps } from '../navigation';
import { DEFAULT_SELL_TEMPLATE, useStore } from '../store';
import { HEADING, usePalette } from '../theme';
import type { Card } from '../types';
import { ensureDetails } from '../utils/details';
import { cardCode, conditionLegend, fmtBRL, offerDetails, plainList } from '../utils/format';
import { shareProxyPdf } from '../utils/proxy';

const MAX_IN_IMAGE = 40;

type Entry = Omit<ShareItem, 'cardId'> & { card: Card };

const BADGE: Record<ShareKind, string> = { want: 'PROCURO', trade: 'TROCO', sell: 'VENDO' };
const ACCENT: Record<ShareKind, string> = { want: '#4C8DFF', trade: '#FFD23F', sell: '#3DDC97' };

export function ShareScreen({ route, navigation }: StackProps<'Share'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cards = useStore((s) => s.cards);
  const settings = useStore((s) => s.settings);
  const [kind, setKind] = useState(route.params.kind);
  const [title, setTitle] = useState(route.params.title);
  const [busy, setBusy] = useState<string | null>(null);
  const shot = useRef<React.ComponentRef<typeof View>>(null);

  const entries = useMemo(
    () =>
      route.params.items
        .map(({ cardId, ...rest }) => ({ ...rest, card: cards[cardId] }))
        .filter((e): e is Entry => !!e.card)
        .sort((a, b) => a.card.name.localeCompare(b.card.name) || (a.lang ?? '').localeCompare(b.lang ?? '')),
    [route.params.items, cards],
  );

  // The sale total only makes sense when every card has a price.
  const total = entries.reduce((a, e) => a + (e.price ?? 0) * e.qty, 0);
  const allPriced = entries.length > 0 && entries.every((e) => !!e.price);
  const templateFor = (k: ShareKind) =>
    k === 'want' ? settings.whatsappWantTemplate : k === 'sell' ? settings.whatsappSellTemplate ?? DEFAULT_SELL_TEMPLATE : settings.whatsappTradeTemplate;
  const buildMessage = (k: ShareKind) => {
    const tpl = templateFor(k);
    // Prices show on trade and sale lists; a "looking for" list has none.
    let list = plainList(
      k === 'want' ? entries.map((e) => ({ card: e.card, qty: e.qty })) : entries.map((e) => ({ ...e, lang: e.lang ?? undefined })),
    );
    if (k === 'sell' && allPriced) list += `\n\nTotal: ${fmtBRL(total)}`;
    const legend = k === 'want' ? '' : conditionLegend(entries);
    if (legend) list += `\n\n${legend}`;
    return tpl.includes('{lista}') ? tpl.replace('{lista}', list) : `${tpl}\n\n${list}`;
  };
  const [message, setMessage] = useState(() => buildMessage(kind));
  // Once the person edits the text, it is theirs: later data must not overwrite it.
  const edited = useRef(false);

  // Rarity and set name come with the full card details, which may still be loading.
  useEffect(() => {
    ensureDetails(entries.map((e) => e.card));
  }, [entries]);
  useEffect(() => {
    if (!edited.current) setMessage(buildMessage(kind));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries]);

  const legend = kind === 'want' ? '' : conditionLegend(entries);
  const switchKind = (k: ShareKind) => {
    edited.current = false;
    setKind(k);
    setMessage(buildMessage(k));
    const defaults: Record<ShareKind, string> = { want: 'Cartas que procuro', trade: 'Cartas para troca', sell: 'Cartas à venda' };
    if (Object.values(defaults).includes(title)) setTitle(defaults[k]);
  };

  const inImage = entries.slice(0, MAX_IN_IMAGE);
  const cols = inImage.length <= 4 ? 2 : inImage.length <= 12 ? 3 : 4;
  const imgW = width - 40;
  const gap = 10;
  const tileW = Math.floor((imgW - 32 - gap * (cols - 1)) / cols);
  const accent = ACCENT[kind];

  const capture = () => captureRef(shot, { format: 'png', quality: 1, result: 'tmpfile' });

  const send = async (whatsapp: boolean) => {
    setBusy(whatsapp ? 'wa' : 'other');
    try {
      const uri = await capture();
      await Clipboard.setStringAsync(message);
      if (whatsapp) {
        try {
          await RNShare.shareSingle({ social: Social.Whatsapp, url: uri, type: 'image/png', message, filename: 'pokedeck.png' });
        } catch {
          await RNShare.open({ url: uri, type: 'image/png', message, failOnCancel: false });
        }
      } else {
        await RNShare.open({ url: uri, type: 'image/png', message, failOnCancel: false });
      }
      ToastAndroid.show('A mensagem também foi copiada, é só colar se precisar.', ToastAndroid.LONG);
    } catch (e) {
      Alert.alert('Não deu para compartilhar', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const proxy = async () => {
    setBusy('pdf');
    try {
      await shareProxyPdf(entries, title);
    } catch (e) {
      Alert.alert('Não deu para gerar o PDF', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: 60, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
          <View style={{ flex: 1 }}>
            <Title>Compartilhar</Title>
            <Muted>Imagem com as cartas e mensagem pronta.</Muted>
          </View>
        </View>

        {!entries.length ? (
          <Empty icon="share" title="Nenhuma carta para compartilhar" text="Marque cartas como Quero ou para troca e venda primeiro." />
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label="Procurando" color="blue" active={kind === 'want'} onPress={() => switchKind('want')} />
              <Chip label="Para troca" color="orange" active={kind === 'trade'} onPress={() => switchKind('trade')} />
              <Chip label="Vendendo" color="green" active={kind === 'sell'} onPress={() => switchKind('sell')} />
            </View>
            {kind === 'sell' && !allPriced ? (
              <Muted>Algumas cartas estão sem preço. Abra a carta e preencha em "Para troca ou venda".</Muted>
            ) : null}

            <View ref={shot} collapsable={false} style={{ width: imgW, backgroundColor: '#0A0F1F', borderRadius: 20, overflow: 'hidden', padding: 16, gap: 14 }}>
              <EnergyPattern color="rgba(255,255,255,0.06)" />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Logo size={34} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: HEADING, fontSize: 18, color: '#F4F6FF' }} numberOfLines={2}>
                    {title}
                  </Text>
                  <Text style={{ fontSize: 12, color: '#9AA6C7' }}>
                    {entries.reduce((a, e) => a + e.qty, 0)} cartas · {entries.length} diferentes
                  </Text>
                </View>
                <View style={{ backgroundColor: accent, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#0A0F1F' }}>{BADGE[kind]}</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
                {inImage.map((e) => (
                  <View key={`${e.card.id}|${e.lang ?? ''}`} style={{ width: tileW, gap: 3 }}>
                    <View>
                      <CardImage card={e.card} quality={cols <= 3 ? 'high' : 'low'} style={{ borderRadius: 6 }} />
                      <View style={{ position: 'absolute', right: 4, top: 4, backgroundColor: accent, borderRadius: 999, minWidth: 24, height: 24, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#0A0F1F' }}>{e.qty}x</Text>
                      </View>
                    </View>
                    <Text numberOfLines={1} style={{ fontSize: cols >= 4 ? 9 : 11, fontWeight: '700', color: '#F4F6FF' }}>
                      {e.card.name}
                    </Text>
                    <Text numberOfLines={1} style={{ fontSize: cols >= 4 ? 8 : 10, color: '#9AA6C7' }}>
                      {[cardCode(e.card), kind === 'want' ? '' : offerDetails({ finish: e.finish, lang: e.lang, condition: e.condition })]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                    {kind !== 'want' && e.price ? (
                      <Text numberOfLines={1} style={{ fontSize: cols >= 4 ? 10 : 12, fontWeight: '800', color: accent }}>
                        {fmtBRL(e.price)}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
              {entries.length > MAX_IN_IMAGE ? (
                <Text style={{ fontSize: 12, color: '#9AA6C7' }}>e mais {entries.length - MAX_IN_IMAGE} cartas na mensagem</Text>
              ) : null}
              {kind === 'sell' && allPriced ? (
                <Text style={{ fontFamily: HEADING, fontSize: 15, color: '#F4F6FF', textAlign: 'right' }}>Total: {fmtBRL(total)}</Text>
              ) : null}
              {legend ? <Text style={{ fontSize: 11, color: '#9AA6C7' }}>{legend}</Text> : null}
            </View>

            <Card_>
              <H2>Título da imagem</H2>
              <TextInput
                value={title}
                onChangeText={setTitle}
                style={{ height: 46, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.bg, color: p.text, paddingHorizontal: 14, fontSize: 15 }}
              />
              <H2>Mensagem</H2>
              <TextInput
                multiline
                value={message}
                onChangeText={(t) => {
                  edited.current = true;
                  setMessage(t);
                }}
                textAlignVertical="top"
                style={{ minHeight: 160, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.bg, color: p.text, padding: 12, fontSize: 14 }}
              />
              <Muted>O texto padrão pode ser mudado em Ajustes.</Muted>
            </Card_>

            <Button label="Enviar no WhatsApp" icon="share" variant="accent" loading={busy === 'wa'} onPress={() => send(true)} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label="Outros apps" icon="share" variant="secondary" style={{ flex: 1 }} loading={busy === 'other'} onPress={() => send(false)} />
              <Button
                label="Copiar texto"
                icon="copy"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={async () => {
                  await Clipboard.setStringAsync(message);
                  ToastAndroid.show('Mensagem copiada', ToastAndroid.SHORT);
                }}
              />
            </View>
            <Button label="Gerar PDF de proxy destas cartas" icon="printer" variant="secondary" loading={busy === 'pdf'} onPress={proxy} />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
