/**
 * The same notice to many addresses: queued when there is a queue, sent here in
 * bounded batches when there is not, with failures handed back to the caller.
 */
const enqueue = jest.fn();
const startWorker = jest.fn();
const sendPolicyUpdatedEmail = jest.fn();
const sendPodUpdatedEmail = jest.fn();
const sendPodRefundEmail = jest.fn();

jest.mock('@config/queue', () => ({
  enqueue: (...args: unknown[]) => enqueue(...args),
  startWorker: (...args: unknown[]) => startWorker(...args),
}));
jest.mock('../../email.service', () => ({
  sendPolicyUpdatedEmail: (args: unknown) => sendPolicyUpdatedEmail(args),
  sendPodUpdatedEmail: (args: unknown) => sendPodUpdatedEmail(args),
  sendPodRefundEmail: (args: unknown) => sendPodRefundEmail(args),
}));

import { mailEach, startEmailWorker } from '../../email.queue';
import { currentEmailSource, withEmailSource } from '@modules/content/emailLog/emailLog.service';

const PORTAL = { source: 'SERVER' as const, detail: 'https://admin.duncit.com' };
const note = (to: string) => ({ to, name: 'Asha', pod_title: 'Yoga', when: 'Mon' });

beforeEach(() => {
  jest.clearAllMocks();
  enqueue.mockResolvedValue(false);
  sendPodUpdatedEmail.mockResolvedValue(undefined);
});

it('queues one job per address and sends nothing here', async () => {
  enqueue.mockResolvedValue(true);
  await expect(withEmailSource(PORTAL, () => mailEach('pod-updated', [note('a@x.test'), note('b@x.test')]))).resolves.toEqual([]);

  const [queue, jobs] = enqueue.mock.calls[0];
  expect(queue).toBe('email');
  expect(jobs).toEqual([
    { name: 'pod-updated', data: { kind: 'pod-updated', args: note('a@x.test'), source: PORTAL } },
    { name: 'pod-updated', data: { kind: 'pod-updated', args: note('b@x.test'), source: PORTAL } },
  ]);
  expect(sendPodUpdatedEmail).not.toHaveBeenCalled();
});

it('sends inline at most twenty at a time and returns only what failed', async () => {
  const bounced = new Error('mailbox refused');
  let inFlight = 0;
  let peak = 0;
  sendPodUpdatedEmail.mockImplementation(async ({ to }: { to: string }) => {
    inFlight += 1;
    peak = Math.max(peak, inFlight);
    await new Promise((resolve) => setImmediate(resolve));
    inFlight -= 1;
    if (to === 'p3@x.test') throw bounced;
  });

  const list = Array.from({ length: 45 }, (_, index) => note(`p${index}@x.test`));
  await expect(mailEach('pod-updated', list)).resolves.toEqual([bounced]);
  expect(sendPodUpdatedEmail).toHaveBeenCalledTimes(45);
  expect(peak).toBe(20);
});

it('sends nothing for an empty list', async () => {
  await expect(mailEach('pod-refund', [])).resolves.toEqual([]);
  expect(sendPodRefundEmail).not.toHaveBeenCalled();
});

it('runs each queued kind through its own mailer, as the surface that caused it', async () => {
  const seen: unknown[] = [];
  for (const mailer of [sendPolicyUpdatedEmail, sendPodUpdatedEmail, sendPodRefundEmail]) {
    mailer.mockImplementation(async () => seen.push(currentEmailSource()));
  }
  startEmailWorker();
  const [queue, processor, options] = startWorker.mock.calls[0];
  for (const kind of ['policy-updated', 'pod-updated', 'pod-refund']) {
    await processor({ data: { kind, args: { to: `${kind}@x.test` }, source: PORTAL } });
  }

  expect(queue).toBe('email');
  expect(options).toEqual({ globalConcurrency: 2, maxStalledCount: 0 });
  expect(sendPolicyUpdatedEmail).toHaveBeenCalledWith({ to: 'policy-updated@x.test' });
  expect(sendPodUpdatedEmail).toHaveBeenCalledWith({ to: 'pod-updated@x.test' });
  expect(sendPodRefundEmail).toHaveBeenCalledWith({ to: 'pod-refund@x.test' });
  expect(seen).toEqual([PORTAL, PORTAL, PORTAL]);
});
