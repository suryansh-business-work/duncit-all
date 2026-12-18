import { z } from 'zod';
import { idField, instantField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { startOfAppDay } from '@utils/app-time';
import { escapeRegExp } from '@utils/regex';
import { POS_LIMITS, POS_ORDER_STATUSES, POS_POWER, type PosOrderStatus } from './venuePos.constants';
import { oid, posActor } from './venuePos.shared';
import { loadPosVenue } from './venuePos.venue';
import { paiseOf } from './venuePosOrder.lines';
import { VenuePosOrderModel, type IVenuePosOrder } from './venuePosOrder.model';
import { toPosOrderPub } from './venuePosOrder.pub';
import { orderAndActor, type PosCaller } from './venuePosOrder.service';
import { VenueRegisterModel } from './venueRegister.model';

/**
 * What a register reads: its Orders tabs (Open, Held, Paid, Void) with their
 * counts, one bill with what its receipt prints, and the menu it rings from.
 * Open and held bills are listed whatever their age; paid and void ones from
 * `since` (today, by default).
 */

const listSchema = z.object({
  venue_id: idField('Choose a valid venue'),
  status: z.enum(POS_ORDER_STATUSES, { error: 'Choose open, held, paid or void' }).nullish(),
  search: z.string().trim().max(POS_LIMITS.search, { message: `Search with at most ${POS_LIMITS.search} characters` }).nullish(),
  since: instantField('Send a valid date').nullish(),
  page: z.number().int().min(1).nullish(),
  page_size: z.number().int().min(1).max(POS_LIMITS.pageSizeMax).nullish(),
});

const LIVE: readonly PosOrderStatus[] = ['OPEN', 'HELD'];

/** The filter of one tab: live bills of any age, closed ones since the given day. */
function tabFilter(venueId: ReturnType<typeof oid>, status: PosOrderStatus, since: Date) {
  return LIVE.includes(status) ? { venue_id: venueId, status } : { venue_id: venueId, status, created_at: { $gte: since } };
}

async function tabCounts(venueId: ReturnType<typeof oid>, since: Date) {
  const counts = await Promise.all(POS_ORDER_STATUSES.map((status) => VenuePosOrderModel.countDocuments(tabFilter(venueId, status, since))));
  return { open: counts[0], held: counts[1], paid: counts[2], void: counts[3] };
}

export const venuePosReadService = {
  async orders(caller: PosCaller, raw: unknown) {
    const input = parseInput(listSchema, raw);
    const actor = await posActor(caller.ctx, input.venue_id, caller.session, POS_POWER.billing);
    const venueId = oid(actor.venueId);
    const since = input.since ?? startOfAppDay();
    const status = input.status ?? 'OPEN';
    const pageSize = input.page_size ?? 30;
    const page = input.page ?? 1;
    const search = input.search ? new RegExp(escapeRegExp(input.search), 'i') : null;
    const filter = { ...tabFilter(venueId, status, since), ...(search ? { $or: [{ order_no: search }, { table_label: search }, { local_no: search }, { note: search }] } : {}) };
    const [items, total, counts] = await Promise.all([
      VenuePosOrderModel.find(filter).sort({ created_at: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize),
      VenuePosOrderModel.countDocuments(filter),
      tabCounts(venueId, since),
    ]);
    return { items: items.map(toPosOrderPub), total, page, page_size: pageSize, counts };
  },

  /** One bill, and the venue and till lines its receipt prints. */
  async order(caller: PosCaller, orderId: string) {
    const { order } = await orderAndActor(caller, orderId, POS_POWER.billing);
    return withReceipt(order);
  },

  /** The menu a register rings from: every dish with its sizes and modifiers, prices in paise. */
  async menu(caller: PosCaller, venueIdRaw: string) {
    const actor = await posActor(caller.ctx, venueIdRaw, caller.session, POS_POWER.billing);
    const venue = await loadPosVenue(actor.venueId);
    return {
      venue_id: venue.id.toHexString(),
      tax_mode: venue.tax.tax_mode,
      gst_pct: venue.tax.gst_pct,
      currency_symbol: venue.currencySymbol,
      dishes: venue.dishes.map((dish) => ({
        id: dish._id.toHexString(),
        name: dish.name,
        category: dish.category ?? '',
        diet: dish.diet,
        image_url: dish.images?.[0] || null,
        price_paise: paiseOf(dish.price),
        station: dish.station ?? 'KITCHEN',
        available: dish.is_available !== false && dish.sold_out !== true,
        sold_out: dish.sold_out === true,
        barcode: dish.barcode || null,
        sizes: (dish.sizes ?? []).map((size) => ({ name: size.name, ml: size.ml ?? null, price_paise: paiseOf(size.price) })),
        modifier_groups: (dish.modifier_groups ?? []).map((group) => ({
          name: group.name,
          required: group.required,
          choose: group.choose,
          options: group.options.map((option) => ({ name: option.name, price_paise: paiseOf(option.price) })),
        })),
      })),
    };
  },
};

export async function withReceipt(order: IVenuePosOrder) {
  const [venue, register] = await Promise.all([loadPosVenue(order.venue_id), VenueRegisterModel.findById(order.register_id).select('name').lean()]);
  return {
    ...toPosOrderPub(order),
    receipt: { venue_name: venue.name, venue_area: venue.area || null, register_name: register?.name ?? '', currency_symbol: venue.currencySymbol },
  };
}
