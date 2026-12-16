'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { requirePeopleAuthority } from '../../../../auth/actor.ts';
import { ROLES } from '../../../../auth/catalog.ts';
import { DownstreamChoiceError } from '../../../../auth/consumer-roles.ts';
import { downstreamFromForm } from '../../../../people/grant-form.ts';
import { ScopeViolation, SCOPES } from '../../../../auth/scope.ts';
import { assertMayGrant, assertMayManagePerson, assertMayTouchGrant, DelegationRefusal } from '../../../../people/delegate.ts';
import { changeGrant, resetPassword, setStatus, updateProfile, type StatusChange } from '../../../../people/manage.ts';

/**
 * Editing one person (docs/01 §2.5). Corporate (people.manage) may change
 * anyone; a GM or regional GM (staff.manage) only the people and grants at the
 * hotels they look after, and never above their own level (§2.10).
 */

export type PersonState = { error?: string; ok?: string; tempPassword?: string };

const manager = requirePeopleAuthority;

function message(err: unknown): string {
  if (err instanceof ScopeViolation) {
    return `${err.message} — above-property has no oversight of direct billables (docs/29 §3).`;
  }
  if (err instanceof DownstreamChoiceError || err instanceof DelegationRefusal) return err.message;
  return err instanceof Error ? err.message : 'That did not work.';
}

const Change = z.object({
  grantId: z.string().min(1),
  roleKey: z.enum(ROLES.map((r) => r.key) as [string, ...string[]]),
  scope: z.enum(SCOPES as unknown as [string, ...string[]]),
  scopeRef: z.string().trim().max(64).optional(),
  reason: z.string().trim().min(1, 'Say why — this is the audit trail.').max(280),
});

export async function changeGrantAction(_prev: PersonState, form: FormData): Promise<PersonState> {
  const who = await manager();
  if (!who) return { error: 'You are not permitted to change access.' };
  const { actor, auth } = who;

  const parsed = Change.safeParse({
    grantId: form.get('grantId') ?? '',
    roleKey: form.get('roleKey') ?? '',
    scope: form.get('scope') ?? 'portfolio',
    scopeRef: form.get('scopeRef') || undefined,
    reason: form.get('reason') ?? '',
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the form.' };
  const input = parsed.data;

  const scope = input.scope as 'portfolio' | 'group' | 'property';

  try {
    const choices = downstreamFromForm(form, input.roleKey, scope);
    await assertMayTouchGrant(auth, input.grantId);
    await assertMayGrant(auth, { roleKey: input.roleKey, scope, scopeRef: input.scopeRef ?? null, ...choices });
    await changeGrant(input.grantId, {
      roleKey: input.roleKey,
      scope,
      scopeRef: input.scopeRef ?? null,
      grantedById: actor.id,
      reason: input.reason,
      ...choices,
    });
  } catch (err) {
    return { error: message(err) };
  }
  revalidatePath('/people');
  revalidatePath(`/people/${String(form.get('personId') ?? '')}`);
  return { ok: 'Access changed. Inspire and InspiredREV pick it up at the person’s next sign-in.' };
}

const Profile = z.object({
  personId: z.string().min(1),
  name: z.string().trim().min(1, 'A name is required.').max(120),
  email: z.string().trim().toLowerCase().email('That does not look like an email address.'),
});

export async function updateProfileAction(_prev: PersonState, form: FormData): Promise<PersonState> {
  const who = await manager();
  if (!who) return { error: 'You are not permitted to edit people.' };
  const { actor, auth } = who;
  const parsed = Profile.safeParse({
    personId: form.get('personId') ?? '',
    name: form.get('name') ?? '',
    email: form.get('email') ?? '',
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the form.' };
  try {
    await assertMayManagePerson(auth, parsed.data.personId);
    await updateProfile(parsed.data.personId, parsed.data, actor.id);
  } catch (err) {
    return { error: message(err) };
  }
  revalidatePath('/people');
  revalidatePath(`/people/${parsed.data.personId}`);
  return { ok: 'Saved. The email is their sign-in name in all three apps.' };
}

export async function setStatusAction(_prev: PersonState, form: FormData): Promise<PersonState> {
  const who = await manager();
  if (!who) return { error: 'You are not permitted to change a person’s status.' };
  const { actor, auth } = who;
  const personId = String(form.get('personId') ?? '');
  const change = String(form.get('change') ?? '') as StatusChange;
  if (!['suspend', 'reactivate', 'offboard'].includes(change)) return { error: 'Unknown change.' };
  try {
    await assertMayManagePerson(auth, personId);
    await setStatus(personId, change, actor.id, String(form.get('reason') ?? ''));
  } catch (err) {
    return { error: message(err) };
  }
  revalidatePath('/people');
  revalidatePath(`/people/${personId}`);
  return {
    ok:
      change === 'suspend'
        ? 'Suspended. Grants are kept; sign-in is refused everywhere from their next attempt.'
        : change === 'reactivate'
          ? 'Reactivated with the grants they had.'
          : 'Offboarded. Every grant is closed and the record is kept.',
  };
}

export async function resetPasswordAction(_prev: PersonState, form: FormData): Promise<PersonState> {
  const who = await manager();
  if (!who) return { error: 'You are not permitted to reset passwords.' };
  const { actor, auth } = who;
  const personId = String(form.get('personId') ?? '');
  try {
    await assertMayManagePerson(auth, personId);
    const tempPassword = await resetPassword(personId, actor.id);
    revalidatePath(`/people/${personId}`);
    return { ok: 'Password reset in all three apps.', tempPassword };
  } catch (err) {
    return { error: message(err) };
  }
}
