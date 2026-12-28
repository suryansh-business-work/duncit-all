import { gql } from '@apollo/client';

export interface MailPreferenceCategoryStat {
  category: string;
  opted_out_now: number;
  opt_outs: number;
  opt_ins: number;
}

export interface MailPreferenceBucket {
  key: string;
  count: number;
}

export interface MailPreferenceAnalytics {
  range_days: number;
  people_opted_out: number;
  people_opted_out_all: number;
  opt_outs: number;
  opt_ins: number;
  by_category: MailPreferenceCategoryStat[];
  by_source: MailPreferenceBucket[];
}

/** What every preference change carries, whichever channel it was on. */
export interface PreferenceChangeRow {
  id: string;
  user_id: string | null;
  user_name: string;
  category: string;
  enabled: boolean;
  source: string;
  source_detail: string;
  /** What the person did; empty on changes from before it was recorded. */
  trigger: string;
  /** A PreferenceOptOutReason key; empty when they did not say. */
  reason: string;
  /** The words they said yes to; empty on a no, and on changes from before it was recorded. */
  wording: string;
  created_at: string | null;
}

/** One change, by one person, to one category of email. */
export interface MailPreferenceLogRow extends PreferenceChangeRow {
  email: string;
  ref_kind: string;
  ref_id: string;
  ref_name: string;
}

/** One switch, by one number, on one kind of WhatsApp message. */
export interface WaPreferenceLogRow extends PreferenceChangeRow {
  destination: string;
}

export interface PreferenceCategory {
  category: string;
  required: boolean;
  enabled: boolean;
}

export interface MailPreferenceLogDetail {
  log: MailPreferenceLogRow;
  preference: { categories: PreferenceCategory[] };
  history: MailPreferenceLogRow[];
}

export interface WaPreferenceLogDetail {
  log: WaPreferenceLogRow;
  preference: { categories: PreferenceCategory[] };
  history: WaPreferenceLogRow[];
}

export const MAIL_PREFERENCE_ANALYTICS = gql`
  query MailPreferenceAnalytics($range_days: Int) {
    mailPreferenceAnalytics(range_days: $range_days) {
      range_days
      people_opted_out
      people_opted_out_all
      opt_outs
      opt_ins
      by_category {
        category
        opted_out_now
        opt_outs
        opt_ins
      }
      by_source {
        key
        count
      }
    }
  }
`;

export const MAIL_PREFERENCE_LOGS_TABLE = gql`
  query MailPreferenceLogsTable($query: TableQueryInput) {
    mailPreferenceLogsTable(query: $query) {
      rows {
        id
        email
        user_id
        user_name
        category
        enabled
        source
        source_detail
        trigger
        reason
        wording
        ref_kind
        ref_id
        ref_name
        created_at
      }
      total
      page
      page_size
    }
  }
`;

export const MAIL_PREFERENCE_LOG_DETAIL = gql`
  query MailPreferenceLogDetail($id: ID!) {
    mailPreferenceLogDetail(id: $id) {
      log {
        id
        email
        user_id
        user_name
        category
        enabled
        source
        source_detail
        trigger
        reason
        wording
        ref_kind
        ref_id
        ref_name
        created_at
      }
      preference {
        email
        categories {
          category
          required
          enabled
        }
      }
      history {
        id
        email
        user_id
        user_name
        category
        enabled
        source
        source_detail
        trigger
        reason
        wording
        ref_kind
        ref_id
        ref_name
        created_at
      }
    }
  }
`;

export const WA_PREFERENCE_LOGS_TABLE = gql`
  query WhatsappPreferenceLogsTable($query: TableQueryInput) {
    whatsappPreferenceLogsTable(query: $query) {
      rows {
        id
        destination
        user_id
        user_name
        category
        enabled
        source
        source_detail
        trigger
        reason
        wording
        created_at
      }
      total
      page
      page_size
    }
  }
`;

export const WA_PREFERENCE_LOG_DETAIL = gql`
  query WhatsappPreferenceLogDetail($id: ID!) {
    whatsappPreferenceLogDetail(id: $id) {
      log {
        id
        destination
        user_id
        user_name
        category
        enabled
        source
        source_detail
        trigger
        reason
        wording
        created_at
      }
      preference {
        destination
        categories {
          category
          required
          enabled
        }
      }
      history {
        id
        destination
        user_id
        user_name
        category
        enabled
        source
        source_detail
        trigger
        reason
        wording
        created_at
      }
    }
  }
`;
