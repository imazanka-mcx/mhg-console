import { test } from 'node:test';
import assert from 'node:assert/strict';

import { MemoryRegistry, issueCode } from '@mcx/inn-code';

import { CHAIN_CODE, MHG_BRANDS, MHG_CONFIG } from '../src/brand-table.ts';

test('every MHG flag belongs to chain MHG, whatever the engine version says', () => {
  assert.equal(CHAIN_CODE, 'MHG');
  assert.ok(MHG_BRANDS.length > 0);
  for (const b of MHG_BRANDS) assert.equal(b.chainCode, 'MHG');
  for (const b of MHG_CONFIG.brands) assert.equal(b.chainCode, 'MHG');
  assert.deepEqual(Object.keys(MHG_CONFIG.chains), ['MHG']);
});

test('a code issued through the console config is stamped MHG', async () => {
  const deps = { config: MHG_CONFIG, registry: new MemoryRegistry(), newId: () => 'p1' };
  const r = await issueCode(deps, { name: '', brandCode: 'BC', city: 'Albuquerque', state: 'NM' });
  assert.ok(r.ok, JSON.stringify(r));
  if (r.ok) assert.equal(r.record.chainCode, 'MHG');
});
