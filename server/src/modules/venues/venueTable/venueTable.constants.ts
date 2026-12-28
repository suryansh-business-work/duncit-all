/** Venue Smart tables: seating status, the staff tasks a table raises, and the rows of a table's history. */

export const TABLE_STATUSES = ['AVAILABLE', 'IN_USE', 'CLEANING', 'RESERVED'] as const;
export type TableStatus = (typeof TABLE_STATUSES)[number];

/** Who set the status last: staff on a screen, a camera's occupancy, or an order. */
export const TABLE_STATUS_SOURCES = ['STAFF', 'CAMERA', 'ORDER'] as const;
export type TableStatusSource = (typeof TABLE_STATUS_SOURCES)[number];

export const STAFF_TASK_KINDS = ['SERVICE_CALL', 'CLEAN_TABLE'] as const;
export type StaffTaskKind = (typeof STAFF_TASK_KINDS)[number];

export const STAFF_TASK_STATUSES = ['OPEN', 'ACCEPTED', 'DONE'] as const;
export type StaffTaskStatus = (typeof STAFF_TASK_STATUSES)[number];

export const STAFF_TASK_SOURCES = ['GUEST_QR', 'CAMERA', 'STAFF'] as const;
export type StaffTaskSource = (typeof STAFF_TASK_SOURCES)[number];

/** What a stored history row records. Orders placed and paid are read from the orders themselves. */
export const TABLE_EVENT_KINDS = ['STATUS_CHANGED', 'SEAT_OCCUPIED', 'SEAT_VACANT', 'QR_OPENED', 'SERVICE_CALLED', 'TASK_DONE'] as const;
export type TableEventKind = (typeof TABLE_EVENT_KINDS)[number];

/** The history a table's page shows: stored rows plus its food orders. */
export const TABLE_HISTORY_KINDS = [...TABLE_EVENT_KINDS, 'ORDER_PLACED', 'ORDER_PAID'] as const;
export type TableHistoryKind = (typeof TABLE_HISTORY_KINDS)[number];

/** The same length a food order's table may have. */
export const TABLE_LABEL_MAX = 20;
export const TABLE_TEXT_MAX = 40;
export const TABLE_SEATS_MIN = 1;
export const TABLE_SEATS_MAX = 50;
export const TABLE_SORT_MAX = 9999;
/** A venue with more tables than this is not a café. A cap so one read never grows without bound. */
export const TABLE_LIST_LIMIT = 500;
export const TABLE_HISTORY_LIMIT = 30;
export const TABLE_HISTORY_ORDERS = 10;
export const STAFF_TASK_LIST_LIMIT = 100;
/** One "QR menu opened" row per table per this many seconds, however often the page reloads. */
export const QR_OPEN_BUCKET_SECONDS = 120;
/** How far back a vacated table looks for a paid order when it has no seated-since time. */
export const CLEANING_LOOKBACK_HOURS = 6;
/** History rows go after a year. */
export const TABLE_EVENT_TTL_SECONDS = 365 * 24 * 60 * 60;

/** Same rule as VENUE_TABLE_LABEL in @duncit/regex (server/src imports no @duncit/* package). */
export const TABLE_LABEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 _-]*$/;
export const QR_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

/** A guest's table has its staff-call switch off. */
export const VENUE_STAFF_CALL_OFF = 'VENUE_STAFF_CALL_OFF';

export const TABLE_LOG = 'venue-table';
