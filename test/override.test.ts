import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { MHG_CONFIG, deriveCode, issueCode } from '@mcx/inn-code';
import type { EngineDeps, IssueRequest, IssueResult, PropertyRecord } from '@mcx/inn-code';

import { deriveOverride, issueOverride } from '../src/override.ts';
import { PrismaRegistry } from '../src/registry/prisma.ts';
import { fakeClient } from './fake-client.ts';

/**
 * Corporate's inn code override (src/override.ts): the operator supplies the
 * whole code, and everything except the derivation still applies.
 */

function issued(result: IssueResult): PropertyRecord {
  if (!result.ok) {
    throw new Error(`expected an issued code, got ${result.failure.code}: ${result.failure.message}`);
  }
  return result.record;
}

function refusedBy(result: { ok: boolean; failure?: { rule: string } }): string {
  assert.equal(result.ok, false);
  return result.failure!.rule;
}

let fake: ReturnType<typeof fakeClient>;
let deps: EngineDeps;
let counter = 0;

beforeEach(() => {
  fake = fakeClient();
  counter = 0;
  deps = {
    config: MHG_CONFIG,
    registry: new PrismaRegistry(fake.db),
    now: () => new Date('2026-12-19T12:00:00Z'),
    newId: () => `prop-${++counter}`,
  };
});

const demo = (over: Partial<IssueRequest> = {}): IssueRequest => ({
  name: 'BYX Collection Demo',
  city: 'Demo City',
  state: 'IN',
  brandCode: 'BC',
  status: 'pipeline',
  ...over,
});
const XDEMO = { code: 'XDEMO', reason: 'Demo property with fake data' };

describe('proposing an override', () => {
  test('proposes exactly the code given, flown under a real flag', async () => {
    const result = await deriveOverride(deps, demo(), XDEMO);
    assert.ok(result.ok);
    assert.equal(result.candidate.code, 'XDEMO');
    assert.equal(result.candidate.marketCode, 'XDE');
    assert.equal(result.candidate.flagCode, 'BC');
    assert.equal(result.candidate.source, 'override');
  });

  test('normalizes what was typed', async () => {
    const result = await deriveOverride(deps, demo(), { ...XDEMO, code: ' xdemo ' });
    assert.ok(result.ok);
    assert.equal(result.candidate.code, 'XDEMO');
  });

  test('writes nothing', async () => {
    await deriveOverride(deps, demo(), XDEMO);
    assert.equal(fake.innCode.rows.size, 0);
    assert.equal(fake.marketClaim.rows.size, 0);
  });

  test('needs a reason', async () => {
    assert.equal(refusedBy(await deriveOverride(deps, demo(), { code: 'XDEMO', reason: ' ' })), 'override');
  });

  test('still fails G4 on the wrong shape', async () => {
    assert.equal(refusedBy(await deriveOverride(deps, demo(), { ...XDEMO, code: 'XDEM' })), 'G4');
    assert.equal(refusedBy(await deriveOverride(deps, demo(), { ...XDEMO, code: 'XD3MO' })), 'G4');
    assert.equal(refusedBy(await deriveOverride(deps, demo(), { ...XDEMO, code: 'XDEM1' })), 'G4');
  });

  test('still runs the G7 screen', async () => {
    assert.equal(refusedBy(await deriveOverride(deps, demo(), { ...XDEMO, code: 'TBDBC' })), 'G7');
    assert.equal(refusedBy(await deriveOverride(deps, demo(), { ...XDEMO, code: 'KKKBC' })), 'G7');
  });

  test('still needs a flag from the brand table (B1)', async () => {
    assert.equal(refusedBy(await deriveOverride(deps, demo({ brandCode: 'ZZ' }), XDEMO)), 'B1');
  });

  test('refuses a code already issued, in any status (G3)', async () => {
    issued(await issueOverride(deps, demo(), XDEMO));
    assert.equal(refusedBy(await deriveOverride(deps, demo(), XDEMO)), 'G3');
  });

  test('refuses a market code that belongs to another place (M7)', async () => {
    issued(await issueCode(deps, { name: '', city: 'Evansville', state: 'IN', brandCode: 'BC' }));
    assert.equal(refusedBy(await deriveOverride(deps, demo(), { ...XDEMO, code: 'EVVDM' })), 'M7');
  });
});

describe('issuing an override', () => {
  test('claims the code, its market and the hotel in one go', async () => {
    const record = issued(await issueOverride(deps, demo(), XDEMO));
    assert.equal(record.code, 'XDEMO');
    assert.equal(record.propCode, 'XDEMO');
    assert.equal(record.brandCode, 'BC');
    assert.equal(record.status, 'pipeline');

    assert.equal(fake.property.rows.get('prop-1')?.code, 'XDEMO');
    assert.equal(fake.innCode.rows.get('XDEMO')?.propertyId, 'prop-1');
    const claim = fake.marketClaim.rows.get('XDE');
    assert.equal(claim?.source, 'override');
    assert.equal(claim?.city, 'Demo City');
  });

  test('the formula never hands the claimed market to somewhere else afterwards (M7)', async () => {
    issued(await issueOverride(deps, demo(), XDEMO));
    const elsewhere = await deriveCode(deps, {
      name: '',
      city: 'Xdenia',
      state: 'OH',
      brandCode: 'BC',
      marketOverride: 'XDE',
    });
    assert.equal(refusedBy(elsewhere), 'M7');
  });

  test('a second hotel in the same place can share the market code', async () => {
    issued(await issueOverride(deps, demo(), XDEMO));
    const second = issued(await issueOverride(deps, demo({ brandCode: 'LX' }), { ...XDEMO, code: 'XDELX' }));
    assert.equal(second.marketCode, 'XDE');
  });
});
