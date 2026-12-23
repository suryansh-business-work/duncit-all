import { EngagementPartnerModel, EngagementSettingsModel } from '../../partnerEngagement.model';
import { refreshEngagementPartners, startEngagementRefreshScheduler } from '../../partnerEngagement.refresh';
import { engagementDashboard, engagementPartnersTable } from '../../partnerEngagement.table';
import { engagementSettingsService } from '../../partnerEngagement.settings';
import { UserModel } from '@modules/access/user/user.model';
import { seedClub, seedUser } from '@modules/crm/strategic/__tests__/fixtures.lower';
import { NOW, daysAgo, oid, seedBrand, seedClubAdmin, seedWorld } from '../partnerEngagement.seed';

const rowOf = async (kind: string) => EngagementPartnerModel.findOne({ kind }).lean();

describe('refreshEngagementPartners', () => {
  it('writes one row per onboarded partner with what each of them did', async () => {
    const world = await seedWorld();
    expect(await refreshEngagementPartners(NOW)).toBe(4);

    expect(await rowOf('HOST')).toMatchObject({
      key: `HOST:${world.hostId}`,
      ref_no: 'HST-1',
      name: 'Ravi Verma',
      phone: '9811100001',
      pods_total: 3,
      pods_conducted: 1,
      pods_upcoming: 1,
      pods_last_30d: 1,
      last_pod_at: daysAgo(5),
      next_pod_at: daysAgo(-7),
      last_seen_at: daysAgo(2),
      platforms: ['ANDROID', 'WEB'],
      events_30d: 2,
      sessions_30d: 1,
      last_event_at: daysAgo(1),
      errors_30d: 1,
      open_tickets: 1,
      tickets_total: 2,
      reports_total: 1,
      calls_count: 0,
      last_contacted_at: daysAgo(9),
      last_activity_at: daysAgo(1),
      onboarded_at: daysAgo(300),
    });
    expect(await rowOf('VENUE')).toMatchObject({
      name: 'Clay Barn',
      city: 'Lucknow',
      pods_total: 1,
      pods_conducted: 1,
      last_pod_at: daysAgo(5),
      events_30d: 0,
      last_activity_at: daysAgo(5),
    });
    expect(await rowOf('CLUB_ADMIN')).toMatchObject({
      name: 'Meera Club',
      clubs_count: 2,
      pods_total: 3,
      pods_conducted: 1,
      pods_upcoming: 1,
      last_pod_at: daysAgo(5),
      next_pod_at: daysAgo(-7),
      onboarded_at: daysAgo(200),
    });
    expect(await rowOf('BRAND')).toMatchObject({
      name: 'Paws Co',
      units_sold: 3,
      orders_count: 1,
      revenue: 299.5,
      last_sale_at: daysAgo(3),
      pods_total: 0,
      last_activity_at: daysAgo(3),
      // No approval date: the record's creation stands in.
      onboarded_at: daysAgo(100),
    });
  });

  it('drops a partner who is no longer approved, and keeps a switched-off one marked inactive', async () => {
    await seedWorld();
    await refreshEngagementPartners(NOW);
    const { HostModel } = await import('@modules/venues/host/host.model');
    const { VenueModel } = await import('@modules/venues/venue/venue.model');
    await HostModel.collection.updateMany({}, { $set: { status: 'REJECTED' } });
    await VenueModel.collection.updateMany({}, { $set: { is_active: false } });

    expect(await refreshEngagementPartners(new Date(NOW.getTime() + 1000))).toBe(3);
    expect(await rowOf('HOST')).toBeNull();
    expect(await rowOf('VENUE')).toMatchObject({ is_active: false });
  });

  it('copes with partners that have no account, no pods, nothing sold and no dates', async () => {
    await seedBrand(null, { brand_name: '', contact_phone: undefined, created_at: undefined });
    // A club admin whose account was seen once on an old build (no platforms saved), running a club with no pods yet.
    const admin = await seedUser();
    await UserModel.collection.updateOne({ _id: oid(admin) }, { $set: { activity: { last_at: daysAgo(6) } } });
    await seedClubAdmin(admin, { full_name: 'Lone Admin' });
    await seedClub({ admin_user_ids: [admin] });
    expect(await refreshEngagementPartners(NOW)).toBe(2);
    expect(await rowOf('BRAND')).toMatchObject({ user_id: null, name: '', phone: '', units_sold: 0, last_activity_at: null, onboarded_at: null });
    expect(await rowOf('CLUB_ADMIN')).toMatchObject({ clubs_count: 1, pods_total: 0, last_pod_at: null, platforms: [], last_activity_at: daysAgo(6) });
    const page = await engagementPartnersTable({}, NOW);
    expect(page.rows.find((r) => r.kind === 'BRAND')).toMatchObject({ user_id: null, inactive: true, onboarded_at: null });
  });

  it('counts a club admin who runs no club yet as zero clubs and zero pods', async () => {
    await seedClubAdmin(await seedUser());
    expect(await refreshEngagementPartners(NOW)).toBe(1);
    expect(await rowOf('CLUB_ADMIN')).toMatchObject({ clubs_count: 0, pods_total: 0, next_pod_at: null });
  });

  it('writes nothing when nobody is onboarded', async () => {
    expect(await refreshEngagementPartners(NOW)).toBe(0);
    expect(await EngagementPartnerModel.countDocuments()).toBe(0);
  });

  it('never starts a real sweep under test', () => {
    const stop = startEngagementRefreshScheduler();
    expect(stop()).toBeUndefined();
  });
});

describe('engagementPartnersTable', () => {
  beforeEach(async () => {
    await seedWorld();
    await refreshEngagementPartners(NOW);
  });

  it('lists every partner, latest activity first, with dates as ISO text and the inactive flag', async () => {
    const page = await engagementPartnersTable({}, NOW);
    expect(page.total).toBe(4);
    // Host 1 day ago, brand 3, then venue and club admin both 5 days ago, by name.
    expect(page.rows.map((r) => r.kind)).toEqual(['HOST', 'BRAND', 'VENUE', 'CLUB_ADMIN']);
    const host = page.rows[0];
    expect(host).toMatchObject({ kind: 'HOST', inactive: false, last_activity_at: daysAgo(1).toISOString(), refreshed_at: NOW.toISOString(), next_pod_at: daysAgo(-7).toISOString() });
    expect(typeof host.id).toBe('string');
    expect(typeof host.ref_id).toBe('string');
    expect(typeof host.user_id).toBe('string');
  });

  it('filters and sorts on any number, server side', async () => {
    const page = await engagementPartnersTable({ query: { sort_by: 'pods_total', sort_dir: 'desc', filters: [{ field: 'pods_total', op: 'gte', value: '1' }] } }, NOW);
    expect(page.rows.map((r) => r.kind).sort()).toEqual(['CLUB_ADMIN', 'HOST', 'VENUE']);
    const brands = await engagementPartnersTable({ query: { filters: [{ field: 'kind', op: 'in', values: ['BRAND'] }] } }, NOW);
    expect(brands.rows).toHaveLength(1);
  });

  it('inactive_only keeps the partners quiet for longer than the Settings window', async () => {
    await engagementSettingsService.update({ inactive_after_days: 4 }, 'staff');
    const quiet = await engagementPartnersTable({ inactive_only: true }, NOW);
    expect(quiet.rows.map((r) => r.kind).sort()).toEqual(['CLUB_ADMIN', 'VENUE']);
    expect(quiet.rows.every((r) => r.inactive)).toBe(true);
    await EngagementPartnerModel.updateOne({ kind: 'BRAND' }, { $set: { last_activity_at: null } });
    const again = await engagementPartnersTable({ inactive_only: true }, NOW);
    expect(again.rows.map((r) => r.kind).sort()).toEqual(['BRAND', 'CLUB_ADMIN', 'VENUE']);
    expect(again.rows.find((r) => r.kind === 'BRAND')?.last_activity_at).toBeNull();
  });
});

describe('engagementDashboard', () => {
  it('totals each kind and all of them, against the Settings window', async () => {
    await seedWorld();
    await refreshEngagementPartners(NOW);
    await EngagementPartnerModel.updateOne({ kind: 'VENUE' }, { $set: { last_contacted_at: NOW } });
    await engagementSettingsService.update({ inactive_after_days: 4 }, 'staff');
    const dash = await engagementDashboard(NOW);
    expect(dash.inactive_after_days).toBe(4);
    expect(dash.refreshed_at).toBe(NOW.toISOString());
    expect(dash.kinds.map((k) => k.kind)).toEqual(['HOST', 'VENUE', 'CLUB_ADMIN', 'BRAND']);
    expect(dash.kinds[0]).toMatchObject({ partners: 1, inactive: 0, pods_total: 3, open_tickets: 1, never_contacted: 0 });
    expect(dash.total).toMatchObject({ kind: 'ALL', partners: 4, inactive: 2, pods_total: 7, pods_conducted: 3, units_sold: 3, revenue: 299.5, never_contacted: 2 });
  });

  it('shows every kind at zero before the first refresh', async () => {
    const dash = await engagementDashboard(NOW);
    expect(dash.refreshed_at).toBeNull();
    expect(dash.inactive_after_days).toBe(30);
    expect(dash.kinds.every((k) => k.partners === 0)).toBe(true);
    expect(dash.total).toMatchObject({ partners: 0 });
  });
});

describe('engagementSettingsService', () => {
  it('starts at 30 days, red rows on, and saves a change', async () => {
    expect(await engagementSettingsService.pub()).toMatchObject({ inactive_after_days: 30, highlight_inactive: true });
    const saved = await engagementSettingsService.update({ inactive_after_days: 14, highlight_inactive: false }, 'staff-1');
    expect(saved).toMatchObject({ inactive_after_days: 14, highlight_inactive: false });
    expect(typeof saved.updated_at).toBe('string');
    expect(await EngagementSettingsModel.findOne().lean()).toMatchObject({ updated_by: 'staff-1' });
  });

  it('leaves a field alone when it is not sent', async () => {
    await engagementSettingsService.update({ inactive_after_days: 10 }, 'a');
    expect(await engagementSettingsService.update({ inactive_after_days: null, highlight_inactive: null }, 'b')).toMatchObject({ inactive_after_days: 10, highlight_inactive: true });
  });

  it.each([0, 366, 2.5])('refuses %p days', async (days) => {
    await expect(engagementSettingsService.update({ inactive_after_days: days }, 'a')).rejects.toThrow('Enter a whole number of days from 1 to 365');
  });

  it('reads a stored value out of bounds as the default', async () => {
    await EngagementSettingsModel.collection.insertOne({ singleton_key: 'engagement', inactive_after_days: 9999, highlight_inactive: true });
    expect((await engagementSettingsService.pub()).inactive_after_days).toBe(30);
  });
});
