/**
 * The notify funnel on the queue: one message goes ahead of a fan-out, the job
 * carries only what the two legs read, and with no queue it is sent at once.
 */
const enqueue = jest.fn();
const startWorker = jest.fn();
const send = jest.fn();

jest.mock('@config/queue', () => ({
  enqueue: (...args: unknown[]) => enqueue(...args),
  startWorker: (...args: unknown[]) => startWorker(...args),
}));
jest.mock('@modules/platform/whatsapp/whatsapp.service', () => ({
  whatsappService: { send: (...args: unknown[]) => send(...args) },
}));

import { notifyEach, notifyLater, startNotifyWorker } from '@services/notify/notify.service';
import { currentEmailSource, withEmailSource } from '@modules/content/emailLog/emailLog.service';

const APP = { source: 'MWEB' as const, detail: 'https://duncit.com' };
const input = (over: Record<string, unknown> = {}) => ({
  event: 'HOST_POD_FULL',
  entityId: 'pod-1',
  params: ['Asha'],
  user: {
    _id: 'u1',
    auth: { email: null, password_hash: 'secret', phone: { number: '99', extension: '91' } },
    communication: { whatsapp: null },
  },
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  send.mockResolvedValue({ status: 'SENT', reason: '', message_id: 'm1' });
});

describe('queued', () => {
  beforeEach(() => enqueue.mockResolvedValue(true));

  it('queues one message with no priority, without the rest of the account, and sends nothing here', async () => {
    await withEmailSource(APP, () => notifyLater(input()));

    const [queue, jobs] = enqueue.mock.calls[0];
    expect(queue).toBe('notify');
    expect(jobs).toHaveLength(1);
    expect(jobs[0].opts).toBeUndefined();
    expect(jobs[0].data.emailSource).toEqual(APP);
    expect(jobs[0].data.user).toEqual({
      _id: 'u1',
      auth: { email: null, phone: { number: '99', extension: '91' } },
      communication: { whatsapp: null },
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('puts a fan-out behind single messages', async () => {
    await notifyEach([input(), input({ entityId: 'pod-2' })]);
    const [, jobs] = enqueue.mock.calls[0];
    expect(jobs.map((job: { opts: unknown }) => job.opts)).toEqual([{ priority: 10 }, { priority: 10 }]);
  });
});

it('sends at once when the queue refuses', async () => {
  enqueue.mockResolvedValue(false);
  await notifyLater(input());
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ event: 'HOST_POD_FULL', entityId: 'pod-1' }));
});

describe('the worker', () => {
  const runner = () => {
    startNotifyWorker();
    return startWorker.mock.calls[0][1] as (job: { data: unknown }) => Promise<unknown>;
  };

  it('sends a job as the surface that caused it, without passing that on to the send', async () => {
    const seen: unknown[] = [];
    send.mockImplementation(async () => {
      seen.push(currentEmailSource());
      return { status: 'SENT', reason: '', message_id: 'm1' };
    });
    await runner()({ data: { ...input(), emailSource: APP } });

    expect(seen).toEqual([APP]);
    expect(send.mock.calls[0][0]).not.toHaveProperty('emailSource');
    expect(startWorker.mock.calls[0][2]).toEqual({ globalConcurrency: 1 });
  });

  it('sends a job queued before the surface travelled with it', async () => {
    await runner()({ data: input() });
    expect(send).toHaveBeenCalledTimes(1);
  });
});
