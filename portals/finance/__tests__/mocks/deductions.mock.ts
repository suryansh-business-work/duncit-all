import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import type { FinanceSettings } from '@duncit/gql-types';
import {
  DEDUCTION_SETTINGS,
  GST_REGISTRATION,
  UPDATE_DEDUCTIONS,
  UPDATE_GST_REGISTRATION,
  type GstRegistrationRow,
} from '../../src/pages/finance/default-deductions-page/queries';

/**
 * The Default Deductions page reads/writes the deduction slice of
 * `financeSettings`. The projection is a schema-synced `Pick` of the generated
 * `FinanceSettings` type (so a field rename breaks typecheck); the app treats
 * each numeric field defensively (`?? 0`), so the mock allows `null` to drive
 * that branch without an `as any`.
 */
type DeductionKeys =
  | 'platform_fee_pct'
  | 'default_host_commission_pct'
  | 'default_own_venue_commission_pct'
  | 'default_venue_commission_pct'
  | 'default_product_commission_pct'
  | 'default_club_admin_pct'
  | 'default_backout_deduction_pct'
  | 'venue_gst_inclusive'
  | 'venue_commission_inclusive'
  | 'updated_at';

type Nullable<T> = { [K in keyof T]: T[K] | null };

export type DeductionSettings = { __typename?: 'FinanceSettings' } & Nullable<
  Pick<FinanceSettings, DeductionKeys>
>;

export const makeDeductionSettings = (over: Partial<DeductionSettings> = {}): DeductionSettings => ({
  __typename: 'FinanceSettings',
  platform_fee_pct: 5,
  default_host_commission_pct: 10,
  default_own_venue_commission_pct: null,
  default_venue_commission_pct: 10,
  default_product_commission_pct: 12,
  default_club_admin_pct: 3,
  default_backout_deduction_pct: 20,
  // Venue offer pricing: GST inside the offered price, Duncit's commission on top.
  venue_gst_inclusive: true,
  venue_commission_inclusive: false,
  updated_at: '2026-01-01T00:00:00.000Z',
  ...over,
});

/** Every deduction field `null` — drives the `?? 0` fallback on each slider. */
export const nullDeductionSettings = (): DeductionSettings =>
  makeDeductionSettings({
    platform_fee_pct: null,
    default_host_commission_pct: null,
    default_venue_commission_pct: null,
    default_product_commission_pct: null,
    default_club_admin_pct: null,
    default_backout_deduction_pct: null,
  });

export const deductionSettingsMock = (
  settings: DeductionSettings | null = makeDeductionSettings(),
): MockedResponse => ({
  request: { query: DEDUCTION_SETTINGS },
  result: { data: { financeSettings: settings } },
  maxUsageCount: 20,
});

export const deductionSettingsLoadingMock = (): MockedResponse => ({
  request: { query: DEDUCTION_SETTINGS },
  result: { data: { financeSettings: makeDeductionSettings() } },
  delay: 60_000,
});

export const updateDeductionsMock = (over: { fail?: boolean; delay?: number } = {}): MockedResponse => ({
  request: { query: UPDATE_DEDUCTIONS, variables: () => true },
  ...(over.delay ? { delay: over.delay } : {}),
  ...(over.fail
    ? { error: new Error('nope') }
    : { result: { data: { updateFinanceSettings: makeDeductionSettings() } } }),
});

/**
 * The Venue offer pricing card's own save — the same updateFinanceSettings,
 * sent with only the two switches. Records each input it is sent; `fail` makes
 * the server refuse it with that message.
 */
export const updatePricingDefaultsMock = (over: { fail?: string } = {}) => {
  const calls: Record<string, unknown>[] = [];
  const mock: MockedResponse = {
    request: {
      query: UPDATE_DEDUCTIONS,
      variables: (variables: Record<string, unknown>) => {
        calls.push(variables);
        return true;
      },
    },
    ...(over.fail
      ? { result: { errors: [new GraphQLError(over.fail)] } }
      : {
          result: {
            data: {
              updateFinanceSettings: makeDeductionSettings({ venue_gst_inclusive: false, venue_commission_inclusive: false }),
            },
          },
        }),
  };
  return { mock, calls };
};

/** Duncit's GST registration as the GST card reads it: registered at 18% with a GSTIN. */
export const makeGstRegistration = (over: Partial<GstRegistrationRow> = {}): GstRegistrationRow & { __typename: 'GstRegistration' } => ({
  __typename: 'GstRegistration',
  registered: true,
  gstin: '27AAAAA0000A1Z5',
  gst_pct: 18,
  effective_gst_pct: 18,
  collecting_without_gstin: false,
  updated_at: '2026-01-01T00:00:00.000Z',
  ...over,
});

/** The GST card's read; `fail` makes the server refuse it with that message. */
export const gstRegistrationMock = (over: { row?: GstRegistrationRow; fail?: string; delay?: number } = {}): MockedResponse => ({
  request: { query: GST_REGISTRATION },
  ...(over.delay ? { delay: over.delay } : {}),
  ...(over.fail
    ? { result: { errors: [new GraphQLError(over.fail)] } }
    : { result: { data: { gstRegistration: over.row ?? makeGstRegistration() } } }),
  maxUsageCount: 20,
});

/** The GST card's save. Records each input it is sent; `fail` makes the server refuse it. */
export const updateGstRegistrationMock = (over: { row?: GstRegistrationRow; fail?: string } = {}) => {
  const calls: Record<string, unknown>[] = [];
  const mock: MockedResponse = {
    request: {
      query: UPDATE_GST_REGISTRATION,
      variables: (variables: Record<string, unknown>) => {
        calls.push(variables);
        return true;
      },
    },
    ...(over.fail
      ? { result: { errors: [new GraphQLError(over.fail)] } }
      : { result: { data: { updateGstRegistration: over.row ?? makeGstRegistration() } } }),
  };
  return { mock, calls };
};
