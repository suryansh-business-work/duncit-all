/**
 * Watch tracking end to end: the player's heartbeat is validated, bounded by the
 * server's clock, applied once, and completion is worked out here. A video the
 * person may not watch does not exist to them.
 */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { appFormat, setAppTimeSettings } from '@utils/app-time';
import { FeatureFlagModel } from '@modules/platform/settings/settings.model';
import { invalidateFeatureFlagCache } from '@modules/platform/settings/featureFlag.gate';
import { SUPPORT_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { learningResolvers } from '../../learning.resolver';
import { learningProgressService } from '../../learningProgress.service';
import { LearningDayModel, LearningProgressModel } from '../../learningProgress.model';
import { TutorialModel } from '../../tutorial.model';
import { TutorialViewModel } from '../../tutorialEngagement.model';
import { counters, newId, refusal, tutorial } from './tutorial.helpers';

const { Mutation, Tutorial } = learningResolvers;

const as = (...roles: string[]) => makeContext({ id: newId(), roles });
const crmVideo = (over: Record<string, unknown> = {}) => tutorial({ title: 'Lead basics', audience: 'STAFF', portal: 'crm', playlist: 'Basics', duration_sec: 100, ...over });
const beat = (id: string, over: Record<string, unknown> = {}) => ({
  tutorial_id: id,
  session_id: 'session-abc123',
  seq: 0,
  position_sec: 5,
  played_sec: 5,
  wall_sec: 5,
  speed: 1,
  ...over,
});
const send = (ctx: ReturnType<typeof as>, id: string, over: Record<string, unknown> = {}) => Mutation.reportLearningHeartbeat({}, { input: beat(id, over) }, ctx);

beforeEach(async () => {
  await enableSupport();
  setAppTimeSettings({ time_zone: null });
});
afterEach(() => jest.restoreAllMocks());

describe('reportLearningHeartbeat', () => {
  it('records the progress and the day of the person who watched', async () => {
    const { id } = await crmVideo();
    const ctx = as('CRM_MANAGER');
    const result = await send(ctx, id);
    expect(result).toEqual({ completed: false, watched_pct: 5, position_sec: 5 });

    const row = await LearningProgressModel.findOne({ user_id: ctx.user?.id, tutorial_id: id }).lean();
    expect(row).toMatchObject({ watched_sec: 5, watch_seconds: 5, wall_seconds: 5, position_sec: 5, completed: false, session_count: 1, rev: 1 });
    expect(row?.ranges.map(({ start, end }) => ({ start, end }))).toEqual([{ start: 0, end: 5 }]);

    const day = await LearningDayModel.findOne({ user_id: ctx.user?.id, tutorial_id: id }).lean();
    expect(day).toMatchObject({ day: appFormat(new Date(), 'yyyy-MM-dd'), portal: 'crm', played_sec: 5, wall_sec: 5, sessions: 1, completions: 0 });
  });

  it('changes nothing for a beat sent twice', async () => {
    const { id } = await crmVideo();
    const ctx = as('CRM_MANAGER');
    const first = await send(ctx, id);
    const again = await send(ctx, id);
    expect(again).toEqual(first);
    expect(await LearningProgressModel.countDocuments()).toBe(1);
    expect(await LearningProgressModel.findOne().lean()).toMatchObject({ watch_seconds: 5, rev: 1 });
    expect(await LearningDayModel.findOne().lean()).toMatchObject({ played_sec: 5, sessions: 1 });
  });

  it('keeps the beats of two tabs that arrive together', async () => {
    const { id } = await crmVideo();
    const ctx = as('CRM_MANAGER');
    await Promise.all([send(ctx, id, { session_id: 'session-tab-one' }), send(ctx, id, { session_id: 'session-tab-two' })]);
    expect(await LearningProgressModel.countDocuments()).toBe(1);
    expect(await LearningProgressModel.findOne().lean()).toMatchObject({ watch_seconds: 10, watched_sec: 5, session_count: 2 });
    expect(await LearningDayModel.findOne().lean()).toMatchObject({ played_sec: 10, sessions: 2 });
  });

  it('refuses a figure out of range and writes nothing', async () => {
    const { id } = await crmVideo();
    const error = await refusal(() => send(as('CRM_MANAGER'), id, { played_sec: 31 }));
    expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT', errors: ['played_sec must be between 0 and 30'] });
    expect(await LearningProgressModel.countDocuments()).toBe(0);
    expect(await LearningDayModel.countDocuments()).toBe(0);
  });

  it('refuses a position or a jump past the end of the video', async () => {
    const { id } = await crmVideo();
    const position = await refusal(() => send(as('CRM_MANAGER'), id, { position_sec: 102 }));
    expect(position.extensions).toMatchObject({ code: 'BAD_USER_INPUT', field: 'position_sec' });
    const jump = await refusal(() => send(as('CRM_MANAGER'), id, { seek_from_sec: 10, seek_to_sec: 500 }));
    expect(jump.extensions).toMatchObject({ code: 'BAD_USER_INPUT', field: 'seek_to_sec' });
    const from = await refusal(() => send(as('CRM_MANAGER'), id, { seek_from_sec: 500, seek_to_sec: 10 }));
    expect(from.extensions).toMatchObject({ field: 'seek_from_sec' });
    expect(await send(as('CRM_MANAGER'), id, { position_sec: 101 })).toMatchObject({ completed: false });
  });

  it('answers NOT_FOUND for a video the person may not watch, a draft or an unknown one', async () => {
    const { id } = await crmVideo();
    const draft = await crmVideo({ status: 'DRAFT' });
    expect((await refusal(() => send(as('FINANCE_USER'), id))).extensions.code).toBe('NOT_FOUND');
    expect((await refusal(() => send(as('USER'), id))).extensions.code).toBe('NOT_FOUND');
    expect((await refusal(() => send(as('CRM_MANAGER'), draft.id))).extensions.code).toBe('NOT_FOUND');
    expect((await refusal(() => send(as('CRM_MANAGER'), newId()))).extensions.code).toBe('NOT_FOUND');
    expect((await refusal(() => send(as('CRM_MANAGER'), 'not-an-id'))).extensions.code).toBe('BAD_USER_INPUT');
    expect(await LearningProgressModel.countDocuments()).toBe(0);
  });

  it('tracks a member video too, with no portal on its day', async () => {
    const { id } = await tutorial({ title: 'Join a pod', duration_sec: 100 });
    await send(as('USER'), id);
    expect(await LearningDayModel.findOne().lean()).toMatchObject({ portal: null, played_sec: 5 });
  });

  it('needs a signed-in person', async () => {
    const { id } = await crmVideo();
    expect((await refusal(() => send(makeContext(null), id))).extensions.code).toBe('UNAUTHENTICATED');
  });

  it('is refused while Support > Tutorials is off, and the dashboard keeps working', async () => {
    const { id } = await crmVideo();
    await FeatureFlagModel.updateOne({ key: SUPPORT_FLAG.TUTORIALS }, { $set: { enabled: false } });
    invalidateFeatureFlagCache();
    expect((await refusal(() => send(as('CRM_MANAGER'), id))).extensions.code).toBe('FEATURE_DISABLED');
    expect((await refusal(() => Mutation.setLearningCompleted({}, { tutorial_id: id, completed: true }, as('CRM_MANAGER')))).extensions.code).toBe('FEATURE_DISABLED');
    expect(await learningResolvers.Query.myLearningDashboard({}, {}, as('CRM_MANAGER'))).toMatchObject({ videos_total: 1 });
  });

  it('is told to try again when the row keeps changing under it', async () => {
    const { id } = await crmVideo();
    const ctx = as('CRM_MANAGER');
    await send(ctx, id);
    const swap = jest.spyOn(LearningProgressModel, 'updateOne').mockResolvedValue({ matchedCount: 0 } as never);
    const error = await refusal(() => send(ctx, id, { seq: 1 }));
    expect(error.extensions.code).toBe('CONFLICT');
    expect(swap).toHaveBeenCalledTimes(4);
    expect(await LearningProgressModel.findOne().lean()).toMatchObject({ watch_seconds: 5 });
  });

  it('decides again on top of the row another beat created first', async () => {
    const { id } = await crmVideo();
    const ctx = as('CRM_MANAGER');
    jest.spyOn(LearningProgressModel, 'create').mockRejectedValueOnce(Object.assign(new Error('E11000 duplicate key'), { code: 11000 }));
    await send(ctx, id);
    expect(await LearningProgressModel.findOne().lean()).toMatchObject({ watch_seconds: 5 });
  });

  it('does not hide a failure of the database', async () => {
    const { id } = await crmVideo();
    jest.spyOn(LearningProgressModel, 'create').mockRejectedValueOnce(new Error('database is down'));
    await expect(send(as('CRM_MANAGER'), id)).rejects.toThrow('database is down');
    jest.spyOn(LearningDayModel, 'updateOne').mockRejectedValueOnce(new Error('day write failed'));
    await expect(send(as('CRM_MANAGER'), id)).rejects.toThrow('day write failed');
  });

  it('adds a day again when two first beats of the day raced on its key', async () => {
    const { id } = await crmVideo();
    jest.spyOn(LearningDayModel, 'updateOne').mockRejectedValueOnce(Object.assign(new Error('E11000 duplicate key'), { code: 11000 }));
    await send(as('CRM_MANAGER'), id);
    expect(await LearningDayModel.findOne().lean()).toMatchObject({ played_sec: 5 });
  });
});

describe('what a beat may claim', () => {
  it('is bounded by the clock: a second full beat sent at once gets only the time that passed', async () => {
    const { id } = await crmVideo({ duration_sec: 600 });
    const user = newId();
    const t0 = new Date('2026-12-24T10:00:00.000Z');
    const full = (seq: number, position: number) => beat(id, { seq, position_sec: position, played_sec: 30, wall_sec: 30 });
    await learningProgressService.heartbeat(user, ['CRM_MANAGER'], full(0, 30), t0);
    await learningProgressService.heartbeat(user, ['CRM_MANAGER'], full(1, 60), t0);
    const row = await LearningProgressModel.findOne().lean();
    expect(row).toMatchObject({ watch_seconds: 40, wall_seconds: 40, watched_sec: 40 });
  });

  it('counts a skip, fast watching and a hidden tab in the progress and the day', async () => {
    const { id } = await crmVideo({ duration_sec: 600 });
    const ctx = as('CRM_MANAGER');
    await send(ctx, id, { position_sec: 205, seek_from_sec: 20, seek_to_sec: 200, speed: 3, played_sec: 15, wall_sec: 5, tab_hidden: true, muted: true });
    expect(await LearningProgressModel.findOne().lean()).toMatchObject({ skip_count: 1, skipped_sec: 180, fast_seconds: 15, hidden_seconds: 5, muted_seconds: 5, max_speed: 3 });
    expect(await LearningDayModel.findOne().lean()).toMatchObject({ skip_count: 1, skipped_sec: 180, fast_sec: 15, hidden_sec: 5, muted_sec: 5, max_speed: 3, speed_sum: 45 });
  });
});

describe('a day is a calendar day in the admin’s time zone', () => {
  const lateEvening = new Date('2026-12-23T19:00:00.000Z');

  it('puts 00:30 in Kolkata on the next day', async () => {
    const { id } = await crmVideo();
    setAppTimeSettings({ time_zone: 'Asia/Kolkata' });
    await learningProgressService.heartbeat(newId(), ['CRM_MANAGER'], beat(id), lateEvening);
    expect((await LearningDayModel.findOne().lean())?.day).toBe('2026-12-24');
  });

  it('keeps the same instant on the day before in UTC', async () => {
    const { id } = await crmVideo();
    setAppTimeSettings({ time_zone: 'UTC' });
    await learningProgressService.heartbeat(newId(), ['CRM_MANAGER'], beat(id), lateEvening);
    expect((await LearningDayModel.findOne().lean())?.day).toBe('2026-12-23');
  });

  it('adds the beats of one day to one row and those of the next day to another', async () => {
    const { id } = await crmVideo();
    const user = newId();
    setAppTimeSettings({ time_zone: 'UTC' });
    await learningProgressService.heartbeat(user, ['CRM_MANAGER'], beat(id), new Date('2026-12-23T23:59:00.000Z'));
    await learningProgressService.heartbeat(user, ['CRM_MANAGER'], beat(id, { seq: 1, position_sec: 10 }), new Date('2026-12-23T23:59:05.000Z'));
    await learningProgressService.heartbeat(user, ['CRM_MANAGER'], beat(id, { seq: 2, position_sec: 15 }), new Date('2026-12-24T00:00:10.000Z'));
    const days = await LearningDayModel.find().sort({ day: 1 }).lean();
    expect(days.map((day) => [day.day, day.played_sec])).toEqual([
      ['2026-12-23', 10],
      ['2026-12-24', 5],
    ]);
  });
});

describe('completion', () => {
  /** A one-minute member video, watched through in two beats of thirty seconds. */
  async function watchThrough() {
    const { id } = await tutorial({ title: 'Short one', duration_sec: 60 });
    const user = newId();
    const t0 = new Date('2026-12-24T10:00:00.000Z');
    const half = (seq: number, position: number) => beat(id, { seq, position_sec: position, played_sec: 30, wall_sec: 30 });
    const first = await learningProgressService.heartbeat(user, ['USER'], half(0, 30), t0);
    const second = await learningProgressService.heartbeat(user, ['USER'], half(1, 60), new Date(t0.getTime() + 30_000));
    return { id, user, first, second, t0 };
  }

  it('is worked out from what was played, then marks the video watched once', async () => {
    const { id, user, first, second } = await watchThrough();
    expect(first).toEqual({ completed: false, watched_pct: 50, position_sec: 30 });
    expect(second).toEqual({ completed: true, watched_pct: 100, position_sec: 60 });
    expect(await TutorialViewModel.findOne({ tutorial_id: id, user_id: user }).lean()).toMatchObject({ completed: true });
    expect((await counters(id)).view_count).toBe(1);
    expect(await LearningDayModel.findOne().lean()).toMatchObject({ completions: 1, played_sec: 60 });
  });

  it('does not count again on later beats or a retry', async () => {
    const { id, user, t0 } = await watchThrough();
    const again = await learningProgressService.heartbeat(user, ['USER'], beat(id, { seq: 1, position_sec: 60, played_sec: 30, wall_sec: 30 }), new Date(t0.getTime() + 31_000));
    expect(again.completed).toBe(true);
    await learningProgressService.heartbeat(user, ['USER'], beat(id, { seq: 2, position_sec: 10, played_sec: 5, wall_sec: 5 }), new Date(t0.getTime() + 40_000));
    expect((await counters(id)).view_count).toBe(1);
    expect(await LearningDayModel.findOne().lean()).toMatchObject({ completions: 1 });
    expect(await LearningProgressModel.findOne().lean()).toMatchObject({ completed: true, completed_manual: false });
  });

  it('is never taken from the client: a jump to the end completes nothing', async () => {
    const { id } = await tutorial({ title: 'Short one', duration_sec: 60 });
    const ctx = as('USER');
    const result = await send(ctx, id, { position_sec: 60, played_sec: 1, wall_sec: 1, seek_from_sec: 2, seek_to_sec: 59, ended: true });
    expect(result.completed).toBe(false);
    expect(await LearningProgressModel.findOne().lean()).toMatchObject({ completed: false, skipped_sec: 57 });
    expect(await TutorialViewModel.countDocuments()).toBe(0);
  });
});

describe('setLearningCompleted', () => {
  const tick = (ctx: ReturnType<typeof as>, id: string, completed: boolean) => Mutation.setLearningCompleted({}, { tutorial_id: id, completed }, ctx);

  it('ticks a video by hand, marked manual, and counts it as a view without a play-through', async () => {
    const { id } = await crmVideo();
    const ctx = as('CRM_MANAGER');
    expect(await tick(ctx, id, true)).toMatchObject({ completed: true, watched_pct: 0, watch_seconds: 0 });
    expect(await LearningProgressModel.findOne().lean()).toMatchObject({ completed: true, completed_manual: true });
    expect(await TutorialViewModel.findOne({ tutorial_id: id }).lean()).toMatchObject({ completed: false });
    expect((await counters(id)).view_count).toBe(1);
    expect(await LearningDayModel.findOne().lean()).toMatchObject({ completions: 1, played_sec: 0 });
  });

  it('changes nothing the second time', async () => {
    const { id } = await crmVideo();
    const ctx = as('CRM_MANAGER');
    await tick(ctx, id, true);
    await tick(ctx, id, true);
    expect(await LearningProgressModel.findOne().lean()).toMatchObject({ rev: 1 });
    expect(await LearningDayModel.findOne().lean()).toMatchObject({ completions: 1 });
  });

  it('takes a tick by hand back, and has nothing to take back on a video not ticked', async () => {
    const { id } = await crmVideo();
    const ctx = as('CRM_MANAGER');
    expect(await tick(ctx, id, false)).toMatchObject({ completed: false });
    expect(await LearningProgressModel.countDocuments()).toBe(0);
    await tick(ctx, id, true);
    expect(await tick(ctx, id, false)).toMatchObject({ completed: false });
    expect(await LearningProgressModel.findOne().lean()).toMatchObject({ completed: false, completed_manual: false, completed_at: null });
  });

  it('never takes back a completion earned by watching', async () => {
    const { id } = await tutorial({ title: 'Short one', duration_sec: 60 });
    const user = newId();
    const t0 = new Date('2026-12-24T10:00:00.000Z');
    const half = (seq: number, position: number) => beat(id, { seq, position_sec: position, played_sec: 30, wall_sec: 30 });
    await learningProgressService.heartbeat(user, ['USER'], half(0, 30), t0);
    await learningProgressService.heartbeat(user, ['USER'], half(1, 60), new Date(t0.getTime() + 30_000));
    const error = await refusal(() => learningProgressService.setCompleted(user, ['USER'], id, false));
    expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT', field: 'completed' });
    expect(await LearningProgressModel.findOne().lean()).toMatchObject({ completed: true });
  });

  it('is for a video the person may watch', async () => {
    const { id } = await crmVideo();
    expect((await refusal(() => tick(as('FINANCE_USER'), id, true))).extensions.code).toBe('NOT_FOUND');
    expect(await LearningProgressModel.countDocuments()).toBe(0);
  });
});

describe('Tutorial.my_progress', () => {
  it('is null before the person has played the video, and for a visitor', async () => {
    const { id } = await crmVideo();
    expect(await Tutorial.my_progress({ id, language: 'en', duration_sec: 100 }, {}, as('CRM_MANAGER'))).toBeNull();
    expect(await Tutorial.my_progress({ id, language: 'en', duration_sec: 100 }, {}, makeContext(null))).toBeNull();
  });

  it('gives where they stopped, how much they played and when', async () => {
    const { id } = await crmVideo();
    const ctx = as('CRM_MANAGER');
    await send(ctx, id, { position_sec: 40, played_sec: 20, wall_sec: 20 });
    const mine = await Tutorial.my_progress({ id, language: 'en', duration_sec: 100 }, {}, ctx);
    expect(mine).toMatchObject({ position_sec: 40, watched_pct: 20, completed: false, watch_seconds: 20 });
    expect(Number.isNaN(Date.parse(mine?.last_watched_at ?? ''))).toBe(false);
  });

  it('shows nobody else’s progress', async () => {
    const { id } = await crmVideo();
    await send(as('CRM_MANAGER'), id);
    expect(await Tutorial.my_progress({ id, language: 'en', duration_sec: 100 }, {}, as('CRM_MANAGER'))).toBeNull();
  });

  it('reads a whole page of videos with one query', async () => {
    const one = await crmVideo({ title: 'One' });
    const two = await crmVideo({ title: 'Two' });
    const ctx = as('CRM_MANAGER');
    await send(ctx, one.id);
    await send(ctx, two.id);
    const find = jest.spyOn(LearningProgressModel, 'find');
    const [a, b] = await Promise.all([
      Tutorial.my_progress({ id: one.id, language: 'en', duration_sec: 100 }, {}, ctx),
      Tutorial.my_progress({ id: two.id, language: 'en', duration_sec: 100 }, {}, ctx),
    ]);
    expect(a?.watch_seconds).toBe(5);
    expect(b?.watch_seconds).toBe(5);
    expect(find).toHaveBeenCalledTimes(1);
  });

  it('shows 0 % for a video of unknown length', async () => {
    const { id } = await crmVideo({ duration_sec: 0 });
    const ctx = as('CRM_MANAGER');
    await send(ctx, id);
    expect(await Tutorial.my_progress({ id, language: 'en' }, {}, ctx)).toMatchObject({ watched_pct: 0, watch_seconds: 5 });
  });
});

describe('Tutorial.language_versions', () => {
  async function pair() {
    const en = await crmVideo({ title: 'CRM start', language: 'en', pair_key: 'CRM-001' });
    const hi = await crmVideo({
      title: 'CRM shuru',
      description: 'Hindi mein',
      playlist: 'Buniyaad',
      language: 'hi',
      pair_key: 'CRM-001',
      video_url: 'https://ik.imagekit.io/duncit/production/support/tutorials/hi.mp4',
      renditions: [
        { label: '480p', height: 480, url: 'https://cdn.example.com/hi-480.mp4', size_bytes: 10 },
        { label: '720p', height: 720, url: 'https://cdn.example.com/hi-720.mp4', size_bytes: 20 },
      ],
      chapters: [{ start_sec: 0, title: 'Start' }],
      duration_sec: 90,
    });
    return { en, hi };
  }

  it('lists the other-language recording of the same video, never the video itself', async () => {
    const { en, hi } = await pair();
    const versions = await Tutorial.language_versions({ id: en.id, language: 'en', pair_key: 'CRM-001' }, {}, as('CRM_MANAGER'));
    expect(versions).toEqual([
      {
        id: hi.id,
        language: 'hi',
        title: 'CRM shuru',
        description: 'Hindi mein',
        playlist: 'Buniyaad',
        video_url: 'https://ik.imagekit.io/duncit/production/support/tutorials/hi.mp4',
        thumbnail_url: '',
        duration_sec: 90,
        chapters: [{ start_sec: 0, title: 'Start' }],
        renditions: [
          { label: '720p', height: 720, url: 'https://cdn.example.com/hi-720.mp4', size_bytes: 20 },
          { label: '480p', height: 480, url: 'https://cdn.example.com/hi-480.mp4', size_bytes: 10 },
        ],
      },
    ]);
    const back = await Tutorial.language_versions({ id: hi.id, language: 'hi', pair_key: 'CRM-001' }, {}, as('CRM_MANAGER'));
    expect(back.map((version) => version.id)).toEqual([en.id]);
    // A recording stored before it had a description or a playlist still answers the field's type.
    const old = await crmVideo({ title: 'Bare Hindi', language: 'hi', pair_key: 'CRM-003' });
    await TutorialModel.collection.updateOne({ _id: new Types.ObjectId(old.id) }, { $unset: { description: '', playlist: '' } });
    const bare = await Tutorial.language_versions({ id: en.id, language: 'en', pair_key: 'CRM-003' }, {}, as('CRM_MANAGER'));
    expect(bare.map((version) => [version.description, version.playlist])).toEqual([['', null]]);
  });

  it('leaves out a recording that is a draft, in the same language, or that the person may not watch', async () => {
    const { en } = await pair();
    await crmVideo({ title: 'CRM draft', language: 'hi', pair_key: 'CRM-001', status: 'DRAFT' });
    await crmVideo({ title: 'Another English', language: 'en', pair_key: 'CRM-001' });
    expect(await Tutorial.language_versions({ id: en.id, language: 'en', pair_key: 'CRM-001' }, {}, as('FINANCE_USER'))).toEqual([]);
    expect(await Tutorial.language_versions({ id: en.id, language: 'en', pair_key: 'CRM-001' }, {}, makeContext(null))).toEqual([]);
    const seen = await Tutorial.language_versions({ id: en.id, language: 'en', pair_key: 'CRM-001' }, {}, as('SUPER_ADMIN'));
    expect(seen.map((version) => version.title)).toEqual(['CRM shuru']);
  });

  it('is empty for a video that has no pair key', async () => {
    const { id } = await crmVideo();
    expect(await Tutorial.language_versions({ id, language: 'en', pair_key: null }, {}, as('CRM_MANAGER'))).toEqual([]);
    expect(await Tutorial.language_versions({ id, language: 'en' }, {}, as('CRM_MANAGER'))).toEqual([]);
  });

  it('serves a whole page of videos with one query', async () => {
    const { en } = await pair();
    const other = await crmVideo({ title: 'Other', pair_key: 'CRM-002' });
    const ctx = as('CRM_MANAGER');
    const find = jest.spyOn(TutorialModel, 'find');
    const [a, b] = await Promise.all([
      Tutorial.language_versions({ id: en.id, language: 'en', pair_key: 'CRM-001' }, {}, ctx),
      Tutorial.language_versions({ id: other.id, language: 'en', pair_key: 'CRM-002' }, {}, ctx),
    ]);
    expect(a).toHaveLength(1);
    expect(b).toEqual([]);
    expect(find).toHaveBeenCalledTimes(1);
  });
});
