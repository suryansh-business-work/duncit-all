import type { GraphQLContext } from '@context';
import { gateResolvers } from '@modules/platform/settings/featureFlag.gate';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { signedInFirst } from '@modules/venues/venueDevice/venueSmart.gate';
import { planResolvers } from '@modules/venues/venuePlan/venuePlan.gate';
import { POS_POWER } from './venuePos.constants';
import { posActor } from './venuePos.shared';
import { venuePosBoardService } from './venuePos.board';
import { venuePosEventsService } from './venuePos.events';
import { venuePosReadService } from './venuePos.read';
import { venuePosReportService } from './venuePos.report';
import { toKotPub, venueKotService } from './venueKot.service';
import { venuePosOfflineService } from './venuePosOffline.service';
import type { IPosPayment, IVenuePosOrder } from './venuePosOrder.model';
import { venuePosAdjustService } from './venuePosOrder.adjust';
import { toPosOrderPub } from './venuePosOrder.pub';
import { venuePosOrderService, type PosCaller } from './venuePosOrder.service';
import { venuePosPaymentService } from './venuePosPayment.service';
import { venuePosRefundService } from './venuePosRefund.service';
import { venueRegisterService } from './venueRegister.service';
import { venueShiftService } from './venueShift.service';
import { venueStaffService } from './venueStaff.service';

/**
 * Venue Smart POS. Every call takes the owner's Duncit session or a paired
 * device's `deviceSession`; the device's role decides what it may do
 * (venueDevice.constants), so a CAMERA or PROCESSOR can never reach a bill.
 *
 * Every root field sits behind a Tech portal flag (VENUE_SMART_FLAG):
 *  - POS: staff, registers, shifts, bills, tickets, cash, offline sync, and
 *    — together with their own flag — UPI, card, discounts and refunds;
 *  - POS_UPI, POS_CARD, POS_DISCOUNTS, POS_REFUNDS: each on top of POS;
 *  - KITCHEN_ORDERS: the Orders board and moving a ticket;
 *  - REPORTS: the sales report and Home's numbers.
 * The background sweep (venuePosPayment.sweep) is never gated: a flag switched
 * off must not leave a captured UPI payment or a sent refund unfinished.
 */

type Session = { deviceSession?: string | null };
type Input<T = unknown> = { input: T } & Session;

const caller = (ctx: GraphQLContext, args: Session): PosCaller => ({ ctx, session: args.deviceSession });

const paymentResult = (result: { order: IVenuePosOrder; payment: IPosPayment | null }) => {
  const order = toPosOrderPub(result.order);
  const paymentId = result.payment?._id.toHexString();
  return { order, payment: order.payments.find((payment) => payment.id === paymentId) ?? null };
};

const orderOut = async (work: Promise<IVenuePosOrder>) => toPosOrderPub(await work);

const resolvers = {
  Query: {
    venuePosMenu: (_p: unknown, args: { venue_id: string } & Session, ctx: GraphQLContext) => venuePosReadService.menu(caller(ctx, args), args.venue_id),
    venueStaffMembers: async (_p: unknown, args: { venue_id: string } & Session, ctx: GraphQLContext) =>
      venueStaffService.list(await posActor(ctx, args.venue_id, args.deviceSession, POS_POWER.billing)),
    venueRegisters: async (_p: unknown, args: { venue_id: string } & Session, ctx: GraphQLContext) =>
      venueRegisterService.list(await posActor(ctx, args.venue_id, args.deviceSession, POS_POWER.billing)),
    venueShifts: (_p: unknown, args: { venue_id: string; register_id?: string | null; limit?: number | null } & Session, ctx: GraphQLContext) =>
      venueShiftService.list(caller(ctx, args), { venue_id: args.venue_id, register_id: args.register_id, limit: args.limit }),
    venueShift: (_p: unknown, args: { id: string } & Session, ctx: GraphQLContext) => venueShiftService.summary(caller(ctx, args), args.id),
    venuePosEvents: (_p: unknown, args: { venue_id: string; limit?: number | null } & Session, ctx: GraphQLContext) =>
      venuePosEventsService.list(caller(ctx, args), { venue_id: args.venue_id, limit: args.limit }),
    // The list's own schema drops deviceSession with every other unknown key.
    venuePosOrders: (_p: unknown, args: Record<string, unknown> & Session, ctx: GraphQLContext) => venuePosReadService.orders(caller(ctx, args), args),
    venuePosOrder: (_p: unknown, args: { id: string } & Session, ctx: GraphQLContext) => venuePosReadService.order(caller(ctx, args), args.id),
    venueOrdersBoard: (_p: unknown, args: { venue_id: string } & Session, ctx: GraphQLContext) => venuePosBoardService.board(caller(ctx, args), args.venue_id),
    venueSalesReport: (_p: unknown, args: { venue_id: string; from: string; to: string; tz?: string | null } & Session, ctx: GraphQLContext) =>
      venuePosReportService.sales(caller(ctx, args), { venue_id: args.venue_id, from: args.from, to: args.to, tz: args.tz }),
    venueTodaySummary: (_p: unknown, args: { venue_id: string } & Session, ctx: GraphQLContext) => venuePosReportService.today(caller(ctx, args), args.venue_id),
  },
  Mutation: {
    saveVenueStaffMember: async (_p: unknown, args: { venue_id: string; input: unknown } & Session, ctx: GraphQLContext) =>
      venueStaffService.save(await posActor(ctx, args.venue_id, args.deviceSession, POS_POWER.manage), args.input),
    setVenueStaffPin: async (_p: unknown, args: { venue_id: string; input: unknown } & Session, ctx: GraphQLContext) =>
      venueStaffService.setPin(await posActor(ctx, args.venue_id, args.deviceSession, POS_POWER.manage), args.input),
    removeVenueStaffMember: async (_p: unknown, args: { venue_id: string; staff_id: string } & Session, ctx: GraphQLContext) =>
      venueStaffService.remove(await posActor(ctx, args.venue_id, args.deviceSession, POS_POWER.manage), args.staff_id),
    saveVenueRegister: async (_p: unknown, args: { venue_id: string; input: unknown } & Session, ctx: GraphQLContext) =>
      venueRegisterService.save(await posActor(ctx, args.venue_id, args.deviceSession, POS_POWER.manage), args.input),
    openVenueShift: (_p: unknown, args: Input, ctx: GraphQLContext) => venueShiftService.open(caller(ctx, args), args.input),
    closeVenueShift: (_p: unknown, args: Input, ctx: GraphQLContext) => venueShiftService.close(caller(ctx, args), args.input),
    createVenuePosOrder: (_p: unknown, args: Input, ctx: GraphQLContext) => orderOut(venuePosOrderService.create(caller(ctx, args), args.input)),
    updateVenuePosOrderLines: (_p: unknown, args: Input, ctx: GraphQLContext) => orderOut(venuePosOrderService.updateLines(caller(ctx, args), args.input)),
    holdVenuePosOrder: (_p: unknown, args: Input, ctx: GraphQLContext) => orderOut(venuePosOrderService.hold(caller(ctx, args), args.input)),
    resumeVenuePosOrder: (_p: unknown, args: Input, ctx: GraphQLContext) => orderOut(venuePosOrderService.resume(caller(ctx, args), args.input)),
    moveVenuePosOrderTable: (_p: unknown, args: Input, ctx: GraphQLContext) => orderOut(venuePosOrderService.moveTable(caller(ctx, args), args.input)),
    mergeVenuePosOrders: (_p: unknown, args: Input, ctx: GraphQLContext) => orderOut(venuePosAdjustService.merge(caller(ctx, args), args.input)),
    applyVenuePosDiscount: (_p: unknown, args: Input, ctx: GraphQLContext) => orderOut(venuePosAdjustService.applyDiscount(caller(ctx, args), args.input)),
    voidVenuePosOrder: (_p: unknown, args: Input, ctx: GraphQLContext) => orderOut(venuePosOrderService.voidOrder(caller(ctx, args), args.input)),
    sendVenuePosKot: async (_p: unknown, args: Input, ctx: GraphQLContext) => {
      const sent = await venueKotService.send(caller(ctx, args), args.input);
      return { order: toPosOrderPub(sent.order), kots: sent.kots.map(toKotPub), new_kot_ids: sent.new_kot_ids };
    },
    reprintVenuePosKot: async (_p: unknown, args: { kot_id: string } & Session, ctx: GraphQLContext) => toKotPub(await venueKotService.reprint(caller(ctx, args), args.kot_id)),
    setVenueKotStatus: async (_p: unknown, args: { kot_id: string; status: string } & Session, ctx: GraphQLContext) =>
      toKotPub(await venueKotService.setStatus(caller(ctx, args), { kot_id: args.kot_id, status: args.status })),
    startVenuePosUpiPayment: async (_p: unknown, args: Input, ctx: GraphQLContext) => paymentResult(await venuePosPaymentService.startUpi(caller(ctx, args), args.input)),
    checkVenuePosUpiPayment: async (_p: unknown, args: Input, ctx: GraphQLContext) => paymentResult(await venuePosPaymentService.checkUpi(caller(ctx, args), args.input)),
    recordVenuePosCashPayment: async (_p: unknown, args: Input, ctx: GraphQLContext) => paymentResult(await venuePosPaymentService.recordCash(caller(ctx, args), args.input)),
    recordVenuePosCardPayment: async (_p: unknown, args: Input, ctx: GraphQLContext) => paymentResult(await venuePosPaymentService.recordCard(caller(ctx, args), args.input)),
    requestVenuePosRefund: (_p: unknown, args: Input, ctx: GraphQLContext) => orderOut(venuePosRefundService.request(caller(ctx, args), args.input)),
    approveVenuePosRefund: (_p: unknown, args: Input, ctx: GraphQLContext) => orderOut(venuePosRefundService.approve(caller(ctx, args), args.input)),
    rejectVenuePosRefund: (_p: unknown, args: Input, ctx: GraphQLContext) => orderOut(venuePosRefundService.reject(caller(ctx, args), args.input)),
    syncVenuePosOfflineSales: async (_p: unknown, args: Input, ctx: GraphQLContext) =>
      (await venuePosOfflineService.sync(caller(ctx, args), args.input)).map((result) => ({ ...result, order: result.order ? toPosOrderPub(result.order) : null })),
  },
};

/** Which flag each root field needs. A field under POS_UPI, POS_CARD, POS_DISCOUNTS or POS_REFUNDS needs POS too. */
export const VENUE_POS_FLAG_FIELDS = {
  [VENUE_SMART_FLAG.POS]: [
    'venuePosMenu',
    'venueStaffMembers',
    'venueRegisters',
    'venueShifts',
    'venueShift',
    'venuePosEvents',
    'venuePosOrders',
    'venuePosOrder',
    'saveVenueStaffMember',
    'setVenueStaffPin',
    'removeVenueStaffMember',
    'saveVenueRegister',
    'openVenueShift',
    'closeVenueShift',
    'createVenuePosOrder',
    'updateVenuePosOrderLines',
    'holdVenuePosOrder',
    'resumeVenuePosOrder',
    'moveVenuePosOrderTable',
    'mergeVenuePosOrders',
    'applyVenuePosDiscount',
    'voidVenuePosOrder',
    'sendVenuePosKot',
    'reprintVenuePosKot',
    'startVenuePosUpiPayment',
    'checkVenuePosUpiPayment',
    'recordVenuePosCashPayment',
    'recordVenuePosCardPayment',
    'requestVenuePosRefund',
    'approveVenuePosRefund',
    'rejectVenuePosRefund',
    'syncVenuePosOfflineSales',
  ],
  [VENUE_SMART_FLAG.POS_UPI]: ['startVenuePosUpiPayment', 'checkVenuePosUpiPayment'],
  [VENUE_SMART_FLAG.POS_CARD]: ['recordVenuePosCardPayment'],
  [VENUE_SMART_FLAG.POS_DISCOUNTS]: ['applyVenuePosDiscount'],
  [VENUE_SMART_FLAG.POS_REFUNDS]: ['requestVenuePosRefund', 'approveVenuePosRefund', 'rejectVenuePosRefund'],
  [VENUE_SMART_FLAG.KITCHEN_ORDERS]: ['venueOrdersBoard', 'setVenueKotStatus'],
  [VENUE_SMART_FLAG.REPORTS]: ['venueSalesReport', 'venueTodaySummary'],
} as const;

/** What the venue's plan must have to start: people, tills, shifts and bills, the board and the figures. Money on a bill already open is never held back. */
export const VENUE_POS_PLAN_FIELDS = {
  [VENUE_SMART_FLAG.POS]: ['saveVenueStaffMember', 'setVenueStaffPin', 'saveVenueRegister', 'openVenueShift', 'createVenuePosOrder', 'updateVenuePosOrderLines'],
  [VENUE_SMART_FLAG.KITCHEN_ORDERS]: ['venueOrdersBoard'],
  [VENUE_SMART_FLAG.REPORTS]: ['venueSalesReport', 'venueTodaySummary'],
} as const;

const gated = Object.entries(VENUE_POS_FLAG_FIELDS).reduce(
  (map, [flag, fields]) => gateResolvers(map, flag, { fields }),
  planResolvers(resolvers, VENUE_POS_PLAN_FIELDS)
);

export const venuePosResolvers = signedInFirst(gated);
