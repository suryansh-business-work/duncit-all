/**
 * The push leg on the queue: a platform notice returns as soon as its pushes are
 * queued, a broadcast somebody sent still answers with its counts, and the
 * worker adds what happened to the notification.
 */
const enqueue = jest.fn();
const startWorker = jest.fn();
const pushToBrowsers = jest.fn();
const pushToPhones = jest.fn();

jest.mock('@config/queue', () => ({
  enqueue: (...args: unknown[]) => enqueue(...args),
  startWorker: (...args: unknown[]) => startWorker(...args),
}));
jest.mock('../../notification.push', () => ({
  ...jest.requireActual('../../notification.push'),
  ensureVapid: jest.fn().mockResolvedValue(undefined),
  pushToBrowsers: (...args: unknown[]) => pushToBrowsers(...args),
  pushToPhones: (...args: unknown[]) => pushToPhones(...args),
}));

import { Types } from 'mongoose';
import { NotificationModel, UserNotificationModel } from '../../notification.model';
import { notificationService } from '../../notification.service';
import { deliverQueuedPush, queuePush, startPushWorker } from '../../notification.push.queue';

const person = String(new Types.ObjectId());
const notice = (over: Record<string, unknown> = {}) => ({
  title: 'Attendance marked',
  body: 'Your attendance is marked.',
  scope: 'USER',
  target_user_ids: [person],
  ...over,
});
const took = (accepted: boolean) => ({ user_id: person, device: 'WEB' as const, accepted });

beforeEach(() => {
  jest.clearAllMocks();
  enqueue.mockResolvedValue(true);
  pushToBrowsers.mockResolvedValue([took(true)]);
  pushToPhones.mockResolvedValue([took(false)]);
});

it('writes the inbox row, queues the pushes and waits for no push service', async () => {
  const created = await notificationService.create(notice());

  expect(await UserNotificationModel.countDocuments({ notification_id: created.id })).toBe(1);
  expect(enqueue).toHaveBeenCalledWith('push', [
    { name: 'notification', data: { notificationId: created.id, userIds: [person] }, opts: { attempts: 1 } },
  ]);
  expect(pushToBrowsers).not.toHaveBeenCalled();
  expect(created.delivered_count).toBe(0);
});

it('pushes a broadcast somebody sent at once, so it can answer with the counts', async () => {
  const sent = await notificationService.create(notice(), String(new Types.ObjectId()));
  expect(enqueue).not.toHaveBeenCalled();
  expect(sent).toMatchObject({ delivered_count: 1, failed_count: 1 });
});

it('pushes here when the queue refuses', async () => {
  enqueue.mockResolvedValue(false);
  await expect(notificationService.create(notice())).resolves.toMatchObject({ delivered_count: 1, failed_count: 1 });
});

it('neither queues nor pushes a silent notice', async () => {
  await notificationService.create(notice({ silent: true }));
  expect(enqueue).not.toHaveBeenCalled();
  expect(pushToBrowsers).not.toHaveBeenCalled();
});

it('splits a large audience into jobs of five hundred people', async () => {
  await queuePush('n1', Array.from({ length: 1_200 }, (_, index) => `u${index}`));
  const jobs = enqueue.mock.calls[0][1] as { data: { userIds: string[] } }[];
  expect(jobs.map((job) => job.data.userIds.length)).toEqual([500, 500, 200]);
});

it('adds each job’s outcome to the counts already there', async () => {
  const created = await notificationService.create(notice());
  await deliverQueuedPush({ notificationId: created.id, userIds: [person] });
  await deliverQueuedPush({ notificationId: created.id, userIds: [person] });

  const stored = await NotificationModel.findById(created.id).lean();
  expect(stored).toMatchObject({ delivered_count: 2, failed_count: 2 });
});

it('pushes nothing for a notification withdrawn while it waited', async () => {
  await deliverQueuedPush({ notificationId: String(new Types.ObjectId()), userIds: [person] });
  expect(pushToBrowsers).not.toHaveBeenCalled();
});

it('consumes the queue without ever repeating a half-sent job', async () => {
  const created = await notificationService.create(notice());
  startPushWorker();
  const [queue, processor, options] = startWorker.mock.calls[0];
  await processor({ data: { notificationId: created.id, userIds: [person] } });

  expect(queue).toBe('push');
  expect(options).toEqual({ globalConcurrency: 4, maxStalledCount: 0 });
  expect(pushToPhones).toHaveBeenCalledTimes(1);
});
