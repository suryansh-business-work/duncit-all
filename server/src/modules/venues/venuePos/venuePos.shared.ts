import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { sanitizeEventData } from '@modules/finance/failedPayment/paymentEvent.service';
import { EntityIdCounterModel } from '@modules/venues/entityIdCounter';
import { requireVenueActor, type VenueActor } from '@modules/venues/venueDevice/venueDevice.actor';
import { VENUE_DEVICE_FORBIDDEN, type VenueDevicePower } from '@modules/venues/venueDevice/venueDevice.constants';
import { logs } from '@observability/log';
import { POS_ERROR, POS_LOG } from './venuePos.constants';
import { PosMathError } from './venuePos.math';
import { VenuePosEventModel, type PosEventType } from './venuePosEvent.model';
import { VenueRegisterModel, type IVenueRegister } from './venueRegister.model';
import { VenueShiftModel, type IVenueShift } from './venueShift.model';

/** What every POS service shares: its refusals, the actor, the audit trail, numbering and the till it runs on. */

export type { VenueActor };

export function fail(code: string, message: string): never {
  throw new GraphQLError(message, { extensions: { code } });
}

/** A field-level refusal, shaped like parseInput's: the message, and `fields` naming where. */
export function badField(field: string, message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', errors: [message], fields: { [field]: message } } });
}

export const notFound = (what: string): never => fail('NOT_FOUND', `${what} not found`);

export const conflict = (message = 'This bill changed on another screen. Open it again and retry.'): never =>
  fail(POS_ERROR.conflict, message);

/** Run the shared money math, turning its refusal into a field-level BAD_USER_INPUT. */
export function money<T>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    if (error instanceof PosMathError) return badField(error.field, error.message);
    throw error;
  }
}

export const oid = (value: string | Types.ObjectId): Types.ObjectId => (typeof value === 'string' ? new Types.ObjectId(value) : value);

/** A client operation id: what makes every create and change safe to retry. */
export const opIdField = z
  .string({ error: 'Send a client operation id' })
  .trim()
  .regex(/^[\w.:-]{8,80}$/, { message: 'Send a client operation id of 8 to 80 letters, digits, - _ . or :' });

export const isDuplicateKey = (error: unknown): boolean => (error as { code?: unknown } | null)?.code === 11000;

/** The actor for a venue; a device must hold at least one of `power`. */
export const posActor = (ctx: GraphQLContext, venueId: string | Types.ObjectId, session: string | null | undefined, power: VenueDevicePower) =>
  requireVenueActor(ctx, venueId, session, power);

/** One audit row. Best effort: the trail describes the money, it is never part of it. */
export async function recordPosEvent(input: {
  venueId: Types.ObjectId;
  orderId?: Types.ObjectId | null;
  shiftId?: Types.ObjectId | null;
  type: PosEventType;
  actor: VenueActor | null;
  approvedByStaffId?: Types.ObjectId | null;
  data?: Record<string, unknown>;
  dedupeKey?: string | null;
}): Promise<void> {
  const actor = input.actor;
  try {
    await VenuePosEventModel.create({
      venue_id: input.venueId,
      order_id: input.orderId ?? null,
      shift_id: input.shiftId ?? null,
      type: input.type,
      actor: {
        kind: actor?.kind ?? 'SYSTEM',
        label: actor?.label ?? 'System',
        device_id: actor?.deviceId ?? '',
        user_id: actor?.userId ?? '',
        approved_by_staff_id: input.approvedByStaffId ? input.approvedByStaffId.toHexString() : '',
      },
      data: sanitizeEventData(input.data),
      dedupe_key: input.dedupeKey ?? null,
    });
  } catch (error) {
    if (isDuplicateKey(error)) return;
    logs.server.warn(POS_LOG, 'recordPosEvent', { error, type: input.type, venueId: input.venueId.toHexString() });
  }
}

/** The venue's next number in one of its own sequences ("#033", "KOT 061"). One atomic counter per venue and kind. */
export async function nextVenueNo(kind: 'pos_order' | 'pos_kot', venueId: Types.ObjectId): Promise<number> {
  const doc = await EntityIdCounterModel.findOneAndUpdate(
    { singleton_key: `${kind}_${venueId.toHexString()}` },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return doc.seq;
}

export const orderNoOf = (seq: number) => `#${String(seq).padStart(3, '0')}`;
export const kotNoOf = (seq: number) => `KOT ${String(seq).padStart(3, '0')}`;

/**
 * A register of the venue the actor may ring on. A REGISTER device rings only
 * on the register it is bound to; the manager's phone and the owner on any.
 */
export async function registerFor(actor: VenueActor, registerId: string | Types.ObjectId): Promise<IVenueRegister> {
  const register = await VenueRegisterModel.findOne({ _id: oid(registerId), venue_id: oid(actor.venueId), active: true });
  if (!register) return notFound('Register');
  if (actor.kind === 'DEVICE' && actor.role === 'REGISTER' && register.device_id?.toHexString() !== actor.deviceId) {
    fail(VENUE_DEVICE_FORBIDDEN, 'This device is not this register');
  }
  return register;
}

/** The shift open on a register right now — money is only ever taken into an open drawer. */
export async function openShiftOf(registerId: Types.ObjectId): Promise<IVenueShift> {
  const shift = await VenueShiftModel.findOne({ register_id: registerId, status: 'OPEN' });
  return shift ?? fail(POS_ERROR.shiftRequired, 'Open a shift on this register first');
}

export const iso = (date: Date | null | undefined): string | null => (date ? date.toISOString() : null);
