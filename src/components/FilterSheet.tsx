import React from 'react';
import { Modal, Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Filters } from '../hooks';
import { usePalette } from '../theme';
import { LANGS, type SortKey } from '../types';
import { SORT_LABELS } from '../utils/sort';
import { Body, Button, Chip, H2, Muted } from './ui';

type Props = {
  visible: boolean;
  onClose: () => void;
  filters: Filters;
  setFilters: (f: Filters) => void;
  sort: SortKey;
  setSort: (s: SortKey) => void;
  groupBySet: boolean;
  setGroupBySet: (v: boolean) => void;
  availableSets: string[];
  availableMarks: string[];
};

const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

export function FilterSheet(props: Props) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { filters, setFilters } = props;
  const Row = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <View style={{ gap: 10 }}>
      <Muted style={{ fontWeight: '600', letterSpacing: 0.5 }}>{title.toUpperCase()}</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    </View>
  );
  return (
    <Modal visible={props.visible} animationType="slide" transparent onRequestClose={props.onClose}>
      <Pressable style={{ flex: 1, backgroundColor: '#0008' }} onPress={props.onClose} />
      <View
        style={{
          maxHeight: '80%',
          backgroundColor: p.bg,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          paddingBottom: insets.bottom + 12,
        }}
      >
        <ScrollView contentContainerStyle={{ padding: 20, gap: 20 }}>
          <H2>Ordenar e filtrar</H2>
          <Row title="Ordenar por">
            {(['name', 'set', 'pokedex', 'type', 'rarity', 'number'] as SortKey[]).map((k) => (
              <Chip key={k} label={SORT_LABELS[k]} active={props.sort === k} onPress={() => props.setSort(k)} />
            ))}
          </Row>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Body>Agrupar por expansão</Body>
            <Switch value={props.groupBySet} onValueChange={props.setGroupBySet} trackColor={{ true: p.primary }} />
          </View>
          <Row title="Idioma da cópia">
            {LANGS.map((l) => (
              <Chip key={l} label={l} active={filters.langs.includes(l)} onPress={() => setFilters({ ...filters, langs: toggle(filters.langs, l) })} />
            ))}
          </Row>
          <Row title="Tipo de carta">
            {[
              ['Pokemon', 'Pokémon'],
              ['Trainer', 'Treinador'],
              ['Energy', 'Energia'],
            ].map(([k, label]) => (
              <Chip
                key={k}
                label={label}
                active={filters.categories.includes(k)}
                onPress={() => setFilters({ ...filters, categories: toggle(filters.categories, k) })}
              />
            ))}
          </Row>
          {props.availableMarks.length ? (
            <Row title="Marca de regulação">
              {props.availableMarks.map((m) => (
                <Chip key={m} label={m} active={filters.marks.includes(m)} onPress={() => setFilters({ ...filters, marks: toggle(filters.marks, m) })} />
              ))}
            </Row>
          ) : null}
          {props.availableSets.length ? (
            <Row title="Expansão">
              {props.availableSets.map((s) => (
                <Chip key={s} label={s} active={filters.sets.includes(s)} onPress={() => setFilters({ ...filters, sets: toggle(filters.sets, s) })} />
              ))}
            </Row>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              label="Limpar"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => setFilters({ langs: [], sets: [], categories: [], marks: [] })}
            />
            <Button label="Pronto" style={{ flex: 1 }} onPress={props.onClose} />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
