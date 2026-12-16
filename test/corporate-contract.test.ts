import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  ADMIN_OPS,
  CORPORATE_CONTRACT,
  PARTNER_OPS,
  PROGRAM_OPS,
  ROOM_TYPE_OPS,
  corporateCallProblem,
  corporateUrlFor,
} from '../src/corporate/contract.ts';

const actor = { personId: 'p1', name: 'Maz', email: 'maz@example.test' };

test('a corporate call goes next to the shell receiver', () => {
  assert.equal(corporateUrlFor('https://inspire.example/api/registry/v1/shell'), 'https://inspire.example/api/registry/v1/corporate');
  assert.equal(corporateUrlFor('https://inspire.example/api/registry/v1/shell/'), 'https://inspire.example/api/registry/v1/corporate');
});

test('a well-formed call passes', () => {
  assert.equal(corporateCallProblem({ contract: CORPORATE_CONTRACT, op: 'roomTypes.requests', actor, args: {} }), null);
});

test('malformed calls are named', () => {
  assert.match(corporateCallProblem(null) ?? '', /not an object/);
  assert.match(corporateCallProblem({ contract: 99, op: 'x', actor, args: {} }) ?? '', /unknown contract/);
  assert.match(corporateCallProblem({ contract: CORPORATE_CONTRACT, op: '', actor, args: {} }) ?? '', /op missing/);
  assert.match(corporateCallProblem({ contract: CORPORATE_CONTRACT, op: 'x', actor: { ...actor, email: '' }, args: {} }) ?? '', /actor\.email/);
  assert.match(corporateCallProblem({ contract: CORPORATE_CONTRACT, op: 'x', actor, args: [] }) ?? '', /args/);
});

test('every corporate op name is unique across sets', () => {
  const ops = [...Object.values(ROOM_TYPE_OPS), ...Object.values(PROGRAM_OPS), ...Object.values(PARTNER_OPS), ...Object.values(ADMIN_OPS)];
  assert.equal(new Set(ops).size, ops.length);
});
