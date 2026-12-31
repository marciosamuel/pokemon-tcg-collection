import React, { useState } from 'react';
import { View } from 'react-native';
import { toast, toastUndo } from '../../ui/Dialog';
import { Sheet } from '../../ui/Sheet';
import { Button, Chip, H2, Muted } from '../../ui/ui';
import { parseBRL } from '../openings/openings';
import { Field } from './Field';
import { fmtDay, MONEY_KINDS, parseDay, type Money, type MoneyKind } from './math';
import { useRecords } from './records';

const amountText = (v: number) => v.toFixed(2).replace('.', ',');

/** Writes down money spent or received, or changes an entry that is there. */
export function MoneySheet({ entry, onClose }: { /** The entry to change; a new one when null. */ entry: Money | null; onClose: () => void }) {
  const { addMoney, setMoney, removeMoney, putBack } = useRecords.getState();
  const [side, setSide] = useState<Money['side']>(entry?.side ?? 'spent');
  const [kind, setKind] = useState<MoneyKind>(entry?.kind ?? 'cards');
  const [amount, setAmount] = useState(entry ? amountText(entry.amount) : '');
  const [when, setWhen] = useState(() => fmtDay(entry?.at ?? Date.now()));
  const [shipping, setShipping] = useState('');
  const [note, setNote] = useState(entry?.note ?? '');
  const [tried, setTried] = useState(false);

  const value = parseBRL(amount);
  const freight = parseBRL(shipping);
  const at = parseDay(when, Date.now());
  const withFreight = !entry && side === 'spent' && (kind === 'cards' || kind === 'gear' || kind === 'booster');
  const badFreight = withFreight && !!shipping.trim() && !freight && !/^[\s0,.]*$/.test(shipping);

  const save = () => {
    setTried(true);
    if (!value || !at || badFreight) return;
    const made = { side, kind: side === 'sold' && kind !== 'gear' ? ('cards' as const) : kind, amount: value, at, note: note.trim() || undefined };
    if (entry) setMoney({ ...made, id: entry.id });
    else addMoney(withFreight && freight ? [made, { ...made, kind: 'shipping', amount: freight }] : [made]);
    toast(side === 'spent' ? 'Gasto salvo' : 'Venda salva');
    onClose();
  };

  return (
    <Sheet visible onClose={onClose}>
      <View style={{ gap: 14, paddingHorizontal: 8 }}>
        <H2>{entry ? 'Mudar registro' : 'Registrar gasto ou venda'}</H2>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="Gastei" active={side === 'spent'} onPress={() => setSide('spent')} />
          <Chip label="Vendi" active={side === 'sold'} onPress={() => setSide('sold')} />
        </View>
        <Field label="Quanto, em reais" big value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" error={tried && !value ? 'Escreva o valor, como 24,90.' : undefined} />
        {side === 'spent' ? (
          <View style={{ gap: 8 }}>
            <Muted style={{ fontSize: 14 }}>Com o quê</Muted>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {MONEY_KINDS.map((k) => (
                <Chip key={k.key} label={k.label} active={kind === k.key} onPress={() => setKind(k.key)} />
              ))}
            </View>
            {kind === 'booster' ? <Muted>O que você marca em Abrir booster com o valor pago já entra sozinho. Não registre de novo aqui.</Muted> : null}
            {kind === 'entry' ? <Muted>A inscrição posta no registro do torneio já entra sozinha.</Muted> : null}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Field label="Quando" value={when} onChangeText={setWhen} keyboardType="numbers-and-punctuation" placeholder="31/12/2026" style={{ flex: 1 }} error={tried && !at ? 'Use dia/mês/ano.' : undefined} />
          {withFreight ? <Field label="Frete junto" value={shipping} onChangeText={setShipping} keyboardType="decimal-pad" placeholder="0,00" style={{ flex: 1 }} error={tried && badFreight ? 'Escreva só o valor.' : undefined} /> : null}
        </View>
        <Field label="Onde ou o quê (opcional)" value={note} onChangeText={setNote} placeholder="Liga, loja, para quem" />
        <Button label="Salvar" variant="accent" onPress={save} />
        {entry ? (
          <Button
            label="Apagar"
            icon="trash"
            variant="danger"
            onPress={() => {
              removeMoney(entry.id);
              toastUndo('Registro apagado', () => putBack({ money: entry }));
              onClose();
            }}
          />
        ) : null}
      </View>
    </Sheet>
  );
}
