import assert from 'node:assert/strict';
import { test } from 'node:test';

import { withOneRetry, type Attempt } from '../src/shell/publish.ts';

function attempts(...results: Attempt[]) {
  let calls = 0;
  return {
    run: async () => results[Math.min(calls++, results.length - 1)]!,
    get calls() {
      return calls;
    },
  };
}

const ok: Attempt = { ack: { ok: true, appliedThrough: 8, results: [] } as never, error: '' };

test('a clean delivery is not retried', async () => {
  const a = attempts(ok);
  assert.equal(await withOneRetry(a.run, 6, 0), ok);
  assert.equal(a.calls, 1);
});

test('an unreachable consumer is tried once more', async () => {
  const a = attempts({ ack: null, error: 'Could not reach inspire: fetch failed' }, ok);
  assert.equal(await withOneRetry(a.run, 6, 0), ok);
  assert.equal(a.calls, 2);
});

test('a consumer whose database was asleep (ack at the cursor) is tried once more', async () => {
  const asleep: Attempt = {
    ack: { ok: false, appliedThrough: 6, results: [] } as never,
    error: "Can't reach database server",
  };
  const a = attempts(asleep, ok);
  assert.equal(await withOneRetry(a.run, 6, 0), ok);
  assert.equal(a.calls, 2);
});

test('only one retry, and its failure is what comes back', async () => {
  const down: Attempt = { ack: null, error: 'down' };
  const a = attempts(down, { ack: null, error: 'still down' });
  assert.equal((await withOneRetry(a.run, 6, 0)).error, 'still down');
  assert.equal(a.calls, 2);
});

test('a partial ack is progress and is kept, not retried', async () => {
  const partial: Attempt = { ack: { ok: false, appliedThrough: 7, results: [] } as never, error: 'part' };
  const a = attempts(partial, ok);
  assert.equal(await withOneRetry(a.run, 6, 0), partial);
  assert.equal(a.calls, 1);
});
