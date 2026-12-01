/** Analytics › Clubs against a real database: a club an admin hid is neither live nor switched off. */
import { ClubModel } from '@modules/clubs/club/club.model';
import { clubAnalytics } from '../../entity/clubs.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const NOW = new Date();
const window = resolveWindow(30, NOW);
const created_at = new Date(NOW.getTime() - 5 * 86_400_000);

const club = (slug: string, over: Record<string, unknown>) => ({
  club_id: slug,
  club_name: slug,
  is_active: true,
  is_verified: false,
  admin_user_ids: [],
  created_at,
  ...over,
});

const statuses = (page: EntityAnalyticsSections) =>
  Object.fromEntries(page.breakdowns.find((b) => b.key === 'club_status')?.slices.map((s) => [s.key, s.value]) ?? []);

describe('clubAnalytics — club_status', () => {
  it('files a hidden club under Hidden, and a switched-off one as switched off even when hidden too', async () => {
    await ClubModel.collection.insertMany([
      club('verified', { is_verified: true }),
      club('live', {}),
      club('hidden', { is_verified: true, is_hidden: true }),
      club('off', { is_active: false }),
      club('off-and-hidden', { is_active: false, is_hidden: true }),
    ]);
    const page = await clubAnalytics(window);

    expect(statuses(page)).toEqual({ ACTIVE_VERIFIED: 1, ACTIVE_UNVERIFIED: 1, HIDDEN: 1, INACTIVE: 2 });
    expect(page.kpis.find((k) => k.key === 'clubs_total')?.value).toBe(5);
  });

  it('reads zero with no clubs', async () => {
    expect(statuses(await clubAnalytics(window))).toEqual({ ACTIVE_VERIFIED: 0, ACTIVE_UNVERIFIED: 0, HIDDEN: 0, INACTIVE: 0 });
  });
});
