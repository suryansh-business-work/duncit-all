import { Types } from 'mongoose';
import type { LiveBanner } from '../../banners/wxBanner.items';
import { byPriority, showsAt } from '../../banners/wxBanner.items';

/** The order banners stack in, and where they show. */

const at = (iso: string) => new Date(iso);
const banner = (over: Partial<LiveBanner>): LiveBanner =>
  ({ _id: new Types.ObjectId(), kind: 'STRIP', sites: ['MAIN'], pages: [], priority: 0, created_at: at('2026-12-01T00:00:00Z'), ...over }) as LiveBanner;

describe('byPriority', () => {
  it('puts the higher priority first, then the older, then the lower id', () => {
    const older = banner({ priority: 5, created_at: at('2026-12-01T00:00:00Z') });
    const newer = banner({ priority: 5, created_at: at('2026-12-02T00:00:00Z') });
    const top = banner({ priority: 9, created_at: at('2026-12-03T00:00:00Z') });
    const twinA = banner({ _id: new Types.ObjectId('000000000000000000000001'), priority: 1 });
    const twinB = banner({ _id: new Types.ObjectId('000000000000000000000002'), priority: 1 });
    expect([twinB, newer, twinA, older, top].sort(byPriority)).toEqual([top, older, newer, twinA, twinB]);
  });
});

describe('showsAt', () => {
  it('shows a strip on every page of its websites and a page banner on its own pages', () => {
    expect(showsAt(banner({}), 'MAIN', '/anything')).toBe(true);
    expect(showsAt(banner({}), 'ADS', '/')).toBe(false);
    const page = banner({ kind: 'PAGE', pages: ['/blog/*'] });
    expect(showsAt(page, 'MAIN', '/blog/a')).toBe(true);
    expect(showsAt(page, 'MAIN', '/about')).toBe(false);
  });
});
