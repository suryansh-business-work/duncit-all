export const scheduledJobTypeDefs = /* GraphQL */ `
  "One run of a scheduled background job."
  type ScheduledJobRunEntry {
    started_at: String!
    duration_ms: Float!
    ok: Boolean!
    "Why it failed, with emails, phone numbers, card numbers and secrets masked. Null when it worked."
    error: String
  }

  """
  A background job the server runs on a timer (coin expiry, WhatsApp sends,
  app store syncs and the rest), and how its runs went. Written by the
  scheduler leader after every run; a job that has not run for 30 days drops off.
  """
  type ScheduledJob {
    "The part of Duncit it belongs to, as its logs name it, e.g. coin-expiry."
    component: String!
    "What it does there, e.g. sweep."
    operation: String!
    "How often it runs, in milliseconds."
    interval_ms: Float!
    runs: Int!
    failures: Int!
    "Failed runs in a row up to the last one; 0 when the last run worked."
    consecutive_failures: Int!
    last_started_at: String!
    last_finished_at: String!
    last_duration_ms: Float!
    last_ok: Boolean!
    "When a run last worked; null if none has."
    last_ok_at: String
    "When a run last failed; null if none has."
    last_failed_at: String
    "Why the last failed run failed, masked like error."
    last_error: String
    "No run has finished in twice its interval: stopped, stuck, or slower than its interval."
    overdue: Boolean!
    "Its last 20 runs, oldest first."
    recent: [ScheduledJobRunEntry!]!
  }

  extend type Query {
    "Every timer job and how its runs went, by component and operation. failing_only: only the jobs whose last run failed or that are overdue."
    scheduledJobs(failing_only: Boolean): [ScheduledJob!]!
  }
`;
