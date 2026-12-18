import type { NestedCatalogue } from '../catalogue';

/**
 * Wallet withdrawal copy — a namespace of its own, not a surface's.
 *
 * The withdrawal rules live in `@duncit/forms/schemas` because mWeb, the
 * partner console AND the native app all ask for the same payout details. The
 * sentences they refuse with have to travel with the rules, and they were in
 * three places before: `mweb.wallet.*`, `partners.walletPage.*`, and English
 * literals hard-coded into the app's schema. The partner console's amount rules
 * were hard-coded too — "Max 5000" reached no translator on any surface.
 *
 * `mweb.wallet.*` and `partners.walletPage.*` keep their other entries; only
 * the validation sentences moved here.
 */
export const WITHDRAW_BUNDLE: NestedCatalogue = {
  withdraw: {
    enterAnAmount: 'Enter an amount',
    maxAmount: 'Max {max}',
    minimumAmount: 'Minimum {min}',
    enterYourUpiId: 'Enter your UPI ID',
    enterAccountNumber: 'Enter account number',
    enterIfscCode: 'Enter IFSC code',
    chooseAccount: 'Choose the account to be paid',
    // Where the money goes: only an account Duncit verified (the ₹1 bank check
    // or an approved partner record). Same words on every wallet.
    account: {
      label: 'Pay to',
      change: 'Change account',
      none: 'Verify a bank account or UPI ID with the ₹1 check before you withdraw.',
      verify: 'Verify an account',
      hint: 'Only verified accounts are shown. Verify another one to add it.',
    },
    // A person's own payout cycle: when their withdrawal requests fall due.
    cycle: {
      title: 'Payout cycle',
      hint: 'When your withdrawal requests are paid. Finance still approves each one.',
      label: 'Paid',
      default: "Duncit's default ({cycle})",
      immediate: 'Instantly, once approved',
      weekly: 'Weekly',
      monthEnd: 'At month end',
      saved: 'Payout cycle saved',
      failed: 'We could not save your payout cycle. Please try again.',
      reasonRequired: 'Say why the payout cycle is being changed',
      reasonTooLong: 'Keep the reason under {max} characters',
    },
    // A withdrawal in the wallet's history once RazorpayX has it: the payout id
    // from the moment it is sent, then the bank's reference (UTR) once the bank
    // confirms it — the two numbers a person quotes to their bank. mWeb and the
    // native app word them identically.
    history: {
      paymentId: 'Payment ID: {id}',
      utr: 'Bank reference (UTR): {utr}',
      copyPaymentId: 'Copy payment ID',
      copyUtr: 'Copy bank reference',
      copied: 'Copied',
      copyFailed: 'Could not copy. Select the text instead.',
    },
    // The wallet's "Download statement" dialog. Here, not under a surface's own
    // namespace, for the same reason as the rules above: the partner console,
    // mWeb and the native app render the same form from the same presets.
    statement: {
      title: 'Download statement',
      intro: 'Every earning, withdrawal and reversal in the period, with your opening and closing balance.',
      periodLabel: 'Period',
      presetToday: 'Today',
      presetThisWeek: 'This week',
      presetThisYear: 'This year',
      presetThisMonth: 'This month',
      presetLastMonth: 'Last month',
      presetLast3Months: 'Last 3 months',
      presetLast6Months: 'Last 6 months',
      presetThisFinancialYear: 'This financial year',
      presetLastFinancialYear: 'Last financial year',
      presetCustom: 'Custom range',
      fromLabel: 'From',
      toLabel: 'To',
      rangeSummary: '{from} to {to}',
      formatLabel: 'Format',
      download: 'Download',
      downloading: 'Preparing statement…',
      downloaded: 'Your statement is ready.',
      emptyPeriod: 'No transactions in this period. Your statement shows the opening and closing balance only.',
      failed: 'We could not prepare your statement. Please try again.',
      retry: 'Try again',
      sharingUnavailable: 'Sharing is not available on this device.',
      errorMissing: 'Choose both dates',
      errorInvalid: 'Enter a valid date',
      errorOrder: 'The end date must be on or after the start date',
      errorFuture: 'A statement cannot include future dates',
      errorTooLong: 'A statement can cover at most {days} days',
    },
  },
};
