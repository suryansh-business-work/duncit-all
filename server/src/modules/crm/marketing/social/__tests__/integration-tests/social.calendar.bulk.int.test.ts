/**
 * Several calendar posts at once, against a real database: delete from Duncit
 * or from the networks too, move in time, back to drafts, label. The networks'
 * own delete calls, the credentials and the token refresh are faked; the runs,
 * the approvals and the posts are real.
 */
jest.mock('@modules/crm/marketing/social/providers/post.delete', () => {
  const actual = jest.requireActual('@modules/crm/marketing/social/providers/post.delete');
  const deleters = Object.fromEntries(
    Object.entries(actual.POST_DELETERS as Record<string, { scope: string }>).map(([platform, { scope }]) => [platform, { scope, remove: jest.fn() }])
  );
  return {
    ...actual,
    POST_DELETERS: deleters,
    mayDelete: actual.mayDelete,
  };
});
// The field table stays real: the env connection checks are built from it at import time.
jest.mock('@modules/crm/marketing/social/social.credentials', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.credentials'),
  socialCredentials: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/social.sync', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.sync'),
  freshHandle: jest.fn(),
}));

import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { MarketingRunModel } from '../../../runs/marketingRun.model';
import { SocialApiError } from '../../providers/http';
import { POST_DELETERS } from '../../providers/post.delete';
import { socialCalendarBulk as bulk, MAX_BULK, type BulkActor } from '../../social.calendar.bulk';
import { socialCredentials } from '../../social.credentials';
import { SocialAccountModel, SocialPostModel } from '../../social.model';
import { SocialScheduledPostModel } from '../../social.publish.model';
import { socialPublishService } from '../../social.publish.service';
import { SocialPostQualityModel } from '../../social.quality.model';
import { freshHandle } from '../../social.sync';
import type { SocialPlatform } from '../../social.types';

const gone = new Types.ObjectId().toHexString();
const manager: BulkActor = { id: new Types.ObjectId().toHexString(), publisher: true };
const editor: BulkActor = { id: new Types.ObjectId().toHexString(), publisher: false };
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const ahead = (ms = DAY) => new Date(Date.now() + ms);

const removerOf = (platform: SocialPlatform) => POST_DELETERS[platform].remove as jest.Mock;

const account = (platform: SocialPlatform, over: Record<string, unknown> = {}) =>
  SocialAccountModel.create({ provider: platform, platform, external_id: `${platform}-${new Types.ObjectId().toHexString()}`, name: `Duncit ${platform}`, ...over });

const post = (over: Record<string, unknown> = {}) => SocialScheduledPostModel.create({ text: 'Pets of Pune', status: 'DRAFT', ...over });

const out = (accountId: unknown, platform: SocialPlatform, external_id: string) => ({
  account_id: String(accountId),
  platform,
  status: 'PUBLISHED',
  external_id,
});

const planned = (doc: { _id: unknown }) => ({ kind: 'PLANNED' as const, id: String(doc._id) });
const published = (doc: { _id: unknown }) => ({ kind: 'PUBLISHED' as const, id: String(doc._id) });

const syncedCopy = (accountId: unknown, platform: SocialPlatform, external_id: string) =>
  SocialPostModel.create({ account_id: String(accountId), platform, external_id, text: 'Read back', published_at: new Date() });

beforeEach(() => {
  for (const { remove } of Object.values(POST_DELETERS)) (remove as jest.Mock).mockReset().mockResolvedValue(undefined);
  (socialCredentials as jest.Mock).mockReset().mockResolvedValue({ version: 'v23.0' });
  (freshHandle as jest.Mock).mockReset().mockImplementation((doc: { external_id: string }) => Promise.resolve({ external_id: doc.external_id, access_token: 'tok' }));
});

describe('delete from Duncit', () => {
  it('removes drafts, scheduled and sent posts, and asks no network anything', async () => {
    const ig = await account('INSTAGRAM');
    const [draft, scheduled, sent] = await Promise.all([
      post(),
      post({ status: 'SCHEDULED', scheduled_at: ahead() }),
      post({ status: 'PUBLISHED', targets: [out(ig._id, 'INSTAGRAM', 'ig-1')] }),
    ]);
    await SocialPostQualityModel.create({ kind: 'PLANNED', post_id: String(draft._id), score: 80, judged_hash: 'h', checked_at: new Date() });

    const result = await bulk.remove([planned(draft), planned(scheduled), planned(sent)], false, editor);
    expect(result).toMatchObject({ done: 3, failed: 0 });
    expect(await SocialScheduledPostModel.countDocuments()).toBe(0);
    expect(await SocialPostQualityModel.countDocuments()).toBe(0);
    expect(removerOf('INSTAGRAM')).not.toHaveBeenCalled();
    expect(await MarketingRunModel.countDocuments()).toBe(0);
  });

  it('closes the approval a waiting post was under', async () => {
    const li = await account('LINKEDIN');
    const waiting = await socialPublishService.create(
      { text: 'Pets of Pune', account_ids: [String(li._id)], mode: 'SCHEDULE', scheduled_at: ahead().toISOString(), needs_approval: true },
      manager.id
    );
    const result = await bulk.remove([{ kind: 'PLANNED', id: waiting.id }], false, manager);
    expect(result.done).toBe(1);
    expect((await MarketingRunModel.findById(waiting.approval_run_id).lean())?.status).toBe('CANCELLED');
  });

  it('leaves a post going out, one that is gone and one on a network only, each with its reason, and deletes the rest', async () => {
    const x = await account('X');
    const going = await post({ status: 'PUBLISHING' });
    const draft = await post();
    const copy = await syncedCopy(x._id, 'X', '1700');
    const result = await bulk.remove(
      [planned(going), { kind: 'PLANNED', id: gone }, { kind: 'PLANNED', id: 'not-an-id' }, published(copy), planned(draft)],
      false,
      manager
    );
    expect(result).toMatchObject({ done: 1, failed: 4 });
    expect(result.results.map((item) => item.message)).toEqual([
      'This post is going out right now. Wait for it to finish.',
      'This post is no longer there.',
      'This post is no longer there.',
      'This post lives on its network only. Choose to delete it from the networks too.',
      null,
    ]);
    expect(await SocialScheduledPostModel.exists({ _id: going._id })).not.toBeNull();
    expect(await SocialPostModel.countDocuments()).toBe(1);
  });

  it('takes each post once, at least one and at most a hundred', async () => {
    const draft = await post();
    expect((await bulk.remove([planned(draft), planned(draft)], false, manager)).results).toHaveLength(1);
    await expect(bulk.remove([], false, manager)).rejects.toThrow('Pick at least one post.');
    const many = Array.from({ length: MAX_BULK + 1 }, () => ({ kind: 'PLANNED' as const, id: new Types.ObjectId().toHexString() }));
    await expect(bulk.remove(many, false, manager)).rejects.toThrow('Pick at most 100 posts at a time.');
  });

  it('does not stop at a post that breaks, and logs it', async () => {
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const broken = jest.spyOn(socialPublishService, 'remove').mockRejectedValueOnce(new Error('database away'));
    const [first, second] = [await post(), await post()];
    const result = await bulk.remove([planned(first), planned(second)], false, manager);
    expect(result).toMatchObject({ done: 1, failed: 1 });
    expect(result.results[0].message).toBe('Something went wrong with this post. Try it again.');
    expect(error).toHaveBeenCalledWith('social-calendar', 'bulk', expect.objectContaining({ post_id: String(first._id) }));
    broken.mockRestore();
    error.mockRestore();
  });
});

describe('delete from the networks too', () => {
  it('takes a sent post down everywhere it is out, then removes it and the copies read back, on one run', async () => {
    await UserModel.collection.insertOne({ _id: new Types.ObjectId(manager.id), first_name: 'Ravi', email: 'ravi@duncit.test' } as never);
    const [ig, x] = await Promise.all([account('INSTAGRAM'), account('X')]);
    const sent = await post({ status: 'PUBLISHED', targets: [out(ig._id, 'INSTAGRAM', 'ig-1'), out(x._id, 'X', '1700')] });
    await syncedCopy(ig._id, 'INSTAGRAM', 'ig-1');
    const other = await syncedCopy(ig._id, 'INSTAGRAM', 'ig-2');

    expect(await bulk.remove([planned(sent)], true, manager)).toMatchObject({ done: 1, failed: 0 });
    expect(removerOf('INSTAGRAM')).toHaveBeenCalledWith(expect.objectContaining({ access_token: 'tok' }), 'ig-1', { version: 'v23.0' });
    expect(removerOf('X')).toHaveBeenCalledTimes(1);
    expect(await SocialScheduledPostModel.countDocuments()).toBe(0);
    expect((await SocialPostModel.find().lean()).map((doc) => String(doc._id))).toEqual([String(other._id)]);

    const run = await MarketingRunModel.findOne().lean();
    expect(run).toMatchObject({ workflow: 'OTHER', name: 'Delete "Pets of Pune" from its networks', status: 'COMPLETED' });
    expect(run?.actor?.id).toBe(manager.id);
    expect(run?.steps.map((step) => [step.key, step.status, step.output_summary])).toEqual([
      ['instagram:ig-1', 'OK', 'deleted'],
      ['x:1700', 'OK', 'deleted'],
    ]);
  });

  it('keeps a post a network refuses to delete, with only the networks it is still on', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    const [ig, x] = await Promise.all([account('INSTAGRAM'), account('X')]);
    removerOf('INSTAGRAM').mockRejectedValue(new SocialApiError('Instagram', 403, 'not allowed', false));
    const sent = await post({ status: 'PUBLISHED', targets: [out(ig._id, 'INSTAGRAM', 'ig-1'), out(x._id, 'X', '1700')] });
    const result = await bulk.remove([planned(sent)], true, manager);
    expect(result).toMatchObject({ done: 0, failed: 1 });
    expect(result.results[0].message).toBe('INSTAGRAM: Instagram: not allowed');
    const kept = await SocialScheduledPostModel.findById(sent._id).lean();
    expect(kept?.targets.map((target) => target.platform)).toEqual(['INSTAGRAM']);
    expect((await MarketingRunModel.findOne().lean())?.steps.map((step) => step.status)).toEqual(['FAILED', 'OK']);
    warn.mockRestore();
  });

  it('counts a post its network no longer has as deleted', async () => {
    const x = await account('X');
    removerOf('X').mockRejectedValue(new SocialApiError('X', 404, 'not found', false));
    const copy = await syncedCopy(x._id, 'X', '1700');
    expect((await bulk.remove([published(copy)], true, manager)).done).toBe(1);
    expect(await SocialPostModel.countDocuments()).toBe(0);
    expect((await MarketingRunModel.findOne().lean())?.steps[0].output_summary).toBe('was already gone');
  });

  it('marks an account whose token is dead as needing to be reconnected', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    const x = await account('X');
    removerOf('X').mockRejectedValue(new SocialApiError('X', 401, 'token is dead', true));
    const copy = await syncedCopy(x._id, 'X', '1700');
    expect((await bulk.remove([published(copy)], true, manager)).results[0].message).toBe('X: X: token is dead');
    expect(await SocialAccountModel.findById(x._id).lean()).toMatchObject({ status: 'EXPIRED', last_error: 'X: token is dead' });
    warn.mockRestore();
  });

  it('says what stops a network before asking it: no account, an expired one, no permission, no app', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    const [expired, unpermitted, noApp] = await Promise.all([
      account('X', { status: 'EXPIRED' }),
      account('THREADS', { scopes: ['threads_basic'] }),
      account('FACEBOOK', { scopes: ['pages_manage_posts'] }),
    ]);
    (socialCredentials as jest.Mock).mockResolvedValue(null);
    const copies = [
      await syncedCopy(gone, 'LINKEDIN', 'urn:1'),
      await syncedCopy(expired._id, 'X', '2'),
      await syncedCopy(unpermitted._id, 'THREADS', '3'),
      await syncedCopy(noApp._id, 'FACEBOOK', '4'),
    ];
    const result = await bulk.remove(copies.map(published), true, manager);
    expect(result.results.map((item) => item.message)).toEqual([
      'LINKEDIN: The account is no longer connected. Delete the post on the network itself.',
      'X: Reconnect the account first.',
      'THREADS: The connection may not delete posts (threads_delete). Delete the post on the network itself.',
      'FACEBOOK: This network’s app is not set up yet. Add it under Marketing › Settings › Integrations.',
    ]);
    for (const { remove } of Object.values(POST_DELETERS)) expect(remove).not.toHaveBeenCalled();
    expect(await SocialPostModel.countDocuments()).toBe(4);
    expect((await MarketingRunModel.findOne().lean())?.name).toBe('Delete 4 posts from their networks');
    warn.mockRestore();
  });

  it('deletes a draft too, and answers for posts that are gone', async () => {
    const draft = await post();
    const result = await bulk.remove([planned(draft), { kind: 'PUBLISHED', id: gone }, { kind: 'PUBLISHED', id: 'nope' }], true, manager);
    expect(result.results.map((item) => item.ok)).toEqual([true, false, false]);
    expect((await bulk.remove([{ kind: 'PUBLISHED', id: 'nope' }], true, manager)).failed).toBe(1);
    expect((await MarketingRunModel.find().sort({ _id: 1 }).lean()).at(-1)?.name).toBe('Delete a post from its networks');
    // A post of media alone has no words to be named by.
    expect((await bulk.remove([{ kind: 'PLANNED', id: gone }], true, manager)).failed).toBe(1);
    expect((await MarketingRunModel.find().sort({ _id: 1 }).lean()).at(-1)?.name).toBe('Delete "Media post" from its networks');
  });

  it('is a manager’s to do', async () => {
    const draft = await post();
    await expect(bulk.remove([planned(draft)], true, editor)).rejects.toThrow('Only a manager can delete a post from its networks.');
    expect(await SocialScheduledPostModel.countDocuments()).toBe(1);
  });
});

describe('move in time', () => {
  it('moves every post to one time', async () => {
    const at = ahead(3 * DAY);
    const [draft, scheduled] = [await post(), await post({ status: 'SCHEDULED', scheduled_at: ahead() })];
    const result = await bulk.reschedule([String(draft._id), String(scheduled._id)], { scheduled_at: at.toISOString() }, manager);
    expect(result).toMatchObject({ done: 2, failed: 0 });
    const times = (await SocialScheduledPostModel.find().lean()).map((doc) => doc.scheduled_at?.getTime());
    expect(times).toEqual([at.getTime(), at.getTime()]);
    expect((await SocialScheduledPostModel.findById(draft._id).lean())?.status).toBe('DRAFT');
  });

  it('moves each by as much, forward and back', async () => {
    const at = ahead(5 * DAY);
    const scheduled = await post({ status: 'SCHEDULED', scheduled_at: at });
    await bulk.reschedule([String(scheduled._id)], { shift_minutes: 90 }, manager);
    await bulk.reschedule([String(scheduled._id)], { shift_minutes: -30 }, manager);
    expect((await SocialScheduledPostModel.findById(scheduled._id).lean())?.scheduled_at?.getTime()).toBe(at.getTime() + 60 * MINUTE);
  });

  it('keeps a post waiting for its approval waiting, at the new time', async () => {
    const li = await account('LINKEDIN');
    const waiting = await socialPublishService.create(
      { text: 'Hi', account_ids: [String(li._id)], mode: 'SCHEDULE', scheduled_at: ahead().toISOString(), needs_approval: true },
      editor.id
    );
    const at = ahead(4 * DAY).toISOString();
    expect((await bulk.reschedule([waiting.id], { scheduled_at: at }, editor)).done).toBe(1);
    const moved = await socialPublishService.get(waiting.id);
    expect(moved).toMatchObject({ status: 'PENDING_APPROVAL', scheduled_at: at, approval_run_id: waiting.approval_run_id });
  });

  it('refuses what cannot move: gone out, no date, the past, an unreadable time, and a cleared post for an editor', async () => {
    const [sent, undated, soon] = [await post({ status: 'PUBLISHED' }), await post(), await post({ status: 'SCHEDULED', scheduled_at: ahead() })];
    const messages = async (input: Parameters<typeof bulk.reschedule>[1], actor = manager) =>
      (await bulk.reschedule([String(sent._id), String(undated._id), String(soon._id)], input, actor)).results.map((item) => item.message);
    expect(await messages({ shift_minutes: -2 * 24 * 60 })).toEqual([
      'Only a draft, a scheduled post or one waiting for approval can be moved.',
      'This draft has no date to move. Give it a date first.',
      'Pick a time in the future for this post.',
    ]);
    expect((await messages({ scheduled_at: 'soon-ish' }))[1]).toBe('That date and time could not be read.');
    expect((await messages({ shift_minutes: 10 }, editor))[2]).toBe('Only a manager can move a post that is already cleared to go out.');
    await expect(bulk.reschedule([String(soon._id)], { shift_minutes: 0 }, manager)).rejects.toThrow('Pick a new time, or how far to move the posts.');
  });

  it('leaves a post the publisher has claimed meanwhile to it', async () => {
    const scheduled = await post({ status: 'SCHEDULED', scheduled_at: ahead() });
    const claimed = jest.spyOn(SocialScheduledPostModel, 'updateOne').mockResolvedValueOnce({ matchedCount: 0 } as never);
    const result = await bulk.reschedule([String(scheduled._id)], { shift_minutes: 10 }, manager);
    expect(result.results[0].message).toBe('This post changed while it was being moved. Look at it and try again.');
    claimed.mockRestore();
  });
});

describe('back to drafts', () => {
  it('takes waiting posts back with no date, and says which were not waiting', async () => {
    const [scheduled, draft] = [await post({ status: 'SCHEDULED', scheduled_at: ahead() }), await post()];
    const result = await bulk.toDrafts([String(scheduled._id), String(draft._id), gone], editor);
    expect(result.results.map((item) => item.message)).toEqual([null, 'This post is not waiting to go out.', 'Post not found']);
    expect(await SocialScheduledPostModel.findById(scheduled._id).lean()).toMatchObject({ status: 'DRAFT', scheduled_at: null });
  });
});

describe('labels', () => {
  it('adds and takes off, whatever their capitals, and keeps the rest', async () => {
    const [first, second] = [await post({ labels: ['Event', 'Tips'] }), await post()];
    expect((await bulk.label([String(first._id), String(second._id)], ['Promotion', 'event'], ['TIPS'], editor)).done).toBe(2);
    expect((await SocialScheduledPostModel.findById(first._id).lean())?.labels).toEqual(['Event', 'Promotion']);
    expect((await SocialScheduledPostModel.findById(second._id).lean())?.labels).toEqual(['Promotion', 'event']);
  });

  it('labels a post stored before labels', async () => {
    const old = await post();
    await SocialScheduledPostModel.collection.updateOne({ _id: old._id }, { $unset: { labels: '' } });
    expect((await bulk.label([String(old._id)], ['Event'], [], editor)).done).toBe(1);
  });

  it('refuses a post with too many, one that is gone, and a change of nothing', async () => {
    const full = await post({ labels: Array.from({ length: 10 }, (_, i) => `Label ${i}`) });
    const result = await bulk.label([String(full._id), gone], ['One more'], [], editor);
    expect(result.results.map((item) => item.message)).toEqual(['Put at most 10 labels on one post.', 'This post is no longer there.']);
    await expect(bulk.label([String(full._id)], [], ['  '], editor)).rejects.toThrow('Pick a label to add or to take off.');
  });
});
