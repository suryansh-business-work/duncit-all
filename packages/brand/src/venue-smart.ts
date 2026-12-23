/**
 * Venue Smart (the café counter, table QR and camera AI inside Venue Studio)
 * as the websites mention it: one short line per feature, shown only while its
 * Tech portal flag is on, so a site never offers what the app has switched off.
 *
 * A site's build writes every line, marked with its flag, and the site's Node
 * HTML server drops the switched-off ones as it serves each page
 * (venue-smart-html.ts, venue-smart-live.ts), so no build bakes in the flags
 * of its day. This module owns the flag query and the lines. The keys are
 * written out in full so the translation-key check can find each one.
 */
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';

/** The public flag list: each flag's effective state (its own switch and its group's). */
export const WEBSITE_PUBLIC_FLAGS_QUERY = 'query WebsitePublicFlags { publicFeatureFlags { key enabled } }';

export interface PublicFlag {
  key: string;
  enabled: boolean;
}

interface VenueSmartLine {
  flag: VenueSmartFlagKey;
  /** The line's copy key. */
  key: string;
}

/** The features a site mentions, in the order it lists them. */
export const VENUE_SMART_LINES: readonly VenueSmartLine[] = [
  { flag: VENUE_SMART_FLAGS.POS, key: 'website.brand.venueSmart.pos' },
  { flag: VENUE_SMART_FLAGS.TABLE_QR, key: 'website.brand.venueSmart.tableQr' },
  { flag: VENUE_SMART_FLAGS.FOOTFALL, key: 'website.brand.venueSmart.footfall' },
  { flag: VENUE_SMART_FLAGS.TABLE_MONITORING, key: 'website.brand.venueSmart.tableMonitoring' },
  { flag: VENUE_SMART_FLAGS.REPUTATION, key: 'website.brand.venueSmart.reputation' },
];
