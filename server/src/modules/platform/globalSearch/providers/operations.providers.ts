import type { SearchProvider, SearchRow } from '../globalSearch.types';

/**
 * Global search providers for the operations consoles: Finance, Loyalty, Support, Legal, the
 * E-commerce store console, Products, Ads, Challenges and Gig Jobs.
 *
 * Each provider names an existing `<name>Table` read that the console's own list already runs, so
 * the resolver's role and scope checks decide what a person finds. Nothing here reads a bank
 * account, UPI id, card, KYC number, token or message body: finance rows show a reference, a name,
 * a status and an amount, the way the list does.
 */

type ProviderSpec = Pick<SearchProvider, 'select' | 'title' | 'subtitle' | 'path' | 'keywords'>;

const text = (value: unknown): string => {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
};

/** "PARTIALLY_REFUNDED" -> "Partially refunded". */
const label = (value: unknown): string => {
  const words = text(value).toLowerCase().replace(/_/g, ' ');
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
};

/** Amount with the row's own currency symbol; no symbol is invented when the row has none. */
const money = (amount: unknown, symbol?: unknown): string => {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '';
  return `${text(symbol)}${Number(amount.toFixed(2))}`;
};

const joined = (...parts: unknown[]): string =>
  parts
    .map(text)
    .filter(Boolean)
    .join(' - ');

const firstOf = (...values: unknown[]): string => values.map(text).find(Boolean) ?? '';

/** `/prefix/<id>` for the row's `id` (or another field), null when the row has none. */
const detailPath =
  (prefix: string, field = 'id') =>
  (row: SearchRow): string | null => {
    const id = text(row[field]);
    return id ? `${prefix}/${encodeURIComponent(id)}` : null;
  };

const listPath = (path: string) => (): string => path;

const provider = (portal: string, entityKey: string, entityLabel: string, table: string, spec: ProviderSpec): SearchProvider => ({
  key: `${portal}.${entityKey}`,
  portal,
  entityKey,
  entityLabel,
  table,
  ...spec,
});

const asBool = (value: unknown, yes: string, no: string): string => (value === true ? yes : no);

/** A virtual gift card code is a redeemable value, so a result only shows its last four characters. */
const maskedCard = (row: SearchRow): string => {
  const code = text(row.code);
  return code ? `Gift card ending ${code.slice(-4)}` : 'Gift card';
};

const FINANCE: readonly SearchProvider[] = [
  provider('finance', 'payment', 'Payment', 'paymentsTable', {
    select: 'id payment_id invoice_no user_name total currency_symbol status',
    title: (row) => firstOf(row.payment_id, row.invoice_no),
    subtitle: (row) => joined(row.user_name, money(row.total, row.currency_symbol), label(row.status)),
    path: detailPath('/payment-logs'),
    keywords: ['payment', 'transaction', 'payment id', 'invoice', 'booking payment', 'receipt', 'paid'],
  }),
  provider('finance', 'failedPayment', 'Failed payment', 'failedPaymentsTable', {
    select: 'id payment_id user_name amount currency_symbol refund_status resolution_state',
    title: (row) => text(row.payment_id),
    subtitle: (row) =>
      joined(row.user_name, money(row.amount, row.currency_symbol), label(row.resolution_state), label(row.refund_status)),
    path: detailPath('/failed-payments'),
    keywords: ['failed payment', 'payment failed', 'declined', 'money debited', 'payment case', 'refund pending'],
  }),
  provider('finance', 'userRefund', 'Refund', 'userRefundsTable', {
    select: 'id payment_id user_name refund_amount currency_symbol status refund_status partial',
    title: (row) => text(row.payment_id),
    subtitle: (row) =>
      joined(
        row.user_name,
        money(row.refund_amount, row.currency_symbol),
        label(row.refund_status) || label(row.status),
        row.partial === true ? 'Partial' : ''
      ),
    path: detailPath('/payment-logs'),
    keywords: ['refund', 'refunded', 'money back', 'user refund', 'refund status', 'cancellation refund'],
  }),
  provider('finance', 'backoutRefund', 'Backout refund', 'backoutRefundRequestsTable', {
    select: 'id backout_no user_name backout_status refund_status refund_amount payment_currency seats',
    title: (row) => text(row.backout_no),
    subtitle: (row) =>
      joined(row.user_name, label(row.backout_status), label(row.refund_status), money(row.refund_amount, row.payment_currency)),
    path: detailPath('/backout-refunds'),
    keywords: ['backout', 'back out', 'backout refund', 'left pod', 'spot filled', 'booking cancelled by member'],
  }),
  provider('finance', 'paymentRelease', 'Payment release', 'podPaymentReleasesTable', {
    select: 'id pod_title status total_requested release_count',
    title: (row) => text(row.pod_title),
    subtitle: (row) =>
      joined(label(row.status), money(row.total_requested), typeof row.release_count === 'number' ? `${row.release_count} payouts` : ''),
    path: detailPath('/payment-release'),
    keywords: ['payment release', 'release', 'payout', 'host payout', 'venue payout', 'settlement', 'complete pod'],
  }),
  provider('finance', 'podWithdrawal', 'Withdrawals by pod', 'podWithdrawalGroupsTable', {
    // The row's id is its pod id; aliased so every provider reads the same `id`.
    select: 'id: pod_id pod_title status attributed_total withdrawal_count',
    title: (row) => text(row.pod_title),
    subtitle: (row) =>
      joined(label(row.status), money(row.attributed_total), typeof row.withdrawal_count === 'number' ? `${row.withdrawal_count} requests` : ''),
    path: detailPath('/withdrawals'),
    keywords: ['withdrawal', 'withdraw', 'payout request', 'wallet withdrawal', 'host withdrawal', 'cash out'],
  }),
  provider('finance', 'sendMoneyTransfer', 'Money transfer', 'sendMoneyTransfersTable', {
    select: 'id transfer_id recipient_name amount category status payout_status',
    title: (row) => text(row.transfer_id),
    subtitle: (row) => joined(row.recipient_name, money(row.amount), label(row.category), label(row.status)),
    path: listPath('/send-money/logs'),
    keywords: ['send money', 'money transfer', 'transfer', 'manual payout', 'payout to user', 'goodwill payment'],
  }),
  provider('finance', 'expense', 'Expense', 'expensesTable', {
    select: 'id expense_id vendor_name category amount',
    title: (row) => firstOf(row.expense_id, row.vendor_name),
    subtitle: (row) => joined(row.vendor_name, row.category, money(row.amount)),
    path: listPath('/ledger'),
    keywords: ['expense', 'expenses', 'ledger', 'vendor', 'bill', 'company expense', 'spend'],
  }),
  provider('finance', 'employeeExpense', 'Employee expense claim', 'employeeExpensesTable', {
    select: 'id claim_id employee_name category amount status merchant',
    title: (row) => firstOf(row.claim_id, row.employee_name),
    subtitle: (row) => joined(row.employee_name, row.category, money(row.amount), label(row.status)),
    path: listPath('/employee-expenses'),
    keywords: ['employee expense', 'expense claim', 'reimbursement', 'claim', 'staff expense'],
  }),
];

const LOYALTY: readonly SearchProvider[] = [
  provider('loyalty', 'coinTransaction', 'Coin transaction', 'coinTransactionsTable', {
    select: 'id user_name type amount reason source',
    title: (row) => firstOf(row.user_name) || 'Coin transaction',
    subtitle: (row) => joined(label(row.type), typeof row.amount === 'number' ? `${row.amount} coins` : '', row.reason),
    path: detailPath('/duncit-coin/transactions'),
    keywords: ['coin', 'coins', 'duncit coin', 'coin ledger', 'coin transaction', 'coin balance', 'earned coins'],
  }),
  provider('loyalty', 'coupon', 'Coupon', 'couponsTable', {
    select: 'id code description discount_pct scope is_active',
    title: (row) => text(row.code),
    subtitle: (row) =>
      joined(typeof row.discount_pct === 'number' ? `${row.discount_pct}% off` : '', label(row.scope), asBool(row.is_active, 'Active', 'Inactive')),
    path: detailPath('/coupons'),
    keywords: ['coupon', 'promo code', 'discount code', 'voucher', 'offer code', 'coupon code'],
  }),
  provider('loyalty', 'giftCard', 'Gift card', 'giftCardsTable', {
    select: 'id code scope_name recipient_name balance status',
    title: maskedCard,
    subtitle: (row) => joined(row.recipient_name, row.scope_name, money(row.balance), label(row.status)),
    path: detailPath('/gift-cards/virtual/cards'),
    keywords: ['gift card', 'giftcard', 'gift voucher', 'gift balance', 'redeem gift card', 'digital gift card'],
  }),
  provider('loyalty', 'giftCardOrder', 'Gift card order', 'giftCardOrdersTable', {
    select: 'id order_no buyer_name total currency_symbol payment_status fulfilment_status',
    title: (row) => text(row.order_no),
    subtitle: (row) =>
      joined(row.buyer_name, money(row.total, row.currency_symbol), label(row.payment_status), label(row.fulfilment_status)),
    path: detailPath('/gift-cards/orders'),
    keywords: ['gift card order', 'gift order', 'gift card purchase', 'physical gift card order', 'gift shipment'],
  }),
  provider('loyalty', 'commissionOffer', 'Commission offer', 'commissionOffersTable', {
    select: 'id name status state discount_pct',
    title: (row) => text(row.name),
    subtitle: (row) =>
      joined(label(row.status), label(row.state), typeof row.discount_pct === 'number' ? `${row.discount_pct}% off commission` : ''),
    path: detailPath('/commission-offers'),
    keywords: ['commission offer', 'commission discount', 'host offer', 'fee waiver', 'offer campaign', 'commission'],
  }),
  provider('loyalty', 'referral', 'Referral', 'referralsTable', {
    select: 'id code referrer_name referred_name payout_status converted',
    title: (row) => text(row.code),
    subtitle: (row) =>
      joined(
        text(row.referrer_name) && text(row.referred_name) ? `${text(row.referrer_name)} invited ${text(row.referred_name)}` : row.referrer_name,
        label(row.payout_status),
        asBool(row.converted, 'Converted', 'Not converted')
      ),
    path: listPath('/referrals/history'),
    keywords: ['referral', 'referral code', 'invite', 'referrer', 'referred user', 'refer and earn'],
  }),
];

const SUPPORT: readonly SearchProvider[] = [
  provider('support', 'reportedProblem', 'Reported problem', 'reportedProblemsTable', {
    select: 'id report_no user_name category status platform',
    title: (row) => text(row.report_no),
    subtitle: (row) => joined(row.user_name, row.category, label(row.status), label(row.platform)),
    path: detailPath('/reported-problems'),
    keywords: ['reported problem', 'problem report', 'bug', 'issue', 'app problem', 'feedback', 'complaint'],
  }),
];

const LEGAL: readonly SearchProvider[] = [
  provider('legal', 'legalDocument', 'Legal document', 'legalDocumentsTable', {
    select: 'id document_no name document_type is_active signing_status',
    title: (row) => firstOf(row.name, row.document_no),
    subtitle: (row) => joined(row.document_no, row.document_type, label(row.signing_status), asBool(row.is_active, 'Active', 'Inactive')),
    path: detailPath('/documents'),
    keywords: ['legal document', 'document', 'agreement', 'nda', 'terms', 'legal template', 'signed document'],
  }),
  provider('legal', 'contract', 'Contract', 'contractsTable', {
    select: 'id contract_no title counterparty status signing_status',
    title: (row) => firstOf(row.title, row.contract_no),
    subtitle: (row) => joined(row.contract_no, row.counterparty, label(row.status), label(row.signing_status)),
    path: listPath('/contracts'),
    keywords: ['contract', 'contracts', 'agreement', 'counterparty', 'signed contract', 'vendor contract'],
  }),
  provider('legal', 'grievance', 'Grievance', 'grievanceTicketsTable', {
    select: 'id grievance_no subject name status',
    title: (row) => firstOf(row.grievance_no, row.subject),
    subtitle: (row) => joined(row.subject, row.name, label(row.status)),
    path: listPath('/grievance/tickets'),
    keywords: ['grievance', 'grievance ticket', 'complaint', 'grievance officer', 'legal complaint', 'it rules'],
  }),
  provider('legal', 'policy', 'Policy', 'policiesTable', {
    select: 'id policy_no title policy_type is_active',
    title: (row) => firstOf(row.title, row.policy_no),
    subtitle: (row) => joined(row.policy_no, row.policy_type, asBool(row.is_active, 'Active', 'Inactive')),
    path: listPath('/policies'),
    keywords: ['policy', 'policies', 'privacy policy', 'terms of service', 'terms and conditions', 'refund policy'],
  }),
  provider('legal', 'healthAppeal', 'Account health appeal', 'healthAppealsTable', {
    select: 'id appeal_no subject_label appellant_name reason status',
    title: (row) => firstOf(row.appeal_no, row.subject_label),
    subtitle: (row) => joined(row.subject_label, row.appellant_name, label(row.reason), label(row.status)),
    path: listPath('/account-health-appeals'),
    keywords: ['appeal', 'account health', 'health score appeal', 'penalty appeal', 'strike appeal'],
  }),
];

// E-commerce store console (ecomm.duncit.com). Partner Brand rows live under the Products console below.
const ECOMM: readonly SearchProvider[] = [
  provider('ecomm-portal', 'storeOrder', 'Store order', 'storeOrdersTable', {
    select: 'id order_no buyer_name total currency_symbol fulfilment_status payment_method',
    title: (row) => text(row.order_no),
    subtitle: (row) =>
      joined(row.buyer_name, money(row.total, row.currency_symbol), label(row.fulfilment_status), label(row.payment_method)),
    path: detailPath('/orders'),
    keywords: ['store order', 'order', 'pet store order', 'ecommerce order', 'cod order', 'shipment', 'awb'],
  }),
  provider('ecomm-portal', 'storeReturn', 'Store return', 'storeReturnsTable', {
    select: 'id return_no order_no buyer_name status refund_amount',
    title: (row) => text(row.return_no),
    subtitle: (row) => joined(row.buyer_name, row.order_no, label(row.status), money(row.refund_amount)),
    path: detailPath('/returns'),
    keywords: ['store return', 'return', 'return request', 'ecommerce return', 'rto', 'product return'],
  }),
  provider('ecomm-portal', 'storeTicket', 'Store ticket', 'storeSupportTicketsTable', {
    select: 'id ticket_no subject name order_no status',
    title: (row) => text(row.ticket_no),
    subtitle: (row) => joined(row.subject, row.name, row.order_no, label(row.status)),
    path: detailPath('/support'),
    keywords: ['store ticket', 'support ticket', 'pet store support', 'complaint', 'help request', 'shopper message'],
  }),
  provider('ecomm-portal', 'storeCustomer', 'Store customer', 'storeCustomersTable', {
    select: 'id email name orders spent',
    title: (row) => firstOf(row.name, row.email),
    subtitle: (row) => joined(row.email, typeof row.orders === 'number' ? `${row.orders} orders` : '', money(row.spent)),
    path: detailPath('/customers', 'email'),
    keywords: ['store customer', 'customer', 'buyer', 'shopper', 'guest customer', 'customer email'],
  }),
  provider('ecomm-portal', 'storeProduct', 'Store product', 'storeAdminProductsTable', {
    select: 'id product_name sku brand_name status price available',
    title: (row) => text(row.product_name),
    subtitle: (row) => joined(row.sku, row.brand_name, label(row.status), money(row.price)),
    path: detailPath('/products'),
    keywords: ['store product', 'product', 'sku', 'catalogue item', 'pet product', 'ecommerce product', 'listing'],
  }),
  provider('ecomm-portal', 'storeCoupon', 'Store coupon', 'storeCouponsTable', {
    select: 'id code description discount_pct is_active',
    title: (row) => text(row.code),
    subtitle: (row) =>
      joined(typeof row.discount_pct === 'number' ? `${row.discount_pct}% off` : '', row.description, asBool(row.is_active, 'Active', 'Inactive')),
    path: listPath('/coupons'),
    keywords: ['store coupon', 'coupon', 'promo code', 'discount code', 'ecommerce coupon', 'voucher'],
  }),
];

/** Pod shop orders open in Products; pet store (ecomm) orders have their own console and are skipped. */
const podShopOrderPath = (row: SearchRow): string | null =>
  row.channel === 'POD_SHOP' ? detailPath('/orders')(row) : null;

/** A brand's own product opens under its brand, a Duncit product in the Duncit inventory. */
const inventoryProductPath = (row: SearchRow): string | null => {
  const id = text(row.id);
  if (!id) return null;
  if (row.ownership !== 'BRAND') return `/inventory/${encodeURIComponent(id)}/edit`;
  const brandId = text(row.brand_id);
  return brandId ? `/catalog/brands/${encodeURIComponent(brandId)}/products/${encodeURIComponent(id)}/edit` : null;
};

const PRODUCTS: readonly SearchProvider[] = [
  provider('products', 'inventoryProduct', 'Inventory product', 'inventoryProductsTable', {
    select: 'id product_name sku brand_id brand_name ownership status selling_price',
    title: (row) => text(row.product_name),
    subtitle: (row) =>
      joined(row.sku, row.ownership === 'BRAND' ? firstOf(row.brand_name, 'Brand product') : 'Duncit product', label(row.status), money(row.selling_price)),
    path: inventoryProductPath,
    keywords: ['inventory', 'inventory product', 'pod shop product', 'sku', 'stock', 'duncit product', 'brand product'],
  }),
  provider('products', 'podShopOrder', 'Pod shop order', 'productOrdersTable', {
    select: 'id order_no buyer_name total currency_symbol fulfilment_status channel',
    title: (row) => text(row.order_no),
    subtitle: (row) => joined(row.buyer_name, money(row.total, row.currency_symbol), label(row.fulfilment_status)),
    path: podShopOrderPath,
    keywords: ['pod shop order', 'pod order', 'order', 'product order', 'shipment', 'delivery', 'awb'],
  }),
  provider('products', 'partnerBrand', 'Partner brand', 'ecommBrandsTable', {
    select: 'id brand_no brand_name city status is_active',
    title: (row) => firstOf(row.brand_name, row.brand_no),
    subtitle: (row) => joined(row.brand_no, row.city, label(row.status), asBool(row.is_active, 'Active', 'Inactive')),
    path: detailPath('/ecomm/brands'),
    keywords: ['partner brand', 'brand', 'brand review', 'brand onboarding', 'seller', 'brand request'],
  }),
  provider('products', 'podShopReturn', 'Pod shop return', 'podShopReturnsTable', {
    select: 'id return_no order_no buyer_name status gross',
    title: (row) => text(row.return_no),
    subtitle: (row) => joined(row.buyer_name, row.order_no, label(row.status), money(row.gross)),
    path: listPath('/returns'),
    keywords: ['pod shop return', 'return', 'return request', 'product return', 'returned item'],
  }),
];

const ADS: readonly SearchProvider[] = [
  provider('ads', 'adRequest', 'Ad request', 'myAdRequestsTable', {
    select: 'id trace_id ad_title ad_kind status position estimated_cost currency_symbol',
    title: (row) => firstOf(row.ad_title, row.trace_id),
    subtitle: (row) =>
      joined(row.trace_id, label(row.ad_kind), label(row.status), label(row.position), money(row.estimated_cost, row.currency_symbol)),
    path: detailPath('/ads'),
    keywords: ['ad', 'ads', 'ad request', 'advertisement', 'banner', 'campaign', 'sponsored', 'promotion'],
  }),
];

const CHALLENGE: readonly SearchProvider[] = [
  provider('challenge', 'challenge', 'Challenge', 'challengesTable', {
    select: 'id name is_active participant_mode',
    title: (row) => text(row.name),
    subtitle: (row) => joined(label(row.participant_mode), asBool(row.is_active, 'Active', 'Inactive')),
    path: listPath('/challenges'),
    keywords: ['challenge', 'challenges', 'contest', 'competition', 'game', 'challenge template'],
  }),
  provider('challenge', 'podChallenge', 'Pod challenge', 'podChallengesTable', {
    select: 'id name pod_title status enabled',
    title: (row) => firstOf(row.name, row.pod_title),
    subtitle: (row) => joined(row.pod_title, label(row.status), asBool(row.enabled, 'Enabled', 'Disabled')),
    path: listPath('/pod-challenges'),
    keywords: ['pod challenge', 'live challenge', 'challenge result', 'winner', 'leaderboard', 'pod game'],
  }),
];

const GIG_JOBS: readonly SearchProvider[] = [
  provider('gig-jobs', 'gigJob', 'Gig job', 'gigJobsAdminTable', {
    select: 'id title city status event_type budget openings poster_name',
    title: (row) => text(row.title),
    subtitle: (row) => joined(row.city, label(row.event_type), label(row.status), row.poster_name),
    path: listPath('/gigs'),
    keywords: ['gig', 'gig job', 'job', 'event job', 'freelance job', 'opening', 'hiring'],
  }),
  provider('gig-jobs', 'freelancer', 'Freelancer', 'freelancersAdminTable', {
    select: 'id display_name city experience_years is_available',
    title: (row) => text(row.display_name),
    subtitle: (row) =>
      joined(row.city, typeof row.experience_years === 'number' ? `${row.experience_years} yrs` : '', asBool(row.is_available, 'Available', 'Unavailable')),
    path: listPath('/freelancers'),
    keywords: ['freelancer', 'freelancers', 'gig worker', 'talent', 'photographer', 'dj', 'artist profile'],
  }),
  provider('gig-jobs', 'gigInterest', 'Gig interest', 'gigInterestsAdminTable', {
    select: 'id job_title freelancer_name',
    title: (row) => firstOf(row.job_title, row.freelancer_name),
    subtitle: (row) => joined(row.freelancer_name, row.job_title),
    path: listPath('/interests'),
    keywords: ['gig interest', 'interest', 'application', 'applicant', 'job application', 'applied'],
  }),
];

export const OPERATIONS_SEARCH_PROVIDERS: readonly SearchProvider[] = [
  ...FINANCE,
  ...LOYALTY,
  ...SUPPORT,
  ...LEGAL,
  ...ECOMM,
  ...PRODUCTS,
  ...ADS,
  ...CHALLENGE,
  ...GIG_JOBS,
];
