export const storeSupportTypeDefs = /* GraphQL */ `
  "OPEN waits on the store's team, PENDING waits on the shopper."
  enum StoreSupportTicketStatus {
    OPEN
    PENDING
    RESOLVED
    CLOSED
  }

  enum StoreSupportTicketAuthor {
    SHOPPER
    STAFF
    "A note carried over from the Support console."
    SYSTEM
  }

  type StoreSupportTicketMessage {
    id: ID!
    author: StoreSupportTicketAuthor!
    body: String!
    created_at: String!
  }

  input StoreSupportTicketInput {
    name: String!
    email: String!
    phone: String
    subject: String!
    category: TicketCategory
    message: String!
    "The order it is about, when there is one."
    order_no: String
    "A guest's key to that order. With it, the ticket also shows on the order's page."
    access_key: String
  }

  type StoreSupportTicketResult {
    ticket_no: String!
  }

  "A shopper's own pet-store ticket."
  type StoreShopperTicket {
    id: ID!
    ticket_no: String!
    "The order it is about; blank when it is not about one."
    order_no: String!
    subject: String!
    category: TicketCategory!
    status: StoreSupportTicketStatus!
    "False once it is closed."
    can_reply: Boolean!
    messages: [StoreSupportTicketMessage!]!
    last_message_at: String!
    created_at: String!
  }

  type StoreSupportTicketStaffMessage {
    id: ID!
    author: StoreSupportTicketAuthor!
    "Who on the team wrote it; blank for anyone else."
    staff_name: String!
    body: String!
    created_at: String!
  }

  "A pet-store ticket as the store's team works it (SST-000001). Never in Duncit's Support console."
  type StoreSupportTicket {
    id: ID!
    ticket_no: String!
    name: String!
    email: String!
    phone: String!
    is_guest: Boolean!
    "As the shopper typed it, which may match no order."
    order_no: String!
    "The order with that number, when there is one."
    order_id: ID
    "True when the shopper proved the order is theirs."
    order_verified: Boolean!
    subject: String!
    category: TicketCategory!
    status: StoreSupportTicketStatus!
    "False once it is closed; reopen it to reply."
    can_reply: Boolean!
    messages: [StoreSupportTicketStaffMessage!]!
    last_message_at: String!
    created_at: String!
  }

  type StoreSupportTicketTablePage {
    rows: [StoreSupportTicket!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  extend type Query {
    "The signed-in shopper's own pet-store tickets, latest activity first."
    storeMySupportTickets: [StoreShopperTicket!]!
    "The tickets on one order, for its buyer: the account that placed it, or a guest with the order's key."
    storeOrderSupportTickets(order_no: String!, access_key: String): [StoreShopperTicket!]!
    "Pet-store tickets for the store's own team, latest activity first. Searches number, shopper, order and subject; filters by status, category and date."
    storeSupportTicketsTable(query: TableQueryInput): StoreSupportTicketTablePage!
    "One pet-store ticket with its whole conversation, the shopper and the order it names. For the store's own team."
    storeSupportTicket(id: ID!): StoreSupportTicket!
    "Every ticket naming one pet-store order (its id, not its number), newest first, proved or not. For the store's own team."
    storeSupportTicketsForOrder(order_id: ID!): [StoreSupportTicket!]!
  }

  extend type Mutation {
    "A shopper's question or complaint, answered by the store's own team in the ecomm portal."
    storeCreateSupportTicket(input: StoreSupportTicketInput!): StoreSupportTicketResult!
    "A shopper's reply. It puts a resolved ticket back to OPEN; a closed one refuses it."
    storeReplySupportTicket(id: ID!, message: String!, access_key: String): StoreShopperTicket!
    "The team's reply, emailed to the shopper."
    storeAnswerSupportTicket(id: ID!, message: String!): StoreSupportTicket!
    storeSetSupportTicketStatus(id: ID!, status: StoreSupportTicketStatus!): StoreSupportTicket!
  }
`;
