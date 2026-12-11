import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { DownstreamChoiceError, NO_ACCESS } from '../src/auth/consumer-roles.ts';
import { ACCESS_FIELD, ACCESS_MARKER, downstreamFromForm } from '../src/people/grant-form.ts';

function form(fields: [string, string][]): FormData {
  const f = new FormData();
  for (const [k, v] of fields) f.append(k, v);
  return f;
}

const ticks = (...keys: string[]): [string, string][] => [[ACCESS_MARKER, '1'], ...keys.map((k): [string, string] => [ACCESS_FIELD, k])];

describe('reading a grant form’s downstream choices (docs/01 §2.7)', () => {
  test('InspiredREV ticks become a list and the role it is sent with, on the server', () => {
    const d = downstreamFromForm(form(ticks('inventory.edit', 'yield.view')), 'front_desk', 'property');
    assert.deepEqual(d.downstream, { inspiredrev: 'revenue_manager' });
    assert.deepEqual(d.downstreamAccess, { inspiredrev: ['inventory.view', 'inventory.edit', 'yield.view'] });
  });

  test('the grid with nothing ticked means no access, not the default', () => {
    const d = downstreamFromForm(form([[ACCESS_MARKER, '1']]), 'gm', 'property');
    assert.deepEqual(d, { downstream: { inspiredrev: NO_ACCESS }, downstreamAccess: {} });
  });

  test('a form without the grid leaves InspiredREV to the default', () => {
    const d = downstreamFromForm(form([['downstream_inspire', 'gm']]), 'gm', 'property');
    assert.deepEqual(d, { downstream: { inspire: 'gm' }, downstreamAccess: {} });
  });

  test('a tie keeps the role’s own default', () => {
    const all = ['rates', 'inventory', 'restrictions', 'yield', 'channels', 'partners'].map((m) => `${m}.view`);
    const d = downstreamFromForm(form(ticks(...all)), 'auditor', 'property');
    assert.equal(d.downstream.inspiredrev, 'auditor');
  });

  test('a posted InspiredREV role is ignored; only the ticks count', () => {
    const d = downstreamFromForm(
      form([...ticks('yield.view'), ['downstream_inspiredrev', 'admin']]),
      'gm',
      'property',
    );
    assert.equal(d.downstream.inspiredrev, 'readonly');
    assert.deepEqual(d.downstreamAccess.inspiredrev, ['yield.view']);
  });

  test('administer makes the grant admin, which carries no list', () => {
    const d = downstreamFromForm(form(ticks('administer', 'yield.view')), 'viewer', 'portfolio');
    assert.deepEqual(d, { downstream: { inspiredrev: 'admin' }, downstreamAccess: {} });
  });

  test('administer on a property grant is refused, and so is a tick that does not exist', () => {
    assert.throws(() => downstreamFromForm(form(ticks('administer')), 'viewer', 'property'), DownstreamChoiceError);
    assert.throws(() => downstreamFromForm(form(ticks('author')), 'viewer', 'property'), /no access called "author"/);
  });
});
