import React from 'react';
import { View } from 'react-native';
import { TYPE_COLORS } from '../theme';
import { CATEGORIES, STAGES, countCardFilters, noCardFilters, type CardFilters } from '../utils/cardFilters';
import { Sheet } from './Sheet';
import { Button, Chip, H2, Muted } from './ui';

export type OwnFilter = 'all' | 'have' | 'missing';

const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

/** One group of choices of a filter panel: what it is about and its chips. */
export function FilterRow({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Muted style={{ fontWeight: '600', letterSpacing: 0.5 }}>{title.toUpperCase()}</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
      {hint ? <Muted style={{ fontSize: 12 }}>{hint}</Muted> : null}
    </View>
  );
}

/** The filters every list of cards shares: kind of card, type, attack energy, stage, Mega, ex and Standard. */
export function CardFilterRows({ filters, onChange }: { filters: CardFilters; onChange: (f: CardFilters) => void }) {
  return (
    <>
      <FilterRow title="Tipo de carta">
        {CATEGORIES.map(([k, label]) => (
          <Chip key={k} label={label} active={filters.categories.includes(k)} onPress={() => onChange({ ...filters, categories: toggle(filters.categories, k) })} />
        ))}
      </FilterRow>
      <FilterRow title="Tipo do Pokémon">
        {TYPE_COLORS.map((t) => (
          <Chip key={t.key} compact label={t.label} dot={t.color} accessibilityLabel={`Pokémon de ${t.label}`} active={filters.types.includes(t.key)} onPress={() => onChange({ ...filters, types: toggle(filters.types, t.key) })} />
        ))}
      </FilterRow>
      <FilterRow title="Energia que os ataques pedem">
        {TYPE_COLORS.map((t) => (
          <Chip key={t.key} compact label={t.label} dot={t.color} accessibilityLabel={`Ataque com ${t.label}`} active={filters.costs.includes(t.key)} onPress={() => onChange({ ...filters, costs: toggle(filters.costs, t.key) })} />
        ))}
      </FilterRow>
      <FilterRow title="Estágio">
        {STAGES.map(([k, label]) => (
          <Chip key={k} label={label} active={filters.stages.includes(k)} onPress={() => onChange({ ...filters, stages: toggle(filters.stages, k) })} />
        ))}
        <Chip label="Mega" active={filters.mega} onPress={() => onChange({ ...filters, mega: !filters.mega })} />
        <Chip label="ex" accessibilityLabel="Pokémon ex" active={filters.ex} onPress={() => onChange({ ...filters, ex: !filters.ex })} />
      </FilterRow>
      <FilterRow title="Formato">
        <Chip label="Legais no Standard" active={filters.standard} onPress={() => onChange({ ...filters, standard: !filters.standard })} />
      </FilterRow>
    </>
  );
}

/** What is switched on, one entry per choice, with the filters as they are without it. */
export function activeCardFilters(f: CardFilters): { key: string; label: string; dot?: string; without: CardFilters }[] {
  const type = (k: string) => TYPE_COLORS.find((t) => t.key === k);
  return [
    ...f.categories.map((k) => ({ key: `c:${k}`, label: CATEGORIES.find(([x]) => x === k)?.[1] ?? k, without: { ...f, categories: f.categories.filter((x) => x !== k) } })),
    ...f.types.map((k) => ({ key: `t:${k}`, label: type(k)?.label ?? k, dot: type(k)?.color, without: { ...f, types: f.types.filter((x) => x !== k) } })),
    ...f.costs.map((k) => ({ key: `a:${k}`, label: `Ataque: ${type(k)?.label ?? k}`, dot: type(k)?.color, without: { ...f, costs: f.costs.filter((x) => x !== k) } })),
    ...f.stages.map((k) => ({ key: `s:${k}`, label: STAGES.find(([x]) => x === k)?.[1] ?? k, without: { ...f, stages: f.stages.filter((x) => x !== k) } })),
    ...(f.mega ? [{ key: 'mega', label: 'Mega', without: { ...f, mega: false } }] : []),
    ...(f.ex ? [{ key: 'ex', label: 'ex', without: { ...f, ex: false } }] : []),
    ...(f.standard ? [{ key: 'std', label: 'Standard', without: { ...f, standard: false } }] : []),
  ];
}

/** The filter panel of the search: it comes up from the bottom and every choice takes effect at once. */
export function CardFilterSheet({
  visible,
  onClose,
  filters,
  onChange,
  own,
  onOwn,
  ownHint,
}: {
  visible: boolean;
  onClose: () => void;
  filters: CardFilters;
  onChange: (f: CardFilters) => void;
  own: OwnFilter;
  onOwn: (o: OwnFilter) => void;
  /** Said under "Na coleção" while no list of cards is open for it to act on. */
  ownHint?: string;
}) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ gap: 20, paddingHorizontal: 8, paddingBottom: 8 }}>
        <H2>Filtrar as cartas</H2>
        <CardFilterRows filters={filters} onChange={onChange} />
        <FilterRow title="Na coleção" hint={ownHint}>
          <Chip label="Todas" accessibilityLabel="Tenho ou não" active={own === 'all'} onPress={() => onOwn('all')} />
          <Chip label="Tenho" accessibilityLabel="Só as que tenho" color="green" active={own === 'have'} onPress={() => onOwn('have')} />
          <Chip label="Não tenho" accessibilityLabel="Só as que não tenho" color="pink" active={own === 'missing'} onPress={() => onOwn('missing')} />
        </FilterRow>
        {countCardFilters(filters) || own !== 'all' ? (
          <Button
            small
            variant="secondary"
            label="Limpar os filtros"
            onPress={() => {
              onChange(noCardFilters);
              onOwn('all');
            }}
          />
        ) : null}
      </View>
    </Sheet>
  );
}
