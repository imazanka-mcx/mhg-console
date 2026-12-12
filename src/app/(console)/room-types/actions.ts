'use server';

import { revalidatePath } from 'next/cache';

import { requirePermission } from '../../../auth/actor.ts';
import { callConsumer } from '../../../corporate/call.ts';
import { ROOM_TYPE_OPS, type Done } from '../../../corporate/contract.ts';

/**
 * Room-type actions (docs/01 §3.2).
 *
 * Corporate decides and edits here; Inspire holds the records and does the
 * writing, through one signed call per action (src/corporate/call.ts). Inspire
 * validates against the coding standard and says why it refused, and that
 * sentence is what the form shows. Nothing is written in the console.
 */

export type RoomTypeState = { error?: string; ok?: string };

async function run(permission: string, op: string, args: Record<string, unknown>, paths: string[]): Promise<RoomTypeState> {
  let actor;
  try {
    actor = await requirePermission(permission);
  } catch {
    return { error: 'You don’t have permission to do that.' };
  }
  const reply = await callConsumer<Done>('inspire', op, actor, args);
  if (!reply.ok) return { error: reply.error };
  for (const p of paths) revalidatePath(p);
  return { ok: reply.data.message };
}

function text(form: FormData, key: string): string {
  return String(form.get(key) ?? '').trim();
}

function int(form: FormData, key: string): number {
  return Number.parseInt(text(form, key), 10);
}

export async function decideRequestAction(_prev: RoomTypeState, form: FormData): Promise<RoomTypeState> {
  const propertyId = text(form, 'propertyId');
  return run(
    'roomtypes.manage',
    ROOM_TYPE_OPS.decide,
    { requestId: text(form, 'requestId'), decision: text(form, 'decision'), note: text(form, 'note') },
    ['/room-types', ...(propertyId ? [`/portfolio/${propertyId}/room-types`] : [])],
  );
}

export async function saveRoomTypeAction(_prev: RoomTypeState, form: FormData): Promise<RoomTypeState> {
  const propertyId = text(form, 'propertyId');
  return run(
    'roomtypes.manage',
    ROOM_TYPE_OPS.save,
    {
      propertyId,
      roomTypeId: text(form, 'roomTypeId') || undefined,
      code: text(form, 'code'),
      name: text(form, 'name'),
      baseOccupancy: int(form, 'baseOccupancy'),
      maxOccupancy: int(form, 'maxOccupancy'),
      bedConfig: text(form, 'bedConfig'),
      displayOrder: int(form, 'displayOrder'),
      crsShort: text(form, 'crsShort'),
      crs1: text(form, 'crs1'),
      crs2: text(form, 'crs2'),
      crs3: text(form, 'crs3'),
      status: text(form, 'status') || undefined,
      rationale: text(form, 'rationale'),
    },
    [`/portfolio/${propertyId}/room-types`],
  );
}

export async function grandfatherAction(_prev: RoomTypeState, form: FormData): Promise<RoomTypeState> {
  return run(
    'roomtypes.manage',
    ROOM_TYPE_OPS.grandfather,
    { roomTypeId: text(form, 'roomTypeId'), grandfathered: text(form, 'grandfathered') === 'true' },
    [`/portfolio/${text(form, 'propertyId')}/room-types`],
  );
}

export async function saveCodeValueAction(_prev: RoomTypeState, form: FormData): Promise<RoomTypeState> {
  return run(
    'standards.manage',
    ROOM_TYPE_OPS.codingSave,
    { position: int(form, 'position'), letter: text(form, 'letter'), meaning: text(form, 'meaning') },
    ['/room-types/coding'],
  );
}

export async function setCodeValueActiveAction(_prev: RoomTypeState, form: FormData): Promise<RoomTypeState> {
  return run(
    'standards.manage',
    ROOM_TYPE_OPS.codingActive,
    { position: int(form, 'position'), letter: text(form, 'letter'), active: text(form, 'active') === 'true' },
    ['/room-types/coding'],
  );
}
