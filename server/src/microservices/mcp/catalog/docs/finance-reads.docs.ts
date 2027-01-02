import type { FieldDocs } from '../field-docs';

/**
 * The Finance console's reads and a partner's own money: payments, coupons,
 * expenses, payouts, cancellations, wallets and withdrawals, plus the money
 * read in other consoles: backout refunds, Duncit Coins and printed gift cards. Every figure is
 * the system's own, read as the signed-in person; none is reconciled with the
 * bank or Razorpay.
 */

const UNRECONCILED = "System figures, not reconciled with the bank or Razorpay, and they include test transactions.";
const FINANCE_ONLY = 'Finance roles only.';

export const FINANCE_READ_DOCS: FieldDocs = {
  // ---------------------------------------------------------------- checkout & coupons
  'QUERY:checkoutQuote': {
    summary:
      "What a checkout of this amount would charge the signed-in person: platform fee, GST (0 while Duncit is not GST-registered), round-off and total, less their own unlocked Smart Incentive on the pod. Charges nothing and books nothing.",
    args: {
      'input.amount': 'The amount in rupees before fees: the ticket price plus any add-on products.',
      'input.pod_id': 'The pod being booked. Leave it out for a plain amount with no pod pricing.',
      'input.seats': 'How many tickets. Above 1 the server re-prices from the pod and only the ticket multiplies.',
    },
  },
  'QUERY:previewCoupon': {
    summary:
      'Whether a coupon code would apply for the signed-in person and how much it would take off: ok, the message when it does not, the discount and the final total. Uses nothing up.',
    args: {
      'input.code': 'The coupon code as the shopper typed it.',
      'input.pod_id': 'The pod it is for, when the code is a pod coupon.',
      'input.amount': 'The order total in rupees the discount applies to.',
    },
  },
  'QUERY:productCheckoutGst': {
    summary:
      "The GST a Pod Shop cart's invoice would show at Finance's shop and delivery rates: gst_pct and gst_amount. Null while neither rate is switched on. Orders nothing.",
    args: {
      'input.items': 'The cart lines: product, pod, quantity and variant.',
      'input.delivery_charge': 'The delivery charge in rupees that the shipping quote answered.',
      'input.coupon_code': 'A coupon code the shopper applied, if any.',
    },
  },
  'QUERY:coupons': {
    summary: 'Every coupon matching the filter: code, scope, discount, limits and whether it is active. Admin and loyalty roles.',
    args: {
      'filter.scope': 'GLOBAL, POD or STORE.',
      'filter.pod_id': 'Only the coupons of this pod.',
      'filter.is_active': 'true for active coupons only, false for inactive only.',
      'filter.search': 'Part of the code or its description.',
    },
  },
  'QUERY:couponsTable': {
    summary: 'The Coupons table, paged, sorted and filtered like the console. Admin and loyalty roles.',
  },
  'QUERY:coupon': {
    summary: 'One coupon by id, or null when there is none. Admin and loyalty roles.',
    args: { id: 'The coupon id from finance_coupons_table.' },
  },
  'QUERY:couponsForPod': {
    summary: "The coupons made for one pod (not the global ones; finance_coupons_for_pod_table adds those). Admin and loyalty roles.",
    args: { pod_id: 'The pod.' },
  },

  // ---------------------------------------------------------------- payments
  'QUERY:payments': {
    summary: `Payments matching the filter, newest first. Admin, zonal admin and finance roles. ${UNRECONCILED}`,
    args: {
      'filter.status': 'PENDING, SUCCESS, FAILED or REFUNDED.',
      'filter.user_id': 'Only this buyer.',
      'filter.pod_id': 'Only this pod.',
      'filter.search': 'Part of a payment id, invoice number, Razorpay id, or the buyer\'s name or email.',
      limit: 'How many rows, newest first. Default 200; for more, page finance_payments_table instead.',
    },
  },
  'QUERY:paymentsTable': {
    summary: `The Payment Logs table, paged, sorted and filtered like the console. Admin, zonal admin, finance and logs roles. ${UNRECONCILED}`,
  },
  'QUERY:payment': {
    summary: 'One payment by id, or null when there is none. Admin, zonal admin and finance roles; finance_payment_detail adds what it created and what failed.',
    args: { payment_doc_id: 'The payment id from finance_payments_table.' },
  },
  'QUERY:myPayments': {
    summary: "The signed-in person's own payments, newest first. Nobody else's can be read with it.",
  },

  // ---------------------------------------------------------------- settings
  'QUERY:financeSettings': {
    summary: `Every finance setting: platform fee, default shares and commissions, GST and whether Duncit is registered, payout modes and day, refund days, invoice details and test mode. ${FINANCE_ONLY}`,
  },
  'QUERY:gstSetup': {
    summary: `Duncit's legal name, GSTIN, TAN and address, whether it is GST-registered, the GST rate and switch of each kind of payment, the event and shop category rates, the valid slabs, the commission invoice SAC, whether commission GST is charged on top of the commission and whether the pod shop is held as view only. ${FINANCE_ONLY}`,
  },
  'QUERY:commissionGstTerms': {
    summary:
      "Whether GST is charged on Duncit's commission on product sales, whether it is inside the commission or also taken from the seller's payout, and the rate. Any signed-in person.",
  },
  'QUERY:taxDeductionSettings': {
    summary: `TDS on e-commerce participants and GST TCS: whether each is on, the rates, threshold, which payouts they apply to, what a host is taxed on, the CA confirmation and whether Duncit's TAN and GSTIN are on file. ${FINANCE_ONLY}`,
  },
  'QUERY:taxDeductionReport': {
    summary:
      'Finance roles across the platform (not a City Admin): TDS and TCS recorded on payouts approved in one Indian calendar month, one row per payout with PANs masked, and the totals. Figures are as recorded at approval.',
    args: { month: 'The month as YYYY-MM.' },
  },
  'QUERY:podShopOrdering': {
    summary: 'Whether the pod shop takes orders now, and which brands are still view only. No sign-in needed.',
  },
  'QUERY:bookingTerms': {
    summary:
      'What a guest is told before paying: hosts, venue, the company they book through, the brands supplying products, the minimum paid guests and the refund rules.',
    args: {
      pod_id: 'The pod being booked. Leave out for a pod shop order alone.',
      product_ids: 'Products in the order, to name the brands that supply them.',
    },
  },
  'QUERY:foodSellerTerms': {
    summary:
      'Who sells a food order, as a guest is told before paying: the venue with its address, GST and FSSAI numbers, and the company the order is placed through. No sign-in needed.',
    args: { venue_id: 'The venue the food is ordered from.' },
  },
  'QUERY:publicFinanceSettings': {
    summary:
      'The finance settings a shopper sees: platform fee, the GST charged now (0 while Duncit is not GST-registered), the default back-out deduction, the currency, whether payments run live and the GST rates a product listing can carry. No sign-in needed.',
  },
  'QUERY:withdrawalMinimums': {
    summary: `The smallest withdrawal each partner role may ask for, in rupees: host, venue owner, e-commerce manager and club admin. ${FINANCE_ONLY}`,
  },
  'QUERY:myPayoutAccounts': {
    summary:
      "The signed-in person's OWN verified payout accounts (their ₹1 bank check, or an approved host, venue, brand or club admin record), with the destination masked. A withdrawal may go only to one of these.",
  },
  'QUERY:userPayoutCyclesTable': {
    summary: `Everyone who can be paid out (a payout role, a cycle of their own, or money in their wallet), with the cycle their withdrawals follow, their own choice, the next due date, wallet balance and their ₹1 bank check status with a masked destination. setup_missing names any Razorpay value the Tech portal still needs before bank checks and payouts can run. ${FINANCE_ONLY}`,
    args: { query: 'Search by name, email or phone; filter payout_mode_choice; sort by name, payout_mode_choice or created_at; paged.' },
  },
  'QUERY:sendMoneyOptions': {
    summary: `What Send Money offers: its categories, whether payouts are set up, and the currency. ${FINANCE_ONLY}`,
  },

  // ---------------------------------------------------------------- expenses
  'QUERY:expenses': {
    summary: `Company expenses matching the filter, with refunds against them. ${FINANCE_ONLY}`,
    args: {
      'filter.from': 'Earliest expense date, YYYY-MM-DD.',
      'filter.to': 'Latest expense date, YYYY-MM-DD.',
      'filter.category': 'Only this category.',
      'filter.payment_method': 'Only this payment method.',
      'filter.related_from_type': 'What the expense was filed against: a configured related-from type key.',
      'filter.related_from_id': 'The id of what it was for.',
      'filter.compensation_status': 'Only expenses at this reimbursement status.',
      'filter.compensation_method': 'Only expenses reimbursed this way.',
      'filter.paid_by': 'Part of the name of who paid it.',
      'filter.search': 'Part of the vendor, description, reference, what it was filed against, or who paid.',
      'filter.min_amount': 'Smallest amount in rupees.',
      'filter.max_amount': 'Largest amount in rupees.',
    },
  },
  'QUERY:expensesTable': {
    summary: `The Expenses table, paged, sorted and filtered like the console. ${FINANCE_ONLY}`,
  },
  'QUERY:expenseSummary': {
    summary: `Totals over the expenses matching the filter: net total, gross, refunds, count and by category. Takes the same filter as finance_expenses. ${FINANCE_ONLY} ${UNRECONCILED}`,
  },

  // ---------------------------------------------------------------- calculators
  'QUERY:podCalculators': {
    summary: `The saved pod calculators of one kind. ${FINANCE_ONLY}`,
    args: { kind: 'SINGLE for one pod, MULTI for several.' },
  },
  'QUERY:podCalculator': {
    summary: `One saved pod calculator with its inputs and results, or null when there is none. ${FINANCE_ONLY}`,
    args: { calculator_doc_id: 'The calculator id from finance_pod_calculators.' },
  },

  // ---------------------------------------------------------------- payouts & earnings
  'QUERY:paymentReleaseRequests': {
    summary: `Payout requests raised when pods complete (host, venue, club admin and seller payouts), with their approval status and, on seller payouts, the commission invoice number (download with uploads_download_file commissionInvoiceFile). ${FINANCE_ONLY}`,
    args: {
      'filter.status': 'PENDING, APPROVED or REJECTED.',
      'filter.kind': 'Whose payout: VENUE_BILLING, HOST_PAYMENT, CLUB_ADMIN or ECOMM_PAYMENT (a brand\'s product sales).',
    },
  },
  'QUERY:paymentReleaseRequestsTable': {
    summary: `The payout requests table, paged, sorted and filtered like the console. ${FINANCE_ONLY}`,
  },
  'QUERY:myHostPayouts': {
    summary: "The signed-in host's own payout requests from completed pods, newest first, up to 200, with their approval status.",
  },
  'QUERY:myVenuePayouts': {
    summary: "The signed-in venue owner's payout requests across every venue they own, newest first, up to 200, with their approval status.",
  },
  'QUERY:myHostEarningsSummary': {
    summary: "The signed-in host's earnings: lifetime, this month, still pending, and pods completed.",
  },
  'QUERY:myVenueEarningsSummary': {
    summary: "The signed-in venue owner's earnings across their venues: lifetime, this month, still pending, and pods completed.",
  },
  'QUERY:hostInsights': {
    summary: "The signed-in host's Host Studio charts: their pods by status (cancelled included) and what they were paid each month.",
    args: { months: 'How many months of payouts, the current one included. Default 12.' },
  },
  'QUERY:financeDashboardStats': {
    summary: `The Finance dashboard tiles, each as all-time, this month, last month and the change: revenue, Duncit revenue, GST collected, pending and completed payouts, pod expenses. Duncit revenue is the raw waterfall figure, which also holds the club admin cut; for one pod's five rows use pods_money_split. ${FINANCE_ONLY} ${UNRECONCILED}`,
  },

  // ---------------------------------------------------------------- cancellations
  'QUERY:podCancellations': {
    summary: `Every cancelled pod, newest first, with who cancelled it and what was refunded. ${FINANCE_ONLY}`,
    args: { kind: 'Only pods cancelled by HOST, VENUE, ADMIN, CLUB_ADMIN or SYSTEM.' },
  },
  'QUERY:podCancellationStats': {
    summary: `The Cancel & Refunds tiles: pods cancelled in all and by host, venue, admin and club admin, and the refunds paid. ${FINANCE_ONLY} ${UNRECONCILED}`,
  },

  // ---------------------------------------------------------------- wallets & withdrawals
  'QUERY:myWallet': {
    summary:
      "The signed-in partner's wallet: balance, payout mode and next payout, the role they withdraw as, the minimum withdrawal and whether they can withdraw now.",
  },
  'QUERY:myWalletTransactions': {
    summary: "The signed-in person's last 200 wallet entries, newest first. For a dated statement use finance_my_wallet_statement.",
  },
  'QUERY:myWithdrawals': {
    summary: "The signed-in person's last 100 withdrawal requests, newest first, with their status.",
  },
  'QUERY:withdrawalRequests': {
    summary: `Partners' withdrawal requests, newest first, up to 300; finance_withdrawal_requests_table pages through all of them. ${FINANCE_ONLY}`,
    args: { status: 'PENDING, PAID or REJECTED.' },
  },
  'QUERY:withdrawalRequestsTable': {
    summary: `The Withdrawals table, paged, sorted and filtered like the console. ${FINANCE_ONLY}`,
  },

  // ---------------------------------------------------------------- money read in other consoles
  'QUERY:backoutRefundRequestsTable': {
    summary: 'The Backout Refunds table: members who backed out of a pod, the seats released, the deduction and the refund owed, and whether a replacement filled the seat. Admin and finance roles.',
  },
  'QUERY:backoutRefundRequest': {
    summary: 'One backout refund request with its payment, deduction, estimated refund and refund status, or null when there is none. Admin and finance roles.',
    args: { id: 'The request id from pods_backout_refund_requests_table.' },
  },
  'QUERY:myCoinBalance': {
    summary: "The signed-in person's Duncit Coin balance, what they have earned in all, and the rates they earn coins at on pods and in the shop.",
  },
  'QUERY:myCoinTransactions': {
    summary: "The signed-in person's last 200 Duncit Coin entries, newest first.",
  },
  'QUERY:giftCardDesign': {
    summary: 'One printed gift card design. Loyalty admin roles.',
    args: { id: 'The design id from loyalty_gift_card_designs_table.' },
  },
  'QUERY:giftCardOrderAdmin': {
    summary: 'One printed gift card order with its full history: payment, printing, shipping and delivery. Loyalty admin roles.',
    args: { id: 'The order id from loyalty_gift_card_orders_table.' },
  },
  // ---------------------------------------------------------------- bank verification
  'QUERY:bankChecksTable': {
    summary: `Every ₹1 bank check sent through Razorpay: a person's own verification and the payout account saved on a host, venue, e-commerce brand or club admin, with who it was for, the name entered, the name at the bank and the result. Only the destination's last four characters are shown. ${FINANCE_ONLY}`,
    args: { query: 'Search by name, record or account; filter source (USER, HOST, VENUE, ECOMM_BRAND, CLUB_ADMIN), state, verdict, payout_method or created_at; sort by created_at; paged.' },
  },
  'QUERY:bankCheck': {
    summary: `One ₹1 bank check with its Razorpay contact, fund account and validation ids, who started it and how it ended. ${FINANCE_ONLY}`,
    args: { id: 'The check id from finance_bank_checks_table.' },
  },
  'QUERY:recordBankCheck': {
    summary: "Whether the payout account saved on a host, venue, e-commerce brand or club admin record is verified: NOT_VERIFIED, IN_PROGRESS, VERIFIED, NAME_MISMATCH or FAILED, for the details saved now. Allowed for the record's console editors, Finance, or the record's owner.",
    args: { source: 'HOST, VENUE, ECOMM_BRAND or CLUB_ADMIN.', record_id: 'The record id.' },
  },
  'MUTATION:startRecordBankCheck': {
    summary: "Sends ₹1 to the payout account SAVED on a host, venue, e-commerce brand or club admin record, through Razorpay, and compares the name at the bank with the holder name. It costs ₹1 and counts against the record's daily limit; an already-verified account is refused. The account is read from the record, never from the caller: save the details first. Needs the user's OK. Allowed for the record's console editors, Finance managers, or the record's owner.",
    args: { source: 'HOST, VENUE, ECOMM_BRAND or CLUB_ADMIN.', record_id: 'The record id.' },
  },
  'MUTATION:refreshRecordBankCheck': {
    summary: "Asks Razorpay for the answer to the record's running ₹1 check and returns its status. Free. Same access as startRecordBankCheck.",
    args: { source: 'HOST, VENUE, ECOMM_BRAND or CLUB_ADMIN.', record_id: 'The record id.' },
  },
  'QUERY:giftCardOrderStats': {
    summary: `The printed gift card order tiles: paid orders and their value, awaiting payment, to print, to ship, in transit, delivered, returned or lost, and needing attention. Loyalty admin roles. ${UNRECONCILED}`,
  },
};
