export const venuePosTypeDefs = /* GraphQL */ `
  "Where a bill came from: rung up on a register, or a sale the register made offline and synced."
  enum VenuePosOrderSource {
    REGISTER
    OFFLINE
  }

  enum VenuePosOrderType {
    DINE_IN
    TAKEAWAY
    DELIVERY
  }

  "OPEN and HELD bills can change; PAID and VOID ones are closed."
  enum VenuePosOrderStatus {
    OPEN
    HELD
    PAID
    VOID
  }

  enum VenuePosPaymentMethod {
    UPI
    CASH
    CARD
  }

  "PENDING: a UPI QR waiting to be paid. CONFIRMED: the money is in. FAILED: the QR closed unpaid."
  enum VenuePosPaymentStatus {
    PENDING
    CONFIRMED
    FAILED
  }

  enum VenuePosDiscountKind {
    AMOUNT
    PERCENT
    COUPON
  }

  "ORIGINAL_UPI goes back on the UPI payment through the venue's Razorpay; CASH_DRAWER is paid out of the open till."
  enum VenuePosRefundMethod {
    ORIGINAL_UPI
    CASH_DRAWER
  }

  "PENDING waits for a manager. PROCESSING was sent to Razorpay. PROCESSED is done. REJECTED and FAILED free the money again."
  enum VenuePosRefundStatus {
    PENDING
    PROCESSING
    PROCESSED
    REJECTED
    FAILED
  }

  enum VenueKotStatus {
    NEW
    PREPARING
    READY
    SERVED
  }

  enum VenueStaffRole {
    CASHIER
    MANAGER
    CHEF
    WAITER
  }

  enum VenueShiftStatus {
    OPEN
    CLOSED
  }

  enum VenuePrinterType {
    BLUETOOTH
    NETWORK
  }

  enum VenueOrdersBoardSource {
    "A guest's QR food order (moves on the kitchen screen)."
    QR
    "A counter kitchen ticket (moves with setVenueKotStatus)."
    POS
  }

  enum VenueSalesMethod {
    UPI
    CASH
    CARD
    "Guests' QR food orders, paid online."
    QR
  }

  enum VenuePosOfflineSaleStatus {
    CREATED
    DUPLICATE
    REFUSED
  }

  "A person at the counter or in the kitchen. Their PIN is never sent back."
  type VenueStaffMember {
    id: ID!
    venue_id: ID!
    name: String!
    role: VenueStaffRole!
    active: Boolean!
    pin_set: Boolean!
    "Set while too many wrong PINs keep it locked."
    pin_locked_until: String
    created_at: String!
  }

  type VenueReceiptPrinter {
    type: VenuePrinterType!
    "58 or 80 (mm)."
    width: Int!
    name: String!
  }

  type VenueCardTerminal {
    label: String!
    paired: Boolean!
  }

  type VenueRegisterSettings {
    "A discount, a void or a refund on this register needs a manager's PIN. On by default."
    manager_approval: Boolean!
    barcode_scanner: Boolean!
    receipt_printer: VenueReceiptPrinter
    card_terminal: VenueCardTerminal
    print_receipt_after_payment: Boolean!
    kitchen_stations: [VenueFoodStation!]!
  }

  type VenueRegister {
    id: ID!
    venue_id: ID!
    name: String!
    location: String!
    "The REGISTER device that runs this till."
    device_id: ID
    active: Boolean!
    open_shift_id: ID
    settings: VenueRegisterSettings!
  }

  "Money through a shift's till, in paise, read from the bills."
  type VenueShiftTotals {
    upi_paise: Int!
    cash_paise: Int!
    card_paise: Int!
    total_paise: Int!
    cash_refunds_paise: Int!
    upi_refunds_paise: Int!
  }

  "A cashier's shift on a register. An open shift's figures are live."
  type VenueShift {
    id: ID!
    venue_id: ID!
    register_id: ID!
    register_name: String!
    cashier_staff_id: ID
    cashier_name: String!
    status: VenueShiftStatus!
    opening_cash_paise: Int!
    opened_at: String!
    opened_by: String!
    closed_at: String
    closed_by: String!
    totals: VenueShiftTotals
    order_count: Int!
    "UPI payments still waiting: they land later and are not in the totals."
    pending_upi: Int!
    expected_cash_paise: Int
    counted_cash_paise: Int
    "Counted less expected: negative is a shortfall."
    difference_paise: Int
    "Sales the register said it had not synced when it closed. A warning only."
    unsynced_offline_at_close: Int!
    close_note: String!
  }

  type VenuePosModifierPick {
    group: String!
    name: String!
    price_paise: Int!
  }

  type VenuePosLine {
    id: ID!
    dish_id: ID!
    name: String!
    size: String
    modifiers: [VenuePosModifierPick!]!
    note: String
    qty: Int!
    unit_paise: Int!
    line_paise: Int!
    station: VenueFoodStation!
    kot_id: ID
    "Sent to the kitchen: it can no longer be edited, only voided with approval."
    sent: Boolean!
    voided: Boolean!
  }

  type VenuePosDiscount {
    kind: VenuePosDiscountKind!
    "Paise for AMOUNT, a percent for PERCENT and COUPON."
    value: Float!
    coupon_code: String
    amount_paise: Int!
    reason: String!
    applied_by: String!
    approved_by_staff_id: ID
    approved_at: String
  }

  type VenuePosPayment {
    id: ID!
    method: VenuePosPaymentMethod!
    amount_paise: Int!
    status: VenuePosPaymentStatus!
    client_op_id: String!
    "The items it was for when the guests split by item; empty otherwise."
    line_ids: [ID!]!
    shift_id: ID!
    "The UPI QR to show, while it can still be paid."
    qr_image_url: String
    qr_close_by: String
    razorpay_payment_id: String
    tendered_paise: Int
    change_paise: Int
    card_reference: String
    recorded_by: String!
    failed_reason: String
    created_at: String!
    confirmed_at: String
  }

  type VenuePosRefundAllocation {
    line_id: ID!
    qty: Int!
  }

  type VenuePosRefund {
    id: ID!
    amount_paise: Int!
    reason: String!
    method: VenuePosRefundMethod!
    payment_id: ID
    allocation: [VenuePosRefundAllocation!]!
    status: VenuePosRefundStatus!
    requested_by: String!
    requested_at: String!
    decided_by: String
    approved_by_staff_id: ID
    decided_at: String
    reject_reason: String
    processed_at: String
  }

  "What the receipt prints besides the bill."
  type VenuePosReceipt {
    venue_name: String!
    venue_area: String
    register_name: String!
    currency_symbol: String!
  }

  "A counter bill. Money is whole paise; the server prices every line from the venue's menu."
  type VenuePosOrder {
    id: ID!
    venue_id: ID!
    "The venue's own number, e.g. #033."
    order_no: String!
    source: VenuePosOrderSource!
    "The register's own number for an offline sale, e.g. L01."
    local_no: String
    type: VenuePosOrderType!
    table_id: ID
    table_label: String
    guests: Int!
    register_id: ID!
    shift_id: ID!
    lines: [VenuePosLine!]!
    subtotal_paise: Int!
    discount: VenuePosDiscount
    discount_paise: Int!
    tax_mode: FoodTaxMode!
    gst_pct: Float!
    taxable_paise: Int!
    tax_paise: Int!
    total_paise: Int!
    paid_paise: Int!
    "UPI QRs still waiting."
    pending_paise: Int!
    due_paise: Int!
    refunded_paise: Int!
    "Refunds asked for or on their way, not yet processed."
    refund_requested_paise: Int!
    status: VenuePosOrderStatus!
    held_at: String
    held_by: String
    payments: [VenuePosPayment!]!
    refunds: [VenuePosRefund!]!
    paid_at: String
    voided_at: String
    void_reason: String
    merged_into: ID
    note: String
    created_by: String!
    "Send it back as expected_version to refuse an edit made on a bill another screen changed."
    version: Int!
    created_at: String!
    updated_at: String!
    "Only on venuePosOrder."
    receipt: VenuePosReceipt
  }

  "How many bills each tab holds: open and held of any age, paid and void since the list's day."
  type VenuePosOrderCounts {
    open: Int!
    held: Int!
    paid: Int!
    void: Int!
  }

  type VenuePosOrderList {
    items: [VenuePosOrder!]!
    total: Int!
    page: Int!
    page_size: Int!
    counts: VenuePosOrderCounts!
  }

  type VenuePosPaymentResult {
    order: VenuePosOrder!
    "Null when a bill discounted to nothing was settled without money."
    payment: VenuePosPayment
  }

  type VenueKotLine {
    line_id: ID!
    name: String!
    size: String
    modifiers: [String!]!
    note: String
    qty: Int!
  }

  "A kitchen order ticket, e.g. KOT 061."
  type VenueKot {
    id: ID!
    venue_id: ID!
    order_id: ID!
    order_no: String!
    order_type: VenuePosOrderType!
    table_label: String
    station: VenueFoodStation!
    kot_no: String!
    lines: [VenueKotLine!]!
    "The bill's note for the kitchen."
    note: String
    status: VenueKotStatus!
    sent_at: String!
    ready_at: String
    served_at: String
  }

  type VenuePosKotResult {
    order: VenuePosOrder!
    "Every ticket of the bill."
    kots: [VenueKot!]!
    "The tickets this send printed; empty on a resend."
    new_kot_ids: [ID!]!
  }

  type VenuePosOfflineSaleResult {
    client_op_id: String!
    local_no: String!
    status: VenuePosOfflineSaleStatus!
    order: VenuePosOrder
    "PRICE_CHANGED: the server's price differs from what the register charged."
    warnings: [String!]!
    message: String!
  }

  type VenuePosDishSize {
    name: String!
    ml: Int
    price_paise: Int!
  }

  type VenuePosModifierOption {
    name: String!
    price_paise: Int!
  }

  type VenuePosModifierGroup {
    name: String!
    required: Boolean!
    choose: VenueFoodModifierChoice!
    options: [VenuePosModifierOption!]!
  }

  "What a row of the counter's activity log records."
  enum VenuePosEventType {
    ORDER_CREATED
    ORDER_MERGED
    ORDER_VOIDED
    LINE_VOIDED
    DISCOUNT_APPLIED
    PAYMENT_STARTED
    PAYMENT_CONFIRMED
    PAYMENT_FAILED
    ORDER_PAID
    REFUND_REQUESTED
    REFUND_APPROVED
    REFUND_PROCESSED
    REFUND_REJECTED
    REFUND_FAILED
    SHIFT_OPENED
    SHIFT_CLOSED
    STAFF_SAVED
    STAFF_PIN_SET
    STAFF_REMOVED
    STAFF_PIN_LOCKED
    REGISTER_SAVED
    OFFLINE_SYNCED
  }

  "One row of the counter's activity log. Rows are written by the server and never changed."
  type VenuePosEvent {
    id: ID!
    type: VenuePosEventType!
    "Who did it: Owner, Duncit staff, the device's name, or System."
    actor: String!
    "The manager whose PIN approved it, when one did."
    approved_by: String
    "The bill it was about, when there is one."
    order_no: String
    "The money it was about, in paise, when there is any."
    amount_paise: Int
    created_at: String!
  }

  type VenuePosDish {
    id: ID!
    name: String!
    category: String!
    diet: VenueFoodDiet!
    image_url: String
    "The barcode a register scans to add this dish. Null when it has none."
    barcode: String
    price_paise: Int!
    station: VenueFoodStation!
    available: Boolean!
    sold_out: Boolean!
    sizes: [VenuePosDishSize!]!
    modifier_groups: [VenuePosModifierGroup!]!
  }

  type VenuePosMenu {
    venue_id: ID!
    tax_mode: FoodTaxMode!
    gst_pct: Float!
    currency_symbol: String!
    dishes: [VenuePosDish!]!
  }

  type VenueOrdersBoardLine {
    name: String!
    size: String
    modifiers: [String!]!
    note: String
    qty: Int!
  }

  type VenueOrdersBoardCard {
    "The QR order's or the ticket's id."
    id: ID!
    source: VenueOrdersBoardSource!
    "The order number of a QR order, the ticket number of a ticket."
    title: String!
    order_id: ID!
    order_no: String!
    order_type: VenuePosOrderType
    table_label: String
    station: VenueFoodStation
    status: VenueKotStatus!
    lines: [VenueOrdersBoardLine!]!
    "The whole order's note for the kitchen."
    note: String
    placed_at: String!
    age_seconds: Int!
    movable: Boolean!
  }

  type VenueOrdersBoardCounts {
    active: Int!
    ready: Int!
    served: Int!
  }

  "QR food orders and counter tickets on one board, oldest first."
  type VenueOrdersBoard {
    cards: [VenueOrdersBoardCard!]!
    counts: VenueOrdersBoardCounts!
    oldest_active_seconds: Int
  }

  type VenueSalesByMethod {
    method: VenueSalesMethod!
    paise: Float!
    count: Int!
  }

  type VenueSalesHour {
    "0 to 23 in the report's time zone."
    hour: Int!
    paise: Float!
  }

  "The venue's own sales (counter bills and paid QR food orders). Paise; processed refunds taken off, waiting ones not."
  type VenueSalesReport {
    venue_id: ID!
    from: String!
    to: String!
    tz: String!
    days: Int!
    total_paise: Float!
    gross_paise: Float!
    refunds_paise: Float!
    paid_orders: Int!
    average_order_paise: Float
    previous_total_paise: Float!
    "Against the same number of days just before; null with nothing to compare."
    vs_previous_pct: Float
    by_method: [VenueSalesByMethod!]!
    hourly: [VenueSalesHour!]!
  }

  "Home: today so far, against yesterday, and what is still open at the counter."
  type VenueTodaySummary {
    venue_id: ID!
    from: String!
    tz: String!
    total_paise: Float!
    gross_paise: Float!
    refunds_paise: Float!
    paid_orders: Int!
    average_order_paise: Float
    previous_total_paise: Float!
    vs_previous_pct: Float
    by_method: [VenueSalesByMethod!]!
    hourly: [VenueSalesHour!]!
    open_bills: Int!
    held_bills: Int!
    refunds_waiting: Int!
  }

  "A manager's (or the opening cashier's) PIN, checked on the server."
  input VenuePosApprovalInput {
    staff_id: ID!
    pin: String!
  }

  input SaveVenueStaffMemberInput {
    "Leave out to add someone."
    staff_id: ID
    name: String!
    role: VenueStaffRole!
    active: Boolean
  }

  input SetVenueStaffPinInput {
    staff_id: ID!
    "4 to 6 digits."
    pin: String!
  }

  input VenueReceiptPrinterInput {
    type: VenuePrinterType!
    width: Int!
    name: String
  }

  input VenueCardTerminalInput {
    label: String
    paired: Boolean
  }

  "A setting left out keeps what the register has."
  input VenueRegisterSettingsInput {
    manager_approval: Boolean
    barcode_scanner: Boolean
    receipt_printer: VenueReceiptPrinterInput
    card_terminal: VenueCardTerminalInput
    print_receipt_after_payment: Boolean
    kitchen_stations: [VenueFoodStation!]
  }

  input SaveVenueRegisterInput {
    register_id: ID
    name: String!
    location: String
    device_id: ID
    active: Boolean
    settings: VenueRegisterSettingsInput
  }

  input OpenVenueShiftInput {
    register_id: ID!
    client_op_id: String!
    "Left out: what the last shift on this register counted."
    opening_cash_paise: Int
    "Required on a device: the cashier opening the till, with their PIN."
    cashier: VenuePosApprovalInput
  }

  input CloseVenueShiftInput {
    shift_id: ID!
    counted_cash_paise: Int!
    unsynced_offline_count: Int
    note: String
  }

  input VenuePosModifierPickInput {
    group: String!
    option: String!
  }

  "What was picked; the server prices it from the menu."
  input VenuePosLineInput {
    "An unsent line being edited."
    line_id: ID
    dish_id: ID!
    size: String
    modifiers: [VenuePosModifierPickInput!]
    note: String
    qty: Int!
  }

  input CreateVenuePosOrderInput {
    venue_id: ID!
    register_id: ID!
    client_op_id: String!
    type: VenuePosOrderType!
    table_id: ID
    guests: Int
    lines: [VenuePosLineInput!]
    note: String
  }

  input UpdateVenuePosOrderLinesInput {
    order_id: ID!
    client_op_id: String!
    expected_version: Int
    "The unsent lines as they should now be."
    lines: [VenuePosLineInput!]!
    "Sent lines to void (needs approval)."
    void_line_ids: [ID!]
    approval: VenuePosApprovalInput
    guests: Int
    note: String
  }

  input VenuePosOrderStepInput {
    order_id: ID!
    client_op_id: String!
  }

  input MoveVenuePosOrderTableInput {
    order_id: ID!
    client_op_id: String!
    "Null clears the table."
    table_id: ID
  }

  input MergeVenuePosOrdersInput {
    target_order_id: ID!
    source_order_id: ID!
    client_op_id: String!
  }

  input ApplyVenuePosDiscountInput {
    order_id: ID!
    client_op_id: String!
    kind: VenuePosDiscountKind!
    "Paise for AMOUNT; a percent for PERCENT."
    value: Float
    coupon_code: String
    reason: String!
    approval: VenuePosApprovalInput
  }

  input VoidVenuePosOrderInput {
    order_id: ID!
    client_op_id: String!
    reason: String!
    approval: VenuePosApprovalInput
  }

  input StartVenuePosUpiPaymentInput {
    order_id: ID!
    client_op_id: String!
    amount_paise: Int!
    "The items this share is for when the guests split by item; left out for any other payment."
    line_ids: [ID!]
  }

  input CheckVenuePosUpiPaymentInput {
    order_id: ID!
    payment_id: ID!
  }

  input RecordVenuePosCashPaymentInput {
    order_id: ID!
    client_op_id: String!
    amount_paise: Int!
    tendered_paise: Int!
    "The items this share is for when the guests split by item; left out for any other payment."
    line_ids: [ID!]
  }

  input RecordVenuePosCardPaymentInput {
    order_id: ID!
    client_op_id: String!
    amount_paise: Int!
    "The reference on the terminal's slip."
    card_reference: String!
    "The items this share is for when the guests split by item; left out for any other payment."
    line_ids: [ID!]
  }

  input VenuePosRefundAllocationInput {
    line_id: ID!
    qty: Int!
  }

  input RequestVenuePosRefundInput {
    order_id: ID!
    client_op_id: String!
    amount_paise: Int!
    reason: String!
    method: VenuePosRefundMethod!
    "For ORIGINAL_UPI: the payment to refund. Left out, one that can take it all is chosen."
    payment_id: ID
    allocation: [VenuePosRefundAllocationInput!]
  }

  input DecideVenuePosRefundInput {
    order_id: ID!
    refund_id: ID!
    approval: VenuePosApprovalInput
  }

  "Turning a refund request down moves no money, so it needs no approval."
  input RejectVenuePosRefundInput {
    order_id: ID!
    refund_id: ID!
    reason: String
  }

  input VenuePosOfflineSaleInput {
    client_op_id: String!
    local_no: String!
    type: VenuePosOrderType!
    lines: [VenuePosLineInput!]!
    "Only CASH is accepted offline."
    payment_method: VenuePosPaymentMethod!
    "What the register charged."
    amount_paise: Int!
    tendered_paise: Int!
    "When the sale was made (ISO 8601)."
    created_at: String!
    note: String
  }

  input SyncVenuePosOfflineSalesInput {
    register_id: ID!
    sales: [VenuePosOfflineSaleInput!]!
  }

  extend type Query {
    "The menu a register rings from: every dish with its station, sizes and modifiers, prices in paise, and what is sold out."
    venuePosMenu(
      "The venue whose menu to read."
      venue_id: ID!
      "A paired device's session; leave out when the owner reads."
      deviceSession: String
    ): VenuePosMenu!
    "The venue's counter and kitchen people with their roles and whether their PIN is set or locked. PINs are never returned."
    venueStaffMembers(
      "The venue whose staff to list."
      venue_id: ID!
      "A paired device's session; leave out when the owner reads."
      deviceSession: String
    ): [VenueStaffMember!]!
    "The venue's registers (tills): name, place, the device that runs each, its settings and its open shift."
    venueRegisters(
      "The venue whose registers to list."
      venue_id: ID!
      "A paired device's session; leave out when the owner reads."
      deviceSession: String
    ): [VenueRegister!]!
    "A venue's shifts, newest first, with their cash figures. A register device sees its own till's shifts only."
    venueShifts(
      "The venue whose shifts to list."
      venue_id: ID!
      "Only this register's shifts."
      register_id: ID
      "How many to return, 1 to 100 (default 20)."
      limit: Int
      "A paired device's session; leave out when the owner reads."
      deviceSession: String
    ): [VenueShift!]!
    "One shift with its takings by method, expected and counted cash, and the difference. An open shift's figures are live."
    venueShift(
      "The shift to read."
      id: ID!
      "A paired device's session; leave out when the owner reads."
      deviceSession: String
    ): VenueShift!
    "The counter's activity log, newest first: bills, payments, discounts, refunds, shifts, staff and register changes, with who did each. Owner or the manager's phone only."
    venuePosEvents(
      "The venue whose log to read."
      venue_id: ID!
      "How many rows to return, 1 to 100 (default 50)."
      limit: Int
      "A paired device's session; leave out when the owner reads."
      deviceSession: String
    ): [VenuePosEvent!]!
    "One Orders tab of counter bills (open, held, paid or void) with every tab's count, newest first."
    venuePosOrders(
      "The venue whose bills to list."
      venue_id: ID!
      "The tab: OPEN (default), HELD, PAID or VOID."
      status: VenuePosOrderStatus
      "Part of a bill number, table, register number or note."
      search: String
      "ISO 8601 instant: paid and void bills from then on (default: today). Open and held bills are listed whatever their age."
      since: String
      "Page number from 1."
      page: Int
      "Bills per page, 1 to 100 (default 30)."
      page_size: Int
      "A paired device's session; leave out when the owner reads."
      deviceSession: String
    ): VenuePosOrderList!
    "One counter bill with its lines, payments, refunds and what its receipt prints."
    venuePosOrder(
      "The bill to read."
      id: ID!
      "A paired device's session; leave out when the owner reads."
      deviceSession: String
    ): VenuePosOrder!
    "The kitchen's Orders board: paid QR food orders and counter kitchen tickets, with Active, Ready and Served-today counts and the oldest active age."
    venueOrdersBoard(
      "The venue whose board to read."
      venue_id: ID!
      "A paired device's session; leave out when the owner reads."
      deviceSession: String
    ): VenueOrdersBoard!
    "The venue's own sales (counter bills and paid QR food orders) between two days: total, paid orders, average bill, by method, by hour, against the days before."
    venueSalesReport(
      "The venue to report on."
      venue_id: ID!
      "First day, YYYY-MM-DD."
      from: String!
      "Last day, YYYY-MM-DD; at most 92 days after from."
      to: String!
      "IANA time zone the days are read in (default: the app's zone)."
      tz: String
      "A paired device's session; leave out when the owner reads."
      deviceSession: String
    ): VenueSalesReport!
    "Today's sales so far against yesterday, with the bills still open or held and the refunds waiting for approval."
    venueTodaySummary(
      "The venue to summarise."
      venue_id: ID!
      "A paired device's session; leave out when the owner reads."
      deviceSession: String
    ): VenueTodaySummary!
  }

  extend type Mutation {
    "Add a counter or kitchen person, or change one's name, role or whether they are active. A PIN is set separately."
    saveVenueStaffMember(
      "The venue the person works at."
      venue_id: ID!
      "Who: leave staff_id out to add someone."
      input: SaveVenueStaffMemberInput!
      "A manager device's session; leave out when the owner saves."
      deviceSession: String
    ): VenueStaffMember!
    "Set or change a staff member's 4 to 6 digit PIN, and clear a lock. Typed by the person, never by an assistant."
    setVenueStaffPin(
      "The venue the person works at."
      venue_id: ID!
      "Whose PIN, and the PIN."
      input: SetVenueStaffPinInput!
      "A manager device's session; leave out when the owner sets it."
      deviceSession: String
    ): VenueStaffMember!
    "Switch a staff member off so they can no longer approve or open a till. They are never deleted."
    removeVenueStaffMember(
      "The venue the person works at."
      venue_id: ID!
      "The person to switch off."
      staff_id: ID!
      "A manager device's session; leave out when the owner removes."
      deviceSession: String
    ): VenueStaffMember!
    "Add or change a register: its name, place, the REGISTER device that runs it and its settings (manager approval, printer, card terminal)."
    saveVenueRegister(
      "The venue the register belongs to."
      venue_id: ID!
      "The register; settings left out keep what it has."
      input: SaveVenueRegisterInput!
      "A manager device's session; leave out when the owner saves."
      deviceSession: String
    ): VenueRegister!
    "Open a shift on a register with its opening cash. A device needs the opening cashier's PIN."
    openVenueShift(
      "The register, the opening cash and the cashier."
      input: OpenVenueShiftInput!
      "The register device's session; leave out when the owner opens it."
      deviceSession: String
    ): VenueShift!
    "Close a shift with the cash counted. Takings and expected cash are worked out from the bills."
    closeVenueShift(
      "The shift and the cash counted."
      input: CloseVenueShiftInput!
      "The register device's session; leave out when the owner closes it."
      deviceSession: String
    ): VenueShift!
    "Ring up a counter bill. The server prices every line from the menu; a retried create answers with the same bill."
    createVenuePosOrder(
      "The bill: register, type, table and lines."
      input: CreateVenuePosOrderInput!
      "The register device's session; leave out when the owner rings it up."
      deviceSession: String
    ): VenuePosOrder!
    "Replace the bill's unsent lines; void sent lines with a manager's approval."
    updateVenuePosOrderLines(
      "The bill and its lines as they should now be."
      input: UpdateVenuePosOrderLinesInput!
      "The register device's session; leave out when the owner changes it."
      deviceSession: String
    ): VenuePosOrder!
    "Put a bill on hold. It keeps its id and number."
    holdVenuePosOrder(
      "The bill and this tap's operation id."
      input: VenuePosOrderStepInput!
      "The register device's session; leave out when the owner holds it."
      deviceSession: String
    ): VenuePosOrder!
    "Bring a held bill back, the same bill."
    resumeVenuePosOrder(
      "The bill and this tap's operation id."
      input: VenuePosOrderStepInput!
      "The register device's session; leave out when the owner resumes it."
      deviceSession: String
    ): VenuePosOrder!
    "Move a bill to another table, or off any table. The bill never closes because of its table."
    moveVenuePosOrderTable(
      "The bill and the table."
      input: MoveVenuePosOrderTableInput!
      "The register device's session; leave out when the owner moves it."
      deviceSession: String
    ): VenuePosOrder!
    "Move every line of the source bill onto the target and void the source as merged. Answers the target."
    mergeVenuePosOrders(
      "The bill to keep and the bill to merge in."
      input: MergeVenuePosOrdersInput!
      "The register device's session; leave out when the owner merges."
      deviceSession: String
    ): VenuePosOrder!
    "Take an amount, a percent or a venue coupon off a bill. A register needs a manager's PIN while approval is on."
    applyVenuePosDiscount(
      "The bill, the discount and why."
      input: ApplyVenuePosDiscountInput!
      "The register device's session; leave out when the owner applies it."
      deviceSession: String
    ): VenuePosOrder!
    "Void a bill nothing was paid on, with a manager's approval. Paid money comes back only through a refund."
    voidVenuePosOrder(
      "The bill and why."
      input: VoidVenuePosOrderInput!
      "The register device's session; leave out when the owner voids it."
      deviceSession: String
    ): VenuePosOrder!
    "Send the lines not sent yet to the kitchen: one ticket per station. A resend sends nothing twice."
    sendVenuePosKot(
      "The bill and this tap's operation id."
      input: VenuePosOrderStepInput!
      "The register device's session; leave out when the owner sends it."
      deviceSession: String
    ): VenuePosKotResult!
    "Print a ticket again. Nothing new goes to the kitchen."
    reprintVenuePosKot(
      "The ticket to print again."
      kot_id: ID!
      "The register device's session; leave out when the owner reprints."
      deviceSession: String
    ): VenueKot!
    "Move a kitchen ticket forward: NEW, PREPARING, READY, SERVED. Never back."
    setVenueKotStatus(
      "The ticket to move."
      kot_id: ID!
      "The step it has reached."
      status: VenueKotStatus!
      "The kitchen, register or manager device's session; leave out when the owner moves it."
      deviceSession: String
    ): VenueKot!
    "Show a single-use UPI QR for exactly this amount, on the venue's own Razorpay account."
    startVenuePosUpiPayment(
      "The bill, the amount and this tap's operation id."
      input: StartVenuePosUpiPaymentInput!
      "The register device's session; leave out when the owner takes it."
      deviceSession: String
    ): VenuePosPaymentResult!
    "Ask Razorpay about a waiting UPI payment. It is confirmed only on a capture of exactly the amount."
    checkVenuePosUpiPayment(
      "The bill and the payment."
      input: CheckVenuePosUpiPaymentInput!
      "The register device's session; leave out when the owner checks."
      deviceSession: String
    ): VenuePosPaymentResult!
    "Record cash taken at the counter; the change is worked out on the server."
    recordVenuePosCashPayment(
      "The bill, the amount and the cash handed over."
      input: RecordVenuePosCashPaymentInput!
      "The register device's session; leave out when the owner records it."
      deviceSession: String
    ): VenuePosPaymentResult!
    "Record a card payment swiped on the venue's own terminal, with the slip's reference."
    recordVenuePosCardPayment(
      "The bill, the amount and the slip reference."
      input: RecordVenuePosCardPaymentInput!
      "The register device's session; leave out when the owner records it."
      deviceSession: String
    ): VenuePosPaymentResult!
    "Ask for money back on a bill, to the original UPI payment or from the cash drawer. It waits for a manager."
    requestVenuePosRefund(
      "The bill, the amount, the method and why."
      input: RequestVenuePosRefundInput!
      "The register device's session; leave out when the owner asks."
      deviceSession: String
    ): VenuePosOrder!
    "Approve a refund: UPI goes back through the venue's Razorpay, cash comes out of the open till."
    approveVenuePosRefund(
      "The bill, the refund and the manager's approval."
      input: DecideVenuePosRefundInput!
      "The register or manager device's session; leave out when the owner approves."
      deviceSession: String
    ): VenuePosOrder!
    "Turn a refund request down. No money moves."
    rejectVenuePosRefund(
      "The bill, the refund and why."
      input: RejectVenuePosRefundInput!
      "The register or manager device's session; leave out when the owner rejects."
      deviceSession: String
    ): VenuePosOrder!
    "Send the cash sales a register made offline. Each is applied once; card and UPI sales are refused."
    syncVenuePosOfflineSales(
      "The register and its sales."
      input: SyncVenuePosOfflineSalesInput!
      "The register device's session."
      deviceSession: String
    ): [VenuePosOfflineSaleResult!]!
  }
`;
