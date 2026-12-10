import * as Linking from 'expo-linking';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { fetchCard, langForDb, type CardDb, type Pricing } from '../api/tcgdex';
import { ROTATING_NEXT, LEGAL_MARKS } from '../api/setCodes';
import { Icon } from '../components/Icon';
import { Body, Button, CardImage, Card_, Chip, H2, Muted, Stepper, Title } from '../components/ui';
import type { StackProps } from '../navigation';
import { ownedKey, useStore } from '../store';
import { usePalette } from '../theme';
import { CONDITIONS, CONDITION_LABELS, FINISHES, FINISH_LABELS, LANGS, type Lang } from '../types';
import { cardCode, categoryLabel, fmtMoney, ligaUrl, mypUrl } from '../utils/format';

function priceRows(pricing?: Pricing): { label: string; value: string }[] {
  if (!pricing) return [];
  const rows: { label: string; value: string }[] = [];
  const tp = pricing.tcgplayer as Record<string, unknown> | undefined;
  if (tp) {
    const unit = (tp.unit as string) || 'USD';
    for (const [variant, v] of Object.entries(tp)) {
      if (!v || typeof v !== 'object') continue;
      const o = v as Record<string, number>;
      const price = o.marketPrice ?? o.midPrice ?? o.lowPrice;
      if (price !== undefined) rows.push({ label: `TCGplayer (${variant})`, value: fmtMoney(price, unit) });
    }
  }
  const cm = pricing.cardmarket as Record<string, unknown> | undefined;
  if (cm) {
    const unit = (cm.unit as string) || 'EUR';
    const trend = (cm.trend ?? cm.avg ?? cm.low) as number | undefined;
    if (trend !== undefined) rows.push({ label: 'Cardmarket (tendência)', value: fmtMoney(trend, unit) });
    const low = cm.low as number | undefined;
    if (low !== undefined) rows.push({ label: 'Cardmarket (mínimo)', value: fmtMoney(low, unit) });
  }
  return rows;
}

/** Asking price field. Keeps the typed text locally so "5," is not rewritten while typing. */
function PriceInput({ value, onChange }: { value?: number; onChange: (v?: number) => void }) {
  const p = usePalette();
  const [text, setText] = useState(value ? String(value).replace('.', ',') : '');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Muted>Preço por carta</Muted>
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          height: 42,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: p.border,
          backgroundColor: p.bg,
          paddingHorizontal: 12,
        }}
      >
        <Body style={{ fontWeight: '600' }}>R$</Body>
        <TextInput
          value={text}
          placeholder="0,00"
          placeholderTextColor={p.muted}
          keyboardType="decimal-pad"
          onChangeText={(t) => {
            setText(t);
            const n = parseFloat(t.replace(/\./g, '').replace(',', '.'));
            onChange(Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : undefined);
          }}
          style={{ flex: 1, minWidth: 0, color: p.text, fontSize: 15, padding: 0 }}
        />
      </View>
    </View>
  );
}

export function CardScreen({ route, navigation }: StackProps<'Card'>) {
  const p = usePalette();
  const { cardId } = route.params;
  const card = useStore((s) => s.cards[cardId]);
  const owned = useStore((s) => s.owned);
  const st = useStore((s) => s.states[cardId]);
  const lists = useStore((s) => s.lists);
  const decks = useStore((s) => s.decks);
  const defaultLang = useStore((s) => s.settings.defaultLang);
  const { addOwned, addTrade, setOffer, setWant, toggleList, setDeckQty, upsertCards } = useStore.getState();
  const [pricing, setPricing] = useState<Pricing | undefined>();
  const [loading, setLoading] = useState(true);
  const [extra, setExtra] = useState<{ illustrator?: string; hp?: number }>({});

  useEffect(() => {
    let alive = true;
    fetchCard(cardId, useStore.getState().cards[cardId]?.db as CardDb | undefined)
      .then(({ card: c, detail }) => {
        if (!alive) return;
        upsertCards([c]);
        setPricing(detail.pricing);
        setExtra({ illustrator: detail.illustrator, hp: detail.hp });
      })
      .catch(() => undefined)
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [cardId, upsertCards]);

  const mine = useMemo(() => Object.values(owned).filter((o) => o.cardId === cardId), [owned, cardId]);
  const langsShown = useMemo(() => {
    const set = new Set<Lang>(mine.map((m) => m.lang));
    // A card from an Asian database starts in that language.
    if (!set.size) set.add(langForDb(card?.db) ?? defaultLang);
    return LANGS.filter((l) => set.has(l));
  }, [mine, defaultLang, card?.db]);
  const [extraLangs, setExtraLangs] = useState<Lang[]>([]);
  const shownLangs = LANGS.filter((l) => langsShown.includes(l) || extraLangs.includes(l));

  if (!card) {
    return (
      <View style={{ flex: 1, backgroundColor: p.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={p.link} />
      </View>
    );
  }

  const mark = card.regulationMark;
  const rotating = mark && ROTATING_NEXT.includes(mark);
  const illegal = mark && !LEGAL_MARKS.includes(mark);
  const prices = priceRows(pricing);
  const qtyOf = (lang: Lang) => owned[ownedKey(cardId, lang)]?.qty ?? 0;
  const tradeOf = (lang: Lang) => owned[ownedKey(cardId, lang)]?.trade ?? 0;

  const addToDeck = () => {
    if (!decks.length) {
      Alert.alert('Nenhum deck', 'Crie um deck na aba Decks primeiro.');
      return;
    }
    Alert.alert(
      'Adicionar ao deck',
      undefined,
      [
        ...decks.slice(0, 6).map((d) => ({
          text: d.name,
          onPress: () => {
            const cur = d.cards.find((c) => c.cardId === cardId)?.qty ?? 0;
            setDeckQty(d.id, cardId, cur + 1);
          },
        })),
        { text: 'Cancelar', style: 'cancel' as const },
      ],
    );
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: p.bg }} contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 60 }}>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <CardImage card={card} quality="high" style={{ width: 150, borderRadius: 10 }} />
        <View style={{ flex: 1, gap: 6 }}>
          <Title style={{ fontSize: 24 }}>{card.name}</Title>
          <Muted>
            {cardCode(card)} · {card.setName ?? card.setId}
          </Muted>
          {card.category ? <Muted>{categoryLabel[card.category]}{extra.hp ? ` · ${extra.hp} HP` : ''}</Muted> : null}
          {card.rarity ? <Muted>{card.rarity}</Muted> : null}
          {extra.illustrator ? <Muted>Ilustração: {extra.illustrator}</Muted> : null}
          {mark ? (
            <View
              style={{
                alignSelf: 'flex-start',
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: rotating || illegal ? p.warnBg : p.surface2,
              }}
            >
              <Body style={{ fontSize: 12, fontWeight: '600', color: rotating || illegal ? p.warnText : p.text }}>
                Marca {mark}
                {illegal ? ' · fora do Standard' : rotating ? ' · sai na próxima rotação' : ' · Standard'}
              </Body>
            </View>
          ) : null}
        </View>
      </View>

      <Card_>
        <H2>Tenho</H2>
        {shownLangs.map((lang) => (
          <View key={lang} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Body style={{ fontWeight: '600', width: 70 }}>{lang}</Body>
            <Stepper value={qtyOf(lang)} onChange={(v) => addOwned(cardId, lang, v - qtyOf(lang))} />
          </View>
        ))}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {LANGS.filter((l) => !shownLangs.includes(l)).map((l) => (
            <Chip key={l} label={`+ ${l}`} onPress={() => setExtraLangs([...extraLangs, l])} />
          ))}
        </View>
      </Card_>

      <Card_>
        <H2>Para troca ou venda</H2>
        {shownLangs.map((lang) => {
          const offer = owned[ownedKey(cardId, lang)];
          return (
            <View key={lang} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Body style={{ fontWeight: '600', width: 70 }}>{lang}</Body>
                <Stepper value={tradeOf(lang)} onChange={(v) => addTrade(cardId, lang, v - tradeOf(lang))} />
              </View>
              {offer && offer.trade > 0 ? (
                <>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {CONDITIONS.map((c) => (
                      <Chip
                        key={c}
                        label={c}
                        color="orange"
                        active={offer.condition === c}
                        onPress={() => setOffer(cardId, lang, { condition: offer.condition === c ? undefined : c })}
                      />
                    ))}
                  </View>
                  <Muted style={{ fontSize: 12 }}>
                    {offer.condition ? `Estado: ${offer.condition}, ${CONDITION_LABELS[offer.condition].toLowerCase()}` : 'Escolha o estado da carta.'}
                  </Muted>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {FINISHES.map((f) => (
                      <Chip
                        key={f}
                        label={FINISH_LABELS[f]}
                        color="blue"
                        active={(offer.finish ?? 'normal') === f}
                        onPress={() => setOffer(cardId, lang, { finish: f })}
                      />
                    ))}
                  </View>
                  <PriceInput value={offer.price} onChange={(price) => setOffer(cardId, lang, { price })} />
                </>
              ) : null}
            </View>
          );
        })}
        <Muted style={{ fontSize: 12 }}>
          Estados: {CONDITIONS.map((c) => `${c} ${CONDITION_LABELS[c].toLowerCase()}`).join(' · ')}.
        </Muted>
        <Muted style={{ fontSize: 12 }}>
          Nome, código, coleção, raridade, acabamento, idioma, estado, preço e quantidade entram na lista que você compartilha no WhatsApp.
        </Muted>
      </Card_>

      <Card_>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <H2>Quero ter</H2>
          <Stepper value={st?.want ?? 0} onChange={(v) => setWant(cardId, v)} />
        </View>
      </Card_>

      <Card_>
        <H2>Fichários</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {lists
            .filter((l) => (l.kind ?? 'custom') === 'custom')
            .map((l) => {
              const on = !!st?.lists.includes(l.id);
              return <Chip key={l.id} label={(on ? '✓ ' : '') + l.name} dot={l.color} active={on} onPress={() => toggleList(cardId, l.id)} />;
            })}
          <Chip label="+ Novo fichário" onPress={() => navigation.navigate('ListEdit', {})} />
        </View>
      </Card_>

      <Card_>
        <H2>Preço de referência</H2>
        {loading ? <ActivityIndicator color={p.link} /> : null}
        {!loading && !prices.length ? <Muted>Sem preço na API para esta carta.</Muted> : null}
        {prices.map((r) => (
          <View key={r.label} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Muted>{r.label}</Muted>
            <Body style={{ fontWeight: '600' }}>{r.value}</Body>
          </View>
        ))}
        <Muted style={{ fontSize: 12 }}>Preços em R$ nas lojas brasileiras:</Muted>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button small variant="secondary" icon="link" label="Liga Pokémon" style={{ flex: 1 }} onPress={() => Linking.openURL(ligaUrl(card.name))} />
          <Button small variant="secondary" icon="link" label="MYP Cards" style={{ flex: 1 }} onPress={() => Linking.openURL(mypUrl(card.name))} />
        </View>
      </Card_>

      <Button icon="decks" variant="secondary" label="Adicionar a um deck" onPress={addToDeck} />
      <Pressable onPress={() => navigation.navigate('Search', { initial: card.name })} style={{ alignItems: 'center', padding: 8 }}>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Icon name="search" size={16} color={p.link} />
          <Body style={{ color: p.link, fontWeight: '600' }}>Ver outras versões de {card.name}</Body>
        </View>
      </Pressable>
    </ScrollView>
  );
}
