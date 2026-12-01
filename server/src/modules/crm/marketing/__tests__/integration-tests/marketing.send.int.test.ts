// Deterministic site URLs for the content cards; every other key reads blank,
// so URL/mail config falls back to its built-in defaults.
jest.mock('@config/runtimeEnv', () => ({
  getRuntimeEnvValue: jest.fn(async (key: string) => (key === 'MWEB_BASE_URL' ? 'https://m.duncit.test/' : '')),
}));

import { Types } from 'mongoose';
import { settingsService } from '@modules/platform/settings/settings.service';
import { NewsletterSubscriberModel } from '@modules/crm/newsletter/newsletter.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { mailServer, runEmail } from '../../campaigns/__tests__/helpers';
import { forgetCampaignSettings } from '../../campaigns/campaignSettings.service';
import { EmailCampaignRecipientModel } from '../../emailCampaignRecipient.model';
import { marketingService } from '../../marketing.service';
import { MarketingCampaignModel } from '../../marketing.model';

/**
 * The older campaign API, which consoles and tools from before the campaign
 * screens still call: creating and sending a campaign answers in the words it
 * always did, and the campaign engine carries it out. A campaign that has gone
 * out is never sent twice.
 */

const VALID_MJML =
  '<mjml><mj-body><mj-section><mj-column><mj-text>Hello from {{app_name}}</mj-text></mj-column></mj-section></mj-body></mjml>';

const input = (over: Record<string, unknown> = {}) => ({
  name: 'October drop',
  channel: 'EMAIL',
  audience: 'NEWSLETTER_SUBSCRIBERS',
  subject: 'News from {{app_name}}',
  mjml: VALID_MJML,
  ...over,
});

const subscribe = (emails: string[]) => NewsletterSubscriberModel.insertMany(emails.map((email) => ({ email })));

let seq = 0;
let mail: ReturnType<typeof mailServer>;
beforeEach(() => {
  forgetCampaignSettings();
  mail = mailServer();
});
afterEach(() => mail.restore());

describe('create — validation', () => {
  it.each([
    [{ name: 'ab' }],
    [{ subject: '  ' }],
    [{ mjml: '<mjml></mjml>' }],
    [{ audience: 'EVERYONE' }],
    [{ channel: 'SMS' }],
  ])('refuses %p as BAD_USER_INPUT without saving', async (over) => {
    await expect(marketingService.create(input(over))).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(await MarketingCampaignModel.countDocuments({})).toBe(0);
  });

  it('needs the list for an AUDIENCE_LIST campaign and the reference for a card', async () => {
    await expect(marketingService.create(input({ audience: 'AUDIENCE_LIST' }))).rejects.toThrow(
      'Pick the audience list to send to'
    );
    await expect(marketingService.create(input({ card_type: 'POD' }))).rejects.toThrow('Card selection is required');
  });

  it('refuses an unparsable schedule', async () => {
    await expect(marketingService.create(input({ scheduled_at: 'next tuesday' }))).rejects.toThrow('Schedule date is invalid');
  });
});

describe('create + send', () => {
  it('with no schedule is going out at once, and is sent by the engine: counts, delivery and a clean stored render', async () => {
    await subscribe(['a@x.com', 'b@x.com']);
    const created = await marketingService.create(input(), new Types.ObjectId().toHexString());
    expect(created).toMatchObject({ status: 'SENDING', recipient_count: 0, error: null, scheduled_at: null, sent_at: null });
    expect(mail.outbox).toEqual([]);

    await runEmail(created.campaign_id);
    const sent = await marketingService.byId(created.campaign_id);
    expect(sent).toMatchObject({ status: 'SENT', recipient_count: 2, delivery: { accepted: 2, rejected: 0, rejected_addresses: [] } });
    expect(sent.sent_at).not.toBeNull();
    expect(mail.to().sort()).toEqual(['a@x.com', 'b@x.com']);
    expect(mail.outbox[0].subject).toBe('News from PetPals');
    // The stored render is the un-instrumented one an admin can view safely.
    expect(sent.rendered_html).toContain('Hello from PetPals');
    expect(sent.rendered_html).not.toContain('/t/o/');
  });

  it('a schedule already in the past, or send_now, is now', async () => {
    const past = await marketingService.create(input({ scheduled_at: new Date(Date.now() - 60_000).toISOString() }));
    const now = await marketingService.create(
      input({ name: 'Second', send_now: true, scheduled_at: new Date(Date.now() + 3_600_000).toISOString() })
    );
    expect(past.status).toBe('SENDING');
    expect(now).toMatchObject({ status: 'SENDING', scheduled_at: null });
  });

  it('an audience with nobody in it ends FAILED with the reason, and nothing is mailed', async () => {
    const created = await marketingService.create(input());
    await runEmail(created.campaign_id);
    expect(await marketingService.byId(created.campaign_id)).toMatchObject({ status: 'FAILED', error: 'There is nobody in this audience' });
    expect(mail.outbox).toEqual([]);
  });

  it('a mailbox that takes nothing ends FAILED with what it said, and who was refused', async () => {
    await subscribe(['a@x.com']);
    mail.smtp.mockRejectedValue(new Error('SMTP auth failed'));
    const created = await marketingService.create(input());
    await runEmail(created.campaign_id);
    expect(await marketingService.byId(created.campaign_id)).toMatchObject({
      status: 'FAILED',
      error: expect.stringContaining('SMTP auth failed'),
      delivery: { accepted: 0, rejected: 1, rejected_addresses: ['a@x.com'] },
    });
  });

  it('a body that does not render is refused before anything is stored', async () => {
    await expect(marketingService.create(input({ mjml: '<mjml><mj-body><mj-wrong></mj-body></mjml>' }))).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(await MarketingCampaignModel.countDocuments({})).toBe(0);
  });

  it('a future schedule stores SCHEDULED without sending', async () => {
    await subscribe(['a@x.com']);
    const at = new Date(Date.now() + 2 * 3_600_000);
    const scheduled = await marketingService.create(input({ scheduled_at: at.toISOString() }));
    expect(scheduled).toMatchObject({ status: 'SCHEDULED', scheduled_at: at.toISOString(), recipient_count: 0 });
    expect(mail.outbox).toEqual([]);
  });

  it('a list keeps its id, which is who may send it', async () => {
    const list = String(new Types.ObjectId());
    const doc = await MarketingCampaignModel.create({ campaign_id: 'to-a-list', name: 'List', audience: 'AUDIENCE_LIST', audience_list_id: list, subject: 'Hi', mjml: VALID_MJML, status: 'DRAFT' });
    expect(await marketingService.audienceListId(doc.campaign_id)).toBe(list);
    expect(await marketingService.byId(doc.campaign_id)).toMatchObject({ audience_list_id: list });
    const all = await marketingService.create(input());
    expect(await marketingService.audienceListId(all.campaign_id)).toBeNull();
    expect(await marketingService.audienceListId('missing')).toBeNull();
  });
});

describe('send', () => {
  const seed = (status: string) =>
    MarketingCampaignModel.create({
      campaign_id: `c-${status}-${++seq}`,
      name: 'Seeded',
      channel: 'EMAIL',
      audience: 'NEWSLETTER_SUBSCRIBERS',
      subject: 'Hello',
      mjml: VALID_MJML,
      status,
    });

  it('never re-sends a campaign that is out, going out, or paused, and has a word of its own for that', async () => {
    await subscribe(['a@x.com']);
    for (const [status, said] of [['SENT', 'SENT'], ['SENDING', 'SENDING'], ['PAUSED', 'SENDING']]) {
      const doc = await seed(status);
      expect((await marketingService.send(doc.campaign_id)).status).toBe(said);
      expect(await MarketingCampaignModel.findById(doc._id).lean()).toMatchObject({ status });
    }
    expect(mail.outbox).toEqual([]);
  });

  it('starts one that was saved, or is waiting for its time', async () => {
    await subscribe(['a@x.com']);
    for (const status of ['DRAFT', 'SCHEDULED']) {
      const doc = await seed(status);
      expect((await marketingService.send(doc.campaign_id)).status).toBe('SENDING');
      expect(await runEmail(doc.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 1 });
    }
  });

  it('begins again one that failed before anybody was written down, clearing the old error', async () => {
    await subscribe(['a@x.com']);
    const doc = await seed('FAILED');
    await MarketingCampaignModel.updateOne({ _id: doc._id }, { $set: { error: 'old failure' } });
    expect(await marketingService.send(doc.campaign_id)).toMatchObject({ status: 'SENDING', error: null });
    expect(await runEmail(doc.campaign_id)).toMatchObject({ status: 'SENT', error: null, recipient_count: 1 });
  });

  it('goes back to only the people it failed to reach', async () => {
    await subscribe(['a@x.com']);
    mail.smtp.mockRejectedValueOnce(new Error('Try later'));
    const created = await marketingService.create(input());
    expect(await runEmail(created.campaign_id)).toMatchObject({ status: 'FAILED' });
    expect(await marketingService.send(created.campaign_id)).toMatchObject({ status: 'SENDING' });
    expect(await runEmail(created.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 1 });
    expect(await EmailCampaignRecipientModel.countDocuments({ campaign_id: created.campaign_id })).toBe(1);
  });

  it('refuses one that was cancelled, which this API calls failed, and an unknown one', async () => {
    const doc = await seed('CANCELLED');
    expect((await marketingService.byId(doc.campaign_id)).status).toBe('FAILED');
    await expect(marketingService.send(doc.campaign_id)).rejects.toThrow('That campaign was cancelled');
    await expect(marketingService.send('missing')).rejects.toThrow('Campaign not found');
  });
});

describe('renderPreview', () => {
  it('fills the campaign variables into the subject and body and lists what the MJML uses', async () => {
    const preview = await marketingService.renderPreview({ subject: 'Hi from {{app_name}}', mjml: VALID_MJML });
    expect(preview.subject).toBe('Hi from PetPals');
    expect(preview.html).toContain('Hello from PetPals');
    expect(preview.errors).toEqual([]);
    expect(preview.detected_variables).toEqual(['app_name']);
  });

  it('reports the first missing field on its own', async () => {
    await expect(marketingService.renderPreview({ subject: '', mjml: '' })).rejects.toThrow();
    await expect(marketingService.renderPreview({ subject: 'Has subject' })).rejects.toThrow();
  });

  it('falls back to "Duncit" when branding cannot be read', async () => {
    jest.spyOn(settingsService, 'getBranding').mockRejectedValue(new Error('settings down'));
    const preview = await marketingService.renderPreview({ subject: '{{app_name}} news', mjml: VALID_MJML });
    expect(preview.subject).toBe('Duncit news');
  });
});

describe('previewCards', () => {
  it('lists active clubs by name with a stripped description, first image and mWeb link', async () => {
    await ClubModel.create({
      club_id: 'zebra-runners',
      club_name: 'Zebra Runners',
      club_description: '<p>Run   <b>fast</b></p>',
      club_feature_images_and_videos: [
        { url: 'https://img/v.mp4', type: 'VIDEO' },
        { url: 'https://img/z.png', type: 'IMAGE' },
      ],
      is_active: true,
    });
    await ClubModel.create({ club_id: 'alpha-hikers', club_name: 'Alpha Hikers', is_active: true });
    await ClubModel.create({ club_id: 'closed-club', club_name: 'Closed', is_active: false });

    const cards = await marketingService.previewCards('CLUB');

    expect(cards.map((c) => c.title)).toEqual(['Alpha Hikers', 'Zebra Runners']);
    expect(cards[1]).toMatchObject({
      type: 'CLUB',
      description: 'Run fast',
      image_url: 'https://img/z.png',
      cta_url: 'https://m.duncit.test/club/zebra-runners',
      meta: 'zebra-runners',
    });
    expect(cards[0].image_url).toBeNull();
  });

  it('links a pod card through its club slug, and leaves it unlinked when the club is gone', async () => {
    const club = await ClubModel.create({ club_id: 'pod-club', club_name: 'Pod Club', is_active: true });
    const base = {
      pod_hosts_id: [new Types.ObjectId()],
      pod_date_time: new Date(Date.now() + 86_400_000),
      pod_type: 'FREE',
      is_active: true,
    };
    await PodModel.create({ ...base, pod_id: 'mk-pod-1', pod_title: 'Linked', club_id: club._id, pod_description: 'x'.repeat(300) });
    await PodModel.create({ ...base, pod_id: 'mk-pod-2', pod_title: 'Orphan', club_id: new Types.ObjectId(), pod_description: 'Short' });

    const cards = await marketingService.previewCards('POD');
    const linked = cards.find((c) => c.title === 'Linked');
    const orphan = cards.find((c) => c.title === 'Orphan');

    expect(linked?.cta_url).toBe('https://m.duncit.test/club/pod-club/pod/mk-pod-1');
    expect(linked?.description).toHaveLength(220);
    expect(linked?.description.endsWith('…')).toBe(true);
    expect(orphan?.cta_url).toBeNull();
  });
});
