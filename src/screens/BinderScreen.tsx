import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, ToastAndroid, useWindowDimensions, View } from 'react-native';
import { AccessoryLine, CoverHeader, CoverPicker, DEFAULT_COVER } from '../components/Cover';
import { Icon } from '../components/Icon';
import { Body, Button, CardImage, Chip, Empty, Muted, Screen } from '../components/ui';
import { binderLabel, useBinderItems, type BinderItem } from '../hooks';
import type { StackProps } from '../navigation';
import { useStore } from '../store';
import { chip, HEADING, onColor, usePalette } from '../theme';
import { SORT_LABELS } from '../utils/sort';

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
  const [picked, setPicked] = useState<string | null>(null);
  const [onlyMissing, setOnlyMissing] = useState(false);

  const pockets = list?.pockets ?? 9;
  const cols = list?.columns ?? 3;
  const shown = onlyMissing ? items.filter((i) => !i.owned) : items;
  const pages = useMemo(() => {
    const out: BinderItem[][] = [];
    for (let i = 0; i < shown.length; i += pockets) out.push(shown.slice(i, i + pockets));
    return out;
  }, [shown, pockets]);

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

  const tap = (it: BinderItem) => {
    if (!organize) {
      navigation.navigate('Card', { cardId: it.card.id });
      return;
    }
    if (!picked) {
      setPicked(it.card.id);
      return;
    }
    if (picked !== it.card.id) {
      // Move the picked card to the tapped position and switch to manual order.
      const ids = items.map((i) => i.card.id).filter((id) => id !== picked);
      ids.splice(ids.indexOf(it.card.id), 0, picked);
      useStore.getState().updateList(list.id, { sort: 'custom', order: ids });
      ToastAndroid.show('Ordem personalizada salva', ToastAndroid.SHORT);
    }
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
              {owned} de {items.length} cartas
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
        {organize ? <Muted>{picked ? 'Agora toque na posição de destino.' : 'Toque na carta que quer mover.'}</Muted> : null}
        {pages.length ? (
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontFamily: HEADING, fontSize: 17, color: p.text }}>
              Página {Math.min(page + 1, pages.length)} de {pages.length}
            </Text>
            <Muted style={{ fontSize: 12 }}>Deslize para virar a página</Muted>
          </View>
        ) : null}
      </View>
    </View>
  );

  const footer = (
    <View style={{ paddingHorizontal: 20, paddingTop: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <View style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: ok.bg }}>
          <Text style={{ fontSize: 12, fontWeight: '600', color: ok.fg }}>{owned} no fichário</Text>
        </View>
        <View style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: miss.bg }}>
          <Text style={{ fontSize: 12, fontWeight: '600', color: miss.fg }}>{missing.length} faltando</Text>
        </View>
      </View>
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
              ToastAndroid.show(`${missing.length} cartas na lista Quero`, ToastAndroid.SHORT);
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
                    {pg.map((it) => (
                      <Pressable key={it.card.id} onPress={() => tap(it)} style={{ width: pocketW }}>
                        <View style={{ opacity: it.owned ? 1 : 0.32 }}>
                          <CardImage card={it.card} style={{ borderRadius: 6, borderWidth: picked === it.card.id ? 3 : 0, borderColor: p.accent }} />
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
                    ))}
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
