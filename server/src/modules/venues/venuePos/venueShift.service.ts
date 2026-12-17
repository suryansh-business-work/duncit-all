import type { Types } from 'mongoose';
import { z } from 'zod';
import { idField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { POS_ERROR, POS_LIMITS, POS_POWER, POS_TILL_ROLES } from './venuePos.constants';
import { posCashDifference, posExpectedCash } from './venuePos.math';
import { badField, fail, isDuplicateKey, iso, money, notFound, oid, opIdField, posActor, recordPosEvent, registerFor, type VenueActor } from './venuePos.shared';
import type { PosCaller } from './venuePosOrder.service';
import { VenuePosOrderModel } from './venuePosOrder.model';
import { VenueRegisterModel } from './venueRegister.model';
import { VenueShiftModel, type IVenueShift, type IVenueShiftTotals } from './venueShift.model';
import { approvalSchema, verifyStaffPin } from './venueStaff.service';
import { VenueStaffModel } from './venueStaff.model';

/**
 * A register's shift: opened with a float by a cashier (their PIN on a device),
 * closed with the cash counted. Every figure at close comes from the database
 * — the payments recorded into this shift and the cash refunds paid out of its
 * drawer — never from the register, which only sends the cash it counted.
 */

const paiseField = (message: string) => z.number({ error: message }).int({ message: 'Enter whole paise' }).min(0, { message });

const openSchema = z.object({
  register_id: idField('Choose a valid register'),
  client_op_id: opIdField,
  opening_cash_paise: paiseField('Enter the opening cash').nullish(),
  cashier: approvalSchema.nullish(),
});

const closeSchema = z.object({
  shift_id: idField('Choose a valid shift'),
  counted_cash_paise: paiseField('Enter the cash counted in the drawer'),
  unsynced_offline_count: z.number().int().min(0).max(10_000).nullish(),
  note: z.string().trim().max(POS_LIMITS.note, { message: `Keep the note under ${POS_LIMITS.note} characters` }).nullish(),
});

const listSchema = z.object({
  venue_id: idField('Choose a valid venue'),
  register_id: idField('Choose a valid register').nullish(),
  limit: z.number().int().min(1).max(POS_LIMITS.pageSizeMax).nullish(),
});

export interface ShiftFigures {
  totals: IVenueShiftTotals;
  order_count: number;
  pending_upi: number;
  expected_cash_paise: number;
}

/** What went through a shift's till, read from the bills themselves. */
export async function shiftFigures(shift: Pick<IVenueShift, '_id' | 'opening_cash_paise'>): Promise<ShiftFigures> {
  const [payments, refunds, orderCount] = await Promise.all([
    VenuePosOrderModel.aggregate<{ _id: { method: string; status: string }; paise: number; count: number }>([
      { $match: { 'payments.shift_id': shift._id } },
      { $unwind: '$payments' },
      { $match: { 'payments.shift_id': shift._id } },
      { $group: { _id: { method: '$payments.method', status: '$payments.status' }, paise: { $sum: '$payments.amount_paise' }, count: { $sum: 1 } } },
    ]),
    VenuePosOrderModel.aggregate<{ _id: string; paise: number }>([
      { $match: { 'refunds.shift_id': shift._id } },
      { $unwind: '$refunds' },
      { $match: { 'refunds.shift_id': shift._id, 'refunds.status': 'PROCESSED' } },
      { $group: { _id: '$refunds.method', paise: { $sum: '$refunds.amount_paise' } } },
    ]),
    VenuePosOrderModel.countDocuments({ paid_shift_id: shift._id, status: 'PAID' }),
  ]);
  const confirmed = (method: string) => payments.find((row) => row._id.method === method && row._id.status === 'CONFIRMED')?.paise ?? 0;
  const refunded = (method: string) => refunds.find((row) => row._id === method)?.paise ?? 0;
  const totals = {
    upi_paise: confirmed('UPI'),
    cash_paise: confirmed('CASH'),
    card_paise: confirmed('CARD'),
    total_paise: confirmed('UPI') + confirmed('CASH') + confirmed('CARD'),
    cash_refunds_paise: refunded('CASH_DRAWER'),
    upi_refunds_paise: refunded('ORIGINAL_UPI'),
  };
  const expected = money(() =>
    posExpectedCash({ opening_paise: shift.opening_cash_paise, cash_sales_paise: totals.cash_paise, cash_refunds_paise: totals.cash_refunds_paise })
  );
  return {
    totals,
    order_count: orderCount,
    pending_upi: payments.filter((row) => row._id.status === 'PENDING').reduce((sum, row) => sum + row.count, 0),
    expected_cash_paise: expected,
  };
}

/** The register and cashier names of some shifts, in two reads however many shifts. */
async function namesOf(shifts: readonly IVenueShift[]) {
  const staffIds = shifts.flatMap((shift) => (shift.cashier_staff_id ? [shift.cashier_staff_id] : []));
  const [registers, staff] = await Promise.all([
    VenueRegisterModel.find({ _id: { $in: shifts.map((shift) => shift.register_id) } }).select('name').lean(),
    staffIds.length > 0 ? VenueStaffModel.find({ _id: { $in: staffIds } }).select('name').lean() : [],
  ]);
  return new Map([...registers, ...staff].map((doc) => [doc._id.toHexString(), doc.name]));
}

/** Shifts as the till and the manager see them. An open shift's figures are live; a closed one's are as counted. */
export async function toShiftsPub(shifts: readonly IVenueShift[]) {
  const names = await namesOf(shifts);
  return Promise.all(shifts.map((shift) => shiftPub(shift, names)));
}

export const toShiftPub = async (shift: IVenueShift) => (await toShiftsPub([shift]))[0];

async function shiftPub(shift: IVenueShift, names: ReadonlyMap<string, string>) {
  const live = shift.status === 'OPEN' ? await shiftFigures(shift) : null;
  const cashierId = shift.cashier_staff_id ? shift.cashier_staff_id.toHexString() : null;
  return {
    id: shift._id.toHexString(),
    venue_id: shift.venue_id.toHexString(),
    register_id: shift.register_id.toHexString(),
    register_name: names.get(shift.register_id.toHexString()) ?? '',
    cashier_staff_id: cashierId,
    cashier_name: cashierId ? (names.get(cashierId) ?? '') : '',
    status: shift.status,
    opening_cash_paise: shift.opening_cash_paise,
    opened_at: shift.opened_at.toISOString(),
    opened_by: shift.opened_by,
    closed_at: iso(shift.closed_at),
    closed_by: shift.closed_by,
    totals: live?.totals ?? shift.totals,
    order_count: live?.order_count ?? shift.order_count,
    pending_upi: live?.pending_upi ?? shift.pending_upi_at_close,
    expected_cash_paise: live?.expected_cash_paise ?? shift.expected_cash_paise,
    counted_cash_paise: shift.counted_cash_paise,
    difference_paise: shift.difference_paise,
    unsynced_offline_at_close: shift.unsynced_offline_at_close,
    close_note: shift.close_note,
  };
}

/** The cashier opening the till: a device proves who with a cashier's or manager's PIN; the owner may name one. */
async function cashierFor(actor: VenueActor, raw: z.output<typeof openSchema>['cashier']): Promise<Types.ObjectId | null> {
  if (!raw) return actor.kind === 'DEVICE' ? fail(POS_ERROR.approval, 'The cashier opening this till enters their PIN') : null;
  return (await verifyStaffPin(oid(actor.venueId), raw, POS_TILL_ROLES, actor))._id;
}

/** The float a new shift starts with when none is typed: what the last shift on this register counted. */
async function lastCounted(registerId: Types.ObjectId): Promise<number> {
  const last = await VenueShiftModel.findOne({ register_id: registerId, status: 'CLOSED' }).sort({ opened_at: -1 }).select('counted_cash_paise').lean();
  return last?.counted_cash_paise ?? 0;
}

async function shiftAndActor(caller: PosCaller, shiftId: string) {
  const shift = (await VenueShiftModel.findById(oid(shiftId))) ?? notFound('Shift');
  const actor = await posActor(caller.ctx, shift.venue_id, caller.session, POS_POWER.shift);
  await registerFor(actor, shift.register_id);
  return { shift, actor };
}

export const venueShiftService = {
  async open(caller: PosCaller, raw: unknown) {
    const input = parseInput(openSchema, raw);
    const registerDoc = (await VenueRegisterModel.findById(oid(input.register_id)).select('venue_id').lean()) ?? notFound('Register');
    const actor = await posActor(caller.ctx, registerDoc.venue_id, caller.session, POS_POWER.shift);
    const register = await registerFor(actor, input.register_id);
    const again = await VenueShiftModel.findOne({ register_id: register._id, open_op_id: input.client_op_id });
    if (again) return toShiftPub(again);
    const cashierId = await cashierFor(actor, input.cashier);
    const opening = input.opening_cash_paise ?? (await lastCounted(register._id));
    try {
      const shift = await VenueShiftModel.create({
        venue_id: register.venue_id,
        register_id: register._id,
        cashier_staff_id: cashierId,
        opening_cash_paise: opening,
        opened_at: new Date(),
        opened_by: actor.label,
        open_op_id: input.client_op_id,
      });
      await recordPosEvent({ venueId: register.venue_id, shiftId: shift._id, type: 'SHIFT_OPENED', actor, data: { register_id: register._id, opening_cash_paise: opening } });
      return toShiftPub(shift);
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      const raced = await VenueShiftModel.findOne({ register_id: register._id, open_op_id: input.client_op_id });
      return raced ? toShiftPub(raced) : fail(POS_ERROR.shiftOpen, 'A shift is already open on this register: close it first');
    }
  },

  /** Close with the counted cash. Closing a closed shift again answers with it as it was closed. */
  async close(caller: PosCaller, raw: unknown) {
    const input = parseInput(closeSchema, raw);
    const { shift, actor } = await shiftAndActor(caller, input.shift_id);
    if (shift.status === 'CLOSED') return toShiftPub(shift);
    const figures = await shiftFigures(shift);
    const difference = money(() => posCashDifference(input.counted_cash_paise, figures.expected_cash_paise));
    const closed = await VenueShiftModel.findOneAndUpdate(
      { _id: shift._id, status: 'OPEN' },
      {
        $set: {
          status: 'CLOSED',
          closed_at: new Date(),
          closed_by: actor.label,
          counted_cash_paise: input.counted_cash_paise,
          expected_cash_paise: figures.expected_cash_paise,
          difference_paise: difference,
          totals: figures.totals,
          order_count: figures.order_count,
          pending_upi_at_close: figures.pending_upi,
          unsynced_offline_at_close: input.unsynced_offline_count ?? 0,
          close_note: input.note ?? '',
        },
      },
      { new: true }
    );
    if (!closed) return toShiftPub((await VenueShiftModel.findById(shift._id)) ?? shift);
    await recordPosEvent({
      venueId: shift.venue_id,
      shiftId: shift._id,
      type: 'SHIFT_CLOSED',
      actor,
      data: { counted_cash_paise: input.counted_cash_paise, expected_cash_paise: figures.expected_cash_paise, difference_paise: difference, total_paise: figures.totals.total_paise },
    });
    return toShiftPub(closed);
  },

  async summary(caller: PosCaller, shiftId: string) {
    const { shift } = await shiftAndActor(caller, shiftId);
    return toShiftPub(shift);
  },

  /** The latest shifts of a venue (or of one register), newest first. */
  async list(caller: PosCaller, raw: unknown) {
    const input = parseInput(listSchema, raw);
    const actor = await posActor(caller.ctx, input.venue_id, caller.session, POS_POWER.shift);
    const register = input.register_id ? await registerFor(actor, input.register_id) : null;
    // A register sees its own till's shifts; the manager and the owner see the venue's.
    if (!register && actor.kind === 'DEVICE' && actor.role === 'REGISTER') badField('register_id', 'Choose this register');
    const filter = register ? { register_id: register._id } : { venue_id: oid(actor.venueId) };
    const shifts = await VenueShiftModel.find(filter).sort({ opened_at: -1 }).limit(input.limit ?? 20);
    return toShiftsPub(shifts);
  },
};
