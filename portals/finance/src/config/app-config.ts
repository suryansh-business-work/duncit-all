/**
 * Per-app configuration. This is the single source of truth that makes the
 * shared shell (layout, login gating, theme accent, dashboard modules) behave
 * differently for each Duncit console. Everything here is reusable
 * configuration — no dynamic business data lives in this file.
 *
 * `requiredRoles` can be overridden at build/runtime via `VITE_REQUIRED_ROLES`
 * (comma separated) so access control stays dynamic without a code change.
 */
import { parseEnvRoles, type AppConfig } from '@duncit/shell';

export const appConfig = {
  key: 'finance',
  name: 'Finance',
  fullName: 'Duncit Finance',
  tagline: 'Track payouts, invoices and financial reconciliation.',
  taglineKey: 'shell.portal.finance.tagline',
  promoTitle: "Numbers, clarified",
  promoTitleKey: 'shell.portal.finance.promoTitle',
  promoText: "Payouts, invoices and reconciliation — all in one place.",
  promoTextKey: 'shell.portal.finance.promoText',
  portalLabel: 'Finance Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/7869097/pexels-photo-7869097.jpeg',
  // FINANCE_USER (Finance Analyst) signs in read-only: the server gives it
  // every Finance read and refuses every write.
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['FINANCE_MANAGER', 'FINANCE_USER']),
  tokenKey: 'finance_token',
  colorModeKey: 'finance_color_mode',
  accent: { light: '#5eead4', main: '#0d9488', hover: '#0f766e', active: '#115e59' },
  // Main sections, each with its own sub-navigation. Every route URL is
  // unchanged: only the grouping moved, so bookmarks and deep links still work.
  nav: [
    {
      label: 'Overview', labelKey: 'shell.nav.groupOverview',
      icon: 'dashboard',
      children: [
        { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' },
        { label: 'Startup Dashboard', labelKey: 'shell.nav.startupDashboard', to: '/startup-dashboard', icon: 'insights' },
      ],
    },
    {
      label: 'Pods & Settlements', labelKey: 'shell.nav.groupPodSettlements',
      icon: 'analytics',
      children: [
        { label: 'Pod Finance', labelKey: 'shell.nav.podFinance', to: '/pod-finance', icon: 'analytics' },
        { label: 'Payment Release', labelKey: 'shell.nav.paymentRelease', to: '/payment-release', icon: 'payments' },
        { label: 'Payout Cycles', labelKey: 'shell.nav.payoutCycles', to: '/payouts', icon: 'calendar' },
        { label: 'User Payout Cycles', labelKey: 'shell.nav.userPayoutCycles', to: '/user-payout-cycles', icon: 'calendar' },
      ],
    },
    {
      label: 'Payments', labelKey: 'shell.nav.groupPayments',
      icon: 'receipt',
      children: [
        { label: 'Payment Logs', labelKey: 'shell.nav.paymentLogs', to: '/payment-logs', icon: 'receipt' },
        // Checkouts that did not book: the buyer's evidence, the AI + Razorpay check, review and refund.
        { label: 'Failed Payments', labelKey: 'shell.nav.failedPayments', to: '/failed-payments', icon: 'flag' },
        { label: 'Round Offs', labelKey: 'shell.nav.roundOffs', to: '/round-offs', icon: 'percent' },
        // Any payment id, and every payment and log it appears in.
        { label: 'Payment Trace', labelKey: 'shell.nav.paymentTrace', to: '/payment-trace', icon: 'timeline' },
      ],
    },
    {
      label: 'Cancel & Refunds', labelKey: 'shell.nav.cancelAndRefunds',
      icon: 'quote',
      children: [
        { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/cancellations', icon: 'dashboard' },
        { label: 'User Backout Refunds', labelKey: 'shell.nav.userBackoutRefunds', to: '/backout-refunds', icon: 'quote' },
        { label: 'Venue Cancel', labelKey: 'shell.nav.venueCancel', to: '/cancellations/venue', icon: 'storefront' },
        { label: 'Host Cancel', labelKey: 'shell.nav.hostCancel', to: '/cancellations/host', icon: 'receipt' },
        { label: 'User Refund Logs', labelKey: 'shell.nav.userRefundLogs', to: '/user-refund-logs', icon: 'quote' },
      ],
    },
    // The two shops are separate products and are tracked separately: each
    // group is one shop's own payment log and its order-level refunds.
    {
      label: 'Pod Shop', labelKey: 'shell.nav.podShop',
      icon: 'storefront',
      children: [
        { label: 'Payment Logs', labelKey: 'shell.nav.paymentLogs', to: '/pod-shop/payment-logs', icon: 'receipt' },
        { label: 'Order Refunds', labelKey: 'shell.nav.orderRefunds', to: '/pod-shop/order-refunds', icon: 'quote' },
      ],
    },
    {
      label: 'Ecomm (Pet Store)', labelKey: 'shell.nav.ecommPetStore',
      icon: 'marketplace',
      children: [
        { label: 'Payment Logs', labelKey: 'shell.nav.paymentLogs', to: '/ecomm/payment-logs', icon: 'receipt' },
        { label: 'Order Refunds', labelKey: 'shell.nav.orderRefunds', to: '/ecomm/order-refunds', icon: 'quote' },
      ],
    },
    // Money leaving Duncit's bank account: partner withdrawals, and payments Finance sends by hand.
    {
      label: 'Money Out', labelKey: 'shell.nav.groupMoneyOut',
      icon: 'payments',
      children: [
        { label: 'Withdrawal Payments', labelKey: 'shell.nav.withdrawalPayments', to: '/withdrawals', icon: 'payments' },
        { label: 'Withdrawal Logs', labelKey: 'shell.nav.withdrawalLogs', to: '/withdrawals/logs', icon: 'receipt' },
        { label: 'Withdrawal Settings', labelKey: 'shell.nav.withdrawalSettings', to: '/withdrawals/settings', icon: 'tune' },
        { label: 'Bank Verification', labelKey: 'shell.nav.bankVerification', to: '/bank-verification', icon: 'receipt' },
        { label: 'Send Money', labelKey: 'shell.nav.sendMoney', to: '/send-money', icon: 'payments' },
        { label: 'Send Money Logs', labelKey: 'shell.nav.sendMoneyLogs', to: '/send-money/logs', icon: 'receipt' },
        // Salaries: HR approves a month's payroll, Finance releases it and RazorpayX pays it.
        { label: 'Payroll', labelKey: 'shell.nav.payrollRelease', to: '/payroll', icon: 'payments' },
      ],
    },
    // Rented items: every venue rental, and the rules they run under.
    {
      label: 'Rented Items', labelKey: 'shell.nav.rentedItems', icon: 'handshake',
      children: [
        { label: 'Rentals', labelKey: 'shell.nav.rentedItemsBookings', to: '/rented-items', icon: 'receipt' },
        { label: 'Rental Settings', labelKey: 'shell.nav.rentedItemsSettings', to: '/rented-items/settings', icon: 'tune' },
      ],
    },
    {
      label: 'Invoices', labelKey: 'shell.nav.invoices',
      icon: 'description',
      children: [
        { label: 'Business Identity', labelKey: 'shell.nav.businessIdentity', to: '/invoices', icon: 'description' },
        { label: 'Venue Invoice', labelKey: 'shell.nav.venueInvoice', to: '/invoices/venue', icon: 'storefront' },
        { label: 'Host Invoice', labelKey: 'shell.nav.hostInvoice', to: '/invoices/host', icon: 'description' },
        { label: 'Product Invoice', labelKey: 'shell.nav.productInvoice', to: '/invoices/product', icon: 'description' },
      ],
    },
    {
      label: 'Expenses', labelKey: 'shell.nav.expenses',
      icon: 'expenses',
      children: [
        { label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/expenses/dashboard', icon: 'insights' },
        { label: 'Duncit Expenses', labelKey: 'shell.nav.duncitExpenses', to: '/ledger', icon: 'menuBook' },
        { label: 'Pod Expenses', labelKey: 'shell.nav.podExpenses', to: '/pod-expenses', icon: 'receipt' },
        { label: 'Employee Expenses', labelKey: 'shell.nav.employeeExpenses', to: '/employee-expenses', icon: 'quote' },
      ],
    },
    // Duncit Coin, Gift Cards and Referrals moved to the Loyalty console (loyalty.duncit.com).
    {
      label: 'Settings', labelKey: 'shell.nav.settings',
      icon: 'settings',
      children: [
        { label: 'Default Deductions', labelKey: 'shell.nav.defaultDeductions', to: '/default-deductions', icon: 'percent' },
        // Duncit's GSTIN, TAN and the GST rate per payment type.
        { label: 'GST & tax', labelKey: 'shell.nav.gstTax', to: '/gst-tax', icon: 'percent' },
        // GST on venue food orders — what every venue without its own follows.
        { label: 'Food Menu Defaults', labelKey: 'shell.nav.foodMenuDefaults', to: '/food-menu-defaults', icon: 'menuBook' },
        { label: 'Expense Settings', labelKey: 'shell.nav.expenseSettings', to: '/settings/expenses', icon: 'tune' },
        // Which Slack channel each money event is posted to, with a link back to it here.
        { label: 'Slack alerts', labelKey: 'shell.nav.slackAlerts', to: '/settings/slack-alerts', icon: 'notifications' },
      ],
    },
    {
      label: 'Calculators', labelKey: 'shell.nav.calculators',
      icon: 'calculator',
      children: [
        { label: 'Pod Profit', labelKey: 'shell.nav.podProfit', to: '/calculators/pod-profit', icon: 'analytics' },
      ],
    },
  ],
  modules: [
    { title: 'Payouts', description: 'Review and release partner payouts.', icon: 'orders' },
    { title: 'Invoices', description: 'Generate and track invoices and GST.', icon: 'timeline' },
    { title: 'Reconciliation', description: 'Match settlements against the ledger.', icon: 'analytics' },
    { title: 'Reports', description: 'Revenue, fees and financial performance.', icon: 'insights' },
  ],
} satisfies AppConfig;
