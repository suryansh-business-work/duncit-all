/**
 * Followers hearing of bookings (the club's setting: off, every booking, every Nth) and a
 * club writing one update to all its followers (once a day).
 */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { ClubFollowerModel } from '@modules/access/user/relations/clubFollower.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { clubWhatsappResolvers } from '../../clubWa.resolver';
import { ClubWaSettingsModel } from '../../clubWa.model';
import { forEachFollowerBatch, isUpdateDue, tellFollowersOfBooking } from '../../clubWa.followers';
import { ClubModel } from '@modules/clubs/club/club.model';
import { CLUB_MESSAGE_GAP_MS, messageClubFollowers } from '../../clubWa.message';
import { clubWaSettings } from '../../clubWa.settings';
import { club, pod, user } from '../support/clubWaFixtures';

const notifyEach = jest.fn();
jest.mock('@services/notify/notify.service', () => ({ notifyEach: (...args: unknown[]) => notifyEach(...args) }));
jest.mock('@utils/audit-actor', () => ({ auditActorName: async () => 'Asha Admin' }));

const sent = () => notifyEach.mock.calls.flatMap(([batch]) => batch as { event: string; entityId: string; params: string[]; user: { _id: unknown } }[]);
const future = () => new Date(Date.now() + 7 * 24 * 60 * 60_000);
const flush = () => new Promise((resolve) => setTimeout(resolve, 50));
const refusal = (code: string) => expect.objectContaining({ extensions: expect.objectContaining({ code }) });

beforeAll(async () => {
  await Promise.all([ClubWaSettingsModel.init(), ClubFollowerModel.init(), PodModel.init()]);
}, 60_000);

beforeEach(() => notifyEach.mockReset().mockResolvedValue(undefined));

async function setup(mode: string, every = 5, attendees = 2) {
  const clubId = await club({ club_name: 'Lucknow Sketchers' });
  const people = await Promise.all(Array.from({ length: attendees }, (_, i) => user(`In${i}`)));
  const podId = await pod(clubId, { pod_title: 'Sunday Sketch Walk', pod_date_time: future(), no_of_spots: 10, pod_attendees: people, extra_seats: 0 });
  const outside = await user('Asha');
  await ClubFollowerModel.collection.insertMany([...people, outside].map((user_id) => ({ user_id, club_id: clubId })));
  await ClubWaSettingsModel.collection.insertOne({ club_id: clubId, follower_update_mode: mode, follower_update_every: every });
  return { clubId, podId, outside };
}

describe('isUpdateDue', () => {
  it('follows the club’s choice', () => {
    expect(isUpdateDue('OFF', 5, 5)).toBe(false);
    expect(isUpdateDue(undefined, undefined, 3)).toBe(false);
    expect(isUpdateDue('EVERY_JOIN', 5, 1)).toBe(true);
    expect(isUpdateDue('EVERY_JOIN', 5, 0)).toBe(false);
    expect(isUpdateDue('EVERY_N_JOINS', 3, 6)).toBe(true);
    expect(isUpdateDue('EVERY_N_JOINS', 3, 7)).toBe(false);
    // A missing or meaningless count falls back to every 5th.
    expect(isUpdateDue('EVERY_N_JOINS', undefined, 5)).toBe(true);
    expect(isUpdateDue('EVERY_N_JOINS', 1, 4)).toBe(false);
  });
});

describe('forEachFollowerBatch', () => {
  it('pages through every follower, skips who it is told to, and counts only real accounts', async () => {
    const clubId = await club();
    const [a, b, c] = await Promise.all([user('A'), user('B'), user('C')]);
    // A follow row whose account is gone is read but never handed over.
    await ClubFollowerModel.collection.insertMany([a, b, c, new Types.ObjectId()].map((user_id) => ({ user_id, club_id: clubId })));
    const pages: string[][] = [];
    const count = await forEachFollowerBatch(clubId, new Set([String(b)]), async (ids) => { pages.push(ids); }, 2);
    expect(pages.map((ids) => ids.length)).toEqual([1, 2]);
    expect(count).toBe(2);
    // An exact multiple of the batch ends on an empty page.
    expect(await forEachFollowerBatch(clubId, new Set(), async () => undefined, 4)).toBe(3);
  });
});

describe('tellFollowersOfBooking', () => {
  it('tells only followers who are not in the pod, with the spots left, keyed on the booking count', async () => {
    const { podId, outside } = await setup('EVERY_JOIN');
    await tellFollowersOfBooking(String(podId));
    expect(sent()).toEqual([
      expect.objectContaining({
        event: 'USER_CLUB_POD_UPDATE',
        entityId: `club-pod-update:${String(podId)}:2`,
        params: ['Asha', 'Lucknow Sketchers', 'Sunday Sketch Walk', expect.any(String), '8', expect.stringContaining('/club/')],
      }),
    ]);
    expect(String(sent()[0].user._id)).toBe(String(outside));
  });

  it('stays quiet when off, between every Nth, for a full pod, a past pod or a pod with no club', async () => {
    const off = await setup('OFF');
    await tellFollowersOfBooking(String(off.podId));
    const between = await setup('EVERY_N_JOINS', 3, 2);
    await tellFollowersOfBooking(String(between.podId));
    const full = await setup('EVERY_JOIN', 5, 2);
    await PodModel.collection.updateOne({ _id: full.podId }, { $set: { no_of_spots: 2 } });
    await tellFollowersOfBooking(String(full.podId));
    const past = await setup('EVERY_JOIN');
    await PodModel.collection.updateOne({ _id: past.podId }, { $set: { pod_date_time: new Date(Date.now() - 60_000) } });
    await tellFollowersOfBooking(String(past.podId));
    const gone = await setup('EVERY_JOIN');
    await ClubModel.collection.deleteOne({ _id: gone.clubId });
    await tellFollowersOfBooking(String(gone.podId));
    const orphan = await setup('EVERY_JOIN');
    await PodModel.collection.updateOne({ _id: orphan.podId }, { $unset: { club_id: '' } });
    await tellFollowersOfBooking(String(orphan.podId));
    await tellFollowersOfBooking('nope');
    expect(notifyEach).not.toHaveBeenCalled();
  });

  it('tells every Nth booking, linking the site when the pod has no page yet, and skips a follower whose account is gone', async () => {
    const { podId, clubId } = await setup('EVERY_N_JOINS', 2, 2);
    await PodModel.collection.updateOne({ _id: podId }, { $unset: { pod_id: '' } });
    await ClubFollowerModel.collection.insertOne({ user_id: new Types.ObjectId(), club_id: clubId });
    await tellFollowersOfBooking(String(podId));
    expect(sent()).toHaveLength(1);
    expect(sent()[0].params[5]).not.toContain('/club/');
  });

  it('counts extra seats when the pod lists no attendees, and tells every follower', async () => {
    const { podId } = await setup('EVERY_JOIN', 5, 0);
    await PodModel.collection.updateOne({ _id: podId }, { $unset: { pod_attendees: '' }, $set: { extra_seats: 1 } });
    await tellFollowersOfBooking(String(podId));
    expect(sent()).toEqual([expect.objectContaining({ entityId: `club-pod-update:${String(podId)}:1` })]);
  });

  it('logs and swallows a failure, never failing the booking', async () => {
    const { podId } = await setup('EVERY_JOIN');
    notifyEach.mockRejectedValueOnce(new Error('queue down'));
    await expect(tellFollowersOfBooking(String(podId))).resolves.toBeUndefined();
  });
});

describe('messageClubFollowers', () => {
  it('writes one tidy line to every follower, with the club page as the link, then waits a day', async () => {
    const { clubId } = await setup('OFF', 5, 1);
    await ClubFollowerModel.collection.insertOne({ user_id: new Types.ObjectId(), club_id: clubId });
    const result = await messageClubFollowers(clubId, { update: '  This Sunday we meet\nat Gate 2  ' }, 'Asha Admin');
    expect(result.followers).toBe(3);
    expect(new Date(result.next_allowed_at).getTime()).toBeGreaterThan(Date.now() + CLUB_MESSAGE_GAP_MS - 60_000);
    await flush();
    expect(sent()).toHaveLength(2);
    expect(sent()[0]).toMatchObject({ event: 'USER_CLUB_MESSAGE', params: [expect.any(String), 'Lucknow Sketchers', 'This Sunday we meet at Gate 2', expect.stringContaining('/club/')] });
    await expect(messageClubFollowers(clubId, { update: 'Another update today' }, 'Asha Admin')).rejects.toEqual(refusal('TOO_MANY_REQUESTS'));
  });

  it('uses the link given, and writes again once a day has passed', async () => {
    const { clubId } = await setup('OFF', 5, 0);
    await ClubWaSettingsModel.collection.updateOne({ club_id: clubId }, { $set: { last_follower_message_at: new Date(Date.now() - CLUB_MESSAGE_GAP_MS - 1000) } });
    await messageClubFollowers(clubId, { update: 'Gate 2 this week', link: 'https://duncit.com/x' }, 'Asha Admin');
    await flush();
    expect(sent()[0].params[3]).toBe('https://duncit.com/x');
  });

  it('works for a club that never set WhatsApp up', async () => {
    const clubId = await club();
    await expect(messageClubFollowers(clubId, { update: 'Hello everyone here' }, 'A')).resolves.toMatchObject({ followers: 0 });
  });

  it('refuses a short, long or non-https update, and a club that is gone', async () => {
    const clubId = await club();
    await expect(messageClubFollowers(clubId, { update: 'short' }, 'A')).rejects.toEqual(refusal('BAD_USER_INPUT'));
    await expect(messageClubFollowers(clubId, { update: 'x'.repeat(501) }, 'A')).rejects.toEqual(refusal('BAD_USER_INPUT'));
    await expect(messageClubFollowers(clubId, { update: 'A fine update here', link: 'http://x.com' }, 'A')).rejects.toEqual(refusal('BAD_USER_INPUT'));
    await expect(messageClubFollowers(new Types.ObjectId(), { update: 'A fine update here' }, 'A')).rejects.toEqual(refusal('NOT_FOUND'));
  });

  it('is the club’s admins’ and writers’ only, through the API', async () => {
    const clubAdmin = new Types.ObjectId();
    const clubId = await club({ admin_user_ids: [clubAdmin] });
    const ask = (who: { id: string; roles: string[] }) =>
      clubWhatsappResolvers.Mutation.messageClubWhatsappFollowers(undefined, { club_id: String(clubId), input: { update: 'A fine update here' } }, makeContext(who));
    await expect(ask({ id: new Types.ObjectId().toHexString(), roles: ['USER'] })).rejects.toEqual(refusal('FORBIDDEN'));
    await expect(ask({ id: String(clubAdmin), roles: ['USER'] })).resolves.toMatchObject({ followers: 0 });
  });
});

describe('the follower-update setting', () => {
  const admin = { id: new Types.ObjectId().toHexString(), roles: ['SUPER_ADMIN'] };

  it('is off with every 5th by default, saves a choice, and keeps it when an older client leaves it out', async () => {
    const clubId = await club();
    expect(await clubWaSettings.get(clubId)).toMatchObject({ follower_update_mode: 'OFF', follower_update_every: 5, last_follower_message_at: null });
    await clubWaSettings.save(clubId, { enabled: false, follower_update_mode: 'EVERY_N_JOINS', follower_update_every: 3 }, admin);
    await clubWaSettings.save(clubId, { enabled: false }, admin);
    expect(await clubWaSettings.get(clubId)).toMatchObject({ follower_update_mode: 'EVERY_N_JOINS', follower_update_every: 3 });
  });

  it('refuses a mode it does not know and a count outside 2 to 100', async () => {
    const clubId = await club();
    await expect(clubWaSettings.save(clubId, { enabled: false, follower_update_mode: 'ALWAYS' }, admin)).rejects.toEqual(refusal('BAD_USER_INPUT'));
    await expect(clubWaSettings.save(clubId, { enabled: false, follower_update_every: 1 }, admin)).rejects.toEqual(refusal('BAD_USER_INPUT'));
    await expect(clubWaSettings.save(clubId, { enabled: false, follower_update_every: 101 }, admin)).rejects.toEqual(refusal('BAD_USER_INPUT'));
  });

  it('shows when the club last wrote to its followers', async () => {
    const clubId = await club();
    await messageClubFollowers(clubId, { update: 'A fine update here' }, 'A');
    expect((await clubWaSettings.get(clubId)).last_follower_message_at).toEqual(expect.any(String));
  });
});
