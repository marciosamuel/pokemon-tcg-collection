// Checks that text can be read over the colors of the app, in both themes (WCAG AA: 4.5 for small text).
// Run: npx tsx scripts/contrast-test.ts
import { chip, contrast, dark, deep, EXTRA_COLORS, inkOn, light, onColor, TYPE_COLORS } from '../src/ui/colors';

let failed = 0;
const reads = (name: string, fg: string, bg: string, min = 4.5) => {
  const ratio = contrast(fg, bg);
  const ok = ratio >= min;
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}: ${ratio.toFixed(2)}`);
};

for (const p of [light, dark]) {
  const theme = p.dark ? 'dark' : 'light';
  for (const text of ['text', 'muted', 'link', 'danger', 'success'] as const) for (const back of ['bg', 'surface', 'surface2'] as const) reads(`${theme} ${text} on ${back}`, p[text], p[back]);
  reads(`${theme} warning`, p.warnText, p.warnBg);
  reads(`${theme} primary button`, p.onPrimary, p.primary);
  reads(`${theme} accent button`, p.onAccent, p.accent);
  for (const c of ['green', 'blue', 'orange', 'pink', 'yellow', 'gray']) reads(`${theme} chip ${c}`, chip(c, p).fg, chip(c, p).bg);
}
for (const color of [...TYPE_COLORS.map((t) => t.color), ...EXTRA_COLORS]) {
  reads(`cover ${color}`, onColor(color), deep(color));
  reads(`chip ${color}`, inkOn(color), color);
}

if (failed) process.exit(1);
