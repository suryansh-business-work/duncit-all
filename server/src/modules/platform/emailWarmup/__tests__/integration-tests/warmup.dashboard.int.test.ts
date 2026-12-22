/**
 * The warm-up dashboard against a real database: the pool by kind and status,
 * the average health, the last 7 days of placement and send outcomes, the
 * day-by-day chart in the settings' time zone and each domain's DNS check.
 */
import { DAY_MS } from '../../warmup.constants';
import { WarmupDomainCheckModel, WarmupMailboxModel, WarmupMessageModel } from '../../warmup.model';
import { fillDays, localDate, warmupDashboard } from '../../warmup.dashboard';

/** Noon in India on 20 December 2026. */
const NOW = new Date('2026-12-20T06:30:00.000Z');
const before = (days: number) => new Date(NOW.getTime() - days * DAY_MS);

describe('localDate / fillDays', () => {
  it('reads the calendar day in the given time zone', () => {
    const lateUtc = new Date('2026-12-19T20:00:00.000Z');
    expect(localDate(lateUtc, 'UTC')).toBe('2026-12-19');
    expect(localDate(lateUtc, 'Asia/Kolkata')).toBe('2026-12-20');
  });

  it('gives one point per day, oldest first, keeping counted days and zero-filling the rest', () => {
    const counted = { date: '2026-12-19', sent: 4, inbox: 3, spam: 1, replies: 2 };
    expect(fillDays([counted], 3, 'Asia/Kolkata', NOW)).toEqual([
      { date: '2026-12-18', sent: 0, inbox: 0, spam: 0, replies: 0 },
      counted,
      { date: '2026-12-20', sent: 0, inbox: 0, spam: 0, replies: 0 },
    ]);
  });
});

describe('warmupDashboard', () => {
  it('is all zeros for an empty pool, with no average health and 14 days of chart by default', async () => {
    const board = await warmupDashboard();
    expect(board).toMatchObject({
      max_mailboxes: 100,
      mailboxes: 0,
      gmail: 0,
      smtp: 0,
      warming: 0,
      ready: 0,
      needs_recovery: 0,
      paused: 0,
      errors: 0,
      average_health: null,
      week: { sent: 0, replies: 0, failed: 0, skipped: 0, inbox: 0, promotions: 0, other_tab: 0, spam: 0, not_found: 0, pending: 0 },
      domains: [],
    });
    expect(board.daily).toHaveLength(14);
    expect(board.daily.every((d) => d.sent === 0)).toBe(true);
  });

  it('counts the pool, the week and the chart from the stored mail', async () => {
    const [a, b] = await WarmupMailboxModel.insertMany([
      { email: 'a@duncit.com', kind: 'GMAIL', status: 'WARMING', enabled: true, health: 80 },
      { email: 'b@duncit.com', kind: 'GMAIL', status: 'READY', enabled: true, health: 95 },
      { email: 'c@duncit.com', kind: 'GMAIL', status: 'NEEDS_RECOVERY', enabled: true },
      { email: 'hello@duncit.com', kind: 'SMTP', status: 'PAUSED' },
      { email: 'e@duncit.com', kind: 'GMAIL', status: 'ERROR' },
    ]);
    const mail = (kind: string, status: string, placement: string, sentAt: Date) => ({
      kind,
      status,
      placement,
      sent_at: sentAt,
      from_mailbox: a._id,
      from_email: a.email,
      to_mailbox: b._id,
      to_email: b.email,
    });
    await WarmupMessageModel.insertMany([
      mail('SEND', 'SENT', 'INBOX', before(1)),
      mail('SEND', 'SENT', 'INBOX', before(1)),
      mail('REPLY', 'SENT', 'INBOX', before(1)),
      mail('SEND', 'SENT', 'PROMOTIONS', before(2)),
      mail('SEND', 'SENT', 'OTHER_TAB', before(2)),
      mail('SEND', 'SENT', 'SPAM', before(2)),
      mail('SEND', 'SENT', 'NOT_FOUND', before(3)),
      mail('SEND', 'SENT', 'PENDING', before(0.01)),
      mail('SEND', 'FAILED', 'NOT_FOUND', before(1)),
      mail('REPLY', 'FAILED', 'NOT_FOUND', before(1)),
      mail('SEND', 'SKIPPED', 'NOT_FOUND', before(1)),
      mail('REPLY', 'SKIPPED', 'NOT_FOUND', before(1)),
      mail('SEND', 'SENT', 'INBOX', before(10)),
      mail('SEND', 'SENT', 'INBOX', before(20)),
    ]);
    await WarmupDomainCheckModel.insertMany([
      { domain: 'zeta.com', score: 40, spf: '', dmarc: '', checked_at: before(1), unchecked_lists: ['Spamhaus DBL'] },
      { domain: 'duncit.com', score: 100, spf: 'v=spf1 include:_spf.google.com ~all', dmarc: 'v=DMARC1; p=reject', dkim_selectors: ['google'], mx: ['aspmx.l.google.com'], checked_at: before(0.5) },
    ]);

    const board = await warmupDashboard(14, NOW);
    expect(board).toMatchObject({
      mailboxes: 5,
      gmail: 4,
      smtp: 1,
      warming: 1,
      ready: 1,
      needs_recovery: 1,
      paused: 1,
      errors: 1,
      average_health: 88,
      week: { sent: 7, replies: 1, failed: 2, skipped: 2, inbox: 3, promotions: 1, other_tab: 1, spam: 1, not_found: 1, pending: 1 },
    });

    const day = (date: string) => board.daily.find((d) => d.date === date);
    expect(board.daily).toHaveLength(14);
    expect(board.daily[0].date).toBe('2026-12-07');
    expect(board.daily[13].date).toBe('2026-12-20');
    expect(day('2026-12-19')).toEqual({ date: '2026-12-19', sent: 3, inbox: 3, spam: 0, replies: 1 });
    expect(day('2026-12-18')).toEqual({ date: '2026-12-18', sent: 3, inbox: 2, spam: 1, replies: 0 });
    expect(day('2026-12-17')).toEqual({ date: '2026-12-17', sent: 1, inbox: 0, spam: 0, replies: 0 });
    expect(day('2026-12-20')).toEqual({ date: '2026-12-20', sent: 1, inbox: 0, spam: 0, replies: 0 });
    expect(day('2026-12-10')).toEqual({ date: '2026-12-10', sent: 1, inbox: 1, spam: 0, replies: 0 });
    expect(day('2026-12-11')).toEqual({ date: '2026-12-11', sent: 0, inbox: 0, spam: 0, replies: 0 });

    expect(board.domains.map((d) => d.domain)).toEqual(['duncit.com', 'zeta.com']);
    expect(board.domains[0]).toEqual({
      domain: 'duncit.com',
      score: 100,
      spf: 'v=spf1 include:_spf.google.com ~all',
      dmarc: 'v=DMARC1; p=reject',
      dkim_selectors: ['google'],
      mx: ['aspmx.l.google.com'],
      blacklisted_on: [],
      unchecked_lists: [],
      checked_at: before(0.5).toISOString(),
    });
    expect(board.domains[1].unchecked_lists).toEqual(['Spamhaus DBL']);
  });
});
