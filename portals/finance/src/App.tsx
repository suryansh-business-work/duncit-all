import { Navigate, Route, Routes } from 'react-router';
import { createAuthed, ProfilePage } from '@duncit/shell';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import PodProfitCalculatorPage from './pages/calculators/pod-profit';
import {
  DefaultDeductionsPage,
  FoodMenuDefaultsPage,
  GstTaxPage,
  RentedItemsPage,
  RentedItemsSettingsPage,
  PodFinancePage,
  PodFinanceDetailPage,
  BackoutRefundPage,
  BackoutRefundDetailPage,
  CancellationsDashboardPage,
  HostCancelPage,
  VenueCancelPage,
  UserRefundLogsPage,
  PaymentLogsPage,
  PaymentDetailPage,
  RoundOffsPage,
  FailedPaymentsPage,
  FailedPaymentDetailPage,
  PaymentTracePage,
  OrderRefundsPage,
  PaymentReleasePage,
  PaymentReleaseDetailPage,
  WithdrawalsPage,
  PodWithdrawalDetailPage,
  WithdrawalSettingsPage,
  WithdrawalLogsPage,
  BankChecksPage,
  UserPayoutCyclesPage,
  BankCheckDetailPage,
  SendMoneyPage,
  SendMoneyLogsPage,
  PayrollRunsPage,
  PayrollRunDetailPage,
  InvoiceManagementPage,
  InvoiceTemplatePage,
  LedgerPage,
  PodExpensePage,
  EmployeeExpensePage,
  ExpenseDashboardPage,
  ExpenseSettingsPage,
  SlackAlertsPage,
  PayoutCyclesPage,
  StartupDashboardPage,
} from './pages/finance';
import AppShell from './components/AppShell';
import MovedToLoyalty from './components/MovedToLoyalty';
import { getToken } from './lib/session';

const authed = createAuthed({ getToken, wrap: (el) => <AppShell>{el}</AppShell> });

/** Old Finance addresses of the screens that moved to the Loyalty console, and
 * where each one lives now — so a bookmark still opens the right screen. */
const MOVED_TO_LOYALTY: ReadonlyArray<readonly [from: string, to: string]> = [
  ['/duncit-coin/dashboard', '/duncit-coin/dashboard'],
  ['/duncit-coin/transactions', '/duncit-coin/transactions'],
  ['/duncit-coin/settings', '/duncit-coin/settings'],
  ['/gift-cards/dashboard', '/gift-cards/virtual/dashboard'],
  ['/gift-cards/cards', '/gift-cards/virtual/cards'],
  ['/gift-cards/logs', '/gift-cards/virtual/logs'],
  ['/referrals', '/referrals/history'],
];

export default function App() {
  return (
    <Routes>
        <Route path="/profile" element={authed(<ProfilePage />)} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={authed(<DashboardPage />)} />
      <Route path="/startup-dashboard" element={authed(<StartupDashboardPage />)} />
      <Route path="/default-deductions" element={authed(<DefaultDeductionsPage />)} />
      <Route path="/food-menu-defaults" element={authed(<FoodMenuDefaultsPage />)} />
      <Route path="/gst-tax" element={authed(<GstTaxPage />)} />
      <Route path="/rented-items" element={authed(<RentedItemsPage />)} />
      <Route path="/rented-items/settings" element={authed(<RentedItemsSettingsPage />)} />
      <Route path="/pod-finance" element={authed(<PodFinancePage />)} />
      <Route path="/pod-finance/:podId" element={authed(<PodFinanceDetailPage />)} />
      <Route path="/backout-refunds" element={authed(<BackoutRefundPage />)} />
      <Route path="/backout-refunds/:id" element={authed(<BackoutRefundDetailPage />)} />
      <Route path="/cancellations" element={authed(<CancellationsDashboardPage />)} />
      <Route path="/cancellations/venue" element={authed(<VenueCancelPage />)} />
      <Route path="/cancellations/host" element={authed(<HostCancelPage />)} />
      <Route path="/user-refund-logs" element={authed(<UserRefundLogsPage />)} />
      <Route path="/payment-logs" element={authed(<PaymentLogsPage />)} />
      <Route path="/payment-logs/:id" element={authed(<PaymentDetailPage />)} />
      <Route path="/round-offs" element={authed(<RoundOffsPage />)} />
      <Route path="/failed-payments" element={authed(<FailedPaymentsPage />)} />
      <Route path="/failed-payments/:id" element={authed(<FailedPaymentDetailPage />)} />
      <Route path="/payment-trace" element={authed(<PaymentTracePage />)} />
      {/* One shop per route — the pod shop and the pet store never share a list. */}
      <Route path="/pod-shop/payment-logs" element={authed(<PaymentLogsPage key="pod-shop" shop="POD_SHOP" />)} />
      <Route path="/pod-shop/order-refunds" element={authed(<OrderRefundsPage key="pod-shop" shop="POD_SHOP" />)} />
      <Route path="/ecomm/payment-logs" element={authed(<PaymentLogsPage key="ecomm" shop="ECOMM" />)} />
      <Route path="/ecomm/order-refunds" element={authed(<OrderRefundsPage key="ecomm" shop="ECOMM" />)} />
      <Route path="/payment-release" element={authed(<PaymentReleasePage />)} />
      <Route path="/payment-release/:requestId" element={authed(<PaymentReleaseDetailPage />)} />
      <Route path="/withdrawals" element={authed(<WithdrawalsPage />)} />
      <Route path="/withdrawals/settings" element={authed(<WithdrawalSettingsPage />)} />
      <Route path="/withdrawals/logs" element={authed(<WithdrawalLogsPage />)} />
      <Route path="/bank-verification" element={authed(<BankChecksPage />)} />
      <Route path="/user-payout-cycles" element={authed(<UserPayoutCyclesPage />)} />
      <Route path="/bank-verification/:id" element={authed(<BankCheckDetailPage />)} />
      <Route path="/send-money" element={authed(<SendMoneyPage />)} />
      <Route path="/send-money/logs" element={authed(<SendMoneyLogsPage />)} />
      {/* HR approves a month's payroll; Finance releases it here. The run page is what HR's email links to. */}
      <Route path="/payroll" element={authed(<PayrollRunsPage />)} />
      <Route path="/payroll/:runId" element={authed(<PayrollRunDetailPage />)} />
      {/* Static /settings outranks this dynamic segment in the router's own
          ranking, so the sibling order here is presentation only. */}
      <Route path="/withdrawals/:podId" element={authed(<PodWithdrawalDetailPage />)} />
      <Route path="/invoices" element={authed(<InvoiceManagementPage />)} />
      <Route path="/invoices/venue" element={authed(<InvoiceTemplatePage kind="venue" />)} />
      <Route path="/invoices/host" element={authed(<InvoiceTemplatePage kind="host" />)} />
      <Route path="/invoices/product" element={authed(<InvoiceTemplatePage kind="product" />)} />
      <Route path="/ledger" element={authed(<LedgerPage />)} />
      <Route path="/pod-expenses" element={authed(<PodExpensePage />)} />
      <Route path="/employee-expenses" element={authed(<EmployeeExpensePage />)} />
      <Route path="/expenses/dashboard" element={authed(<ExpenseDashboardPage />)} />
      <Route path="/settings/expenses" element={authed(<ExpenseSettingsPage />)} />
      <Route path="/settings/slack-alerts" element={authed(<SlackAlertsPage />)} />
      {MOVED_TO_LOYALTY.map(([from, to]) => (
        <Route key={from} path={from} element={<MovedToLoyalty to={to} />} />
      ))}
      <Route path="/payouts" element={authed(<PayoutCyclesPage />)} />
      <Route path="/calculators/pod-profit" element={authed(<PodProfitCalculatorPage />)} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
