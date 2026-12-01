/**
 * The calendar's clock against a real database, in the admin's zone
 * (Asia/Kolkata, 5½ hours ahead of UTC): free posting times, the hours past
 * posts did best at, and the week against its goals.
 */
import { Types } from 'mongoose';
import { SocialPostModel } from '../../social.model';
import { SocialScheduledPostModel } from '../../social.publish.model';
import { saveCalendarSettings, type PostingTime } from '../../social.calendar.settings';
import { nextFreeTimes, suggestedTimes, upcomingTimes, weekOf, weeklyGoals } from '../../social.calendar.times';

/** Tuesday 1 December 2026, 10:00 in Kolkata. */
const NOW = new Date('2026-12-01T04:30:00.000Z');
const slot = (weekday: number, time: string, platform: PostingTime['platform'] = null): PostingTime => ({ weekday, time, platform });
const isos = (dates: Date[]) => dates.map((date) => date.toISOString());

const waiting = (at: string, platform = 'INSTAGRAM', over: Record<string, unknown> = {}) =>
  SocialScheduledPostModel.create({
    text: 'p',
    status: 'SCHEDULED',
    scheduled_at: new Date(at),
    targets: [{ account_id: new Types.ObjectId().toHexString(), platform, status: 'PENDING' }],
    ...over,
  });

const synced = (at: string, engagement: number, platform = 'INSTAGRAM') =>
  SocialPostModel.create({ account_id: 'a1', platform, external_id: new Types.ObjectId().toHexString(), text: 'p', published_at: new Date(at), engagement });

describe('posting times ahead', () => {
  it('are read in the admin’s zone, soonest first, and never in the past', () => {
    const slots = [slot(2, '18:00'), slot(2, '09:00'), slot(3, '00:15')];
    expect(isos(upcomingTimes(slots, [], NOW, 8))).toEqual([
      '2026-12-01T12:30:00.000Z',
      '2026-12-01T18:45:00.000Z',
      '2026-12-08T03:30:00.000Z',
      '2026-12-08T12:30:00.000Z',
    ]);
  });

  it('are those of the networks picked, and those of every network', () => {
    const slots = [slot(2, '18:00', 'X'), slot(2, '19:00', 'LINKEDIN'), slot(2, '20:00')];
    expect(isos(upcomingTimes(slots, ['X'], NOW, 1))).toEqual(['2026-12-01T12:30:00.000Z', '2026-12-01T14:30:00.000Z']);
    expect(upcomingTimes(slots, [], NOW, 1)).toHaveLength(3);
  });

  it('count a minute once when two slots share it', () => {
    expect(upcomingTimes([slot(2, '18:00', 'X'), slot(2, '18:00')], ['X'], NOW, 1)).toHaveLength(1);
  });
});

describe('the next free time', () => {
  beforeEach(async () => {
    await saveCalendarSettings({ posting_times: [slot(2, '18:00'), slot(3, '18:00')] }, 'u1');
  });

  it('is the first nothing waits for on those networks', async () => {
    await waiting('2026-12-01T12:30:20.000Z');
    expect(await nextFreeTimes(['INSTAGRAM'], 2, NOW)).toEqual(['2026-12-02T12:30:00.000Z', '2026-12-08T12:30:00.000Z']);
    // Another network's post takes nothing from this one.
    expect(await nextFreeTimes(['X'], 1, NOW)).toEqual(['2026-12-01T12:30:00.000Z']);
  });

  it('is taken by a post waiting for approval, and not by a draft', async () => {
    await waiting('2026-12-01T12:30:00.000Z', 'X', { status: 'PENDING_APPROVAL' });
    await waiting('2026-12-02T12:30:00.000Z', 'X', { status: 'DRAFT' });
    expect(await nextFreeTimes([], 1, NOW)).toEqual(['2026-12-02T12:30:00.000Z']);
  });

  it('gives at least one time and at most twenty', async () => {
    expect(await nextFreeTimes([], 0, NOW)).toHaveLength(1);
    expect((await nextFreeTimes([], 500, NOW)).length).toBeLessThanOrEqual(20);
  });

  it('is none when the team keeps no posting times', async () => {
    await saveCalendarSettings({ posting_times: [] }, 'u1');
    expect(await nextFreeTimes([], 3, NOW)).toEqual([]);
  });
});

describe('the hours past posts did best at', () => {
  it('rank the hours of the week by engagement per post, from two posts on', async () => {
    // Saturday 18:xx in Kolkata, twice; Sunday 09:xx, twice; Monday once.
    await synced('2026-11-21T12:40:00.000Z', 100);
    await synced('2026-11-28T13:10:00.000Z', 60);
    await synced('2026-11-22T03:45:00.000Z', 30);
    await synced('2026-11-29T04:00:00.000Z', 21);
    await synced('2026-11-23T04:00:00.000Z', 900);
    expect(await suggestedTimes(null, NOW)).toEqual([
      { weekday: 6, time: '18:00', average_engagement: 80, posts: 2 },
      { weekday: 7, time: '09:00', average_engagement: 25.5, posts: 2 },
    ]);
  });

  it('are one network’s when it is named, and leave out old posts and hours nobody answered', async () => {
    await synced('2026-11-21T12:40:00.000Z', 100, 'X');
    await synced('2026-11-28T13:10:00.000Z', 60, 'X');
    await synced('2026-11-22T03:45:00.000Z', 0);
    await synced('2026-11-29T04:00:00.000Z', 0);
    await synced('2026-06-01T12:40:00.000Z', 100);
    await synced('2026-06-08T12:40:00.000Z', 100);
    expect(await suggestedTimes('INSTAGRAM', NOW)).toEqual([]);
    expect(await suggestedTimes('X', NOW)).toHaveLength(1);
  });
});

describe('the week', () => {
  it('runs Monday to Monday in the admin’s zone', () => {
    const week = { start: new Date('2026-11-29T18:30:00.000Z'), end: new Date('2026-12-06T18:30:00.000Z') };
    expect(weekOf(NOW)).toEqual(week);
    // Still Sunday in Kolkata, and already Monday there.
    expect(weekOf(new Date('2026-12-06T18:29:00.000Z'))).toEqual(week);
    expect(weekOf(new Date('2026-12-06T18:31:00.000Z')).start).toEqual(week.end);
    expect(weekOf(new Date('2026-11-29T18:31:00.000Z'))).toEqual(week);
  });

  it('counts what is out and what still waits, per network with a goal', async () => {
    await saveCalendarSettings({ weekly_goals: [{ platform: 'INSTAGRAM', posts: 5 }, { platform: 'X', posts: 3 }] }, 'u1');
    await synced('2026-11-30T05:00:00.000Z', 1);
    await synced('2026-11-29T18:00:00.000Z', 1);
    await synced('2026-12-01T03:00:00.000Z', 1, 'LINKEDIN');
    await waiting('2026-12-03T05:00:00.000Z');
    await waiting('2026-12-07T05:00:00.000Z');
    await waiting('2026-12-03T06:00:00.000Z', 'X', { status: 'PENDING_APPROVAL' });
    await waiting('2026-12-03T06:00:00.000Z', 'X', { status: 'DRAFT' });
    expect(await weeklyGoals(NOW)).toEqual([
      { platform: 'INSTAGRAM', goal: 5, published: 1, planned: 1 },
      { platform: 'X', goal: 3, published: 0, planned: 1 },
    ]);
  });

  it('has nothing to show without goals', async () => {
    expect(await weeklyGoals()).toEqual([]);
  });
});
