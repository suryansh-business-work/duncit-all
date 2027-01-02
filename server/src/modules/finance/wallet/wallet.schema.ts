export const walletTypeDefs = /* GraphQL */ `
  enum WithdrawalStatus {
    PENDING
    PAID
    REJECTED
  }

  enum WithdrawalMethod {
    UPI
    IMPS
    NEFT
  }

  """
  The capacity a payout was withdrawn in. Stamped on the withdrawal when it is
  requested and never resolved live, so it cannot change with the user's roles.
  """
  enum WithdrawerRole {
    HOST
    VENUE_OWNER
    ECOMM_MANAGER
    CLUB_ADMIN
  }

  type Wallet {
    balance: Float!
    currency_symbol: String!
    "The cycle this person's withdrawal requests follow: their own choice, else Duncit's default for their role."
    payout_mode: PayoutMode!
    "The person's own payout cycle. Null = they follow Duncit's default."
    payout_mode_choice: PayoutMode
    "Duncit's payout cycle for this person's role (Finance › Payout Cycles)."
    default_payout_mode: PayoutMode!
    next_payout_at: String!
    "Which of the four capacities this wallet withdraws in (precedence: VENUE_OWNER, CLUB_ADMIN, ECOMM_MANAGER, HOST)."
    withdrawer_role: WithdrawerRole!
    "Role-wise minimum withdrawal amount that applies to this wallet."
    min_withdrawal_amount: Float!
    "balance >= min_withdrawal_amount, decided server-side — clients must not re-derive it."
    can_withdraw: Boolean!
    "Withdrawals requested and not yet paid or rejected. Already taken out of balance."
    on_hold_amount: Float!
    "Payouts raised for the caller that Finance has not decided yet. Not in balance."
    pending_payouts_amount: Float!
    "The caller's verified payout accounts, masked. Empty = no withdrawal can be requested."
    verified_payout_accounts: [MyPayoutAccount!]!
  }

  "Role-wise minimum withdrawal amounts (Finance → Withdrawals → Withdrawal Settings)."
  type WithdrawalMinimums {
    host: Float!
    venue_owner: Float!
    ecomm_manager: Float!
    club_admin: Float!
  }

  "Every role is optional: the ones sent are updated, the rest keep their stored value."
  input UpdateWithdrawalMinimumsInput {
    host: Float
    venue_owner: Float
    ecomm_manager: Float
    club_admin: Float
  }

  type WalletTransaction {
    id: ID!
    type: String!
    amount: Float!
    balance_after: Float!
    source: String!
    reason: String!
    pod_id: ID
    created_at: String!
    "The withdrawal id, else the payout release id, else the entry's own id."
    reference: String!
    "Where the entry stands today, worded as on the account statement."
    status: WalletStatementRowStatus!
    "The pod an earning came from; empty for a withdrawal."
    pod_title: String!
    "The payout leg an earning was raised as; null for a withdrawal or a reversal."
    payout_kind: PaymentReleaseKind
    """
    The amount before deductions, as frozen on the payout. Null when no recorded
    figures add up to this credit; amount is then the only figure to show.
    """
    gross_amount: Float
    "Each recorded deduction between gross_amount and amount."
    deductions: [WalletDeduction!]!
    "myPayoutStatementFile answers a PDF for this entry."
    has_payout_statement: Boolean!
    "The payout whose Duncit commission invoice commissionInvoiceFile answers; null when there is none."
    commission_invoice_release_id: ID
  }

  "What was taken from a payout. NOT_APPROVED is the part Finance did not approve."
  enum WalletDeductionType {
    COMMISSION
    VENUE_BILL
    GST
    DUNCIT_SHARE
    NOT_APPROVED
    "Income tax deducted at source from an e-commerce participant."
    TDS
    "GST tax collected at source from a registered supplier."
    TCS
    "GST on Duncit's commission, charged on top of it."
    COMMISSION_GST
  }

  type WalletDeduction {
    type: WalletDeductionType!
    "The rate the line was worked out at, where the payout recorded one."
    pct: Float
    amount: Float!
  }

  """
  Which pod's earnings funded a slice of a withdrawal.

  Decided once, when the withdrawal is requested, by drawing the withdrawer's
  un-withdrawn pod credits oldest first. It is an accounting attribution, not a
  physical fact — a wallet holds one fungible balance — so Finance reads it as
  "where this money came from", never as a separate payable.
  """
  type WithdrawalAllocation {
    pod_id: ID!
    "Frozen at request time, so a soft-deleted pod still renders a title."
    pod_title: String!
    release_id: String!
    kind: PaymentReleaseKind!
    "The capacity THIS pod's money was earned in, derived from the payout leg."
    role: WithdrawerRole!
    amount: Float!
  }

  "One pod somebody has withdrawn against — a row of the Withdrawal Payments list."
  type PodWithdrawalGroup {
    pod_id: ID!
    pod_title: String!
    "Every partner who has raised a withdrawal against this pod so far."
    requested_from: [WithdrawerRole!]!
    "APPROVED only when every request against this pod has been paid."
    status: PodWithdrawalStatus!
    "Sum of the slices attributed to this pod across those requests."
    attributed_total: Float!
    withdrawal_count: Int!
    last_requested_at: String!
  }

  enum PodWithdrawalStatus {
    PENDING
    APPROVED
  }

  type PodWithdrawalGroupPage {
    rows: [PodWithdrawalGroup!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type WalletWithdrawal {
    id: ID!
    withdrawal_id: String!
    user_id: ID!
    beneficiary_name: String!
    beneficiary_email: String!
    amount: Float!
    withdrawer_role: WithdrawerRole!
    status: WithdrawalStatus!
    payout_method: WithdrawalMethod!
    account_holder_name: String!
    account_number: String!
    ifsc_code: String!
    upi_id: String!
    scheduled_for: String!
    reject_reason: String!
    requested_at: String!
    "Empty on a rejected request — the money went back, so the pods are free again."
    allocations: [WithdrawalAllocation!]!
    reviewed_at: String
    paid_at: String
    created_at: String!
    "What the person asked for. amount is what was approved once Finance partially approves."
    requested_amount: Float!
    "Finance's decision — separate from the payout, which can still fail after an approval."
    approval_status: ApprovalStatus!
    approved_amount: Float
    decision_reason: String!
    reviewed_by_name: String!
    "What the bank says. Null until a payout is started."
    payout_status: PayoutStatus
    "The one label to show: the decision until a payout starts, then the payout's state."
    display_status: MoneyOutStatus!
    razorpay_payout_id: String!
    payout_utr: String!
    payout_failure_reason: String!
    payout_attempt: Int!
    payout_initiated_at: String
    payout_completed_at: String
    "Where the money goes, with the account number or UPI id masked."
    destination_masked: String!
  }

  "Server-side table page for the shared table engine (withdrawalRequestsTable)."
  type WalletWithdrawalTablePage {
    rows: [WalletWithdrawal!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  enum WalletStatementFormat {
    PDF
    CSV
  }

  "Where a withdrawal's debit stands today, or what a credit was: CREDITED (an earning), REVERSED (a rejected withdrawal handed back), else the withdrawal's own status."
  enum WalletStatementRowStatus {
    CREDITED
    REVERSED
    PENDING
    PAID
    REJECTED
  }

  """
  A statement period as two calendar days, both inclusive, written yyyy-MM-dd
  and read in the app time zone (Admin > Settings) — never the device's. The
  server refuses a period that is back to front, reaches into the future, or
  covers more than 366 days (one financial year).
  """
  input WalletStatementInput {
    from: String!
    to: String!
  }

  "One wallet ledger entry. Exactly one of debit / credit is non-zero."
  type WalletStatementRow {
    id: ID!
    occurred_at: String!
    "POD_COMPLETION, WITHDRAWAL or WITHDRAWAL_REVERSAL — the ledger's own source."
    kind: String!
    "The withdrawal id, else the payout release id, else the entry's own id."
    reference: String!
    description: String!
    debit: Float!
    credit: Float!
    "Balance after this entry. Null when the statement could not be reconciled."
    balance: Float
    status: WalletStatementRowStatus!
  }

  type WalletStatementTotals {
    transaction_count: Int!
    total_credits: Float!
    total_debits: Float!
    earnings_credited: Float!
    "Every withdrawal requested in the period; the three below split it by where each stands today."
    withdrawals_requested: Float!
    withdrawals_paid: Float!
    withdrawals_pending: Float!
    withdrawals_rejected: Float!
    "Rejected withdrawals whose amount came back to the wallet in the period."
    reversals_credited: Float!
  }

  """
  The signed-in user's wallet account statement for a period.

  opening_balance + total_credits - total_debits = closing_balance, always. When
  the stored ledger does not agree with that sum, balances_reconciled is false
  and every balance is null rather than a number that does not add up.
  """
  type WalletStatement {
    account_name: String!
    account_email: String!
    currency_symbol: String!
    time_zone: String!
    period_from: String!
    period_to: String!
    generated_at: String!
    balances_reconciled: Boolean!
    opening_balance: Float
    closing_balance: Float
    rows: [WalletStatementRow!]!
    totals: WalletStatementTotals!
  }

  "The statement as a file to save under this name."
  type WalletStatementFile {
    filename: String!
    mime: String!
    content_base64: String!
    "0 for a nil statement — a period with no transactions still downloads."
    transaction_count: Int!
  }

  input RequestWithdrawalInput {
    amount: Float!
    "UPI for a UPI account; IMPS or NEFT for a bank account."
    payout_method: WithdrawalMethod!
    "One of myPayoutAccounts. When given, the account fields below are ignored."
    account_id: String
    "Older apps: accepted only when these details are one of the person's verified accounts."
    account_holder_name: String
    account_number: String
    ifsc_code: String
    upi_id: String
  }

  "An account Duncit has verified for the signed-in person, its destination masked."
  type MyPayoutAccount {
    "Pass as RequestWithdrawalInput.account_id."
    id: String!
    "USER = the person's own ₹1 bank check; HOST, VENUE, ECOMM_BRAND, CLUB_ADMIN = an approved record."
    source: String!
    label: String!
    payout_method: WithdrawalMethod!
    account_holder_name: String!
    destination_masked: String!
  }

  "One person in Finance › User Payout Cycles."
  type UserPayoutCycleRow {
    user_id: ID!
    name: String!
    email: String!
    phone: String!
    withdrawer_role: WithdrawerRole!
    "The cycle their withdrawal requests follow."
    payout_mode: PayoutMode!
    "Their own choice. Null = Duncit's default."
    payout_mode_choice: PayoutMode
    default_payout_mode: PayoutMode!
    next_payout_at: String!
    "Finance's reason for its last change to their cycle; empty when they chose it."
    payout_mode_reason: String!
    balance: Float!
    "Their own ₹1 bank check: NOT_STARTED, PENDING, APPROVED or REJECTED."
    bank_verification: String!
    bank_destination: String!
  }

  type UserPayoutCyclePage {
    rows: [UserPayoutCycleRow!]!
    total: Int!
    page: Int!
    page_size: Int!
    currency_symbol: String!
    "Tech portal values bank checks and payouts still need: RAZORPAY_KEYS, RAZORPAYX_ACCOUNT_NUMBER. Empty when ready."
    setup_missing: [String!]!
  }

  input ReviewWithdrawalInput {
    status: WithdrawalStatus!
    reason: String
  }

  extend type Query {
    myWallet: Wallet!
    myWalletTransactions: [WalletTransaction!]!
    myWithdrawals: [WalletWithdrawal!]!
    "The caller's own wallet statement. There is no user argument: nobody can ask for another account's."
    myWalletStatement(input: WalletStatementInput!): WalletStatement!
    "The same statement as a PDF or CSV file, base64-encoded."
    myWalletStatementFile(input: WalletStatementInput!, format: WalletStatementFormat!): WalletStatementFile!
    "The payout statement PDF behind one of the caller's own earnings (see has_payout_statement)."
    myPayoutStatementFile(transaction_id: ID!): WalletStatementFile!
    withdrawalRequests(status: WithdrawalStatus): [WalletWithdrawal!]!
    withdrawalRequestsTable(query: TableQueryInput): WalletWithdrawalTablePage!
    """
    Withdrawal Payments, grouped by pod.

    A requested_from filter in the query narrows to pods that partner has
    withdrawn against. It is applied to the allocations BEFORE grouping, so a
    pod's totals only ever count that partner's legs — matching it against the
    grouped row would keep pods whose other partners matched.
    """
    podWithdrawalGroupsTable(query: TableQueryInput): PodWithdrawalGroupPage!
    "One pod's row from that list. Null when nothing has been withdrawn against it."
    podWithdrawalSummary(pod_id: ID!): PodWithdrawalGroup
    "Every withdrawal attributed to one pod — the Withdrawal Payments drill-down."
    podWithdrawalsTable(pod_id: ID!, query: TableQueryInput): WalletWithdrawalTablePage!
    withdrawalMinimums: WithdrawalMinimums!
    "The signed-in person's verified payout accounts, for the withdraw picker."
    myPayoutAccounts: [MyPayoutAccount!]!
    "Finance › User Payout Cycles: everyone who can be paid out, with their cycle and bank check."
    userPayoutCyclesTable(query: TableQueryInput): UserPayoutCyclePage!
  }

  extend type Mutation {
    requestWithdrawal(input: RequestWithdrawalInput!): WalletWithdrawal!
    reviewWithdrawal(withdrawal_id: ID!, input: ReviewWithdrawalInput!): WalletWithdrawal!
      @deprecated(reason: "Use decideWithdrawal: it approves, partially approves or rejects, and pays through Razorpay.")
    updateWithdrawalMinimums(input: UpdateWithdrawalMinimumsInput!): WithdrawalMinimums!
    "Pick your own payout cycle; null goes back to Duncit's default."
    setMyPayoutCycle(mode: PayoutMode): Wallet!
    "Finance changes someone's payout cycle (null = Duncit's default). The reason is saved in their change log."
    setUserPayoutCycle(user_id: ID!, mode: PayoutMode, reason: String!): UserPayoutCycleChange!
  }

  type UserPayoutCycleChange {
    user_id: ID!
    payout_mode_choice: PayoutMode
  }
`;
