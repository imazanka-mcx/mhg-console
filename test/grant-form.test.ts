import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { DownstreamChoiceError, NO_ACCESS } from '../src/auth/consumer-roles.ts';
import { ACCESS_FIELD, ACCESS_MARKER, downstreamFromForm } from '../src/people/grant-form.ts';

function form(fields: [string, string][]): FormData {
  const f = new FormData();
  for (const [k, v] of fields) f.append(k, v);
  return f;
}

describe('reading a grant form’s downstream choices (docs/01 §2.7)', () => {
  test('InspiredREV ticks become one role, on the server', () => {
    const d = downstreamFromForm(
      form([[ACCESS_MARKER, '1'], [ACCESS_FIELD, 'author']]),
      'front_desk',
      'property',
    );
    assert.deepEqual(d, { inspiredrev: 'revenue_manager' });
  });

  test('the checkbox list with nothing ticked means no access, not the default', () => {
    assert.deepEqual(downstreamFromForm(form([[ACCESS_MARKER, '1']]), 'gm', 'property'), { inspiredrev: NO_ACCESS });
  });

  test('a form without the checkbox list leaves InspiredREV to the default', () => {
    assert.deepEqual(downstreamFromForm(form([['downstream_inspire', 'gm']]), 'gm', 'property'), { inspire: 'gm' });
  });

  test('a tie keeps the role’s own default', () => {
    const d = downstreamFromForm(form([[ACCESS_MARKER, '1'], [ACCESS_FIELD, 'view']]), 'auditor', 'property');
    assert.equal(d.inspiredrev, 'auditor');
  });

  test('a posted InspiredREV role is ignored; only the ticks count', () => {
    const d = downstreamFromForm(
      form([[ACCESS_MARKER, '1'], ['downstream_inspiredrev', 'admin'], [ACCESS_FIELD, 'view']]),
      'gm',
      'property',
    );
    assert.equal(d.inspiredrev, 'readonly');
  });

  test('administer on a property grant is refused', () => {
    assert.throws(
      () => downstreamFromForm(form([[ACCESS_MARKER, '1'], [ACCESS_FIELD, 'administer']]), 'viewer', 'property'),
      DownstreamChoiceError,
    );
  });
});
