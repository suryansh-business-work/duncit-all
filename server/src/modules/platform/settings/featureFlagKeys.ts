/**
 * Feature flag keys that server code gates on. Kept free of imports so any
 * resolver can use them without pulling in the flag catalogue.
 */

/** Group keys. `is_product_visible` was already the e-commerce kill switch, so
 * it stays the E-commerce group rather than gaining a parent of its own. */
export const FLAG_GROUP = {
  SUPPORT: "support",
  PODS: "pods",
  VENUES: "venues",
  ACCOUNT: "account",
  PAYMENTS: "payments",
  ECOMMERCE: "is_product_visible",
  ENGAGEMENT: "engagement",
  AI: "ai",
  APP: "app",
  LEGAL: "legal",
  ONBOARDING: "onboarding",
  STUDIO_VENUE: "studio_venue",
  STUDIO_HOST: "studio_host",
  STUDIO_BRAND: "studio_brand",
  STUDIO_CLUB: "studio_club",
} as const;

/**
 * Venue Smart's micro flags (café POS, tables, devices, cameras and on-device
 * AI inside Venue Studio), all under the Venue Studio group. Twin of
 * `VENUE_SMART_FLAGS` in `@duncit/utils`; venueSmartFlags.unit.test.ts keeps
 * the two equal.
 */
export const VENUE_SMART_FLAG = {
  POS: "venue_smart_pos",
  POS_UPI: "venue_smart_pos_upi",
  POS_CARD: "venue_smart_pos_card",
  POS_DISCOUNTS: "venue_smart_pos_discounts",
  POS_REFUNDS: "venue_smart_pos_refunds",
  POS_OFFLINE: "venue_smart_pos_offline",
  KITCHEN_ORDERS: "venue_smart_kitchen_orders",
  TABLES: "venue_smart_tables",
  TABLE_QR: "venue_smart_table_qr",
  STAFF_TASKS: "venue_smart_staff_tasks",
  DEVICES: "venue_smart_devices",
  PHONE_CAMERAS: "venue_smart_phone_cameras",
  NETWORK_CAMERAS: "venue_smart_network_cameras",
  FOOTFALL: "venue_smart_footfall",
  TABLE_MONITORING: "venue_smart_table_monitoring",
  REPORTS: "venue_smart_reports",
  REPUTATION: "venue_smart_reputation",
  REPUTATION_AI: "venue_smart_reputation_ai",
  MCP: "venue_smart_mcp",
} as const;

/**
 * Support's micro flags. Twin of `SUPPORT_FLAGS` in `@duncit/utils`, which the
 * server cannot import (rule 40); featureFlagGroups.unit.test.ts keeps the two
 * equal.
 */
export const SUPPORT_FLAG = {
  TICKET_OPEN: "support_ticket_open",
  TICKET_REOPEN: "support_ticket_reopen",
  TICKET_RATING: "support_ticket_rating",
  CALLBACK_REQUEST: "support_callback_request",
  SOS: "support_sos",
  LIVE_CHAT: "support_live_chat",
  FAQ: "support_faq",
  TUTORIALS: "support_tutorials",
  POD_FEEDBACK: "support_pod_feedback",
} as const;
