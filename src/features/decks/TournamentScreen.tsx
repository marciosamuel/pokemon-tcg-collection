import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, Share as RNShare, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOutOfStandard } from './legality';
import { alert, toast } from '../../ui/Dialog';
import { Body, Button, Card_, Chip, Empty, H2, IconButton, Input, Muted, Screen, Title } from '../../ui/ui';
import type { StackProps } from '../../navigation';
import { useStore } from '../../store';
import { usePalette } from '../../ui/theme';
import { ensureDetails } from '../cards/details';
import { DECK_LIST_FORM } from './deckListFormImage';
import { count } from '../../lib/format';
import {
  byName,
  DIVISION_LABELS,
  DIVISIONS,
  divisionOf,
  FORM,
  listTotal,
  maskDate,
  tournamentFormHtml,
  tournamentListHtml,
  tournamentRows,
  tournamentText,
  validBirth,
  type Player,
} from './tournament';
import { A4, LETTER, printPage, sharePdf } from './tournamentPdf';

const MONO = { fontFamily: 'monospace', fontSize: 12, lineHeight: 18 } as const;

/** The list of a deck the way the organizer of an official tournament asks for it: as a message, a PDF or the filled-in form. */
export function TournamentScreen({ route, navigation }: StackProps<'Tournament'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const deck = useStore((s) => s.decks.find((d) => d.id === route.params.deckId));
  const cards = useStore((s) => s.cards);
  const saved = useStore((s) => s.settings.player);
  const { setSettings } = useStore.getState();
  const [busy, setBusy] = useState<string | null>(null);

  const entries = useMemo(() => (deck?.cards ?? []).map((dc) => ({ card: cards[dc.cardId], qty: dc.qty })).filter((e) => !!e.card), [deck, cards]);
  // The kind of a card and its regulation mark come with its details.
  useEffect(() => {
    ensureDetails(entries.map((e) => e.card));
  }, [entries]);

  const { ids: outOfStandard } = useOutOfStandard(useMemo(() => entries.map((e) => e.card), [entries]));
  const list = useMemo(() => tournamentRows(entries), [entries]);
  // The age division follows the year of birth until one is picked by hand.
  const player: Player = useMemo(() => ({ ...saved, division: saved?.division ?? divisionOf(saved?.birth) }), [saved]);
  const setPlayer = (patch: Partial<Player>) => setSettings({ player: { ...saved, ...patch } });

  if (!deck) return <Screen><Empty icon="decks" title="Deck não encontrado" /></Screen>;

  const total = listTotal(list);
  const text = tournamentText(deck.name, player, list);
  const title = `Lista de torneio ${deck.name}`;
  const noMark = list.Pokemon.filter((r) => !r.mark);
  const illegal = entries.filter((e) => outOfStandard.has(e.card.id));
  const tight = [
    list.Pokemon.length > FORM.rows.Pokemon.n ? 'Pokémon' : '',
    byName(list.Trainer).length > FORM.rows.Trainer.n ? 'Treinador' : '',
    byName(list.Energy).length > FORM.rows.Energy.n ? 'Energia' : '',
  ].filter(Boolean);
  const warnings = [
    total !== 60 ? `O deck tem ${count(total, 'carta', 'cartas')}. A lista de torneio precisa ter exatamente 60.` : '',
    illegal.length ? `Fora do Standard: ${Array.from(new Set(illegal.map((e) => e.card.name))).join(', ')}.` : '',
    noMark.length ? `Sem marca de regulação no app: ${noMark.map((r) => r.name).join(', ')}. Confira na carta e escreva à mão na ficha.` : '',
    saved?.birth && !validBirth(saved.birth) ? 'Data de nascimento incompleta: escreva dia, mês e ano (DD/MM/AAAA).' : '',
  ].filter(Boolean);

  const run = async (key: string, what: () => Promise<void>) => {
    setBusy(key);
    try {
      await what();
    } catch (e) {
      alert('Não foi possível gerar o PDF', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const formHtml = () => tournamentFormHtml(player, list, DECK_LIST_FORM);
  const listHtml = () => tournamentListHtml(deck.name, player, list);

  return (
    <Screen>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
          <View style={{ flex: 1 }}>
            <Title>Lista de torneio</Title>
            <Muted numberOfLines={1}>
              {deck.name} · {count(total, 'carta', 'cartas')}
            </Muted>
          </View>
        </View>

        {warnings.length ? (
          <View style={{ backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 16, padding: 12, gap: 6 }}>
            {warnings.map((w) => (
              <Body key={w} style={{ fontSize: 13 }}>
                ⚠ {w}
              </Body>
            ))}
          </View>
        ) : null}

        <Card_>
          <H2>Seus dados</H2>
          <Muted style={{ fontSize: 12 }}>É o que a ficha oficial pede. Fica guardado no app para os próximos torneios.</Muted>
          <Input placeholder="Nome do jogador" autoCapitalize="words" value={saved?.name ?? ''} onChangeText={(name) => setPlayer({ name })} />
          <Input placeholder="Player ID" keyboardType="number-pad" value={saved?.id ?? ''} onChangeText={(id) => setPlayer({ id: id.replace(/\D/g, '') })} />
          <Input
            placeholder="Nascimento (DD/MM/AAAA)"
            keyboardType="number-pad"
            value={saved?.birth ?? ''}
            // A new date picks the division again.
            onChangeText={(birth) => setPlayer({ birth: maskDate(birth), division: undefined })}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {DIVISIONS.map((d) => (
              <Chip key={d} label={DIVISION_LABELS[d]} active={player.division === d} onPress={() => setPlayer({ division: d })} />
            ))}
          </View>
          <Muted style={{ fontSize: 12 }}>Divisão pela ficha de 2026: Júnior nasceu em 2014 ou depois, Sênior de 2010 a 2013, Master em 2009 ou antes.</Muted>
        </Card_>

        <Card_>
          <H2>Texto</H2>
          <Muted style={{ fontSize: 12 }}>Para mandar no WhatsApp. Cada carta vai com a coleção e o número da edição que está no deck.</Muted>
          <View style={{ backgroundColor: p.surface2, borderRadius: 12, padding: 12 }}>
            <Text selectable style={{ ...MONO, color: p.text }}>
              {text}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Enviar texto" icon="share" style={{ flex: 1 }} onPress={() => RNShare.share({ message: text })} />
            <Button
              label="Copiar"
              icon="copy"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={async () => {
                await Clipboard.setStringAsync(text);
                toast('Lista de torneio copiada');
              }}
            />
          </View>
        </Card_>

        <Card_>
          <H2>Ficha oficial preenchida</H2>
          <Muted style={{ fontSize: 12 }}>
            A ficha de lista de deck do Play! Pokémon com seus dados e as cartas já escritas. Como a ficha pede, coleção, número e marca de regulação vão nos Pokémon; Treinadores e Energias vão por nome.
          </Muted>
          {tight.length ? (
            <Muted style={{ fontSize: 12 }}>
              A ficha tem {FORM.rows.Pokemon.n} linhas de Pokémon, {FORM.rows.Trainer.n} de Treinador e {FORM.rows.Energy.n} de Energia. Este deck passa disso em {tight.join(', ')}: essa parte sai com letra menor, mais apertada, para caber tudo.
            </Muted>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Enviar ficha" icon="share" style={{ flex: 1 }} loading={busy === 'form'} onPress={() => run('form', () => sharePdf(formHtml(), title, LETTER))} />
            <Button label="Imprimir ficha" icon="printer" variant="secondary" style={{ flex: 1 }} loading={busy === 'formPrint'} onPress={() => run('formPrint', () => printPage(formHtml(), LETTER))} />
          </View>
        </Card_>

        <Card_>
          <H2>PDF simples</H2>
          <Muted style={{ fontSize: 12 }}>Uma folha A4 com a lista inteira em tabela: quantidade, nome, coleção, número e marca de regulação de todas as cartas.</Muted>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Enviar PDF" icon="share" style={{ flex: 1 }} loading={busy === 'list'} onPress={() => run('list', () => sharePdf(listHtml(), title, A4))} />
            <Button label="Imprimir PDF" icon="printer" variant="secondary" style={{ flex: 1 }} loading={busy === 'listPrint'} onPress={() => run('listPrint', () => printPage(listHtml(), A4))} />
          </View>
        </Card_>
      </ScrollView>
    </Screen>
  );
}
