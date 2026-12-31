import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { fmtDay, MONEY_KINDS, type Balance, type Money, type Tournament } from './math';
import type { ValuePoint } from './history';
import { xlsx, type Tab } from './xlsx';

export type CardLine = { name: string; code: string; set: string; qty: number; price?: number };

const RESULT = { win: 'Vitória', tie: 'Empate', loss: 'Derrota' } as const;
const kindOf = (m: Money) => MONEY_KINDS.find((k) => k.key === m.kind)?.label ?? 'Outro';

/** The tabs of the spreadsheet: everything the charts are drawn from, one thing per row. */
export function insightTabs(data: { cards: CardLine[]; days: ValuePoint[]; money: Money[]; tournaments: Tournament[]; balance?: Balance }): Tab[] {
  const { balance: b } = data;
  return [
    {
      name: 'Resumo',
      rows: [
        ['O quê', 'Valor'],
        ['Valor da coleção (R$)', Math.round(data.cards.reduce((a, c) => a + (c.price ?? 0) * c.qty, 0) * 100) / 100],
        ['Cópias', data.cards.reduce((a, c) => a + c.qty, 0)],
        ['Cartas diferentes', data.cards.length],
        ['Cartas com preço', data.cards.filter((c) => c.price).length],
        ...(b
          ? ([
              ['Conta desde', fmtDay(b.since)],
              ['Gastou (R$)', b.spent],
              ['Vendeu (R$)', b.sold],
              ['Coleção cresceu (R$)', b.grew],
              ['Resultado (R$)', b.result],
            ] as [string, string | number][])
          : []),
      ],
    },
    { name: 'Cartas', rows: [['Carta', 'Código', 'Expansão', 'Cópias', 'Preço (R$)', 'Total (R$)'], ...data.cards.map((c) => [c.name, c.code, c.set, c.qty, c.price, c.price ? Math.round(c.price * c.qty * 100) / 100 : undefined])] },
    { name: 'Valor por dia', rows: [['Dia', 'Valor (R$)', 'Cópias', 'Cópias com preço'], ...data.days.map((d) => [d.day.split('-').reverse().join('/'), d.value, d.copies, d.priced])] },
    { name: 'Gastos e vendas', rows: [['Dia', 'Tipo', 'Com o quê', 'Valor (R$)', 'Nota'], ...data.money.map((m) => [fmtDay(m.at), m.side === 'spent' ? 'Gasto' : 'Venda', kindOf(m), m.amount, m.note])] },
    { name: 'Partidas', rows: [['Dia', 'Deck', 'Rodada', 'Oponente', 'Resultado'], ...[...data.tournaments].sort((a, b2) => b2.at - a.at).flatMap((t) => t.rounds.map((r, i) => [fmtDay(t.at), t.deckName, i + 1, r.foe, RESULT[r.result]]))] },
  ];
}

/** Makes the spreadsheet and hands it to the phone's share sheet. */
export async function shareInsights(tabs: Tab[]): Promise<void> {
  const bytes = await xlsx(tabs);
  const file = new File(Paths.cache, `pokedeck-graficos-${fmtDay(Date.now()).split('/').reverse().join('-')}.xlsx`);
  if (file.exists) file.delete();
  file.create();
  await file.write(bytes);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', dialogTitle: 'Salvar a planilha' });
}
