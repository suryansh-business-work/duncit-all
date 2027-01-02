import { makeGstBusinessSchema, makeGstRatesSchema } from '@duncit/forms/schemas';
import { defineDemo } from '../../types';

interface GstSetupMock {
  business: { legal_name: string; gstin: string; tan: string; address: string };
  rates: { types: { type: string; enabled: boolean; rate: string }[]; valid_slabs: string };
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
  },
  compute: (mock) => {
    const t = (key: string) => key;
    return {
      'Business details': issuesOf(makeGstBusinessSchema(t).safeParse(mock.business)),
      Rates: issuesOf(makeGstRatesSchema(t).safeParse(mock.rates)),
    };
  },
});
