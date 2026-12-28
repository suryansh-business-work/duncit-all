import type { FieldDocs } from '../field-docs';

/** Finance’s records in PostgreSQL, read directly: payment logs, refunds, payouts and their history. */
export const FINANCE_DATABASE_DOCS: FieldDocs = {
  'QUERY:financeDatabase': {
    summary:
      'What is in the PostgreSQL finance database: every table and view with its columns and record count, and how far the copy from MongoDB is (complete, last checked, values that could not be copied). Read it before financeDatabaseRows when you do not know the table. available false means this environment has no PostgreSQL yet. Finance roles only.',
  },
  'QUERY:financeDatabaseRows': {
    summary:
      'Fetches payment logs, or any other finance table, straight from the PostgreSQL database: rows as lists in the order of columns, newest first, with the total. Read only. Until the switch-over MongoDB owns these records and this is a copy seconds behind it; test payments are included. Contact and billing details are not in here. Finance roles only.',
    args: {
      table:
        'payment_log (the default): one row per payment with its bill, refund and failure, in rupees. payment_timeline: every step, event and refund of a payment; filter by payment_no. Others are listed by financeDatabase; there, columns ending in _paise are paise: divide by 100 for rupees.',
      'query.search': 'Finds this text in any text column, such as a payment number, a buyer’s name or a Razorpay id.',
      'query.sort_by': 'A column of the table. Left out: the newest first.',
      'query.filters':
        'field is a column of the table. value for eq, ne, gte, lte and contains; values for in (any number) and between (lowest, highest); neither for is_true and is_false. Dates are ISO 8601. An unknown column or a value that does not fit is refused with the reason.',
    },
  },
};
