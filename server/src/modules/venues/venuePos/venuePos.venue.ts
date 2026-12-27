import type { Types } from 'mongoose';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import { effectiveFoodTax, foodTaxDefaultsOf, type FoodTax } from '@modules/finance/finance/foodTaxDefaults';
import { VenueModel, type IVenueFoodItem } from '@modules/venues/venue/venue.model';
import { VenueTableModel } from '@modules/venues/venueTable/venueTable.model';
import { menuOf } from './venuePosOrder.lines';
import { badField, notFound, oid } from './venuePos.shared';

/** What a bill needs from its venue: the menu it is priced from, and the GST QR orders are priced with. */
export interface PosVenue {
  id: Types.ObjectId;
  name: string;
  area: string;
  menu: ReadonlyMap<string, IVenueFoodItem>;
  dishes: IVenueFoodItem[];
  tax: FoodTax;
  razorpayIntegrationId: Types.ObjectId | null;
  currencySymbol: string;
}

export async function loadPosVenue(venueId: string | Types.ObjectId): Promise<PosVenue> {
  const [venue, finance] = await Promise.all([
    VenueModel.findById(oid(venueId)).select('venue_name locality city food_menu food_ordering gstin').lean(),
    getFinanceSettings(),
  ]);
  if (!venue) return notFound('Venue');
  const dishes = (venue.food_menu ?? []) as IVenueFoodItem[];
  return {
    id: venue._id,
    name: venue.venue_name ?? '',
    area: [venue.locality, venue.city].filter(Boolean).join(', '),
    menu: menuOf(dishes),
    dishes,
    // The same rule a QR order is priced with: the venue's own GST while it overrides, else Finance's default, and none without its GSTIN.
    tax: effectiveFoodTax(venue.food_ordering, foodTaxDefaultsOf(finance), venue.gstin),
    razorpayIntegrationId: venue.food_ordering?.razorpay_integration_id ?? null,
    currencySymbol: finance.currency_symbol,
  };
}

/** A live table of this venue, or a refusal naming the field. Null clears the table. */
export async function tableFor(venueId: Types.ObjectId, tableId: string | null | undefined) {
  if (!tableId) return { table_id: null, table_label: '' };
  const table = await VenueTableModel.findOne({ _id: oid(tableId), venue_id: venueId, active: true }).select('label').lean();
  return table ? { table_id: table._id, table_label: table.label } : badField('table_id', 'Choose a table of this venue');
}
