/**
 * Venue Smart's micro feature flags (café POS, tables, devices, cameras and
 * on-device AI inside Venue Studio), each under the `studio_venue` group in
 * Tech › Feature Flags. The server sends each flag's EFFECTIVE state (its own
 * switch AND the Venue Studio group's).
 *
 * Twin of `VENUE_SMART_FLAG` in server/src/modules/platform/settings/featureFlagKeys.ts,
 * which cannot import this package; a server unit test keeps the two equal.
 */
export const VENUE_SMART_FLAGS = {
  POS: 'venue_smart_pos',
  POS_UPI: 'venue_smart_pos_upi',
  POS_CARD: 'venue_smart_pos_card',
  POS_DISCOUNTS: 'venue_smart_pos_discounts',
  POS_REFUNDS: 'venue_smart_pos_refunds',
  POS_OFFLINE: 'venue_smart_pos_offline',
  KITCHEN_ORDERS: 'venue_smart_kitchen_orders',
  TABLES: 'venue_smart_tables',
  TABLE_QR: 'venue_smart_table_qr',
  STAFF_TASKS: 'venue_smart_staff_tasks',
  DEVICES: 'venue_smart_devices',
  PHONE_CAMERAS: 'venue_smart_phone_cameras',
  NETWORK_CAMERAS: 'venue_smart_network_cameras',
  FOOTFALL: 'venue_smart_footfall',
  TABLE_MONITORING: 'venue_smart_table_monitoring',
  REPORTS: 'venue_smart_reports',
  REPUTATION: 'venue_smart_reputation',
  REPUTATION_AI: 'venue_smart_reputation_ai',
  /** The venue owner's own AI assistant (Claude, ChatGPT) on the Venue Studio MCP connector. */
  MCP: 'venue_smart_mcp',
} as const;

export type VenueSmartFlagKey = (typeof VENUE_SMART_FLAGS)[keyof typeof VENUE_SMART_FLAGS];

/** The kinds of camera source a venue can add. */
export type VenueCameraKind = 'PHONE' | 'IP' | 'RTSP' | 'NVR_CHANNEL';

/** The flag a camera source of this kind needs: phones, or every network camera. */
export const venueCameraFlag = (kind: VenueCameraKind): VenueSmartFlagKey =>
  kind === 'PHONE' ? VENUE_SMART_FLAGS.PHONE_CAMERAS : VENUE_SMART_FLAGS.NETWORK_CAMERAS;

/**
 * Reads a Venue Smart flag from the public flag list (the effective state).
 * Unlike Support, a missing flag counts as OFF: every Venue Smart flag is
 * seeded off, so a server that predates it, or a list still loading, must not
 * show a feature the server would refuse.
 */
export function venueSmartFlagReader(
  flags: ReadonlyArray<{ key: string; enabled: boolean }> | undefined,
): (flag: VenueSmartFlagKey) => boolean {
  return (flag) => flags?.find((item) => item.key === flag)?.enabled === true;
}

/** True when any camera kind is on, so the Cameras entry has something to show. */
export const anyVenueCameraOn = (isOn: (flag: VenueSmartFlagKey) => boolean): boolean =>
  isOn(VENUE_SMART_FLAGS.PHONE_CAMERAS) || isOn(VENUE_SMART_FLAGS.NETWORK_CAMERAS);
