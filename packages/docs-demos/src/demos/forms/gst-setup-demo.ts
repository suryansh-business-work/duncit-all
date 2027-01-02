import {
  makeGstBusinessSchema,
  makeGstRatesSchema,
  makeSpecifiedPremisesSchema,
  toVenueTaxInput,
  venueTaxNotes,
  type VenueTaxValues,
} from '@duncit/forms/schemas';
import { defineDemo } from '../../types';

interface GstSetupMock {
  business: { legal_name: string; gstin: string; tan: string; address: string };
  rates: { types: { type: string; enabled: boolean; rate: string }[]; valid_slabs: string };
  premises: { tariff_threshold: string; restaurant_rate: string };
}

const issuesOf = (result: { error?: { issues: { path: PropertyKey[]; message: string }[] }; data?: unknown }) =>
  result.error ? result.error.issues.map((i) => `${i.path.map(String).join('.')} — ${i.message}`) : result.data;

/** Finance → GST & tax: Duncit's tax identity and the rate per payment type. */
export const gstSetupDemo = defineDemo<GstSetupMock>({
  id: 'gst-setup',
  title: 'GST & tax — the tax identity and the rate per payment type',
  note:
    'Every identity field may be empty; a TAN or GSTIN that is typed must be well formed. Empty a rate and it is refused rather than read as 0. Give the restaurant order 12.5 and it is refused: a food bill carries a whole percent.',
  mock: {
    business: { legal_name: '', gstin: '', tan: 'pnea12345b', address: '' },
    rates: {
      types: [
        { type: 'POD_BOOKING', enabled: false, rate: '18' },
        { type: 'RESTAURANT_ORDER', enabled: false, rate: '5' },
      ],
      valid_slabs: '0, 5, 18, 40',
    },
    premises: { tariff_threshold: '7500', restaurant_rate: '18' },
  },
  compute: (mock) => {
    const t = (key: string) => key;
    return {
      'Business details': issuesOf(makeGstBusinessSchema(t).safeParse(mock.business)),
      Rates: issuesOf(makeGstRatesSchema(t).safeParse(mock.rates)),
      'Hotel premises': issuesOf(makeSpecifiedPremisesSchema(t).safeParse(mock.premises)),
    };
  },
});

interface VenueTaxMock {
  venue: VenueTaxValues;
  hasGstin: boolean;
}

/** A venue's own GST declaration: what it sends and what it is told. */
export const venueTaxDemo = defineDemo<VenueTaxMock>({
  id: 'venue-tax',
  title: "Venue GST declaration — what a venue's answers send and mean",
  note:
    'Lower the room rate to 7500 and the hotel stops being specified premises. Turn hasGstin off and nothing is collected, whatever the scheme says.',
  mock: {
    venue: { tax_scheme: 'REGISTERED', tax_category: 'HOTEL', room_tariff: 9000, specified_premises_opted_in: false },
    hasGstin: true,
  },
  compute: (mock) => {
    const rates = { standard_food_gst_pct: 5, specified_premises_gst_pct: 18, tariff_threshold: 7500 };
    return {
      Sends: toVenueTaxInput(mock.venue, mock.hasGstin),
      Notes: venueTaxNotes(mock.venue, mock.hasGstin, rates),
    };
  },
});
