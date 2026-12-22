/**
 * The Mailboxes and Logs tables of the warm-up page against a real database:
 * each mailbox's day, today's quota (halved in recovery, zero when off) and
 * its last-7-days counts, and each warm-up mail as the log shows it.
 */
import { Types } from 'mongoose';
import { DAY_MS } from '../../warmup.constants';
import { WarmupMailboxModel, WarmupMessageModel } from '../../warmup.model';
import { getSettings } from '../../warmup.settings';
import { mailboxRow, pubSettings, statsFor, warmupTables } from '../../warmup.service';

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

async function seedPool() {
  const warming = await WarmupMailboxModel.create({
    email: 'asha@duncit.com',
    kind: 'GMAIL',
    enabled: true,
    status: 'WARMING',
    started_at: daysAgo(2.5),
    health: 88,
    scopes: ['openid'],
  });
  const smtp = await WarmupMailboxModel.create({ email: 'hello@duncit.com', kind: 'SMTP', provider_id: 'p1' });
  const recovering = await WarmupMailboxModel.create({
    email: 'ravi@duncit.com',
    kind: 'GMAIL',
    enabled: true,
    status: 'NEEDS_RECOVERY',
    started_at: daysAgo(9.5),
    max_per_day: 6,
    reply_rate: 10,
    last_error: 'slow inbox',
    last_error_at: daysAgo(1),
  });
  const mail = (over: Record<string, unknown>) => ({
    kind: 'SEND',
    from_mailbox: warming._id,
    from_email: warming.email,
    to_mailbox: recovering._id,
    to_email: recovering.email,
    status: 'SENT',
    sent_at: daysAgo(1),
    ...over,
  });
  await WarmupMessageModel.insertMany([
    mail({ placement: 'INBOX', subject: 'Lunch on Friday?', opened: true, important: true, checked_at: daysAgo(0.5) }),
    mail({ placement: 'PROMOTIONS', rescued: true }),
    mail({ placement: 'OTHER_TAB' }),
    mail({ placement: 'SPAM', rescued: true }),
    mail({ placement: 'NOT_FOUND' }),
    mail({ kind: 'REPLY', placement: 'INBOX', replied: true }),
    mail({ status: 'FAILED', placement: 'NOT_FOUND', subject: 'Quick question', error: 'SMTP refused the mail' }),
    mail({ placement: 'INBOX', sent_at: daysAgo(8) }),
  ]);
  return { warming, smtp, recovering };
}

describe('statsFor', () => {
  it('asks nothing of the database for no mailboxes', async () => {
    expect((await statsFor([])).size).toBe(0);
  });

  it('counts the last 7 days of sent mail per sender: delivered (inbox and tabs), spam and replies', async () => {
    const { warming, recovering } = await seedPool();
    const stats = await statsFor([warming._id, recovering._id, new Types.ObjectId()]);
    expect(stats.get(String(warming._id))).toEqual({ sent_7d: 6, inbox_7d: 4, spam_7d: 1, replies_7d: 1 });
    expect(stats.has(String(recovering._id))).toBe(false);
  });
});

describe('warmupTables.mailboxes', () => {
  it('is an empty page for an empty pool', async () => {
    expect(await warmupTables.mailboxes(null)).toMatchObject({ rows: [], total: 0 });
  });

  it('shows each mailbox with its day, today’s quota and last-7-days counts', async () => {
    const { warming } = await seedPool();
    const page = await warmupTables.mailboxes(null);
    expect(page.total).toBe(3);
    const byEmail = new Map(page.rows.map((row) => [row.email, row]));

    // Default settings: start 2, ramp 1 a day. Day 3 → 2 + 2 = 4.
    expect(byEmail.get('asha@duncit.com')).toMatchObject({
      id: String(warming._id),
      kind: 'GMAIL',
      enabled: true,
      status: 'WARMING',
      health: 88,
      started_at: warming.started_at?.toISOString(),
      day: 3,
      today_quota: 4,
      max_per_day: null,
      reply_rate: null,
      last_error: '',
      last_error_at: '',
      created_at: warming.created_at.toISOString(),
      sent_7d: 6,
      inbox_7d: 4,
      spam_7d: 1,
      replies_7d: 1,
    });
    expect([...(byEmail.get('asha@duncit.com')?.scopes ?? [])]).toEqual(['openid']);

    // Off, never started: day 0, no quota, nothing sent.
    expect(byEmail.get('hello@duncit.com')).toMatchObject({
      kind: 'SMTP',
      enabled: false,
      status: 'PAUSED',
      health: null,
      started_at: '',
      day: 0,
      today_quota: 0,
      sent_7d: 0,
      inbox_7d: 0,
      spam_7d: 0,
      replies_7d: 0,
    });

    // Day 10 is capped at its own 6, then halved for recovery → 3.
    const recovering = byEmail.get('ravi@duncit.com');
    expect(recovering).toMatchObject({ status: 'NEEDS_RECOVERY', day: 10, today_quota: 3, max_per_day: 6, reply_rate: 10, last_error: 'slow inbox' });
    expect(recovering?.last_error_at).not.toBe('');
  });
});

describe('warmupTables.messages', () => {
  it('lists every warm-up mail newest first with what became of it', async () => {
    const { warming, recovering } = await seedPool();
    const page = await warmupTables.messages(null);
    expect(page.total).toBe(8);
    expect(page.rows[page.rows.length - 1].sent_at).toBe(page.rows.map((r) => r.sent_at).sort()[0]);

    const opened = page.rows.find((r) => r.subject === 'Lunch on Friday?');
    expect(opened).toMatchObject({
      kind: 'SEND',
      from_email: warming.email,
      to_email: recovering.email,
      status: 'SENT',
      error: '',
      placement: 'INBOX',
      opened: true,
      rescued: false,
      important: true,
      replied: false,
    });
    expect(opened?.checked_at).not.toBe('');

    expect(page.rows.find((r) => r.subject === 'Quick question')).toMatchObject({
      status: 'FAILED',
      error: 'SMTP refused the mail',
      placement: 'NOT_FOUND',
      opened: false,
      checked_at: '',
    });
  });
});

describe('mailboxRow', () => {
  it('is the one mailbox as the table shows it', async () => {
    const { warming } = await seedPool();
    const doc = await WarmupMailboxModel.findById(warming._id).lean();
    expect(await mailboxRow(doc as never)).toMatchObject({ email: 'asha@duncit.com', day: 3, today_quota: 4, sent_7d: 6, inbox_7d: 4 });
  });
});

describe('pubSettings', () => {
  it('shows every setting and the tag, with the last change as an ISO time', async () => {
    const settings = await getSettings();
    expect(pubSettings(settings)).toEqual({
      start_per_day: 2,
      ramp_per_day: 1,
      max_per_day: 40,
      reply_rate: 30,
      weekdays_only: false,
      window_start: '09:00',
      window_end: '19:00',
      timezone: 'Asia/Kolkata',
      tag: settings.tag,
      label_name: 'Duncit Warm-up',
      languages: ['en', 'hinglish'],
      pause_failure_rate: 3,
      updated_at: settings.updated_at.toISOString(),
    });
  });
});
