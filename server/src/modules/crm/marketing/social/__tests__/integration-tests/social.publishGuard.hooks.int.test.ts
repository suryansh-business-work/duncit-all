/**
 * Where the Publishing Guard sits, against a real database: the composer's
 * service (create, edit, the dry run, share now, retry), the idempotency key,
 * the calendar's move, the publisher's emergency stop and the GraphQL
 * resolvers MCP is built from. The service's background send is mocked; the
 * publisher's own scheduler pass is the real one and sends nothing while
 * publishing is stopped.
 */
jest.mock('@modules/crm/marketing/social/social.publisher', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.publisher'),
  publishNow: jest.fn(),
}));
// The CDN is not reached from a test: the media check has its own suite.
jest.mock('@modules/crm/marketing/social/social.media.check', () => ({ mediaReachProblems: jest.fn(async () => []) }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { MarketingRunModel } from '../../../runs/marketingRun.model';
import { marketingRunService } from '../../../runs/marketingRun.service';
import { socialCalendarBulk } from '../../social.calendar.bulk';
import { SocialAccountModel } from '../../social.model';
import { SocialScheduledPostModel } from '../../social.publish.model';
import { socialPublishResolvers } from '../../social.publish.resolver';
import { socialPublishService as svc, type ScheduledPostInput } from '../../social.publish.service';
import { publishNow as sendInBackground } from '../../social.publisher';
import { SocialPublishGuardModel, savePublishGuardLimits, setPublishingStopped } from '../../social.publishGuard.model';

const actualPublisher = jest.requireActual<typeof import('../../social.publisher')>('@modules/crm/marketing/social/social.publisher');
const send = sendInBackground as jest.Mock;
const Q = socialPublishResolvers.Query;
const M = socialPublishResolvers.Mutation;
const USER = new Types.ObjectId().toHexString();
const HOUR = 3_600_000;
const IMAGE = { url: 'https://ik.imagekit.io/duncit/walk.jpg', type: 'IMAGE' as const };
const PHOTO = { url: 'https://ik.imagekit.io/duncit/photo.jpg', type: 'IMAGE' as const };
const STOPPED = 'Publishing is stopped: Brand review. A manager can turn it back on in Social Accounts › Guard.';

let account = '';

const inHours = (hours: number) => new Date(Date.now() + hours * HOUR);
const input = (over: Partial<ScheduledPostInput> = {}): ScheduledPostInput => ({
  text: 'Walkies',
  media: [IMAGE],
  account_ids: [account],
  mode: 'SCHEDULE',
  scheduled_at: inHours(2).toISOString(),
  ...over,
});
const sameMedia = (at: Date) => `Duncit Pune already gets the same picture or video on ${at.toISOString().slice(0, 16).replace('T', ' ')} UTC.`;
const settle = () => new Promise((resolve) => setTimeout(resolve, 40));

beforeEach(async () => {
  send.mockReset().mockResolvedValue(undefined);
  await Promise.all([
    SocialPublishGuardModel.deleteMany({}),
    SocialScheduledPostModel.deleteMany({}),
    SocialAccountModel.deleteMany({}),
    MarketingRunModel.deleteMany({}),
    PodModel.deleteMany({}),
  ]);
  account = String((await SocialAccountModel.create({ provider: 'INSTAGRAM', platform: 'INSTAGRAM', external_id: `ig-${Date.now()}`, name: 'Duncit Pune' }))._id);
});

describe('creating and editing a post', () => {
  it('refuses a post the guard holds up, saving nothing, with each problem listed', async () => {
    const first = await svc.create(input(), USER);
    const at = new Date(first.scheduled_at ?? '');
    await expect(svc.create(input({ scheduled_at: inHours(5).toISOString() }), USER)).rejects.toMatchObject({
      message: sameMedia(at),
      extensions: { code: 'BAD_USER_INPUT', problems: [sameMedia(at)] },
    });
    expect(await SocialScheduledPostModel.countDocuments()).toBe(1);
  });

  it('never holds up a draft', async () => {
    await svc.create(input(), USER);
    await expect(svc.create(input({ mode: 'DRAFT' }), USER)).resolves.toMatchObject({ status: 'DRAFT' });
  });

  it('refuses posting now while publishing is stopped, and lets a post wait in the queue', async () => {
    await setPublishingStopped(true, 'Brand review', USER);
    await expect(svc.create(input({ mode: 'NOW' }), USER)).rejects.toThrow(STOPPED);
    expect(send).not.toHaveBeenCalled();
    await expect(svc.create(input(), USER)).resolves.toMatchObject({ status: 'SCHEDULED' });
  });

  it('checks an edit at its new time without comparing the post with itself', async () => {
    const made = await svc.create(input(), USER);
    await expect(svc.update(made.id, input({ text: 'Walkies again' }), USER)).resolves.toMatchObject({ text: 'Walkies again' });
    await savePublishGuardLimits({ min_interval_minutes: 60 }, USER);
    const other = await svc.create(input({ media: [PHOTO], scheduled_at: inHours(10).toISOString() }), USER);
    await expect(svc.update(other.id, input({ media: [PHOTO], scheduled_at: inHours(2.5).toISOString() }), USER)).rejects.toThrow(/keep 60 minutes between two posts\.$/);
  });

  it('checks the pod an edit keeps when it leaves the pod link out', async () => {
    const { insertedId } = await PodModel.collection.insertOne({ pod_date_time: inHours(48), is_active: true } as never);
    const made = await svc.create(input({ pod_id: String(insertedId) }), USER);
    await PodModel.collection.updateOne({ _id: insertedId }, { $set: { is_hidden: true } });
    await expect(svc.update(made.id, input(), USER)).rejects.toThrow('The pod this post promotes is not live: it is cancelled, finished, hidden or not published.');
    // An edit that takes the pod link off is no longer held to the pod.
    await expect(svc.update(made.id, input({ pod_id: '' }), USER)).resolves.toMatchObject({ pod_id: '' });
  });
});

describe('the idempotency key', () => {
  it('answers the post the first call made when the same person sends the same key again', async () => {
    const first = await svc.create(input({ idempotency_key: 'mcp:run-42:post-1' }), USER);
    const again = await svc.create(input({ idempotency_key: 'mcp:run-42:post-1', text: 'Changed my mind' }), USER);
    expect(again).toMatchObject({ id: first.id, text: 'Walkies' });
    expect(await SocialScheduledPostModel.countDocuments()).toBe(1);
  });

  it('makes a new post for another person sending the same key, and for no key at all', async () => {
    await svc.create(input({ idempotency_key: 'shared-key-1' }), USER);
    await svc.create(input({ idempotency_key: 'shared-key-1', media: [PHOTO] }), new Types.ObjectId().toHexString());
    await svc.create(input({ mode: 'DRAFT' }), USER);
    await svc.create(input({ mode: 'DRAFT', idempotency_key: '  ' }), USER);
    expect(await SocialScheduledPostModel.countDocuments()).toBe(4);
    expect(await SocialScheduledPostModel.countDocuments({ idempotency_key: { $exists: true } })).toBe(2);
  });

  it.each(['short', 'has spaces in it', 'x'.repeat(101), 'emoji-🐶-key'])('refuses the key %p', async (idempotency_key) => {
    await expect(svc.create(input({ idempotency_key }), USER)).rejects.toThrow('The idempotency key must be 8 to 100 letters, digits, dots, colons, dashes or underscores.');
  });

  it('answers the post a call running at the same moment made, instead of a second', async () => {
    await SocialScheduledPostModel.init();
    const first = await svc.create(input({ mode: 'DRAFT', idempotency_key: 'race-key-1' }), USER);
    // Both calls looked before either saved: this one finds nothing, then loses the race to save.
    const look = jest.spyOn(SocialScheduledPostModel, 'findOne').mockReturnValueOnce({ lean: async () => null } as never);
    const raced = await svc.create(input({ mode: 'DRAFT', idempotency_key: 'race-key-1' }), USER);
    look.mockRestore();
    expect(raced.id).toBe(first.id);
    expect(await SocialScheduledPostModel.countDocuments()).toBe(1);
  });

  it('passes on any other failure to save', async () => {
    const save = jest.spyOn(SocialScheduledPostModel, 'create').mockRejectedValueOnce(new Error('disk full') as never);
    await expect(svc.create(input({ mode: 'DRAFT', idempotency_key: 'fail-key-1' }), USER)).rejects.toThrow('disk full');
    save.mockRestore();
  });
});

describe('the dry run', () => {
  it('says a post may go, and saves nothing', async () => {
    expect(await svc.preview(input(), USER)).toEqual({ ok: true, problems: [] });
    expect(await SocialScheduledPostModel.countDocuments()).toBe(0);
  });

  it("lists each of the guard's problems, and any other refusal as one", async () => {
    const first = await svc.create(input({ text: 'Join our Sunday dog walk at Cubbon Park with fresh coffee after' }), USER);
    const at = new Date(first.scheduled_at ?? '');
    const text = 'Join our Sunday dog walk at Cubbon Park with fresh coffee after';
    expect(await svc.preview(input({ text }), USER)).toEqual({
      ok: false,
      problems: [sameMedia(at), `Duncit Pune already gets almost the same text on ${at.toISOString().slice(0, 16).replace('T', ' ')} UTC.`],
    });
    expect(await svc.preview(input({ account_ids: [] }), USER)).toEqual({ ok: false, problems: ['Pick at least one account to post to.'] });
  });

  it('does not compare the post being changed with itself', async () => {
    const made = await svc.create(input(), USER);
    expect(await svc.preview(input(), USER, made.id)).toEqual({ ok: true, problems: [] });
    expect((await svc.preview(input(), USER, null)).ok).toBe(false);
  });

  it('passes on a failure that is not a refusal', async () => {
    const find = jest.spyOn(SocialAccountModel, 'find').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    await expect(svc.preview(input(), USER)).rejects.toThrow('db down');
    find.mockRestore();
  });
});

describe('sharing now and retrying while publishing is stopped', () => {
  it('refuses both, and leaves the post as it was', async () => {
    const waiting = await svc.create(input(), USER);
    const failed = await SocialScheduledPostModel.create({ text: 'x', status: 'FAILED', targets: [{ account_id: account, platform: 'INSTAGRAM', status: 'FAILED' }] });
    await setPublishingStopped(true, 'Brand review', USER);
    await expect(svc.shareNow(waiting.id, USER)).rejects.toThrow(STOPPED);
    await expect(svc.retry(String(failed._id), USER)).rejects.toThrow(STOPPED);
    expect((await SocialScheduledPostModel.findById(failed._id).lean())?.status).toBe('FAILED');
    expect(send).not.toHaveBeenCalled();
  });
});

describe("the calendar's move", () => {
  it('refuses to move a waiting post into a clash, and moves a draft freely', async () => {
    await savePublishGuardLimits({ min_interval_minutes: 30 }, USER);
    await svc.create(input(), USER);
    const other = await svc.create(input({ media: [PHOTO], scheduled_at: inHours(6).toISOString() }), USER);
    const draft = await svc.create(input({ mode: 'DRAFT' }), USER);
    const manager = { id: USER, publisher: true };
    const result = await socialCalendarBulk.reschedule([other.id, draft.id], { scheduled_at: inHours(2.1).toISOString() }, manager);
    expect(result).toMatchObject({ done: 1, failed: 1 });
    expect(result.results[0]).toMatchObject({ id: other.id, ok: false, message: expect.stringMatching(/keep 30 minutes between two posts\.$/) });
    expect(await socialCalendarBulk.reschedule([other.id], { shift_minutes: 60 }, manager)).toMatchObject({ done: 1, failed: 0 });
  });
});

describe("the publisher's emergency stop", () => {
  it('sends nothing while stopped; the due post waits in the queue', async () => {
    const due = await SocialScheduledPostModel.create({ text: 'Due', status: 'SCHEDULED', scheduled_at: new Date(Date.now() - 60_000), targets: [{ account_id: account, platform: 'INSTAGRAM', status: 'PENDING' }] });
    await setPublishingStopped(true, 'Brand review', USER);
    await actualPublisher.publishDue();
    await actualPublisher.publishNow(String(due._id), USER);
    expect((await SocialScheduledPostModel.findById(due._id).lean())?.status).toBe('SCHEDULED');
    expect(await MarketingRunModel.countDocuments()).toBe(0);
  });

  it('refuses a retry from the run log while stopped', async () => {
    const failed = await SocialScheduledPostModel.create({ text: 'x', status: 'FAILED', targets: [{ account_id: account, platform: 'INSTAGRAM', status: 'FAILED' }] });
    const run = await MarketingRunModel.create({ workflow: 'SOCIAL_PUBLISH', name: 'Publish', status: 'FAILED', links: { post_id: String(failed._id) } });
    await setPublishingStopped(true, 'Brand review', USER);
    await marketingRunService.retry(String(run._id));
    await settle();
    expect(await marketingRunService.get(String(run._id))).toMatchObject({ status: 'FAILED', error: 'Publishing is stopped. Turn it back on in Social Accounts › Guard first.' });
    expect((await SocialScheduledPostModel.findById(failed._id).lean())?.status).toBe('FAILED');
  });
});

describe('the resolvers', () => {
  const person = () => UserModel.create({ auth: { email: `guard.${new Types.ObjectId().toHexString()}@duncit.com` }, profile: { first_name: 'Asha', last_name: 'K' } });
  const as = (id: string, role: string) => makeContext({ id, roles: [role] });

  it('let an editor read the guard and dry-run a post, and refuse anyone else', async () => {
    const editor = as(USER, 'MARKETING_EDITOR');
    expect(await Q.socialPublishGuard({}, {}, editor)).toMatchObject({ stopped: false, stopped_by_name: '', stopped_at: null, daily_limit: 25, updated_by_name: '', updated_at: null });
    expect(await Q.socialPublishCheck({}, { input: input() }, editor)).toEqual({ ok: true, problems: [] });
    const outsider = as(USER, 'SUPPORT_AGENT');
    await expect(Q.socialPublishGuard({}, {}, outsider)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(Q.socialPublishCheck({}, { input: input() }, outsider)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });

  it('let only a manager change the limits, and name who did', async () => {
    const boss = String((await person())._id);
    await expect(M.saveSocialPublishGuard({}, { input: { daily_limit: 4 } }, as(boss, 'MARKETING_EDITOR'))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    const saved = await M.saveSocialPublishGuard({}, { input: { daily_limit: 4 } }, as(boss, 'MARKETING_MANAGER'));
    expect(saved).toMatchObject({ daily_limit: 4, updated_by_name: 'Asha K' });
    expect(saved.updated_at).toEqual(expect.any(String));
  });

  it('let only a manager pull the emergency stop, logged, with who and when', async () => {
    const boss = String((await person())._id);
    const warn = jest.spyOn(logs.server, 'warn');
    await expect(M.setSocialPublishingStopped({}, { stopped: true, reason: 'Audit' }, as(boss, 'MARKETING_EDITOR'))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    const stopped = await M.setSocialPublishingStopped({}, { stopped: true, reason: 'Audit' }, as(boss, 'SUPER_ADMIN'));
    expect(stopped).toMatchObject({ stopped: true, stop_reason: 'Audit', stopped_by_name: 'Asha K', stopped_at: expect.any(String) });
    expect(warn).toHaveBeenCalledWith('social-publish-guard', 'setSocialPublishingStopped', { user_id: boss, stopped: true, msg: 'publishing stopped' });
    const started = await M.setSocialPublishingStopped({}, { stopped: false }, as(boss, 'CITY_ADMIN'));
    expect(started).toMatchObject({ stopped: false, stopped_by_name: '' });
    expect(warn).toHaveBeenLastCalledWith('social-publish-guard', 'setSocialPublishingStopped', { user_id: boss, stopped: false, msg: 'publishing started again' });
    warn.mockRestore();
  });
});
