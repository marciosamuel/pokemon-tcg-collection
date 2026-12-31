import React from 'react';
import { View } from 'react-native';
import { TYPE_COLORS } from '../../ui/theme';
import { CATEGORIES, ENERGIES, HP_RANGES, RARITIES, STAGES, TRAINERS, countCardFilters, noCardFilters, type CardFilters } from './cardFilters';
import { Sheet } from '../../ui/Sheet';
import { Button, Chip, H2, Muted } from '../../ui/ui';
import { MARKS, TERMS } from '../../ui/terms';

export type OwnFilter = 'all' | 'have' | 'missing';

const toggle = <T,>(arr: T[], v: T): T[] => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
const RETREATS = [0, 1, 2, 3, 4];
const retreatLabel = (n: number) => (n === 4 ? '4 ou mais' : String(n));
// What a Pokémon can be weak to.
const WEAK_TYPES = TYPE_COLORS.filter((t) => t.key !== 'Colorless');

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
      <FilterRow title="Estágio">
        {STAGES.map(([k, label]) => (
          <Chip key={k} label={label} active={filters.stages.includes(k)} onPress={() => onChange({ ...filters, stages: toggle(filters.stages, k) })} />
        ))}
        <Chip label="Mega" active={filters.mega} onPress={() => onChange({ ...filters, mega: !filters.mega })} />
        <Chip label="ex" accessibilityLabel="Pokémon ex" active={filters.ex} onPress={() => onChange({ ...filters, ex: !filters.ex })} />
      </FilterRow>
      <FilterRow title="Habilidade">
        <Chip label="Com habilidade" active={filters.ability === 'with'} onPress={() => onChange({ ...filters, ability: filters.ability === 'with' ? '' : 'with' })} />
        <Chip label="Sem habilidade" active={filters.ability === 'without'} onPress={() => onChange({ ...filters, ability: filters.ability === 'without' ? '' : 'without' })} />
      </FilterRow>
      <FilterRow title="Custo de recuo">
        {RETREATS.map((n) => (
          <Chip key={n} compact label={retreatLabel(n)} accessibilityLabel={`Recuo ${retreatLabel(n)}`} active={filters.retreats.includes(n)} onPress={() => onChange({ ...filters, retreats: toggle(filters.retreats, n) })} />
        ))}
      </FilterRow>
      <FilterRow title="PS">
        {HP_RANGES.map((r) => (
          <Chip key={r.key} compact label={r.label} accessibilityLabel={`PS ${r.label}`} active={filters.hp.includes(r.key)} onPress={() => onChange({ ...filters, hp: toggle(filters.hp, r.key) })} />
        ))}
      </FilterRow>
      <FilterRow title="Energia que os ataques pedem">
        {TYPE_COLORS.map((t) => (
          <Chip key={t.key} compact label={t.label} dot={t.color} accessibilityLabel={`Ataque com ${t.label}`} active={filters.costs.includes(t.key)} onPress={() => onChange({ ...filters, costs: toggle(filters.costs, t.key) })} />
        ))}
      </FilterRow>
      <FilterRow title="Fraqueza">
        {WEAK_TYPES.map((t) => (
          <Chip key={t.key} compact label={t.label} dot={t.color} accessibilityLabel={`Fraco a ${t.label}`} active={filters.weak.includes(t.key)} onPress={() => onChange({ ...filters, weak: toggle(filters.weak, t.key) })} />
        ))}
      </FilterRow>
      <FilterRow title="Treinador">
        {TRAINERS.map((t) => (
          <Chip key={t.key} label={t.label} active={filters.trainers.includes(t.key)} onPress={() => onChange({ ...filters, trainers: toggle(filters.trainers, t.key) })} />
        ))}
      </FilterRow>
      <FilterRow title="Carta de Energia">
        {ENERGIES.map(([k, label]) => (
          <Chip key={k} label={label} accessibilityLabel={`Energia ${label}`} active={filters.energies.includes(k)} onPress={() => onChange({ ...filters, energies: toggle(filters.energies, k) })} />
        ))}
      </FilterRow>
      <FilterRow title="Raridade">
        {RARITIES.map((r) => (
          <Chip key={r.key} compact label={r.label} active={filters.rarities.includes(r.key)} onPress={() => onChange({ ...filters, rarities: toggle(filters.rarities, r.key) })} />
        ))}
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
    ...(f.ability ? [{ key: 'ability', label: f.ability === 'with' ? 'Com habilidade' : 'Sem habilidade', without: { ...f, ability: '' as const } }] : []),
    ...f.retreats.map((n) => ({ key: `r:${n}`, label: `Recuo ${retreatLabel(n)}`, without: { ...f, retreats: f.retreats.filter((x) => x !== n) } })),
    ...f.hp.map((k) => ({ key: `h:${k}`, label: `PS ${(HP_RANGES.find((r) => r.key === k)?.label ?? k).toLowerCase()}`, without: { ...f, hp: f.hp.filter((x) => x !== k) } })),
    ...f.weak.map((k) => ({ key: `w:${k}`, label: `Fraco a ${type(k)?.label ?? k}`, dot: type(k)?.color, without: { ...f, weak: f.weak.filter((x) => x !== k) } })),
    ...f.trainers.map((k) => ({ key: `tr:${k}`, label: TRAINERS.find((t) => t.key === k)?.label ?? k, without: { ...f, trainers: f.trainers.filter((x) => x !== k) } })),
    ...f.energies.map((k) => ({ key: `e:${k}`, label: `Energia ${(ENERGIES.find(([x]) => x === k)?.[1] ?? k).toLowerCase()}`, without: { ...f, energies: f.energies.filter((x) => x !== k) } })),
    ...f.rarities.map((k) => ({ key: `ra:${k}`, label: RARITIES.find((r) => r.key === k)?.label ?? k, without: { ...f, rarities: f.rarities.filter((x) => x !== k) } })),
    ...(f.standard ? [{ key: 'std', label: 'Standard', without: { ...f, standard: false } }] : []),
  ];
}

/** The filter panel of the search: it comes up from the bottom and every choice takes effect at once. */
export function CardFilterSheet({
  visible,
  onClose,
  filters,
  onChange,
  own = 'all',
  onOwn,
  ownHint,
}: {
  visible: boolean;
  onClose: () => void;
  filters: CardFilters;
  onChange: (f: CardFilters) => void;
  own?: OwnFilter;
  /** Left out where the list is of cards the person has or lacks already. */
  onOwn?: (o: OwnFilter) => void;
  /** Said under "Na coleção" while no list of cards is open for it to act on. */
  ownHint?: string;
}) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ gap: 20, paddingHorizontal: 8, paddingBottom: 8 }}>
        <H2>Filtrar as cartas</H2>
        <CardFilterRows filters={filters} onChange={onChange} />
        {onOwn ? <FilterRow title={TERMS.have} hint={ownHint}>
          <Chip label="Todas" accessibilityLabel="Todas, na coleção ou não" active={own === 'all'} onPress={() => onOwn('all')} />
          <Chip icon={MARKS.have} label={TERMS.have} accessibilityLabel="Só as que estão na coleção" color="green" active={own === 'have'} onPress={() => onOwn('have')} />
          <Chip label={TERMS.missing} accessibilityLabel="Só as que faltam na coleção" color="pink" active={own === 'missing'} onPress={() => onOwn('missing')} />
        </FilterRow> : null}
        {countCardFilters(filters) || own !== 'all' ? (
          <Button
            small
            variant="secondary"
            label="Limpar os filtros"
            onPress={() => {
              onChange(noCardFilters);
              onOwn?.('all');
            }}
          />
        ) : null}
      </View>
    </Sheet>
  );
}
