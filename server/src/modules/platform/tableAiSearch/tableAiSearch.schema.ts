export const tableAiSearchTypeDefs = /* GraphQL */ `
  input TableAiSearchOptionInput {
    value: String!
    label: String!
  }

  "One filterable column of the grid, as the grid itself describes it."
  input TableAiSearchColumnInput {
    field: String!
    label: String!
    "text, number, date, boolean or enum."
    type: String!
    "The allowed values of an enum column."
    options: [TableAiSearchOptionInput!]
  }

  input TableAiSearchInput {
    "The grid's id; only used to say whose spend this is."
    table: String!
    "What the person typed, in Hindi, Hinglish or English."
    text: String!
    columns: [TableAiSearchColumnInput!]!
  }

  "One column filter, in the shape TableFilterInput takes. Dates are ISO instants covering whole days."
  type TableAiSearchFilter {
    field: String!
    op: String!
    value: String
    values: [String!]
  }

  type TableAiSearchResult {
    "The leftover keyword to search anywhere in a row; empty when the words became filters."
    search: String!
    filters: [TableAiSearchFilter!]!
    "One short sentence saying what the words were understood as."
    summary: String!
  }

  extend type Query {
    """
    AI search for a portal table. Turns what a person typed into the table's own
    column filters plus a keyword. Reads no rows and grants no access: the
    filters run through the table's own query as the caller. Signed in only; the
    call counts against the caller's AI usage limits and the "Table search" switch
    in AI Features.
    """
    tableAiSearch(input: TableAiSearchInput!): TableAiSearchResult!
  }
`;
