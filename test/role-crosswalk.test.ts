import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { PERMISSIONS, ROLES } from '../src/auth/catalog.ts';
import {
  CONSUMERS,
  CONSUMER_ROLES,
  DownstreamChoiceError,
  INSPIREDREV_MODULES,
  INSPIREDREV_PERMISSIONS,
  INSPIREDREV_ROLE_ACCESS,
  INSPIREDREV_TICKS,
  NO_ACCESS,
  allowedRoles,
  describeInspiredrevAccess,
  downstreamAccessFor,
  expandInspiredrevAccess,
  inspiredrevAccessOf,
  inspiredrevChoice,
  inspiredrevRoleFor,
  consumerRole,
  resolveDownstream,
  validateLinks,
  type LinkableRole,
} from '../src/auth/consumer-roles.ts';

describe('the role crosswalk rules (docs/01 §2.7)', () => {
  const base: LinkableRole = { key: 'r', assignableAt: ['property'], permissions: [], links: {} };

  test('a link to a role the consumer does not have is an error', () => {
    const f = validateLinks([{ ...base, links: { inspire: { role: 'night_manager' } } }]);
    assert.equal(f.length, 1);
    assert.equal(f[0]!.level, 'error');
    assert.match(f[0]!.message, /no role "night_manager"/);
  });

  test('a property grant can never become corporate authority', () => {
    const f = validateLinks([
      { ...base, assignableAt: ['portfolio', 'property'], links: { inspire: { role: 'corporate_viewer' } } },
    ]);
    assert.equal(f.length, 1);
    assert.match(f[0]!.message, /held org-wide/);
  });

  test('…while a portfolio-only role may link to an org-tier role', () => {
    const f = validateLinks([
      { ...base, assignableAt: ['portfolio'], links: { inspire: { role: 'corporate_viewer' } } },
    ]);
    assert.deepEqual(f, []);
  });

  test('a console role must hold what its consumer role carries', () => {
    // Inspire's gm manages A/R. A console role without ar.manage linking to
    // it would hand out A/R authority the console's firewall never saw.
    const f = validateLinks([
      { ...base, permissions: ['ar.view', 'folio.post'], links: { inspire: { role: 'gm' } } },
    ]);
    assert.equal(f.length, 1);
    assert.equal(f[0]!.level, 'error');
    assert.match(f[0]!.message, /carries ar\.manage/);
  });

  test('a declared exception turns that error into a listed exception', () => {
    const f = validateLinks([
      { ...base, links: { inspire: { role: 'front_desk', exception: 'because' } } },
    ]);
    assert.equal(f.length, 1);
    assert.equal(f[0]!.level, 'exception');
    assert.match(f[0]!.message, /because/);
  });

  test('an exception that is no longer needed is an error, so none outlive their reason', () => {
    const f = validateLinks([
      { ...base, links: { inspire: { role: 'housekeeping', exception: 'stale' } } },
    ]);
    assert.equal(f.length, 1);
    assert.equal(f[0]!.level, 'error');
    assert.match(f[0]!.message, /no longer needed/);
  });

  test('no link means nothing to check — no access in that app', () => {
    assert.deepEqual(validateLinks([base]), []);
  });

  test('every allowed role is checked, not just the default', () => {
    // A choice must not be a way around the firewall: offering Inspire gm as
    // an alternative to readonly needs the same permissions as defaulting to it.
    const f = validateLinks([{ ...base, links: { inspire: { role: 'readonly', also: ['gm'] } } }]);
    assert.equal(f.length, 1);
    assert.match(f[0]!.message, /inspire gm carries/);
  });

  test('a link that lists a role twice is an error', () => {
    const f = validateLinks([{ ...base, links: { inspiredrev: { role: 'readonly', also: ['readonly'] } } }]);
    assert.ok(f.some((x) => /lists a role twice/.test(x.message)));
  });
});

describe('what a grant becomes downstream', () => {
  const gm = ROLES.find((r) => r.key === 'gm')!;
  const frontDesk = ROLES.find((r) => r.key === 'front_desk')!;

  test('no choice means the defaults', () => {
    assert.deepEqual(resolveDownstream(gm), { inspire: 'gm', inspiredrev: 'revenue_manager' });
  });

  test('an allowed choice is taken', () => {
    assert.deepEqual(resolveDownstream(gm, { inspiredrev: 'readonly' }), {
      inspire: 'gm',
      inspiredrev: 'readonly',
    });
  });

  test('an Inspire choice the link does not allow is refused', () => {
    assert.throws(() => resolveDownstream(gm, { inspire: 'corporate_admin' }), DownstreamChoiceError);
    assert.throws(() => resolveDownstream(gm, { inspire: 'front_desk' }), DownstreamChoiceError);
  });

  test('an Inspire choice for a role that does not reach it is refused', () => {
    const roleWithoutInspire = { key: 'x', links: { inspiredrev: { role: 'readonly' } } };
    assert.throws(() => resolveDownstream(roleWithoutInspire, { inspire: 'readonly' }), /no access in inspire/);
  });

  test('an app the role does not reach by default is absent, not empty', () => {
    assert.deepEqual(resolveDownstream(frontDesk), { inspire: 'front_desk' });
  });
});

describe('InspiredREV access is picked per grant, whatever the role', () => {
  const gm = ROLES.find((r) => r.key === 'gm')!;
  const frontDesk = ROLES.find((r) => r.key === 'front_desk')!;

  test('a front desk agent can be given rate authoring at their hotel', () => {
    assert.deepEqual(resolveDownstream(frontDesk, { inspiredrev: 'revenue_manager' }, 'property'), {
      inspire: 'front_desk',
      inspiredrev: 'revenue_manager',
    });
  });

  test('NO_ACCESS takes InspiredREV away from a role that has it by default', () => {
    assert.deepEqual(resolveDownstream(gm, { inspiredrev: NO_ACCESS }, 'property'), { inspire: 'gm' });
  });

  test('a role InspiredREV does not have is refused', () => {
    assert.throws(() => resolveDownstream(gm, { inspiredrev: 'night_manager' }, 'property'), DownstreamChoiceError);
  });

  test('InspiredREV admin sees every hotel, so it rides only a portfolio grant', () => {
    assert.throws(() => resolveDownstream(gm, { inspiredrev: 'admin' }, 'property'), /only given on a portfolio grant/);
    const viewer = ROLES.find((r) => r.key === 'viewer')!;
    assert.throws(() => resolveDownstream(viewer, { inspiredrev: 'admin' }, 'group'), DownstreamChoiceError);
    assert.equal(resolveDownstream(viewer, { inspiredrev: 'admin' }, 'portfolio').inspiredrev, 'admin');
  });

  test('opening InspiredREV to every role is safe: nothing there carries a permission or is org-wide', () => {
    for (const r of CONSUMER_ROLES.filter((x) => x.consumer === 'inspiredrev')) {
      assert.deepEqual(r.carries, [], `inspiredrev ${r.key} carries something`);
      assert.equal(r.tier, 'property', `inspiredrev ${r.key} is org-wide`);
    }
  });

  test('every InspiredREV role has its ticks, and every tick exists', () => {
    const roles = CONSUMER_ROLES.filter((x) => x.consumer === 'inspiredrev').map((r) => r.key).sort();
    assert.deepEqual(Object.keys(INSPIREDREV_ROLE_ACCESS).sort(), roles);
    for (const list of Object.values(INSPIREDREV_ROLE_ACCESS)) {
      for (const a of list) assert.ok(INSPIREDREV_TICKS.includes(a), `unknown access ${a}`);
    }
  });

  test('every module has a view and an edit, as InspiredREV names them', () => {
    for (const m of INSPIREDREV_MODULES) {
      assert.ok((INSPIREDREV_PERMISSIONS as readonly string[]).includes(`${m.key}.view`), `${m.key}.view`);
      assert.ok((INSPIREDREV_PERMISSIONS as readonly string[]).includes(`${m.key}.edit`), `${m.key}.edit`);
    }
  });

  test('every console role links Inspire, so a grant with no InspiredREV row still has rows', () => {
    // translate.ts falls back to the default only for a grant with no rows at
    // all. Unticking InspiredREV must not land there and come back as access.
    for (const role of ROLES) assert.ok(role.links.inspire, `${role.key} has no Inspire link`);
  });
});

describe('InspiredREV ticks → the list it enforces and the role it is sent with', () => {
  test('nothing ticked is no access', () => {
    assert.equal(inspiredrevRoleFor([]), null);
    assert.deepEqual(inspiredrevChoice([]), { role: null, access: [] });
  });

  test('ticks are made whole the way InspiredREV reads them', () => {
    assert.deepEqual(expandInspiredrevAccess(['yield.edit']), ['yield.view', 'yield.edit']);
    assert.deepEqual(expandInspiredrevAccess(['rates.edit']), ['rates.view', 'rates.edit', 'rates.partner', 'partners.view']);
    assert.deepEqual(expandInspiredrevAccess(['rates.partner']), ['rates.view', 'rates.partner', 'partners.view']);
    assert.deepEqual(expandInspiredrevAccess(['partners.edit', ' partners.edit ']), ['partners.view', 'partners.edit']);
  });

  test('the role sent with a list adds the least authority beyond it', () => {
    // A rates viewer is read-only, not sales: sales would add partner rate authoring.
    assert.equal(inspiredrevRoleFor(['rates.view']), 'readonly');
    assert.equal(inspiredrevRoleFor(['rates.partner']), 'sales');
    assert.equal(inspiredrevRoleFor(['inventory.edit']), 'revenue_manager');
    assert.equal(inspiredrevRoleFor(['administer'], { scope: 'portfolio' }), 'admin');
  });

  test('a tie goes to the console role’s default, so an Auditor stays an auditor', () => {
    assert.equal(inspiredrevRoleFor(['yield.view'], { preferred: 'auditor' }), 'auditor');
    assert.equal(inspiredrevRoleFor(['yield.view'], { preferred: 'revenue_manager' }), 'readonly');
  });

  test('a role’s own ticks give back that role', () => {
    for (const [role, ticks] of Object.entries(INSPIREDREV_ROLE_ACCESS)) {
      assert.equal(inspiredrevRoleFor(ticks, { preferred: role, scope: 'portfolio' }), role);
      assert.deepEqual(inspiredrevAccessOf(role), ticks);
    }
  });

  test('the list is exactly what was ticked, made whole; admin carries none', () => {
    assert.deepEqual(inspiredrevChoice(['inventory.edit', 'yield.view']), {
      role: 'revenue_manager',
      access: ['inventory.view', 'inventory.edit', 'yield.view'],
    });
    assert.deepEqual(inspiredrevChoice(['administer', 'yield.view'], { scope: 'portfolio' }), { role: 'admin', access: [] });
  });

  test('administer below portfolio is refused, and so is a tick that does not exist', () => {
    assert.throws(() => inspiredrevRoleFor(['administer'], { scope: 'property' }), DownstreamChoiceError);
    assert.throws(() => inspiredrevRoleFor(['edit_everything']), /no access called/);
  });

  test('only InspiredREV stores a list, never with admin or administer', () => {
    assert.deepEqual(downstreamAccessFor('inspiredrev', 'readonly', ['yield.view']), ['yield.view']);
    assert.deepEqual(downstreamAccessFor('inspiredrev', 'admin', ['yield.view']), []);
    assert.deepEqual(downstreamAccessFor('inspiredrev', undefined, ['yield.view']), []);
    assert.deepEqual(downstreamAccessFor('inspire', 'gm', []), []);
    assert.throws(() => downstreamAccessFor('inspire', 'gm', ['yield.view']), /takes a role/);
    assert.throws(() => downstreamAccessFor('inspiredrev', 'readonly', ['administer']), /admin role/);
  });

  test('the People page line names what each grant may do', () => {
    assert.equal(
      describeInspiredrevAccess(['inventory.edit', 'yield.view', 'rates.partner']),
      'edit inventory · view rates, yield, partner companies · partner rates',
    );
    assert.equal(describeInspiredrevAccess(['rates.edit']), 'edit rates · view partner companies');
  });
});

describe('the shipped crosswalk', () => {
  test('has no errors', () => {
    const errors = validateLinks(ROLES).filter((f) => f.level === 'error');
    assert.deepEqual(errors, []);
  });

  test('has exactly one exception: owner → Inspire corporate_admin (§2.6)', () => {
    const exceptions = validateLinks(ROLES).filter((f) => f.level === 'exception');
    assert.deepEqual(
      exceptions.map((f) => `${f.role}:${f.consumer}`),
      ['owner:inspire'],
    );
  });

  test('every console role reaches InspiredREV or Inspire — no role is console-only by accident', () => {
    for (const role of ROLES) {
      assert.ok(
        CONSUMERS.some((c) => role.links[c]),
        `${role.key} links to neither consumer`,
      );
    }
  });

  test('every role that can post or touch A/R in Inspire is property-only', () => {
    for (const role of ROLES) {
      const link = role.links.inspire;
      if (!link) continue;
      for (const key of allowedRoles(link)) {
        const target = consumerRole('inspire', key);
        if (!target || target.tier === 'org' || target.carries.length === 0) continue;
        assert.deepEqual(role.assignableAt, ['property'], `${role.key} → inspire ${target.key}`);
      }
    }
  });

  test('a GM is gm in Inspire, and revenue manager (or readonly) in InspiredREV', () => {
    const gm = ROLES.find((r) => r.key === 'gm')!;
    assert.deepEqual(allowedRoles(gm.links.inspire!), ['gm']);
    assert.deepEqual(allowedRoles(gm.links.inspiredrev!), ['revenue_manager', 'readonly']);
  });

  test('a property owner gets GM access in Inspire and never corporate authority', () => {
    const owner = ROLES.find((r) => r.key === 'property_owner')!;
    assert.deepEqual(allowedRoles(owner.links.inspire!), ['gm']);
    assert.deepEqual(allowedRoles(owner.links.inspiredrev!), ['readonly', 'revenue_manager']);
    assert.deepEqual(owner.assignableAt, ['property']);
    for (const key of allowedRoles(owner.links.inspire!)) {
      assert.notEqual(consumerRole('inspire', key)?.tier, 'org');
    }
  });

  test('only portfolio-only roles reach Inspire’s corporate roles', () => {
    for (const role of ROLES) {
      const link = role.links.inspire;
      if (!link) continue;
      if (allowedRoles(link).some((k) => consumerRole('inspire', k)?.tier === 'org')) {
        assert.deepEqual(role.assignableAt, ['portfolio'], role.key);
      }
    }
  });
});

describe('the consumer mirror', () => {
  test('keys are unique per consumer', () => {
    const seen = new Set<string>();
    for (const c of CONSUMER_ROLES) {
      const k = `${c.consumer}:${c.key}`;
      assert.ok(!seen.has(k), `duplicate ${k}`);
      seen.add(k);
    }
  });

  test('carries names only permissions in the catalog', () => {
    const known = new Set(PERMISSIONS.map((p) => p.key));
    for (const c of CONSUMER_ROLES) {
      for (const k of c.carries) assert.ok(known.has(k), `${c.consumer}:${c.key} carries unknown ${k}`);
    }
  });

  test('mirrors every role Inspire and InspiredREV define', () => {
    const keys = (consumer: string) =>
      CONSUMER_ROLES.filter((c) => c.consumer === consumer).map((c) => c.key).sort();
    assert.deepEqual(keys('inspire'), [
      'admin', 'auditor', 'corporate_admin', 'corporate_viewer', 'front_desk', 'gm',
      'housekeeping', 'readonly', 'revenue_manager', 'sales',
    ]);
    assert.deepEqual(keys('inspiredrev'), ['admin', 'auditor', 'readonly', 'revenue_manager', 'sales']);
  });

  test('Inspire sales ranks with gm and carries what gm carries', () => {
    const gm = consumerRole('inspire', 'gm');
    const sales = consumerRole('inspire', 'sales');
    assert.equal(sales?.rank, gm?.rank);
    assert.deepEqual(sales?.carries, gm?.carries);
  });

  test('Inspire auditor ranks with front_desk and posts, so the console auditor holds folio.post', () => {
    assert.equal(consumerRole('inspire', 'auditor')?.rank, consumerRole('inspire', 'front_desk')?.rank);
    assert.deepEqual(consumerRole('inspire', 'auditor')?.carries, ['ar.view', 'folio.post']);
    assert.deepEqual(validateLinks(ROLES).filter((f) => f.role === 'auditor'), []);
  });
});
