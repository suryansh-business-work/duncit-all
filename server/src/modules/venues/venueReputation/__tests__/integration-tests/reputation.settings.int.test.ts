/**
 * Who may run a venue's reputation, its settings, and the dashboard, against
 * the in-memory database.
 */
import { Types } from 'mongoose';
import { googleOAuthCredentials } from '@modules/platform/mailAutomation/gmail.oauth';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { venueReputationService as service, assertVenueAi, settingsOf } from '../../reputation.service';
import { googleOwnerActor, publisherActor, reputationActor } from '../../reputation.access';
import { countEvent } from '../../reputation.analytics';
import { VenueReputationSettingsModel } from '../../venueReputationSettings.model';
import { connectGoogle, guest, makeVenue, member, pairDevice, refusal, seedFeedback, setVenueSmartFlags, staff } from '../reputationTestKit';

jest.mock('@modules/platform/mailAutomation/gmail.oauth', () => ({
  ...jest.requireActual('@modules/platform/mailAutomation/gmail.oauth'),
  googleOAuthCredentials: jest.fn(),
}));

const credentials = googleOAuthCredentials as jest.Mock;

beforeEach(async () => {
  await setVenueSmartFlags(true);
  credentials.mockResolvedValue({ clientId: 'id', clientSecret: 'secret', redirectUri: 'https://api.duncit.test/gmail/oauth/callback' });
});

describe('who may run a venue’s reputation', () => {
  it('the owner, a manager device and a Venues console editor, each labelled for the change log', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER', 'Front desk');
    expect(await reputationActor(venue.owner, venue.venueId, null)).toMatchObject({ kind: 'OWNER', label: 'Owner', userId: venue.ownerId });
    expect(await reputationActor(guest(), venue.venueId, manager.session)).toMatchObject({ kind: 'DEVICE', label: 'Front desk' });
    expect(await reputationActor(staff(), venue.venueId, null)).toMatchObject({ staff: true, label: 'Duncit staff' });
  });

  it('not a till, another venue’s owner, a stranger or nobody', async () => {
    const venue = await makeVenue();
    const other = await makeVenue('Other cafe');
    const till = await pairDevice(venue, 'REGISTER');
    expect((await refusal(() => reputationActor(guest(), venue.venueId, till.session))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    expect((await refusal(() => reputationActor(other.owner, venue.venueId, null))).code).toBe('FORBIDDEN');
    expect((await refusal(() => reputationActor(guest(), venue.venueId, null))).code).toBe('UNAUTHENTICATED');
    expect(await refusal(() => reputationActor(venue.owner, 'not-an-id', null))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'Choose a venue' });
  });

  it('lets only the venue’s own people speak on Google, and only the owner connect it', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER');
    expect(await publisherActor(guest(), venue.venueId, manager.session)).toMatchObject({ kind: 'DEVICE' });
    expect(await publisherActor(venue.owner, venue.venueId, null)).toMatchObject({ kind: 'OWNER' });
    expect(await refusal(() => publisherActor(staff(), venue.venueId, null))).toMatchObject({
      code: 'FORBIDDEN',
      message: 'Only the venue can reply on its Google profile',
    });
    expect(await googleOwnerActor(venue.owner, venue.venueId)).toMatchObject({ userId: venue.ownerId, venueId: venue.venueId });
    expect(await refusal(() => googleOwnerActor(staff(), venue.venueId))).toMatchObject({ code: 'FORBIDDEN', message: 'Only the venue owner can connect Google' });
  });
});

describe('settings', () => {
  it('answers every default for a venue that never saved any', async () => {
    const venue = await makeVenue();
    expect(await service.settings(venue.owner, venue.venueId, null)).toEqual({
      venue_id: venue.venueId,
      google_place_id: '',
      ai_enabled: true,
      brand_voice: '',
      reply_style: 'FRIENDLY',
      complaints_enabled: true,
      changed_by: '',
      updated_at: null,
    });
  });

  it('saves what was sent, trimmed, says who changed it, and keeps what was not sent', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER', 'Front desk');
    await service.saveSettings(venue.owner, venue.venueId, { google_place_id: ' ChIJN1t_tDeuEmsRUsoyG83frY4 ', brand_voice: ' warm ' }, null);
    const saved = await service.saveSettings(guest(), venue.venueId, { ai_enabled: false, reply_style: 'CONCISE', complaints_enabled: false }, manager.session);
    expect(saved).toMatchObject({
      google_place_id: 'ChIJN1t_tDeuEmsRUsoyG83frY4',
      brand_voice: 'warm',
      ai_enabled: false,
      reply_style: 'CONCISE',
      complaints_enabled: false,
      changed_by: 'Front desk',
    });
    expect(saved.updated_at).toEqual(expect.any(String));
    // Nothing sent changes nothing but who touched it last.
    expect(await service.saveSettings(venue.owner, venue.venueId, null, null)).toMatchObject({ ai_enabled: false, changed_by: 'Owner' });
    // An empty place id clears the typed one.
    expect(await service.saveSettings(venue.owner, venue.venueId, { google_place_id: '' }, null)).toMatchObject({ google_place_id: '' });
  });

  it.each([
    [{ google_place_id: 'not a place id!' }, 'Paste the Google place id exactly as Google shows it'],
    [{ google_place_id: 'x'.repeat(201) }, expect.stringContaining('200')],
    [{ brand_voice: 'x'.repeat(301) }, 'Keep the brand voice under 300 characters'],
    [{ reply_style: 'RUDE' }, 'Choose a reply style'],
  ])('refuses %j', async (input, message) => {
    const venue = await makeVenue();
    const refused = await refusal(() => service.saveSettings(venue.owner, venue.venueId, input, null));
    expect(refused.code).toBe('BAD_USER_INPUT');
    expect(refused.message).toEqual(message);
    expect(await VenueReputationSettingsModel.countDocuments()).toBe(0);
  });
});

describe('the AI switch for one venue', () => {
  it('needs the platform AI switch and then the venue’s own', async () => {
    const venue = await makeVenue();
    expect(await assertVenueAi(venue.venueId)).toMatchObject({ ai_enabled: true });
    await service.saveSettings(venue.owner, venue.venueId, { ai_enabled: false }, null);
    expect(await refusal(() => assertVenueAi(venue.venueId))).toMatchObject({ code: 'FEATURE_DISABLED', message: expect.stringContaining('switched off for this venue') });
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.REPUTATION_AI]);
    expect((await refusal(() => assertVenueAi(venue.venueId))).code).toBe('FEATURE_DISABLED');
  });
});

describe('the dashboard', () => {
  const from = '2026-12-01T00:00:00.000Z';
  const to = '2026-12-31T23:59:59.000Z';

  it('adds up Duncit feedback and review-link counts for the period, beside Google’s own status', async () => {
    const venue = await makeVenue();
    await seedFeedback(venue.venueId, { overall: 5, created_at: new Date('2026-12-05T10:00:00Z') });
    await seedFeedback(venue.venueId, { overall: 1, created_at: new Date('2026-12-06T10:00:00Z'), complaint: { status: 'OPEN' } });
    // Outside the period, and hidden by moderation: neither counts.
    await seedFeedback(venue.venueId, { overall: 1, created_at: new Date('2026-11-05T10:00:00Z') });
    await seedFeedback(venue.venueId, { overall: 1, created_at: new Date('2026-12-07T10:00:00Z'), hidden: true });
    const day = new Date('2026-12-10T12:00:00Z');
    await countEvent(venue.venueId, 'TABLE', 'SCAN', day);
    await countEvent(venue.venueId, 'TABLE', 'SCAN', day);
    await countEvent(venue.venueId, 'TABLE', 'GOOGLE_CLICK', day);
    await countEvent(venue.venueId, 'VENUE', 'FEEDBACK_CLICK', day);
    await countEvent(venue.venueId, 'VENUE', 'SCAN', new Date('2027-01-02T00:00:00Z'));
    await connectGoogle(venue.venueId, { google_rating: 4.4, google_review_count: 210, metrics_at: day });

    const dashboard = await service.dashboard(venue.owner, venue.venueId, { from, to }, null);

    expect(dashboard).toMatchObject({ venue_id: venue.venueId, from, to: '2026-12-31T23:59:59.000Z', ai_insight: null });
    expect(dashboard.feedback).toMatchObject({ count: 2, average: 3, complaints: { open: 1, in_progress: 0, resolved: 0 } });
    expect(dashboard.links).toMatchObject({ scans: 2, google_clicks: 1, feedback_clicks: 1 });
    expect(dashboard.links.sources.find((row) => row.source === 'TABLE')).toEqual({ source: 'TABLE', scans: 2, google_clicks: 1, feedback_clicks: 0 });
    expect(dashboard.links.sources).toHaveLength(6);
    expect(dashboard.google).toMatchObject({ state: 'CONNECTED', oauth_ready: true, google_rating: 4.4, google_review_count: 210 });
    expect(dashboard.settings).toMatchObject({ reply_style: 'FRIENDLY' });
  });

  it('shows the saved AI ideas with their date', async () => {
    const venue = await makeVenue();
    const at = new Date('2026-12-20T08:00:00Z');
    await VenueReputationSettingsModel.create({ venue_id: venue.venueId, ai_insight: { input_hash: 'h', text: 'Serve faster', at } });
    const dashboard = await service.dashboard(venue.owner, venue.venueId, { from, to }, null);
    expect(dashboard.ai_insight).toEqual({ text: 'Serve faster', at: at.toISOString() });
    expect(dashboard.google).toMatchObject({ state: 'NOT_CONNECTED' });
    expect((await settingsOf(venue.venueId)).ai_insight).toMatchObject({ input_hash: 'h' });
  });

  it.each([
    [{ from: 'yesterday', to }, 'Choose a start date'],
    [{ from, to: '' }, 'Choose an end date'],
    [{ from: to, to: from }, 'The start must be before the end'],
    [{ from: '2025-01-01T00:00:00.000Z', to }, 'Choose a period of at most 400 days'],
  ])('refuses the period %j', async (period, message) => {
    const venue = await makeVenue();
    expect(await refusal(() => service.dashboard(venue.owner, venue.venueId, period, null))).toMatchObject({ code: 'BAD_USER_INPUT', message });
  });

  it('is refused to a stranger before anything is read', async () => {
    const venue = await makeVenue();
    expect((await refusal(() => service.dashboard(member(), venue.venueId, { from, to }, null))).code).toBe('FORBIDDEN');
  });
});

it('keeps one settings row per venue', async () => {
  const venue = await makeVenue();
  await service.saveSettings(venue.owner, venue.venueId, { brand_voice: 'a' }, null);
  await service.saveSettings(venue.owner, venue.venueId, { brand_voice: 'b' }, null);
  expect(await VenueReputationSettingsModel.countDocuments({ venue_id: new Types.ObjectId(venue.venueId) })).toBe(1);
});
