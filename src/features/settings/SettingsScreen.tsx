import * as Linking from 'expo-linking';
import React, { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { alert, toast } from '../../ui/Dialog';
import { Body, Button, Card_, Chip, H2, IconButton, Muted, Screen, Title } from '../../ui/ui';
import { cardLangOf } from '../../data/local';
import type { StackProps } from '../../navigation';
import { DEFAULT_SELL_TEMPLATE, DEFAULT_TRADE_TEMPLATE, DEFAULT_WANT_TEMPLATE, useStore } from '../../store';
import { usePalette } from '../../ui/theme';
import { LANG_NAMES, LANGS, type Lang, type ThemePref } from '../../types';
import { lastSaved } from '../../store/storage';
import { allowNotices } from '../../native/behind';
import { AUTO_MANY } from '../quotes/queue';
import { LOG_SIZE } from '../quotes/quoteLogText';
import { copyQuoteLog } from '../quotes/quoteLog';
import { useRunner } from '../quotes/runner';
import { CloudCard } from '../cloud/CloudCard';
import { exportBackupZip, importBackupZip } from './backup';
import { stamp } from '../../lib/format';
import { strayIds } from '../collection/recover';
import { checkForUpdate, currentVersion, downloadAndInstall, REPO } from '../../lib/updater';

/** Languages the international cards exist in. */
const SCREEN_LANGS: Lang[] = ['PT', 'EN', 'ES', 'FR', 'DE', 'IT'];

export function SettingsScreen({ navigation }: StackProps<'Settings'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const settings = useStore((s) => s.settings);
  const { setSettings } = useStore.getState();
  const [busy, setBusy] = useState<string | null>(null);
  const saved = lastSaved(useStore.persist.getOptions().name ?? '');

  const doExport = async () => {
    setBusy('export');
    try {
      await exportBackupZip();
    } catch (e) {
      alert('Não foi possível exportar', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const doImport = () =>
    alert('Restaurar backup?', 'Isso substitui o que está no app agora: coleção, fichários, decks, cotações, gastos e torneios.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Escolher arquivo',
        onPress: async () => {
          setBusy('import');
          try {
            const msg = await importBackupZip();
            if (msg) alert('Backup restaurado', msg);
          } catch (e) {
            alert('Não foi possível restaurar', (e as Error).message);
          } finally {
            setBusy(null);
          }
        },
      },
    ]);

  const doUpdate = async () => {
    setBusy('update');
    try {
      const info = await checkForUpdate();
      if (!info) {
        alert('Tudo em dia', `Você já está na versão mais recente (${currentVersion()}).`);
        return;
      }
      alert(`Versão ${info.version} disponível`, info.notes || 'Nova versão do Pokédeck.', [
        { text: 'Depois', style: 'cancel' },
        {
          text: 'Baixar e instalar',
          onPress: async () => {
            setBusy('update');
            try {
              await downloadAndInstall(info);
            } catch (e) {
              alert('Não foi possível atualizar', (e as Error).message);
            } finally {
              setBusy(null);
            }
          },
        },
      ]);
    } catch (e) {
      alert('Não foi possível verificar', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const area = {
    minHeight: 110,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.bg,
    color: p.text,
    padding: 12,
    fontSize: 14,
  } as const;
  const themes: [ThemePref, string][] = [
    ['system', 'Do sistema'],
    ['light', 'Claro'],
    ['dark', 'Escuro'],
  ];

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: 60, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
          <Title style={{ flex: 1 }}>Ajustes</Title>
        </View>

        <Card_>
          <H2>Tema</H2>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {themes.map(([k, label]) => (
              <Chip key={k} label={label} active={settings.theme === k} onPress={() => setSettings({ theme: k })} />
            ))}
          </View>
        </Card_>

        <Card_>
          <H2>Cartas mostradas em</H2>
          <Muted>Nome, imagem, texto e nome da expansão aparecem nesse idioma quando a carta existe nele; o resto continua em inglês. A lista para o TCG Live sai sempre em inglês.</Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SCREEN_LANGS.map((l) => (
              <Chip key={l} label={LANG_NAMES[l].replace(/ \(.*/, '')} active={cardLangOf(settings) === l} onPress={() => setSettings({ cardLang: l })} />
            ))}
          </View>
        </Card_>

        <Card_>
          <H2>Idioma das suas cópias</H2>
          <Muted>O idioma em que uma carta entra na coleção quando você não escolhe outro.</Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {LANGS.map((l) => (
              <Chip key={l} label={l} active={settings.defaultLang === l} onPress={() => setSettings({ defaultLang: l })} />
            ))}
          </View>
        </Card_>

        <Card_>
          <H2>Cotação automática</H2>
          <Muted>O app atualiza sozinho os preços da Liga, até {AUTO_MANY} cartas por vez e no máximo duas vezes por dia, também com ele minimizado ou a tela bloqueada. Fechado na lista de apps recentes, ele para. Se a Liga pedir a verificação, você recebe uma notificação para passar por ela.</Muted>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip
              label="Ligada"
              accessibilityLabel="Cotação automática ligada"
              active={settings.autoQuote !== false}
              onPress={() => {
                setSettings({ autoQuote: true, autoQuoteTold: true });
                void allowNotices(true).then((ok) => !ok && toast('Sem a permissão de notificações, o app não consegue avisar quando a Liga pedir a verificação.', true));
              }}
            />
            <Chip
              label="Desligada"
              accessibilityLabel="Cotação automática desligada"
              active={settings.autoQuote === false}
              onPress={() => {
                setSettings({ autoQuote: false });
                const s = useRunner.getState();
                if (s.scope === 'auto') s.pause();
              }}
            />
          </View>
          <Muted>Uma carta ficou sem preço ou com preço errado? O log mostra o que a Liga respondeu nas últimas {LOG_SIZE} tentativas.</Muted>
          <Button small variant="secondary" icon="copy" label="Copiar log da cotação" onPress={() => void copyQuoteLog()} />
        </Card_>

        <CloudCard />

        <Card_>
          <H2>Backup em arquivo</H2>
          <Muted>O ZIP leva coleção, fichários, decks, cotações, gastos, torneios e ajustes, mais um CSV e os decks em texto para abrir em qualquer lugar.</Muted>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Exportar ZIP" icon="upload" style={{ flex: 1 }} loading={busy === 'export'} onPress={doExport} />
            <Button label="Restaurar" icon="download" variant="secondary" style={{ flex: 1 }} loading={busy === 'import'} onPress={doImport} />
          </View>
          {saved ? <Muted>{`Coleção gravada no aparelho ${stamp(saved.at)}. O app grava a cada mudança e avisa na tela se uma gravação falhar.`}</Muted> : null}
          <Button
            small
            variant="ghost"
            label="Ver cartas cotadas que não estão na coleção"
            onPress={() => {
              if (!strayIds().length) return toast('Todas as cartas cotadas estão na coleção.');
              setSettings({ strayNote: true });
              toast('O aviso com essas cartas está no Início.', true);
            }}
          />
        </Card_>

        <Card_>
          <H2>Mensagens do WhatsApp</H2>
          <Muted>Use {'{lista}'} onde a lista de cartas deve entrar.</Muted>
          <Body style={{ fontWeight: '600' }}>Quando procuro cartas</Body>
          <TextInput multiline textAlignVertical="top" style={area} value={settings.whatsappWantTemplate} onChangeText={(t) => setSettings({ whatsappWantTemplate: t })} />
          <Body style={{ fontWeight: '600' }}>Quando ofereço trocas</Body>
          <TextInput multiline textAlignVertical="top" style={area} value={settings.whatsappTradeTemplate} onChangeText={(t) => setSettings({ whatsappTradeTemplate: t })} />
          <Body style={{ fontWeight: '600' }}>Quando vendo cartas</Body>
          <TextInput
            multiline
            textAlignVertical="top"
            style={area}
            value={settings.whatsappSellTemplate ?? DEFAULT_SELL_TEMPLATE}
            onChangeText={(t) => setSettings({ whatsappSellTemplate: t })}
          />
          <Button
            small
            variant="ghost"
            label="Voltar aos textos padrão"
            onPress={() =>
              setSettings({
                whatsappWantTemplate: DEFAULT_WANT_TEMPLATE,
                whatsappTradeTemplate: DEFAULT_TRADE_TEMPLATE,
                whatsappSellTemplate: DEFAULT_SELL_TEMPLATE,
              })
            }
          />
        </Card_>

        <Card_>
          <H2>Atualizações</H2>
          <Muted>Versão instalada: {currentVersion()}</Muted>
          <Button label="Procurar atualização" icon="refresh" loading={busy === 'update'} onPress={doUpdate} />
          <Button small variant="ghost" label="Ver versões no GitHub" onPress={() => Linking.openURL(`https://github.com/${REPO}/releases`)} />
        </Card_>

        <Muted style={{ textAlign: 'center', fontSize: 12 }}>
          App pessoal e não oficial. Dados e imagens das cartas vêm da TCGdex. Pokémon e os nomes das cartas são marcas de seus donos.
        </Muted>
      </ScrollView>
    </Screen>
  );
}
