import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { AccessoryLine, CoverHeader, CoverPicker, DEFAULT_COVER } from '../components/Cover';
import { Icon } from '../components/Icon';
import { Body, Button, CardImage, Chip, Empty, Muted, Screen, toast } from '../components/ui';
import { binderLabel, useBinderItems, type BinderItem } from '../hooks';
import type { StackProps } from '../navigation';
import { count } from '../utils/format';
import { useStore } from '../store';
import { chip, HEADING, onColor, usePalette } from '../theme';
import { SORT_LABELS } from '../utils/sort';

type Slot = { id: string; item?: BinderItem };

export function BinderScreen({ route, navigation }: StackProps<'Binder'>) {
  const p = usePalette();
  const { width } = useWindowDimensions();
  const { listId } = route.params;
  const list = useStore((s) => s.lists.find((l) => l.id === listId));
  const cards = useStore((s) => s.cards);
  const { items, loading, error } = useBinderItems(list);
  const [page, setPage] = useState(0);
  const [showCover, setShowCover] = useState(false);
  const [organize, setOrganize] = useState(false);
  // Position (in `slots`) of the pocket picked to be moved.
  const [picked, setPicked] = useState<number | null>(null);
  const [onlyMissing, setOnlyMissing] = useState(false);

  const pockets = list?.pockets ?? 9;
  const cols = list?.columns ?? 3;
  const manual = list?.sort === 'custom' ? list.order : undefined;
  // Pockets in page order. A manual order may hold empty pockets ("blank:...") and the same card twice.
  const slots = useMemo<Slot[]>(() => {
    if (onlyMissing) return items.filter((i) => !i.owned).map((item) => ({ id: item.card.id, item }));
    if (!manual?.length) return items.map((item) => ({ id: item.card.id, item }));
    const by = new Map(items.map((i) => [i.card.id, i]));
    const used = new Set<string>();
    const out: Slot[] = [];
    for (const id of manual) {
      if (id.startsWith('blank:')) out.push({ id });
      else if (by.has(id)) {
        out.push({ id, item: by.get(id) });
        used.add(id);
      }
    }
    for (const item of items) if (!used.has(item.card.id)) out.push({ id: item.card.id, item });
    return out;
  }, [items, manual, onlyMissing]);
  const pages = useMemo(() => {
    const out: { slot: Slot; index: number }[][] = [];
    const all = slots.map((slot, index) => ({ slot, index }));
    for (let i = 0; i < all.length; i += pockets) out.push(all.slice(i, i + pockets));
    return out;
  }, [slots, pockets]);

  if (!list) return <Screen><Empty icon="book" title="Fichário não encontrado" /></Screen>;

  const color = list.color || DEFAULT_COVER;
  const fg = onColor(color);
  const soft = fg === '#FFFFFF' ? 'rgba(255,255,255,0.18)' : 'rgba(10,15,31,0.12)';
  const master = list.kind === 'master';
  const owned = items.filter((i) => i.owned > 0).length;
  const missing = items.filter((i) => !i.owned);
  const pct = items.length ? owned / items.length : 0;
  const gap = cols >= 4 ? 6 : 8;
  const pocketW = Math.floor((width - 40 - 26 - gap * (cols - 1)) / cols);
  const sort = list.sort ?? (master ? 'number' : 'pokedex');
  const ok = chip('green', p);
  const miss = chip('blue', p);

  const saveOrder = (ids: string[]) => useStore.getState().updateList(list.id, { sort: 'custom', order: ids });

  const tap = (slot: Slot, index: number) => {
    if (!organize) {
      if (slot.item) navigation.navigate('Card', { cardId: slot.item.card.id });
      return;
    }
    if (picked === null) {
      setPicked(index);
      return;
    }
    if (picked !== index) {
      // Move the picked pocket to the tapped position and switch to manual order.
      const ids = slots.map((s) => s.id);
      const [moved] = ids.splice(picked, 1);
      ids.splice(index, 0, moved);
      saveOrder(ids);
      toast('Ordem personalizada salva');
    }
    setPicked(null);
  };

  const addBlank = () => {
    // The empty pocket goes right after the picked one, or to the end.
    const ids = slots.map((s) => s.id);
    ids.splice(picked === null ? ids.length : picked + 1, 0, `blank:${Date.now().toString(36)}`);
    saveOrder(ids);
    setPicked(null);
  };

  const removeBlank = (index: number) => {
    saveOrder(slots.map((s) => s.id).filter((_, i) => i !== index));
    setPicked(null);
  };

  const HeaderBtn = ({ icon, label, onPress }: { icon: 'image' | 'edit' | 'plus'; label: string; onPress: () => void }) => (
    <Pressable accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: soft, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={20} color={fg} />
    </Pressable>
  );

  const header = (
    <View>
      <CoverHeader
        color={color}
        card={list.coverCardId ? cards[list.coverCardId] : undefined}
        sleeve={list.sleeve?.color}
        eyebrow={master ? 'Fichário · Master set' : 'Fichário'}
        title={list.name}
        subtitle={`${master ? list.setName ?? 'Master set' : 'Personalizado'} · ${pockets} bolsos (${binderLabel(list)}) · ${SORT_LABELS[sort]}`}
        onBack={() => navigation.goBack()}
        right={
          <>
            <HeaderBtn icon="image" label="Personalizar capa" onPress={() => setShowCover(true)} />
            <HeaderBtn icon="edit" label="Editar fichário" onPress={() => navigation.navigate('ListEdit', { listId: list.id })} />
            {!master ? <HeaderBtn icon="plus" label="Adicionar cartas" onPress={() => navigation.navigate('Search', { listId: list.id })} /> : null}
          </>
        }
      >
        <AccessoryLine items={[['book', list.binder], ['shield', list.sleeve]]} color={fg} />
        <View style={{ gap: 6 }}>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: fg === '#FFFFFF' ? 'rgba(255,255,255,0.25)' : 'rgba(10,15,31,0.2)' }}>
            <View style={{ height: 8, borderRadius: 4, width: `${Math.round(pct * 100)}%`, backgroundColor: fg === '#FFFFFF' ? '#FFD23F' : '#0A0F1F' }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>
              {owned} de {count(items.length, 'carta', 'cartas')}
            </Text>
            <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{Math.round(pct * 100)}%</Text>
          </View>
        </View>
      </CoverHeader>
      <View style={{ paddingHorizontal: 20, paddingTop: 14, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip label="Só as que faltam" active={onlyMissing} onPress={() => { setOnlyMissing(!onlyMissing); setPage(0); }} />
          <Chip label={organize ? 'Concluir organização' : 'Organizar'} active={organize} onPress={() => { setOrganize(!organize); setPicked(null); }} />
        </View>
        {organize ? (
          <View style={{ gap: 8 }}>
            <Muted>
              {picked !== null ? 'Agora toque na posição de destino.' : 'Toque na carta ou no bolso que quer mover. Segure um bolso vago para tirar.'}
            </Muted>
            {!onlyMissing ? (
              <View style={{ flexDirection: 'row' }}>
                <Chip label={picked !== null ? '+ Bolso vago depois deste' : '+ Bolso vago no fim'} onPress={addBlank} />
              </View>
            ) : null}
          </View>
        ) : null}
        {pages.length ? (
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontFamily: HEADING, fontSize: 17, color: p.text }}>
              Página {Math.min(page + 1, pages.length)} de {pages.length}
            </Text>
            {pages.length > 1 ? <Muted style={{ fontSize: 12 }}>Deslize para virar a página</Muted> : null}
          </View>
        ) : null}
      </View>
    </View>
  );

  const footer = (
    <View style={{ paddingHorizontal: 20, paddingTop: 14, gap: 10 }}>
      {/* The header already counts the cards: here only what is left, or that it is done. */}
      {missing.length || owned ? (
        <View style={{ flexDirection: 'row' }}>
          <View style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: missing.length ? miss.bg : ok.bg }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: missing.length ? miss.fg : ok.fg }}>
              {missing.length ? (missing.length === 1 ? 'Falta 1 carta' : `Faltam ${missing.length} cartas`) : '✓ Completo'}
            </Text>
          </View>
        </View>
      ) : null}
      {missing.length ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button
            label="Pedir as que faltam"
            icon="share"
            style={{ flex: 1 }}
            onPress={() =>
              navigation.navigate('Share', {
                kind: 'want',
                title: `Faltam no fichário ${list.name}`,
                items: missing.map((m) => ({ cardId: m.card.id, qty: 1 })),
              })
            }
          />
          <Button
            label="Faltantes → Quero"
            icon="heart"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => {
              const { setWant, states } = useStore.getState();
              for (const m of missing) if (!(states[m.card.id]?.want ?? 0)) setWant(m.card.id, 1);
              toast(`${count(missing.length, 'carta', 'cartas')} na lista Quero`);
            }}
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen>
      <FlatList
        data={[0]}
        keyExtractor={() => 'binder'}
        contentContainerStyle={{ paddingBottom: 40 }}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        renderItem={() =>
          loading ? (
            <ActivityIndicator color={p.link} style={{ margin: 32 }} />
          ) : error ? (
            <Empty icon="alert" title="Não deu para carregar a expansão" text={error} />
          ) : !pages.length ? (
            <Empty icon="book" title={onlyMissing ? 'Nada faltando aqui' : 'Fichário vazio'} text={onlyMissing ? undefined : 'Adicione cartas pela busca, pelo scanner ou importando uma lista.'}>
              {!master && !onlyMissing ? (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button small label="Buscar cartas" icon="search" onPress={() => navigation.navigate('Search', { listId: list.id })} />
                  <Button small variant="secondary" label="Importar" icon="download" onPress={() => navigation.navigate('Import', { target: `list:${list.id}` })} />
                </View>
              ) : null}
            </Empty>
          ) : (
            <FlatList
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              data={pages}
              keyExtractor={(_, i) => `p${i}`}
              onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
              style={{ marginTop: 12 }}
              renderItem={({ item: pg }) => (
                <View style={{ width, paddingHorizontal: 20 }}>
                  <View style={{ backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 20, padding: 12, flexDirection: 'row', flexWrap: 'wrap', gap }}>
                    {pg.map(({ slot, index }) => {
                      const it = slot.item;
                      if (!it) {
                        return (
                          <Pressable
                            key={index}
                            accessibilityLabel="Bolso vago"
                            onPress={() => tap(slot, index)}
                            onLongPress={() => organize && removeBlank(index)}
                            style={{
                              width: pocketW,
                              aspectRatio: 63 / 88,
                              borderRadius: 6,
                              borderWidth: picked === index ? 3 : 1.5,
                              borderStyle: picked === index ? 'solid' : 'dashed',
                              borderColor: picked === index ? p.accent : p.border,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 9, color: p.muted }}>vago</Text>
                          </Pressable>
                        );
                      }
                      return (
                      <Pressable key={index} onPress={() => tap(slot, index)} style={{ width: pocketW }}>
                        <View style={{ opacity: it.owned ? 1 : 0.32 }}>
                          <CardImage card={it.card} style={{ borderRadius: 6, borderWidth: picked === index ? 3 : 0, borderColor: p.accent }} />
                        </View>
                        {!it.owned ? (
                          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 4, alignItems: 'center' }}>
                            <View style={{ backgroundColor: p.dark ? '#0A0F1F' : '#FFFFFF', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, borderWidth: 1, borderColor: p.border }}>
                              <Text numberOfLines={1} style={{ fontSize: 9, fontWeight: '700', color: p.text }}>
                                FALTA
                              </Text>
                            </View>
                          </View>
                        ) : it.owned > 1 ? (
                          <View style={{ position: 'absolute', right: 3, top: 3, backgroundColor: '#0A0F1F', borderRadius: 999, paddingHorizontal: 5 }}>
                            <Text style={{ fontSize: 10, fontWeight: '700', color: '#FFFFFF' }}>{it.owned}</Text>
                          </View>
                        ) : null}
                      </Pressable>
                      );
                    })}
                    {Array.from({ length: (cols - (pg.length % cols)) % cols }).map((_, i) => (
                      <View key={`e${i}`} style={{ width: pocketW, aspectRatio: 63 / 88, borderRadius: 6, borderWidth: 1.5, borderStyle: 'dashed', borderColor: p.border }} />
                    ))}
                  </View>
                </View>
              )}
            />
          )
        }
      />
      <CoverPicker
        visible={showCover}
        onClose={() => setShowCover(false)}
        color={color}
        coverCardId={list.coverCardId}
        cardIds={items.map((i) => i.card.id)}
        onChange={(patch) => useStore.getState().updateList(list.id, patch)}
        accessories={[
          { key: 'binder', label: 'Fichário (marca e modelo)', placeholder: 'Ex.: Vault X Exo-Tec 12 bolsos', value: list.binder },
          { key: 'sleeve', label: 'Shield / sleeve', placeholder: 'Ex.: Dragon Shield Perfect Fit', value: list.sleeve },
        ]}
        onAccessory={(key, value) => useStore.getState().updateList(list.id, key === 'binder' ? { binder: value } : { sleeve: value })}
      />
    </Screen>
  );
}

export { Body };
