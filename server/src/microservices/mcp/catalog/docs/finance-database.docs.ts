import type { FieldDocs } from '../field-docs';

/** Finance’s records in PostgreSQL, read directly: payments, refunds, wallets, coins, payouts, orders and their ledger. */
export const FINANCE_DATABASE_DOCS: FieldDocs = {
  'QUERY:financeDatabase': {
    summary:
      'What is in the PostgreSQL finance database: every table and view with its columns and record count, and how far the copy from MongoDB is (complete, last checked, values that could not be copied). Read it before financeDatabaseRows when you do not know the table. To prove both databases agree, read the table migration_check: one row per comparison, ok false where they differ; and the table shadow_read: for each money question of the apps, how often PostgreSQL was asked too and how often its answer differed (shadow_difference says in which fields); its row movements posted again counts the wallet, coin and gift card movements PostgreSQL posted itself, as a daily rehearsal; its rows movements written together and records written together count what was written in both databases in the same moment. The table write_switch says whether that is on (together) for balances (wallets, coins, gift cards) and for records (payments, refunds, releases, withdrawals, orders and the rest), and whether PostgreSQL has the last word (decides): on the balances, or, for records, by stopping a transaction that breaks a rule of money. owns on the row records says that PostgreSQL owns the financial records: each write happens in both databases or in neither, and none happens while PostgreSQL is away; shadow_difference then names records somebody changed in MongoDB alone under records changed without PostgreSQL. Its row reports writes nothing: while decides is on, payment totals of reports are read from PostgreSQL. The table broken_rule names every record that breaks such a rule (more refunded than paid, one Razorpay payment for two checkouts, a withdrawal or release that differs from the wallet); it should be empty. available false means this environment has no PostgreSQL yet. Finance roles only.',
  },
  'QUERY:financeDatabaseRows': {
    summary:
      'Fetches payment logs, wallet and coin transactions, withdrawals, gift cards, expenses, orders, rentals, venue plans or any other finance table straight from the PostgreSQL database: rows as lists in the order of columns, newest first, with the total. Read only. Unless owns is on in the table write_switch, MongoDB owns these records and this is a copy seconds behind it; test payments are included. Contact and billing details, bank account numbers, gift card codes and salaries are not in here. Finance roles only.',
    args: {
      table:
        'payment_log (the default): one row per payment with its bill, refund and failure, in rupees. payment_timeline: every step, event and refund of a payment; filter by payment_no. wallet_log: wallet transactions. coin_log: Duncit Coin transactions. withdrawal_log: withdrawals with their payout. pod_settlement: what each finished pod pays out. balance_check: each balance next to the sum of its movements. release_check: each release next to what reached the wallet, in paise. These are in rupees, or in coins. Others are listed by financeDatabase; there, columns ending in _paise are paise: divide by 100 for rupees.',
      'query.search': 'Finds this text in any text column, such as a payment number, a buyer’s name or a Razorpay id.',
      'query.sort_by': 'A column of the table. Left out: the newest first.',
      'query.filters':
        'field is a column of the table. value for eq, ne, gte, lte and contains; values for in (any number) and between (lowest, highest); neither for is_true and is_false. Dates are ISO 8601. An unknown column or a value that does not fit is refused with the reason.',
    },
  },
};
