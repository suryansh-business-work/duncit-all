import { GraphQLError } from 'graphql';
import {
  GST_EVENT_CATEGORIES,
  GST_SETUP,
  UPDATE_GST_SETUP,
  type GstSetupRow,
} from '../../src/pages/finance/gst-tax-page/queries';

const typed = <T extends object>(name: string, row: T) => ({ __typename: name, ...row });

type TypeName = GstSetupRow['types'][number]['type'];

export const gstType = (type: TypeName, rate: number, enabled = false, applied = true) =>
  typed('GstTypeRate', { type, rate, enabled, applied });

export const gstCategory = (category_id: string, label: string, code: string, rate: number) =>
  typed('GstCategoryRate', { category_id, label, code, rate });

export const makeGstSetup = (over: Partial<GstSetupRow> = {}) =>
  typed('GstSetup', {
    legal_name: '',
    gstin: '',
    tan: '',
    address: '',
    registered: false,
    types: [
      gstType('POD_BOOKING', 18),
      gstType('VENUE_RENT', 18),
      gstType('RESTAURANT_ORDER', 5),
      gstType('SHOP_PRODUCT', 18),
      gstType('PLATFORM_COMMISSION', 18, false, false),
      gstType('DELIVERY_FEE', 18),
    ],
    specified_premises: typed('GstSpecifiedPremises', { tariff_threshold: 7500, restaurant_rate: 18 }),
    event_rates: [],
    shop_rates: [gstCategory('', 'Toys', '9503', 5)],
    valid_slabs: [0, 5, 18, 40],
    shop_needs_tax_ids: false,
    shop_open: true,
    commission_sac: '',
    commission_gst_on_top: false,
    updated_at: '2027-01-02T00:00:00.000Z',
    ...over,
  });

const refusal = (message: string) => ({ errors: [new GraphQLError(message)] });

export const gstSetupMock = ({ row = makeGstSetup(), fail, delay }: { row?: object; fail?: string; delay?: number } = {}) => ({
  request: { query: GST_SETUP },
  result: fail ? refusal(fail) : { data: { gstSetup: row } },
  delay,
});

/** Records the input each save sends. */
export function updateGstSetupMock({ row = makeGstSetup(), fail }: { row?: object; fail?: string } = {}) {
  const sent: unknown[] = [];
  return {
    sent,
    mock: {
      request: {
        query: UPDATE_GST_SETUP,
        variables: (variables: { input: unknown }) => {
          sent.push(variables.input);
          return true;
        },
      },
      result: fail ? refusal(fail) : { data: { updateGstSetup: row } },
    },
  };
}

export const gstCategoriesMock = ({ fail }: { fail?: string } = {}) => ({
  request: { query: GST_EVENT_CATEGORIES },
  result: fail
    ? refusal(fail)
    : {
        data: {
          categories: [
            typed('Category', { id: 'c-music', name: 'Music', level: 'SUPER' }),
            typed('Category', { id: 'c-food', name: 'Food walks', level: 'CATEGORY' }),
            typed('Category', { id: 'c-jazz', name: 'Jazz', level: 'SUB' }),
          ],
        },
      },
  maxUsageCount: 5,
});
