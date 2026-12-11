import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Share as RNShare, Text, TextInput, View } from 'react-native';
import { LEGAL_MARKS, ROTATING_NEXT } from '../api/setCodes';
import { CoverHeader, CoverPicker, CoverPill, DeckArt, DEFAULT_COVER } from '../components/Cover';
import { Icon } from '../components/Icon';
import { alert, menu } from '../components/Dialog';
import { Body, Button, CardImage, Empty, Muted, Screen, Stepper, toast } from '../components/ui';
import { useOwnedIndex } from '../hooks';
import type { StackProps } from '../navigation';
import { useStore } from '../store';
import { chip, HEADING, onColor, usePalette } from '../theme';
import type { Card, Category } from '../types';
import { ensureDetails } from '../utils/details';
import { cardCode, categoryLabel, exportTcgLive } from '../utils/format';

type Row = { card: Card; qty: number; owned: number };

export function DeckScreen({ route, navigation }: StackProps<'Deck'>) {
  const p = usePalette();
  const { deckId } = route.params;
  const deck = useStore((s) => s.decks.find((d) => d.id === deckId));
  const cards = useStore((s) => s.cards);
  const idx = useOwnedIndex();
  const { setDeckQty, updateDeck, deleteDeck, addWant, addOwned, createDeck } = useStore.getState();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(deck?.name ?? '');
  const [showCover, setShowCover] = useState(false);

  const rows = useMemo<Row[]>(
    () =>
      (deck?.cards ?? [])
        .map((dc) => ({ card: cards[dc.cardId], qty: dc.qty, owned: idx.get(dc.cardId)?.qty ?? 0 }))
        .filter((r): r is Row => !!r.card),
    [deck, cards, idx],
  );

  useEffect(() => {
    ensureDetails(rows.map((r) => r.card));
  }, [rows]);

  if (!deck) return <Screen><Empty icon="decks" title="Deck não encontrado" /></Screen>;

  const color = deck.color || DEFAULT_COVER;
  const cover = cards[deck.coverCardId ?? deck.cards[0]?.cardId ?? ''];
  const total = rows.reduce((a, r) => a + r.qty, 0);
  const have = rows.reduce((a, r) => a + Math.min(r.qty, r.owned), 0);
  const missing = rows.filter((r) => r.owned < r.qty);
  const rotating = rows.filter((r) => r.card.regulationMark && ROTATING_NEXT.includes(r.card.regulationMark));
  const illegal = rows.filter((r) => r.card.regulationMark && !LEGAL_MARKS.includes(r.card.regulationMark));
  const groups: Record<Category, Row[]> = { Pokemon: [], Trainer: [], Energy: [] };
  for (const r of rows) groups[r.card.category ?? 'Pokemon'].push(r);

  const exportText = exportTcgLive(rows.map((r) => ({ card: r.card, qty: r.qty })));

  const copyExport = async () => {
    await Clipboard.setStringAsync(exportText);
    toast('Lista copiada. Cole em Importar no TCG Live.', true);
  };

  const missingToWant = () => {
    for (const r of missing) {
      const cur = useStore.getState().states[r.card.id]?.want ?? 0;
      const need = r.qty - r.owned;
      if (cur < need) addWant(r.card.id, need - cur);
    }
    toast(`${missing.length} cartas na lista Quero`);
  };

  const proxy = (onlyMissing: boolean) =>
    navigation.navigate('Proxy', {
      title: `Proxy ${deck.name}`,
      items: onlyMissing ? missing.map((r) => ({ cardId: r.card.id, qty: r.qty - r.owned })) : rows.map((r) => ({ cardId: r.card.id, qty: r.qty })),
    });

  // Cards bought for the deck go straight to "Tenho", without leaving the deck.
  const lang = useStore.getState().settings.defaultLang;
  const markOwned = (r: Row, copies: number) => {
    addOwned(r.card.id, lang, copies);
    toast(`${r.card.name}: tenho ${r.owned + copies}`);
  };
  const onMissing = (r: Row) => {
    const need = r.qty - r.owned;
    menu(
      r.card.name,
      [
        ...(need > 1 ? [{ text: 'Tenho mais 1', icon: 'plus' as const, onPress: () => markOwned(r, 1) }] : []),
        { text: need > 1 ? `Tenho as ${need} que faltam` : 'Já tenho esta carta', icon: 'check' as const, onPress: () => markOwned(r, need) },
        {
          text: 'Pôr em Quero',
          icon: 'heart' as const,
          onPress: () => {
            const cur = useStore.getState().states[r.card.id]?.want ?? 0;
            if (cur < need) addWant(r.card.id, need - cur);
            toast(`${r.card.name} na lista Quero`);
          },
        },
      ],
      `${need === 1 ? 'Falta 1 cópia' : `Faltam ${need} cópias`} para o deck. Entra em Tenho como ${lang}.`,
    );
  };
  const markAllOwned = () => {
    const copies = missing.reduce((a, r) => a + r.qty - r.owned, 0);
    alert('Marcar as faltantes como Tenho?', `${copies} ${copies === 1 ? 'cópia entra' : 'cópias entram'} na coleção como ${lang}, só o que falta para completar o deck.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Marcar',
        onPress: () => {
          for (const r of missing) addOwned(r.card.id, lang, r.qty - r.owned);
          toast(`${copies} ${copies === 1 ? 'cópia marcada' : 'cópias marcadas'} como Tenho`);
        },
      },
    ]);
  };

  const more = () =>
    menu(deck.name, [
      { text: 'Renomear', icon: 'edit', onPress: () => setEditing(true) },
      {
        text: 'Duplicar',
        icon: 'decks',
        onPress: () => {
          const id = createDeck(`${deck.name} (cópia)`, deck.cards, deck.color);
          navigation.replace('Deck', { deckId: id });
        },
      },
      {
        text: 'Excluir deck',
        icon: 'trash',
        style: 'destructive',
        onPress: () =>
          alert('Excluir este deck?', 'As cartas da coleção não são alteradas.', [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Excluir',
              style: 'destructive',
              onPress: () => {
                navigation.goBack();
                deleteDeck(deck.id);
              },
            },
          ]),
      },
    ]);

  const fg = onColor(color);
  const soft = fg === '#FFFFFF' ? 'rgba(255,255,255,0.18)' : 'rgba(10,15,31,0.12)';
  const HeaderBtn = ({ icon, label, onPress }: { icon: 'edit' | 'more' | 'image'; label: string; onPress: () => void }) => (
    <Pressable accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: soft, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={20} color={fg} />
    </Pressable>
  );
  const ok = chip('green', p);
  const miss = chip('blue', p);
  const warn = chip('yellow', p);

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} stickyHeaderIndices={[]}>
        <CoverHeader
          color={color}
          art={<DeckArt card={cover} width={72} sleeve={deck.sleeve?.color} deckbox={deck.deckbox?.color} />}
          textWidth="56%"
          eyebrow="Deck · Standard"
          title={deck.name}
          onBack={() => navigation.goBack()}
          right={
            <>
              <HeaderBtn icon="image" label="Personalizar capa" onPress={() => setShowCover(true)} />
              <HeaderBtn icon="more" label="Mais opções" onPress={more} />
            </>
          }
        >
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <CoverPill text={`${total} de 60`} color={color} solid />
            <CoverPill text={`Tenho ${have}`} color={color} />
            <CoverPill text={total - have ? `Faltam ${total - have}` : 'Tenho todas'} color={color} />
          </View>
        </CoverHeader>

        <View style={{ padding: 20, gap: 10 }}>
          {editing ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput
                value={name}
                onChangeText={setName}
                autoFocus
                style={{ flex: 1, height: 46, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface, color: p.text, paddingHorizontal: 14, fontSize: 15 }}
              />
              <Button
                small
                label="Salvar"
                onPress={() => {
                  updateDeck(deck.id, { name: name.trim() || deck.name });
                  setEditing(false);
                }}
              />
            </View>
          ) : null}

          {total !== 60 && total > 0 ? (
            <Banner text={`O deck tem ${total} cartas. No Standard precisa ter exatamente 60.`} />
          ) : null}
          {illegal.length ? (
            <Banner text={`Fora do Standard: ${illegal.map((r) => r.card.name).join(', ')}.`} />
          ) : null}
          {rotating.length ? (
            <Banner
              text={`${rotating.reduce((a, r) => a + r.qty, 0)} cartas de marca ${ROTATING_NEXT.join('/')} saem na próxima rotação: ${Array.from(new Set(rotating.map((r) => r.card.name))).join(', ')}.`}
            />
          ) : null}

          <Button label="Adicionar cartas" icon="plus" onPress={() => navigation.navigate('Search', { deckId: deck.id })} />

          {!rows.length ? <Empty icon="decks" title="Deck vazio" text="Adicione cartas pela busca ou importe uma lista." /> : null}

          {(['Pokemon', 'Trainer', 'Energy'] as Category[]).map((cat) =>
            groups[cat].length ? (
              <View key={cat} style={{ gap: 8 }}>
                <Muted style={{ fontWeight: '700', letterSpacing: 0.8, marginTop: 6 }}>
                  {categoryLabel[cat].toUpperCase()} · {groups[cat].reduce((a, r) => a + r.qty, 0)}
                </Muted>
                {groups[cat].map((r) => {
                  const mark = r.card.regulationMark;
                  const st = r.owned >= r.qty ? { ...ok, t: 'tenho' } : { ...miss, t: `falta ${r.qty - r.owned}` };
                  return (
                    <Pressable
                      key={r.card.id}
                      onPress={() => navigation.navigate('Card', { cardId: r.card.id })}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 16, padding: 8 }}
                    >
                      <CardImage card={r.card} style={{ width: 34, borderRadius: 4 }} />
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: p.text }}>
                          {r.card.name}
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          <Muted style={{ fontSize: 12 }}>{cardCode(r.card)}</Muted>
                          {r.owned >= r.qty ? (
                            <Tag bg={st.bg} fg={st.fg} text={st.t} />
                          ) : (
                            <Pressable onPress={() => onMissing(r)} hitSlop={8} accessibilityLabel={`${r.card.name}: ${st.t}, marcar como tenho`}>
                              <Tag bg={st.bg} fg={st.fg} text={`${st.t} · marcar`} />
                            </Pressable>
                          )}
                          {mark && ROTATING_NEXT.includes(mark) ? <Tag bg={warn.bg} fg={warn.fg} text={`marca ${mark}`} /> : null}
                        </View>
                      </View>
                      <Stepper value={r.qty} onChange={(v) => setDeckQty(deck.id, r.card.id, v)} />
                    </Pressable>
                  );
                })}
              </View>
            ) : null,
          )}

          {rows.length ? (
            <View style={{ gap: 10, marginTop: 10 }}>
              <Button label="Copiar para o TCG Live" icon="copy" onPress={copyExport} />
              <Button label="Enviar lista" icon="share" variant="secondary" onPress={() => RNShare.share({ message: exportText })} />
              {missing.length ? <Button label="Marcar faltantes como Tenho" icon="check" variant="secondary" onPress={markAllOwned} /> : null}
              {missing.length ? (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button label="Faltantes → Quero" icon="heart" variant="secondary" style={{ flex: 1 }} onPress={missingToWant} />
                  <Button
                    label="Pedir faltantes"
                    icon="share"
                    variant="secondary"
                    style={{ flex: 1 }}
                    onPress={() =>
                      navigation.navigate('Share', {
                        kind: 'want',
                        title: `Faltam para o deck ${deck.name}`,
                        items: missing.map((r) => ({ cardId: r.card.id, qty: r.qty - r.owned })),
                      })
                    }
                  />
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button label="Proxy do deck" icon="printer" variant="secondary" style={{ flex: 1 }} onPress={() => proxy(false)} />
                {missing.length ? (
                  <Button label="Proxy das faltantes" icon="printer" variant="secondary" style={{ flex: 1 }} onPress={() => proxy(true)} />
                ) : null}
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
      <CoverPicker
        visible={showCover}
        onClose={() => setShowCover(false)}
        color={color}
        coverCardId={deck.coverCardId}
        cardIds={deck.cards.map((c) => c.cardId)}
        onChange={(patch) => updateDeck(deck.id, patch)}
        accessories={[
          { key: 'sleeve', label: 'Cor do shield', value: deck.sleeve },
          { key: 'deckbox', label: 'Cor do deckbox', value: deck.deckbox },
        ]}
        onAccessory={(key, value) => updateDeck(deck.id, key === 'sleeve' ? { sleeve: value } : { deckbox: value })}
      />
    </Screen>
  );
}

function Tag({ bg, fg, text }: { bg: string; fg: string; text: string }) {
  return (
    <View style={{ paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: bg }}>
      <Text style={{ fontSize: 11, fontWeight: '600', color: fg }}>{text}</Text>
    </View>
  );
}

function Banner({ text }: { text: string }) {
  const p = usePalette();
  return (
    <View style={{ backgroundColor: p.warnBg, borderRadius: 14, padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
      <Icon name="alert" size={18} color={p.warnText} />
      <Body style={{ flex: 1, fontSize: 13, color: p.warnText }}>{text}</Body>
    </View>
  );
}

export { HEADING };
