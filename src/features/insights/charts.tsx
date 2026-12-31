import React, { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { count } from '../../lib/format';
import { HEADING, usePalette, type Palette } from '../../ui/theme';
import { type as text } from '../../ui/tokens';
import { Muted } from '../../ui/ui';
import type { Score } from './math';

/** The colors of the marks. Text over a mark is `ink` in both themes; everywhere else it has the color of text. */
export const marks = (p: Palette) =>
  p.dark
    ? { main: '#FFD23F', second: '#9DBBFF', rest: '#7E8CB8', win: '#6FE0A8', tie: '#AAB4D6', loss: '#FF9AA6', grid: p.border, ink: '#0A0F1F', onMain: '#0A0F1F' }
    : { main: '#2447C9', second: '#7D9BF5', rest: '#A3AECB', win: '#4CC38A', tie: '#A3AECB', loss: '#F0808D', grid: p.border, ink: '#0A0F1F', onMain: '#FFFFFF' };

export function Keys({ items }: { items: [color: string, label: string][] }) {
  const p = usePalette();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 }}>
      {items.map(([color, label]) => (
        <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color }} />
          <Text style={{ color: p.text, fontSize: text.label }}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

/** One row per thing, the bar as long as its value. */
export function Bars({ rows, only }: { rows: { label: string; value: number; text: string }[]; /** The rows that stand out; all of them when unset. */ only?: number[] }) {
  const p = usePalette();
  const m = marks(p);
  const top = Math.max(...rows.map((r) => r.value), 0) || 1;
  const numbers = Math.max(...rows.map((r) => r.text.length), 1) * 8.5;
  return (
    <View style={{ gap: 10 }}>
      {rows.map((r, i) => (
        <View key={r.label} accessible accessibilityLabel={`${r.label}: ${r.text}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ width: 104, color: p.text, fontSize: 14 }}>{r.label}</Text>
          {/* The number has a column of its own, so its length never changes the scale of the bar. */}
          <View style={{ flex: 1 }}>
            <View style={{ width: `${Math.max(1, (r.value / top) * 100)}%`, height: 14, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: !only || only.includes(i) ? m.main : m.rest }} />
          </View>
          <Text style={{ minWidth: numbers, textAlign: 'right', color: p.text, fontSize: 14, fontWeight: '600' }}>{r.text}</Text>
        </View>
      ))}
    </View>
  );
}

/** A whole split in two or more parts, side by side. */
export function Split({ parts, height = 14, label }: { parts: { value: number; color: string; text?: string; ink?: string }[]; height?: number; label: string }) {
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', gap: 2, height }}>
      {parts
        .filter((x) => x.value > 0)
        .map((x, i) => (
          <View key={i} style={{ flex: x.value, borderRadius: 4, backgroundColor: x.color, justifyContent: 'center', paddingLeft: x.text ? 8 : 0, overflow: 'hidden' }}>
            {x.text ? (
              <Text numberOfLines={1} style={{ color: x.ink ?? '#0A0F1F', fontSize: 14, fontWeight: '600' }}>
                {x.text}
              </Text>
            ) : null}
          </View>
        ))}
    </View>
  );
}

/** Wins, ties and losses of each deck, the bars on one scale so few matches look like few. */
export function Scores({ rows }: { rows: Score[] }) {
  const p = usePalette();
  const m = marks(p);
  const top = Math.max(...rows.map((r) => r.total), 1);
  return (
    <View style={{ gap: 14 }}>
      <Keys items={[[m.win, 'Vitória'], [m.tie, 'Empate'], [m.loss, 'Derrota']]} />
      {rows.map((r) => (
        <View key={r.name} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text numberOfLines={1} style={{ flex: 1, color: p.text, fontSize: 15, fontWeight: '600' }}>
              {r.name}
            </Text>
            <Muted style={{ fontSize: 14 }}>{`venceu ${Math.round(r.rate * 100)}%`}</Muted>
          </View>
          <View style={{ width: `${Math.max(12, (r.total / top) * 100)}%` }}>
            <Split
              height={28}
              label={`${count(r.win, 'vitória', 'vitórias')}, ${count(r.tie, 'empate', 'empates')}, ${count(r.loss, 'derrota', 'derrotas')}`}
              parts={[
                { value: r.win, color: m.win, text: String(r.win) },
                { value: r.tie, color: m.tie, text: String(r.tie) },
                { value: r.loss, color: m.loss, text: String(r.loss) },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

/** One column per month, its amount on top. */
export function Columns({ rows }: { rows: { key: string; label: string; amount: number }[] }) {
  const p = usePalette();
  const m = marks(p);
  const top = Math.max(...rows.map((r) => r.amount), 0) || 1;
  const best = rows.findIndex((r) => r.amount === top);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 140, borderBottomWidth: 1, borderBottomColor: m.grid }}>
        {rows.map((r, i) => (
          <View key={r.key} accessible accessibilityLabel={`${r.label}: R$ ${Math.round(r.amount)}`} style={{ flex: 1, alignItems: 'center', gap: 5 }}>
            <Text style={{ color: p.text, fontSize: text.label, fontWeight: '600' }}>{Math.round(r.amount)}</Text>
            <View style={{ width: 22, height: r.amount ? Math.max(2, (r.amount / top) * 112) : 0, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: i === best ? m.main : m.rest }} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {rows.map((r) => (
          <Muted key={r.key} style={{ flex: 1, textAlign: 'center', fontSize: text.small }}>
            {r.label}
          </Muted>
        ))}
      </View>
    </View>
  );
}

/** What went out to the left of a middle line, what came in to its right. */
export function Ledger({ rows }: { rows: { label: string; value: number; text: string }[] }) {
  const p = usePalette();
  const m = marks(p);
  const top = Math.max(...rows.map((r) => Math.abs(r.value)), 0) || 1;
  const empty = rows.every((r) => !r.value);
  return (
    <View style={{ gap: 12 }}>
      {rows.map((r) => {
        const width = `${Math.max(r.value ? 1 : 0, (Math.abs(r.value) / top) * 50)}%` as const;
        return (
          <View key={r.label} accessible accessibilityLabel={`${r.label}: ${r.text}`} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: p.text, fontSize: 14 }}>{r.label}</Text>
              <Text style={{ color: p.text, fontSize: 14, fontWeight: '600' }}>{r.text}</Text>
            </View>
            {/* With nothing on any row there is no scale to draw. */}
            {empty ? null : <View style={{ height: 14 }}>
              <View
                style={[
                  { position: 'absolute', top: 0, bottom: 0, width, backgroundColor: r.value < 0 ? m.loss : m.win },
                  r.value < 0 ? { right: '50%', borderTopLeftRadius: 4, borderBottomLeftRadius: 4 } : { left: '50%', borderTopRightRadius: 4, borderBottomRightRadius: 4 },
                ]}
              />
              <View style={{ position: 'absolute', left: '50%', top: -3, bottom: -3, width: 1, backgroundColor: p.muted }} />
            </View>}
          </View>
        );
      })}
    </View>
  );
}

/** A round number at or above `v` that a chart can end on: 1, 2, 2.5 or 5 times a power of ten. */
export function niceTop(v: number): number {
  if (v <= 0) return 1;
  const ten = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 2.5, 5, 10].find((k) => k * ten >= v) ?? 10) * ten;
}

export type LinePoint = { x: number; value: number; /** What is said of the point while a finger is on it. */ says: string };

const HEIGHT = 150;
const PAD = 8;

/** A value over time. Touching the chart tells the value of the nearest day. */
export function LineChart({ points, format, from, to }: { points: LinePoint[]; format: (v: number) => string; from: string; to: string }) {
  const p = usePalette();
  const m = marks(p);
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const top = niceTop(Math.max(...points.map((x) => x.value)));
  const x0 = points[0].x;
  const span = points[points.length - 1].x - x0 || 1;
  const px = (x: number) => PAD + ((x - x0) / span) * (width - 2 * PAD);
  const py = (v: number) => PAD + (1 - v / top) * (HEIGHT - 2 * PAD);
  const line = points.map((q, i) => `${i ? 'L' : 'M'}${px(q.x).toFixed(1)} ${py(q.value).toFixed(1)}`).join(' ');
  const shown = points[Math.min(at ?? points.length - 1, points.length - 1)];
  const touch = (x: number) => {
    let best = 0;
    points.forEach((q, i) => {
      if (Math.abs(px(q.x) - x) < Math.abs(px(points[best].x) - x)) best = i;
    });
    setAt(best);
  };
  const last = points[points.length - 1];
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: p.text, fontSize: text.label }}>
        <Text style={{ fontFamily: HEADING, fontSize: text.body }}>{format(shown.value)}</Text>
        {`  ${shown.says}`}
      </Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Valor de ${format(points[0].value)} em ${from} a ${format(last.value)} em ${to}`}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={(e) => touch(e.nativeEvent.locationX)}
          onResponderMove={(e) => touch(e.nativeEvent.locationX)}
          onResponderRelease={() => setAt(null)}
          onResponderTerminate={() => setAt(null)}
          style={{ flex: 1, height: HEIGHT }}
        >
          {width ? (
            <View pointerEvents="none">
              <Svg width={width} height={HEIGHT}>
                {[0, 0.5, 1].map((k) => (
                  <Line key={k} x1={0} x2={width} y1={py(top * k)} y2={py(top * k)} stroke={m.grid} strokeWidth={1} />
                ))}
                <Path d={`${line} L${px(last.x).toFixed(1)} ${py(0)} L${px(x0).toFixed(1)} ${py(0)} Z`} fill={m.main} fillOpacity={0.12} />
                <Path d={line} fill="none" stroke={m.main} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
                {at !== null ? <Line x1={px(shown.x)} x2={px(shown.x)} y1={PAD} y2={HEIGHT - PAD} stroke={p.muted} strokeWidth={1} /> : null}
                <Circle cx={px(shown.x)} cy={py(shown.value)} r={5} fill={m.main} stroke={p.surface} strokeWidth={2} />
              </Svg>
            </View>
          ) : null}
        </View>
        <View style={{ height: HEIGHT, justifyContent: 'space-between' }}>
          {[1, 0.5, 0].map((k) => (
            <Muted key={k} style={{ fontSize: text.small, lineHeight: 16, textAlign: 'right' }}>
              {new Intl.NumberFormat('pt-BR').format(top * k)}
            </Muted>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingRight: 44 }}>
        <Muted style={{ fontSize: text.small }}>{from}</Muted>
        <Muted style={{ fontSize: text.small }}>{to}</Muted>
      </View>
    </View>
  );
}
