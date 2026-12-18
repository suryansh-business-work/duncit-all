import type { PipelineStage, Types } from 'mongoose';
import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { VenueCameraSourceModel } from '@modules/venues/venueCamera/venueCameraSource.model';
import { VenueFootfallHourModel } from '@modules/venues/venueCamera/venueFootfall.model';
import { VenueDeviceModel } from '@modules/venues/venueDevice/venueDevice.model';
import { VenueFoodOrderModel } from '@modules/venues/venueFood/venueFoodOrder.model';
import { FOOD_PAID_STATUSES } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { VenuePosOrderModel } from '@modules/venues/venuePos/venuePosOrder.model';
import { VenueStaffTaskModel } from '@modules/venues/venueTable/venueStaffTask.model';
import { VenueTableModel } from '@modules/venues/venueTable/venueTable.model';

/**
 * How much one venue used what it pays for, for the Venues console.
 *
 * Camera AI runs on the venue's own phones, so it costs Duncit nothing. The
 * paid AI calls are the venue OWNER's: a call carries the person who made it
 * and not a venue, so an owner of two venues has the same figure on both.
 */

interface Sums {
  count: number;
  paise: number;
}

const NONE: Sums = { count: 0, paise: 0 };
const TOTALS: PipelineStage.Group = { $group: { _id: null, count: { $sum: 1 }, paise: { $sum: '$total_paise' } } };

interface Between {
  $gte: Date;
  $lte: Date;
}

interface AiBucket {
  _id: string;
  calls: number;
  tokens: number;
  cost_usd: number;
}

async function ownerAi(ownerId: string, created_at: Between) {
  const rows = await OpenAiUsageLogModel.aggregate<AiBucket>([
    { $match: { user_id: ownerId, created_at } },
    { $group: { _id: '$module', calls: { $sum: 1 }, tokens: { $sum: '$total_tokens' }, cost_usd: { $sum: '$cost_usd' } } },
    { $sort: { cost_usd: -1, _id: 1 } },
  ]);
  const total = (field: 'calls' | 'tokens' | 'cost_usd') => rows.reduce((sum, row) => sum + row[field], 0);
  return {
    calls: total('calls'),
    tokens: total('tokens'),
    cost_usd: total('cost_usd'),
    by_area: rows.map(({ _id, ...row }) => ({ area: _id, ...row })),
  };
}

export async function venuePlanUsage(venue: { _id: Types.ObjectId; owner_user_id: Types.ObjectId }, from: Date, to: Date) {
  const venue_id = venue._id;
  const between: Between = { $gte: from, $lte: to };
  const [[pos = NONE], [food = NONE], tables, tasks, devices, cameras, [visitors = { in: 0, out: 0 }], ai] = await Promise.all([
    VenuePosOrderModel.aggregate<Sums>([{ $match: { venue_id, paid_at: between } }, TOTALS]),
    VenueFoodOrderModel.aggregate<Sums>([
      { $match: { venue_id, created_at: between, payment_status: { $in: [...FOOD_PAID_STATUSES] } } },
      TOTALS,
    ]),
    VenueTableModel.countDocuments({ venue_id, active: true }),
    VenueStaffTaskModel.countDocuments({ venue_id, created_at: between }),
    VenueDeviceModel.countDocuments({ venue_id, revoked_at: null }),
    VenueCameraSourceModel.countDocuments({ venue_id, active: true }),
    VenueFootfallHourModel.aggregate<{ in: number; out: number }>([
      { $match: { venue_id, hour: between } },
      { $group: { _id: null, in: { $sum: '$in' }, out: { $sum: '$out' } } },
    ]),
    ownerAi(String(venue.owner_user_id), between),
  ]);
  return {
    venue_id: venue_id.toHexString(),
    from: from.toISOString(),
    to: to.toISOString(),
    pos_bills: pos.count,
    pos_sales_paise: pos.paise,
    qr_orders: food.count,
    qr_sales_paise: food.paise,
    tables,
    staff_tasks: tasks,
    devices,
    cameras,
    visitors_in: visitors.in,
    visitors_out: visitors.out,
    camera_ai_cost_usd: 0,
    owner_ai: ai,
  };
}
