export const ticketTypeDefs = /* GraphQL */ `
  enum TicketStatus {
    OPEN
    PENDING
    RESOLVED
    CLOSED
  }

  enum TicketPriority {
    LOW
    MEDIUM
    HIGH
  }

  enum TicketCategory {
    GENERAL
    PAYMENT
    BOOKING
    SAFETY
    TECHNICAL
    OTHER
  }

  enum TicketAuthorRole {
    USER
    AGENT
    "Automated timeline entry (resolve / reopen), no human author."
    SYSTEM
  }

  "What is wrong with a bought item."
  enum OrderItemIssueType {
    DAMAGED
    DEFECTIVE
    WRONG_ITEM
    MISSING_PARTS
    OTHER
  }

  "Where the order of an item ticket stands now."
  type TicketOrderSummary {
    fulfilment_status: FulfilmentStatus!
    fulfilment_method: FulfilmentMethod!
    currency_symbol: String!
    total: Float!
    payment_ref: String!
    courier_name: String!
    awb: String!
    placed_at: String!
    delivered_at: String
  }

  "The bought item a ticket is about, as it was when the ticket was raised."
  type TicketOrderItem {
    order_id: ID!
    order_no: String!
    product_id: ID!
    variant_id: String!
    name: String!
    variant_label: String!
    image_url: String!
    qty: Int!
    unit_cost: Float!
    currency_symbol: String!
    brand_id: ID
    brand_name: String!
    issue_type: OrderItemIssueType!
    "The order as it stands now; null once the order record is gone."
    order: TicketOrderSummary
  }

  type TicketActor {
    id: ID!
    name: String!
    email: String
    phone: String
    avatar_url: String
    city: String
    state: String
    country: String
    "When the user joined Duncit (ISO)."
    joined_at: String
    is_email_verified: Boolean!
    is_phone_verified: Boolean!
  }

  type TicketMessage {
    id: ID!
    author_id: ID!
    author_role: TicketAuthorRole!
    author_name: String!
    author_photo: String
    body_html: String!
    body_text: String!
    attachments: [String!]!
    created_at: String!
  }

  """
  Where the request came from. WEBSITE is the contact form on duncit.com,
  which anyone can use without an account. EMAIL is a message that arrived in a
  mailbox connected under Mail Automation. STORE is no longer written: the pet
  store's tickets are its own (storeSupportTicketsTable). It stays for older apps.
  """
  enum TicketSource {
    APP
    WEBSITE
    EMAIL
    STORE
  }

  type Ticket {
    id: ID!
    "Human-readable support ticket number, e.g. ST-A1B2C3 (derived from the id)."
    ticket_no: String!
    user: TicketActor!
    source: TicketSource!
    "The address to reply to when there is no account behind the ticket."
    guest_email: String
    subject: String!
    category: TicketCategory!
    "The pod this ticket is about, if it was raised from a pod."
    pod_id: ID
    pod_title: String!
    "The payment (Payment.id) this ticket is about, when it was raised from a checkout."
    payment_id: ID
    "The bought item this ticket is about; null for every other ticket."
    order_item: TicketOrderItem
    status: TicketStatus!
    priority: TicketPriority!
    assignee_id: ID
    assignee_name: String
    last_message_at: String!
    "When the ticket was resolved/closed (drives the reopen window)."
    resolved_at: String
    "Reopen is allowed by the user until this instant (null if not resolved/closed)."
    reopen_deadline: String
    "Satisfaction rating (1-5) left by the owner after resolution; null if none."
    rating: Int
    feedback_comment: String
    feedback_at: String
    "When each side last opened the thread — drives the Sent/Seen ticks (B12)."
    user_last_read_at: String
    agent_last_read_at: String
    message_count: Int!
    messages: [TicketMessage!]!
    created_at: String!
    updated_at: String!
  }

  input CreateTicketInput {
    subject: String!
    category: TicketCategory
    body_html: String
    body_text: String!
    attachments: [String!]
    "Attach the pod this ticket is about (from Contact Support on a pod)."
    pod_id: ID
    pod_title: String
    "Link the ticket to one of the caller's own payments (Payment.id); ignored when it is not theirs."
    payment_id: ID
  }

  input CreateOrderItemTicketInput {
    "One of your own pod-shop orders (myProductOrders id)."
    order_id: ID!
    "The product_id of the order line with the problem."
    product_id: ID!
    "The variant_id of that line; empty for a product without variants."
    variant_id: String
    issue_type: OrderItemIssueType!
    "What is wrong, 10 to 2000 characters."
    description: String!
    "1 to 5 https links to photos of the item, already uploaded."
    photos: [String!]!
  }

  "A page of tickets for the agent list (server-side pagination + sort + search)."
  type TicketPage {
    items: [Ticket!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  extend type Query {
    tickets(
      status: TicketStatus
      assignee_id: ID
      search: String
      page: Int
      page_size: Int
      sort_by: String
      sort_dir: String
      "When set, tickets of this priority list first (display order only — priorities are never modified)."
      priority_first: TicketPriority
      "The table's column filters; fields the list does not allowlist are dropped."
      filters: [TableFilterInput!]
      "Only tickets about a bought item (the Support console's E-commerce queue)."
      order_items_only: Boolean
    ): TicketPage!
    ticket(id: ID!): Ticket
    myTickets: [Ticket!]!
    "The signed-in buyer's own tickets about items of one order, newest first."
    myOrderItemTickets(order_id: ID!): [Ticket!]!
    "Transcript of a ticket (.txt or .docx) — accessible to its owner or a support agent."
    ticketTranscript(ticket_id: ID!, format: TranscriptFormat): SupportChatTranscript!
  }

  extend type Mutation {
    createTicket(input: CreateTicketInput!): Ticket!
    "Report a broken, faulty or wrong item from one of your own pod-shop orders, with photos. Refused while a ticket for that item is still open."
    createOrderItemTicket(input: CreateOrderItemTicketInput!): Ticket!
    replyToTicket(
      ticket_id: ID!
      body_html: String
      body_text: String!
      attachments: [String!]
    ): Ticket!
    updateTicketStatus(ticket_id: ID!, status: TicketStatus!): Ticket!
    "Set a ticket's priority flag (High/Medium/Low) — support agents only."
    updateTicketPriority(ticket_id: ID!, priority: TicketPriority!): Ticket!
    "Mark a ticket thread read (owner or agent) — updates the side's last-read so the other side's ticks turn 'Seen' (B12)."
    markTicketRead(ticket_id: ID!): Ticket!
    "Re-open a resolved/closed ticket (owner within 3 days, or an agent). Reason logged to the thread."
    reopenTicket(ticket_id: ID!, reason: String): Ticket!
    "Mark a ticket resolved (owner OR an agent) — appends a SYSTEM timeline bubble."
    resolveTicket(ticket_id: ID!): Ticket!
    "Leave a 1-5 satisfaction rating + optional comment on a resolved/closed ticket (owner-only, one-time)."
    submitTicketFeedback(ticket_id: ID!, rating: Int!, comment: String): Ticket!
    assignTicket(ticket_id: ID!, assignee_id: ID): Ticket!
    "Email the ticket transcript to an address (defaults to a .docx attachment)."
    emailTicketTranscript(ticket_id: ID!, email: String!, format: TranscriptFormat): Boolean!
  }
`;
