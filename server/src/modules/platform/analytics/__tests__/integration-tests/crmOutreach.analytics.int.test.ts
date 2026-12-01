/**
 * Analytics > CRM Outreach against a real database: calls and emails from the
 * communication log, one-to-one WhatsApp messages, bulk sends, manual logs and
 * reminders, with the rows the page must leave out (group posts, deleted logs,
 * drafts, failed emails) seeded beside the ones it counts.
 */
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { CommunityLeadModel } from '@modules/crm/prospectLead/prospectLead.model';
import { ReminderModel } from '@modules/crm/reminder/reminder.model';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import { WaBroadcastModel, WaLeadMessageModel, WaRecipientModel } from '@modules/crm/whatsapp/whatsapp.model.ops';
import { crmOutreachAnalytics } from '../../entity/crmOutreach.analytics';
import { resolveWindow } from '../../entity/window';
import { total, type EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);

const ASHA = new Types.ObjectId();
const BELA = new Types.ObjectId();
/** A team member whose account is gone: counted, with no name to show. */
const CARA = new Types.ObjectId();
const BULK = new Types.ObjectId();
const OLD_BULK = new Types.ObjectId();

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(
    page.breakdowns.filter((item) => item.key === key).flatMap((item) => item.slices.map((s) => [s.key, s.value]))
  );
const seriesTotal = (page: EntityAnalyticsSections, trendKey: string, seriesKey: string) =>
  total(
    page.trends
      .filter((item) => item.key === trendKey)
      .flatMap((item) => item.series)
      .filter((item) => item.key === seriesKey)
      .flatMap((item) => item.values)
  );

const call = (days: number, status: string, entity: string, extra: Record<string, unknown> = {}) => ({
  type: 'CALL',
  status,
  entity_type: entity,
  entity_id: new Types.ObjectId(),
  duration_seconds: 0,
  created_by: ASHA.toHexString(),
  created_at: ago(days),
  ...extra,
});
const email = (days: number, status: string) => ({
  ...call(days, status, 'VENUE_LEAD'),
  type: 'EMAIL',
  direction: 'OUTBOUND',
});
const mode = (value: string, direction: string) => ({ metadata: { mode: value }, direction });

const seedLogs = () =>
  CommunicationLogModel.collection.insertMany([
    call(1, 'COMPLETED', 'VENUE_LEAD', {
      ...mode('PORTAL', 'OUTBOUND'),
      duration_seconds: 120,
      summary: { status: 'READY', sentiment: 'POSITIVE' },
    }),
    call(2, 'NO_ANSWER', 'HOST_LEAD', { ...mode('AI', 'OUTBOUND'), summary: { status: 'NONE' } }),
    // The sentiment of a summary that failed to be redone is not a reading.
    call(3, 'COMPLETED', 'HOST_LEAD', {
      ...mode('DEVICE', 'INBOUND'),
      duration_seconds: 60,
      created_by: BELA.toHexString(),
      external_id: 'device:1',
      summary: { status: 'FAILED', sentiment: 'NEGATIVE' },
    }),
    // Placed through a calling provider, before direction was kept, never reported as ended.
    call(4, 'RINGING', 'CREATOR_LEAD', { created_by: null }),
    // Connected, with no duration reported and a summary that names no sentiment.
    call(5, 'COMPLETED', 'VENUE_LEAD', { ...mode('PORTAL', 'OUTBOUND'), summary: { status: 'READY' } }),
    email(1, 'SENT'),
    email(2, 'FAILED'),
    // The previous period.
    call(40, 'COMPLETED', 'VENUE_LEAD', { ...mode('PORTAL', 'OUTBOUND'), duration_seconds: 30 }),
    call(41, 'BUSY', 'VENUE_LEAD', mode('PORTAL', 'OUTBOUND')),
    email(42, 'FAILED'),
    // Older than both.
    call(90, 'COMPLETED', 'VENUE_LEAD', { duration_seconds: 900 }),
  ]);

const message = (days: number, direction: string, status: string, extra: Record<string, unknown> = {}) => ({
  connection_key: 'default',
  phone: '919000000001',
  chat_jid: 'x',
  direction,
  status,
  group_jid: null,
  sent_by: null,
  broadcast_id: null,
  sent_at: ago(days),
  ...extra,
});

async function seedWhatsApp() {
  await WaLeadMessageModel.collection.insertMany([
    message(1, 'OUT', 'SENT', { sent_by: ASHA }),
    // Part of a bulk send: a message sent, but not one Asha wrote by hand.
    message(1, 'OUT', 'READ', { sent_by: ASHA, broadcast_id: BULK }),
    message(1, 'OUT', 'FAILED', { sent_by: ASHA }),
    // Typed on the phone itself.
    message(2, 'OUT', 'DELIVERED'),
    message(1, 'IN', 'RECEIVED'),
    message(1, 'IN', 'RECEIVED', { group_jid: 'g@g.us' }),
    message(1, 'OUT', 'SENT', { group_jid: 'g@g.us', sent_by: ASHA }),
    message(40, 'OUT', 'SENT', { sent_by: BELA }),
    message(41, 'IN', 'RECEIVED'),
    message(90, 'OUT', 'SENT', { sent_by: BELA }),
  ]);
  await WaUserLeadModel.collection.insertMany([
    { connection_key: 'default', phone: '1', opted_out_at: ago(2) },
    { connection_key: 'default', phone: '2', opted_out_at: ago(40) },
    { connection_key: 'default', phone: '3', opted_out_at: null },
  ]);
  await WaBroadcastModel.collection.insertMany([
    { _id: BULK, connection_key: 'default', name: 'Now', started_at: ago(2), total: 10, sent: 4, failed: 1, skipped: 2 },
    // Everybody on it was skipped, so nobody could answer.
    { _id: new Types.ObjectId(), connection_key: 'default', name: 'Skipped', started_at: ago(3), total: 2, sent: 0, failed: 0, skipped: 2 },
    { _id: OLD_BULK, connection_key: 'default', name: 'Before', started_at: ago(40), total: 5, sent: 5, failed: 0, skipped: 0 },
    { _id: new Types.ObjectId(), connection_key: 'default', name: 'Draft', started_at: null, total: 99, sent: 0, failed: 0, skipped: 0 },
    { _id: new Types.ObjectId(), connection_key: 'default', name: 'Old', started_at: ago(90), total: 7, sent: 7, failed: 0, skipped: 0 },
  ]);
  const recipient = (broadcast: Types.ObjectId, phone: string, replied: Date | null) => ({
    connection_key: 'default',
    broadcast_id: broadcast,
    lead_id: new Types.ObjectId(),
    phone,
    status: 'SENT',
    replied_at: replied,
  });
  await WaRecipientModel.collection.insertMany([
    recipient(BULK, '1', ago(1)),
    recipient(BULK, '2', ago(1)),
    recipient(BULK, '3', null),
    recipient(OLD_BULK, '1', ago(39)),
  ]);
}

const note = (days: number, by: Types.ObjectId | null, extra: Record<string, unknown> = {}) => ({
  type: 'NOTE',
  body_html: '<p>private words</p>',
  created_by: by ? by.toHexString() : null,
  created_at: ago(days),
  ...extra,
});

async function seedNotes() {
  await VenueLeadModel.collection.insertOne({
    venue_name: 'The Barn',
    activity_log: [
      note(1, ASHA),
      note(2, ASHA, { deleted_at: ago(1) }),
      { ...note(1, ASHA), type: 'CALL' },
      { ...note(1, ASHA), type: 'NOTE_CREATED' },
      note(40, ASHA),
      note(90, ASHA),
    ],
  });
  await HostLeadModel.collection.insertOne({ host_name: 'Hari', activity_log: [note(3, BELA), note(4, null)] });
  await CommunityLeadModel.collection.insertOne({ community_name: 'Run', activity_log: [note(1, CARA), note(2, CARA)] });
}

const reminder = (dueAt: Date, status: string) => ({ title: 'Call back', due_at: dueAt, status, created_at: ago(1) });

const seedReminders = () =>
  ReminderModel.collection.insertMany([
    reminder(ago(1), 'PENDING'),
    reminder(ago(2), 'DONE'),
    reminder(ago(40), 'DONE'),
    reminder(ago(100), 'PENDING'),
    reminder(new Date(NOW.getTime() + 3 * DAY), 'PENDING'),
  ]);

describe('crmOutreachAnalytics', () => {
  describe('with a busy team', () => {
    let page: EntityAnalyticsSections;

    beforeEach(async () => {
      await UserModel.collection.insertMany([
        { _id: ASHA, profile: { first_name: 'Asha', last_name: 'Rao' }, auth: { email: 'a@x.com', phone: { number: '1' } } },
        { _id: BELA, profile: { first_name: 'Bela', last_name: '' }, auth: { email: 'b@x.com', phone: { number: '2' } } },
      ]);
      await seedLogs();
      await seedWhatsApp();
      await seedNotes();
      await seedReminders();
      page = await crmOutreachAnalytics(window);
    });

    it('counts calls, how many were reached and how long they ran', () => {
      expect(kpi(page, 'out_calls')).toMatchObject({ value: 5, previous: 2 });
      // Three of the four calls that ended; the one still ringing has no outcome.
      expect(kpi(page, 'out_connect_rate')).toMatchObject({ value: 75, previous: 50, format: 'PERCENT' });
      // 120 s and 60 s; the connected call with no duration is left out of the average.
      expect(kpi(page, 'out_call_length')).toMatchObject({ value: 90_000, previous: 30_000, format: 'DURATION' });
    });

    it('counts emails apart from the ones that failed', () => {
      expect(kpi(page, 'out_emails')).toMatchObject({ value: 1, previous: 0 });
      expect(kpi(page, 'out_emails_failed')).toMatchObject({ value: 1, previous: 1, higher_is_better: false });
    });

    it('counts one-to-one WhatsApp messages only, failed ones left out', () => {
      expect(kpi(page, 'out_wa_sent')).toMatchObject({ value: 3, previous: 1 });
      expect(kpi(page, 'out_wa_received')).toMatchObject({ value: 1, previous: 1 });
      expect(kpi(page, 'out_opt_outs')).toMatchObject({ value: 1, previous: 1, higher_is_better: false });
    });

    it('reads bulk sends by when they were started, with who replied', () => {
      expect(kpi(page, 'out_bulk_sent')).toMatchObject({ value: 4, previous: 5 });
      expect(kpi(page, 'out_bulk_reply_rate')).toMatchObject({ value: 50, previous: 20, format: 'PERCENT' });
      expect(slices(page, 'out_bulk_outcome')).toEqual({ SENT: 4, FAILED: 1, SKIPPED: 4, PENDING: 3 });
    });

    it('rates the reminders that fell due, and counts the ones nobody ticked off', () => {
      expect(kpi(page, 'out_reminders_kept')).toMatchObject({ value: 50, previous: 100, format: 'PERCENT' });
      expect(kpi(page, 'out_reminders_overdue')).toMatchObject({ value: 2, previous: null, higher_is_better: false });
    });

    it('splits calls by outcome, how they were made, direction and the AI summary', () => {
      expect(slices(page, 'out_call_outcome')).toEqual({ COMPLETED: 3, NO_ANSWER: 1, BUSY: 0, FAILED: 0, UNFINISHED: 1 });
      expect(slices(page, 'out_call_mode')).toEqual({ PORTAL: 2, AI: 1, DEVICE: 1, OTHER: 1 });
      expect(slices(page, 'out_call_direction')).toEqual({ OUTBOUND: 4, INBOUND: 1 });
      expect(slices(page, 'out_call_sentiment')).toEqual({ POSITIVE: 1, NEUTRAL: 0, NEGATIVE: 0, MIXED: 0 });
    });

    it('splits calls and delivered emails by lead type', () => {
      expect(slices(page, 'out_by_lead_type')).toEqual({
        VENUE_LEAD: 3,
        HOST_LEAD: 2,
        ECOMM_LEAD: 0,
        CREATOR_LEAD: 1,
        COMMUNITY_LEAD: 0,
      });
    });

    it('draws the same totals over time, deleted logs left out', () => {
      expect(seriesTotal(page, 'out_contacts', 'out_calls')).toBe(5);
      expect(seriesTotal(page, 'out_contacts', 'out_emails')).toBe(1);
      expect(seriesTotal(page, 'out_contacts', 'out_wa_sent')).toBe(3);
      expect(seriesTotal(page, 'out_whatsapp', 'out_wa_received')).toBe(1);
      expect(seriesTotal(page, 'out_whatsapp', 'out_opt_outs')).toBe(1);
      expect(seriesTotal(page, 'out_follow_ups', 'out_notes')).toBe(5);
      expect(seriesTotal(page, 'out_follow_ups', 'out_reminders_due')).toBe(2);
      expect(seriesTotal(page, 'out_follow_ups', 'out_reminders_done')).toBe(1);
    });

    it('ranks the team by what they did by hand, talk time only breaking ties', () => {
      expect(page.leaderboard?.columns).toEqual([
        { key: 'out_staff_calls', format: 'COUNT' },
        { key: 'out_staff_talk', format: 'DURATION' },
        { key: 'out_staff_emails', format: 'COUNT' },
        { key: 'out_staff_whatsapp', format: 'COUNT' },
        { key: 'out_staff_notes', format: 'COUNT' },
      ]);
      expect(page.leaderboard?.rows).toEqual([
        { id: ASHA.toHexString(), name: 'Asha Rao', caption: null, values: [3, 120_000, 1, 1, 1] },
        { id: BELA.toHexString(), name: 'Bela', caption: null, values: [1, 60_000, 0, 0, 1] },
        { id: CARA.toHexString(), name: '', caption: null, values: [0, 0, 0, 0, 2] },
      ]);
    });

    it('links every widget to the CRM page it is worked on', () => {
      expect(page.link).toEqual({ surface: 'crm', path: '/' });
      expect(kpi(page, 'out_wa_sent')?.link).toEqual({ surface: 'crm', path: '/user-leads' });
      expect(kpi(page, 'out_bulk_sent')?.link).toEqual({ surface: 'crm', path: '/user-leads?selectedtab=broadcasts' });
      expect(kpi(page, 'out_reminders_overdue')?.link).toEqual({ surface: 'crm', path: '/reminders' });
      expect(page.kpis.every((item) => item.link)).toBe(true);
      expect(page.trends.every((item) => item.link)).toBe(true);
      expect(page.breakdowns.every((item) => item.link)).toBe(true);
    });
  });

  it('is all zeroes when nobody has called or written to anyone', async () => {
    const page = await crmOutreachAnalytics(window);

    expect(page.kpis.map((item) => item.value)).toEqual(page.kpis.map(() => 0));
    expect(page.trends.flatMap((item) => item.series).every((item) => total(item.values) === 0)).toBe(true);
    expect(slices(page, 'out_call_outcome').COMPLETED).toBe(0);
    expect(slices(page, 'out_bulk_outcome')).toEqual({ SENT: 0, FAILED: 0, SKIPPED: 0, PENDING: 0 });
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
