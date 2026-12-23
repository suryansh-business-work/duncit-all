import { describe, expect, it } from 'vitest';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { VENUE_SMART_LINES, WEBSITE_PUBLIC_FLAGS_QUERY } from '../src/venue-smart';

describe('VENUE_SMART_LINES', () => {
  it('lists the four features a site mentions, in the site order, each under its own flag', () => {
    expect(VENUE_SMART_LINES).toEqual([
      { flag: 'venue_smart_pos', key: 'website.brand.venueSmart.pos' },
      { flag: 'venue_smart_table_qr', key: 'website.brand.venueSmart.tableQr' },
      { flag: 'venue_smart_footfall', key: 'website.brand.venueSmart.footfall' },
      { flag: 'venue_smart_table_monitoring', key: 'website.brand.venueSmart.tableMonitoring' },
      { flag: 'venue_smart_reputation', key: 'website.brand.venueSmart.reputation' },
    ]);
  });

  it('names only real Venue Smart flags', () => {
    const flags: readonly string[] = Object.values(VENUE_SMART_FLAGS);
    for (const line of VENUE_SMART_LINES) expect(flags).toContain(line.flag);
  });
});

describe('WEBSITE_PUBLIC_FLAGS_QUERY', () => {
  it('asks only for each flag key and its effective state', () => {
    expect(WEBSITE_PUBLIC_FLAGS_QUERY).toBe('query WebsitePublicFlags { publicFeatureFlags { key enabled } }');
  });
});
