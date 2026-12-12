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
