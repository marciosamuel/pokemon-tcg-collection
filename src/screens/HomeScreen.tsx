import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuotes } from '../api/quotes';
import { deckCoverCards } from '../utils/deckCover';
import { CoverTile, DeckArt, DEFAULT_COVER } from '../components/Cover';
import { ColorGradient, SurfaceGradient } from '../components/Gradient';
import { Icon, type IconName } from '../components/Icon';
import { Logo } from '../components/Logo';
import { alert, toast } from '../components/Dialog';
import { binderMenu, deckMenu } from '../components/quickMenu';
import { Body, Button, Chip, Empty, H2, IconButton, Muted, ProgressBar, Screen, Title } from '../components/ui';
import { binderLabel, useDeckUsage, useGridWidth, useListProgress, useOwnedIndex, useSetProgress, useSets } from '../hooks';
import { useLocalSetNames } from '../local';
import { offerItems, useStore } from '../store';
import { chip, HEADING, usePalette } from '../theme';
import type { Deck, UserList, ViewKey } from '../types';
import { isReady, sortDecks } from '../utils/deckState';
import { count, fmtBRL, stamp } from '../utils/format';
import { strayCards, strayIds } from '../utils/recover';
import { checkForUpdate, downloadAndInstall, type ReleaseInfo } from '../utils/updater';

/** A binder as its cover; `width` fits it to a grid. */
export function BinderTile({ list, width }: { list: UserList; width?: number }) {
  const nav = useNavigation();
  const cover = useStore((s) => (list.coverCardId ? s.cards[list.coverCardId] : undefined));
  const [owned, total] = useListProgress(list);
  const kind = list.kind === 'master' ? 'Master set' : `${owned} de ${total}`;
  return (
    <CoverTile
      color={list.color || DEFAULT_COVER}
      card={cover}
      sleeve={list.sleeve?.color}
      title={list.name}
      meta={`${list.kind === 'master' && total ? `${owned} de ${total}` : kind} · ${list.binder?.name || binderLabel(list)}`}
      progress={total ? owned / total : 0}
      onPress={() => nav.navigate('Binder', { listId: list.id })}
      onLongPress={() => binderMenu(list, nav)}
      style={width ? { width } : undefined}
    />
  );
}

export function DeckRow({ deck }: { deck: Deck }) {
  const p = usePalette();
  const nav = useNavigation();
  const use = useDeckUsage().get(deck.id);
  const known = useStore((s) => s.cards);
  const [cover, second] = deckCoverCards(deck, known);
  const total = deck.cards.reduce((a, c) => a + c.qty, 0);
  // Copies held by ready decks do not count here.
  const have = deck.cards.reduce((a, c) => a + Math.min(c.qty, use?.get(c.cardId)?.avail ?? 0), 0);
  const missing = total - have;
  const ready = isReady(deck);
  const size = chip('orange', p);
  const status = chip(missing ? 'blue' : 'green', p);
  return (
    <Pressable
      onPress={() => nav.navigate('Deck', { deckId: deck.id })}
      onLongPress={() => deckMenu(deck, nav)}
      delayLongPress={350}
      accessibilityLabel={deck.name}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        backgroundColor: p.surface, opacity: pressed ? 0.8 : 1, overflow: 'hidden',
        borderWidth: 1,
        borderColor: p.border,
        borderRadius: 20,
        padding: 10,
      })}
    >
      <SurfaceGradient />
      <View style={{ width: 84, height: 72, borderRadius: 14, backgroundColor: deck.color || DEFAULT_COVER, alignItems: 'center', justifyContent: 'center' }}>
        <DeckArt card={cover} second={second} pokemon={deck.coverStyle === 'pokemon'} width={34} sleeve={deck.sleeve?.color} deckbox={deck.deckbox?.color} />
      </View>
      <View style={{ flex: 1, gap: 5 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {deck.favorite ? (
            <View accessibilityLabel="Deck favorito">
              <Icon name="star" size={14} color={p.dark ? '#FFD23F' : '#9A6B00'} />
            </View>
          ) : null}
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: HEADING, fontSize: 16, color: p.text }}>
            {deck.name}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: ready ? p.primary : p.surface2 }}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: ready ? p.onPrimary : p.muted }}>{ready ? 'Pronto' : 'Em teste'}</Text>
          </View>
          {total !== 60 ? (
            <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: size.bg }}>
              <Text style={{ fontSize: 11, fontWeight: '600', color: size.fg }}>{`${total} de 60 cartas`}</Text>
            </View>
          ) : null}
          {total ? (
            <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: status.bg }}>
              <Text style={{ fontSize: 11, fontWeight: '600', color: status.fg }}>
                {missing ? (missing === 1 ? 'Falta 1' : `Faltam ${missing}`) : total === 60 ? '✓ Completo' : 'Tenho todas'}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <Icon name="chevron" size={18} color={p.muted} />
    </Pressable>
  );
}

/** A deck as a tile of a grid: its cover on top, the name and what is missing under it. */
export function DeckTile({ deck, width }: { deck: Deck; width: number }) {
  const p = usePalette();
  const nav = useNavigation();
  const use = useDeckUsage().get(deck.id);
  const known = useStore((s) => s.cards);
  const [cover, second] = deckCoverCards(deck, known);
  const total = deck.cards.reduce((a, c) => a + c.qty, 0);
  const have = deck.cards.reduce((a, c) => a + Math.min(c.qty, use?.get(c.cardId)?.avail ?? 0), 0);
  const missing = total - have;
  const ready = isReady(deck);
  const status = chip(missing ? 'blue' : 'green', p);
  return (
    <Pressable
      onPress={() => nav.navigate('Deck', { deckId: deck.id })}
      onLongPress={() => deckMenu(deck, nav)}
      delayLongPress={350}
      accessibilityLabel={deck.name}
      style={({ pressed }) => ({ width, backgroundColor: p.surface, opacity: pressed ? 0.8 : 1, overflow: 'hidden', borderWidth: 1, borderColor: p.border, borderRadius: 20 })}
    >
      <View style={{ height: 104, backgroundColor: deck.color || DEFAULT_COVER, alignItems: 'center', justifyContent: 'center' }}>
        <DeckArt card={cover} second={second} pokemon={deck.coverStyle === 'pokemon'} width={46} sleeve={deck.sleeve?.color} deckbox={deck.deckbox?.color} />
      </View>
      <View style={{ padding: 10, gap: 6 }}>
        <Text numberOfLines={2} style={{ fontFamily: HEADING, fontSize: 14, color: p.text, minHeight: 36 }}>
          {deck.favorite ? <Text accessibilityLabel="Deck favorito" style={{ color: p.dark ? '#FFD23F' : '#9A6B00' }}>★ </Text> : null}
          {deck.name}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: ready ? p.primary : p.surface2 }}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: ready ? p.onPrimary : p.muted }}>{ready ? 'Pronto' : 'Em teste'}</Text>
          </View>
          {total !== 60 ? <Text style={{ fontSize: 11, fontWeight: '600', color: chip('orange', p).fg }}>{`${total} de 60`}</Text> : null}
          {total ? (
            <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: status.bg }}>
              <Text style={{ fontSize: 11, fontWeight: '600', color: status.fg }}>{missing ? (missing === 1 ? 'Falta 1' : `Faltam ${missing}`) : total === 60 ? '✓ Completo' : 'Tenho todas'}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** Half-width action tile. */
function Shortcut({ icon, label, hint, onPress }: { icon: IconName; label: string; hint?: string; onPress: () => void }) {
  const p = usePalette();
  const width = useGridWidth(2, 20, 10);
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={({ pressed }) => ({ width, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: p.surface, opacity: pressed ? 0.8 : 1, overflow: 'hidden', borderWidth: 1, borderColor: p.border, borderRadius: 16, padding: 12 })}
    >
      <SurfaceGradient />
      <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={p.link} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: p.text, fontWeight: '700', fontSize: 13 }}>
          {label}
        </Text>
        {hint ? <Muted style={{ fontSize: 11 }}>{hint}</Muted> : null}
      </View>
    </Pressable>
  );
}

/** One step of the first-run guide. */
function Step({ n, icon, title, text, onPress }: { n: number; icon: IconName; title: string; text: string; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityLabel={title} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={20} color={p.onAccent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: p.text, fontWeight: '700', fontSize: 14 }}>
          {n}. {title}
        </Text>
        <Muted style={{ fontSize: 12 }}>{text}</Muted>
      </View>
      <Icon name="chevron" size={18} color={p.muted} />
    </Pressable>
  );
}

/** What the collection is worth in reais, by the prices the person kept from Liga Pokémon. */
function CollectionValue() {
  const p = usePalette();
  const nav = useNavigation();
  const idx = useOwnedIndex();
  const cards = useStore((s) => s.cards);
  const liga = useQuotes((s) => s.liga);
  const mine = useMemo(() => Array.from(idx.keys()).map((id) => cards[id]).filter((c) => !!c && (idx.get(c.id)?.qty ?? 0) > 0), [idx, cards]);
  const priced = mine.filter((c) => liga[c.id]);
  if (!mine.length) return null;
  const total = priced.reduce((a, c) => a + liga[c.id].brl * (idx.get(c.id)?.qty ?? 0), 0);
  // The newest quote among the cards counted tells how fresh the total is.
  const latest = Math.max(0, ...priced.map((c) => liga[c.id].at));
  return (
    <View style={{ backgroundColor: p.surface, overflow: 'hidden', borderWidth: 1, borderColor: p.border, borderRadius: 18, padding: 14, gap: 6 }}>
      <SurfaceGradient />
      <Muted style={{ fontSize: 12 }}>Valor da coleção</Muted>
      {priced.length ? <Text style={{ fontFamily: HEADING, fontSize: 24, color: p.text }}>{`≈ ${fmtBRL(total)}`}</Text> : null}
      <Muted style={{ fontSize: 12 }}>
        {priced.length
          ? `Pelas suas cotações da Liga: ${priced.length} de ${count(mine.length, 'carta cotada', 'cartas cotadas')}. Última atualização: ${stamp(latest)}.`
          : 'O valor das cartas cotadas na Liga Pokémon aparece aqui.'}
      </Muted>
      {priced.length < mine.length ? (
        <Button
          small
          variant="secondary"
          icon="search"
          label={priced.length ? `Cotar ${count(mine.length - priced.length, 'carta que falta', 'cartas que faltam')}` : `Cotar ${count(mine.length, 'carta', 'cartas')} na Liga`}
          onPress={() => nav.navigate('QuoteAll')}
        />
      ) : null}
    </View>
  );
}

/** After a save was lost: the cards that still have a quote but left the collection, to be marked again. */
function StrayNote() {
  const p = usePalette();
  const nav = useNavigation();
  const on = useStore((s) => s.settings.strayNote);
  const setSettings = useStore((s) => s.setSettings);
  // Read again whenever the collection or the quotes change, so the count goes down as cards return.
  const owned = useStore((s) => s.owned);
  const liga = useQuotes((s) => s.liga);
  const n = useMemo(() => (on ? strayIds().length : 0), [on, owned, liga]);
  const [busy, setBusy] = useState(false);
  if (!on || !n) return null;
  const open = async () => {
    setBusy(true);
    try {
      const cards = await strayCards();
      if (cards.length) nav.navigate('Card', { cardId: cards[0].id, around: cards.map((c) => c.id) });
      else toast('Não consegui abrir essas cartas agora. Confira a internet e tente de novo.', true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ backgroundColor: p.surface, overflow: 'hidden', borderWidth: 1, borderColor: p.accent, borderRadius: 18, padding: 14, gap: 10 }}>
      <SurfaceGradient />
      <H2>Cartas que podem ter sumido</H2>
      <Muted>
        {`${count(n, 'carta tem', 'cartas têm')} cotação ou numeração guardada, mas não ${n === 1 ? 'está' : 'estão'} na coleção. Se alguma é das que não foram gravadas, abra e marque de novo. As cotadas por último vêm primeiro.`}
      </Muted>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Ver as cartas" small style={{ flex: 1 }} loading={busy} onPress={open} />
        <Button label="Dispensar" small variant="secondary" style={{ flex: 1 }} onPress={() => setSettings({ strayNote: false })} />
      </View>
    </View>
  );
}

export function HomeScreen() {
  const p = usePalette();
  const setName = useLocalSetNames();
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const lists = useStore((s) => s.lists);
  const decks = useStore((s) => s.decks);
  const owned = useStore((s) => s.owned);
  const states = useStore((s) => s.states);
  const sets = useSets();
  const setProgress = useSetProgress();
  // Expansions with at least one owned card, the fullest first.
  const topSets = useMemo(
    () =>
      sets
        .filter((s) => setProgress.has(s.id) && (s.cardCount?.total ?? 0) > 0)
        .map((s) => ({ set: s, owned: setProgress.get(s.id) ?? 0, total: s.cardCount?.total ?? 0 }))
        .sort((a, b) => b.owned / b.total - a.owned / a.total)
        .slice(0, 5),
    [sets, setProgress],
  );
  const [update, setUpdate] = useState<ReleaseInfo | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    checkForUpdate().then(setUpdate).catch(() => undefined);
  }, []);

  const stats = useMemo(() => {
    let total = 0;
    let trade = 0;
    for (const o of Object.values(owned)) {
      total += o.qty;
      trade += o.trade;
    }
    let want = 0;
    for (const st of Object.values(states)) want += st.want;
    return { total, trade, want };
  }, [owned, states]);

  const Stat = ({ value, label, color, view }: { value: number; label: string; color: string; view: ViewKey }) => (
    <Pressable
      onPress={() => nav.navigate('Tabs', { screen: 'Collection', params: { view, at: Date.now() } })}
      accessibilityLabel={`${value} ${label}`}
      style={({ pressed }) => ({ flex: 1, backgroundColor: p.surface, opacity: pressed ? 0.8 : 1, overflow: 'hidden', borderWidth: 1, borderColor: p.border, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14 })}
    >
      <SurfaceGradient />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: HEADING, fontSize: 24, color }}>{value}</Text>
        <Icon name="chevron" size={14} color={p.muted} />
      </View>
      <Muted style={{ fontSize: 12 }}>{label}</Muted>
    </Pressable>
  );

  const install = async () => {
    if (!update) return;
    setInstalling(true);
    try {
      await downloadAndInstall(update);
    } catch (e) {
      alert('Não deu para atualizar', (e as Error).message);
    } finally {
      setInstalling(false);
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 40, gap: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Logo size={40} />
            <Title style={{ fontSize: 26 }}>Pokédeck</Title>
          </View>
          <IconButton icon="settings" label="Ajustes" onPress={() => nav.navigate('Settings')} />
        </View>

        {update ? (
          <View style={{ backgroundColor: p.accent, borderRadius: 18, padding: 14, gap: 10, overflow: 'hidden' }}>
            <ColorGradient color={p.accent} />
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Icon name="download" size={20} color={p.onAccent} />
              <Text style={{ flex: 1, color: p.onAccent, fontWeight: '700', fontSize: 15 }}>Versão {update.version} disponível</Text>
            </View>
            {update.notes ? (
              <Text numberOfLines={4} style={{ color: p.onAccent, fontSize: 13 }}>
                {update.notes}
              </Text>
            ) : null}
            <Button label="Baixar e instalar" variant="secondary" loading={installing} onPress={install} />
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Stat value={stats.total} label={stats.total === 1 ? 'carta' : 'cartas'} color={p.dark ? '#FFD23F' : '#B07A00'} view="have" />
          <Stat value={stats.want} label="quero ter" color={p.dark ? '#4C8DFF' : '#2F5BFF'} view="want" />
          <Stat value={stats.trade} label="troca e venda" color={p.dark ? '#FF7A8A' : '#D4283C'} view="trade" />
        </View>
        <CollectionValue />
        <StrayNote />

        {stats.total === 0 ? (
          <View style={{ backgroundColor: p.surface, overflow: 'hidden', borderWidth: 1, borderColor: p.border, borderRadius: 20, padding: 16, gap: 14 }}>
            <SurfaceGradient />
            <View>
              <H2>Comece a sua coleção</H2>
              <Muted>Três jeitos de colocar as cartas aqui.</Muted>
            </View>
            <Step n={1} icon="download" title="Importar um arquivo ou lista" text="Fichários, decks e coleção de uma vez só." onPress={() => nav.navigate('Import', {})} />
            <Step n={2} icon="search" title="Marcar por expansão" text="Abra a expansão, ligue o Marcar rápido e toque nas cartas." onPress={() => nav.navigate('Tabs', { screen: 'Explore' })} />
            <Step n={3} icon="scan" title="Escanear com a câmera" text="Fotografe a carta e ela entra em Tenho." onPress={() => nav.navigate('Tabs', { screen: 'Scan' })} />
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <H2>Fichários</H2>
          <Pressable onPress={() => nav.navigate('Lists')} hitSlop={10}>
            <Body style={{ color: p.link, fontWeight: '600', fontSize: 13 }}>Gerenciar</Body>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 20 }}>
          {lists.map((l) => (
            <BinderTile key={l.id} list={l} />
          ))}
          <Pressable
            onPress={() => nav.navigate('ListEdit', {})}
            style={{
              width: 150,
              height: 206,
              borderRadius: 22,
              borderWidth: 1.5,
              borderStyle: 'dashed',
              borderColor: p.muted,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <Icon name="plus" size={24} color={p.muted} />
            <Muted style={{ fontWeight: '600' }}>Novo fichário</Muted>
          </Pressable>
        </ScrollView>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <H2>Decks</H2>
          <Pressable onPress={() => nav.navigate('Tabs', { screen: 'Decks' })} hitSlop={10}>
            <Body style={{ color: p.link, fontWeight: '600', fontSize: 13 }}>Ver todos</Body>
          </Pressable>
        </View>
        {decks.length ? (
          <View style={{ gap: 10 }}>
            {sortDecks(decks).slice(0, 4).map((d) => (
              <DeckRow key={d.id} deck={d} />
            ))}
          </View>
        ) : (
          <Empty icon="decks" title="Nenhum deck ainda" text="Monte um deck ou importe uma lista do TCG Live.">
            <Button small label="Importar lista" icon="download" onPress={() => nav.navigate('Import', { target: 'deck' })} />
          </Empty>
        )}

        {topSets.length ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <H2>Progresso por expansão</H2>
              <Pressable onPress={() => nav.navigate('Tabs', { screen: 'Explore' })} hitSlop={10}>
                <Body style={{ color: p.link, fontWeight: '600', fontSize: 13 }}>Ver todas</Body>
              </Pressable>
            </View>
            <View style={{ backgroundColor: p.surface, overflow: 'hidden', borderWidth: 1, borderColor: p.border, borderRadius: 18, padding: 14, gap: 14 }}>
              <SurfaceGradient />
              {topSets.map(({ set, owned: have, total }) => (
                <Pressable
                  key={set.id}
                  onPress={() => nav.navigate('Tabs', { screen: 'Explore', params: { setId: set.id, at: Date.now() } })}
                  style={{ gap: 6 }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text numberOfLines={1} style={{ fontFamily: HEADING, fontSize: 14, color: p.text, flex: 1 }}>
                      {setName(set.id, set.name)}
                    </Text>
                    <Muted style={{ fontSize: 12 }}>{total - have ? (total - have === 1 ? 'Falta 1' : `Faltam ${total - have}`) : 'Completa'}</Muted>
                  </View>
                  <ProgressBar value={have} total={total} />
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        <H2>Atalhos</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Shortcut icon="package" label="Abrir booster" hint="Marcar o que saiu" onPress={() => nav.navigate('Openings')} />
          <Shortcut icon="download" label="Importar lista" onPress={() => nav.navigate('Import', {})} />
          <Shortcut
            icon="search"
            label="Pedir cartas"
            hint="WhatsApp"
            onPress={() =>
              nav.navigate('Share', {
                kind: 'want',
                title: 'Cartas que procuro',
                items: Object.entries(states)
                  .filter(([, st]) => st.want > 0)
                  .map(([cardId, st]) => ({ cardId, qty: st.want })),
              })
            }
          />
          <Shortcut icon="share" label="Trocar cartas" hint="WhatsApp" onPress={() => nav.navigate('Share', { kind: 'trade', title: 'Cartas para troca', items: offerItems(owned) })} />
          <Shortcut icon="share" label="Vender cartas" hint="WhatsApp" onPress={() => nav.navigate('Share', { kind: 'sell', title: 'Cartas à venda', items: offerItems(owned) })} />
        </View>
      </ScrollView>
    </Screen>
  );
}
