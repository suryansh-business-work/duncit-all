const attemptFields = `
    id: ID!
    "USER (a person's own verification) or a BankRecordSource."
    source: String!
    record_id: ID
    record_label: String!
    user_id: ID!
    user_name: String!
    user_email: String!
    account_holder_name: String!
    "The holder name as the bank or UPI app has it."
    registered_name: String!
    payout_method: String!
    destination_last4: String!
    ifsc_code: String!
    "IN_PROGRESS, VERIFIED, NAME_MISMATCH, FAILED or COMPLETED (a check from before the answer was stored)."
    status: String!
    failure_reason: String!
    created_at: String!
    completed_at: String
`;

export const bankCheckTypeDefs = /* GraphQL */ `
  "The partner records whose saved payout account can be checked."
  enum BankRecordSource {
    HOST
    VENUE
    ECOMM_BRAND
    CLUB_ADMIN
  }

  "Where the ₹1 check of a record's saved account stands."
  type RecordBankCheck {
    source: BankRecordSource!
    record_id: ID!
    "False until the saved payout details are complete."
    can_check: Boolean!
    "NOT_VERIFIED, IN_PROGRESS, VERIFIED, NAME_MISMATCH or FAILED — for the details saved now."
    status: String!
    account_holder_name: String!
    "The holder name as the bank or UPI app has it."
    registered_name: String!
    destination_last4: String!
    failure_reason: String!
    checked_at: String
  }

  "One ₹1 bank check, for the Finance console. Only the destination's last four characters are kept."
  type BankCheckRow {${attemptFields}  }

  "A check with its Razorpay references."
  type BankCheckDetail {${attemptFields}
    account_status: String!
    razorpay_contact_id: String!
    razorpay_fund_account_id: String!
    razorpay_validation_id: String!
    "Who started the check."
    initiated_by_name: String!
    "The person's BANK_ACCOUNT verification status, for a USER check."
    verification_status: String
  }

  type BankCheckTablePage {
    rows: [BankCheckRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  extend type Query {
    "Every ₹1 bank check (Finance)."
    bankChecksTable(query: TableQueryInput): BankCheckTablePage!
    "One ₹1 bank check with its Razorpay references and who started it (Finance)."
    bankCheck(id: ID!): BankCheckDetail
    "Whether the payout account saved on a partner record is verified."
    recordBankCheck(source: BankRecordSource!, record_id: ID!): RecordBankCheck!
  }

  extend type Mutation {
    """
    Send the ₹1 check to the payout account saved on the record. It costs ₹1 and
    counts against the record's daily limit.
    """
    startRecordBankCheck(source: BankRecordSource!, record_id: ID!): RecordBankCheck!
    "Ask Razorpay for the answer to the record's running check."
    refreshRecordBankCheck(source: BankRecordSource!, record_id: ID!): RecordBankCheck!
  }
`;
