/** The financial records in PostgreSQL, to look at and never to change. See services/financeDb. */
export const financeDatabaseTypeDefs = /* GraphQL */ `
  type FinanceDatabaseColumn {
    name: String!
    "PostgreSQL's type: text, bigint, numeric, timestamp with time zone…"
    type: String!
  }

  type FinanceDatabaseTable {
    name: String!
    "What one row is."
    about: String
    "True for a ready-made reading of other tables, with amounts in rupees."
    is_view: Boolean!
    "Null for a view."
    records: Int
    columns: [FinanceDatabaseColumn!]!
  }

  "How far one kind of record has been copied from MongoDB."
  type FinanceDatabaseCopy {
    collection: String!
    records: Int!
    "False until the first full copy is done, and again while it is copied afresh."
    complete: Boolean!
    "Rows the last full check had to add or correct. 0 means it already matched."
    corrected_in_last_check: Int!
    last_full_check_at: String
    last_change_at: String
    "Values that could not be copied as they were and nobody has corrected yet."
    open_problems: Int!
  }

  type FinanceDatabase {
    "False where this environment has no PostgreSQL yet; everything else is then empty."
    available: Boolean!
    tables: [FinanceDatabaseTable!]!
    copies: [FinanceDatabaseCopy!]!
  }

  type FinanceDatabasePage {
    table: String!
    "Names of the values of each row, in order."
    columns: [String!]!
    rows: [[String]!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  extend type Query {
    financeDatabase: FinanceDatabase!
    financeDatabaseRows(table: String = "payment_log", query: TableQueryInput): FinanceDatabasePage!
  }
`;
