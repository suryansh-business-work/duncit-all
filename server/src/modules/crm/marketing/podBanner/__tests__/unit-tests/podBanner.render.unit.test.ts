/**
 * Drawing a banner end to end on real sharp, with the pod, settings, CDN and
 * upload faked: which pictures each engine fetches, that the result is a JPEG
 * of the size asked for, and that a failure to draw or upload is one plain
 * error (a refusal passes through untouched) with nothing uploaded.
 */
jest.mock('../../../podPromo/podPromo.settings', () => ({ loadPromoSettings: jest.fn() }));
jest.mock('../../../podPromo/podPromo.pod', () => ({ loadPodBannerData: jest.fn() }));
jest.mock('../../../podPromo/podPromo.link', () => ({ ensureTrackingLink: jest.fn() }));
jest.mock('../../../podPromo/podPromo.generate', () => ({ brandLogoUrl: jest.fn() }));
jest.mock('../../../podPromo/podPromo.copy', () => ({ loadCopy: jest.fn() }));
jest.mock('../../../podPromo/banner/banner.images', () => ({ ...jest.requireActual('../../../podPromo/banner/banner.images'), fetchImage: jest.fn() }));
jest.mock('@modules/platform/upload/upload.service', () => ({ uploadToImagekit: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));

import sharp from 'sharp';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { uploadToImagekit } from '@modules/platform/upload/upload.service';
import { loadPromoSettings } from '../../../podPromo/podPromo.settings';
import { loadPodBannerData, type PodBannerData } from '../../../podPromo/podPromo.pod';
import { ensureTrackingLink } from '../../../podPromo/podPromo.link';
import { brandLogoUrl } from '../../../podPromo/podPromo.generate';
import { loadCopy } from '../../../podPromo/podPromo.copy';
import { fetchImage } from '../../../podPromo/banner/banner.images';
import { styleForCategories } from '../../../podPromo/banner/banner.styleMap';
import type { MediaAssetDoc } from '../../../mediaAsset/mediaAsset.model';
import * as template from '../../podBanner.template';
import { designSchema } from '../../podBanner.design';
import { bannerContext, bannerFolder, drawCustom, drawTemplate, uploadBanner, type BannerContext } from '../../podBanner.render';

const fetchMock = fetchImage as jest.MockedFunction<typeof fetchImage>;
const upload = uploadToImagekit as jest.MockedFunction<typeof uploadToImagekit>;
const brandUrl = brandLogoUrl as jest.MockedFunction<typeof brandLogoUrl>;

const POD_ID = '665f1c2ab3d4e5f6a7b8c9d0';
const ASSET = '665f1c2ab3d4e5f6a7b8c9d1';
const png = () => sharp({ create: { width: 50, height: 50, channels: 4, background: '#3366cc' } }).png().toBuffer();
const asset = (url: string, kind: MediaAssetDoc['kind']) => ({ _id: ASSET, url, kind }) as unknown as MediaAssetDoc;

const data: PodBannerData = {
  id: POD_ID,
  title: 'Jam night',
  description: 'Open mic',
  start: new Date('2026-12-04T14:30:00.000Z'),
  end: null,
  is_free: true,
  price: 0,
  includes: [],
  place_label: 'The Loft',
  place_detail: 'Indiranagar',
  club_id: 'c1',
  club_name: 'Music Club',
  city_id: 'l1',
  city_name: 'Bengaluru',
  category_names: ['Music'],
  photo_urls: ['https://ik.imagekit.io/d/pod-1.jpg', 'https://ik.imagekit.io/d/pod-2.jpg'],
  url: 'https://mweb.duncit.com/club/music/pod/jam',
  venue: { name: 'The Loft', line: '', address: '', photo_url: '', kit: { logo_url: 'https://ik.imagekit.io/d/venue-logo.png', instagram_handle: '', photo_urls: [], tagline: '', bio: '', collab_opt_in: false } },
  host: null,
};
const ctx: BannerContext = { data, link: { id: 'sl1', code: 'aB3xY9Zq', short_url: 'https://duncit.com/aB3xY9Zq', utm_campaign: 'pod-promo-a7b8c9d0' }, cta: '' };

beforeEach(async () => {
  jest.restoreAllMocks();
  fetchMock.mockReset();
  const bytes = await png();
  fetchMock.mockImplementation(async (url: string) => (url.includes('missing') ? null : bytes));
  upload.mockReset();
  brandUrl.mockReset().mockResolvedValue('');
  (loadCopy as jest.Mock).mockResolvedValue((key: string) => ({ free: 'Free', kicker: 'Coming up', kickerSoon: 'Save the date', cta: 'Book now' })[key] ?? '');
  (loadPromoSettings as jest.Mock).mockResolvedValue({ utm_prefix: 'pod-promo', cta_text: 'Grab a seat' });
  (loadPodBannerData as jest.Mock).mockResolvedValue(data);
  (ensureTrackingLink as jest.Mock).mockResolvedValue(ctx.link);
});

describe('bannerContext', () => {
  it('reads the pod and its promotions tracking link, filed under the person', async () => {
    expect(await bannerContext(POD_ID, 'u1')).toEqual({ data, link: ctx.link, cta: 'Grab a seat' });
    expect(ensureTrackingLink).toHaveBeenCalledWith(data, 'pod-promo', 'u1');
  });
});

describe('drawTemplate', () => {
  const choices = { style: null, background_asset_id: null, photo_asset_id: null, logo_asset_ids: [], sticker_asset_id: null, headline: '', cta_text: '' };

  it('draws a JPEG of the size asked, from the pod photo when no image was picked', async () => {
    const jpeg = await drawTemplate(ctx, 'STORY', choices, { logos: [] });
    expect(await sharp(jpeg).metadata()).toMatchObject({ format: 'jpeg', width: 1080, height: 1920 });
    expect(fetchMock).toHaveBeenCalledWith('https://ik.imagekit.io/d/pod-1.jpg');
  });

  it('fetches every picked image and the brand logo, and uses the headline and button text', async () => {
    brandUrl.mockResolvedValue('https://ik.imagekit.io/d/brand.png');
    const layers = jest.spyOn(template, 'templateLayers');
    const assets = { photo: asset('https://ik.imagekit.io/d/photo.png', 'PHOTO'), background: asset('https://ik.imagekit.io/d/bg.png', 'BACKGROUND'), logos: [asset('https://ik.imagekit.io/d/l1.png', 'LOGO'), asset('https://ik.imagekit.io/d/missing.png', 'LOGO')], sticker: asset('https://ik.imagekit.io/d/s.png', 'STICKER') };
    await drawTemplate(ctx, 'SQUARE', { ...choices, style: 'SPORT_NIGHT', headline: 'Open mic, loud', cta_text: 'Join us' }, assets);
    expect(fetchMock.mock.calls.map(([url]) => url).sort()).toEqual(
      ['bg.png', 'brand.png', 'l1.png', 'missing.png', 'photo.png', 's.png'].map((name) => `https://ik.imagekit.io/d/${name}`).sort()
    );
    const input = layers.mock.calls[0][0];
    expect(input).toMatchObject({ size: 'SQUARE', style: 'SPORT_NIGHT', copy: { title: 'Open mic, loud', cta: 'Join us' } });
    expect(input.pictures.logos).toHaveLength(1);
    expect(input.pictures.background).toBeInstanceOf(Buffer);
  });

  it('does not fetch the pod photo when a lone background takes its place, and picks the style from the category', async () => {
    const layers = jest.spyOn(template, 'templateLayers');
    // Without button text of its own, the banner takes the promotions' button text.
    await drawTemplate({ ...ctx, cta: 'Grab a seat' }, 'PORTRAIT', choices, { background: asset('https://ik.imagekit.io/d/bg.png', 'BACKGROUND'), logos: [] });
    expect(fetchMock).not.toHaveBeenCalledWith('https://ik.imagekit.io/d/pod-1.jpg');
    expect(layers.mock.calls[0][0]).toMatchObject({ style: styleForCategories(['Music']), copy: { cta: 'Grab a seat', title: 'Jam night' } });
  });

  it('turns a failure while drawing into one plain error, logged', async () => {
    jest.spyOn(template, 'templateLayers').mockRejectedValueOnce(new Error('vips exploded'));
    const error = await drawTemplate(ctx, 'SQUARE', choices, { logos: [] }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(GraphQLError);
    expect(error).toMatchObject({ message: 'The banner could not be drawn. Try again; if it keeps failing, report it.', extensions: { code: 'INTERNAL_SERVER_ERROR' } });
    expect(logs.server.error).toHaveBeenCalledWith('pod-banner', 'drawn', expect.objectContaining({ error: expect.any(Error) }));
  });

  it('passes a refusal through untouched', async () => {
    const refusal = new GraphQLError('nope', { extensions: { code: 'BAD_USER_INPUT' } });
    jest.spyOn(template, 'templateLayers').mockRejectedValueOnce(refusal);
    await expect(drawTemplate(ctx, 'SQUARE', choices, { logos: [] })).rejects.toBe(refusal);
  });
});

describe('drawCustom', () => {
  it('fetches only the pictures the layout names, draws the brand wordmark without a brand logo, and makes a QR code', async () => {
    const design = designSchema({ width: 1080, height: 1080 }).parse({
      background: { color: '#111111', pod_photo: 1, scrim: { color: '#000000', opacity: 0.4 } },
      layers: [
        { type: 'text', text: 'Jam night', x: 72, y: 120, width: 936, font: 'display', size: 120, color: '#FFFFFF' },
        { type: 'image', source: 'asset', asset_id: ASSET, x: 880, y: 72, w: 128, h: 64 },
        { type: 'image', source: 'brand_logo', x: 72, y: 40, w: 240, h: 64 },
        { type: 'image', source: 'venue_logo', x: 72, y: 900, w: 120, h: 120 },
        { type: 'image', source: 'qr', x: 820, y: 820, w: 200, h: 200 },
      ],
    });
    const jpeg = await drawCustom(ctx, 'SQUARE', design, new Map([[ASSET, asset('https://ik.imagekit.io/d/logo.png', 'LOGO')]]));
    expect(await sharp(jpeg).metadata()).toMatchObject({ format: 'jpeg', width: 1080, height: 1080 });
    expect(fetchMock.mock.calls.map(([url]) => url).sort()).toEqual(['https://ik.imagekit.io/d/logo.png', 'https://ik.imagekit.io/d/pod-2.jpg', 'https://ik.imagekit.io/d/venue-logo.png']);
    expect(brandUrl).toHaveBeenCalledTimes(1);
  });

  it('uses the admin brand logo when there is one, and draws without a host logo the pod lacks', async () => {
    brandUrl.mockResolvedValue('https://ik.imagekit.io/d/brand.png');
    const design = designSchema({ width: 1200, height: 628 }).parse({
      background: { color: '#FFFFFF' },
      layers: [
        { type: 'image', source: 'brand_logo', x: 72, y: 40, w: 240, h: 64 },
        { type: 'image', source: 'host_logo', x: 72, y: 300, w: 120, h: 120 },
      ],
    });
    const jpeg = await drawCustom(ctx, 'LANDSCAPE', design, new Map());
    expect(await sharp(jpeg).metadata()).toMatchObject({ width: 1200, height: 628 });
    expect(fetchMock).toHaveBeenCalledWith('https://ik.imagekit.io/d/brand.png');
  });
});

describe('uploadBanner', () => {
  it('files the JPEG under the pod, named by size and engine, and returns its address', async () => {
    upload.mockResolvedValueOnce({ url: 'https://ik.imagekit.io/d/story-template.jpg', fileId: 'f' });
    expect(await uploadBanner(Buffer.from('jpeg'), POD_ID, 'STORY', 'TEMPLATE')).toBe('https://ik.imagekit.io/d/story-template.jpg');
    expect(upload).toHaveBeenCalledWith({ fileBytes: Buffer.from('jpeg'), fileName: 'story-template.jpg', folder: bannerFolder(POD_ID), tags: ['pod-banner'] });
    expect(bannerFolder(POD_ID)).toMatch(new RegExp(`/marketing/banners/${POD_ID}$`));
  });

  it('says plainly that an upload failed', async () => {
    upload.mockRejectedValueOnce(new Error('ECONNRESET'));
    await expect(uploadBanner(Buffer.from('x'), POD_ID, 'SQUARE', 'CUSTOM')).rejects.toThrow('The banner could not be uploaded. Try again; if it keeps failing, report it.');
  });
});
