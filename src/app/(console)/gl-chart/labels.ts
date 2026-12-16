/** The journal roles an account can hold, one account each. */
export const GL_ROLES: [string, string][] = [
  ['', 'None'],
  ['guest_ledger', 'Guest ledger (the plug)'],
  ['city_ledger', 'City ledger / A/R'],
  ['deposit_ledger', 'Advance deposits'],
  ['undeposited_funds', 'Undeposited funds'],
  ['bank', 'Operating bank'],
  ['suspense', 'Suspense'],
  ['commission_payable', 'Commission payable'],
];

export const ROLE_LABEL: Record<string, string> = Object.fromEntries(GL_ROLES);
