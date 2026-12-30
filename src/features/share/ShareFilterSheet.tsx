import React, { useState } from 'react';
import { View } from 'react-native';
import { fold } from '../../lib/text';
import { count } from '../../lib/format';
import { Sheet } from '../../ui/Sheet';
import { Button, Chip, H2, Input, Muted } from '../../ui/ui';
import { CardFilterRows, FilterRow } from '../cards/CardFilterSheet';
import { countShareFilter, noShareFilter, type Choice, type ShareFilter } from './shareFilter';

/** Pokémon shown before the person types a name; a long list has too many for one panel. */
const MAX_POKEMON = 12;
type Group = 'decks' | 'lists' | 'pokemon' | 'sets';

/** The filter panel of the share screen: where the cards are for comes first, then which cards. */
export function ShareFilterSheet({
  visible,
  onClose,
  filter,
  onChange,
  choices,
  shown,
  total,
}: {
  visible: boolean;
  onClose: () => void;
  filter: ShareFilter;
  onChange: (f: ShareFilter) => void;
  choices: Record<Group, Choice[]>;
  /** Cards that pass the filter, out of the ones in the list. */
  shown: number;
  total: number;
}) {
  const [name, setName] = useState('');
  const toggle = (group: Group, key: string) => {
    const on = filter[group];
    onChange({ ...filter, [group]: on.includes(key) ? on.filter((x) => x !== key) : [...on, key] });
  };
  const chips = (group: Group, list: Choice[], what: string) =>
    list.map((c) => <Chip key={c.key} label={c.label} dot={c.color} count={c.count} accessibilityLabel={`${what} ${c.label}`} active={filter[group].includes(c.key)} onPress={() => toggle(group, c.key)} />);
  const q = fold(name.trim());
  const found = choices.pokemon.filter((c) => c.key.includes(q));
  // What is chosen stays in sight whatever is typed.
  const chosen = choices.pokemon.filter((c) => filter.pokemon.includes(c.key));
  const rest = found.filter((c) => !filter.pokemon.includes(c.key));
  const more = rest.length - MAX_POKEMON;
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ gap: 20, paddingHorizontal: 8, paddingBottom: 8 }}>
        <View style={{ gap: 4 }}>
          <H2>Quais cartas vão</H2>
          <Muted>{`${shown} de ${count(total, 'carta', 'cartas')}. A sua lista não muda, só o que vai ser enviado.`}</Muted>
        </View>
        {choices.decks.length ? <FilterRow title="Decks">{chips('decks', choices.decks, 'Deck')}</FilterRow> : null}
        {choices.lists.length ? <FilterRow title="Fichários">{chips('lists', choices.lists, 'Fichário')}</FilterRow> : null}
        {choices.pokemon.length ? (
          <View style={{ gap: 10 }}>
            <FilterRow title="Pokémon" hint={more > 0 ? `E mais ${more}. Escreva o nome para achar.` : undefined}>
              {chips('pokemon', [...chosen, ...rest.slice(0, MAX_POKEMON)], 'Pokémon')}
            </FilterRow>
            {choices.pokemon.length > MAX_POKEMON ? <Input icon="search" placeholder="Nome do Pokémon" value={name} onChangeText={setName} autoCorrect={false} /> : null}
          </View>
        ) : null}
        <CardFilterRows filters={filter.card} onChange={(card) => onChange({ ...filter, card })} />
        {choices.sets.length > 1 ? <FilterRow title="Expansão">{chips('sets', choices.sets, 'Expansão')}</FilterRow> : null}
        {countShareFilter(filter) ? <Button small variant="secondary" label="Limpar os filtros" onPress={() => onChange(noShareFilter)} /> : null}
      </View>
    </Sheet>
  );
}
