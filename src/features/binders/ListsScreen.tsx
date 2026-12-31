import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { listSets, type SetBrief } from '../../data/tcgdex';
import { AccessoryLine, CoverPicker, CoverTile, DEFAULT_COVER, FeaturedCard } from './Cover';
import { Icon } from '../../ui/Icon';
import { alert } from '../../ui/Dialog';
import { binderMenu } from '../cards/quickMenu';
import { Body, Button, Card_, Chip, H2, IconButton, Input, Muted, Screen, Stepper, Title, ViewToggle } from '../../ui/ui';
import { binderLabel, binderProgress, useGridWidth, useLayout, useListProgress } from '../../hooks';
import { BinderTile } from '../collection/HomeScreen';
import { useNavigation, type StackProps } from '../../navigation';
import { useLocalSetNames } from '../../data/local';
import { useStore } from '../../store';
import { HEADING, TYPE_COLORS, usePalette } from '../../ui/theme';
import type { ListKind, SortKey, UserList } from '../../types';
import { SORT_LABELS } from '../cards/sort';
import { hasText } from '../../lib/text';

function ListRow({ list, onPress, onEdit, onHold }: { list: UserList; onPress: () => void; onEdit: () => void; onHold: () => void }) {
  const p = usePalette();
  const cover = useStore((s) => (list.coverCardId ? s.cards[list.coverCardId] : undefined));
  const [owned, total] = useListProgress(list);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onLongPress={onHold}
      delayLongPress={350}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: pressed ? p.surface2 : p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 20, padding: 10 })}
    >
      <View style={{ width: 64, height: 64, borderRadius: 14, backgroundColor: list.color || DEFAULT_COVER, alignItems: 'center', justifyContent: 'center' }}>
        <FeaturedCard card={cover} width={34} tilt={-6} sleeve={list.sleeve?.color} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={1} style={{ fontFamily: HEADING, fontSize: 16, color: p.text }}>
          {list.name}
        </Text>
        <Muted style={{ fontSize: 12 }}>
          {list.kind === 'master' ? 'Master set' : list.kind === 'trade' ? 'Automático' : 'Personalizado'} · {binderLabel(list)} · {total ? binderProgress(list, owned, total) : owned}
        </Muted>
        <AccessoryLine items={[['book', list.binder], ['shield', list.sleeve]]} />
      </View>
      <IconButton icon="edit" label={`Editar ${list.name}`} onPress={onEdit} />
    </Pressable>
  );
}

export function ListsScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const lists = useStore((s) => s.lists);
  const [layout, toggleLayout] = useLayout('binders');
  const grid = layout === 'grid';
  const w = useGridWidth(2);
  return (
    <Screen>
      <FlatList
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: 40 }}
        data={lists}
        keyExtractor={(l) => l.id}
        key={layout}
        numColumns={grid ? 2 : 1}
        columnWrapperStyle={grid ? { gap: 12 } : undefined}
        ItemSeparatorComponent={() => <View style={{ height: grid ? 12 : 10 }} />}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ flex: 1 }}>
                <Title>Fichários</Title>
                <Muted>{grid ? 'Toque para abrir. Segure para editar e mais opções.' : 'Toque para abrir. Segure para mais opções.'}</Muted>
              </View>
              {lists.length ? <ViewToggle layout={layout} onToggle={toggleLayout} /> : null}
            </View>
            <Button label="Novo fichário" icon="plus" onPress={() => navigation.navigate('ListEdit', {})} />
          </View>
        }
        renderItem={({ item }) =>
          grid ? (
            <BinderTile list={item} width={w} />
          ) : (
          <ListRow
            list={item}
            onPress={() => navigation.navigate('Binder', { listId: item.id })}
            onEdit={() => navigation.navigate('ListEdit', { listId: item.id })}
            onHold={() => binderMenu(item, navigation)}
          />
          )
        }
      />
    </Screen>
  );
}

const PRESETS: { label: string; columns: number; rows: number }[] = [
  { label: '3x3 (9)', columns: 3, rows: 3 },
  { label: '4x3 (12)', columns: 4, rows: 3 },
  { label: '4x4 (16)', columns: 4, rows: 4 },
  { label: '2x2 (4)', columns: 2, rows: 2 },
  { label: '3x4 (12)', columns: 3, rows: 4 },
];

export function ListEditScreen({ route, navigation }: StackProps<'ListEdit'>) {
  const p = usePalette();
  const localSet = useLocalSetNames();
  const insets = useSafeAreaInsets();
  const existing = useStore((s) => s.lists.find((l) => l.id === route.params?.listId));
  const states = useStore((s) => s.states);
  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<ListKind>(existing?.kind ?? 'custom');
  const [color, setColor] = useState(existing?.color ?? TYPE_COLORS[Math.floor(Math.random() * TYPE_COLORS.length)].color);
  const [coverCardId, setCoverCardId] = useState<string | undefined>(existing?.coverCardId);
  const [columns, setColumns] = useState(existing?.columns ?? 3);
  const [rows, setRows] = useState(Math.max(1, Math.round((existing?.pockets ?? 9) / (existing?.columns ?? 3))));
  const [sort, setSort] = useState<SortKey>(existing?.sort ?? 'pokedex');
  const [setId, setSetId] = useState<string | undefined>(existing?.setId);
  const [pickedSetName, setPickedSetName] = useState<string | undefined>(existing?.setName);
  const [sets, setSets] = useState<SetBrief[]>([]);
  const [setQuery, setSetQuery] = useState('');
  const [binder, setBinder] = useState(existing?.binder);
  const [sleeve, setSleeve] = useState(existing?.sleeve);
  const [showCover, setShowCover] = useState(false);
  const cover = useStore((s) => (coverCardId ? s.cards[coverCardId] : undefined));

  useEffect(() => {
    if (kind === 'master' && !sets.length) listSets().then((s) => setSets([...s].reverse())).catch(() => undefined);
  }, [kind, sets.length]);

  const filteredSets = useMemo(() => {
    const q = setQuery.trim();
    return sets.filter((s) => !q || hasText(s.name, q) || hasText(localSet(s.id, s.name), q)).slice(0, 30);
  }, [sets, setQuery, localSet]);

  const cardIds = useMemo(
    () => (existing ? Object.keys(states).filter((id) => states[id].lists.includes(existing.id)) : []),
    [existing, states],
  );

  const save = () => {
    const finalName = name.trim() || (kind === 'master' ? pickedSetName : kind === 'trade' ? 'Troca e venda' : '') || 'Novo fichário';
    if (kind === 'master' && !setId) {
      alert('Escolha a expansão', 'Um master set precisa de uma expansão.');
      return;
    }
    const data: Omit<UserList, 'id'> = {
      name: finalName,
      color,
      coverCardId,
      binder,
      sleeve,
      kind,
      setId: kind === 'master' ? setId : undefined,
      setName: kind === 'master' ? pickedSetName : undefined,
      setTotal: kind === 'master' && setId === existing?.setId ? existing?.setTotal : undefined,
      pockets: columns * rows,
      columns,
      sort: kind === 'master' && sort === 'custom' ? 'number' : sort,
      order: existing?.order,
    };
    if (existing) {
      useStore.getState().updateList(existing.id, data);
      navigation.goBack();
    } else {
      const id = useStore.getState().createList(data);
      navigation.replace('Binder', { listId: id });
    }
  };

  const remove = () =>
    alert('Excluir este fichário?', 'As cartas continuam na sua coleção.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () => {
          navigation.popToTop();
          useStore.getState().deleteList(existing!.id);
        },
      },
    ]);

  const sortKeys: SortKey[] = kind === 'master' ? ['number', 'pokedex', 'type', 'rarity', 'name'] : ['pokedex', 'type', 'set', 'rarity', 'number', 'name', 'custom'];

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: 60, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
          <Title style={{ flex: 1 }}>{existing ? 'Editar fichário' : 'Novo fichário'}</Title>
        </View>

        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <CoverTile color={color} card={cover} sleeve={sleeve?.color} title={name || 'Nome'} meta={binder?.name || `${columns}x${rows}`} onPress={() => setShowCover(true)} />
          <View style={{ flex: 1, gap: 10 }}>
            <Muted>A capa pode seguir um tipo, uma cor ou destacar sua carta favorita.</Muted>
            <Button small variant="secondary" icon="image" label="Personalizar capa" onPress={() => setShowCover(true)} />
          </View>
        </View>

        <Input placeholder="Nome do fichário" value={name} onChangeText={setName} />

        <Card_>
          <H2>Tipo de coleção</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="Personalizada" active={kind === 'custom'} onPress={() => setKind('custom')} />
            <Chip label="Master set" active={kind === 'master'} onPress={() => setKind('master')} />
            <Chip label="Troca e venda" active={kind === 'trade'} onPress={() => setKind('trade')} />
          </View>
          <Muted>
            {kind === 'master'
              ? 'Todas as cartas de uma expansão, marcando as que você já tem.'
              : kind === 'trade'
                ? 'Enche sozinho com as cartas que têm cópias para troca ou venda. O que sai da troca sai do fichário.'
                : 'Você escolhe as cartas que entram, uma a uma ou por lista.'}
          </Muted>
          {kind === 'master' ? (
            <View style={{ gap: 8 }}>
              {setId ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Icon name="check" size={18} color={p.success} />
                  <Body style={{ flex: 1, fontWeight: '600' }}>{pickedSetName ?? setId}</Body>
                  <Button small variant="ghost" label="Trocar" onPress={() => setSetId(undefined)} />
                </View>
              ) : (
                <>
                  <Input icon="search" placeholder="Buscar expansão" value={setQuery} onChangeText={setSetQuery} />
                  {filteredSets.map((s) => (
                    <Pressable
                      accessibilityRole="button"
                      key={s.id}
                      onPress={() => {
                        setSetId(s.id);
                        setPickedSetName(localSet(s.id, s.name));
                        if (!name.trim()) setName(localSet(s.id, s.name));
                        if (sort === 'custom' || sort === 'pokedex') setSort('number');
                      }}
                      style={{ paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between' }}
                    >
                      <Body>{localSet(s.id, s.name)}</Body>
                      <Muted>{s.cardCount?.total ?? ''}</Muted>
                    </Pressable>
                  ))}
                </>
              )}
            </View>
          ) : null}
        </Card_>

        <Card_>
          <H2>Fichário físico</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PRESETS.map((pr) => (
              <Chip
                key={pr.label}
                label={pr.label}
                active={columns === pr.columns && rows === pr.rows}
                onPress={() => {
                  setColumns(pr.columns);
                  setRows(pr.rows);
                }}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Body>Colunas</Body>
            <Stepper value={columns} min={1} onChange={(v) => setColumns(Math.min(6, v))} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Body>Linhas</Body>
            <Stepper value={rows} min={1} onChange={(v) => setRows(Math.min(6, v))} />
          </View>
          <Muted>{columns * rows} cartas por página.</Muted>
        </Card_>

        <Card_>
          <H2>Ordem das cartas</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {sortKeys.map((k) => (
              <Chip key={k} label={SORT_LABELS[k]} active={sort === k} onPress={() => setSort(k)} />
            ))}
          </View>
          {sort === 'custom' ? <Muted>No fichário, use "Organizar" para mover as cartas para a posição que quiser.</Muted> : null}
        </Card_>

        <Button label={existing ? 'Salvar' : 'Criar fichário'} icon="check" onPress={save} />
        {existing ? <Button label="Excluir fichário" icon="trash" variant="danger" onPress={remove} /> : null}
      </ScrollView>
      <CoverPicker
        visible={showCover}
        onClose={() => setShowCover(false)}
        color={color}
        coverCardId={coverCardId}
        cardIds={cardIds}
        onChange={(patch) => {
          if (patch.color) setColor(patch.color);
          if ('coverCardId' in patch) setCoverCardId(patch.coverCardId);
        }}
        accessories={[
          { key: 'binder', label: 'Fichário (marca e modelo)', placeholder: 'Ex.: Vault X Exo-Tec 12 bolsos', value: binder },
          { key: 'sleeve', label: 'Shield / sleeve', placeholder: 'Ex.: Dragon Shield Perfect Fit', value: sleeve },
        ]}
        onAccessory={(key, value) => (key === 'binder' ? setBinder(value) : setSleeve(value))}
      />
    </Screen>
  );
}
