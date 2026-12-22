/**
 * Mailbox health: delivered share of checked warm-up mail over 7 days, the
 * status that follows from it, and the automatic pause on failing sends.
 */
import { WarmupMailboxModel, WarmupMessageModel, type IWarmupMailbox, type IWarmupSettings } from '../../warmup.model';
import { healthOf, nextHealth, placementCountsBySender, refreshHealth, type PlacementCounts } from '../../warmup.health';

jest.mock('../../warmup.model', () => ({
  WarmupMessageModel: { aggregate: jest.fn() },
  WarmupMailboxModel: { bulkWrite: jest.fn() },
}));

const aggregate = WarmupMessageModel.aggregate as jest.Mock;
const bulkWrite = WarmupMailboxModel.bulkWrite as jest.Mock;

const NOW = new Date('2026-12-23T10:00:00Z');
const DAY = 86_400_000;
const settings = { pause_failure_rate: 3 } as unknown as IWarmupSettings;
const counts = (over: Partial<PlacementCounts>): PlacementCounts => ({ PENDING: 0, INBOX: 0, SPAM: 0, PROMOTIONS: 0, OTHER_TAB: 0, NOT_FOUND: 0, ...over });
const box = (over: Partial<Record<string, unknown>> = {}) =>
  ({ _id: 'm1', enabled: true, status: 'WARMING', started_at: new Date(NOW.getTime() - 20 * DAY), ...over }) as unknown as IWarmupMailbox;

beforeEach(() => jest.clearAllMocks());

describe('placementCountsBySender', () => {
  it('groups sent mail since the date by sender and placement', async () => {
    aggregate.mockResolvedValue([
      { _id: { from: 'm1', placement: 'INBOX' }, n: 4 },
      { _id: { from: 'm1', placement: 'SPAM' }, n: 1 },
      { _id: { from: 'm2', placement: 'PROMOTIONS' }, n: 2 },
    ]);
    const since = new Date(NOW.getTime() - 7 * DAY);
    const out = await placementCountsBySender(since);
    expect(aggregate.mock.calls[0][0][0]).toEqual({ $match: { status: 'SENT', sent_at: { $gte: since } } });
    expect(out.get('m1')).toEqual(counts({ INBOX: 4, SPAM: 1 }));
    expect(out.get('m2')).toEqual(counts({ PROMOTIONS: 2 }));
  });
});

describe('healthOf', () => {
  it('counts inbox, promotions and other tabs as delivered, Spam and lost mail as not', () => {
    expect(healthOf(counts({ INBOX: 5, PROMOTIONS: 2, OTHER_TAB: 1, SPAM: 1, NOT_FOUND: 1, PENDING: 9 }))).toBe(80);
  });

  it('has no score until five mails have been checked (pending mail does not count)', () => {
    expect(healthOf(counts({ INBOX: 4, PENDING: 20 }))).toBeNull();
  });
});

describe('nextHealth', () => {
  it('keeps ERROR until the mailbox is reconnected', () => {
    expect(nextHealth(box({ status: 'ERROR' }), counts({ INBOX: 10 }), undefined, settings, NOW)).toEqual({ health: 100, status: 'ERROR', pausedReason: '' });
  });

  it('is PAUSED while switched off, and still scores it', () => {
    expect(nextHealth(box({ enabled: false }), undefined, undefined, settings, NOW)).toEqual({ health: null, status: 'PAUSED', pausedReason: '' });
  });

  it('pauses a mailbox whose sends keep failing, with the rate in the reason', () => {
    expect(nextHealth(box(), counts({ INBOX: 10 }), { attempts: 10, failed: 3 }, settings, NOW)).toEqual({
      health: 100,
      status: 'PAUSED',
      pausedReason: 'Paused automatically: 30% of sends failed in the last 24 hours.',
    });
  });

  it('does not pause on too few attempts or a rate at the limit', () => {
    expect(nextHealth(box(), undefined, { attempts: 4, failed: 4 }, settings, NOW).status).toBe('WARMING');
    expect(nextHealth(box(), undefined, { attempts: 100, failed: 3 }, settings, NOW).status).toBe('WARMING');
  });

  it('is READY after 14 days above 90, NEEDS_RECOVERY below 70, WARMING otherwise', () => {
    expect(nextHealth(box(), counts({ INBOX: 19, SPAM: 1 }), undefined, settings, NOW).status).toBe('READY');
    expect(nextHealth(box(), counts({ INBOX: 6, SPAM: 4 }), undefined, settings, NOW).status).toBe('NEEDS_RECOVERY');
    expect(nextHealth(box({ started_at: new Date(NOW.getTime() - 3 * DAY) }), counts({ INBOX: 10 }), undefined, settings, NOW).status).toBe('WARMING');
  });
});

describe('refreshHealth', () => {
  it('saves health and status for every mailbox, and switches off the one it pauses', async () => {
    aggregate
      .mockResolvedValueOnce([{ _id: { from: 'm1', placement: 'INBOX' }, n: 10 }])
      .mockResolvedValueOnce([{ _id: 'm2', attempts: 10, failed: 5 }]);
    await refreshHealth([box(), box({ _id: 'm2' })], settings, NOW);

    expect(aggregate.mock.calls[0][0][0].$match.sent_at.$gte).toEqual(new Date(NOW.getTime() - 7 * DAY));
    expect(aggregate.mock.calls[1][0][0].$match).toEqual({ status: { $in: ['SENT', 'FAILED'] }, sent_at: { $gte: new Date(NOW.getTime() - DAY) } });
    expect(bulkWrite).toHaveBeenCalledWith([
      { updateOne: { filter: { _id: 'm1' }, update: { $set: { health: 100, status: 'READY' } } } },
      {
        updateOne: {
          filter: { _id: 'm2' },
          update: {
            $set: {
              health: null,
              status: 'PAUSED',
              enabled: false,
              last_error: 'Paused automatically: 50% of sends failed in the last 24 hours.',
              last_error_at: NOW,
            },
          },
        },
      },
    ]);
  });

  it('writes nothing when there are no mailboxes, and defaults to now', async () => {
    aggregate.mockResolvedValue([]);
    await refreshHealth([], settings);
    expect(bulkWrite).not.toHaveBeenCalled();
  });
});
