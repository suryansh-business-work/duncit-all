import type { MockedResponse } from '@apollo/client/testing';
import type { DocumentNode } from 'graphql';
import { GraphQLError } from 'graphql';
import { AISENSY_OBSERVED_RATES, AISENSY_SAVED_RATES, AISENSY_WALLET, type AisensyWallet, type ObservedRate, type SavedRates } from '../../src/aisensy-wallet/queries';

type Vars = Record<string, unknown>;

/** One answer to `query`, for the variables `match` accepts; an error when `error` is given. */
const reply = (query: DocumentNode, data: Vars, match: (vars: Vars) => boolean, error?: string): MockedResponse => ({
  request: { query, variables: match },
  result: error ? { errors: [new GraphQLError(error)] } : { data },
  maxUsageCount: 10,
});

export const wallet = (over: Partial<AisensyWallet> = {}): AisensyWallet => ({
  configured: true,
  balance: 1250.5,
  currency: 'INR',
  tier: 'TIER_2',
  daily_limit: 2000,
  daily_limit_state: 'LIMITED',
  quality: 'GREEN',
  status: 'CONNECTED',
  plan: 'Pro',
  plan_renews_on: 'monthly',
  active_users: 12,
  active_users_quota: 50,
  number: '919800000001',
  name: 'Duncit',
  low: false,
  low_at: 500,
  checked_at: '2026-12-05T06:00:00.000Z',
  error: '',
  ...over,
});

export const SAVED: SavedRates = {
  currency_symbol: '₹',
  marketing_per_msg: 0.8,
  utility_per_msg: 0.12,
  authentication_per_msg: 0,
  service_per_msg: 0,
  platform_fee_per_msg: 0.2,
};

export const walletMock = (answer: AisensyWallet, fresh = false, error?: string) =>
  reply(AISENSY_WALLET, { whatsappWallet: { __typename: 'WhatsappWallet', ...answer } }, (vars) => vars.fresh === fresh, error);

export const savedRatesMock = (error?: string) => reply(AISENSY_SAVED_RATES, { whatsappRates: { __typename: 'WhatsappRates', ...SAVED } }, () => true, error);

export const billsMock = (days: number, rows: ObservedRate[], error?: string) =>
  reply(AISENSY_OBSERVED_RATES, { whatsappObservedRates: rows.map((row) => ({ __typename: 'WhatsappObservedRate', ...row })) }, (vars) => vars.days === days, error);
