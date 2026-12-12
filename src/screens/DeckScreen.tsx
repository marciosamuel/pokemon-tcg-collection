import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Share as RNShare, Text, TextInput, View } from 'react-native';
import { LEGAL_MARKS, ROTATING_NEXT } from '../api/setCodes';
import { CoverHeader, CoverPicker, CoverPill, DeckArt, DEFAULT_COVER } from '../components/Cover';
import { Icon } from '../components/Icon';
import { alert, menu } from '../components/Dialog';
import { cardQuickMenu } from '../components/quickMenu';
import { Body, Button, CardImage, Chip, Empty, Muted, Screen, Stepper, toast } from '../components/ui';
import { useDeckUsage, type DeckUse } from '../hooks';
import type { StackProps } from '../navigation';
import { localName, useLocalNames } from '../local';
import { useStore } from '../store';
import { chip, HEADING, onColor, usePalette } from '../theme';
import type { Card, Category } from '../types';
import { ensureDetails } from '../utils/details';
import { cardCode, categoryLabel, count, exportTcgLive } from '../utils/format';

/** `owned` is what this deck can count on; `total` is every copy in the collection. */
type Row = { card: Card; qty: number; owned: number; total: number; trade: number; taken: number; others: DeckUse['others'] };

export function DeckScreen({ route, navigation }: StackProps<'Deck'>) {
  const p = usePalette();
  const local = useLocalNames();
  const { deckId } = route.params;
  const deck = useStore((s) => s.decks.find((d) => d.id === deckId));
  const cards = useStore((s) => s.cards);
  const usage = useDeckUsage().get(deckId);
  const { setDeckQty, updateDeck, deleteDeck, addWant, addOwned, createDeck } = useStore.getState();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(deck?.name ?? '');
  const [showCover, setShowCover] = useState(false);

  const rows = useMemo<Row[]>(
    () =>
      (deck?.cards ?? [])
        .map((dc) => {
          const use = usage?.get(dc.cardId);
          return { card: cards[dc.cardId], qty: dc.qty, owned: use?.avail ?? 0, total: use?.owned ?? 0, trade: use?.trade ?? 0, taken: use?.taken ?? 0, others: use?.others ?? [] };
        })
        .filter((r): r is Row => !!r.card),
    [deck, cards, usage],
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
  const built = deck.built !== false;
  // Copies the collection has but another built deck holds.
  const shared = missing.filter((r) => r.taken > 0 && r.others.length);
  const sharedCopies = shared.reduce((a, r) => a + Math.min(r.qty - r.owned, r.taken), 0);
  const sharedDecks = Array.from(new Set(shared.flatMap((r) => r.others.map((o) => o.name))));
  // Copies this deck would use but that are offered for trade or sale.
  const offered = missing.reduce((a, r) => a + Math.min(r.qty - r.owned - Math.min(r.qty - r.owned, r.taken), r.trade), 0);
  const rotating = rows.filter((r) => r.card.regulationMark && ROTATING_NEXT.includes(r.card.regulationMark));
  const illegal = rows.filter((r) => r.card.regulationMark && !LEGAL_MARKS.includes(r.card.regulationMark));
  const groups: Record<Category, Row[]> = { Pokemon: [], Trainer: [], Energy: [] };
  for (const r of rows) groups[r.card.category ?? 'Pokemon'].push(r);
  // The cards as they are listed below, for the card page to go from one to the next.
  const around = [...groups.Pokemon, ...groups.Trainer, ...groups.Energy].map((r) => r.card.id);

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
    toast(`${count(missing.length, 'carta', 'cartas')} na lista Quero`);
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
    toast(`${localName(r.card)}: tenho ${r.total + copies}`);
  };
  // "2 em uso em Mega Malamar": why a card the collection has still counts as missing here.
  const inUse = (r: Row) =>
    [
      r.taken > 0 && r.others.length ? `${r.taken} em uso em ${r.others.map((o) => o.name).join(', ')}` : '',
      r.trade > 0 ? `${r.trade} para troca ou venda` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  const onMissing = (r: Row) => {
    const need = r.qty - r.owned;
    menu(
      localName(r.card),
      [
        ...(need > 1 ? [{ text: 'Tenho mais 1', icon: 'plus' as const, onPress: () => markOwned(r, 1) }] : []),
        { text: need > 1 ? `Tenho as ${need} que faltam` : 'Já tenho esta carta', icon: 'check' as const, onPress: () => markOwned(r, need) },
        {
          text: 'Pôr em Quero',
          icon: 'heart' as const,
          onPress: () => {
            const cur = useStore.getState().states[r.card.id]?.want ?? 0;
            if (cur < need) addWant(r.card.id, need - cur);
            toast(`${localName(r.card)} na lista Quero`);
          },
        },
      ],
      `${need === 1 ? 'Falta 1 cópia' : `Faltam ${need} cópias`} para o deck${inUse(r) ? `: você tem ${r.total}, mas ${inUse(r)}` : ''}. Entra em Tenho como ${lang}.`,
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
        text: 'Copiar lista com o nome do deck',
        icon: 'copy',
        onPress: async () => {
          // With the "# Deck:" line the import knows which deck to update.
          await Clipboard.setStringAsync(`# Deck: ${deck.name}\n\n${exportText}`);
          toast('Lista copiada. Importar de volta atualiza este deck.', true);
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
            {/* One label when there is nothing left to do; otherwise only what is still open. */}
            {total === 60 && have === total ? <CoverPill text="✓ Completo" color={color} solid /> : null}
            {total !== 60 ? <CoverPill text={`${total} de 60`} color={color} solid /> : null}
            {total - have ? <CoverPill text={total - have === 1 ? 'Falta 1' : `Faltam ${total - have}`} color={color} solid={total === 60} /> : null}
            {total !== 60 && total > 0 && have === total ? <CoverPill text="Tenho todas" color={color} /> : null}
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

          <Warnings
            items={[
              total !== 60 && total > 0 ? `O deck tem ${count(total, 'carta', 'cartas')}. No Standard precisa ter exatamente 60.` : '',
              illegal.length ? `Fora do Standard: ${illegal.map((r) => local.name(r.card)).join(', ')}.` : '',
              rotating.length
                ? `${count(rotating.reduce((a, r) => a + r.qty, 0), 'carta', 'cartas')} de marca ${ROTATING_NEXT.join('/')} ${rotating.reduce((a, r) => a + r.qty, 0) === 1 ? 'sai' : 'saem'} na próxima rotação: ${Array.from(new Set(rotating.map((r) => r.card.name))).join(', ')}.`
                : '',
              shared.length
                ? `${sharedCopies} ${sharedCopies === 1 ? 'cópia deste deck está' : 'cópias deste deck estão'} em uso em outro deck montado (${sharedDecks.join(', ')}). Para ter todos montados ao mesmo tempo, ${sharedCopies === 1 ? 'falta comprar essa cópia' : 'falta comprar essas cópias'}.`
                : '',
              offered
                ? `${offered} ${offered === 1 ? 'cópia que este deck usa está marcada' : 'cópias que este deck usa estão marcadas'} para troca ou venda, e por isso ${offered === 1 ? 'aparece' : 'aparecem'} como faltando.`
                : '',
            ].filter(Boolean)}
          />

          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row' }}>
              <Chip
                label={built ? '✓ Deck montado' : 'Deck não montado'}
                active={built}
                onPress={() => updateDeck(deck.id, { built: !built })}
              />
            </View>
            <Muted style={{ fontSize: 12 }}>
              {built
                ? 'Montado reserva as cartas: o que está aqui conta como em uso para os decks criados depois.'
                : 'Não montado: usa a coleção inteira e não tira cartas de nenhum deck. Bom para variações do mesmo deck.'}
            </Muted>
          </View>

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
                      onPress={() => navigation.navigate('Card', { cardId: r.card.id, around })}
                      onLongPress={() =>
                        cardQuickMenu(r.card, () => navigation.navigate('Card', { cardId: r.card.id, around }), [
                          { text: `Tirar do deck (${r.qty})`, icon: 'trash', style: 'destructive', onPress: () => setDeckQty(deck.id, r.card.id, 0) },
                        ])
                      }
                      delayLongPress={350}
                      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: pressed ? p.surface2 : p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 16, padding: 8 })}
                    >
                      <CardImage card={r.card} style={{ width: 34, borderRadius: 4 }} />
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: p.text }}>
                          {local.name(r.card)}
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
                          {r.owned < r.qty && inUse(r) ? <Tag bg={warn.bg} fg={warn.fg} text={inUse(r)} /> : null}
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

/** Every warning about the deck in one box, so the card list stays close to the top. */
function Warnings({ items }: { items: string[] }) {
  const p = usePalette();
  if (!items.length) return null;
  return (
    <View style={{ backgroundColor: p.warnBg, borderRadius: 16, padding: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Icon name="alert" size={16} color={p.warnText} />
        <Body style={{ fontSize: 13, fontWeight: '700', color: p.warnText }}>{items.length === 1 ? 'Atenção' : `${items.length} avisos`}</Body>
      </View>
      {items.map((text, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
          <Body style={{ fontSize: 13, color: p.warnText }}>•</Body>
          <Body style={{ flex: 1, fontSize: 13, color: p.warnText }}>{text}</Body>
        </View>
      ))}
    </View>
  );
}

export { HEADING };
