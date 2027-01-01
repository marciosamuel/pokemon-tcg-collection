import * as Clipboard from 'expo-clipboard';
import { File } from 'expo-file-system';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../ui/Icon';
import { alert } from '../../ui/Dialog';
import { Body, Button, CardImage, Card_, Chip, H2, IconButton, Muted, Screen, Title, toast } from '../../ui/ui';
import type { StackProps } from '../../navigation';
import { ownedIndex, useStore } from '../../store';
import { usePalette } from '../../ui/theme';
import { LANGS, type Card, type Lang, type UserList } from '../../types';
import { deckImportSummary, mergeDeckImport, type DeckImportMode } from '../decks/deckImport';
import { printLabel } from '../cards/finishes';
import { isReady } from '../decks/deckState';
import { cardCode, count } from '../../lib/format';
import { binderConfig, configSummary, deckConfig } from './listFile';
import { parseList } from './parseList';
import { choose, resolveAll, unanswered, type Candidate, type Resolved } from './resolve';
import { MARKS, TERMS } from '../../ui/terms';

const EXAMPLE = `Pokémon: 7
4 Inkay DLR 68
3 Mega Malamar ex DLR 69

Trainer: 4
4 Ultra Ball MEG 131`;

/** Target of a file that names a binder the app does not have: the binder is made when the list is applied. */
const NEW_BINDER = 'list:new';

/** Cards listed before "Ver todas". */
const PREVIEW = 12;

/** What the last button does, and what the notice says after it, for the lists that are not a deck or a binder. */
const ADD: Record<string, { label: string; done: string }> = {
  have: { label: 'Adicionar à coleção', done: 'à coleção' },
  want: { label: 'Adicionar à lista de desejos', done: 'à lista de desejos' },
  coming: { label: 'Marcar como a caminho', done: 'às cartas a caminho' },
  trade: { label: 'Adicionar para troca', done: 'para troca' },
};

export function ImportScreen({ route, navigation }: StackProps<'Import'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const allLists = useStore((s) => s.lists);
  const lists = useMemo(() => allLists.filter((l) => (l.kind ?? 'custom') === 'custom'), [allLists]);
  const defaultLang = useStore((s) => s.settings.defaultLang);
  const initial = route.params?.target;
  const [target, setTarget] = useState<string>(initial && initial !== 'all' ? initial : 'have');
  const [lang, setLang] = useState<Lang>(defaultLang);
  const [text, setText] = useState('');
  const [deckName, setDeckName] = useState('');
  const [resolved, setResolved] = useState<Resolved[] | null>(null);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  // A long list shows its first cards; the rest comes when asked for.
  const [showAll, setShowAll] = useState(false);
  // The cards of "# Capa:" and "# Capa 2:", looked up with the rest of the file.
  const [covers, setCovers] = useState<{ cover?: Card | null; cover2?: Card | null; noAnswer?: boolean }>({});

  // How a list lands in a binder: 'replace' makes the binder equal to the file, 'append' puts it after
  // what is there, 'loose' only adds the cards and leaves the binder's own order alone.
  const [binderMode, setBinderMode] = useState<'replace' | 'append' | 'loose'>('append');
  const decks = useStore((s) => s.decks);
  const [newDeck, setNewDeck] = useState(false);
  // Opened from a deck (`deck:<id>`): the list goes into that deck, whatever name the file gives.
  const fromDeck = initial?.startsWith('deck:') ? decks.find((d) => d.id === initial.slice(5)) : undefined;
  // What happens to the cards the deck already has. A list pasted into an open deck only adds by default;
  // a deck found by its name is made equal to the list, as before.
  const [deckMode, setDeckMode] = useState<DeckImportMode>(fromDeck ? 'new' : 'replace');
  // Opened from a binder (`list:<id>`): the list goes into that binder, whatever name the file gives.
  const fromList = initial?.startsWith('list:') ? lists.find((l) => l.id === initial.slice(5)) : undefined;

  const parsed = useMemo(() => parseList(text), [text]);
  const cardLines = parsed.lines.filter((l) => !l.blank);
  const totalQty = cardLines.reduce((a, l) => a + l.qty, 0);
  const haveCount = cardLines.filter((l) => l.have).length;
  const blankCount = parsed.lines.length - cardLines.length;

  // A file can say where it goes: "# Deck: Name" or "# Fichário: Name".
  const metaDeck = parsed.meta.deck;
  const metaBinder = parsed.meta.binder;
  useEffect(() => {
    if (metaDeck) {
      // A file that names its deck is the whole deck.
      setDeckMode('replace');
      if (fromDeck) return;
      setTarget('deck');
      setDeckName(metaDeck);
    } else if (metaBinder) {
      const hit = lists.find((l) => l.name.trim().toLowerCase() === metaBinder.toLowerCase());
      // A binder the app does not have yet is made when the list is applied; a file opened from a binder is for that binder.
      if (!fromList) setTarget(hit ? `list:${hit.id}` : NEW_BINDER);
      // A file that names its binder is the whole binder.
      setBinderMode('replace');
    } else if (target === NEW_BINDER) setTarget('have');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metaDeck, metaBinder]);
  const missingBinder = metaBinder && !fromList && !lists.some((l) => l.name.trim().toLowerCase() === metaBinder.toLowerCase()) ? metaBinder : undefined;
  // A deck with the same name is updated instead of being created again.
  const sameDeck = target === 'deck' && deckName.trim() ? decks.find((d) => d.name.trim().toLowerCase() === deckName.trim().toLowerCase()) : undefined;
  // The deck the list goes into, when it is not a new one.
  const editDeck = target.startsWith('deck:') ? decks.find((d) => d.id === target.slice(5)) : sameDeck && !newDeck ? sameDeck : undefined;
  const toDeck = target === 'deck' || target.startsWith('deck:');
  // What the file says besides its cards: color, cover, model, sleeves, page titles.
  const brings = metaBinder || toDeck ? configSummary(metaBinder ? parsed.meta : { ...parsed.meta, columns: undefined, pages: undefined, model: undefined }) : '';

  // A binder or a deck made equal to a file that calls it by another name takes that name, unless another one already has it.
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const renamed = !!metaBinder && !!fromList && binderMode === 'replace' && target === `list:${fromList.id}` && fromList.name.trim() !== metaBinder && !lists.some((l) => l.id !== fromList.id && same(l.name, metaBinder));
  const deckRenamed = !!metaDeck && !!fromDeck && deckMode === 'replace' && target === `deck:${fromDeck.id}` && fromDeck.name.trim() !== metaDeck && !decks.some((d) => d.id !== fromDeck.id && same(d.name, metaDeck));

  const paste = async () => setText(await Clipboard.getStringAsync());
  const openFile = async () => {
    try {
      const res = await File.pickFileAsync({ mimeTypes: ['text/*', 'text/csv', 'text/plain', '*/*'] });
      if (!res.canceled && res.result) setText(await res.result.text());
    } catch (e) {
      alert('Não foi possível abrir o arquivo', (e as Error).message);
    }
  };

  // `again`: the result of the last search. Only its lines the database did not answer for are asked, and the rest stays.
  const run = async (again?: Resolved[]) => {
    if (!again) {
      setResolved(null);
      setShowAll(false);
    }
    const ask = again ? again.filter(unanswered).map((r) => r.line) : parsed.lines;
    setProgress([0, ask.length]);
    const answers = await resolveAll(ask, (d, t) => setProgress([d, t]));
    let next = 0;
    const out = again ? again.map((r) => (unanswered(r) ? answers[next++] : r)) : answers;
    // The cover cards named in the header are found the same way as the cards of the list.
    const coverLines = [parsed.meta.cover, parsed.meta.cover2];
    const found = await resolveAll(coverLines.filter((l): l is NonNullable<typeof l> => !!l));
    const coverOf = (i: number) => (coverLines[i] ? found[coverLines.slice(0, i).filter(Boolean).length]?.card ?? null : undefined);
    setCovers({ cover: coverOf(0), cover2: coverOf(1), noAnswer: found.some(unanswered) });
    useStore.getState().upsertCards([...out, ...found].flatMap((r) => [r.origin, r.card]).filter((c): c is NonNullable<typeof c> => !!c));
    // The list may have been edited meanwhile, which drops the result the new answers belong to.
    setResolved((cur) => (again && cur !== again ? cur : out));
    setProgress(null);
  };

  /** Settles a line whose name and code are of different cards; null leaves it out. */
  const pick = (index: number, choice: Candidate | null) => {
    if (choice) useStore.getState().upsertCards([choice.origin, choice.card].filter((c): c is Card => !!c));
    setResolved((cur) => cur && cur.map((r, i) => (i === index ? choose(r, choice) : r)));
  };

  const apply = () => {
    if (!resolved) return;
    const s = useStore.getState();
    const found = resolved.filter((r) => r.card);
    if (toDeck) {
      const agg = new Map<string, number>();
      for (const r of found) agg.set(r.card!.id, (agg.get(r.card!.id) ?? 0) + r.line.qty);
      const cards = Array.from(agg, ([cardId, qty]) => ({ cardId, qty }));
      // "[x]" lines are cards already bought: they count as owned, up to what the deck asks for.
      for (const r of found) {
        if (!r.line.have) continue;
        const cur = ownedIndex(useStore.getState().owned).get(r.card!.id)?.qty ?? 0;
        const need = agg.get(r.card!.id) ?? r.line.qty;
        if (cur < need) useStore.getState().addOwned(r.card!.id, lang, need - cur);
      }
      if (target.startsWith('deck:') && !editDeck) return;
      if (editDeck) {
        // A ready deck is locked: the list only goes in once it is back in testing.
        if (isReady(editDeck)) return alert('Deck pronto', `"${editDeck.name}" está marcado como Pronto e a lista dele está travada. Abra o deck, volte para Em teste e importe de novo.`);
        const before = editDeck.cards;
        const next = mergeDeckImport(before, cards, deckMode);
        s.updateDeck(editDeck.id, { ...deckConfig(parsed.meta, covers.cover, covers.cover2, editDeck), ...(deckRenamed ? { name: metaDeck } : null), cards: next });
        if (fromDeck?.id !== editDeck.id) return navigation.replace('Deck', { deckId: editDeck.id });
        // Back to the deck the person came from, with what changed in it.
        const sum = deckImportSummary(before, cards, deckMode);
        toast(
          deckMode === 'replace'
            ? `Lista do deck trocada: ${count(sum.total, 'carta', 'cartas')}`
            : deckMode === 'new'
              ? sum.newCopies
                ? `${count(sum.newCopies, 'carta nova', 'cartas novas')} no deck`
                : 'O deck já tinha todas as cartas da lista'
              : `${count(sum.newCopies + sum.knownCopies, 'cópia adicionada', 'cópias adicionadas')} ao deck`,
          true,
        );
        navigation.goBack();
        return;
      }
      const id = s.createDeck(deckName.trim() || 'Deck importado', cards);
      const look = deckConfig(parsed.meta, covers.cover, covers.cover2);
      if (Object.keys(look).length) useStore.getState().updateDeck(id, look);
      navigation.replace('Deck', { deckId: id });
      return;
    }
    if (target.startsWith('list:')) {
      if (target === NEW_BINDER && !missingBinder) return;
      // The binder of the file, made here when the app does not have it yet.
      const listId = target === NEW_BINDER ? s.createList({ name: missingBinder!, color: '#3B5BDB', kind: 'custom', pockets: 9, columns: 3, sort: 'custom' }) : target.slice(5);
      const before = s.lists.find((x) => x.id === listId);
      // The look of the binder comes with a file that names it; the page titles only when the pages are the ones of the file.
      const look: Partial<Omit<UserList, 'id'>> = metaBinder ? binderConfig(parsed.meta, covers.cover, before) : {};
      // A binder made equal to a file that calls it by another name takes that name too.
      if (renamed && before) look.name = metaBinder;
      // Pockets already in the binder, in their current order.
      const existing =
        before?.sort === 'custom' && before.order
          ? before.order
          : Object.entries(s.states)
              .filter(([, st]) => st.lists.includes(listId))
              .map(([id]) => id);
      const seq: string[] = [];
      // Stand-ins named in the file, by the card of their pocket.
      const temps: Record<string, string> = {};
      let marked = 0;
      resolved.forEach((r, i) => {
        if (!r.card) {
          // Empty pockets, and cards that were not found, keep their place in the page.
          seq.push(`blank:${Date.now().toString(36)}${i}`);
          return;
        }
        const id = r.card.id;
        seq.push(id);
        if (r.temp && r.temp.id !== id) temps[id] = r.temp.id;
        if (r.line.have) {
          // "[x]" cards count as owned, without duplicating copies that are already in the collection.
          const cur = ownedIndex(useStore.getState().owned).get(id)?.qty ?? 0;
          if (cur < r.line.have) {
            useStore.getState().addOwned(id, lang, r.line.have - cur);
            marked++;
          }
        }
      });
      // The cards join the binder in one step, whatever the size of the list.
      if (binderMode !== 'replace') useStore.getState().addManyToList(listId, seq.filter((id) => !id.startsWith('blank:')));
      if (binderMode === 'replace') {
        // The binder becomes exactly the file: cards that are not in it leave the binder (not the collection).
        useStore.getState().arrangeList(listId, seq);
        if (metaBinder) useStore.getState().updateList(listId, { ...look, pageNames: parsed.meta.pages });
      } else if (binderMode === 'append') {
        const incoming = new Set(seq);
        const rest = existing.filter((id) => !incoming.has(id));
        // Importing the same file again must not pile up the empty pockets of the first time.
        const kept = rest.some((id) => !id.startsWith('blank:')) ? rest : [];
        useStore.getState().updateList(listId, { sort: 'custom', order: [...kept, ...seq], ...look });
      } else if (Object.keys(look).length) useStore.getState().updateList(listId, look);
      // In a binder made equal to the file the stand-ins are the ones of the file; otherwise they join the others.
      useStore.getState().upsertCards(resolved.map((r) => r.temp).filter((c): c is NonNullable<typeof c> => !!c));
      const kept = binderMode === 'replace' ? {} : (useStore.getState().lists.find((x) => x.id === listId)?.temps ?? {});
      if (Object.keys(temps).length || binderMode === 'replace') useStore.getState().updateList(listId, { temps: { ...kept, ...temps } });
      const standIns = Object.keys(temps).length;
      alert(
        'Importação concluída',
        `${count(found.length, 'carta', 'cartas')} no fichário${standIns ? `, ${count(standIns, 'bolso com carta temporária', 'bolsos com carta temporária')}` : ''}${marked ? `, ${marked === 1 ? '1 marcada' : `${marked} marcadas`} na coleção` : ''}${notFound.length ? `. ${notFound.length === 1 ? '1 não encontrada ficou' : `${notFound.length} não encontradas ficaram`} como bolso vago` : ''}${noCard ? `. ${noCard === 1 ? '1 sem resposta da internet ficou' : `${noCard} sem resposta da internet ficaram`} como bolso vago` : ''}.`,
        [{ text: 'Abrir fichário', onPress: () => navigation.replace('Binder', { listId }) }],
      );
      return;
    }
    for (const r of found) {
      const id = r.card!.id;
      const l = (r.line.lang && (LANGS as string[]).includes(r.line.lang) ? r.line.lang : lang) as Lang;
      if (target === 'have') s.addOwned(id, l, r.line.qty);
      else if (target === 'trade') s.addTrade(id, l, r.line.qty);
      else if (target === 'want') s.addWant(id, r.line.qty);
      // Read again: the same card may be in more than one line.
      else if (target === 'coming') s.setComing(id, (useStore.getState().states[id]?.coming ?? 0) + r.line.qty);
    }
    alert('Importação concluída', `${found.length === 1 ? '1 carta adicionada' : `${found.length} cartas diferentes adicionadas`} ${ADD[target]?.done ?? ''}.`, [{ text: 'OK', onPress: () => navigation.goBack() }]);
  };

  const notFound = resolved?.filter((r) => !r.card && !r.line.blank && !r.noAnswer && !r.mismatch) ?? [];
  // Lines whose name is not the one of the card with their code, by their place in the list.
  const mismatched = resolved?.flatMap((r, index) => (r.mismatch ? [{ r, index, ...r.mismatch }] : [])) ?? [];
  // Lines the card database did not answer for: they may exist, so they are not "not found".
  const noAnswer = resolved?.filter(unanswered) ?? [];
  const noCard = noAnswer.filter((r) => !r.card).length;
  const approx = resolved?.filter((r) => r.card && r.approximate) ?? [];
  const foundRows = resolved?.filter((r) => r.card) ?? [];
  const foundCount = foundRows.length;
  const shownRows = showAll ? foundRows : foundRows.slice(0, PREVIEW);
  // What the list changes in the deck it goes into, said before it is applied.
  const deckChange = editDeck && resolved ? deckImportSummary(editDeck.cards, foundRows.map((r) => ({ cardId: r.card!.id, qty: r.line.qty })), deckMode) : undefined;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: 60, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
          <View style={{ flex: 1 }}>
            <Title>Importar lista</Title>
            <Muted>TCG Live, Liga Pokémon, Limitless ou CSV.</Muted>
          </View>
        </View>

        <Card_>
          <H2>Para onde vai</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip icon={MARKS.have} label={TERMS.have} color="green" active={target === 'have'} onPress={() => setTarget('have')} />
            <Chip icon={MARKS.want} label={TERMS.want} color="blue" active={target === 'want'} onPress={() => setTarget('want')} />
            <Chip icon={MARKS.coming} label={TERMS.coming} color="green" active={target === 'coming'} onPress={() => setTarget('coming')} />
            <Chip icon={MARKS.trade} label="Troca" color="orange" active={target === 'trade'} onPress={() => setTarget('trade')} />
            {fromDeck ? <Chip label={`Deck ${fromDeck.name}`} color="yellow" active={target === `deck:${fromDeck.id}`} onPress={() => setTarget(`deck:${fromDeck.id}`)} /> : null}
            <Chip label="Novo deck" color="yellow" active={target === 'deck'} onPress={() => setTarget('deck')} />
            {lists.map((l) => (
              <Chip key={l.id} label={l.name} dot={l.color} active={target === `list:${l.id}`} onPress={() => setTarget(`list:${l.id}`)} />
            ))}
            {missingBinder ? <Chip label={`Novo fichário ${missingBinder}`} dot={parsed.meta.color ?? '#3B5BDB'} active={target === NEW_BINDER} onPress={() => setTarget(NEW_BINDER)} /> : null}
          </View>
          {target === 'deck' ? (
            <TextInput
              placeholder="Nome do deck"
              placeholderTextColor={p.muted}
              value={deckName}
              onChangeText={setDeckName}
              style={{ minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.bg, color: p.text, paddingHorizontal: 14, fontSize: 15 }}
            />
          ) : null}
          {renamed && fromList ? (
            <Muted>O arquivo chama o fichário de "{metaBinder}": o fichário "{fromList.name}" fica igual ao arquivo e passa a ter esse nome.</Muted>
          ) : null}
          {deckRenamed && fromDeck ? <Muted>O arquivo chama o deck de "{metaDeck}": o deck "{fromDeck.name}" fica igual ao arquivo e passa a ter esse nome.</Muted> : null}
          {missingBinder ? <Muted>O arquivo é do fichário "{missingBinder}", que ainda não existe: ele é criado ao importar.</Muted> : null}
          {brings ? <Muted>O arquivo traz também: {brings}.</Muted> : null}
          {sameDeck ? (
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label="Atualizar o existente" active={!newDeck} onPress={() => setNewDeck(false)} />
                <Chip label="Criar outro" active={newDeck} onPress={() => setNewDeck(true)} />
              </View>
              <Muted style={{ fontSize: 12 }}>
                {newDeck ? `Cria um segundo deck chamado "${sameDeck.name}".` : `O deck "${sameDeck.name}" já existe: a lista entra nele. Capa e cores continuam.`}
              </Muted>
            </View>
          ) : null}
          {editDeck && isReady(editDeck) ? (
            <Muted style={{ fontSize: 12, color: p.warnText }}>{`O deck "${editDeck.name}" está Pronto e a lista dele está travada. Volte o deck para Em teste antes de importar${fromDeck ? '' : ', ou escolha "Criar outro"'}.`}</Muted>
          ) : null}
          {editDeck ? (
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label="Substituir tudo" active={deckMode === 'replace'} onPress={() => setDeckMode('replace')} />
                <Chip label="Só adicionar novas" active={deckMode === 'new'} onPress={() => setDeckMode('new')} />
                <Chip label="Somar cópias" active={deckMode === 'add'} onPress={() => setDeckMode('add')} />
              </View>
              <Muted style={{ fontSize: 12 }}>
                {deckMode === 'replace'
                  ? 'O deck fica igual à lista: o que não estiver nela sai do deck, mas continua na coleção.'
                  : deckMode === 'new'
                    ? 'Entram só as cartas que o deck ainda não tem. As que já estão nele continuam com a mesma quantidade.'
                    : 'Todas as cópias da lista entram: carta que já está no deck ganha as cópias da lista por cima das que tem.'}
              </Muted>
            </View>
          ) : null}
          {target.startsWith('list:') ? (
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label="Substituir pelo arquivo" active={binderMode === 'replace'} onPress={() => setBinderMode('replace')} />
                <Chip label="Acrescentar no fim" active={binderMode === 'append'} onPress={() => setBinderMode('append')} />
                <Chip label="Só adicionar" active={binderMode === 'loose'} onPress={() => setBinderMode('loose')} />
              </View>
              <Muted style={{ fontSize: 12 }}>
                {binderMode === 'replace'
                  ? 'O fichário fica igual ao arquivo: mesmas páginas e ordem. O que não estiver no arquivo sai do fichário, mas continua na coleção.'
                  : binderMode === 'append'
                    ? 'As cartas do arquivo entram depois das que já estão no fichário, na ordem da lista.'
                    : 'As cartas entram no fichário e a ordem continua a que o fichário já usa.'}{' '}
                Linhas "(vago)" viram bolso vazio e linhas com [x] entram na coleção sem duplicar. "(por enquanto: Nome COD 12)" depois da carta põe uma temporária no bolso dela. "(reverse)", "(foil)" ou "(selo: 1st Edition)" depois da carta escolhe essa versão dela.
              </Muted>
            </View>
          ) : null}
          {target === 'have' || target === 'trade' || ((target.startsWith('list:') || toDeck) && haveCount > 0) ? (
            <View style={{ gap: 8 }}>
              <Muted>Idioma das cópias</Muted>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {LANGS.map((l) => (
                  <Chip key={l} label={l} active={lang === l} onPress={() => setLang(l)} />
                ))}
              </View>
            </View>
          ) : null}
        </Card_>

        <Card_>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button small variant="secondary" icon="copy" label="Colar" onPress={paste} style={{ flex: 1 }} />
            <Button small variant="secondary" icon="file" label="Arquivo" onPress={openFile} style={{ flex: 1 }} />
            <Button small variant="ghost" label="Exemplo" onPress={() => setText(EXAMPLE)} />
          </View>
          <TextInput
            multiline
            value={text}
            onChangeText={(t) => {
              setText(t);
              setResolved(null);
            }}
            placeholder={'Cole a lista aqui, uma carta por linha.\nEx.: 4 Inkay DLR 68'}
            placeholderTextColor={p.muted}
            textAlignVertical="top"
            autoCorrect={false}
            autoCapitalize="none"
            style={{ minHeight: 160, maxHeight: 320, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.bg, color: p.text, padding: 12, fontSize: 14, fontFamily: 'monospace' }}
          />
          <Muted>
            {cardLines.length === 1 ? '1 linha reconhecida' : `${cardLines.length} linhas reconhecidas`} · {count(totalQty, 'carta', 'cartas')}
            {haveCount ? ` · ${haveCount} na coleção` : ''}
            {blankCount ? ` · ${count(blankCount, 'bolso vago', 'bolsos vagos')}` : ''}
            {parsed.skipped.length ? ` · ${count(parsed.skipped.length, 'ignorada', 'ignoradas')}` : ''}
          </Muted>
          <Button
            label={progress ? `Procurando ${progress[0]} de ${progress[1]}…` : 'Procurar cartas'}
            icon="search"
            loading={!!progress}
            disabled={!cardLines.length}
            onPress={() => run()}
          />
        </Card_>

        {resolved ? (
          <Card_>
            <H2>
              {foundCount} de {resolved.filter((r) => !r.line.blank).length} encontradas
            </H2>
            {notFound.length ? (
              <View style={{ backgroundColor: p.warnBg, borderRadius: 12, padding: 10, gap: 4 }}>
                <Text style={{ color: p.warnText, fontWeight: '700', fontSize: 13 }}>Não encontrei:</Text>
                {notFound.map((r, i) => (
                  <Text key={i} style={{ color: p.warnText, fontSize: 13 }}>
                    {r.line.raw.trim()}
                  </Text>
                ))}
              </View>
            ) : null}
            {noAnswer.length || covers.noAnswer ? (
              <View style={{ backgroundColor: p.warnBg, borderRadius: 12, padding: 10, gap: 6 }}>
                <Text style={{ color: p.warnText, fontWeight: '700', fontSize: 13 }}>A internet falhou ao procurar{noAnswer.length ? ':' : ' a carta da capa.'}</Text>
                {noAnswer.slice(0, PREVIEW).map((r, i) => (
                  <Text key={i} style={{ color: p.warnText, fontSize: 13 }}>
                    {r.line.raw.trim()}
                  </Text>
                ))}
                {noAnswer.length > PREVIEW ? <Text style={{ color: p.warnText, fontSize: 13 }}>e mais {noAnswer.length - PREVIEW}</Text> : null}
                <Text style={{ color: p.warnText, fontSize: 12 }}>Essas cartas podem existir. Tente de novo antes de importar.</Text>
                <Button small variant="secondary" icon="search" label="Tentar de novo" loading={!!progress} onPress={() => run(resolved)} />
              </View>
            ) : null}
            {mismatched.length ? (
              <View style={{ backgroundColor: p.warnBg, borderRadius: 12, padding: 10, gap: 10 }}>
                <Text style={{ color: p.warnText, fontWeight: '700', fontSize: 13 }}>O nome não bate com o código. Qual carta entra?</Text>
                {mismatched.map(({ r, index, byCode, byName }) => (
                  <View key={index} style={{ gap: 6 }}>
                    <Text style={{ color: p.warnText, fontSize: 13 }}>{r.line.raw.trim()}</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {[byCode, ...(byName ? [byName] : [])].map((c) => (
                        <Chip key={c.card.id} label={`${c.card.name} ${cardCode(c.card)}`} active={r.card?.id === c.card.id} onPress={() => pick(index, c)} />
                      ))}
                      <Chip label="Deixar de fora" active={!r.card} onPress={() => pick(index, null)} />
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
            {!covers.noAnswer && (covers.cover === null || covers.cover2 === null) ? <Muted>Não encontrei a carta da capa; a capa fica como está.</Muted> : null}
            {approx.length ? (
              <Muted>
                {approx.length === 1 ? '1 carta foi achada' : `${approx.length} cartas foram achadas`} só pelo nome (marcada com ≈). Confira a versão.
              </Muted>
            ) : null}
            {shownRows.map((r, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <CardImage card={r.card!} style={{ width: 30, borderRadius: 4 }} />
                  <Body style={{ flex: 1 }} numberOfLines={1}>
                    {r.line.qty}x {r.card!.name}
                    {printLabel(r.card!) ? ` · ${printLabel(r.card!)}` : ''}
                    {r.temp ? ` · por enquanto ${r.temp.name}` : r.tempNoAnswer ? ' · temporária sem resposta' : r.line.temp ? ' · temporária não encontrada' : ''}
                  </Body>
                  <Muted>
                    {r.approximate ? '≈ ' : ''}
                    {cardCode(r.card!)}
                  </Muted>
                </View>
              ))}
            {editDeck && deckChange ? (
              <Muted>
                {deckMode === 'replace'
                  ? `O deck fica com ${count(deckChange.total, 'carta', 'cartas')}${deckChange.removedCards ? `; ${count(deckChange.removedCards, 'carta de hoje sai', 'cartas de hoje saem')} dele` : ''}.`
                  : deckMode === 'new'
                    ? `${deckChange.newCards ? `${count(deckChange.newCopies, 'carta nova entra', 'cartas novas entram')}` : 'Nenhuma carta nova'}${deckChange.knownCards ? `; ${count(deckChange.knownCards, 'carta da lista já está no deck e não muda', 'cartas da lista já estão no deck e não mudam')}` : ''}. O deck fica com ${count(deckChange.total, 'carta', 'cartas')}.`
                    : `${count(deckChange.newCopies + deckChange.knownCopies, 'cópia entra', 'cópias entram')}. O deck fica com ${count(deckChange.total, 'carta', 'cartas')}.`}
              </Muted>
            ) : null}
            {foundRows.length > shownRows.length ? (
              <Button small variant="ghost" label={`Ver todas as ${foundRows.length} cartas`} onPress={() => setShowAll(true)} />
            ) : null}
            <Button label={toDeck ? (editDeck ? (deckMode === 'replace' ? 'Atualizar o deck' : 'Adicionar ao deck') : 'Criar deck') : target === NEW_BINDER ? 'Criar o fichário' : target.startsWith('list:') ? (binderMode === 'replace' ? 'Atualizar o fichário' : 'Adicionar ao fichário') : (ADD[target] ?? ADD.have).label} icon="check" disabled={!foundCount} onPress={apply} />
          </Card_>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Icon name="info" size={16} color={p.muted} />
          <Muted style={{ flex: 1 }}>Use nomes em inglês e o código da coleção para acertar a versão exata da carta.</Muted>
        </View>
      </ScrollView>
    </Screen>
  );
}
