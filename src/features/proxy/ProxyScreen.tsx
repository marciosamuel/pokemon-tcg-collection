import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PRINT_LANGS } from '../../data/tcgdex';
import { CardPicker } from '../cards/CardPicker';
import { alert, menu, toast } from '../../ui/Dialog';
import { Button, CardImage, Card_, Chip, Empty, H2, IconButton, Muted, Screen, Title } from '../../ui/ui';
import type { StackProps } from '../../navigation';
import { useStore } from '../../store';
import { HEADING, usePalette } from '../../ui/theme';
import type { Card } from '../../types';
import { cardCode } from '../../lib/format';
import { CARD_H, CARD_W, DEFAULT_GAP_MM, GRAY_FILTER, PAGE_H, PAGE_W, PER_PAGE, shareProxyPdf, sheetGeometry } from './proxy';

type Row = { card: Card; qty: number };

const GAPS = [
  { mm: 0, label: 'Sem espaço' },
  { mm: 1, label: '1 mm' },
  { mm: 2, label: '2 mm' },
];

/** Preview of the proxy sheets: what is on screen is what goes to the PDF. */
export function ProxyScreen({ route, navigation }: StackProps<'Proxy'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const lang = settings.proxyLang ?? 'EN';
  const gray = settings.proxyGray ?? false;
  // Only the spaces on offer count: an older choice (4 mm) falls back to the default.
  const gap = GAPS.some((g) => g.mm === settings.proxyGapMm) ? settings.proxyGapMm! : DEFAULT_GAP_MM;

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
      { text: 'Remover esta cópia', icon: 'minus', onPress: () => setQty(row, r.qty - 1) },
      { text: 'Trocar a arte', icon: 'image', onPress: () => setArtRow(row) },
      ...(r.qty > 1 ? [{ text: `Remover as ${r.qty} cópias`, icon: 'trash' as const, style: 'destructive' as const, onPress: () => setQty(row, 0) }] : []),
    ], `${cardCode(r.card)} · ${r.qty} ${r.qty === 1 ? 'cópia' : 'cópias'} na folha`);
  };

  const exportPdf = async () => {
    setProgress([0, rows.length]);
    try {
      await shareProxyPdf(rows, route.params.title, { lang, gray, gapMm: gap }, (d, t) => setProgress([d, t]));
    } catch (e) {
      alert('Não foi possível gerar o PDF', (e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  // The paper on screen keeps the proportions of an A4 sheet, in millimetres.
  const paperW = width - 40;
  const mm = paperW / PAGE_W;
  // The same places as in the PDF, each one set by its position: a row that wraps on its own
  // loses a column to a pixel of border or of rounding.
  const sheet = useMemo(() => sheetGeometry(gap), [gap]);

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
          <Muted style={{ fontSize: 12 }}>{gray ? 'Sem cor, com fundo mais claro e texto mais escuro, para gastar menos tinta e a carta continuar fácil de ler.' : 'As cartas saem como na imagem.'}</Muted>
          <H2>Espaço entre as cartas</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {GAPS.map((g) => (
              <Chip key={g.mm} label={g.label} active={gap === g.mm} onPress={() => setSettings({ proxyGapMm: g.mm })} />
            ))}
          </View>
          <Muted style={{ fontSize: 12 }}>
            3 colunas de cartas em tamanho real (63 x 88 mm). Imprima em 100% (tamanho real), sem ajustar à página, e confira pela régua de 50 mm no pé da folha.
          </Muted>
        </Card_>

        {!rows.length ? (
          <Empty icon="printer" title="Nenhuma carta na folha" text="Adicione as cartas que quer imprimir.">
            <Button small label="Adicionar carta" icon="plus" onPress={() => setAdding(true)} />
          </Empty>
        ) : (
          <>
            <Muted>Toque numa carta para remover, repetir ou trocar a arte.</Muted>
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
                    overflow: 'hidden',
                  }}
                >
                  {sheet.marks.map((m, i) => (
                    <View key={`m${i}`} style={{ position: 'absolute', left: m.x * mm, top: m.y * mm, width: Math.max(1, m.w * mm), height: Math.max(1, m.h * mm), backgroundColor: '#000' }} />
                  ))}
                  <View style={{ position: 'absolute', left: sheet.ruler.x * mm, top: sheet.ruler.y * mm, width: sheet.ruler.w * mm, height: sheet.ruler.h * mm, borderWidth: 1, borderTopWidth: 0, borderColor: '#666' }} />
                  {cells.map((c, i) => (
                    <Pressable
                      accessibilityRole="button"
                      key={i}
                      onPress={() => onCell(c.row)}
                      accessibilityLabel={`${c.card.name} na folha`}
                      style={{ position: 'absolute', left: sheet.cards[i].x * mm, top: sheet.cards[i].y * mm, width: CARD_W * mm, height: CARD_H * mm, borderWidth: 0.5, borderColor: '#999', ...(gray ? { filter: GRAY_FILTER } : null) }}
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

      <CardPicker visible={adding} lang={lang} hint="Toque para adicionar uma cópia na folha." onPick={add} onClose={() => setAdding(false)} />
      <CardPicker visible={artRow !== null} artOf={artRow !== null ? rows[artRow]?.card : undefined} lang={lang} hint={artRow !== null && rows[artRow] ? `Outras versões de ${rows[artRow].card.name}. Toque na que quer imprimir.` : undefined} onPick={swapArt} onClose={() => setArtRow(null)} />
    </Screen>
  );
}
