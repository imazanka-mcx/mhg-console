/**
 * The corporate contract — MHG Console → consumer (mhg-console docs/01 §3.2).
 *
 * THIS FILE IS SHARED VERBATIM, like src/shell/contract.ts. The canonical copy
 * lives in mhg-console/src/corporate/contract.ts; mhotels-inspire and
 * mhg-inspiredrev each carry an identical copy at
 * src/lib/registry/corporate.ts. Change the canonical one, bump
 * CORPORATE_CONTRACT if a shape changed incompatibly, copy it over, and let
 * test/contract-copies.test.ts diff the three.
 *
 * Constraints, so all three repos load it as-is: no imports at all, erasable
 * TypeScript only, no runtime dependencies. Signing is the shell contract's
 * (signBody / verifyBody with the subscription secret), so this file carries
 * only shapes.
 *
 * What it is for. Every above-property action happens in the console (Maz,
 * 2026-12-12), but the records stay with the app that runs them: room types
 * and the coding standard in Inspire, rate programs and waivers in
 * InspiredREV. The console is the screen; it reads and changes those records
 * through one signed call per action. Hotels keep selling when the console is
 * down — only corporate decisions wait (R2).
 *
 * One call = one POST of a CorporateCall to the consumer's
 * /api/registry/v1/corporate, answered with a CorporateReply. Reads go the same
 * way, so nothing corporate is reachable without the signature.
 */

export const CORPORATE_CONTRACT = 1;

/** Next to the shell receiver on every consumer. */
export function corporateUrlFor(shellUrl: string): string {
  return shellUrl.replace(/\/shell\/?$/, '/corporate');
}

/** Who in the console is acting. The consumer maps personId to its own
 *  account through the people stream when it can, and records all three in its
 *  audit log either way. */
export interface CorporateActor {
  personId: string;
  name: string;
  email: string;
}

export interface CorporateCall {
  contract: number;
  op: string;
  actor: CorporateActor;
  args: Record<string, unknown>;
}

export type CorporateReply<T = unknown> = { ok: true; data: T } | { ok: false; error: string };

/** Why a value is not a corporate call, or null if it is one. */
export function corporateCallProblem(value: unknown): string | null {
  if (!value || typeof value !== 'object') return 'not an object';
  const v = value as Record<string, unknown>;
  if (v['contract'] !== CORPORATE_CONTRACT) return `unknown contract ${String(v['contract'])}`;
  if (typeof v['op'] !== 'string' || !v['op']) return 'op missing';
  const actor = v['actor'] as Record<string, unknown> | undefined;
  if (!actor || typeof actor !== 'object') return 'actor missing';
  for (const k of ['personId', 'name', 'email']) {
    if (typeof actor[k] !== 'string' || !actor[k]) return `actor.${k} missing`;
  }
  if (!v['args'] || typeof v['args'] !== 'object' || Array.isArray(v['args'])) return 'args is not an object';
  return null;
}

// ── Inspire: room types and the coding standard ────────────────────────────
//
// Room types still come only from Inspire (InspiredREV Phase 1). The console
// decides property requests, edits and onboards room types, and keeps the
// coding standard; Inspire validates and writes.

export const ROOM_TYPE_OPS = {
  /** args { status: 'pending' | 'decided' } → RoomTypeRequestView[] */
  requests: 'roomTypes.requests',
  /** args { requestId, decision: 'approve' | 'reject', note } → Done */
  decide: 'roomTypes.decide',
  /** args { propertyId } (registry id) → PropertyRoomTypes */
  property: 'roomTypes.property',
  /** args { propertyId, roomTypeId?, ...RoomTypeFields, rationale } → Done.
   *  No roomTypeId = onboard a new type; with one = corporate edit. */
  save: 'roomTypes.save',
  /** args { roomTypeId, grandfathered: boolean } → Done */
  grandfather: 'roomTypes.grandfather',
  /** args {} → CodingStandardView */
  coding: 'coding.get',
  /** args { position: number, letter, meaning } → Done */
  codingSave: 'coding.saveValue',
  /** args { position: number, letter, active: boolean } → Done */
  codingActive: 'coding.setActive',
} as const;

export interface Done {
  message: string;
}

export interface RoomTypeFields {
  code: string;
  name: string;
  baseOccupancy: number;
  maxOccupancy: number;
  bedConfig: string;
  displayOrder: number;
  crsShort: string;
  crs1: string;
  crs2: string;
  crs3: string;
}

export interface RoomTypeView extends RoomTypeFields {
  id: string;
  status: 'active' | 'discontinued';
  grandfathered: boolean;
  rooms: number;
}

export interface RoomTypeRequestView extends RoomTypeFields {
  id: string;
  type: 'add' | 'modify' | 'discontinue';
  status: 'pending' | 'approved' | 'rejected';
  /** Registry propertyId, or null for a house outside the MHG flags. */
  propertyId: string | null;
  propCode: string;
  propertyName: string;
  rationale: string;
  /** The room type a modify or discontinue changes, as it is now. */
  current: RoomTypeView | null;
  submittedBy: string;
  createdAt: string;
  reviewedBy: string;
  reviewNote: string;
  decidedAt: string | null;
}

export interface PropertyRoomTypes {
  /** False when Inspire has not stood this property up yet: no room types exist. */
  stoodUp: boolean;
  propCode: string;
  name: string;
  roomTypes: RoomTypeView[];
  pending: RoomTypeRequestView[];
}

export interface CodingStandardView {
  positions: {
    position: number;
    name: string;
    required: boolean;
    description: string;
    values: { letter: string; meaning: string; active: boolean }[];
  }[];
}

// ── InspiredREV: chain and brand rate programs, and their waivers ──────────
//
// Programs and waivers stay InspiredREV's records, next to the engine that
// turns a program into a rate plan at every enrolled hotel. The console writes
// programs and decides waivers; a hotel still asks for a waiver (opt out, or
// alter) from InspiredREV's Rates page and can withdraw it there.

export const PROGRAM_OPS = {
  /** args {} → ProgramsOverview */
  list: 'programs.list',
  /** args { programId } → ProgramDetail */
  detail: 'programs.detail',
  /** args ProgramInput → Done. No programId = a new program. */
  save: 'programs.save',
  /** args {} → WaiverView[] (pending only) */
  waivers: 'waivers.pending',
  /** args { waiverId, decision: 'approve' | 'deny', note } → Done */
  decide: 'waivers.decide',
  /** args { enrollmentId, note } → Done. The hotel follows the program as written again. */
  revoke: 'enrollments.revoke',
  /** args { enrollmentId } → Done. Keep an alteration approved against an older version. */
  keep: 'enrollments.keep',
} as const;

export type ProgramKind = 'bar' | 'derived' | 'independent' | 'package';
export type Rounding = 'none' | 'nearest_100' | 'end_99';

/** How a derived program prices off each hotel's BAR. `value` is cents for
 *  offset, basis points for percent (−1250 = 12.50% off). */
export interface DerivationInput {
  mode: 'offset' | 'percent';
  value: number;
  floorCents: number | null;
  ceilingCents: number | null;
  rounding: Rounding;
}

export interface ProgramInput {
  programId?: string;
  /** Code, scope, brand and kind are fixed once a program exists. */
  code: string;
  name: string;
  scope: 'chain' | 'brand';
  brandCode: string | null;
  kind: ProgramKind;
  status: 'active' | 'discontinued';
  derivation: DerivationInput | null;
  sellStart: string | null;
  sellEnd: string | null;
  displayOrder: number;
}

export interface ProgramView {
  id: string;
  code: string;
  name: string;
  scope: 'chain' | 'brand';
  brandCode: string | null;
  brandName: string | null;
  kind: ProgramKind;
  status: 'active' | 'discontinued';
  derivation: DerivationInput | null;
  /** "BAR −12.00%", or "Independent: hotel loads values". */
  price: string;
  sellStart: string | null;
  sellEnd: string | null;
  displayOrder: number;
  version: number;
  counts: { enrolled: number; optedOut: number; altered: number };
}

export interface ProgramsOverview {
  programs: ProgramView[];
  brands: { code: string; name: string }[];
  pendingWaivers: number;
}

export interface EnrollmentView {
  id: string;
  propCode: string;
  propertyName: string;
  /** Registry propertyId, or null for a property outside the registry. */
  propertyId: string | null;
  status: 'enrolled' | 'opted_out' | 'altered';
  inScope: boolean;
  /** One line, e.g. "BAR −15.00%; sells 2027-01-01 → …". Empty unless altered. */
  alteration: string;
  /** Altered against an older version of the program: corporate should look again. */
  needsReview: boolean;
  latestWaiver: { kind: 'opt_out' | 'alteration'; status: string; note: string } | null;
}

export interface ProgramDetail {
  program: ProgramView;
  enrollments: EnrollmentView[];
}

export interface WaiverView {
  id: string;
  kind: 'opt_out' | 'alteration';
  programId: string;
  programCode: string;
  programName: string;
  propCode: string;
  propertyName: string;
  /** What the alteration asks for, in one line. Empty for an opt-out. */
  requested: string;
  reason: string;
  requestedBy: string;
  createdAt: string;
}

// ── CNR partner companies: one master list ──────────────────────────────────
//
// InspiredREV's partner registry is the one master list of chain-wide (CNR)
// companies (Maz, 2026-12-12), and the console is where it is edited. Every
// save goes to InspiredREV first, then to Inspire (which keeps one global
// company row that every hotel books against), and then InspiredREV links its
// record to that Inspire row at every hotel. Each step can be repeated
// safely, so a failed step is fixed by saving or syncing again.
//
// The direct-bill firewall still holds (mhg-inspiredrev docs/01 §3): InspiredREV
// never receives commission or an address, and nothing here carries direct
// bill, a credit limit or any receivable. Those stay with each hotel in
// Inspire. The one receivable fact allowed is the pastDue120 count.
// Local (LNR) companies stay with each hotel.

export const PARTNER_OPS = {
  /** InspiredREV. args {} → CnrView[] */
  list: 'partners.list',
  /** InspiredREV. args CnrInput → CnrSaved */
  save: 'partners.save',
  /** InspiredREV. args { companyId, inspireCompanyId } → Done. Links at every hotel. */
  link: 'partners.link',
  /** Inspire. args {} → InspireCnrView[] (every global company) */
  inspireList: 'cnr.list',
  /** Inspire. args InspireCnrInput → InspireCnrSaved */
  inspireUpsert: 'cnr.upsert',
} as const;

export type PartnerType = 'corporate' | 'travel_agent' | 'wholesaler_ota' | 'group_other';

/** What the master list holds about a CNR company. */
export interface CnrFields {
  name: string;
  type: PartnerType;
  /** Contract, IATA or account number. Used to match records, so keep it stable. */
  accountNo: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  notes: string;
  active: boolean;
}

export interface CnrInput extends CnrFields {
  /** Absent = a new company. */
  companyId?: string;
}

export interface CnrView extends CnrFields {
  id: string;
  /** The Inspire company this record is linked to, if any hotel has a link. */
  inspireCompanyId: string | null;
  /** Hotels with an Inspire key, and how many of them are linked to inspireCompanyId. */
  hotels: number;
  linked: number;
  /** Hotels where Inspire reports an item 120+ days past due. */
  pastDue120: number;
}

export interface CnrSaved extends Done {
  companyId: string;
  inspireCompanyId: string | null;
}

/** The address and commission live only in Inspire. */
export interface InspireOnlyFields {
  address: { line: string; city: string; state: string; postal: string };
  /** Travel-agent commission in basis points (1000 = 10%), or null for none. */
  commissionBps: number | null;
}

export interface InspireCnrInput extends CnrFields, InspireOnlyFields {
  /** The master record's id. Inspire keeps it on its row, so a repeat finds the same row. */
  revCompanyId: string;
  /** Adopt this existing Inspire global company, when there is one to keep. */
  inspireCompanyId?: string;
}

export interface InspireCnrView extends CnrFields, InspireOnlyFields {
  id: string;
  revCompanyId: string | null;
}

export interface InspireCnrSaved extends Done {
  inspireCompanyId: string;
}
