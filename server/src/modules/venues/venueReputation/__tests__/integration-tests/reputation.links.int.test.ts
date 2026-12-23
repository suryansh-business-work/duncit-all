/**
 * Review links and QR codes, the public page a scan opens, and the counters
 * behind them, against the in-memory database. Everybody who scans gets the
 * same two choices; nothing a scan carries can steer anyone.
 */
import { Types } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { venueReputationService as service } from '../../reputation.service';
import { linkStats } from '../../reputation.analytics';
import { VenueReputationSettingsModel } from '../../venueReputationSettings.model';
import { VenueReviewStatModel } from '../../venueReviewStat.model';
import { PLACE_ID, connectGoogle, dropVenueName, hex, makeVenue, member, pairDevice, refusal, setVenueSmartFlags } from '../reputationTestKit';

jest.mock('@config/url-configs', () => ({ ...jest.requireActual('@config/url-configs'), getUrlConfigs: jest.fn() }));

const urls = getUrlConfigs as jest.Mock;

beforeEach(async () => {
  await setVenueSmartFlags(true);
  urls.mockResolvedValue({ mwebUrl: 'https://duncit.test/' });
});

const counts = async (venueId: string) =>
  (await VenueReviewStatModel.find({ venue_id: new Types.ObjectId(venueId) }).sort({ source: 1, kind: 1 }).lean()).map((row) => [row.source, row.kind, row.count]);

describe('a review link and its QR', () => {
  it('points at the public review page with only its placement and reference, as a PNG QR', async () => {
    const venue = await makeVenue();
    const link = await service.link(venue.owner, venue.venueId, 'TABLE', ' t-12 ', null);
    expect(link).toMatchObject({ source: 'TABLE', ref: 't-12', url: `https://duncit.test/review/${venue.venueId}?src=table&ref=t-12` });
    expect(link.qr_data_url.startsWith('data:image/png;base64,')).toBe(true);
    expect(Buffer.from(link.qr_data_url.split(',')[1], 'base64').subarray(1, 4).toString()).toBe('PNG');
  });

  it('leaves the reference out when it is blank or not text, and lets a manager device make one', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER');
    expect(await service.link(venue.owner, venue.venueId, 'NFC', '   ', null)).toMatchObject({ ref: '', url: expect.stringMatching(/\?src=nfc$/) });
    expect(await service.link(member(), venue.venueId, 'VENUE', 42, manager.session)).toMatchObject({ ref: '', source: 'VENUE' });
  });

  it('refuses an unknown placement, a reference with other characters, and a stranger', async () => {
    const venue = await makeVenue();
    expect(await refusal(() => service.link(venue.owner, venue.venueId, 'BILLBOARD', null, null))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'Choose where the QR goes' });
    expect(await refusal(() => service.link(venue.owner, venue.venueId, 'TABLE', 'a b/c', null))).toMatchObject({
      code: 'BAD_USER_INPUT',
      message: 'A review link reference may hold only letters, digits, - and _',
    });
    expect((await refusal(() => service.link(member(), venue.venueId, 'TABLE', null, null))).code).toBe('FORBIDDEN');
  });

  it('says why when the public address cannot be read', async () => {
    const venue = await makeVenue();
    urls.mockRejectedValueOnce('domains not loaded');
    expect(await refusal(() => service.link(venue.owner, venue.venueId, 'TABLE', null, null))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'domains not loaded' });
  });
});

describe('the public review page', () => {
  it('offers the Google place the owner typed, counts the scan by placement, and reads an unknown placement as the venue', async () => {
    const venue = await makeVenue('Brew Lab');
    await VenueModel.updateOne({ _id: venue.venueId }, { cover_image_url: 'https://img.test/cover.jpg' });
    await VenueReputationSettingsModel.create({ venue_id: venue.venueId, google_place_id: PLACE_ID });
    await connectGoogle(venue.venueId, { place_id: 'ChIJconnectedPlace123' });

    expect(await service.landing(venue.venueId, 'table', 't-1')).toEqual({
      venue_id: venue.venueId,
      venue_name: 'Brew Lab',
      cover_image_url: 'https://img.test/cover.jpg',
      source: 'TABLE',
      google_review_url: `https://search.google.com/local/writereview?placeid=${PLACE_ID}`,
    });
    await service.landing(venue.venueId, 'billboard', undefined);
    await service.landing(venue.venueId, 42, 42);
    expect(await counts(venue.venueId)).toEqual([
      ['TABLE', 'SCAN', 1],
      ['VENUE', 'SCAN', 2],
    ]);
  });

  it('falls back to the connected location’s place, then to no Google button at all', async () => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId);
    expect((await service.landing(venue.venueId, 'nfc', null)).google_review_url).toBe(`https://search.google.com/local/writereview?placeid=${PLACE_ID}`);
    const bare = await makeVenue();
    expect((await service.landing(bare.venueId, 'nfc', null)).google_review_url).toBeNull();
    // A place id Google could not have issued gives no button either.
    await connectGoogle(bare.venueId, { place_id: 'bad id' });
    expect((await service.landing(bare.venueId, null, null)).google_review_url).toBeNull();
  });

  it('shows a venue saved without a name or cover as blanks', async () => {
    const venue = await makeVenue();
    await dropVenueName(venue.venueId);
    await VenueModel.collection.updateOne({ _id: new Types.ObjectId(venue.venueId) }, { $unset: { cover_image_url: '' } });
    expect(await service.landing(venue.venueId, null, null)).toMatchObject({ venue_name: '', cover_image_url: '' });
  });

  it('shows nothing while Reputation is off, and nothing for a closed or unknown venue', async () => {
    const venue = await makeVenue();
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.REPUTATION]);
    expect((await refusal(() => service.landing(venue.venueId, null, null))).code).toBe('FEATURE_DISABLED');
    await setVenueSmartFlags(true);
    await VenueModel.updateOne({ _id: venue.venueId }, { is_active: false });
    expect(await refusal(() => service.landing(venue.venueId, null, null))).toMatchObject({ code: 'NOT_FOUND', message: 'Venue not found' });
    expect((await refusal(() => service.landing('nope', null, null))).code).toBe('BAD_USER_INPUT');
    expect(await VenueReviewStatModel.countDocuments()).toBe(0);
  });
});

describe('a button pressed on the review page', () => {
  it('counts Google and Duncit feedback presses apart, per placement', async () => {
    const venue = await makeVenue();
    expect(await service.click(venue.venueId, 'GOOGLE', 'pos_receipt')).toBe(true);
    await service.click(venue.venueId, 'GOOGLE', 'pos_receipt');
    await service.click(venue.venueId, 'FEEDBACK', undefined);
    expect(await counts(venue.venueId)).toEqual([
      ['POS_RECEIPT', 'GOOGLE_CLICK', 2],
      ['VENUE', 'FEEDBACK_CLICK', 1],
    ]);
    const stats = await linkStats(venue.venueId, new Date(Date.now() - 86_400_000), new Date());
    expect(stats).toMatchObject({ scans: 0, google_clicks: 2, feedback_clicks: 1 });
  });

  it('refuses an unknown button and a venue that is not open, counting nothing', async () => {
    const venue = await makeVenue();
    expect(await refusal(() => service.click(venue.venueId, 'STARS', null))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'Unknown button' });
    expect(await refusal(() => service.click(hex(), 'FEEDBACK', null))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await VenueReviewStatModel.countDocuments()).toBe(0);
  });
});
