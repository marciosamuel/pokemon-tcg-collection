import React, { useState } from 'react';
import { View } from 'react-native';
import { alert, menu, toast } from '../../ui/Dialog';
import { Button, Card_, H2, Muted } from '../../ui/ui';
import { usePalette } from '../../ui/theme';
import { count, stamp } from '../../lib/format';
import { hasDrive } from '../../native/driveAccess';
import { backupNow, connectDrive, disconnectDrive, listCopies, restoreCopy } from './cloudBackup';
import type { Copy } from './drive';
import { useCloud, useCloudBusy } from './store';

const when = (at: number) => {
  const s = stamp(at);
  return s[0].toUpperCase() + s.slice(1);
};
const holds = (c: Copy) => `${count(c.cards, 'carta', 'cartas')} e ${count(c.decks, 'deck', 'decks')}`;

/** The backup in Google Drive, in the settings: connect, how it is going, make a copy and restore one. */
export function CloudCard() {
  const p = usePalette();
  const cloud = useCloud();
  const sending = useCloudBusy((s) => s.busy);
  const [busy, setBusy] = useState<string | null>(null);
  if (!hasDrive()) return null;

  const doing = async (what: string, title: string, work: () => Promise<void>) => {
    setBusy(what);
    try {
      await work();
    } catch (e) {
      alert(title, (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const restore = (copy: Copy) =>
    alert('Restaurar esta cópia?', `${when(copy.at)}, com ${holds(copy)}. Ela substitui o que está no app agora: coleção, fichários, decks, cotações, gastos e torneios. Antes da troca, o que está no app vai para o Drive como mais uma cópia.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Restaurar', onPress: () => void doing('restore', 'Não foi possível restaurar', async () => alert('Cópia restaurada', await restoreCopy(copy))) },
    ]);

  const choose = (copies: Copy[]) => {
    if (!copies.length) return toast('Ainda não há cópias no Drive.');
    menu(
      'Cópias no Google Drive',
      copies.map((c) => ({ text: `${when(c.at)} · ${holds(c)}${c.phone ? ` · ${c.phone}` : ''}`, icon: 'download' as const, onPress: () => restore(c) })),
      'Escolha qual restaurar.',
    );
  };

  const connect = () =>
    doing('connect', 'Não foi possível conectar', async () => {
      const copies = await connectDrive();
      if (!copies) return toast('O Google Drive não foi conectado.');
      if (!copies.length) return toast('Conectado. A primeira cópia vai em um minuto.', true);
      alert('Há cópias suas no Drive', `A mais nova é de ${stamp(copies[0].at)}, com ${holds(copies[0])}. Se este aparelho é novo ou o app foi reinstalado, restaure uma delas.`, [
        { text: 'Ver as cópias', onPress: () => choose(copies) },
        { text: 'Ficar com o que está no app', style: 'cancel' },
      ]);
    });

  if (!cloud.on)
    return (
      <Card_>
        <H2>Backup automático</H2>
        <Muted>O app guarda sozinho uma cópia de tudo no seu Google Drive, na pasta Pokédeck, e a coleção, os decks e os fichários em texto, que o Claude consegue ler. Ele só enxerga os arquivos que ele mesmo criou, não o resto do seu Drive.</Muted>
        <Button label="Conectar ao Google Drive" icon="upload" loading={busy === 'connect'} onPress={connect} />
      </Card_>
    );

  return (
    <Card_>
      <H2>Backup automático</H2>
      <Muted>{`Google Drive${cloud.email ? ` de ${cloud.email}` : ''}, pasta Pokédeck. ${cloud.lastAt ? `Última cópia ${stamp(cloud.lastAt)}.` : 'Nenhuma cópia feita ainda.'}${cloud.dirty ? ' Há mudanças que vão na próxima.' : ''}`}</Muted>
      {cloud.problem ? <Muted style={{ color: p.danger }}>{cloud.problem.text}</Muted> : null}
      {cloud.problem?.kind === 'auth' ? <Button label="Conectar de novo" icon="refresh" loading={busy === 'connect'} onPress={connect} /> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button
          label="Copiar agora"
          style={{ flex: 1 }}
          loading={busy === 'send' || (sending && !busy)}
          onPress={() => doing('send', 'Não foi possível copiar', async () => {
            await backupNow();
            toast('Cópia guardada no Drive.');
          })}
        />
        <Button label="Ver cópias" variant="secondary" style={{ flex: 1 }} loading={busy === 'restore'} onPress={() => doing('restore', 'Não foi possível ver as cópias', async () => choose(await listCopies()))} />
      </View>
      <Button
        small
        variant="ghost"
        label="Desligar o backup automático"
        onPress={() =>
          alert('Desligar o backup automático?', 'O app para de guardar cópias. As que já estão no Drive continuam lá.', [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Desligar', style: 'destructive', onPress: disconnectDrive },
          ])
        }
      />
    </Card_>
  );
}
