import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { PERMISSIONS, ROLES } from '../src/auth/catalog.ts';
import {
  FIELD_LEVEL,
  STAFF_MANAGE,
  buildReach,
  holdsCorporateRole,
  inspiredrevBeyond,
  reachesAnything,
  refuseGrant,
  type ActorGrant,
} from '../src/auth/delegation.ts';
import { firewallViolations, type Scope } from '../src/auth/scope.ts';

const perms = (roleKey: string) => ROLES.find((r) => r.key === roleKey)!.permissions;
const gmAt = (propertyId: string): ActorGrant => ({ roleKey: 'gm', permissions: perms('gm'), propertyIds: [propertyId] });
const regional = (groupId: string, members: string[]): ActorGrant => ({
  roleKey: 'regional_gm',
  permissions: perms('regional_gm'),
  propertyIds: members,
  groupId,
});

describe('GM and regional GM console access (docs/01 §2.10)', () => {
  test('a GM holds staff.manage; a regional GM is group-only and carries nothing capped', () => {
    assert.ok(perms('gm').includes(STAFF_MANAGE));
    const rg = ROLES.find((r) => r.key === 'regional_gm')!;
    assert.deepEqual(rg.assignableAt, ['group']);
    const caps = rg.permissions.map((k) => {
      const p = PERMISSIONS.find((x) => x.key === k)!;
      return { key: p.key, scopeMax: p.scopeMax as Scope };
    });
    assert.deepEqual(firewallViolations(caps, 'group'), []);
  });

  test('staff.manage can never be held portfolio-wide — that is people.manage', () => {
    const p = PERMISSIONS.find((x) => x.key === STAFF_MANAGE)!;
    assert.deepEqual(firewallViolations([{ key: p.key, scopeMax: p.scopeMax as Scope }], 'portfolio').length, 1);
  });

  test('every field role exists, and no corporate seat is one', () => {
    for (const k of Object.keys(FIELD_LEVEL)) assert.ok(ROLES.some((r) => r.key === k), k);
    for (const k of ['owner', 'registrar', 'viewer', 'property_admin', 'property_owner', 'revenue_manager', 'sales']) {
      assert.equal(FIELD_LEVEL[k], undefined, k);
    }
  });

  test('a GM reaches their own hotel and nothing else', () => {
    const reach = buildReach([gmAt('p1')]);
    assert.ok(reachesAnything(reach));
    assert.equal(refuseGrant(reach, { roleKey: 'front_desk', scope: 'property', propertyId: 'p1' }), null);
    assert.match(refuseGrant(reach, { roleKey: 'front_desk', scope: 'property', propertyId: 'p2' })!, /outside/);
  });

  test('a GM grants at or below GM, never above, never a corporate seat', () => {
    const reach = buildReach([gmAt('p1')]);
    for (const k of ['property_readonly', 'housekeeping', 'front_desk', 'auditor', 'property_revenue_manager', 'director_of_sales', 'gm']) {
      assert.equal(refuseGrant(reach, { roleKey: k, scope: 'property', propertyId: 'p1' }), null, k);
    }
    assert.match(refuseGrant(reach, { roleKey: 'regional_gm', scope: 'group', groupId: 'g1' })!, /group you look after/);
    assert.match(refuseGrant(reach, { roleKey: 'property_admin', scope: 'property', propertyId: 'p1' })!, /Only MHG corporate/);
    assert.match(refuseGrant(reach, { roleKey: 'owner', scope: 'portfolio' })!, /Only MHG corporate/);
    assert.match(refuseGrant(reach, { roleKey: 'viewer', scope: 'property', propertyId: 'p1' })!, /Only MHG corporate/);
  });

  test('a regional GM reaches every hotel in the group, and the group itself', () => {
    const reach = buildReach([regional('g1', ['p1', 'p2'])]);
    assert.equal(refuseGrant(reach, { roleKey: 'gm', scope: 'property', propertyId: 'p2' }), null);
    assert.equal(refuseGrant(reach, { roleKey: 'regional_gm', scope: 'group', groupId: 'g1' }), null);
    assert.match(refuseGrant(reach, { roleKey: 'gm', scope: 'property', propertyId: 'p3' })!, /outside/);
    assert.match(refuseGrant(reach, { roleKey: 'regional_gm', scope: 'group', groupId: 'g2' })!, /group you look after/);
  });

  test('the level is decided where the grant lands', () => {
    // GM at p1, regional over g1 = {p2}: regional level at p2 only.
    const reach = buildReach([gmAt('p1'), regional('g1', ['p2'])]);
    assert.equal(reach.properties.get('p1'), FIELD_LEVEL['gm']);
    assert.equal(reach.properties.get('p2'), FIELD_LEVEL['regional_gm']);
  });

  test('grants without staff.manage reach nothing', () => {
    const reach = buildReach([{ roleKey: 'front_desk', permissions: perms('front_desk'), propertyIds: ['p1'] }]);
    assert.equal(reachesAnything(reach), false);
    assert.match(refuseGrant(reach, { roleKey: 'housekeeping', scope: 'property', propertyId: 'p1' })!, /outside/);
  });

  test('InspiredREV: only what the actor holds there', () => {
    assert.deepEqual(inspiredrevBeyond(['rates.view'], ['rates.view', 'rates.edit']), []);
    assert.deepEqual(inspiredrevBeyond(['rates.view', 'yield.edit'], ['rates.view']), ['yield.edit']);
  });

  test('a GM is not corporate; a viewer is', () => {
    const ownedBy = new Map(PERMISSIONS.map((p) => [p.key, p.ownedBy]));
    const asGrant = (k: string) => ({ permissions: perms(k).map((key) => ({ key, ownedBy: ownedBy.get(key) ?? '' })) });
    assert.equal(holdsCorporateRole([asGrant('gm')]), false);
    assert.equal(holdsCorporateRole([asGrant('regional_gm')]), false);
    assert.equal(holdsCorporateRole([asGrant('viewer')]), true);
    assert.equal(holdsCorporateRole([asGrant('gm'), asGrant('registrar')]), true);
  });
});
