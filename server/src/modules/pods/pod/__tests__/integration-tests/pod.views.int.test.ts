/**
 * Who opened a pod, against a real Mongo: one row per viewer counting their
 * views, one anonymous row for every view made without signing in, the hit
 * counter and the viewer rows moving together, and the list the consoles read
 * — totals, names, the views nobody is known for, and paging.
 */
import { Types } from 'mongoose';

jest.mock('@observability/log', () => ({
  logs: { server: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } },
}));

import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { PodModel } from '../../pod.model';
import { podEngagementMethods } from '../../pod.engagement';
import { listPodViewers, PodViewModel, recordPodView, recordPodViewSafely } from '../../pod.views';

const oid = () => new Types.ObjectId();
const logError = logs.server.error as jest.Mock;

beforeAll(async () => {
  await PodViewModel.createIndexes();
});

async function seedPod(hits = 0) {
  const _id = oid();
  await PodModel.collection.insertOne({ _id, pod_id: 'POD-1', pod_title: 'Sunday Social Meetup', pod_hits: hits, deleted_at: null });
  return String(_id);
}

async function seedUser(first: string, last: string, username?: string) {
  const _id = oid();
  await UserModel.collection.insertOne({ _id, profile: { first_name: first, last_name: last, username, profile_photo: 'https://cdn.example.com/a.jpg' } });
  return String(_id);
}

describe('recordPodView', () => {
  it('keeps one row per viewer, counting their views and when they first and last looked', async () => {
    const pod = await seedPod();
    const viewer = await seedUser('Asha', 'Rao');
    await recordPodView(pod, viewer, new Date('2026-12-01T10:00:00Z'));
    await recordPodView(pod, viewer, new Date('2026-12-02T10:00:00Z'));
    const rows = await PodViewModel.find({ pod_id: pod }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ views: 2, first_viewed_at: new Date('2026-12-01T10:00:00Z'), last_viewed_at: new Date('2026-12-02T10:00:00Z') });
  });

  it('puts every view without a valid signed-in viewer on the one anonymous row', async () => {
    const pod = await seedPod();
    await recordPodView(pod, null);
    await recordPodView(pod, 'not-an-id');
    const rows = await PodViewModel.find({ pod_id: pod }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ user_id: null, views: 2 });
  });

  it('retries once when a simultaneous first view wins the insert', async () => {
    const pod = await seedPod();
    const real = PodViewModel.updateOne.bind(PodViewModel);
    const spy = jest.spyOn(PodViewModel, 'updateOne').mockRejectedValueOnce(Object.assign(new Error('dup'), { code: 11000 }));
    spy.mockImplementation(real as any);
    await recordPodView(pod, null);
    expect(spy).toHaveBeenCalledTimes(2);
    expect((await PodViewModel.findOne({ pod_id: pod }).lean())?.views).toBe(1);
    spy.mockRestore();
  });

  it('passes any other write failure up, and the safe form logs it instead', async () => {
    const pod = await seedPod();
    const spy = jest.spyOn(PodViewModel, 'updateOne').mockRejectedValue(new Error('disk full'));
    await expect(recordPodView(pod, null)).rejects.toThrow('disk full');
    await expect(recordPodViewSafely(pod, null)).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalledWith('pod', 'recordPodView', expect.objectContaining({ podId: pod }));
    spy.mockRestore();
  });
});

describe('incrementHits', () => {
  it('counts the hit and the viewer together', async () => {
    const pod = await seedPod(4);
    const viewer = await seedUser('Asha', 'Rao');
    await podEngagementMethods.incrementHits(pod, viewer);
    await podEngagementMethods.incrementHits(pod);
    expect((await PodModel.findById(pod).lean())?.pod_hits).toBe(6);
    const page = await listPodViewers(pod);
    expect(page).toMatchObject({ total_views: 6, signed_in_views: 1, anonymous_views: 1, untracked_views: 4, viewers: 1, total_rows: 2 });
  });

  it('records nobody for a pod that does not exist', async () => {
    expect(await podEngagementMethods.incrementHits(String(oid()), null)).toBeNull();
    expect(await PodViewModel.countDocuments()).toBe(0);
  });
});

describe('listPodViewers', () => {
  it('lists viewers newest first with their names, and the anonymous row marked as such', async () => {
    const pod = await seedPod(5);
    const asha = await seedUser('Asha', 'Rao', 'asha');
    const nobody = String(oid()); // an account that no longer exists
    await recordPodView(pod, asha, new Date('2026-12-01T00:00:00Z'));
    await recordPodView(pod, null, new Date('2026-12-03T00:00:00Z'));
    await recordPodView(pod, nobody, new Date('2026-12-02T00:00:00Z'));
    const page = await listPodViewers(pod);
    expect(page.rows.map((row) => [row.anonymous, row.name])).toEqual([
      [true, null],
      [false, null],
      [false, 'Asha Rao'],
    ]);
    expect(page.rows[2]).toMatchObject({ user_id: asha, username: 'asha', photo: 'https://cdn.example.com/a.jpg', views: 1 });
    expect(page).toMatchObject({ total_views: 5, viewers: 2, anonymous_views: 1, untracked_views: 2, page: 1, page_size: 25 });
  });

  it('pages, clamping the page size to 100 and bad values to the defaults', async () => {
    const pod = await seedPod(3);
    for (const day of [1, 2, 3]) await recordPodView(pod, await seedUser(`U${day}`, 'X'), new Date(`2026-12-0${day}T00:00:00Z`));
    const second = await listPodViewers(pod, 2, 2);
    expect(second.rows.map((row) => row.name)).toEqual(['U1 X']);
    expect(second).toMatchObject({ page: 2, page_size: 2, total_rows: 3 });
    expect(await listPodViewers(pod, 0, 500)).toMatchObject({ page: 1, page_size: 100 });
    expect(await listPodViewers(pod, Number.NaN, -3)).toMatchObject({ page: 1, page_size: 25 });
  });

  it('reads a pod with no stored counter as no views', async () => {
    const _id = oid();
    await PodModel.collection.insertOne({ _id, pod_id: 'POD-0', pod_title: 'Never opened', deleted_at: null });
    expect(await listPodViewers(String(_id))).toMatchObject({ total_views: 0, untracked_views: 0, rows: [] });
  });

  it('never reports a negative untracked count when rows outnumber the counter', async () => {
    const pod = await seedPod(0);
    await recordPodView(pod, null);
    expect((await listPodViewers(pod)).untracked_views).toBe(0);
  });

  it('answers NOT_FOUND for a malformed or unknown pod', async () => {
    await expect(listPodViewers('nope')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(listPodViewers(String(oid()))).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});
