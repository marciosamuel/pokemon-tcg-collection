import React, { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useStore } from '../../store';
import { toast, toastUndo } from '../../ui/Dialog';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { usePalette } from '../../ui/theme';
import { Button, Chip, H2, Muted } from '../../ui/ui';
import { sortDecks } from '../decks/deckState';
import { parseBRL } from '../openings/openings';
import { marks } from './charts';
import { Field } from './Field';
import { byFoe, fmtDay, parseDay, type Outcome, type Tournament } from './math';
import { useRecords } from './records';

const OUTCOMES: { key: Outcome; letter: string; label: string }[] = [
  { key: 'win', letter: 'V', label: 'Vitória' },
  { key: 'tie', letter: 'E', label: 'Empate' },
  { key: 'loss', letter: 'D', label: 'Derrota' },
];

/** Offered as opponents before the person has met any. */
const USUAL = ['Dragapult ex', 'Mega Lucario ex', 'Dhelmise', 'Grimmsnarl ex', 'Slowking', 'Hydrapple ex'];

type Draft = { foe: string; result?: Outcome };

/** Writes down a tournament round by round, or changes one that is there. */
export function TournamentSheet({ tournament, onClose }: { /** The one to change; a new one when null. */ tournament: Tournament | null; onClose: () => void }) {
  const p = usePalette();
  const m = marks(p);
  const decks = useStore((s) => s.decks);
  const past = useRecords((s) => s.tournaments);
  const { addTournament, setTournament, removeTournament, putBack } = useRecords.getState();
  const lastEntry = useMemo(() => [...past].sort((a, b) => b.at - a.at)[0]?.entry, [past]);
  const [deckId, setDeckId] = useState(tournament?.deckId ?? (tournament ? undefined : sortDecks(decks)[0]?.id));
  const [other, setOther] = useState(tournament && !decks.some((d) => d.id === tournament.deckId) ? tournament.deckName : '');
  const [when, setWhen] = useState(() => fmtDay(tournament?.at ?? Date.now()));
  const [entry, setEntry] = useState(() => {
    const v = tournament ? tournament.entry : lastEntry;
    return v ? v.toFixed(2).replace('.', ',') : '';
  });
  const [rounds, setRounds] = useState<Draft[]>(tournament?.rounds.length ? tournament.rounds : [{ foe: '' }]);
  const [focus, setFocus] = useState(0);
  const [tried, setTried] = useState(false);

  const known = useMemo(() => Array.from(new Set([...byFoe(past).map((f) => f.name), ...USUAL])).slice(0, 8), [past]);
  const deck = decks.find((d) => d.id === deckId);
  const deckName = deck?.name ?? other.trim();
  const at = parseDay(when, Date.now());
  // A round left as it came is no round; one with a foe and no result is still to be told.
  const played = rounds.filter((r) => r.result || r.foe.trim());
  const open = played.some((r) => !r.result);
  // Told beside the save button: the fields at the top may be out of sight by then.
  const missing = open
    ? 'Diga se foi V, E ou D em cada rodada com oponente.'
    : !played.length
      ? 'Marque pelo menos uma rodada.'
      : !deckName
        ? 'Falta o deck, no começo do painel.'
        : !at
          ? 'Falta uma data válida, como 13/12/2026.'
          : undefined;
  const set = (i: number, patch: Partial<Draft>) => setRounds((all) => all.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const save = () => {
    setTried(true);
    if (missing || !at) return;
    const made = { at, deckId: deck?.id, deckName, entry: parseBRL(entry), rounds: played.map((r) => ({ foe: r.foe.trim(), result: r.result! })) };
    if (tournament) setTournament({ ...made, id: tournament.id });
    else addTournament(made);
    toast('Torneio salvo');
    onClose();
  };

  return (
    <Sheet visible onClose={onClose}>
      <View style={{ gap: 14, paddingHorizontal: 8 }}>
        <H2>{tournament ? 'Mudar torneio' : 'Registrar torneio'}</H2>
        <View style={{ gap: 8 }}>
          <Muted style={{ fontSize: 14 }}>Com qual deck</Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {sortDecks(decks).map((d) => (
              <Chip key={d.id} label={d.name} active={deck?.id === d.id} onPress={() => setDeckId(d.id)} />
            ))}
            <Chip label="Outro" active={!deck} onPress={() => setDeckId(undefined)} />
          </View>
          {!deck ? <Field label="Nome do deck" value={other} onChangeText={setOther} placeholder="Emprestado, por exemplo" error={tried && !deckName ? 'Escolha um deck ou escreva o nome.' : undefined} /> : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Field label="Quando" value={when} onChangeText={setWhen} keyboardType="numbers-and-punctuation" placeholder="31/12/2026" style={{ flex: 1 }} error={tried && !at ? 'Use dia/mês/ano.' : undefined} />
          <Field label="Inscrição" value={entry} onChangeText={setEntry} keyboardType="decimal-pad" placeholder="0,00" style={{ flex: 1 }} />
        </View>
        <View style={{ gap: 8 }}>
          <Muted style={{ fontSize: 14 }}>Contra quem, rodada por rodada</Muted>
          {rounds.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Muted style={{ width: 16, fontSize: 14 }}>{i + 1}</Muted>
              <TextInput
                accessibilityLabel={`Oponente da rodada ${i + 1}`}
                value={r.foe}
                onChangeText={(foe) => set(i, { foe })}
                onFocus={() => setFocus(i)}
                placeholder="Deck dele"
                placeholderTextColor={p.muted}
                style={{ flex: 1, minWidth: 0, minHeight: 44, borderRadius: 14, paddingHorizontal: 12, backgroundColor: p.surface2, color: p.text, fontSize: 15, borderWidth: 1, borderColor: focus === i ? p.link : p.surface2 }}
              />
              {OUTCOMES.map((o) => {
                const on = r.result === o.key;
                return (
                  <Pressable
                    key={o.key}
                    accessibilityRole="button"
                    accessibilityLabel={`Rodada ${i + 1}: ${o.label}`}
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      set(i, { result: on ? undefined : o.key });
                      setFocus(i);
                    }}
                    style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? m[o.key] : p.surface2 }}
                  >
                    <Text style={{ fontSize: 16, fontWeight: '700', color: on ? m.ink : p.muted }}>{o.letter}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {known.map((name) => (
              <Chip key={name} label={name} accessibilityLabel={`Oponente: ${name}`} onPress={() => set(Math.min(focus, rounds.length - 1), { foe: name })} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              label="Rodada"
              icon="plus"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => {
                setRounds((all) => [...all, { foe: '' }]);
                setFocus(rounds.length);
              }}
            />
            {rounds.length > 1 ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Tirar a última rodada" onPress={() => setRounds((all) => all.slice(0, -1))} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="minus" size={18} color={p.text} />
              </Pressable>
            ) : null}
          </View>
          {tried && missing ? <Text style={{ color: p.danger, fontSize: 13 }}>{missing}</Text> : null}
        </View>
        <Muted>A inscrição entra sozinha em Gastos.</Muted>
        <Button label="Salvar torneio" variant="accent" onPress={save} />
        {tournament ? (
          <Button
            label="Apagar"
            icon="trash"
            variant="danger"
            onPress={() => {
              removeTournament(tournament.id);
              toastUndo('Torneio apagado', () => putBack({ tournament }));
              onClose();
            }}
          />
        ) : null}
      </View>
    </Sheet>
  );
}
