import { roleByKey } from '../auth/catalog.ts';
import {
  CONSUMERS,
  NO_ACCESS,
  OPEN_CONSUMERS,
  inspiredrevRoleFor,
  type Consumer,
} from '../auth/consumer-roles.ts';
import type { Scope } from '../auth/scope.ts';

/** The field names GrantFields posts, kept here so the form and its reader agree. */
export const ACCESS_FIELD = 'inspiredrev_access';
/** Posted with the checkboxes, so ticking none reads as "no access" rather than "not asked". */
export const ACCESS_MARKER = 'inspiredrev_access_form';

/**
 * The downstream choices a grant form made (docs/01 §2.7), ready for
 * grantAccess. Inspire is a picker posted as `downstream_inspire`. InspiredREV
 * is a checkbox list of accesses, turned here into the one role InspiredREV
 * holds — on the server, from the ticks, so the checkboxes are the record of
 * what was asked and nothing the browser computed is trusted.
 *
 * Throws DownstreamChoiceError for a tick that does not exist or does not fit
 * the scope; callers report it like any other refusal.
 */
export function downstreamFromForm(
  form: Pick<FormData, 'get' | 'getAll'>,
  roleKey: string,
  scope: Scope,
): Partial<Record<Consumer, string>> {
  const out: Partial<Record<Consumer, string>> = {};

  for (const consumer of CONSUMERS) {
    if (OPEN_CONSUMERS.includes(consumer)) continue;
    const v = String(form.get(`downstream_${consumer}`) ?? '').trim();
    if (v) out[consumer] = v;
  }

  if (form.get(ACCESS_MARKER) !== null) {
    const ticked = form.getAll(ACCESS_FIELD).map((v) => String(v));
    const role = inspiredrevRoleFor(ticked, {
      preferred: roleByKey(roleKey)?.links.inspiredrev?.role,
      scope,
    });
    out.inspiredrev = role ?? NO_ACCESS;
  }

  return out;
}
