export const venueTableTypeDefs = /* GraphQL */ `
  "Whether people are at a table. About seating only: it never closes or changes an order or a payment."
  enum VenueTableStatus {
    AVAILABLE
    IN_USE
    CLEANING
    RESERVED
  }

  "Who set a table's status last."
  enum VenueTableStatusSource {
    STAFF
    CAMERA
    ORDER
  }

  enum VenueStaffTaskKind {
    "A guest pressed Call a staff member on the table's QR page."
    SERVICE_CALL
    "The table needs clearing."
    CLEAN_TABLE
  }

  enum VenueStaffTaskStatus {
    OPEN
    ACCEPTED
    DONE
  }

  enum VenueStaffTaskSource {
    GUEST_QR
    CAMERA
    STAFF
  }

  "One line of a table's history."
  enum VenueTableHistoryKind {
    STATUS_CHANGED
    SEAT_OCCUPIED
    SEAT_VACANT
    QR_OPENED
    SERVICE_CALLED
    TASK_DONE
    ORDER_PLACED
    ORDER_PAID
  }

  "What a table does on its own."
  type VenueTableAutomations {
    "A paid order at this table goes to the kitchen without a tap."
    send_paid_to_kitchen: Boolean!
    "Guests may call a staff member from the table's QR page."
    notify_staff: Boolean!
    "A camera seeing a table with a paid order empty raises a cleaning task."
    request_cleaning: Boolean!
  }

  "A table's QR: the address its sticker opens and the picture to print or show."
  type VenueTableQrCode {
    "The venue's menu with this table filled in at checkout, and the table's own QR token."
    url: String!
    "The QR as a PNG data URL, ready to show or print."
    qr_data_url: String!
  }

  "One table on a venue's floor plan."
  type VenueTable {
    id: ID!
    venue_id: ID!
    "Unique per venue, e.g. T01."
    label: String!
    "e.g. Window side."
    area: String!
    "e.g. Ground floor."
    floor: String!
    seats: Int!
    "The owner's order within a floor."
    sort: Int!
    status: VenueTableStatus!
    status_changed_at: String!
    status_source: VenueTableStatusSource!
    "When the current stay began; null unless IN_USE."
    occupied_since: String
    "What the table's QR sticker carries. Rotating it retires printed stickers."
    qr_token: String!
    active: Boolean!
    automations: VenueTableAutomations!
    "False when the owner turned AI table status off for this table: a camera never moves it."
    ai_status_enabled: Boolean!
    "Kinds of the table's open staff tasks."
    open_tasks: [VenueStaffTaskKind!]!
  }

  "How many tables are in each status."
  type VenueTableCounts {
    total: Int!
    available: Int!
    in_use: Int!
    cleaning: Int!
    reserved: Int!
  }

  "A venue's floor plan."
  type VenueTableList {
    "Live tables, by floor and the owner's order."
    tables: [VenueTable!]!
    counts: VenueTableCounts!
    "Every floor's name, for the floor tabs."
    floors: [String!]!
  }

  "One line of a table's history."
  type VenueTableHistoryEntry {
    kind: VenueTableHistoryKind!
    at: String!
    from_status: VenueTableStatus
    to_status: VenueTableStatus
    "STAFF, CAMERA, ORDER or GUEST."
    source: String!
    "Owner, a device's name or Guest."
    actor_label: String!
    "How long the stay this line ends lasted."
    stay_minutes: Int
    "The order a placed or paid line is about."
    order_no: String
  }

  "The bill open at a table: rung up at the counter and not paid or voided yet."
  type VenueTableOpenOrder {
    id: ID!
    order_no: String!
    "OPEN or HELD."
    status: VenuePosOrderStatus!
    total_paise: Int!
  }

  "One table with its recent history."
  type VenueTableDetail {
    id: ID!
    venue_id: ID!
    label: String!
    area: String!
    floor: String!
    seats: Int!
    sort: Int!
    status: VenueTableStatus!
    status_changed_at: String!
    status_source: VenueTableStatusSource!
    occupied_since: String
    qr_token: String!
    active: Boolean!
    automations: VenueTableAutomations!
    open_tasks: [VenueStaffTaskKind!]!
    "The newest open or held bill at the table; null when there is none, or for a device that does not bill."
    open_order: VenueTableOpenOrder
    "Newest first; at most 30 lines."
    history: [VenueTableHistoryEntry!]!
  }

  "What a table's QR tells a guest's phone: enough to fill the table in on the menu page."
  type VenueTableQr {
    venue_id: ID!
    venue_name: String!
    table_label: String!
    table_area: String!
    "Whether the page shows Call a staff member."
    can_call_staff: Boolean!
  }

  "A guest's staff call."
  type VenueStaffCall {
    called: Boolean!
    "True when a call for this table was already waiting for staff."
    already_called: Boolean!
    called_at: String!
  }

  "Something a table needs from the staff."
  type VenueStaffTask {
    id: ID!
    venue_id: ID!
    table_id: ID!
    table_label: String!
    kind: VenueStaffTaskKind!
    status: VenueStaffTaskStatus!
    source: VenueStaffTaskSource!
    "Who took it: Owner or a device's name."
    accepted_by: String!
    accepted_at: String
    done_by: String!
    done_at: String
    created_at: String!
  }

  type VenueStaffTaskCounts {
    open: Int!
    accepted: Int!
    "Finished since the start of today, in the admin's time zone."
    done_today: Int!
  }

  type VenueStaffTaskList {
    "At most 100; oldest first, newest first for DONE."
    tasks: [VenueStaffTask!]!
    counts: VenueStaffTaskCounts!
  }

  input VenueTableAutomationsInput {
    send_paid_to_kitchen: Boolean
    notify_staff: Boolean
    request_cleaning: Boolean
  }

  input SaveVenueTableInput {
    "Omit to add a table."
    id: ID
    venue_id: ID!
    "1 to 12 letters, numbers, spaces, - or _. Unique per venue."
    label: String!
    "Up to 40 characters."
    area: String
    "Up to 40 characters."
    floor: String
    "1 to 50."
    seats: Int!
    "0 to 9999. Left out, the table keeps its place in the order; a new one gets 0."
    sort: Int
    "Only the switches sent change."
    automations: VenueTableAutomationsInput
  }

  extend type Query {
    "Venue owner or a device that sees tables: the floor plan (one floor, or all) with a count per status."
    venueTables(venue_id: ID!, floor: String, deviceSession: String): VenueTableList!
    "Venue owner or a device that sees tables: one table with its recent history."
    venueTable(id: ID!, deviceSession: String): VenueTableDetail!
    "Public, rate-limited: the venue and table a QR sticker names, so the menu page fills the table in. Null for a sticker that no longer works."
    venueTableByQr(qr_token: String!): VenueTableQr
    "Venue owner or a manager device: the table's QR picture and the menu address it opens. Needs food turned on at the venue."
    venueTableQrCode(id: ID!, deviceSession: String): VenueTableQrCode!
    "Venue owner or a register/manager device: the staff's tasks (open and taken by default) with today's counts."
    venueStaffTasks(venue_id: ID!, status: VenueStaffTaskStatus, deviceSession: String): VenueStaffTaskList!
  }

  extend type Mutation {
    "Venue owner or a manager device: add a table (no id) or change one. Status, QR and history are untouched."
    saveVenueTable(input: SaveVenueTableInput!, deviceSession: String): VenueTable!
    "Venue owner or a manager device: take a table off the floor plan. History stays; orders are untouched."
    deleteVenueTable(id: ID!, deviceSession: String): Boolean!
    "Venue owner or a register/manager device: set a table's seating status. Never touches an order or a payment."
    setVenueTableStatus(id: ID!, status: VenueTableStatus!, deviceSession: String): VenueTable!
    "Venue owner or a manager device: a new QR for the table; printed stickers stop working."
    rotateVenueTableQr(id: ID!, deviceSession: String): VenueTable!
    "Public, rate-limited: a guest calls a staff member from the table's QR page. One open call per table."
    callVenueStaff(qr_token: String!): VenueStaffCall!
    "Venue owner or a register/manager device: take a task."
    acceptVenueStaffTask(id: ID!, deviceSession: String): VenueStaffTask!
    "Venue owner or a register/manager device: finish a task. Finishing a cleaning task frees the table."
    completeVenueStaffTask(id: ID!, deviceSession: String): VenueStaffTask!
  }
`;
