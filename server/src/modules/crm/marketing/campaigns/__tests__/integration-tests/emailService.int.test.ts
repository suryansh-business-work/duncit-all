jest.mock('@config/runtimeEnv', () => ({
  getRuntimeEnvValue: jest.fn(async (key: string) => (key === 'MWEB_BASE_URL' ? 'https://m.duncit.test/' : '')),
}));

import mongoose, { Types } from 'mongoose';
import { audienceListService } from '../../../audienceList.service';
import { define } from '../../../crmAudience/__tests__/fixtures';
import { EmailCampaignRecipientModel } from '../../../emailCampaignRecipient.model';
import { MarketingCampaignModel } from '../../../marketing.model';
import { INTERRUPTED } from '../../campaignEngine';
import { emailStore } from '../../email/email.store';
import { emailCampaignById, emailVariables, launchEmail, launchEmailCampaign, previewEmail, retryEmail, saveEmailCampaign, sendEmailTest, type EmailCampaignInput } from '../../email/email.service';
import { forgetCampaignSettings, updateCampaignSettings } from '../../campaignSettings.service';
import { MJML, addressOf, emailRows, mailServer, member, memberList, runEmail, subscriber } from '../helpers';

/** Writing an email campaign, checking it, trying it out and launching it. */

let mail: ReturnType<typeof mailServer>;
beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(() => {
  forgetCampaignSettings();
  mail = mailServer();
});
afterEach(() => mail.restore());

type Over = Partial<EmailCampaignInput>;
const ME = String(new Types.ObjectId());
const input = (over: Over = {}): EmailCampaignInput => ({ name: 'October drop', audience: { kind: 'SUBSCRIBERS' }, subject: 'News from {{app_name}}', body: MJML, ...over });
const save = (over: Over = {}) => saveEmailCampaign(input(over), ME);
const bad = (message: unknown, field?: string) => ({ message, extensions: { code: 'BAD_USER_INPUT', ...(field ? { field } : {}) } });
const reread = (campaign_id: string) => MarketingCampaignModel.findOne({ campaign_id }).lean();

describe('saving', () => {
  it('keeps everything that was written, as a draft', async () => {
    const list = await memberList('Pune', 'Pune people');
    const out = await memberList('Goa', 'Goa people');
    const saved = await save({
      description: ' For the drop ',
      audience: { kind: 'LIST', list_id: list.id, exclude_list_ids: [out.id] },
      preheader: ' Before anyone else ',
      reply_to: 'hello@duncit.test',
      body_mode: 'RICH',
      body: '<p>Hello <b>there</b></p><script>x()</script>',
      ignore_quiet: true,
    });
    expect(saved.toObject()).toMatchObject({
      name: 'October drop',
      description: 'For the drop',
      channel: 'EMAIL',
      audience: 'AUDIENCE_LIST',
      audience_list_id: new Types.ObjectId(list.id),
      exclude_list_ids: [new Types.ObjectId(out.id)],
      subject: 'News from {{app_name}}',
      preheader: 'Before anyone else',
      reply_to: 'hello@duncit.test',
      body_mode: 'RICH',
      body: '<p>Hello <b>there</b></p><script>x()</script>',
      mjml: expect.stringMatching(/<mj-head><mj-preview>Before anyone else<\/mj-preview><\/mj-head>.*<p>Hello <b>there<\/b><\/p></),
      ignore_quiet: true,
      status: 'DRAFT',
      created_by: ME,
      scheduled_at: null,
    });
    expect(saved.mjml).not.toContain('script');
  });

  it('a draft needs only a name and who it is for', async () => {
    const saved = await saveEmailCampaign({ name: 'Idea', audience: { kind: 'ALL_USERS' } }, null);
    expect(saved).toMatchObject({ audience: 'ALL_USERS', subject: '', preheader: '', reply_to: '', body_mode: 'MJML', body: '', mjml: '', ignore_quiet: false, created_by: null });
  });

  it.each<[string, Over, string, string]>([
    ['a short name', { name: ' a ' }, 'name: ', 'name'],
    ['a subject too long', { subject: 'x'.repeat(181) }, 'subject: ', 'subject'],
    ['a reply address that is not one', { reply_to: 'nope' }, 'reply_to: ', 'reply_to'],
    ['a body nobody could send', { body: 'x'.repeat(500_001) }, 'body: ', 'body'],
    ['a way of writing that does not exist', { body_mode: 'WORD' as never }, 'body_mode: ', 'body_mode'],
    ['no audience', { audience: null }, 'Pick who', 'audience'],
    ['an audience of another channel', { audience: { kind: 'NUMBERS' } }, 'Pick who', 'audience'],
  ])('refuses %s, saying which field', async (_what, over, message, field) => {
    await expect(save(over)).rejects.toMatchObject(bad(expect.stringContaining(message), field));
    expect(await MarketingCampaignModel.countDocuments()).toBe(0);
  });

  it('changes a draft or one waiting for its time, which then waits no more', async () => {
    await subscriber('a@x.com');
    const draft = await save();
    expect(await save({ id: draft.campaign_id, name: 'Renamed' })).toMatchObject({ campaign_id: draft.campaign_id, name: 'Renamed' });
    await launchEmailCampaign(draft.campaign_id, new Date(Date.now() + 3_600_000));
    expect(await save({ id: draft.campaign_id, name: 'Again' })).toMatchObject({ name: 'Again', status: 'DRAFT', scheduled_at: null });
    expect(await MarketingCampaignModel.countDocuments()).toBe(1);
  });

  it('never changes one that started, nor one that is not there', async () => {
    await subscriber('a@x.com');
    const draft = await save();
    await launchEmailCampaign(draft.campaign_id, null);
    await expect(save({ id: draft.campaign_id, name: 'Too late' })).rejects.toMatchObject(bad('That campaign has started and cannot be changed'));
    await expect(save({ id: 'nothing' })).rejects.toMatchObject({ message: 'Campaign not found', extensions: { code: 'NOT_FOUND' } });
    await expect(emailCampaignById('nothing')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});

describe('launching', () => {
  it('now, with what it says about itself written down', async () => {
    await member({ email: 'a@x.com' });
    const list = await memberList('Pune', 'Pune people');
    const launched = await launchEmailCampaign((await save({ audience: { kind: 'LIST', list_id: list.id } })).campaign_id, null);
    expect(launched).toMatchObject({
      status: 'SENDING',
      engine: 2,
      started_at: expect.any(Date),
      prepared_at: null,
      scheduled_at: null,
      utm: { source: 'email', medium: 'campaign', campaign: expect.stringMatching(/^october-drop-/) },
      audience_snapshot: { list_id: list.id, name: 'Pune people', kind: 'IN_APP', filters: [{ field: 'city', op: 'eq', value: 'Pune', values: [] }] },
    });
    expect(mail.outbox).toEqual([]);
  });

  it('for a time, and a time that has passed is now', async () => {
    await subscriber('a@x.com');
    const at = new Date(Date.now() + 3_600_000);
    expect(await launchEmailCampaign((await save()).campaign_id, at)).toMatchObject({ status: 'SCHEDULED', scheduled_at: at, started_at: null });
    expect(await launchEmailCampaign((await save()).campaign_id, new Date(0))).toMatchObject({ status: 'SENDING', scheduled_at: null, started_at: expect.any(Date) });
  });

  it('with no tags when the settings turn them off', async () => {
    await updateCampaignSettings({ utm_enabled: false });
    await subscriber('a@x.com');
    expect((await launchEmailCampaign((await save()).campaign_id, null)).utm).toBeNull();
  });

  it.each<[string, Over, string, string]>([
    ['a subject', { subject: 'ab' }, 'Write a subject of at least 3 characters', 'subject'],
    ['anything to say', { body: '' }, 'Write the email before sending it', 'body'],
    ['a body that renders', { body: '<mjml><mj-body><mj-wrong></mj-body></mjml>' }, '', 'body'],
  ])('is refused without %s', async (_what, over, message, field) => {
    await subscriber('a@x.com');
    const draft = await save(over);
    await expect(launchEmailCampaign(draft.campaign_id, null)).rejects.toMatchObject(bad(expect.stringContaining(message), field));
    expect(await reread(draft.campaign_id)).toMatchObject({ status: 'DRAFT' });
  });

  it('is refused when it would reach nobody, and for one that has already started', async () => {
    const draft = await save();
    await expect(launchEmailCampaign(draft.campaign_id, null)).rejects.toMatchObject(bad('Nobody in this audience can be reached by email', 'audience'));
    await subscriber('a@x.com');
    const doc = await launchEmailCampaign(draft.campaign_id, null);
    await expect(launchEmail(doc, null)).rejects.toMatchObject(bad('That campaign has already started'));
  });

  it('a campaign of the older screens, with its card, is read the same way', async () => {
    await subscriber('a@x.com');
    const doc = await MarketingCampaignModel.create({ campaign_id: 'older', name: 'Older', audience: 'NEWSLETTER_SUBSCRIBERS', subject: 'Hello', mjml: MJML, card: { type: 'POD', ref_id: String(new Types.ObjectId()) }, status: 'DRAFT' });
    expect(await launchEmail(doc, null)).toMatchObject({ status: 'SENDING' });
  });
});

describe('trying it out first', () => {
  it('shows it as one person would read it, what it uses and what nothing fills', async () => {
    const preview = await previewEmail({ subject: 'Hi {{first_name}}', preheader: 'Soon', body_mode: 'TEXT', body: 'Dear {{full_name}} of {{city}}, see {{nothing}} at https://duncit.com' });
    expect(preview).toMatchObject({ subject: 'Hi Asha', errors: [], variables: ['first_name', 'full_name', 'city', 'nothing'], unknown_variables: ['nothing'], size_kb: expect.any(Number) });
    expect(preview.html).toContain('Dear Asha Rao of Pune');
    expect(preview.size_kb).toBeGreaterThan(0);
    expect(await previewEmail({})).toMatchObject({ subject: '', variables: [], unknown_variables: [] });
  });

  it('names everything it may say', () => {
    expect(emailVariables()).toEqual([
      { name: 'first_name', sample: 'Asha' },
      { name: 'last_name', sample: 'Rao' },
      { name: 'full_name', sample: 'Asha Rao' },
      { name: 'city', sample: 'Pune' },
      { name: 'state', sample: 'Maharashtra' },
      { name: 'app_name', sample: '' },
    ]);
  });

  it('goes to whoever asked, or to the addresses in the settings, and is no campaign', async () => {
    await updateCampaignSettings({ email_test_to: ['team@x.com'], email_reply_to: 'care@x.com' });
    expect(await sendEmailTest(input(), ['me@x.com', 'you@x.com'])).toBe(2);
    expect(await sendEmailTest(input({ reply_to: 'boss@x.com' }), [])).toBe(1);
    expect(mail.outbox.map((sent) => [addressOf(sent), sent.subject, sent.replyTo])).toEqual([
      ['me@x.com', '[Test] News from PetPals', 'care@x.com'],
      ['you@x.com', '[Test] News from PetPals', 'care@x.com'],
      ['team@x.com', '[Test] News from PetPals', 'boss@x.com'],
    ]);
    expect(mail.outbox[0].html).not.toContain('/t/o/');
    expect(await MarketingCampaignModel.countDocuments()).toBe(0);
  });

  it('is refused with nobody to send it to, nothing to send, or a mailbox that takes none of it', async () => {
    await expect(sendEmailTest(input(), null)).rejects.toMatchObject(bad('Type the address to send the test to', 'to'));
    await expect(sendEmailTest(input(), ['nope'])).rejects.toMatchObject(bad('Type the address to send the test to', 'to'));
    await expect(sendEmailTest(input({ body: '<mjml><mj-body><mj-wrong></mj-body></mjml>' }), ['me@x.com'])).rejects.toMatchObject(bad(expect.any(String), 'body'));
    await expect(sendEmailTest(input({ subject: ' ' }), ['me@x.com'])).rejects.toMatchObject(bad('Write a subject before sending a test', 'subject'));
    mail.smtp.mockRejectedValue(new Error('Mailbox is closed'));
    await expect(sendEmailTest(input(), ['me@x.com'])).rejects.toMatchObject(bad('The test could not be delivered. Check the mailbox in the Tech portal.'));
  });
});

describe('a campaign as its own page reads it', () => {
  it('has its content, its audience and what each link did', async () => {
    await member({ email: 'a@x.com' });
    await member({ email: null });
    const list = await memberList('Pune', 'Pune people');
    const saved = await save({ audience: { kind: 'LIST', list_id: list.id }, preheader: 'Soon', reply_to: 'a@b.co' });
    await launchEmailCampaign(saved.campaign_id, null);
    await runEmail(saved.campaign_id);
    const detail = await emailStore.detail(saved.campaign_id);
    expect(detail).toMatchObject({
      audience: { name: 'Pune people' },
      skips: [{ reason: 'NO_EMAIL', count: 1 }],
      links: [
        { index: 0, url: 'https://duncit.com/pods', kind: 'CTA', clicks: 0, people: 0, last_at: null },
        { index: 1, url: 'https://m.duncit.test/unsubscribe', kind: 'UNSUBSCRIBE' },
        // The app download badges under every email, counted per campaign like any other link.
        { index: 2, url: 'https://duncit.com/ios', kind: 'LINK' },
        { index: 3, url: 'https://duncit.com/android', kind: 'LINK' },
      ],
      content: {
        email: {
          subject: 'News from {{app_name}}',
          preheader: 'Soon',
          reply_to: 'a@b.co',
          body_mode: 'MJML',
          body: MJML,
          html: expect.stringContaining('Hello'),
          ignore_quiet: false,
          audience: { kind: 'LIST', list_id: list.id, exclude_list_ids: [] },
        },
      },
    });
    expect(await emailStore.listIds(saved.campaign_id)).toEqual([list.id]);
  });

  it('a draft, and a campaign from before this page, read as they are', async () => {
    await MarketingCampaignModel.collection.insertOne({ campaign_id: 'before', name: 'Before', channel: 'EMAIL', audience: 'NEWSLETTER_SUBSCRIBERS', subject: 'Hi', mjml: MJML, status: 'SENT', created_at: new Date(), updated_at: new Date() } as never);
    expect(await emailStore.detail('before')).toMatchObject({ audience: null, skips: [], links: [], content: { email: { body: MJML, html: '', audience: { kind: 'SUBSCRIBERS', list_id: null, exclude_list_ids: [] } } } });
    expect(await emailStore.listIds('before')).toEqual([]);
    const out = await memberList('Goa');
    const draft = await save({ audience: { kind: 'ALL_USERS', exclude_list_ids: [out.id] } });
    expect(await emailStore.listIds(draft.campaign_id)).toEqual([out.id]);
    expect((await emailStore.detail(draft.campaign_id)).content).toMatchObject({ email: { audience: { kind: 'ALL_USERS' } } });
  });

  it('is launched, paused, resumed, cancelled, retried and deleted through its store', async () => {
    for (const name of ['a', 'b']) await subscriber(`${name}@x.com`);
    const { campaign_id } = await save();
    await emailStore.launch(campaign_id, null);
    await emailStore.pause?.(campaign_id);
    expect(await reread(campaign_id)).toMatchObject({ status: 'PAUSED' });
    await emailStore.resume?.(campaign_id);
    mail.smtp.mockRejectedValue(new Error('Closed'));
    expect(await runEmail(campaign_id)).toMatchObject({ status: 'FAILED', failed_count: 2 });
    await emailStore.retry?.(campaign_id);
    expect(await reread(campaign_id)).toMatchObject({ status: 'SENDING', failed_count: 0 });
    await emailStore.cancel(campaign_id);
    expect(await reread(campaign_id)).toMatchObject({ status: 'CANCELLED', skipped_count: 2 });
    expect((await emailRows(campaign_id)).map((row) => row.reason_code)).toEqual(['CANCELLED', 'CANCELLED']);
    await emailStore.remove(campaign_id);
    expect(await reread(campaign_id)).toBeNull();
    expect(await emailRows(campaign_id)).toEqual([]);
  });

  it('one that reached somebody, or is still going out, is never deleted', async () => {
    await subscriber('a@x.com');
    const { campaign_id } = await save();
    await emailStore.launch(campaign_id, null);
    const kept = bad(expect.stringContaining('is kept'));
    await expect(emailStore.remove(campaign_id)).rejects.toMatchObject(kept);
    await runEmail(campaign_id);
    await expect(emailStore.remove(campaign_id)).rejects.toMatchObject(kept);
    await expect(emailStore.remove('nothing')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('one that failed while it was being prepared is tried again from there, and everybody gets it once', async () => {
    for (const name of ['a', 'b']) await subscriber(`${name}@x.com`);
    const { campaign_id } = await save();
    await emailStore.launch(campaign_id, null);
    const body = (await reread(campaign_id))?.mjml;
    await MarketingCampaignModel.updateOne({ campaign_id }, { $set: { mjml: '<mjml><mj-body><mj-wrong></mj-body></mjml>' } });
    expect(await runEmail(campaign_id)).toMatchObject({ status: 'FAILED', prepared_at: null });
    expect((await emailRows(campaign_id)).map((row) => row.status)).toEqual(['PENDING', 'PENDING']);
    await MarketingCampaignModel.updateOne({ campaign_id }, { $set: { mjml: body } });
    expect(await retryEmail(await emailCampaignById(campaign_id))).toMatchObject({ status: 'SENDING', error: null, prepared_at: null });
    expect(await runEmail(campaign_id)).toMatchObject({ status: 'SENT', sent_count: 2 });
    expect(mail.to().sort()).toEqual(['a@x.com', 'b@x.com']);
    expect(mail.outbox[0].html).toContain('/t/o/');
  });

  it('a retry leaves alone whoever was being written to when a send was cut off', async () => {
    for (const name of ['a', 'b']) await subscriber(`${name}@x.com`);
    const { campaign_id } = await save();
    await emailStore.launch(campaign_id, null);
    mail.smtp.mockRejectedValue(new Error('Closed'));
    await runEmail(campaign_id);
    const rows = () => EmailCampaignRecipientModel.find({ campaign_id }).sort({ email: 1 }).lean();
    const [first, second] = await rows();
    await EmailCampaignRecipientModel.updateOne({ _id: first._id }, { $set: { reason: INTERRUPTED } });
    await retryEmail(await emailCampaignById(campaign_id));
    expect((await rows()).map((row) => [row.email, row.status])).toEqual([
      [first.email, 'FAILED'],
      [second.email, 'PENDING'],
    ]);
    await EmailCampaignRecipientModel.updateOne({ _id: second._id }, { $set: { status: 'FAILED', reason: INTERRUPTED } });
    await expect(retryEmail(await emailCampaignById(campaign_id))).rejects.toThrow('There is nobody left to try again');
  });

  it('a retry of one deleted while it was being asked for answers with what was known', async () => {
    await subscriber('a@x.com');
    const { campaign_id } = await save();
    await emailStore.launch(campaign_id, null);
    mail.smtp.mockRejectedValue(new Error('Closed'));
    await runEmail(campaign_id);
    const doc = await emailCampaignById(campaign_id);
    await MarketingCampaignModel.deleteOne({ campaign_id });
    expect(await retryEmail(doc)).toBe(doc);
  });

  it('an audience of CRM leads is named as one', async () => {
    const crm = await audienceListService.createCrm({ name: 'Venues', owner: 'Asha', definition: define(['VENUE_LEAD']) });
    const { campaign_id } = await save({ audience: { kind: 'LIST', list_id: crm.id } });
    expect(await emailStore.listIds(campaign_id)).toEqual([crm.id]);
  });
});
