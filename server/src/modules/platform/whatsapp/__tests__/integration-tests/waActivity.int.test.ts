/**
 * WhatsApp activity: the four logs counted one way, split by provider,
 * channel and recipient, a day at a time, with the reasons things failed and
 * what was done to groups — and who may read it.
 */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { WaLeadMessageModel } from '@modules/crm/whatsapp/whatsapp.model.ops';
import { WaCampaignRecipientModel } from '@modules/crm/marketing/waCampaignRecipient.model';
import { whatsappActivity, outcomeOf, rangeOf } from '../../waActivity.service';
import { waActivityResolvers } from '../../waActivity.resolver';
import { WaCommunicationModel } from '../../waCommunication.model';
import { WaGroupActionModel } from '../../waGroupAction.model';
import { WaMessageLogModel } from '../../waMessageLog.model';

const AT = new Date('2026-12-01T06:00:00.000Z');
const DAY2 = new Date('2026-12-02T06:00:00.000Z');
const FROM = '2026-11-30T00:00:00.000Z';
const TO = '2026-12-03T00:00:00.000Z';

const comm = (over: Record<string, unknown>) =>
  WaCommunicationModel.collection.insertOne({ provider: 'OPENWA', recipient_kind: 'GROUP', destination: 'g1@g.us', destination_name: 'Sketchers', source: 'AUTOMATION', trigger: 'POD_ANNOUNCEMENT', status: 'SENT', error: '', initiated_by_name: 'Club automation', created_at: AT, ...over });

// Index builds on first use are not what the tests time.
beforeAll(() => Promise.all([WaCommunicationModel.init(), WaLeadMessageModel.init(), WaMessageLogModel.init(), WaCampaignRecipientModel.init(), WaGroupActionModel.init()]), 60_000);

beforeEach(async () => {
  await comm({});
  await comm({ status: 'FAILED', error: 'OpenWA POST failed (500)' });
  await comm({ status: 'SUPPRESSED', error: 'DUPLICATE' });
  await comm({ trigger: 'CRM_GROUP_POST', source: 'MCP', initiated_by_name: 'Ravi CRM', created_at: DAY2 });
  await comm({ created_at: new Date('2026-10-01T00:00:00.000Z') });
  await WaLeadMessageModel.collection.insertMany([
    { direction: 'OUT', status: 'READ', sent_at: AT, broadcast_id: null },
    { direction: 'OUT', status: 'DELIVERED', sent_at: AT, broadcast_id: new Types.ObjectId() },
    { direction: 'IN', status: 'RECEIVED', sent_at: AT },
  ]);
  await WaMessageLogModel.collection.insertMany([
    { event_key: 'USER_BOOKING_SUCCESSFUL', status: 'SENT', msg_rate: 0.12, created_at: AT },
    { event_key: 'USER_POD_REMINDER', status: 'SKIPPED', reason: 'OPTED_OUT', created_at: DAY2 },
  ]);
  await WaCampaignRecipientModel.collection.insertMany([
    { campaign_id: 'c1', status: 'SENT', cost: 0.78, created_at: AT },
    { campaign_id: 'c1', status: 'FAILED', reason_code: 'NOT_ON_WHATSAPP', created_at: AT },
  ]);
  await WaGroupActionModel.collection.insertMany([
    { action: 'CREATED', ok: true, people_count: 3, source: 'MANUAL', created_at: AT },
    { action: 'MEMBERS_ADDED', ok: true, people_count: 2, source: 'MCP', created_at: AT },
    { action: 'MEMBERS_ADDED', ok: false, people_count: 1, error: 'not an admin', source: 'MANUAL', created_at: AT },
  ]);
});

describe('whatsappActivity', () => {
  it('counts every log in the window the same way, outgoing only', async () => {
    const activity = await whatsappActivity(FROM, TO);
    expect(activity.totals).toEqual({ total: 10, sent: 6, delivered: 1, read: 1, failed: 2, skipped: 2, pending: 0, cost: expect.closeTo(0.9, 5) });
    expect(activity.by_provider).toEqual([
      { provider: 'OPENWA', total: 6, sent: 4, delivered: 1, read: 1, failed: 1, skipped: 1, pending: 0, cost: 0 },
      { provider: 'AISENSY', total: 4, sent: 2, delivered: 0, read: 0, failed: 1, skipped: 1, pending: 0, cost: expect.closeTo(0.9, 5) },
    ]);
  });

  it('names where each message came from', async () => {
    const { by_channel } = await whatsappActivity(FROM, TO);
    const of = (channel: string) => by_channel.find((row) => row.channel === channel);
    expect(of('CLUB_AUTOMATION')).toMatchObject({ provider: 'OPENWA', total: 3, sent: 1, failed: 1, skipped: 1 });
    expect(of('CRM_GROUP')).toMatchObject({ total: 1, sent: 1 });
    expect(of('CRM_CHAT')).toMatchObject({ total: 1, read: 1 });
    expect(of('CRM_BROADCAST')).toMatchObject({ total: 1, delivered: 1 });
    expect(of('AISENSY_SCENARIO')).toMatchObject({ provider: 'AISENSY', total: 2, sent: 1, skipped: 1 });
    expect(of('AISENSY_CAMPAIGN')).toMatchObject({ total: 2, sent: 1, failed: 1, cost: expect.closeTo(0.78, 5) });
  });

  it('splits groups from people, day by day in the admin’s zone', async () => {
    const activity = await whatsappActivity(FROM, TO);
    expect(activity.by_recipient.find((row) => row.recipient_kind === 'GROUP')).toMatchObject({ total: 4, sent: 2 });
    expect(activity.by_recipient.find((row) => row.recipient_kind === 'INDIVIDUAL')).toMatchObject({ total: 6 });
    expect(activity.daily).toEqual([
      { day: '2026-12-01', openwa: 3, aisensy: 2 },
      { day: '2026-12-02', openwa: 1, aisensy: 0 },
    ]);
  });

  it('lists why things did not go out, what was done to groups, the busiest groups and who sent', async () => {
    const activity = await whatsappActivity(FROM, TO);
    expect(activity.top_failures.map(({ reason, provider }) => `${provider}:${reason}`).sort()).toEqual(['AISENSY:NOT_ON_WHATSAPP', 'AISENSY:OPTED_OUT', 'OPENWA:DUPLICATE', 'OPENWA:OpenWA POST failed (500)']);
    expect(activity.group_actions.find((row) => row.action === 'CREATED')).toEqual({ action: 'CREATED', count: 1, failed: 0, people: 3 });
    expect(activity.group_actions.find((row) => row.action === 'MEMBERS_ADDED')).toEqual({ action: 'MEMBERS_ADDED', count: 2, failed: 1, people: 3 });
    expect(activity.group_actions.find((row) => row.action === 'RENAMED')).toEqual({ action: 'RENAMED', count: 0, failed: 0, people: 0 });
    expect(activity.top_groups).toEqual([{ group_jid: 'g1@g.us', group_name: 'Sketchers', messages: 3, failed: 1 }]);
    expect(activity.top_senders).toEqual([
      { name: 'Club automation', messages: 1 },
      { name: 'Ravi CRM', messages: 1 },
    ]);
  });
});

describe('the window and the words', () => {
  it('is the last 30 days by default, at most a year, never upside down', () => {
    const now = new Date('2026-12-02T00:00:00.000Z');
    expect(rangeOf(null, null, now)).toEqual({ from: new Date('2026-11-02T00:00:00.000Z'), to: now });
    expect(rangeOf('2020-01-01', '2026-12-02T00:00:00.000Z').from).toEqual(new Date('2025-12-01T00:00:00.000Z'));
    expect(rangeOf('2026-12-05', '2026-12-02T00:00:00.000Z').from).toEqual(new Date('2026-12-02T00:00:00.000Z'));
    expect(rangeOf('not a date', 'nor this', now).to).toEqual(now);
  });

  it.each([
    ['SUPPRESSED', 'SKIPPED'],
    ['QUEUED', 'PENDING'],
    ['READ', 'READ'],
    ['SOMETHING_NEW', 'PENDING'],
  ])('reads %s as %s', (status, outcome) => {
    expect(outcomeOf(status)).toBe(outcome);
  });
});

describe('who may read it', () => {
  const as = (roles: string[]) => makeContext({ id: new Types.ObjectId().toHexString(), roles } as never);

  it('the messaging, CRM and marketing seats, through the API, with both logs', async () => {
    await expect(waActivityResolvers.Query.whatsappActivity({}, { from: FROM, to: TO }, as(['COMMUNICATIONS_MANAGER']))).resolves.toMatchObject({ totals: { total: 10 } });
    await expect(waActivityResolvers.Query.whatsappCommunicationsTable({}, { query: {} }, as(['CRM_MANAGER']))).resolves.toMatchObject({ total: 5 });
    await expect(waActivityResolvers.Query.whatsappGroupActionsTable({}, { query: {} }, as(['MARKETING_MANAGER']))).resolves.toMatchObject({ total: 3, rows: expect.arrayContaining([expect.objectContaining({ action: 'MEMBERS_ADDED', ok: false, error: 'not an admin' })]) });
  });

  it('nobody else', async () => {
    for (const field of Object.values(waActivityResolvers.Query)) {
      await expect(field({}, {}, as(['USER', 'HOST']))).rejects.toEqual(expect.objectContaining({ extensions: expect.objectContaining({ code: 'FORBIDDEN' }) }));
    }
  });
});
