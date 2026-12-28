import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const pins = readFileSync(new URL('./expected.tsv', import.meta.url), 'utf8');
const runner = fileURLToPath(new URL('./run.mjs', import.meta.url));

for (const [label, input, reason] of [
  ['extra column', pins.replace(/^(csv_parse.*)$/m, '$1\textra'), /malformed row for csv_parse/],
  ['empty id', pins.replace('csv_parse', ''), /malformed row/],
  ['unknown workload', pins + 'removed\t0\t1\n', /unknown workload removed/],
  ['unsigned overflow', pins.replace(/csv_count\t\d+/, 'csv_count\t18446744073709551616'), /malformed row for csv_count/],
  ['zero bytes', pins.replace(/^(regex_teddy\t\d+\t)\d+/m, '$10'), /malformed row for regex_teddy/],
  ['missing pin', pins.replace(/^csv_parse.*$/m, ''), /no pinned row for csv_parse/],
  ['duplicate', pins + 'csv_count\t0\t1\n', /duplicate row for csv_count/],
  // A valid file must reach the next gate. No compiled modules or fixture generation needed.
  ['valid CRLF pins', pins.replaceAll('\n', '\r\n'), /missing .*SHA256SUMS/],
]) {
  test(label, () => {
    const dir = mkdtempSync(join(tmpdir(), 'wasm-pins-'));
    try {
      const expected = join(dir, 'expected.tsv');
      const fixtures = join(dir, 'fixtures');
      writeFileSync(expected, input);
      const result = spawnSync(process.execPath, [runner, '--expected', expected, '--fixtures', fixtures], { encoding: 'utf8' });
      assert.equal(result.status, 1);
      assert.match(result.stderr, reason);
      if (label !== 'valid CRLF pins') assert.equal(existsSync(fixtures), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
