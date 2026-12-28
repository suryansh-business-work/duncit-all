import type { MockedResponse } from '@apollo/client/testing';
import {
  MAIL_PREFERENCE_ANALYTICS,
  MAIL_PREFERENCE_LOGS_TABLE,
  MAIL_PREFERENCE_LOG_DETAIL,
  WA_PREFERENCE_LOGS_TABLE,
  WA_PREFERENCE_LOG_DETAIL,
  type MailPreferenceAnalytics,
  type MailPreferenceLogDetail,
  type MailPreferenceLogRow,
  type PreferenceCategory,
  type WaPreferenceLogDetail,
  type WaPreferenceLogRow,
} from '../../src/pages/mail-preferences-page/queries';

/**
 * Mail Preferences mocks. The row factories feed column tests directly; the
 * `MockedResponse` builders carry `__typename`, so the cache behaves like
 * production.
 */
export const makeMailPreferenceLogRow = (over: Partial<MailPreferenceLogRow> = {}): MailPreferenceLogRow => ({
  id: 'mpl1',
  email: 'asha@example.com',
  user_id: 'u1',
  user_name: 'Asha Rao',
  category: 'marketing',
  enabled: false,
  source: 'MWEB',
  source_detail: 'mweb.duncit.com',
  trigger: 'SETTINGS',
  reason: '',
  wording: '',
  ref_kind: '',
  ref_id: '',
  ref_name: '',
  created_at: '2026-09-10T09:00:00.000Z',
  ...over,
});

export const makeWaPreferenceLogRow = (over: Partial<WaPreferenceLogRow> = {}): WaPreferenceLogRow => ({
  id: 'wpl1',
  destination: '919876543210',
  user_id: 'u1',
  user_name: 'Asha Rao',
  category: 'marketing',
  enabled: false,
  source: 'NATIVE',
  source_detail: 'android',
  trigger: 'SETTINGS',
  reason: '',
  wording: '',
  created_at: '2026-09-10T09:00:00.000Z',
  ...over,
});

export const makeMailPreferenceAnalytics = (over: Partial<MailPreferenceAnalytics> = {}): MailPreferenceAnalytics => ({
  range_days: 30,
  people_opted_out: 12,
  people_opted_out_all: 3,
  opt_outs: 18,
  opt_ins: 5,
  by_category: [{ category: 'marketing', opted_out_now: 12, opt_outs: 18, opt_ins: 5 }],
  by_source: [{ key: 'MWEB', count: 16 }],
  ...over,
});

const CATEGORIES: PreferenceCategory[] = [
  { category: 'marketing', required: false, enabled: false },
  { category: 'billing', required: true, enabled: true },
];

export const makeMailPreferenceDetail = (over: Partial<MailPreferenceLogDetail> = {}): MailPreferenceLogDetail => {
  const log = over.log ?? makeMailPreferenceLogRow();
  return { log, preference: { categories: CATEGORIES }, history: [log], ...over };
};

export const makeWaPreferenceDetail = (over: Partial<WaPreferenceLogDetail> = {}): WaPreferenceLogDetail => {
  const log = over.log ?? makeWaPreferenceLogRow();
  return { log, preference: { categories: CATEGORIES }, history: [log], ...over };
};

const typed = <T extends object>(__typename: string, value: T) => ({ __typename, ...value });

export const mailPreferenceAnalyticsMock = (
  summary: MailPreferenceAnalytics = makeMailPreferenceAnalytics(),
): MockedResponse => ({
  request: { query: MAIL_PREFERENCE_ANALYTICS, variables: { range_days: summary.range_days } },
  result: {
    data: {
      mailPreferenceAnalytics: typed('MailPreferenceAnalytics', {
        ...summary,
        by_category: summary.by_category.map((row) => typed('MailPreferenceCategoryStat', row)),
        by_source: summary.by_source.map((row) => typed('MailPreferenceBucket', row)),
      }),
    },
  },
  maxUsageCount: 5,
});

/** A page of the change log, whatever the grid asked for. */
export const mailPreferenceLogsMock = (rows: MailPreferenceLogRow[]): MockedResponse => ({
  request: { query: MAIL_PREFERENCE_LOGS_TABLE, variables: () => true },
  result: {
    data: {
      mailPreferenceLogsTable: typed('MailPreferenceLogTablePage', {
        rows: rows.map((row) => typed('MailPreferenceLog', row)),
        total: rows.length,
        page: 1,
        page_size: 100,
      }),
    },
  },
  maxUsageCount: 5,
});

export const waPreferenceLogsMock = (rows: WaPreferenceLogRow[]): MockedResponse => ({
  request: { query: WA_PREFERENCE_LOGS_TABLE, variables: () => true },
  result: {
    data: {
      whatsappPreferenceLogsTable: typed('WaPreferenceLogTablePage', {
        rows: rows.map((row) => typed('WaPreferenceLog', row)),
        total: rows.length,
        page: 1,
        page_size: 100,
      }),
    },
  },
  maxUsageCount: 5,
});

const categories = (rows: PreferenceCategory[], typename: string) => rows.map((row) => typed(typename, row));

/** One change in full; null is a change that no longer exists. */
export const mailPreferenceDetailMock = (id: string, detail: MailPreferenceLogDetail | null): MockedResponse => ({
  request: { query: MAIL_PREFERENCE_LOG_DETAIL, variables: { id } },
  result: {
    data: {
      mailPreferenceLogDetail: detail && typed('MailPreferenceLogDetail', {
        log: typed('MailPreferenceLog', detail.log),
        preference: typed('MailPreference', {
          email: detail.log.email,
          categories: categories(detail.preference.categories, 'MailPreferenceCategory'),
        }),
        history: detail.history.map((row) => typed('MailPreferenceLog', row)),
      }),
    },
  },
  maxUsageCount: 5,
});

export const waPreferenceDetailMock = (id: string, detail: WaPreferenceLogDetail | null): MockedResponse => ({
  request: { query: WA_PREFERENCE_LOG_DETAIL, variables: { id } },
  result: {
    data: {
      whatsappPreferenceLogDetail: detail && typed('WaPreferenceLogDetail', {
        log: typed('WaPreferenceLog', detail.log),
        preference: typed('WaPreference', {
          destination: detail.log.destination,
          categories: categories(detail.preference.categories, 'WaPreferenceCategory'),
        }),
        history: detail.history.map((row) => typed('WaPreferenceLog', row)),
      }),
    },
  },
  maxUsageCount: 5,
});
