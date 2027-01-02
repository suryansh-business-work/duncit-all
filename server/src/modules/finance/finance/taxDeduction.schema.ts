export const taxDeductionTypeDefs = /* GraphQL */ `
  "The payouts that can carry TDS or TCS."
  enum TaxPayoutKind {
    HOST_PAYMENT
    VENUE_BILLING
    ECOMM_PAYMENT
  }

  "What a host is taxed on: their own share of a pod, or all its ticket sales."
  enum TaxHostBase {
    HOST_SHARE
    TICKET_SALES
  }

  "TDS on e-commerce participants and GST TCS. Both are off until Finance switches them on."
  type TaxDeductionSettings {
    tds_enabled: Boolean!
    tds_rate_pct: Float!
    "The TDS rate on a payee with no PAN on file."
    tds_no_pan_rate_pct: Float!
    "An individual or HUF with a PAN has no TDS while the year's sales stay at or under this."
    tds_threshold: Float!
    "Once the threshold is crossed, also take TDS on the year's earlier sales under it."
    tds_catch_up: Boolean!
    tds_payout_kinds: [TaxPayoutKind!]!
    tcs_enabled: Boolean!
    tcs_rate_pct: Float!
    tcs_payout_kinds: [TaxPayoutKind!]!
    host_base: TaxHostBase!
    "Who confirmed these rules, and when."
    ca_confirmation: String!
    "Duncit's TAN is on file; TDS cannot be switched on without it."
    has_tan: Boolean!
    "Duncit's GSTIN is on file; TCS cannot be switched on without it."
    has_gstin: Boolean!
  }

  "Only what is sent changes."
  input TaxDeductionSettingsInput {
    tds_enabled: Boolean
    tds_rate_pct: Float
    tds_no_pan_rate_pct: Float
    tds_threshold: Float
    tds_catch_up: Boolean
    tds_payout_kinds: [TaxPayoutKind!]
    tcs_enabled: Boolean
    tcs_rate_pct: Float
    tcs_payout_kinds: [TaxPayoutKind!]
    host_base: TaxHostBase
    ca_confirmation: String
  }

  "One approved payout and what was withheld from it. The PAN is masked."
  type TaxDeductionReportRow {
    release_id: String!
    approved_at: String!
    kind: PaymentReleaseKind!
    beneficiary_name: String!
    pod_title: String!
    payee_pan: String!
    payee_gstin: String!
    gross_amount: Float!
    gst_excluded_amount: Float!
    taxable_amount: Float!
    tds_status: String!
    tds_rate_pct: Float!
    tds_amount: Float!
    tcs_status: String!
    tcs_rate_pct: Float!
    tcs_amount: Float!
    net_paid: Float!
  }

  type TaxDeductionReport {
    month: String!
    rows: [TaxDeductionReportRow!]!
    gross_total: Float!
    taxable_total: Float!
    tds_total: Float!
    tcs_total: Float!
  }

  "The month's report as a CSV file, with whole PANs for the returns."
  type TaxDeductionReportFile {
    filename: String!
    mime: String!
    content_base64: String!
  }

  extend type Query {
    "Finance roles: the TDS and TCS settings."
    taxDeductionSettings: TaxDeductionSettings!
    "Platform-wide Finance roles: TDS and TCS recorded in one month (YYYY-MM)."
    taxDeductionReport(month: String!): TaxDeductionReport!
    "Platform-wide Finance roles: the same month as a CSV file."
    taxDeductionReportFile(month: String!): TaxDeductionReportFile!
  }

  extend type Mutation {
    "Platform-wide Finance admins: change TDS and TCS rules. Applies to payouts approved afterwards."
    updateTaxDeductionSettings(input: TaxDeductionSettingsInput!): TaxDeductionSettings!
  }
`;
