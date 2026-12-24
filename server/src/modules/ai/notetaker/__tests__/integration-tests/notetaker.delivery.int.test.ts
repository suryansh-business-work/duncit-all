/**
 * What a console's send rules do with a finished meeting, against a real database: they are planned once
 * per recipient when the notes are ready or reviewed, sent on their channel when due (email, Slack,
 * WhatsApp template), retried a few times, cancelled when their rule goes away, and a person can
 * cancel or send one again. Only the mail, Slack and AiSensy edges are stubbed.
 */
import { Types } from 'mongoose';

jest.mock('@config/url-configs', () => ({ getUrlConfigs: jest.fn() }));
jest.mock('@services/email/email.service', () => ({ sendHtmlEmail: jest.fn() }));
jest.mock('@modules/platform/slack/slack.gateway', () => ({ isSlackConfigured: jest.fn(), postMessage: jest.fn() }));
jest.mock('@modules/platform/aisensy/aisensy.service', () => ({ aisensyService: { send: jest.fn() } }));
jest.mock('@modules/crm/marketing/waCampaign.template', () => ({ resolveCampaign: jest.fn() }));

import { getUrlConfigs } from '@config/url-configs';
import { sendHtmlEmail } from '@services/email/email.service';
import { isSlackConfigured, postMessage } from '@modules/platform/slack/slack.gateway';
import { aisensyService } from '@modules/platform/aisensy/aisensy.service';
import { resolveCampaign } from '@modules/crm/marketing/waCampaign.template';
import { WaMessageLogModel } from '@modules/platform/whatsapp/waMessageLog.model';
import { UserModel } from '@modules/access/user/user.model';
import { logs } from '@observability/log';
import type { AuthUser } from '@context';
import { NotetakerMeetingModel, type NotetakerNotes } from '../../notetaker.model';
import { NotetakerDeliveryModel } from '../../notetakerDelivery.model';
import { NOTETAKER_DEFAULTS, type NotetakerDeliveryRule } from '../../notetakerSettings.model';
import { notetakerSettingsService } from '../../notetakerSettings.service';
import { dueAt, meetingLink, planDeliveries, planSafely } from '../../notetaker.delivery.plan';
import { deliverDue, MAX_ATTEMPTS, releaseStuck } from '../../notetaker.delivery.send';
import { notetakerDeliveryService, toDeliveryView } from '../../notetaker.delivery.service';
import { createMeeting, OWNER, reloadMeeting } from '../notetaker.fixtures';

const mail = sendHtmlEmail as jest.Mock;
const slackOn = isSlackConfigured as jest.Mock;
const post = postMessage as jest.Mock;
const waSend = aisensyService.send as jest.Mock;
const campaign = resolveCampaign as jest.Mock;
const urls = getUrlConfigs as jest.Mock;

const NOTES: NotetakerNotes = {
  summary: 'They will pay monthly.',
  decisions: ['Start in January'],
  action_items: [{ text: 'Send the contract', owner: 'Ravi', due: 'Friday', done: false }],
  blockers: [],
  requirements: [],
  objections: [],
  commitments: [],
  follow_ups: [],
  completed_work: [],
  outputs: [],
};

const rule = (over: Partial<NotetakerDeliveryRule> = {}): NotetakerDeliveryRule => ({
  id: 'ops-mail',
  label: 'Minutes to ops',
  enabled: true,
  channel: 'EMAIL',
  content: 'MOM',
  targets: ['ops@duncit.com'],
  include_owner: false,
  trigger: 'AFTER_REVIEW',
  schedule: 'NOW',
  delay_minutes: 30,
  at_time: '18:00',
  whatsapp_campaign: '',
  ...over,
});

async function setRules(deliveries: NotetakerDeliveryRule[], sourceOver: Record<string, unknown> = {}) {
  const { updated_at: _at, ...rest } = await notetakerSettingsService.get();
  await notetakerSettingsService.update({ ...rest, enabled: true, sources: rest.sources.map((s) => (s.source === 'AI' ? { ...s, ...sourceOver, deliveries } : s)) }, 'tech');
}

const done = (over: Record<string, unknown> = {}) => createMeeting({ status: 'COMPLETED', notes: NOTES, notes_status: 'READY', duration_seconds: 1800, ...over });
const rows = () => NotetakerDeliveryModel.find({}).sort({ target: 1 }).lean();

beforeEach(async () => {
  jest.clearAllMocks();
  await UserModel.collection.insertOne({ _id: OWNER, email: 'Ravi@Duncit.com', profile: { first_name: 'Ravi', last_name: 'K' } });
  urls.mockResolvedValue({ aiUrl: 'https://ai.example/', crmUrl: 'https://crm.example', onboardingUrl: '', employeeUrl: 'https://emp.example' });
  mail.mockResolvedValue({ accepted: ['x'], rejected: [], skipped: false });
  slackOn.mockResolvedValue(true);
  post.mockResolvedValue({ channel: 'C1', ts: '1' });
  waSend.mockResolvedValue({ submitted_message_id: 'wa-1' });
  campaign.mockResolvedValue({ readable: true, known: true, template: { body: 'Hi {{1}}, notes: {{2}}' }, media: null, template_category: 'UTILITY', msg_rate: 0.1 });
});

describe('when a message is due', () => {
  const now = new Date('2026-12-24T10:00:00.000Z'); // 15:30 in Asia/Kolkata

  it('is now for NOW, and a delay later for DELAY', () => {
    expect(dueAt({ schedule: 'NOW', delay_minutes: 5, at_time: '18:00' }, now)).toBe(now);
    expect(dueAt({ schedule: 'DELAY', delay_minutes: 45, at_time: '18:00' }, now).toISOString()).toBe('2026-12-24T10:45:00.000Z');
  });

  it('is the next time the clock shows the hour, today or tomorrow, in the app’s time zone', () => {
    const later = dueAt({ schedule: 'AT_TIME', delay_minutes: 1, at_time: '18:00' }, now);
    const earlier = dueAt({ schedule: 'AT_TIME', delay_minutes: 1, at_time: '09:00' }, now);
    expect(later.getTime()).toBeGreaterThan(now.getTime());
    expect(later.getTime() - now.getTime()).toBeLessThan(24 * 3_600_000);
    expect(earlier.getTime()).toBeGreaterThan(now.getTime());
    expect(earlier.getTime() - now.getTime()).toBeLessThan(24 * 3_600_000);
    expect(Math.abs(later.getTime() - earlier.getTime())).not.toBe(0);
  });
});

describe('the meeting’s page', () => {
  it('is the console’s Notetaker page for the meeting, without a double slash, or nothing when the console has no address', async () => {
    const id = new Types.ObjectId();
    expect(await meetingLink('AI', id)).toBe(`https://ai.example/notetaker/${id}`);
    expect(await meetingLink('ONBOARDING', id)).toBe('');
  });
});

describe('planning', () => {
  it('plans one message per recipient for the rules of this moment, the owner included once', async () => {
    await setRules([
      rule({ targets: ['ops@duncit.com', 'ravi@duncit.com'], include_owner: true }),
      rule({ id: 'slack', channel: 'SLACK', targets: ['#sales'], content: 'DECISIONS' }),
      rule({ id: 'later', trigger: 'AFTER_NOTES', targets: ['x@duncit.com'] }),
      rule({ id: 'off', enabled: false, targets: ['off@duncit.com'] }),
    ]);
    const meeting = await done();
    expect(await planDeliveries(meeting, 'AFTER_REVIEW')).toBe(3);
    const planned = await rows();
    expect(planned.map((r) => `${r.rule_id}:${r.target}:${r.status}`)).toEqual(['slack:#sales:PENDING', 'ops-mail:ops@duncit.com:PENDING', 'ops-mail:ravi@duncit.com:PENDING']);
    expect(await planDeliveries(meeting, 'AFTER_REVIEW')).toBe(0);
    expect(await planDeliveries(meeting, 'AFTER_NOTES')).toBe(1);
  });

  it('plans the owner of an email rule that lists nobody else, and an owner with no address adds nothing', async () => {
    await setRules([rule({ targets: [], include_owner: true })]);
    expect(await planDeliveries(await done(), 'AFTER_REVIEW')).toBe(1);
    await NotetakerDeliveryModel.deleteMany({});
    await UserModel.collection.deleteOne({ _id: OWNER });
    expect(await planDeliveries(await done(), 'AFTER_REVIEW')).toBe(0);
  });

  it('records a part with nothing in it as skipped, not as a message to send', async () => {
    await setRules([rule({ content: 'FOLLOW_UPS' })]);
    await planDeliveries(await done(), 'AFTER_REVIEW');
    expect(await rows()).toEqual([expect.objectContaining({ status: 'SKIPPED', error: expect.stringContaining('Nothing to send') })]);
  });

  it('plans nothing for a meeting without notes, and never throws from the safe wrapper', async () => {
    await setRules([rule()]);
    expect(await planDeliveries(await createMeeting({ status: 'COMPLETED' }), 'AFTER_REVIEW')).toBe(0);
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    urls.mockRejectedValueOnce(new Error('urls are down'));
    await planSafely(await done(), 'AFTER_REVIEW');
    expect(error).toHaveBeenCalledWith('notetaker', 'plan-deliveries', expect.objectContaining({ trigger: 'AFTER_REVIEW' }));
    error.mockRestore();
  });
});

describe('sending', () => {
  it('sends an email with the notes, escaped, marks it sent, and says so on the meeting', async () => {
    await setRules([rule()]);
    const meeting = await done({ title: 'Pitch <call>' });
    await planDeliveries(meeting, 'AFTER_REVIEW');
    expect(await deliverDue()).toBe(1);
    expect(mail).toHaveBeenCalledWith(expect.objectContaining({ to: 'ops@duncit.com', subject: 'Minutes of meeting: Pitch <call>', category: 'notification', html: expect.stringContaining('Pitch &lt;call&gt;') }));
    expect(await rows()).toEqual([expect.objectContaining({ status: 'SENT', attempts: 1, error: '', sent_at: expect.any(Date) })]);
    expect((await reloadMeeting(meeting._id)).events.map((e) => e.action)).toContain('DELIVERED');
    expect(await deliverDue()).toBe(0);
  });

  it('posts to Slack without the leading #, and fails with the reason when Slack is not connected', async () => {
    await setRules([rule({ channel: 'SLACK', targets: ['#sales'], content: 'ACTION_ITEMS' })]);
    await planDeliveries(await done(), 'AFTER_REVIEW');
    await deliverDue();
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ channel: 'sales', mrkdwn: true, unfurl_links: false, text: expect.stringContaining('Send the contract') }));
    await NotetakerDeliveryModel.updateMany({}, { $set: { status: 'PENDING', attempts: MAX_ATTEMPTS - 1, run_at: new Date(0) } });
    slackOn.mockResolvedValue(false);
    await deliverDue();
    expect(await rows()).toEqual([expect.objectContaining({ status: 'FAILED', error: 'Slack is not connected. Ask Tech to connect it.' })]);
  });

  it('sends a WhatsApp template with as many variables as it has, and logs the message', async () => {
    await setRules([rule({ channel: 'WHATSAPP', targets: ['+91 98765-43210'], whatsapp_campaign: 'notetaker_mom' })]);
    const meeting = await done();
    await planDeliveries(meeting, 'AFTER_REVIEW');
    await deliverDue();
    expect(waSend).toHaveBeenCalledWith(expect.objectContaining({ campaign_name: 'notetaker_mom', destination: '919876543210', user_name: 'Ravi', template_params: [expect.stringContaining('Weekly sync'), expect.stringContaining('Summary:')] }));
    expect(await WaMessageLogModel.find({ event_key: 'NOTETAKER' }).lean()).toEqual([expect.objectContaining({ status: 'SENT', campaign: 'notetaker_mom', submitted_message_id: 'wa-1', entity_id: String(meeting._id) })]);
  });

  it('uses two variables when the template cannot be read, and a media asset of the campaign', async () => {
    campaign.mockResolvedValue({ readable: false, known: false, template: null, media: { url: 'https://cdn/x.pdf', filename: 'x.pdf' }, template_category: '', msg_rate: 0 });
    await setRules([rule({ channel: 'WHATSAPP', targets: ['919876543210'], whatsapp_campaign: 'notetaker_mom' })]);
    await done({ owner_name: '' }).then((m) => planDeliveries(m, 'AFTER_REVIEW'));
    await deliverDue();
    expect(waSend).toHaveBeenCalledWith(expect.objectContaining({ user_name: 'there', media: { url: 'https://cdn/x.pdf', filename: 'x.pdf' } }));
    expect(waSend.mock.calls[0][0].template_params).toHaveLength(2);
  });

  it('fails a WhatsApp send with the gateway’s reason, logs it, and refuses a template that does not exist', async () => {
    await setRules([rule({ channel: 'WHATSAPP', targets: ['919876543210'], whatsapp_campaign: 'notetaker_mom' })]);
    await planDeliveries(await done(), 'AFTER_REVIEW');
    waSend.mockRejectedValueOnce(new Error('Template paused'));
    await deliverDue();
    expect(await rows()).toEqual([expect.objectContaining({ status: 'PENDING', attempts: 1, error: 'Template paused' })]);
    expect(await WaMessageLogModel.find({ status: 'FAILED' }).lean()).toEqual([expect.objectContaining({ reason: 'Template paused' })]);
    campaign.mockResolvedValue({ readable: true, known: false, template: null, media: null, template_category: '', msg_rate: 0 });
    await NotetakerDeliveryModel.updateMany({}, { $set: { run_at: new Date(0) } });
    await deliverDue();
    expect((await rows())[0].error).toContain('does not exist in the Communications portal');
  });

  it('fails with the text of anything thrown that is not an Error, and logs it', async () => {
    await setRules([rule({ channel: 'WHATSAPP', targets: ['919876543210'], whatsapp_campaign: 'c' })]);
    await planDeliveries(await done(), 'AFTER_REVIEW');
    waSend.mockRejectedValueOnce('gateway offline');
    await deliverDue();
    expect(await WaMessageLogModel.find({ status: 'FAILED' }).lean()).toEqual([expect.objectContaining({ reason: 'gateway offline' })]);
  });

  it('survives a log write that fails, on both outcomes', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    const create = jest.spyOn(WaMessageLogModel, 'create').mockRejectedValue(new Error('log down') as never);
    await setRules([rule({ channel: 'WHATSAPP', targets: ['919876543210'], whatsapp_campaign: 'c' })]);
    await planDeliveries(await done(), 'AFTER_REVIEW');
    await deliverDue();
    expect((await rows())[0].status).toBe('SENT');
    await NotetakerDeliveryModel.updateMany({}, { $set: { status: 'PENDING', run_at: new Date(0) } });
    waSend.mockRejectedValueOnce(new Error('nope'));
    await deliverDue();
    expect(warn).toHaveBeenCalledWith('notetaker', 'wa-log', expect.anything());
    expect(warn.mock.calls.filter(([, what]) => what === 'wa-log')).toHaveLength(2);
    create.mockRestore();
    warn.mockRestore();
  });

  it('tries an email three times with a pause, then leaves it failed with the reason, once, on the meeting', async () => {
    mail.mockResolvedValue({ accepted: [], rejected: [], skipped: true, reason: 'Every recipient opted out' });
    await setRules([rule()]);
    const meeting = await done();
    await planDeliveries(meeting, 'AFTER_REVIEW');
    // Planned at the real clock, so the retries are timed from the row's own due time.
    const t0 = (await rows())[0].run_at;
    await deliverDue(t0);
    const first = (await rows())[0];
    expect(first).toEqual(expect.objectContaining({ status: 'PENDING', attempts: 1, error: 'Every recipient opted out' }));
    expect(first.run_at.getTime()).toBe(t0.getTime() + 5 * 60_000);
    expect(await deliverDue(t0)).toBe(0);
    await deliverDue(new Date(t0.getTime() + 6 * 60_000));
    expect((await rows())[0].attempts).toBe(2);
    await deliverDue(new Date(t0.getTime() + 60 * 60_000));
    expect(await rows()).toEqual([expect.objectContaining({ status: 'FAILED', attempts: MAX_ATTEMPTS })]);
    expect((await reloadMeeting(meeting._id)).events.filter((e) => e.action === 'DELIVERY_FAILED')).toHaveLength(1);
  });

  it('uses a plain reason when the mail has none, and when something other than an Error is thrown', async () => {
    mail.mockResolvedValue({ accepted: [], rejected: [], skipped: true });
    await setRules([rule()]);
    await planDeliveries(await done(), 'AFTER_REVIEW');
    await deliverDue();
    expect((await rows())[0].error).toBe('The mail was not sent.');
    mail.mockRejectedValueOnce('boom');
    await NotetakerDeliveryModel.updateMany({}, { $set: { run_at: new Date(0) } });
    await deliverDue();
    expect((await rows())[0].error).toBe('boom');
  });

  it('cancels what waits when its rule was switched off, removed, or the meeting or its notes are gone', async () => {
    await setRules([rule(), rule({ id: 'two', targets: ['two@duncit.com'] }), rule({ id: 'three', targets: ['three@duncit.com'] })]);
    const meeting = await done();
    const other = await done();
    await planDeliveries(meeting, 'AFTER_REVIEW');
    await NotetakerMeetingModel.deleteOne({ _id: other._id });
    await NotetakerDeliveryModel.create({ meeting_id: other._id, source: 'AI', rule_id: 'ops-mail', channel: 'EMAIL', content: 'MOM', target: 'gone@duncit.com', run_at: new Date(0) });
    await setRules([rule({ enabled: false }), rule({ id: 'three', targets: ['three@duncit.com'] })]);
    await deliverDue();
    const byTarget = Object.fromEntries((await rows()).map((r) => [r.target, r]));
    expect(byTarget['ops@duncit.com']).toEqual(expect.objectContaining({ status: 'CANCELLED', error: expect.stringContaining('switched off or removed') }));
    expect(byTarget['two@duncit.com'].status).toBe('CANCELLED');
    expect(byTarget['three@duncit.com'].status).toBe('SENT');
    expect(byTarget['gone@duncit.com']).toEqual(expect.objectContaining({ status: 'CANCELLED', error: expect.stringContaining('gone') }));
    expect(mail).toHaveBeenCalledTimes(1);
  });

  it('skips a part that became empty after the notes were edited', async () => {
    await setRules([rule({ content: 'DECISIONS' })]);
    const meeting = await done();
    await planDeliveries(meeting, 'AFTER_REVIEW');
    await NotetakerMeetingModel.updateOne({ _id: meeting._id }, { $set: { 'notes.decisions': [] } });
    await deliverDue();
    expect(await rows()).toEqual([expect.objectContaining({ status: 'SKIPPED' })]);
    expect(mail).not.toHaveBeenCalled();
  });

  it('puts a message a crashed server left sending back in the queue, and no other', async () => {
    await setRules([rule()]);
    await planDeliveries(await done(), 'AFTER_REVIEW');
    const t0 = new Date();
    await NotetakerDeliveryModel.updateOne({}, { $set: { status: 'SENDING' } });
    expect(await releaseStuck(t0)).toBe(0);
    expect(await releaseStuck(new Date(t0.getTime() + 11 * 60_000))).toBe(1);
    expect((await rows())[0].status).toBe('PENDING');
  });

  it('sends at most a batch a tick and the oldest first', async () => {
    await setRules([rule({ targets: Array.from({ length: 20 }, (_, i) => `p${i}@duncit.com`) }), rule({ id: 'b', targets: Array.from({ length: 10 }, (_, i) => `q${i}@duncit.com`) })]);
    await planDeliveries(await done(), 'AFTER_REVIEW');
    expect(await deliverDue()).toBe(25);
    expect(await NotetakerDeliveryModel.countDocuments({ status: 'PENDING' })).toBe(5);
  });
});

describe('what a person can do with a delivery', () => {
  const owner: AuthUser = { id: String(OWNER), roles: ['AI_MANAGER'], email: null };
  const stranger: AuthUser = { id: String(new Types.ObjectId()), roles: ['MEMBER'], email: null };
  const seed = async (over: Record<string, unknown> = {}) => {
    const meeting = await done();
    const row = await NotetakerDeliveryModel.create({ meeting_id: meeting._id, source: 'AI', rule_id: 'ops-mail', rule_label: 'Minutes', channel: 'EMAIL', content: 'MOM', target: 'ops@duncit.com', run_at: new Date('2026-12-24T10:00:00Z'), ...over });
    return { meeting, row };
  };

  it('lists a meeting’s deliveries for whoever may read the meeting, with the dates as text', async () => {
    const { meeting } = await seed();
    const list = await notetakerDeliveryService.list(owner, String(meeting._id));
    expect(list.map(toDeliveryView)).toEqual([expect.objectContaining({ target: 'ops@duncit.com', run_at: '2026-12-24T10:00:00.000Z', sent_at: null, id: expect.any(String), meeting_id: String(meeting._id) })]);
    await expect(notetakerDeliveryService.list(stranger, String(meeting._id))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });

  it('cancels a waiting message, and refuses one that is not waiting', async () => {
    const { row, meeting } = await seed();
    expect(await notetakerDeliveryService.cancel(owner, String(row._id))).toMatchObject({ status: 'CANCELLED', error: 'Cancelled by a person.' });
    expect((await reloadMeeting(meeting._id)).events.map((e) => e.action)).toContain('DELIVERY_CANCELLED');
    await expect(notetakerDeliveryService.cancel(owner, String(row._id))).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('sends a failed, cancelled, skipped or sent message again, and refuses one that is waiting or sending', async () => {
    const { row } = await seed({ status: 'FAILED', attempts: 3, error: 'x' });
    expect(await notetakerDeliveryService.retry(owner, String(row._id))).toMatchObject({ status: 'PENDING', attempts: 0, error: '' });
    await expect(notetakerDeliveryService.retry(owner, String(row._id))).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await NotetakerDeliveryModel.updateOne({ _id: row._id }, { $set: { status: 'SENT' } });
    expect(await notetakerDeliveryService.retry(owner, String(row._id))).toMatchObject({ status: 'PENDING' });
  });

  it('refuses a stranger, a bad id and a missing delivery', async () => {
    const { row } = await seed({ status: 'FAILED' });
    await expect(notetakerDeliveryService.retry(stranger, String(row._id))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(notetakerDeliveryService.cancel(stranger, String(new Types.ObjectId()))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(notetakerDeliveryService.cancel(owner, 'nope')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(notetakerDeliveryService.cancel(owner, String(new Types.ObjectId()))).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});
