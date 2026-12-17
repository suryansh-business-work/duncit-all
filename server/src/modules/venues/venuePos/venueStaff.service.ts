import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { z } from 'zod';
import { idField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { logs } from '@observability/log';
import {
  POS_ERROR,
  POS_LIMITS,
  POS_LOG,
  POS_PIN_DIGITS,
  POS_PIN_LOCK_MINUTES,
  POS_PIN_MAX,
  POS_PIN_MAX_ATTEMPTS,
  POS_PIN_MIN,
  POS_STAFF_ROLES,
  type PosStaffRole,
} from './venuePos.constants';
import { fail, iso, notFound, oid, recordPosEvent, type VenueActor } from './venuePos.shared';
import { VenueStaffModel, type IVenueStaff } from './venueStaff.model';

/**
 * The venue's counter and kitchen people, and the one thing their PIN is for:
 * proving, on a shared register, that a particular manager (or the cashier
 * opening the till) is the one standing there. A PIN is only ever hashed,
 * never logged, never sent back, and a run of wrong ones locks that PIN.
 */

/** Compared against when the staff member has no PIN, so "no PIN" and "wrong PIN" cost the same time. */
const NO_PIN_HASH = bcrypt.hashSync(new Types.ObjectId().toHexString(), 10);

export const toStaffPub = (staff: IVenueStaff) => ({
  id: staff._id.toHexString(),
  venue_id: staff.venue_id.toHexString(),
  name: staff.name,
  role: staff.role,
  active: staff.active,
  pin_set: Boolean(staff.pin_set_at),
  pin_locked_until: staff.pin_locked_until && staff.pin_locked_until > new Date() ? iso(staff.pin_locked_until) : null,
  created_at: staff.created_at.toISOString(),
});

const saveSchema = z.object({
  staff_id: idField('Choose a valid staff member').nullish(),
  name: z.string({ error: 'Enter a name' }).trim().min(1, { message: 'Enter a name' }).max(POS_LIMITS.staffName, { message: `Keep the name under ${POS_LIMITS.staffName} characters` }),
  role: z.enum(POS_STAFF_ROLES, { error: 'Choose a role: cashier, manager, chef or waiter' }),
  active: z.boolean().nullish(),
});

const pinField = z
  .string({ error: `Enter a PIN of ${POS_PIN_MIN} to ${POS_PIN_MAX} digits` })
  .refine((pin) => pin.length >= POS_PIN_MIN && pin.length <= POS_PIN_MAX && POS_PIN_DIGITS.test(pin), {
    message: `Enter a PIN of ${POS_PIN_MIN} to ${POS_PIN_MAX} digits`,
  });

const pinSchema = z.object({ staff_id: idField('Choose a valid staff member'), pin: pinField });

/** An approval or a till opening as the register sends it: who, and their PIN. */
export const approvalSchema = z.object({ staff_id: idField('Choose who is approving'), pin: pinField });
export type PosApprovalInput = z.output<typeof approvalSchema>;

async function staffOf(venueId: string, staffId: string) {
  const staff = await VenueStaffModel.findOne({ _id: oid(staffId), venue_id: oid(venueId) });
  return staff ?? notFound('Staff member');
}

export const venueStaffService = {
  async list(actor: VenueActor) {
    const staff = await VenueStaffModel.find({ venue_id: oid(actor.venueId) }).sort({ active: -1, name: 1 }).limit(POS_LIMITS.staffPerVenue);
    return staff.map(toStaffPub);
  },

  async save(actor: VenueActor, raw: unknown) {
    const input = parseInput(saveSchema, raw);
    const venueId = oid(actor.venueId);
    const fields = { name: input.name, role: input.role, ...(typeof input.active === 'boolean' ? { active: input.active } : {}) };
    let staff: IVenueStaff;
    if (input.staff_id) {
      staff = await staffOf(actor.venueId, input.staff_id);
      staff.set(fields);
      await staff.save();
    } else {
      const count = await VenueStaffModel.countDocuments({ venue_id: venueId });
      if (count >= POS_LIMITS.staffPerVenue) fail('BAD_USER_INPUT', `A venue can list at most ${POS_LIMITS.staffPerVenue} staff`);
      staff = await VenueStaffModel.create({ venue_id: venueId, ...fields });
    }
    await recordPosEvent({ venueId, type: 'STAFF_SAVED', actor, data: { staff_id: staff._id, role: staff.role, active: staff.active } });
    return toStaffPub(staff);
  },

  /** Set or change a PIN. Clears any lock: the manager setting it is standing there. */
  async setPin(actor: VenueActor, raw: unknown) {
    const input = parseInput(pinSchema, raw);
    const staff = await staffOf(actor.venueId, input.staff_id);
    const hash = await bcrypt.hash(input.pin, 10);
    staff.set({ pin_hash: hash, pin_set_at: new Date(), failed_pin_attempts: 0, pin_locked_until: null });
    await staff.save();
    await recordPosEvent({ venueId: staff.venue_id, type: 'STAFF_PIN_SET', actor, data: { staff_id: staff._id } });
    return toStaffPub(staff);
  },

  /** Staff are switched off, never deleted: shifts and approvals keep pointing at them. */
  async remove(actor: VenueActor, staffId: string) {
    const staff = await staffOf(actor.venueId, staffId);
    staff.active = false;
    await staff.save();
    await recordPosEvent({ venueId: staff.venue_id, type: 'STAFF_REMOVED', actor, data: { staff_id: staff._id } });
    return toStaffPub(staff);
  },
};

async function wrongPin(staff: Pick<IVenueStaff, '_id' | 'venue_id'>, actor: VenueActor | null): Promise<never> {
  const after = await VenueStaffModel.findOneAndUpdate({ _id: staff._id }, { $inc: { failed_pin_attempts: 1 } }, { new: true });
  if (after && after.failed_pin_attempts >= POS_PIN_MAX_ATTEMPTS) {
    const until = new Date(Date.now() + POS_PIN_LOCK_MINUTES * 60_000);
    const locked = await VenueStaffModel.updateOne(
      { _id: staff._id, failed_pin_attempts: { $gte: POS_PIN_MAX_ATTEMPTS } },
      { $set: { pin_locked_until: until, failed_pin_attempts: 0 } }
    );
    if (locked.modifiedCount === 1) {
      logs.server.warn(POS_LOG, 'pinLocked', { staffId: staff._id.toHexString(), venueId: staff.venue_id.toHexString() });
      await recordPosEvent({ venueId: staff.venue_id, type: 'STAFF_PIN_LOCKED', actor, data: { staff_id: staff._id } });
    }
  }
  return fail(POS_ERROR.pinInvalid, 'That PIN is not right');
}

/**
 * The staff member a PIN proves, or a refusal. Only an active member of this
 * venue whose role is one of `roles` and whose PIN is set and not locked passes.
 */
export async function verifyStaffPin(
  venueId: Types.ObjectId,
  input: PosApprovalInput,
  roles: readonly PosStaffRole[],
  actor: VenueActor | null
): Promise<IVenueStaff> {
  const staff = await VenueStaffModel.findOne({ _id: oid(input.staff_id), venue_id: venueId, active: true }).select('+pin_hash');
  if (staff?.pin_locked_until && staff.pin_locked_until > new Date()) {
    fail(POS_ERROR.pinLocked, `Too many wrong PINs. Try again in ${POS_PIN_LOCK_MINUTES} minutes.`);
  }
  const matches = await bcrypt.compare(input.pin, staff?.pin_hash || NO_PIN_HASH);
  if (!staff || !staff.pin_hash || !roles.includes(staff.role)) {
    return fail(POS_ERROR.pinInvalid, 'That PIN is not right');
  }
  if (!matches) return wrongPin(staff, actor);
  if (staff.failed_pin_attempts > 0) await VenueStaffModel.updateOne({ _id: staff._id }, { $set: { failed_pin_attempts: 0 } });
  return staff;
}
