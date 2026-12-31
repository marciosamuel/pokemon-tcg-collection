// Checks that an answer shared by many components follows its arguments.
// Run: npx tsx scripts/once-test.ts
import { once } from '../src/lib/once';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

let runs = 0;
const size = once((a: object, b: number) => { runs++; return Object.keys(a).length + b; });
const o = { x: 1 };
eq('worked out once for the same arguments', [size(o, 1), size(o, 1), runs], [2, 2, 1]);
eq('and again when one changes', [size({ ...o, y: 2 }, 1), size(o, 2), runs], [3, 3, 3]);

process.exit(failed ? 1 : 0);
