import { Types } from 'mongoose';
import { ClubAdminProfileModel } from '@modules/clubs/clubAdminProfile/clubAdminProfile.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { AppEventModel } from '@modules/platform/analytics/appEvent.model';
import { AppSessionModel } from '@modules/platform/analytics/appSession.model';
import { TelemetryLogModel } from '@modules/platform/telemetry/telemetry.model';
import { TicketModel } from '@modules/support/ticket/ticket.model';
import { StatusReportModel } from '@modules/platform/statusReport/statusReport.model';
import { UserContactActionModel } from '@modules/access/user/userContactAction.model';
import { UserModel } from '@modules/access/user/user.model';
import { seedClub, seedHost, seedPod, seedUser, seedVenue } from '@modules/crm/strategic/__tests__/fixtures.lower';

/**
 * One of each onboarded partner kind, with pods, sales, clickstream, logs,
 * issues and a call, around a fixed "now". Raw inserts where a model's
 * required fields have nothing to do with engagement.
 */

export const NOW = new Date('2026-12-20T12:00:00Z');
const DAY = 86_400_000;
export const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);
export const oid = (id: string) => new Types.ObjectId(id);

export interface World {
  hostUser: string;
  hostId: string;
  venueOwner: string;
  venueId: string;
  clubAdminUser: string;
  clubAdminId: string;
  brandOwner: string;
  brandId: string;
}

export async function seedClubAdmin(userId: string, over: Record<string, unknown> = {}) {
  const res = await ClubAdminProfileModel.collection.insertOne({
    user_id: oid(userId),
    club_admin_no: 'CADM-1',
    full_name: ' Meera Club ',
    email: 'meera@example.test',
    phone: '9811100003',
    status: 'APPROVED',
    is_active: true,
    approved_at: daysAgo(200),
    created_at: daysAgo(210),
    ...over,
  });
  return String(res.insertedId);
}

export async function seedBrand(ownerId: string | null, over: Record<string, unknown> = {}) {
  const res = await EcommBrandModel.collection.insertOne({
    owner_user_id: ownerId ? oid(ownerId) : null,
    brand_no: 'BRD-1',
    brand_name: 'Paws Co',
    contact_phone: '9811100004',
    contact_email: 'paws@example.test',
    city: 'Lucknow',
    status: 'APPROVED',
    is_active: true,
    approved_at: null,
    created_at: daysAgo(100),
    ...over,
  });
  return String(res.insertedId);
}

let orderNo = 0;

export async function seedOrder(brandId: string, over: Record<string, unknown> = {}) {
  orderNo += 1;
  await ProductOrderModel.collection.insertOne({
    order_no: `ORD-${orderNo}`,
    payment_id: new Types.ObjectId(),
    fulfilment_status: 'DELIVERED',
    created_at: daysAgo(3),
    line_items: [
      { brand_id: oid(brandId), product_id: oid('64b000000000000000000001'), name: 'Chew toy', qty: 3, gross: 299.5 },
      { brand_id: new Types.ObjectId(), product_id: new Types.ObjectId(), name: 'Someone else', qty: 9, gross: 900 },
    ],
    ...over,
  });
}

/** The whole world: every kind, and everything they did. */
export async function seedWorld(): Promise<World> {
  const hostUser = await seedUser({ activity: { last_at: daysAgo(2), platforms: ['ANDROID', 'WEB'] } });
  const { id: hostId } = await seedHost({ user_id: hostUser, host_no: 'HST-1', approved_at: daysAgo(300) });
  // Not onboarded yet: never listed.
  await seedHost({ status: 'SUBMITTED' });

  const venueOwner = await seedUser();
  const venueId = await seedVenue({ owner_user_id: venueOwner, venue_no: 'VEN-1', owner_phone: '9811100002', owner_email: 'clay@example.test' });

  const clubAdminUser = await seedUser();
  const clubAdminId = await seedClubAdmin(clubAdminUser);
  const clubA = await seedClub({ admin_user_ids: [clubAdminUser] });
  const clubB = await seedClub({ admin_user_ids: [clubAdminUser, new Types.ObjectId().toString()] });

  const brandOwner = await seedUser();
  const brandId = await seedBrand(brandOwner);

  // The host's pods: one held and settled, one held but not settled, one ahead, one cancelled, one a test.
  await seedPod({ pod_hosts_id: [hostUser], venue_id: venueId, club_id: clubA, pod_date_time: daysAgo(5), completed_at: daysAgo(4) });
  await seedPod({ pod_hosts_id: [hostUser], club_id: clubB, pod_date_time: daysAgo(60), completed_at: null });
  await seedPod({ pod_hosts_id: [hostUser], club_id: clubB, pod_date_time: daysAgo(-7), completed_at: null });
  await seedPod({ pod_hosts_id: [hostUser], club_id: clubA, pod_date_time: daysAgo(1), deleted_at: daysAgo(2) });
  await seedPod({ pod_hosts_id: [hostUser], club_id: clubA, pod_date_time: daysAgo(1), is_test: true });

  await seedOrder(brandId);
  await seedOrder(brandId, { fulfilment_status: 'CANCELLED', created_at: daysAgo(1) });

  const host = oid(hostUser);
  await AppEventModel.collection.insertMany([
    { user_id: host, event_type: 'PAGE_VIEW', event_name: 'open', screen_name: 'Home', platform: 'android', occurred_at: daysAgo(1) },
    { user_id: host, event_type: 'CLICK', event_name: 'tap', screen_name: 'Home', platform: 'android', occurred_at: daysAgo(2) },
    { user_id: host, event_type: 'CLICK', event_name: 'tap', path: '/pods', platform: 'web', occurred_at: daysAgo(45) },
    // An event from an old build: no name, screen, path or platform.
    { user_id: host, event_type: 'EVENT', occurred_at: daysAgo(80) },
  ]);
  await AppSessionModel.collection.insertMany([
    { session_id: 's-1', user_id: host, started_at: daysAgo(1), ended_at: daysAgo(1), events: 2, clicks: 1, error_count: 0, platform: 'android' },
    { session_id: 's-2', user_id: host, started_at: daysAgo(50) },
  ]);
  await TelemetryLogModel.collection.insertMany([
    { user_id: hostUser, level: 'error', page: 'Pod', component: 'Join', platform: 'android', error: { message: 'failed for ravi@example.test' }, created_at: daysAgo(3) },
    { user_id: hostUser, level: 'warn', page: 'Pod', component: 'Join', platform: 'android', created_at: daysAgo(4) },
    { user_id: hostUser, level: 'error', page: 'Pod', component: 'Join', platform: 'android', created_at: daysAgo(40) },
  ]);
  await TicketModel.collection.insertMany([
    { user_id: host, subject: 'Payout late', status: 'OPEN', created_at: daysAgo(6), last_message_at: daysAgo(5) },
    { user_id: host, subject: 'Old', status: 'CLOSED', created_at: daysAgo(90) },
  ]);
  await StatusReportModel.collection.insertOne({ user_id: hostUser, impact: 'OTHER', status: 'NEW', message: 'Slow', created_at: daysAgo(8) });
  await UserContactActionModel.collection.insertOne({ user_id: host, created_by: null, type: 'EMAIL', target: 'x', notes: '', status: 'LOGGED', created_at: daysAgo(9) });

  return { hostUser, hostId, venueOwner, venueId, clubAdminUser, clubAdminId, brandOwner, brandId };
}

/** A staff account, to stand in for who logged a call. */
export const seedStaff = () => seedUser({ profile: { first_name: 'Neha', last_name: 'Desk' } });

export const userCount = () => UserModel.countDocuments();
