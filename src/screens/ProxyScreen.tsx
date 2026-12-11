import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cardFromBrief, findByCode, normName, PRINT_LANGS, searchByName } from '../api/tcgdex';
import { alert, menu, toast } from '../components/Dialog';
import { Button, CardImage, Card_, Chip, Empty, H2, IconButton, Input, Muted, Screen, Title } from '../components/ui';
import type { StackProps } from '../navigation';
import { useStore } from '../store';
import { HEADING, usePalette } from '../theme';
import type { Card } from '../types';
import { cardCode } from '../utils/format';
import { CARD_H, CARD_W, PAGE_H, PAGE_W, PER_PAGE, shareProxyPdf } from '../utils/proxy';

type Row = { card: Card; qty: number };

const CODE_QUERY = /^([a-z0-9]{2,7}(?:-[a-z]{2})?)[\s-]+([a-z]{0,4}\d+[a-z]?)$/i;
const GAPS = [
  { mm: 0, label: 'Sem espaço' },
  { mm: 2, label: '2 mm' },
  { mm: 4, label: '4 mm' },
];
const GRAY = 'grayscale(1) contrast(1.2) brightness(1.06)';

/**
 * Bottom sheet that finds cards. With `artOf` it lists every print of that card, to swap the art;
 * without it, it is a free search to add cards to the sheet.
 */
function CardPicker({
  visible,
  artOf,
  lang,
  onPick,
  onClose,
}: {
  visible: boolean;
  artOf?: Card;
  lang?: string;
  onPick: (card: Card) => void;
  onClose: () => void;
}) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Card[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const tileW = Math.floor((width - 40 - 24) / 3);

  useEffect(() => {
    if (visible) return;
    setQuery('');
    setResults([]);
    setError(null);
  }, [visible]);

  const wanted = artOf ? artOf.name : query.trim();
  useEffect(() => {
    if (!visible) return;
    const my = ++seq.current;
    if (wanted.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const t = setTimeout(
      async () => {
        try {
          let cards: Card[] = [];
          const m = artOf ? null : wanted.match(CODE_QUERY);
          if (m) {
            const hit = await findByCode(m[1], m[2]);
            if (hit) cards = [hit];
          }
          if (!cards.length) {
            let briefs = await searchByName(wanted, artOf ? 120 : 60);
            // Other arts are prints with exactly the same name.
            if (artOf) briefs = briefs.filter((b) => normName(b.name) === normName(artOf.name));
            cards = await Promise.all(briefs.map((b) => cardFromBrief(b)));
          }
          if (my !== seq.current) return;
          useStore.getState().upsertCards(cards);
          setResults(cards);
          setError(null);
        } catch (e) {
          if (my !== seq.current) return;
          setError((e as Error).message);
          setResults([]);
        } finally {
          if (my === seq.current) setLoading(false);
        }
      },
      artOf ? 0 : 400,
    );
    return () => clearTimeout(t);
  }, [wanted, artOf, visible]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable accessibilityLabel="Fechar" style={{ flex: 1, backgroundColor: 'rgba(5,8,18,0.62)' }} onPress={onClose} />
      <View style={{ height: '78%', backgroundColor: p.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingBottom: insets.bottom + 12 }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: p.border, marginTop: 10 }} />
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <H2>{artOf ? 'Trocar a arte' : 'Adicionar carta'}</H2>
              <Muted numberOfLines={2}>{artOf ? `Outras versões de ${artOf.name}. Toque na que quer imprimir.` : 'Toque para pôr uma cópia na folha.'}</Muted>
            </View>
            <IconButton icon="close" label="Fechar busca" onPress={onClose} />
          </View>
          {!artOf ? (
            <Input icon="search" placeholder="Nome ou código (ex.: Ultra Ball, MEG 131)" value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" autoFocus />
          ) : null}
        </View>
        <FlatList
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 }}
          data={results}
          numColumns={3}
          columnWrapperStyle={{ gap: 12 }}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          keyExtractor={(c) => c.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            loading ? (
              <ActivityIndicator color={p.link} style={{ marginTop: 24 }} />
            ) : error ? (
              <Empty icon="alert" title="Sem conexão com a base de cartas" text={error} />
            ) : wanted.length >= 2 ? (
              <Empty icon="search" title="Nada encontrado" text="Tente o nome em inglês ou o código da coleção." />
            ) : (
              <Muted style={{ textAlign: 'center', marginTop: 24 }}>Digite o nome da carta em inglês ou o código.</Muted>
            )
          }
          renderItem={({ item }) => {
            const current = artOf?.id === item.id;
            return (
              <Pressable onPress={() => onPick(item)} accessibilityLabel={`${item.name} ${cardCode(item)}`} style={{ width: tileW, gap: 4 }}>
                <CardImage card={item} lang={lang} style={current ? { borderWidth: 3, borderColor: p.accent } : undefined} />
                <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: p.text }}>
                  {item.name}
                </Text>
                <Text numberOfLines={1} style={{ fontSize: 11, color: p.muted }}>
                  {cardCode(item)}
                  {current ? ' · atual' : ''}
                </Text>
              </Pressable>
            );
          }}
        />
      </View>
    </Modal>
  );
}

/** Preview of the proxy sheets: what is on screen is what goes to the PDF. */
export function ProxyScreen({ route, navigation }: StackProps<'Proxy'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const lang = settings.proxyLang ?? 'EN';
  const gray = settings.proxyGray ?? false;
  const gap = settings.proxyGap ?? 2;

  const [rows, setRows] = useState<Row[]>(() => {
    const cards = useStore.getState().cards;
    return route.params.items.map((it) => ({ card: cards[it.cardId], qty: it.qty })).filter((r) => !!r.card && r.qty > 0);
  });
  const [adding, setAdding] = useState(false);
  const [artRow, setArtRow] = useState<number | null>(null);
  const [progress, setProgress] = useState<[number, number] | null>(null);

  // One cell per printed copy, in the order of the list.
  const copies = useMemo(() => rows.flatMap((r, row) => Array.from({ length: r.qty }, () => ({ row, card: r.card }))), [rows]);
  const pages = useMemo(() => {
    const out: (typeof copies)[] = [];
    for (let i = 0; i < copies.length; i += PER_PAGE) out.push(copies.slice(i, i + PER_PAGE));
    return out;
  }, [copies]);

  const setQty = (row: number, qty: number) => setRows((rs) => rs.map((r, i) => (i === row ? { ...r, qty } : r)).filter((r) => r.qty > 0));
  const add = (card: Card) => {
    setRows((rs) => {
      const i = rs.findIndex((r) => r.card.id === card.id);
      return i >= 0 ? rs.map((r, j) => (j === i ? { ...r, qty: r.qty + 1 } : r)) : [...rs, { card, qty: 1 }];
    });
    toast(`${card.name} entrou na folha`);
  };
  const swapArt = (card: Card) => {
    if (artRow === null) return;
    setRows((rs) => {
      const other = rs.findIndex((r, i) => i !== artRow && r.card.id === card.id);
      // The chosen print may already be on the sheet: then the copies join it.
      if (other >= 0) return rs.map((r, i) => (i === other ? { ...r, qty: r.qty + rs[artRow].qty } : r)).filter((_, i) => i !== artRow);
      return rs.map((r, i) => (i === artRow ? { ...r, card } : r));
    });
    setArtRow(null);
  };

  const onCell = (row: number) => {
    const r = rows[row];
    menu(r.card.name, [
      { text: 'Mais uma cópia', icon: 'plus', onPress: () => setQty(row, r.qty + 1) },
      { text: 'Tirar esta cópia', icon: 'minus', onPress: () => setQty(row, r.qty - 1) },
      { text: 'Trocar a arte', icon: 'image', onPress: () => setArtRow(row) },
      ...(r.qty > 1 ? [{ text: `Tirar as ${r.qty} cópias`, icon: 'trash' as const, style: 'destructive' as const, onPress: () => setQty(row, 0) }] : []),
    ], `${cardCode(r.card)} · ${r.qty} ${r.qty === 1 ? 'cópia' : 'cópias'} na folha`);
  };

  const exportPdf = async () => {
    setProgress([0, rows.length]);
    try {
      await shareProxyPdf(rows, route.params.title, { lang, gray, gapMm: gap }, (d, t) => setProgress([d, t]));
    } catch (e) {
      alert('Não deu para gerar o PDF', (e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  // The paper on screen keeps the proportions of an A4 sheet, in millimetres.
  const paperW = width - 40;
  const mm = paperW / PAGE_W;
  const padX = ((PAGE_W - 3 * CARD_W - 2 * gap) / 2) * mm;
  const padY = ((PAGE_H - 3 * CARD_H - 2 * gap) / 2) * mm;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 110, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
          <View style={{ flex: 1 }}>
            <Title>Proxy</Title>
            <Muted numberOfLines={1}>
              {copies.length} {copies.length === 1 ? 'carta' : 'cartas'} · {pages.length} {pages.length === 1 ? 'folha A4' : 'folhas A4'}
            </Muted>
          </View>
        </View>

        <Card_>
          <H2>Idioma das cartas</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PRINT_LANGS.map((l) => (
              <Chip key={l} label={l} active={lang === l} onPress={() => setSettings({ proxyLang: l })} />
            ))}
          </View>
          {lang !== 'EN' ? <Muted style={{ fontSize: 12 }}>Carta sem imagem nesse idioma sai em inglês.</Muted> : null}
          <H2>Impressão</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="Colorido" active={!gray} onPress={() => setSettings({ proxyGray: false })} />
            <Chip label="Preto e branco" active={gray} onPress={() => setSettings({ proxyGray: true })} />
          </View>
          <Muted style={{ fontSize: 12 }}>{gray ? 'Sem cor e com mais contraste, para gastar menos tinta e o texto continuar legível.' : 'As cartas saem como na imagem.'}</Muted>
          <H2>Espaço para cortar</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {GAPS.map((g) => (
              <Chip key={g.mm} label={g.label} active={gap === g.mm} onPress={() => setSettings({ proxyGap: g.mm })} />
            ))}
          </View>
        </Card_>

        {!rows.length ? (
          <Empty icon="printer" title="Nenhuma carta na folha" text="Adicione as cartas que quer imprimir.">
            <Button small label="Adicionar carta" icon="plus" onPress={() => setAdding(true)} />
          </Empty>
        ) : (
          <>
            <Muted>Toque numa carta para tirar, repetir ou trocar a arte.</Muted>
            {pages.map((cells, n) => (
              <View key={n} style={{ gap: 6 }}>
                <Text style={{ fontFamily: HEADING, fontSize: 13, color: p.muted }}>
                  Folha {n + 1} de {pages.length}
                </Text>
                <View
                  style={{
                    width: paperW,
                    height: paperW * (PAGE_H / PAGE_W),
                    backgroundColor: '#FFFFFF',
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: p.border,
                    paddingHorizontal: padX,
                    paddingVertical: padY,
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignContent: 'flex-start',
                    columnGap: gap * mm,
                    rowGap: gap * mm,
                  }}
                >
                  {cells.map((c, i) => (
                    <Pressable
                      key={i}
                      onPress={() => onCell(c.row)}
                      accessibilityLabel={`${c.card.name} na folha`}
                      style={{ width: CARD_W * mm, height: CARD_H * mm, borderWidth: 0.5, borderColor: '#999', ...(gray ? { filter: GRAY } : null) }}
                    >
                      <CardImage card={c.card} lang={lang} style={{ borderRadius: 0, width: '100%', height: '100%', aspectRatio: undefined }} />
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>

      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          flexDirection: 'row',
          gap: 10,
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: insets.bottom + 12,
          backgroundColor: p.bg,
          borderTopWidth: 1,
          borderTopColor: p.border,
        }}
      >
        <Button label="Adicionar" icon="plus" variant="secondary" style={{ flex: 1 }} onPress={() => setAdding(true)} />
        <Button
          label={progress ? `Preparando ${progress[0]} de ${progress[1]}` : 'Gerar PDF'}
          icon="printer"
          style={{ flex: 1.4 }}
          loading={!!progress}
          disabled={!rows.length}
          onPress={exportPdf}
        />
      </View>

      <CardPicker visible={adding} lang={lang} onPick={add} onClose={() => setAdding(false)} />
      <CardPicker visible={artRow !== null} artOf={artRow !== null ? rows[artRow]?.card : undefined} lang={lang} onPick={swapArt} onClose={() => setArtRow(null)} />
    </Screen>
  );
}
