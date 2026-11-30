// Deterministic site URLs; every other setting reads blank, so mail falls back to its built-in defaults.
jest.mock('@config/runtimeEnv', () => ({
  getRuntimeEnvValue: jest.fn(async (key: string) => (key === 'MWEB_BASE_URL' ? 'https://m.duncit.test/' : '')),
}));

import express from 'express';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { SmtpProvider } from '@services/email/email.provider';
import { settingsService } from '@modules/platform/settings/settings.service';
import { MailPreferenceModel } from '@modules/content/mailPreference/mailPreference.model';
import { verifyMailPreferenceToken } from '@modules/content/mailPreference/mailPreference.token';
import { logs } from '@observability/log';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { EmailVerificationModel } from '@modules/crm/emailVerification/emailVerification.model';
import { UserModel } from '@modules/access/user/user.model';
import { audienceListService } from '../../audienceList.service';
import { EmailCampaignRecipientModel } from '../../emailCampaignRecipient.model';
import { MarketingCampaignModel } from '../../marketing.model';
import { marketingService } from '../../marketing.service';
import { buildCampaignTrackingRouter } from '../../tracking.router';
import { campaignTrackingService } from '../../tracking.service';
import { contact, define, host, venue } from '../../crmAudience/__tests__/fixtures';

/**
 * An email campaign to a list of CRM leads, with only the mail server mocked:
 * one message per lead, each with its own links and its own way out, never sent
 * twice, and a row for whatever happened to each.
 */

const MJML = `<mjml><mj-body><mj-section><mj-column>
  <mj-text>Hello from {{app_name}}</mj-text>
  <mj-button href="https://duncit.com/pods">See pods</mj-button>
  <mj-text><a href="https://m.duncit.test/unsubscribe">Stop these</a></mj-text>
  <mj-image src="https://cdn.duncit.test/a.png" />
</mj-column></mj-section></mj-body></mjml>`;

interface Sent {
  to: string | string[];
  bcc?: string[];
  subject: string;
  html: string;
}
const outbox: Sent[] = [];
let smtp: jest.SpyInstance;
let branding: jest.SpyInstance;

const realSetTimeout = globalThis.setTimeout;
const pause = (ms: number) => new Promise((resolve) => realSetTimeout(resolve, ms));
const addressOf = (mail: Sent) => [mail.to].flat()[0];

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(() => {
  outbox.length = 0;
  branding = jest.spyOn(settingsService, 'getBranding').mockResolvedValue({ app_name: 'PetPals' } as never);
  smtp = jest.spyOn(SmtpProvider.prototype, 'send').mockImplementation(async (mail) => {
    outbox.push(mail as Sent);
    return { messageId: 'm', provider: 'smtp', accepted: [mail.to].flat(), rejected: [] };
  });
});
afterEach(() => {
  smtp.mockRestore();
  branding.mockRestore();
});

const listOf = (over: Parameters<typeof define> = [['VENUE_LEAD', 'HOST_LEAD']]) =>
  audienceListService.createCrm({ name: 'Leads', owner: 'Asha', definition: define(...over) });

const campaign = (audience_list_id: string, over: Record<string, unknown> = {}) =>
  marketingService.create({ name: 'Lead mail', channel: 'EMAIL', audience: 'AUDIENCE_LIST', audience_list_id, subject: 'Venue offer', mjml: MJML, ...over });

/** The send walks on after the request that started it — wait for it to land. */
async function finished(campaignId: string) {
  for (let i = 0; i < 250; i += 1) {
    const doc = await MarketingCampaignModel.findOne({ campaign_id: campaignId }).lean();
    if (doc && doc.status !== 'SENDING') return doc;
    await pause(20);
  }
  throw new Error(`campaign ${campaignId} never finished`);
}

const rows = (campaign_id: string) => EmailCampaignRecipientModel.find({ campaign_id }).sort({ email: 1 }).lean();
const mail = (name: string, email: string) => venue(name, { contacts: [contact({ name: `${name} Person`, email })] });

describe('sending', () => {
  it('writes to every lead on its own, and keeps what happened to each', async () => {
    const one = await mail('One', 'one@x.com');
    const two = await host('Two', { contacts: [contact({ name: 'Two Person', email: 'two@x.com' })] });
    await venue('No Mail');
    const { id } = await listOf();

    const started = await campaign(id);
    // The request does not wait for the list to be walked.
    expect(started).toMatchObject({ status: 'SENDING', recipient_count: 2, error: null });
    const done = await finished(started.campaign_id);

    expect(done).toMatchObject({ status: 'SENT', recipient_count: 2, error: null, delivery: { accepted: 2, rejected: 0 } });
    expect(done.sent_at).toBeInstanceOf(Date);
    expect(outbox.map((sent) => [sent.to, sent.bcc])).toEqual([
      [['one@x.com'], undefined],
      [['two@x.com'], undefined],
    ]);
    expect((await rows(started.campaign_id)).map(({ email, name, lead_type, lead_id, status, reason }) => ({ email, name, lead_type, lead_id, status, reason }))).toEqual([
      { email: 'one@x.com', name: 'One Person', lead_type: 'VENUE_LEAD', lead_id: one._id, status: 'SENT', reason: '' },
      { email: 'two@x.com', name: 'Two Person', lead_type: 'HOST_LEAD', lead_id: two._id, status: 'SENT', reason: '' },
    ]);
  });

  it('fills the subject’s variables, exactly as a campaign to members does', async () => {
    await mail('One', 'one@x.com');
    const { id } = await listOf();
    const started = await campaign(id, { subject: 'News from {{app_name}}' });
    await finished(started.campaign_id);
    expect(outbox.map((sent) => sent.subject)).toEqual(['News from PetPals']);
  });

  it('gives each lead links of their own, and stores a copy that counts nothing', async () => {
    await mail('One', 'one@x.com');
    await mail('Two', 'two@x.com');
    const { id } = await listOf();
    const started = await campaign(id);
    const done = await finished(started.campaign_id);

    const stored = await rows(started.campaign_id);
    expect(new Set(stored.map((row) => row.key)).size).toBe(2);
    for (const row of stored) {
      const html = outbox.find((sent) => addressOf(sent) === row.email)?.html ?? '';
      expect(html).toContain('Hello from PetPals');
      expect(html).toContain(`/t/o/${started.campaign_id}?r=${row.key}"`);
      expect(html).toContain(`/t/c/${started.campaign_id}/0?r=${row.key}"`);
      expect(html).toMatch(new RegExp(`/t/i/${started.campaign_id}/\\d+\\?r=${row.key}"`));
      const other = stored.find((one) => one.email !== row.email);
      expect(html).not.toContain(other?.key);
    }
    expect(done.rendered_html).toContain('https://duncit.com/pods');
    expect(done.rendered_html).not.toContain('/t/c/');
  });

  it('shows on each lead it reached, as an email it was sent', async () => {
    const one = await mail('One', 'one@x.com');
    const { id } = await listOf();
    const started = await campaign(id);
    await finished(started.campaign_id);
    const [entry] = await CommunicationLogModel.find({ entity_type: 'VENUE_LEAD', entity_id: one._id }).lean();
    expect(entry).toMatchObject({
      type: 'EMAIL',
      status: 'SENT',
      contact_name: 'One Person',
      contact_value: 'one@x.com',
      subject: 'Venue offer',
      metadata: { campaign_id: started.campaign_id, campaign_name: 'Lead mail' },
    });
  });

  it('writes to an address once, however many leads share it, and never to one that does not exist', async () => {
    await mail('First', 'shared@x.com');
    await host('Second', { contacts: [contact({ email: 'SHARED@x.com' })] });
    await mail('Dead', 'dead@x.com');
    await EmailVerificationModel.create({ email: 'dead@x.com', status: 'INVALID', source: 'SINGLE', checked_by: { id: 'u' } });
    const { id } = await listOf();
    const started = await campaign(id);
    const done = await finished(started.campaign_id);
    expect(outbox.map(addressOf)).toEqual(['shared@x.com']);
    expect(done).toMatchObject({ status: 'SENT', recipient_count: 1 });
    expect((await rows(started.campaign_id)).map((row) => row.email)).toEqual(['shared@x.com']);
  });

  it('writes to a lead on its next address when the first does not exist', async () => {
    await venue('Two Addresses', { contacts: [contact({ name: 'Old', email: 'dead@x.com' }), contact({ name: 'New', email: 'live@x.com' })] });
    await EmailVerificationModel.create({ email: 'dead@x.com', status: 'INVALID', source: 'SINGLE', checked_by: { id: 'u' } });
    const { id } = await listOf();
    const started = await campaign(id);
    await finished(started.campaign_id);
    expect(outbox.map(addressOf)).toEqual(['live@x.com']);
    expect((await rows(started.campaign_id)).map(({ email, name }) => [email, name])).toEqual([['live@x.com', 'New']]);
  });

  it('skips whoever opted out, says so, and counts them as neither sent nor refused', async () => {
    const left = await mail('Left', 'left@x.com');
    await mail('In', 'in@x.com');
    await MailPreferenceModel.create({ email: 'left@x.com', opted_out: ['marketing'] });
    const { id } = await listOf();
    const started = await campaign(id);
    const done = await finished(started.campaign_id);

    expect(outbox.map(addressOf)).toEqual(['in@x.com']);
    expect(done).toMatchObject({ status: 'SENT', recipient_count: 2, delivery: { accepted: 1, rejected: 0 } });
    expect((await rows(started.campaign_id)).map(({ email, status, reason }) => [email, status, reason])).toEqual([
      ['in@x.com', 'SENT', ''],
      ['left@x.com', 'SKIPPED', 'Every recipient opted out of marketing email'],
    ]);
    // Nothing was sent, so nothing is on the lead.
    expect(await CommunicationLogModel.countDocuments({ entity_id: left._id })).toBe(0);
  });

  it('fails a campaign everybody it reached had opted out of', async () => {
    await mail('Left', 'left@x.com');
    await MailPreferenceModel.create({ email: 'left@x.com', opted_out: ['marketing'] });
    const { id } = await listOf();
    const started = await campaign(id);
    expect(await finished(started.campaign_id)).toMatchObject({ status: 'FAILED', error: 'No message could be delivered', delivery: { accepted: 0, rejected: 0 } });
  });

  it('records a refusal against the lead it happened to, and goes on to the next', async () => {
    const bad = await mail('Bad', 'bad@x.com');
    await mail('Thrown', 'thrown@x.com');
    await mail('Fine', 'fine@x.com');
    smtp.mockImplementation(async (sent: Sent) => {
      const to = addressOf(sent);
      if (to === 'thrown@x.com') throw new Error('Connection reset');
      return to === 'bad@x.com' ? { messageId: '', provider: 'smtp', accepted: [], rejected: [to] } : { messageId: 'm', provider: 'smtp', accepted: [to], rejected: [] };
    });
    const { id } = await listOf();
    const started = await campaign(id);
    const done = await finished(started.campaign_id);
    expect(done).toMatchObject({ status: 'SENT', recipient_count: 3, delivery: { accepted: 1, rejected: 2 } });
    const outcome = (await rows(started.campaign_id)).map(({ email, status }) => [email, status]);
    expect(outcome).toEqual([
      ['bad@x.com', 'FAILED'],
      ['fine@x.com', 'SENT'],
      ['thrown@x.com', 'FAILED'],
    ]);
    expect((await rows(started.campaign_id)).find((row) => row.email === 'thrown@x.com')?.reason).toBe('Connection reset');
    expect(await CommunicationLogModel.countDocuments({ entity_id: bad._id })).toBe(0);
  });

  it('a list with nobody to write to fails at once, saying why', async () => {
    await venue('No Mail', { contacts: [contact({ mobile_number: '9876500001' })] });
    const { id } = await listOf();
    expect(await campaign(id)).toMatchObject({ status: 'FAILED', error: 'No recipients found for selected audience' });
    expect(outbox).toEqual([]);
  });

  it('a campaign whose list was deleted before it was sent fails, and writes to nobody', async () => {
    await mail('One', 'one@x.com');
    const { id } = await listOf();
    const scheduled = await campaign(id, { scheduled_at: new Date(Date.now() + 3_600_000).toISOString() });
    expect(scheduled.status).toBe('SCHEDULED');
    await audienceListService.remove(id);
    expect(await marketingService.send(scheduled.campaign_id)).toMatchObject({ status: 'FAILED', error: 'Audience list not found' });
    expect(outbox).toEqual([]);
    // Do not leave the live timer behind for later suites.
    await marketingService.remove(scheduled.campaign_id);
  });

  it('a campaign to a list of members still goes out bcc’d, with no row per person', async () => {
    await UserModel.create({ auth: { email: 'member@x.com' }, profile: { first_name: 'Ana', city: 'Pune' }, metadata: { status: 'ACTIVE', role_keys: ['USER'] } });
    const list = await audienceListService.create({ name: 'Members', owner: 'Asha' });
    const sent = await campaign(list.id);
    expect(sent).toMatchObject({ status: 'SENT', recipient_count: 1 });
    expect(outbox[0].bcc).toEqual(['member@x.com']);
    expect(outbox[0].html).not.toContain('?r=');
    expect(await EmailCampaignRecipientModel.countDocuments()).toBe(0);
    expect((await marketingService.recipientsTable(sent.campaign_id, true)).total).toBe(0);
  });
});

describe('when something behind the send breaks', () => {
  it('a recipient that cannot be claimed stops the send with the reason, before anybody is written to', async () => {
    await mail('One', 'one@x.com');
    const { id } = await listOf();
    const broken = jest.spyOn(EmailCampaignRecipientModel, 'create').mockRejectedValue(new Error('Mongo is not answering'));
    try {
      const started = await campaign(id);
      expect(await finished(started.campaign_id)).toMatchObject({ status: 'FAILED', error: 'Mongo is not answering' });
      expect(outbox).toEqual([]);
    } finally {
      broken.mockRestore();
    }
  });

  it('a timeline that cannot be written to does not undo a message that went out', async () => {
    await mail('One', 'one@x.com');
    const { id } = await listOf();
    const broken = jest.spyOn(communicationLogService, 'create').mockRejectedValue(new Error('timeline down'));
    try {
      const started = await campaign(id);
      expect(await finished(started.campaign_id)).toMatchObject({ status: 'SENT', delivery: { accepted: 1, rejected: 0 } });
      expect((await rows(started.campaign_id)).map((row) => row.status)).toEqual(['SENT']);
    } finally {
      broken.mockRestore();
    }
  });

  it('a campaign deleted while it is being sent is reported, and not brought back', async () => {
    await mail('One', 'one@x.com');
    const { id } = await listOf();
    const reported = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    smtp.mockImplementation(async (sent: Sent) => {
      outbox.push(sent);
      await MarketingCampaignModel.deleteMany({});
      return { messageId: 'm', provider: 'smtp', accepted: [addressOf(sent)], rejected: [] };
    });
    try {
      const started = await campaign(id);
      const said = () => reported.mock.calls.filter(([component, operation]) => component === 'marketing' && operation === 'runLeadSend');
      for (let i = 0; i < 250 && said().length === 0; i += 1) await pause(20);
      expect(said()).toEqual([['marketing', 'runLeadSend', { error: expect.any(Error), campaign_id: started.campaign_id }]]);
      expect(outbox).toHaveLength(1);
      expect(await MarketingCampaignModel.countDocuments()).toBe(0);
    } finally {
      reported.mockRestore();
    }
  });
});

describe('sending a failed campaign again', () => {
  it('goes to whoever it did not reach, and to nobody it reached, refused or may have reached', async () => {
    const lost = await mail('Lost', 'lost@x.com');
    const left = await mail('Left', 'left@x.com');
    const unsure = await mail('Unsure', 'unsure@x.com');
    await MailPreferenceModel.create({ email: 'left@x.com', opted_out: ['marketing'] });
    smtp.mockRejectedValueOnce(new Error('Connection reset'));
    const { id } = await listOf();
    const doc = await MarketingCampaignModel.create({
      campaign_id: new mongoose.Types.ObjectId().toHexString(),
      name: 'Lead mail',
      channel: 'EMAIL',
      audience: 'AUDIENCE_LIST',
      audience_list_id: id,
      subject: 'Venue offer',
      mjml: MJML,
      status: 'FAILED',
      error: 'No message could be delivered',
    });
    const before = (email: string, lead_id: unknown, status: string) =>
      EmailCampaignRecipientModel.create({ campaign_id: doc.campaign_id, key: new mongoose.Types.ObjectId().toHexString(), email, lead_type: 'VENUE_LEAD', lead_id, status });
    await before('lost@x.com', lost._id, 'FAILED');
    await before('left@x.com', left._id, 'SKIPPED');
    await before('unsure@x.com', unsure._id, 'SENDING');

    // The mail server refuses once more: the campaign fails again, and can be sent again.
    expect(await marketingService.send(doc.campaign_id)).toMatchObject({ status: 'SENDING' });
    expect(await finished(doc.campaign_id)).toMatchObject({ status: 'FAILED' });
    expect(outbox).toEqual([]);

    await marketingService.send(doc.campaign_id);
    expect(await finished(doc.campaign_id)).toMatchObject({ status: 'SENT', error: null });
    expect(outbox.map(addressOf)).toEqual(['lost@x.com']);
    expect((await rows(doc.campaign_id)).map(({ email, status }) => [email, status])).toEqual([
      ['left@x.com', 'SKIPPED'],
      ['lost@x.com', 'SENT'],
      ['unsure@x.com', 'SENDING'],
    ]);
  });
});

describe('after a restart', () => {
  const interrupted = async (over: Record<string, unknown> = {}) => {
    const { id } = await listOf();
    return MarketingCampaignModel.create({
      campaign_id: new mongoose.Types.ObjectId().toHexString(),
      name: 'Lead mail',
      channel: 'EMAIL',
      audience: 'AUDIENCE_LIST',
      audience_list_id: id,
      subject: 'Venue offer',
      mjml: MJML,
      status: 'SENDING',
      rendered_html: '<html><body><a href="https://duncit.com/pods">See pods</a></body></html>',
      ...over,
    });
  };
  const claimed = (campaign_id: string, email: string, lead_id: unknown, status: string) =>
    EmailCampaignRecipientModel.create({ campaign_id, key: new mongoose.Types.ObjectId().toHexString(), email, lead_type: 'VENUE_LEAD', lead_id, status });

  it('carries on where it stopped: nobody is written to twice, and one caught mid-send is not risked', async () => {
    const done = await mail('Done', 'done@x.com');
    const stuck = await mail('Stuck', 'stuck@x.com');
    await mail('Waiting', 'waiting@x.com');
    const doc = await interrupted({ subject: 'News from {{app_name}}' });
    await claimed(doc.campaign_id, 'done@x.com', done._id, 'SENT');
    await claimed(doc.campaign_id, 'stuck@x.com', stuck._id, 'SENDING');

    await marketingService.resumeSchedules();
    const after = await finished(doc.campaign_id);

    expect(outbox.map((sent) => [addressOf(sent), sent.subject])).toEqual([['waiting@x.com', 'News from PetPals']]);
    const row = (await rows(doc.campaign_id)).find((one) => one.email === 'waiting@x.com');
    expect(outbox[0].html).toContain(`/t/c/${doc.campaign_id}/0?r=${row?.key}"`);
    // What an earlier run sent counts; what it left half-done is not called delivered.
    expect(after).toMatchObject({ status: 'SENT', recipient_count: 3, delivery: { accepted: 2, rejected: 1 } });
  });

  it('a second restart of a finished send writes to nobody', async () => {
    await mail('One', 'one@x.com');
    const doc = await interrupted();
    await marketingService.resumeSchedules();
    await finished(doc.campaign_id);
    await marketingService.resumeSchedules();
    await pause(50);
    expect(outbox).toHaveLength(1);
  });

  it('leaves a half-sent campaign to members, and one that never got as far as a message, alone', async () => {
    await mail('One', 'one@x.com');
    const members = await audienceListService.create({ name: 'Members', owner: 'Asha' });
    await interrupted({ audience_list_id: members.id });
    await interrupted({ rendered_html: '' });
    await marketingService.resumeSchedules();
    await pause(50);
    expect(outbox).toEqual([]);
  });
});

describe('what each lead did with it', () => {
  const app = express().use('/t', buildCampaignTrackingRouter());

  async function sentTo(...emails: string[]) {
    for (const email of emails) await mail(email.split('@')[0], email);
    const { id } = await listOf();
    const { campaign_id } = await campaign(id);
    const done = await finished(campaign_id);
    const stored = new Map((await rows(campaign_id)).map((row) => [row.email, row]));
    const links = done.tracked_links.map((link) => ({ url: link.url, kind: link.kind }));
    return { campaign_id, links, keyOf: (email: string) => stored.get(email)?.key ?? '' };
  }
  const row = (email: string) => EmailCampaignRecipientModel.findOne({ email }).lean();
  const reread = (campaign_id: string) => MarketingCampaignModel.findOne({ campaign_id }).lean();

  it('an open is that lead’s, once, and still one of the campaign’s', async () => {
    const { campaign_id, keyOf } = await sentTo('one@x.com', 'two@x.com');
    await request(app).get(`/t/o/${campaign_id}`).query({ r: keyOf('one@x.com') }).expect(200).expect('Content-Type', 'image/gif');
    const first = (await row('one@x.com'))?.opened_at;
    expect(first).toBeInstanceOf(Date);
    await pause(5);
    await request(app).get(`/t/o/${campaign_id}`).query({ r: keyOf('one@x.com') });

    expect((await row('one@x.com'))?.opened_at).toEqual(first);
    expect((await row('two@x.com'))?.opened_at).toBeNull();
    expect((await reread(campaign_id))?.open_count).toBe(2);
  });

  it('a picture loading is an open, and a click is both', async () => {
    const { campaign_id, keyOf } = await sentTo('one@x.com', 'two@x.com');
    await request(app).get(`/t/i/${campaign_id}/0`).query({ r: keyOf('one@x.com') }).expect(302);
    expect(await row('one@x.com')).toMatchObject({ opened_at: expect.any(Date), clicked_at: null });

    await request(app).get(`/t/c/${campaign_id}/0`).query({ r: keyOf('two@x.com') }).expect(302).expect('Location', 'https://duncit.com/pods');
    expect(await row('two@x.com')).toMatchObject({ opened_at: expect.any(Date), clicked_at: expect.any(Date) });
  });

  it('a key that is not one, or is another campaign’s, marks nobody and still works for the reader', async () => {
    const { campaign_id, keyOf } = await sentTo('one@x.com');
    const key = keyOf('one@x.com');
    for (const r of ['guess', 'x'.repeat(65), '']) {
      await request(app).get(`/t/o/${campaign_id}`).query({ r }).expect(200);
      await request(app).get(`/t/c/${campaign_id}/0`).query({ r }).expect(302);
    }
    await request(app).get(`/t/o/${campaign_id}?r=${key}&r=${key}`).expect(200);
    await request(app).get(`/t/o/another-campaign`).query({ r: key }).expect(200);
    await request(app).get(`/t/c/${campaign_id}/99`).query({ r: key }).expect(404);
    expect(await row('one@x.com')).toMatchObject({ opened_at: null, clicked_at: null });
  });

  it('a count that cannot be kept never breaks the reader’s email', async () => {
    const reported = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const open = jest.spyOn(campaignTrackingService, 'recordOpen').mockRejectedValue(new Error('down'));
    const image = jest.spyOn(campaignTrackingService, 'recordImageLoad').mockRejectedValue(new Error('down'));
    try {
      await request(app).get('/t/o/c1').query({ r: 'k' }).expect(200).expect('Content-Type', 'image/gif');
      await request(app).get('/t/i/c1/0').query({ r: 'k' }).expect(200).expect('Content-Type', 'image/gif');
      expect(reported.mock.calls.map(([component, operation]) => [component, operation])).toEqual([
        ['campaignTracking', 'recordOpen'],
        ['campaignTracking', 'recordImageLoad'],
      ]);
    } finally {
      open.mockRestore();
      image.mockRestore();
      reported.mockRestore();
    }
  });

  it('their way out is one click: the link knows who it is for and which campaign it was in', async () => {
    const { campaign_id, links, keyOf } = await sentTo('one@x.com', 'two@x.com');
    const index = links.findIndex((link) => link.kind === 'UNSUBSCRIBE');
    expect(index).toBeGreaterThanOrEqual(0);

    const own = await request(app).get(`/t/c/${campaign_id}/${index}`).query({ r: keyOf('one@x.com') }).expect(302);
    // Asking to leave is reading the message, not being interested in it.
    expect(await row('one@x.com')).toMatchObject({ opened_at: expect.any(Date), clicked_at: null });
    const url = new URL(own.headers.location);
    expect(`${url.origin}${url.pathname}`).toBe('https://m.duncit.test/unsubscribe');
    expect(verifyMailPreferenceToken(url.searchParams.get('e') ?? '', url.searchParams.get('t') ?? '')).toBe('one@x.com');
    expect(url.searchParams.get('r')).toBe(`campaign:${campaign_id}`);

    // Forwarded on without the key, it is the plain page that asks who is leaving.
    const forwarded = await request(app).get(`/t/c/${campaign_id}/${index}`).expect(302);
    expect(forwarded.headers.location).toBe(links[index].url);
    expect(new URL(forwarded.headers.location).searchParams.get('e')).toBeNull();
  });
});

describe('the recipients of a campaign', () => {
  const at = new Date('2026-11-01T10:00:00Z');
  beforeEach(() =>
    EmailCampaignRecipientModel.create([
      { campaign_id: 'c1', key: 'k1', email: 'asha@x.com', name: 'Asha', lead_type: 'VENUE_LEAD', lead_id: new Types.ObjectId(), status: 'SENT', opened_at: at, clicked_at: at },
      { campaign_id: 'c1', key: 'k2', email: 'bina@x.com', name: 'Bina', lead_type: 'HOST_LEAD', lead_id: new Types.ObjectId(), status: 'SKIPPED', reason: 'Opted out' },
      { campaign_id: 'c2', key: 'k3', email: 'other@x.com', name: 'Other', lead_type: 'HOST_LEAD', lead_id: new Types.ObjectId(), status: 'SENT' },
    ])
  );

  it('are that campaign’s alone, in full or masked', async () => {
    const full = await marketingService.recipientsTable('c1', true, { sort_by: 'name', sort_dir: 'asc' });
    expect(full).toMatchObject({ total: 2, page: 1 });
    expect(full.rows[0]).toEqual({
      id: expect.any(String),
      name: 'Asha',
      email: 'asha@x.com',
      lead_type: 'VENUE_LEAD',
      lead_id: expect.any(String),
      status: 'SENT',
      reason: '',
      opened_at: at.toISOString(),
      clicked_at: at.toISOString(),
      created_at: expect.any(String),
    });
    expect(full.rows[1]).toMatchObject({ name: 'Bina', status: 'SKIPPED', reason: 'Opted out', opened_at: null, clicked_at: null });
    const masked = await marketingService.recipientsTable('c1', false, { sort_by: 'name', sort_dir: 'asc' });
    expect(masked.rows.map((one) => one.email)).toEqual(['a***@x.com', 'b***@x.com']);
  });

  it('are filtered by what happened and searched by name, never by address', async () => {
    expect((await marketingService.recipientsTable('c1', true, { filters: [{ field: 'status', op: 'eq', value: 'SKIPPED' }] })).rows.map((one) => one.name)).toEqual(['Bina']);
    expect((await marketingService.recipientsTable('c1', true, { search: 'asha' })).rows.map((one) => one.name)).toEqual(['Asha']);
    expect((await marketingService.recipientsTable('c1', true, { search: 'bina@x.com' })).total).toBe(0);
    expect((await marketingService.recipientsTable('gone', true)).rows).toEqual([]);
  });
});

describe('the list a campaign goes to', () => {
  it('is known by the campaign, or is none', async () => {
    const id = new Types.ObjectId();
    const base = { name: 'Seeded', channel: 'EMAIL', subject: 'Hi', mjml: MJML, status: 'DRAFT' };
    await MarketingCampaignModel.create({ ...base, campaign_id: 'with', audience: 'AUDIENCE_LIST', audience_list_id: id });
    await MarketingCampaignModel.create({ ...base, campaign_id: 'without', audience: 'ALL_USERS' });
    expect(await marketingService.audienceListId('with')).toBe(String(id));
    expect(await marketingService.audienceListId('without')).toBeNull();
    expect(await marketingService.audienceListId('gone')).toBeNull();
  });
});
