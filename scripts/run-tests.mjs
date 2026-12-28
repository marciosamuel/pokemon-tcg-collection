// Runs every check of the logic (scripts/*-test.ts), one after the other, and fails if any of them fails.
// Run: npm test            (all of them)
//      npm test -- deck    (only the files whose name has "deck")
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const only = process.argv.slice(2);
const files = readdirSync(dir)
  .filter((f) => f.endsWith('-test.ts'))
  .filter((f) => !only.length || only.some((word) => f.includes(word)))
  .sort();

if (!files.length) {
  console.error(`No test file matches: ${only.join(', ')}`);
  process.exit(1);
}

const failed = [];
for (const file of files) {
  const run = spawnSync(process.execPath, ['--import', 'tsx', join(dir, file)], { encoding: 'utf8' });
  const out = `${run.stdout ?? ''}${run.stderr ?? ''}`;
  const checks = (out.match(/^ok /gm) ?? []).length;
  if (run.status === 0) {
    console.log(`ok   ${file}${checks ? ` (${checks})` : ''}`);
  } else {
    failed.push(file);
    console.log(`FAIL ${file}`);
    // Only what went wrong is shown: the lines that passed would bury it.
    console.log(out.split('\n').filter((line) => line && !line.startsWith('ok ')).join('\n'));
  }
}

console.log(failed.length ? `\n${failed.length} of ${files.length} test files failed: ${failed.join(', ')}` : `\n${files.length} test files passed`);
process.exit(failed.length ? 1 : 0);
