import { gql } from '@apollo/client';

/** Email Warm-up (Communications › Email › Warm-up): the documents and the shapes they return. */

export type WarmupStatus = 'WARMING' | 'READY' | 'NEEDS_RECOVERY' | 'PAUSED' | 'ERROR';

export interface WarmupMailboxRow {
  id: string;
  email: string;
  kind: 'GMAIL' | 'SMTP';
  enabled: boolean;
  status: WarmupStatus;
  health: number | null;
  started_at: string;
  day: number;
  today_quota: number;
  max_per_day: number | null;
  reply_rate: number | null;
  last_error: string;
  sent_7d: number;
  inbox_7d: number;
  spam_7d: number;
  replies_7d: number;
}

export interface WarmupMessageRow {
  id: string;
  kind: 'SEND' | 'REPLY';
  from_email: string;
  to_email: string;
  subject: string;
  status: 'SENT' | 'FAILED' | 'SKIPPED';
  error: string;
  placement: string;
  rescued: boolean;
  replied: boolean;
  sent_at: string;
}

export interface WarmupSettingsData {
  start_per_day: number;
  ramp_per_day: number;
  max_per_day: number;
  reply_rate: number;
  weekdays_only: boolean;
  window_start: string;
  window_end: string;
  timezone: string;
  tag: string;
  label_name: string;
  languages: string[];
  pause_failure_rate: number;
}

export interface WarmupDomainHealth {
  domain: string;
  score: number;
  spf: string;
  dmarc: string;
  dkim_selectors: string[];
  mx: string[];
  blacklisted_on: string[];
  unchecked_lists: string[];
  checked_at: string;
}

export interface WarmupDashboardData {
  max_mailboxes: number;
  mailboxes: number;
  warming: number;
  ready: number;
  needs_recovery: number;
  paused: number;
  errors: number;
  average_health: number | null;
  week: { sent: number; replies: number; failed: number; skipped: number; inbox: number; promotions: number; other_tab: number; spam: number; not_found: number; pending: number };
  daily: { date: string; sent: number; inbox: number; spam: number; replies: number }[];
  domains: WarmupDomainHealth[];
}

export interface WarmupSmtpSender {
  id: string;
  name: string;
  from_address: string;
}

const DOMAIN_FIELDS = `domain score spf dmarc dkim_selectors mx blacklisted_on unchecked_lists checked_at`;
const MAILBOX_FIELDS = `id email kind enabled status health started_at day today_quota max_per_day reply_rate last_error sent_7d inbox_7d spam_7d replies_7d`;
const SETTINGS_FIELDS = `start_per_day ramp_per_day max_per_day reply_rate weekdays_only window_start window_end timezone tag label_name languages pause_failure_rate`;

export const WARMUP_DASHBOARD = gql`
  query EmailWarmupDashboard($days: Int) {
    emailWarmupDashboard(days: $days) {
      max_mailboxes mailboxes warming ready needs_recovery paused errors average_health
      week { sent replies failed skipped inbox promotions other_tab spam not_found pending }
      daily { date sent inbox spam replies }
      domains { ${DOMAIN_FIELDS} }
    }
  }
`;

export const WARMUP_MAILBOXES_TABLE = gql`
  query EmailWarmupMailboxesTable($query: TableQueryInput) {
    emailWarmupMailboxesTable(query: $query) { rows { ${MAILBOX_FIELDS} } total page page_size }
  }
`;

export const WARMUP_MESSAGES_TABLE = gql`
  query EmailWarmupMessagesTable($query: TableQueryInput) {
    emailWarmupMessagesTable(query: $query) {
      rows { id kind from_email to_email subject status error placement rescued replied sent_at }
      total page page_size
    }
  }
`;

export const WARMUP_SETTINGS = gql`
  query EmailWarmupSettings { emailWarmupSettings { ${SETTINGS_FIELDS} } }
`;

export const WARMUP_SMTP_SENDERS = gql`
  query EmailWarmupSmtpSenders { emailWarmupSmtpSenders { id name from_address } }
`;

export const WARMUP_CONNECT_URL = gql`
  mutation EmailWarmupConnectUrl($login_hint: String) { emailWarmupConnectUrl(login_hint: $login_hint) }
`;

export const WARMUP_ADD_SMTP = gql`
  mutation EmailWarmupAddSmtpSender($provider_id: ID!) { emailWarmupAddSmtpSender(provider_id: $provider_id) { ${MAILBOX_FIELDS} } }
`;

export const WARMUP_SET_ENABLED = gql`
  mutation EmailWarmupSetEnabled($id: ID!, $enabled: Boolean!) { emailWarmupSetEnabled(id: $id, enabled: $enabled) { ${MAILBOX_FIELDS} } }
`;

export const WARMUP_REMOVE = gql`
  mutation EmailWarmupRemoveMailbox($id: ID!) { emailWarmupRemoveMailbox(id: $id) }
`;

export const WARMUP_UPDATE_SETTINGS = gql`
  mutation EmailWarmupUpdateSettings($input: WarmupSettingsInput!) { emailWarmupUpdateSettings(input: $input) { ${SETTINGS_FIELDS} } }
`;

export const WARMUP_REGENERATE_TAG = gql`
  mutation EmailWarmupRegenerateTag { emailWarmupRegenerateTag { ${SETTINGS_FIELDS} } }
`;

export const WARMUP_CHECK_DOMAIN = gql`
  mutation EmailWarmupCheckDomain($domain: String!) { emailWarmupCheckDomain(domain: $domain) { ${DOMAIN_FIELDS} } }
`;

export const WARMUP_RUN_NOW = gql`
  mutation EmailWarmupRunNow { emailWarmupRunNow }
`;
