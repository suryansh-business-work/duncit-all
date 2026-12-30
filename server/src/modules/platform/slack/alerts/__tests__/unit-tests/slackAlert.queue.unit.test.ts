/**
 * Slack alerts on the queue: the moment travels with the job, a failed post
 * throws so the queue tries again, and an event that is off is simply done.
 */
const enqueue = jest.fn();
const startWorker = jest.fn();

jest.mock('@config/queue', () => ({
  enqueue: (...args: unknown[]) => enqueue(...args),
  startWorker: (...args: unknown[]) => startWorker(...args),
}));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@utils/app-time', () => ({ appDateTime: jest.fn(() => 'then') }));
jest.mock('@modules/platform/portalMode/portalMode.links', () => ({ consoleUrl: jest.fn(() => 'https://support.test/t/1') }));
jest.mock('@modules/platform/analytics/mail/analyticsMail.copy', () => ({
  reportCopy: jest.fn(async () => ({ locale: 'en', t: (key: string) => key })),
}));
jest.mock('../../../slack.gateway', () => ({ isSlackConfigured: jest.fn(), postMessage: jest.fn() }));
jest.mock('../../../slack.admin.gateway', () => ({ messagePermalink: jest.fn(async () => '') }));
jest.mock('../../slackAlert.model', () => ({
  SlackAlertRouteModel: { findOne: jest.fn() },
  SlackAlertLogModel: { exists: jest.fn(), create: jest.fn() },
}));

import { logs } from '@observability/log';
import { appDateTime } from '@utils/app-time';
import { isSlackConfigured, postMessage } from '../../../slack.gateway';
import { SlackAlertRouteModel } from '../../slackAlert.model';
import { deliverSlackAlert, queueSlackAlert, startSlackAlertWorker, type SlackAlertNotice } from '../../slackAlert.notify';

const m = <T>(fn: T) => fn as unknown as jest.Mock;
const settle = () => new Promise((resolve) => setImmediate(resolve));
const AT = new Date('2026-12-29T10:00:00.000Z');
const notice: SlackAlertNotice = { event: 'SUPPORT_TICKET', entityId: 't1', reference: 'ST-1', path: '/t/1' };

beforeEach(() => {
  jest.clearAllMocks();
  const lean = jest.fn().mockResolvedValue({ channel_id: 'C1', channel_name: 'support' });
  m(SlackAlertRouteModel.findOne).mockReturnValue({ select: () => ({ lean }) });
  m(isSlackConfigured).mockResolvedValue(true);
  m(postMessage).mockResolvedValue({ channel: 'C1', ts: '1.2' });
});

it('queues the alert with the moment it was raised and posts nothing here', async () => {
  enqueue.mockResolvedValue(true);
  queueSlackAlert({ ...notice, at: AT });
  await settle();

  expect(enqueue).toHaveBeenCalledWith('slack-alert', [
    { name: 'SUPPORT_TICKET', data: { ...notice, at: AT.toISOString() } },
  ]);
  expect(postMessage).not.toHaveBeenCalled();
});

it('logs a queue that throws instead of losing it silently', async () => {
  const broken = new Error('boom');
  enqueue.mockRejectedValue(broken);
  queueSlackAlert(notice);
  await settle();
  expect(logs.server.error).toHaveBeenCalledWith('slack-alert', 'queue', { error: broken, event: 'SUPPORT_TICKET' });
});

it('posts a queued alert dated when it was raised', async () => {
  await deliverSlackAlert({ ...notice, at: AT.toISOString() });
  expect(appDateTime).toHaveBeenCalledWith(AT);
  expect(postMessage).toHaveBeenCalledTimes(1);
});

it('throws when the post fails, so the queue tries again', async () => {
  m(postMessage).mockRejectedValue(new Error('channel_not_found'));
  await expect(deliverSlackAlert({ ...notice, at: AT.toISOString() })).rejects.toThrow('channel_not_found');
});

it('is done when the event is switched off', async () => {
  m(isSlackConfigured).mockResolvedValue(false);
  await expect(deliverSlackAlert({ ...notice, at: AT.toISOString() })).resolves.toBeUndefined();
});

it('consumes the queue', async () => {
  startSlackAlertWorker();
  const [queue, processor] = startWorker.mock.calls[0];
  await processor({ data: { ...notice, at: AT.toISOString() } });
  expect(queue).toBe('slack-alert');
  expect(postMessage).toHaveBeenCalledTimes(1);
});
