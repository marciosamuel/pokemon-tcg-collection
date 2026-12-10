import * as Clipboard from 'expo-clipboard';
import { File } from 'expo-file-system';
import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../components/Icon';
import { Body, Button, CardImage, Card_, Chip, H2, IconButton, Muted, Screen, Title } from '../components/ui';
import type { StackProps } from '../navigation';
import { useStore } from '../store';
import { usePalette } from '../theme';
import { LANGS, type Lang } from '../types';
import { cardCode } from '../utils/format';
import { parseList } from '../utils/parseList';
import { resolveAll, type Resolved } from '../utils/resolve';

const EXAMPLE = `Pokémon: 7
4 Inkay DLR 68
3 Mega Malamar ex DLR 69

Trainer: 4
4 Ultra Ball MEG 131`;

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

  const parsed = useMemo(() => parseList(text), [text]);
  const totalQty = parsed.lines.reduce((a, l) => a + l.qty, 0);

  const paste = async () => setText(await Clipboard.getStringAsync());
  const openFile = async () => {
    try {
      const res = await File.pickFileAsync({ mimeTypes: ['text/*', 'text/csv', 'text/plain', '*/*'] });
      if (!res.canceled && res.result) setText(await res.result.text());
    } catch (e) {
      Alert.alert('Não deu para abrir o arquivo', (e as Error).message);
    }
  };

  const run = async () => {
    setResolved(null);
    setProgress([0, parsed.lines.length]);
    const out = await resolveAll(parsed.lines, (d, t) => setProgress([d, t]));
    useStore.getState().upsertCards(out.map((r) => r.card).filter((c): c is NonNullable<typeof c> => !!c));
    setResolved(out);
    setProgress(null);
  };

  const apply = () => {
    if (!resolved) return;
    const s = useStore.getState();
    const found = resolved.filter((r) => r.card);
    if (target === 'deck') {
      const agg = new Map<string, number>();
      for (const r of found) agg.set(r.card!.id, (agg.get(r.card!.id) ?? 0) + r.line.qty);
      const id = s.createDeck(deckName.trim() || 'Deck importado', Array.from(agg, ([cardId, qty]) => ({ cardId, qty })));
      navigation.replace('Deck', { deckId: id });
      return;
    }
    for (const r of found) {
      const id = r.card!.id;
      const l = (r.line.lang && (LANGS as string[]).includes(r.line.lang) ? r.line.lang : lang) as Lang;
      if (target === 'have') s.addOwned(id, l, r.line.qty);
      else if (target === 'trade') s.addTrade(id, l, r.line.qty);
      else if (target === 'want') s.addWant(id, r.line.qty);
      else if (target.startsWith('list:')) s.toggleList(id, target.slice(5), true);
    }
    Alert.alert('Importação concluída', `${found.length} cartas diferentes adicionadas.`, [{ text: 'OK', onPress: () => navigation.goBack() }]);
  };

  const notFound = resolved?.filter((r) => !r.card) ?? [];
  const approx = resolved?.filter((r) => r.card && r.approximate) ?? [];
  const foundCount = (resolved?.length ?? 0) - notFound.length;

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
            <Chip label="Tenho" color="green" active={target === 'have'} onPress={() => setTarget('have')} />
            <Chip label="Quero" color="blue" active={target === 'want'} onPress={() => setTarget('want')} />
            <Chip label="Troca" color="orange" active={target === 'trade'} onPress={() => setTarget('trade')} />
            <Chip label="Novo deck" color="yellow" active={target === 'deck'} onPress={() => setTarget('deck')} />
            {lists.map((l) => (
              <Chip key={l.id} label={l.name} dot={l.color} active={target === `list:${l.id}`} onPress={() => setTarget(`list:${l.id}`)} />
            ))}
          </View>
          {target === 'deck' ? (
            <TextInput
              placeholder="Nome do deck"
              placeholderTextColor={p.muted}
              value={deckName}
              onChangeText={setDeckName}
              style={{ height: 46, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.bg, color: p.text, paddingHorizontal: 14, fontSize: 15 }}
            />
          ) : null}
          {target === 'have' || target === 'trade' ? (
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
            <Button small variant="secondary" icon="file" label="Abrir arquivo" onPress={openFile} style={{ flex: 1 }} />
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
            {parsed.lines.length} linhas reconhecidas · {totalQty} cartas
            {parsed.skipped.length ? ` · ${parsed.skipped.length} ignoradas` : ''}
          </Muted>
          <Button
            label={progress ? `Procurando ${progress[0]} de ${progress[1]}…` : 'Procurar cartas'}
            icon="search"
            loading={!!progress}
            disabled={!parsed.lines.length}
            onPress={run}
          />
        </Card_>

        {resolved ? (
          <Card_>
            <H2>
              {foundCount} de {resolved.length} encontradas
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
            {approx.length ? (
              <Muted>
                {approx.length === 1 ? '1 carta foi achada' : `${approx.length} cartas foram achadas`} só pelo nome (marcada com ≈). Confira a versão.
              </Muted>
            ) : null}
            {resolved
              .filter((r) => r.card)
              .map((r, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <CardImage card={r.card!} style={{ width: 30, borderRadius: 4 }} />
                  <Body style={{ flex: 1 }} numberOfLines={1}>
                    {r.line.qty}x {r.card!.name}
                  </Body>
                  <Muted>
                    {r.approximate ? '≈ ' : ''}
                    {cardCode(r.card!)}
                  </Muted>
                </View>
              ))}
            <Button label={target === 'deck' ? 'Criar deck' : 'Adicionar à coleção'} icon="check" disabled={!foundCount} onPress={apply} />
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
