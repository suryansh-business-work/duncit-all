/**
 * The engine run: sends at most one due mail per live mailbox, receives for
 * each live Gmail mailbox, refreshes health, checks stale domains, and never
 * runs twice at once on one server.
 */
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { checkDomain } from '../../warmup.dns';
import { runWarmupTick, startEmailWarmupScheduler } from '../../warmup.engine';
import { refreshHealth } from '../../warmup.health';
import { WarmupDomainCheckModel, WarmupMailboxModel, WarmupMessageModel } from '../../warmup.model';
import { dailyQuota, isDue, startOfLocalDay, windowProgress } from '../../warmup.plan';
import { receiveFor } from '../../warmup.receive';
import { sendOne } from '../../warmup.send';
import { getSettings } from '../../warmup.settings';

jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn() } } }));
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn(() => () => undefined) }));
jest.mock('../../warmup.dns', () => ({ checkDomain: jest.fn() }));
jest.mock('../../warmup.health', () => ({ refreshHealth: jest.fn() }));
jest.mock('../../warmup.receive', () => ({ receiveFor: jest.fn() }));
jest.mock('../../warmup.send', () => ({ sendOne: jest.fn() }));
jest.mock('../../warmup.settings', () => ({ getSettings: jest.fn() }));
jest.mock('../../warmup.plan', () => ({
  ...jest.requireActual('../../warmup.plan'),
  windowProgress: jest.fn(),
  dailyQuota: jest.fn(),
  isDue: jest.fn(),
  startOfLocalDay: jest.fn(),
}));
jest.mock('../../warmup.model', () => ({
  WarmupMailboxModel: { find: jest.fn() },
  WarmupMessageModel: { aggregate: jest.fn() },
  WarmupDomainCheckModel: { find: jest.fn() },
}));

const findMailboxes = WarmupMailboxModel.find as jest.Mock;
const aggregate = WarmupMessageModel.aggregate as jest.Mock;
const findDomains = WarmupDomainCheckModel.find as jest.Mock;
const progress = windowProgress as jest.Mock;
const quota = dailyQuota as jest.Mock;
const due = isDue as jest.Mock;
const dayStart = startOfLocalDay as jest.Mock;
const send = sendOne as jest.Mock;
const receive = receiveFor as jest.Mock;
const health = refreshHealth as jest.Mock;
const check = checkDomain as jest.Mock;
const settingsOf = getSettings as jest.Mock;
const warn = logs.server.warn as jest.Mock;

const NOW = new Date('2026-12-23T06:00:00Z');
const DAY_START = new Date('2026-12-22T18:30:00Z');
const settings = { timezone: 'Asia/Kolkata', tag: 'WARMTAG' };

const ravi = { _id: 'g1', email: 'ravi@duncit.com', kind: 'GMAIL', enabled: true, status: 'WARMING', started_at: null, max_per_day: null };
const asha = { _id: 'g2', email: 'asha@team.duncit.in', kind: 'GMAIL', enabled: true, status: 'NEEDS_RECOVERY', started_at: null, max_per_day: 10 };
const smtp = { _id: 's1', email: 'hello@duncit.com', kind: 'SMTP', enabled: true, status: 'WARMING', started_at: null, max_per_day: null };
const off = { _id: 'g3', email: 'off@duncit.com', kind: 'GMAIL', enabled: false, status: 'PAUSED', started_at: null, max_per_day: null };
const broken = { _id: 'g4', email: 'broken@duncit.com', kind: 'GMAIL', enabled: true, status: 'ERROR', started_at: null, max_per_day: null };

const mailboxes = (rows: unknown[]) => findMailboxes.mockReturnValue({ lean: jest.fn().mockResolvedValue(rows) });
const freshDomains = (domains: string[]) => {
  const select = jest.fn(() => ({ lean: jest.fn().mockResolvedValue(domains.map((domain) => ({ domain }))) }));
  findDomains.mockReturnValue({ select });
};

beforeEach(() => {
  jest.clearAllMocks();
  settingsOf.mockResolvedValue(settings);
  progress.mockReturnValue(0.5);
  quota.mockReturnValue(4);
  due.mockReturnValue(true);
  dayStart.mockReturnValue(DAY_START);
  aggregate.mockResolvedValue([{ _id: 'g1', n: 1 }]);
  freshDomains([]);
});

describe('runWarmupTick', () => {
  it('does nothing when no mailbox is connected', async () => {
    mailboxes([]);
    await expect(runWarmupTick(NOW)).resolves.toEqual({ sent: 0 });
    expect(settingsOf).not.toHaveBeenCalled();
    expect(health).not.toHaveBeenCalled();
  });

  it('sends one due mail per live mailbox to the other live Gmail mailboxes, then receives, scores and checks domains', async () => {
    mailboxes([ravi, asha, smtp, off, broken]);
    await expect(runWarmupTick(NOW)).resolves.toEqual({ sent: 3 });

    expect(dayStart).toHaveBeenCalledWith(NOW, 'Asia/Kolkata');
    expect(aggregate.mock.calls[0][0][0]).toEqual({ $match: { kind: 'SEND', sent_at: { $gte: DAY_START } } });
    expect(quota).toHaveBeenCalledWith(1, settings, null, false);
    expect(quota).toHaveBeenCalledWith(1, settings, 10, true);
    expect(due).toHaveBeenCalledWith(4, 1, 0.5);
    expect(due).toHaveBeenCalledWith(4, 0, 0.5);
    expect(send).toHaveBeenCalledWith(ravi, [asha], settings, NOW);
    expect(send).toHaveBeenCalledWith(asha, [ravi], settings, NOW);
    expect(send).toHaveBeenCalledWith(smtp, [ravi, asha], settings, NOW);

    expect(receive).toHaveBeenCalledTimes(2);
    const byId: Map<string, unknown> = receive.mock.calls[0][2];
    expect([...byId.keys()]).toEqual(['g1', 'g2', 's1', 'g3', 'g4']);
    expect(health).toHaveBeenCalledWith([ravi, asha, smtp, off, broken], settings, NOW);

    expect(findDomains).toHaveBeenCalledWith({ domain: { $in: ['duncit.com', 'team.duncit.in'] }, checked_at: { $gt: new Date(NOW.getTime() - 86_400_000) } });
    expect(check).toHaveBeenCalledTimes(2);
    expect(check).toHaveBeenCalledWith('duncit.com', NOW);
  });

  it('sends nothing outside the window, and skips a mailbox that is not due or has no one to send to', async () => {
    mailboxes([ravi]);
    progress.mockReturnValue(null);
    await expect(runWarmupTick(NOW)).resolves.toEqual({ sent: 0 });
    expect(aggregate).not.toHaveBeenCalled();

    progress.mockReturnValue(0.5);
    await expect(runWarmupTick(NOW)).resolves.toEqual({ sent: 0 });
    expect(quota).not.toHaveBeenCalled();

    mailboxes([ravi, asha]);
    due.mockReturnValue(false);
    await expect(runWarmupTick(NOW)).resolves.toEqual({ sent: 0 });
    expect(send).not.toHaveBeenCalled();
  });

  it('checks only domains not checked in the last day', async () => {
    mailboxes([ravi, asha]);
    freshDomains(['duncit.com']);
    await runWarmupTick(NOW);
    expect(check).toHaveBeenCalledTimes(1);
    expect(check).toHaveBeenCalledWith('team.duncit.in', NOW);
  });

  it('logs a failing mailbox or domain and carries on', async () => {
    mailboxes([ravi, asha]);
    receive.mockRejectedValueOnce(new Error('invalid_grant')).mockResolvedValueOnce({});
    check.mockRejectedValueOnce('dns down');
    await runWarmupTick(NOW);
    expect(receive).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith('email-warmup', 'mailbox-receive-failed', { mailbox: 'ravi@duncit.com', reason: 'invalid_grant' });
    expect(warn).toHaveBeenCalledWith('email-warmup', 'domain-check-failed', { domain: 'duncit.com', reason: 'dns down' });
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('does nothing while a run is already going, and runs again once it ends, even after a failure', async () => {
    let release: (rows: unknown[]) => void = () => undefined;
    findMailboxes.mockReturnValueOnce({ lean: () => new Promise((resolve) => (release = resolve)) });
    const first = runWarmupTick(NOW);
    await expect(runWarmupTick(NOW)).resolves.toEqual({ sent: 0 });
    expect(findMailboxes).toHaveBeenCalledTimes(1);
    release([]);
    await first;

    findMailboxes.mockReturnValueOnce({ lean: jest.fn().mockRejectedValue(new Error('db down')) });
    await expect(runWarmupTick(NOW)).rejects.toThrow('db down');
    mailboxes([]);
    await expect(runWarmupTick()).resolves.toEqual({ sent: 0 });
    expect(findMailboxes).toHaveBeenCalledTimes(3);
  });
});

describe('startEmailWarmupScheduler', () => {
  it('runs the tick every five minutes on one server, first after a minute', async () => {
    mailboxes([]);
    startEmailWarmupScheduler();
    const job = (startClusterJob as jest.Mock).mock.calls[0][0];
    expect(job).toMatchObject({ component: 'email-warmup', operation: 'tick', firstDelayMs: 60_000, intervalMs: 300_000 });
    await expect(job.run()).resolves.toEqual({ sent: 0 });
  });
});
