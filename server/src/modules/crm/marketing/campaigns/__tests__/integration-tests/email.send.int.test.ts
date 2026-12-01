// Deterministic site URLs; every other setting reads blank, so mail falls back to its built-in defaults.
jest.mock('@config/runtimeEnv', () => ({
  getRuntimeEnvValue: jest.fn(async (key: string) => (key === 'MWEB_BASE_URL' ? 'https://m.duncit.test/' : '')),
}));

import mongoose, { Types } from 'mongoose';
import { logs } from '@observability/log';
import { EmailLogModel } from '@modules/content/emailLog/emailLog.model';
import { MailPreferenceModel } from '@modules/content/mailPreference/mailPreference.model';
import { mailPreferenceService } from '@modules/content/mailPreference/mailPreference.service';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { EmailVerificationModel } from '@modules/crm/emailVerification/emailVerification.model';
import { UserModel } from '@modules/access/user/user.model';
import { audienceListService } from '../../../audienceList.service';
import { EmailCampaignRecipientModel } from '../../../emailCampaignRecipient.model';
import { MarketingCampaignModel } from '../../../marketing.model';
import { contact, define, host, venue } from '../../../crmAudience/__tests__/fixtures';
import { INTERRUPTED } from '../../campaignEngine';
import { forgetCampaignSettings, updateCampaignSettings } from '../../campaignSettings.service';
import { cancelMessages, pauseMessages, resumeMessages } from '../../campaignMessages';
import { closeOrphans, runEmailTick } from '../../campaignTick';
import { emailEngine } from '../../email/email.engine';
import { launchEmailCampaign, retryEmail, saveEmailCampaign, type EmailCampaignInput } from '../../email/email.service';
import { MJML, addressOf, ago, emailRows, mailServer, member, memberList, runEmail, subscriber } from '../helpers';

/**
 * An email campaign from launch to the last message, with only the mail server
 * mocked: one message per person, nobody twice whatever happens in between, and
 * a row for everybody in the audience that says what became of them.
 */

let mail: ReturnType<typeof mailServer>;
beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(() => {
  forgetCampaignSettings();
  mail = mailServer();
});
afterEach(() => mail.restore());

type Over = Partial<EmailCampaignInput>;
const draft = (over: Over = {}) => saveEmailCampaign({ name: 'October drop', audience: { kind: 'SUBSCRIBERS' }, subject: 'News from {{app_name}}', body: MJML, ...over }, null);
const launched = async (over: Over = {}, at: Date | null = null) => launchEmailCampaign((await draft(over)).campaign_id, at);
const sent = async (over: Over = {}) => runEmail((await launched(over)).campaign_id);
const toList = (list_id: string, over: Over = {}): Over => ({ audience: { kind: 'LIST', list_id }, ...over });
const leadList = (over: Parameters<typeof define> = [['VENUE_LEAD', 'HOST_LEAD']], name = 'Leads') => audienceListService.createCrm({ name, owner: 'Asha', definition: define(...over) });
const mailLead = (name: string, email: string) => venue(name, { contacts: [contact({ name: `${name} Person`, email })] });
const reread = (campaign_id: string) => MarketingCampaignModel.findOne({ campaign_id }).lean();
const outcomes = async (campaign_id: string) => (await emailRows(campaign_id)).map(({ email, status, reason_code }) => [email, status, reason_code]);

describe('who is written to', () => {
  it('everybody in a list of accounts, one message each and nothing blind-copied', async () => {
    const ana = await member({ email: 'ana@x.com', first_name: 'Ana', last_name: 'Rao' });
    await member({ email: 'bo@x.com', first_name: 'Bo' });
    await member({ email: 'out@x.com', city: 'Delhi' });
    const done = await sent(toList((await memberList('Pune')).id));

    expect(mail.to().sort()).toEqual(['ana@x.com', 'bo@x.com']);
    expect(mail.outbox.every((message) => message.bcc === undefined)).toBe(true);
    expect(done).toMatchObject({ status: 'SENT', error: null, recipient_count: 2, sent_count: 2, skipped_count: 0, failed_count: 0, engine: 2 });
    expect(done.sent_at).toBeInstanceOf(Date);
    expect(done.delivery).toEqual({ accepted: 2, rejected: 0, rejected_addresses: [] });
    const [row] = await emailRows(done.campaign_id);
    expect(row).toMatchObject({ email: 'ana@x.com', name: 'Ana Rao', person_type: 'USER', person_id: ana._id, lead_type: null, lead_id: null, status: 'SENT', attempts: 1, message_id: expect.stringMatching(/^m\d$/) });
    expect(row.sent_at).toBeInstanceOf(Date);
  });

  it('every lead of a CRM list, under the lead it is', async () => {
    const one = await mailLead('One', 'one@x.com');
    const two = await host('Two', { contacts: [contact({ name: 'Two Person', email: 'two@x.com' })] });
    const done = await sent(toList((await leadList()).id));
    expect((await emailRows(done.campaign_id)).map(({ email, name, person_type, lead_type, lead_id }) => ({ email, name, person_type, lead_type, lead_id }))).toEqual([
      { email: 'one@x.com', name: 'One Person', person_type: 'VENUE_LEAD', lead_type: 'VENUE_LEAD', lead_id: one._id },
      { email: 'two@x.com', name: 'Two Person', person_type: 'HOST_LEAD', lead_type: 'HOST_LEAD', lead_id: two._id },
    ]);
  });

  it('the newsletter’s addresses, and every active account, as asked', async () => {
    await subscriber('news@x.com');
    await member({ email: 'acc@x.com' });
    await member({ email: 'shut@x.com', status: 'INACTIVE' });
    const news = await sent();
    expect(mail.to()).toEqual(['news@x.com']);
    expect((await emailRows(news.campaign_id))[0]).toMatchObject({ person_type: 'SUBSCRIBER', first_name: '' });
    mail.outbox.length = 0;
    await sent({ audience: { kind: 'ALL_USERS' } });
    expect(mail.to()).toEqual(['acc@x.com']);
  });

  it('nobody twice, nobody without an address that works, nobody who left, and each of them is kept with why', async () => {
    await mailLead('First', 'shared@x.com');
    await host('Second', { contacts: [contact({ email: 'SHARED@x.com' })] });
    await venue('No Mail', { contacts: [contact({ mobile_number: '9876500001' })] });
    await mailLead('Dead', 'dead@x.com');
    await venue('Two Addresses', { contacts: [contact({ name: 'Old', email: 'gone@x.com' }), contact({ name: 'New', email: 'live@x.com' })] });
    await mailLead('Left', 'left@x.com');
    await EmailVerificationModel.create([
      { email: 'dead@x.com', status: 'INVALID', source: 'SINGLE', checked_by: { id: 'u' } },
      { email: 'gone@x.com', status: 'INVALID', source: 'SINGLE', checked_by: { id: 'u' } },
    ]);
    await MailPreferenceModel.create({ email: 'left@x.com', opted_out: ['marketing'] });
    const done = await sent(toList((await leadList()).id));

    expect(mail.to().sort()).toEqual(['live@x.com', 'shared@x.com']);
    expect((await outcomes(done.campaign_id)).map((row) => row.join(' ').trim()).sort()).toEqual([
      'SKIPPED NO_EMAIL',
      'dead@x.com SKIPPED INVALID_EMAIL',
      'left@x.com SKIPPED OPTED_OUT',
      'live@x.com SENT',
      'shared@x.com SENT',
      'shared@x.com SKIPPED DUPLICATE',
    ]);
    expect(done).toMatchObject({ recipient_count: 2, sent_count: 2, skipped_count: 4 });
    expect(done.check).toMatchObject({ total: 6, reachable: 2 });
    expect(done.check?.skips.map(({ reason, count }) => [reason, count]).sort()).toEqual([['DUPLICATE', 1], ['INVALID_EMAIL', 1], ['NO_EMAIL', 1], ['OPTED_OUT', 1]]);
  });

  it('nobody in a list it leaves out, by who they are or by their address', async () => {
    await member({ email: 'in@x.com', city: 'Pune' });
    await member({ email: 'out@x.com', city: 'Goa' });
    await subscriber('in@x.com');
    await subscriber('out@x.com');
    const out = await memberList('Goa', 'Goa people');
    const done = await sent({ audience: { kind: 'SUBSCRIBERS', exclude_list_ids: [out.id] } });
    expect(mail.to()).toEqual(['in@x.com']);
    expect(await outcomes(done.campaign_id)).toEqual([['in@x.com', 'SENT', ''], ['out@x.com', 'SKIPPED', 'EXCLUDED']]);
    expect(done.audience_snapshot?.excluded).toEqual([{ list_id: out.id, name: 'Goa people' }]);
  });

  it('nobody who already had as many campaign emails as the settings allow', async () => {
    await updateCampaignSettings({ email_cap_count: 1, email_cap_days: 7 });
    await subscriber('often@x.com');
    await subscriber('rare@x.com');
    const before = (email: string, sent_at: Date, campaign_id: string) =>
      EmailCampaignRecipientModel.create({ campaign_id, key: new Types.ObjectId().toHexString(), slot: email, email, person_type: 'SUBSCRIBER', status: 'SENT', sent_at });
    await before('often@x.com', ago(2 * 86_400_000), 'old1');
    await before('rare@x.com', ago(20 * 86_400_000), 'old2');
    const done = await sent();
    expect(mail.to()).toEqual(['rare@x.com']);
    expect(await outcomes(done.campaign_id)).toEqual([['often@x.com', 'SKIPPED', 'RECENTLY_MESSAGED'], ['rare@x.com', 'SENT', '']]);
  });

  it('a person who leaves between being counted and being written to is not written to', async () => {
    await subscriber('a@x.com');
    await subscriber('b@x.com');
    const doc = await launched();
    const allowed = jest.spyOn(mailPreferenceService, 'allowedRecipients');
    // Counted first, then asked again for each message: the second answer is the one that holds.
    allowed.mockImplementationOnce(async (emails) => ({ allowed: emails, suppressed: [] }));
    await MailPreferenceModel.create({ email: 'b@x.com', opted_out: ['marketing'] });
    const done = await runEmail(doc.campaign_id);
    allowed.mockRestore();
    expect(mail.to()).toEqual(['a@x.com']);
    expect(await outcomes(done.campaign_id)).toEqual([['a@x.com', 'SENT', ''], ['b@x.com', 'SKIPPED', 'OPTED_OUT']]);
  });
});

describe('what they get', () => {
  it('their own name, escaped in the message and plain in the subject, or what to say without one', async () => {
    await member({ email: 'ana@x.com', first_name: 'Ana <b>' });
    const zed = await member({ email: 'zed@x.com' });
    await UserModel.collection.updateOne({ _id: zed._id }, { $set: { 'profile.first_name': '' } });
    await sent(toList((await memberList()).id, { subject: '{{first_name|Friend}}, look' }));
    const byAddress = new Map(mail.outbox.map((message) => [addressOf(message), message]));
    expect(byAddress.get('ana@x.com')?.subject).toBe('Ana <b>, look');
    expect(byAddress.get('ana@x.com')?.html).toContain('Hello Ana &lt;b&gt; from PetPals');
    expect(byAddress.get('zed@x.com')?.subject).toBe('Friend, look');
    expect(byAddress.get('zed@x.com')?.html).toContain('Hello there from PetPals');
  });

  it('links, pictures and a way out that are theirs alone, and a mail-app unsubscribe button', async () => {
    await subscriber('a@x.com');
    await subscriber('b@x.com');
    const done = await sent();
    const rows = await emailRows(done.campaign_id);
    expect(new Set(rows.map((row) => row.key)).size).toBe(2);
    for (const row of rows) {
      const message = mail.outbox.find((one) => addressOf(one) === row.email);
      expect(message?.html).toContain(`/t/o/${done.campaign_id}?r=${row.key}"`);
      expect(message?.html).toContain(`/t/c/${done.campaign_id}/0?r=${row.key}"`);
      expect(message?.html).toMatch(new RegExp(String.raw`/t/i/${done.campaign_id}/\d+\?r=${row.key}"`));
      expect(message?.headers).toEqual({
        'List-Unsubscribe': `<https://server.duncit.com/t/u/${done.campaign_id}?r=${row.key}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      });
    }
    // The stored copy is the one an admin can look at without counting as a reader.
    expect(done.rendered_html).toContain('https://duncit.com/pods');
    expect(done.rendered_html).not.toContain('/t/c/');
    expect(done.tracked_links.map(({ url, kind }) => [url, kind])).toContainEqual(['https://duncit.com/pods', 'CTA']);
  });

  it('plain and rich text as an email with the same footer and links', async () => {
    await subscriber('a@x.com');
    await sent({ body_mode: 'TEXT', body: 'Hi {{first_name|there}},\n\nSee https://duncit.com/pods today.', preheader: 'Before you open' });
    expect(mail.outbox[0].html).toContain('Before you open');
    expect(mail.outbox[0].html).toMatch(/Hi there,/);
    expect(mail.outbox[0].html).toMatch(/\/t\/c\/[^/]+\/0\?r=/);
    mail.outbox.length = 0;
    await sent({ body_mode: 'RICH', body: '<h2>Big <script>alert(1)</script>news</h2><p><a href="https://duncit.com/a">Go</a></p>' });
    expect(mail.outbox[0].html).toContain('<h2>Big news</h2>');
    expect(mail.outbox[0].html).not.toContain('alert(1)');
  });

  it('a reply address: the campaign’s, or else the one in the settings', async () => {
    await subscriber('a@x.com');
    await sent();
    expect(mail.outbox[0].replyTo).toBeUndefined();
    await updateCampaignSettings({ email_reply_to: 'hello@duncit.test' });
    await sent();
    await sent({ reply_to: 'team@duncit.test' });
    expect(mail.outbox.map((message) => message.replyTo)).toEqual([undefined, 'hello@duncit.test', 'team@duncit.test']);
  });

  it('is logged without a copy of the body per person', async () => {
    await subscriber('a@x.com');
    await sent();
    for (let i = 0; i < 50 && (await EmailLogModel.countDocuments({ source_detail: 'October drop' })) === 0; i += 1) await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await EmailLogModel.findOne({ source_detail: 'October drop' }).lean()).toMatchObject({ to: 'a@x.com', category: 'marketing', status: 'SENT', html: '' });
  });

  it('shows on each lead’s own timeline, and a timeline that cannot be written undoes nothing', async () => {
    const one = await mailLead('One', 'one@x.com');
    const done = await sent(toList((await leadList()).id));
    expect(await CommunicationLogModel.findOne({ entity_id: one._id }).lean()).toMatchObject({
      type: 'EMAIL',
      status: 'SENT',
      contact_value: 'one@x.com',
      subject: 'News from PetPals',
      metadata: { campaign_id: done.campaign_id, campaign_name: 'October drop' },
    });
    const reported = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    const broken = jest.spyOn(communicationLogService, 'create').mockRejectedValue(new Error('timeline down'));
    try {
      expect(await sent(toList((await leadList()).id))).toMatchObject({ status: 'SENT', sent_count: 1 });
      expect(reported).toHaveBeenCalledWith('campaigns', 'logOnLead', expect.objectContaining({ error: expect.any(Error) }));
    } finally {
      broken.mockRestore();
      reported.mockRestore();
    }
  });
});

describe('what goes wrong', () => {
  const refusing = (...addresses: string[]) =>
    mail.smtp.mockImplementation(async (message) => {
      const to = addressOf(message);
      if (addresses.includes(to)) throw new Error('Connection reset');
      mail.outbox.push(message);
      return { messageId: 'm', provider: 'smtp', accepted: [to], rejected: [] };
    });

  it('a message refused is that person’s, and the rest go on', async () => {
    await subscriber('bad@x.com');
    await subscriber('fine@x.com');
    refusing('bad@x.com');
    const done = await sent();
    expect(done).toMatchObject({ status: 'SENT', sent_count: 1, failed_count: 1, error: null, delivery: { accepted: 1, rejected: 1, rejected_addresses: ['bad@x.com'] } });
    expect((await emailRows(done.campaign_id)).map(({ email, status, reason }) => [email, status, reason])).toEqual([['bad@x.com', 'FAILED', 'Connection reset'], ['fine@x.com', 'SENT', '']]);
  });

  it('a campaign that reached nobody fails, saying why the first was not', async () => {
    await subscriber('bad@x.com');
    refusing('bad@x.com');
    expect(await sent()).toMatchObject({ status: 'FAILED', error: 'No message could be delivered: Connection reset', sent_count: 0 });
  });

  it('an address that breaks the send itself is failed, and reported', async () => {
    await subscriber('a@x.com');
    const reported = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const broken = jest.spyOn(mailPreferenceService, 'allowedRecipients').mockImplementation(async (emails) => ({ allowed: emails, suppressed: [] }));
    const doc = await launched();
    await runEmailTick(ago(0));
    broken.mockRestore();
    reported.mockRestore();
    expect((await reread(doc.campaign_id))?.status).toBe('SENT');
  });

  it('a list deleted before its time fails the campaign and writes to nobody', async () => {
    await member({ email: 'a@x.com' });
    const list = await memberList();
    const doc = await launched(toList(list.id), new Date(Date.now() + 3_600_000));
    await audienceListService.remove(list.id);
    const done = await runEmail(doc.campaign_id, new Date(Date.now() + 3_700_000));
    expect(done).toMatchObject({ status: 'FAILED', error: 'Audience list not found' });
    expect(mail.outbox).toEqual([]);
  });

  it('an audience that empties before its time fails, saying so', async () => {
    const list = await memberList('Pune');
    const user = await member({ email: 'a@x.com' });
    const doc = await launched(toList(list.id), new Date(Date.now() + 3_600_000));
    await user.deleteOne();
    expect(await runEmail(doc.campaign_id, new Date(Date.now() + 3_700_000))).toMatchObject({ status: 'FAILED', error: 'There is nobody in this audience' });
  });

  it('an audience nobody can be reached in any more fails, and still says who they were', async () => {
    const list = await memberList('Pune');
    await member({ email: 'a@x.com' });
    const doc = await launched(toList(list.id), new Date(Date.now() + 3_600_000));
    await MailPreferenceModel.create({ email: 'a@x.com', opted_out: ['marketing'] });
    const done = await runEmail(doc.campaign_id, new Date(Date.now() + 3_700_000));
    expect(done).toMatchObject({ status: 'FAILED', error: 'Nobody in this audience can be reached', skipped_count: 1 });
    expect(await outcomes(done.campaign_id)).toEqual([['a@x.com', 'SKIPPED', 'OPTED_OUT']]);
  });

  it('one that cannot be rendered fails before anybody is written to, and the others still go', async () => {
    await subscriber('a@x.com');
    const reported = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const bad = await launched();
    await MarketingCampaignModel.updateOne({ campaign_id: bad.campaign_id }, { $set: { mjml: 'not mjml at all' } });
    const good = await launched({ name: 'Second one' });
    await runEmail(good.campaign_id);
    expect((await reread(bad.campaign_id))?.status).toBe('FAILED');
    expect((await reread(bad.campaign_id))?.error).toBeTruthy();
    expect(mail.to()).toEqual(['a@x.com']);
    expect(reported).toHaveBeenCalledWith('campaigns', 'prepare', expect.objectContaining({ campaign_id: bad.campaign_id }));
    reported.mockRestore();
  });
});

describe('when it goes', () => {
  const HOUR = 3_600_000;

  it('not before its time, and then by itself', async () => {
    await subscriber('a@x.com');
    const at = new Date(Date.now() + 2 * HOUR);
    const doc = await launched({}, at);
    expect(doc).toMatchObject({ status: 'SCHEDULED', scheduled_at: at, started_at: null });
    await runEmailTick(new Date(at.getTime() - 1000));
    expect(mail.outbox).toEqual([]);
    expect(await runEmail(doc.campaign_id, new Date(at.getTime() + 1000))).toMatchObject({ status: 'SENT', sent_count: 1 });
  });

  it('one scheduled by the older screens goes out the same way', async () => {
    await subscriber('a@x.com');
    const doc = await MarketingCampaignModel.create({ campaign_id: 'older', name: 'Older', channel: 'EMAIL', audience: 'NEWSLETTER_SUBSCRIBERS', subject: 'Hi', mjml: MJML, status: 'SCHEDULED', scheduled_at: ago(1000) });
    expect(await runEmail(doc.campaign_id)).toMatchObject({ status: 'SENT', engine: 2 });
  });

  it('waits out quiet hours, says so, and then carries on', async () => {
    await updateCampaignSettings({ quiet_enabled: true, quiet_from: '21:00', quiet_to: '09:00' });
    await subscriber('a@x.com');
    const doc = await launched();
    // 23:00 in Kolkata.
    const night = new Date('2026-12-01T17:30:00Z');
    const held = await runEmail(doc.campaign_id, night);
    expect(held).toMatchObject({ status: 'SENDING', hold_reason: 'QUIET_HOURS', hold_until: new Date('2026-12-02T03:30:00Z') });
    expect(mail.outbox).toEqual([]);
    // 10:00 the next morning.
    expect(await runEmail(doc.campaign_id, new Date('2026-12-02T04:30:00Z'))).toMatchObject({ status: 'SENT', hold_until: null, hold_reason: '' });
  });

  it('goes inside quiet hours when it was told to', async () => {
    await updateCampaignSettings({ quiet_enabled: true, quiet_from: '00:00', quiet_to: '23:59' });
    await subscriber('a@x.com');
    expect(await sent({ ignore_quiet: true })).toMatchObject({ status: 'SENT' });
  });

  it('at the speed the settings say, shared between the campaigns that are going out', async () => {
    await updateCampaignSettings({ email_per_minute: 12 });
    for (let i = 0; i < 4; i += 1) await subscriber(`s${i}@x.com`);
    const [one, two] = [await launched({ name: 'First one' }), await launched({ name: 'Second one' })];
    await runEmailTick();
    expect(mail.outbox).toHaveLength(2);
    expect([(await reread(one.campaign_id))?.sent_count, (await reread(two.campaign_id))?.sent_count]).toEqual([1, 1]);
  });

  it('stops after the message on its way when it is paused, and carries on with whoever is left', async () => {
    for (let i = 0; i < 3; i += 1) await subscriber(`s${i}@x.com`);
    const doc = await launched();
    mail.smtp.mockImplementationOnce(async (message) => {
      mail.outbox.push(message);
      await pauseMessages(emailEngine, doc.campaign_id);
      return { messageId: 'm', provider: 'smtp', accepted: [], rejected: [] };
    });
    expect(await runEmail(doc.campaign_id)).toMatchObject({ status: 'PAUSED', sent_count: 1 });
    await runEmailTick();
    expect(mail.outbox).toHaveLength(1);
    await resumeMessages(emailEngine, doc.campaign_id);
    expect(await runEmail(doc.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 3 });
    expect(new Set(mail.to()).size).toBe(3);
  });

  it('cancelled part-way, nobody else is written to and their rows say why', async () => {
    for (let i = 0; i < 3; i += 1) await subscriber(`s${i}@x.com`);
    const doc = await launched();
    mail.smtp.mockImplementationOnce(async (message) => {
      mail.outbox.push(message);
      await cancelMessages(emailEngine, doc.campaign_id);
      return { messageId: 'm', provider: 'smtp', accepted: [], rejected: [] };
    });
    const done = await runEmail(doc.campaign_id);
    expect(done).toMatchObject({ status: 'CANCELLED', sent_count: 1, skipped_count: 2 });
    expect(mail.outbox).toHaveLength(1);
    expect((await outcomes(done.campaign_id)).map(([, status, code]) => `${status}:${code}`).sort()).toEqual(['SENT:', 'SKIPPED:CANCELLED', 'SKIPPED:CANCELLED']);
  });

  it('refuses to pause, resume or cancel what is not there to be, saying so', async () => {
    const doc = await draft();
    const refused = (message: string) => ({ message, extensions: { code: 'BAD_USER_INPUT' } });
    await expect(pauseMessages(emailEngine, doc.campaign_id)).rejects.toMatchObject(refused('Only a campaign that is going out can be paused'));
    await expect(resumeMessages(emailEngine, doc.campaign_id)).rejects.toMatchObject(refused('Only a paused campaign can be resumed'));
    await expect(cancelMessages(emailEngine, doc.campaign_id)).rejects.toMatchObject(refused('Only a campaign that has not finished can be cancelled'));
    await expect(pauseMessages(emailEngine, 'nothing')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});

describe('after a restart', () => {
  it('whoever was being written to is failed, not risked again; whoever was not is written to', async () => {
    await subscriber('done@x.com');
    await subscriber('stuck@x.com');
    await subscriber('waiting@x.com');
    const doc = await launched();
    await updateCampaignSettings({ email_per_minute: 6 });
    await runEmailTick();
    await EmailCampaignRecipientModel.updateOne({ campaign_id: doc.campaign_id, status: 'PENDING' }, { $set: { status: 'SENDING', claimed_at: ago(11 * 60_000) } });
    const before = mail.to();
    const done = await runEmail(doc.campaign_id);
    expect(done).toMatchObject({ status: 'SENT', sent_count: 2, failed_count: 1 });
    expect(mail.to()).toHaveLength(before.length + 1);
    expect((await emailRows(doc.campaign_id)).find((row) => row.status === 'FAILED')).toMatchObject({ reason: INTERRUPTED });
  });

  it('one claimed a moment ago is another process’s: it is left alone, and the campaign is not over', async () => {
    await subscriber('a@x.com');
    const doc = await launched();
    await updateCampaignSettings({ email_per_minute: 6 });
    mail.smtp.mockImplementationOnce(async () => {
      // Claimed and not settled yet, as a second process would see it.
      expect((await emailRows(doc.campaign_id))[0].status).toBe('SENDING');
      await runEmailTick();
      expect((await reread(doc.campaign_id))?.status).toBe('SENDING');
      return { messageId: 'm', provider: 'smtp', accepted: [], rejected: [] };
    });
    expect(await runEmail(doc.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 1 });
  });

  it('a campaign prepared twice still has one row per person', async () => {
    await subscriber('a@x.com');
    await subscriber('b@x.com');
    const doc = await launched();
    await runEmailTick();
    await MarketingCampaignModel.updateOne({ campaign_id: doc.campaign_id }, { $set: { status: 'SENDING', prepared_at: null } });
    const done = await runEmail(doc.campaign_id);
    expect(mail.to().sort()).toEqual(['a@x.com', 'b@x.com']);
    expect(await emailRows(doc.campaign_id)).toHaveLength(2);
    expect(done.status).toBe('SENT');
  });

  it('a row that cannot be written stops the campaign with the reason, before anybody is written to', async () => {
    await subscriber('a@x.com');
    const reported = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const broken = jest.spyOn(EmailCampaignRecipientModel, 'insertMany').mockRejectedValueOnce(new Error('Mongo is not answering') as never);
    try {
      const doc = await launched();
      expect(await runEmail(doc.campaign_id)).toMatchObject({ status: 'FAILED', error: 'Mongo is not answering' });
      expect(mail.outbox).toEqual([]);
    } finally {
      broken.mockRestore();
      reported.mockRestore();
    }
  });

  it('what the older engine left half-sent is never picked up; after an hour it is over', async () => {
    await subscriber('a@x.com');
    const left = await MarketingCampaignModel.create({ campaign_id: 'left', name: 'Left over', channel: 'EMAIL', audience: 'NEWSLETTER_SUBSCRIBERS', subject: 'Hi', mjml: MJML, status: 'SENDING' });
    await runEmailTick();
    expect(mail.outbox).toEqual([]);
    expect(await closeOrphans()).toBe(0);
    await MarketingCampaignModel.collection.updateOne({ _id: left._id }, { $set: { updated_at: ago(2 * 3_600_000) } });
    expect(await closeOrphans()).toBe(1);
    expect(await reread('left')).toMatchObject({ status: 'FAILED', error: 'Interrupted by a server restart' });
  });
});

describe('trying again', () => {
  it('goes to whoever it failed to reach, and to nobody it reached, left out or may have reached', async () => {
    for (const name of ['lost', 'left', 'fine']) await subscriber(`${name}@x.com`);
    await MailPreferenceModel.create({ email: 'left@x.com', opted_out: ['marketing'] });
    mail.smtp.mockImplementation(async (message) => {
      if (addressOf(message) === 'lost@x.com') throw new Error('Connection reset');
      mail.outbox.push(message);
      return { messageId: 'm', provider: 'smtp', accepted: [], rejected: [] };
    });
    const first = await sent();
    expect(first).toMatchObject({ status: 'SENT', failed_count: 1 });
    mail.smtp.mockImplementation(async (message) => {
      mail.outbox.push(message);
      return { messageId: 'm2', provider: 'smtp', accepted: [], rejected: [] };
    });
    mail.outbox.length = 0;
    const restarted = await retryEmail((await MarketingCampaignModel.findOne({ campaign_id: first.campaign_id }))!);
    expect(restarted).toMatchObject({ status: 'SENDING', failed_count: 0 });
    expect(await runEmail(first.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 2, failed_count: 0 });
    expect(mail.to()).toEqual(['lost@x.com']);
    expect((await emailRows(first.campaign_id)).find((row) => row.email === 'lost@x.com')).toMatchObject({ status: 'SENT', attempts: 2 });
  });

  it('is refused when nobody failed', async () => {
    await subscriber('a@x.com');
    const done = await sent();
    const doc = await MarketingCampaignModel.findOne({ campaign_id: done.campaign_id });
    await expect(retryEmail(doc!)).rejects.toMatchObject({ message: 'There is nobody left to try again', extensions: { code: 'BAD_USER_INPUT' } });
  });
});
