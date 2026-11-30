/**
 * Banners in the database, with real pods, short links and Media Library
 * images; only drawing and uploading are faked. A pod is found from any link
 * a person pastes but must be published and public; every picked image must
 * be live and of the right kind; nothing is saved when any step refuses; an
 * update keeps a name the person typed but not an old default.
 */
jest.mock('@modules/crm/marketing/podBanner/podBanner.render', () => ({
  ...jest.requireActual('@modules/crm/marketing/podBanner/podBanner.render'),
  bannerContext: jest.fn(),
  drawTemplate: jest.fn(),
  drawCustom: jest.fn(),
  uploadBanner: jest.fn(),
}));

import { Types } from 'mongoose';
import { PodModel } from '@modules/pods/pod/pod.model';
import { ShortLinkModel } from '../../../shortLink.model';
import { MediaAssetModel } from '../../../mediaAsset/mediaAsset.model';
import { loadPodBannerData } from '../../../podPromo/podPromo.pod';
import { bannerContext, drawCustom, drawTemplate, uploadBanner } from '../../podBanner.render';
import { PodBannerModel } from '../../podBanner.model';
import { defaultBannerName, podBannerService } from '../../podBanner.service';

const context = bannerContext as jest.MockedFunction<typeof bannerContext>;
const template = drawTemplate as jest.MockedFunction<typeof drawTemplate>;
const custom = drawCustom as jest.MockedFunction<typeof drawCustom>;
const upload = uploadBanner as jest.MockedFunction<typeof uploadBanner>;

const actor = { id: new Types.ObjectId().toHexString() };
const LINK = { id: new Types.ObjectId().toHexString(), code: 'trK8mQ2a', short_url: 'https://duncit.com/trK8mQ2a', utm_campaign: 'pod-promo-x' };
let seq = 0;

async function pod(over: Record<string, unknown> = {}) {
  seq += 1;
  const doc = await PodModel.create({
    pod_hosts_id: [new Types.ObjectId()],
    pod_date_time: new Date(Date.now() + 3 * 86_400_000),
    pod_type: 'FREE',
    is_active: true,
    pod_id: `bn-pod-${seq}`,
    pod_title: 'Jam night',
    pod_description: 'An open mic for anyone who plays.',
    club_id: new Types.ObjectId(),
    ...over,
  });
  return { id: String(doc._id), podId: doc.pod_id };
}

async function asset(kind: string, over: Record<string, unknown> = {}) {
  const doc = await MediaAssetModel.create({ name: `${kind} image`, kind, url: `https://ik.imagekit.io/d/${kind}-${seq}.png`, mime: 'image/png', width: 200, height: 100, size_bytes: 10, source: 'UPLOAD', ...over });
  return String(doc._id);
}

const layout = (layers: unknown[], background: Record<string, unknown> = { color: '#111111' }) => JSON.stringify({ background, layers });
const text = { type: 'text', text: 'Jam night', x: 72, y: 120, width: 900, font: 'display', size: 100, color: '#FFFFFF' };

beforeEach(async () => {
  await Promise.all([PodBannerModel.deleteMany({}), MediaAssetModel.deleteMany({}), PodModel.deleteMany({}), ShortLinkModel.deleteMany({})]);
  context.mockReset().mockImplementation(async (podId: string) => ({ data: { ...(await loadPodBannerData(podId)), photo_urls: ['https://ik.imagekit.io/d/pod.jpg'] }, link: LINK, cta: '' }));
  template.mockReset().mockResolvedValue(Buffer.from('jpeg'));
  custom.mockReset().mockResolvedValue(Buffer.from('jpeg'));
  upload.mockReset().mockImplementation(async (_jpeg, podId, size, engine) => `https://ik.imagekit.io/d/${podId}/${size}-${engine}.jpg`);
});

describe('createPodBanner', () => {
  it('makes a template banner from a pod short id with every kind of image, and saves what it drew', async () => {
    const { id, podId } = await pod();
    const [bg, photo, l1, l2, sticker] = [await asset('BACKGROUND'), await asset('PHOTO'), await asset('LOGO'), await asset('LOGO'), await asset('STICKER')];
    const made = await podBannerService.create({ pod: podId, size: 'STORY', style: 'SPORT_NIGHT', background_asset_id: bg, photo_asset_id: photo, logo_asset_ids: [l1, l2], sticker_asset_id: sticker, headline: 'Loud night' }, actor);
    expect(made).toMatchObject({
      name: 'Jam night · Story',
      pod_id: id,
      pod_title: 'Jam night',
      engine: 'TEMPLATE',
      size: 'STORY',
      width: 1080,
      height: 1920,
      image_url: `https://ik.imagekit.io/d/${id}/STORY-TEMPLATE.jpg`,
      tracking_url: LINK.short_url,
      design_json: '',
      asset_ids: [bg, photo, l1, l2, sticker],
      template: { style: 'SPORT_NIGHT', background_asset_id: bg, photo_asset_id: photo, logo_asset_ids: [l1, l2], sticker_asset_id: sticker, headline: 'Loud night', cta_text: '' },
    });
    expect(context).toHaveBeenCalledWith(id, actor.id);
    const [, size, choices, assets] = template.mock.calls[0];
    expect(size).toBe('STORY');
    expect(choices.headline).toBe('Loud night');
    expect(assets.logos.map((each) => String(each._id))).toEqual([l1, l2]);
    expect(upload).toHaveBeenCalledWith(Buffer.from('jpeg'), id, 'STORY', 'TEMPLATE');
    const stored = await PodBannerModel.findById(made.id).lean();
    expect(String(stored?.created_by)).toBe(actor.id);
    expect(String(stored?.short_link_id)).toBe(LINK.id);
  });

  it('finds the pod from its page link, its id or its short link', async () => {
    const { id, podId } = await pod();
    await ShortLinkModel.collection.insertOne({ code: 'aB3xY9Zq', destination_url: `https://mweb.duncit.com/club/music/pod/${podId}`, is_active: true });
    for (const link of [`https://mweb.duncit.com/club/music/pod/${podId}`, id, 'https://duncit.com/aB3xY9Zq', 'aB3xY9Zq']) {
      expect((await podBannerService.create({ pod: link, size: 'SQUARE' }, actor)).pod_id).toBe(id);
    }
  });

  it('follows a short link only once, and only to a page that names a pod', async () => {
    const { podId } = await pod();
    await ShortLinkModel.collection.insertMany([
      { code: 'hop1Code', destination_url: 'https://duncit.com/hop2Code', is_active: true },
      { code: 'hop2Code', destination_url: `https://mweb.duncit.com/pod/${podId}`, is_active: true },
      { code: 'clubOnly', destination_url: 'https://mweb.duncit.com/club/music', is_active: true },
    ]);
    for (const link of ['https://duncit.com/hop1Code', 'clubOnly', `https://mweb.duncit.com/pod/not-${podId}`]) {
      await expect(podBannerService.create({ pod: link, size: 'SQUARE' }, actor)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    }
    expect((await podBannerService.create({ pod: 'hop2Code', size: 'SQUARE' }, actor)).pod_title).toBe('Jam night');
  });

  it('refuses a hidden, unpublished or cancelled pod, and text that names no pod, saving nothing', async () => {
    const hidden = await pod({ is_hidden: true });
    const draft = await pod({ is_active: false });
    const cancelled = await pod({ deleted_at: new Date() });
    for (const link of [hidden.podId, draft.podId]) {
      await expect(podBannerService.create({ pod: link, size: 'SQUARE' }, actor)).rejects.toThrow('pod: This pod is not published and public, so a banner cannot be made for it.');
    }
    for (const link of [cancelled.podId, 'no-such-pod', 'https://duncit.com/zz9Zz9zz', 'https://duncit.com/about/team/jobs']) {
      await expect(podBannerService.create({ pod: link, size: 'SQUARE' }, actor)).rejects.toMatchObject({ message: 'No pod matches that link.', extensions: { code: 'NOT_FOUND' } });
    }
    expect(template).not.toHaveBeenCalled();
    expect(await PodBannerModel.countDocuments()).toBe(0);
  });

  it('refuses a removed image and one of the wrong kind, naming the field', async () => {
    const { podId } = await pod();
    const photo = await asset('PHOTO');
    const removed = await asset('LOGO', { archived_at: new Date() });
    await expect(podBannerService.create({ pod: podId, size: 'SQUARE', logo_asset_ids: [photo] }, actor)).rejects.toThrow('logo_asset_ids.0: Pick a LOGO image; this one is a PHOTO.');
    await expect(podBannerService.create({ pod: podId, size: 'SQUARE', logo_asset_ids: [removed] }, actor)).rejects.toThrow('logo_asset_ids.0: That Media Library image does not exist or was removed.');
    await expect(podBannerService.create({ pod: podId, size: 'SQUARE', background_asset_id: photo }, actor)).rejects.toThrow('background_asset_id: Pick a BACKGROUND image');
    await expect(podBannerService.create({ pod: podId, size: 'SQUARE', sticker_asset_id: photo }, actor)).rejects.toThrow('sticker_asset_id: Pick a STICKER image');
    expect(await PodBannerModel.countDocuments()).toBe(0);
  });

  it('takes a BACKGROUND image as the photo', async () => {
    const { podId } = await pod();
    const bg = await asset('BACKGROUND');
    expect((await podBannerService.create({ pod: podId, size: 'SQUARE', photo_asset_id: bg }, actor)).asset_ids).toEqual([bg]);
  });

  it('saves nothing when drawing or uploading fails', async () => {
    const { podId } = await pod();
    template.mockRejectedValueOnce(new Error('could not be drawn'));
    await expect(podBannerService.create({ pod: podId, size: 'SQUARE' }, actor)).rejects.toThrow('could not be drawn');
    upload.mockRejectedValueOnce(new Error('could not be uploaded'));
    await expect(podBannerService.create({ pod: podId, size: 'SQUARE' }, actor)).rejects.toThrow('could not be uploaded');
    expect(await PodBannerModel.countDocuments()).toBe(0);
  });
});

describe('designPodBanner', () => {
  it('saves a custom layout with the images it uses', async () => {
    const { id, podId } = await pod();
    const logo = await asset('LOGO');
    const json = layout([text, { type: 'image', source: 'asset', asset_id: logo, x: 880, y: 72, w: 128, h: 64 }, { type: 'image', source: 'qr', x: 820, y: 820, w: 200, h: 200 }]);
    const made = await podBannerService.design({ pod: podId, size: 'SQUARE', name: 'Chat layout', design_json: json }, actor);
    expect(made).toMatchObject({ name: 'Chat layout', engine: 'CUSTOM', template: null, asset_ids: [logo], image_url: `https://ik.imagekit.io/d/${id}/SQUARE-CUSTOM.jpg` });
    expect(JSON.parse(made.design_json)).toMatchObject({ background: { color: '#111111' }, layers: [{ type: 'text', max_lines: 3 }, { source: 'asset' }, { source: 'qr' }] });
    expect(custom).toHaveBeenCalledTimes(1);
  });

  it('refuses a pod photo the pod does not have, a partner logo nobody gave, and a removed image', async () => {
    const { podId } = await pod();
    const removed = await asset('LOGO', { archived_at: new Date() });
    const at = (layers: unknown[], background?: Record<string, unknown>) => podBannerService.design({ pod: podId, size: 'SQUARE', design_json: layout(layers, background) }, actor);
    await expect(at([{ type: 'image', source: 'pod_photo', index: 3, x: 0, y: 0, w: 10, h: 10 }])).rejects.toThrow('design_json.layers.0.index: The pod has 1 photo(s); use an index from 0 to 0.');
    await expect(at([text], { color: '#000000', pod_photo: 2 })).rejects.toThrow('design_json.background.pod_photo: The pod has 1 photo(s)');
    await expect(at([text, { type: 'image', source: 'venue_logo', x: 0, y: 0, w: 10, h: 10 }])).rejects.toThrow('design_json.layers.1.source: The venue gave no logo.');
    await expect(at([{ type: 'image', source: 'host_logo', x: 0, y: 0, w: 10, h: 10 }])).rejects.toThrow('design_json.layers.0.source: The host gave no logo.');
    await expect(at([{ type: 'image', source: 'asset', asset_id: removed, x: 0, y: 0, w: 10, h: 10 }])).rejects.toThrow('design_json.layers.0.asset_id: That Media Library image does not exist or was removed.');
    await expect(at([text], { color: '#000000', asset_id: await asset('STICKER') })).rejects.toThrow('design_json.background.asset_id: Pick a BACKGROUND or PHOTO image');
    await expect(at([{ ...text, size: 900 }])).rejects.toThrow('design_json.layers.0.size: Use 12 to 300.');
    expect(custom).not.toHaveBeenCalled();
    expect(await PodBannerModel.countDocuments()).toBe(0);
  });

  it('draws the first pod photo when no index is given, and says when the pod has no photos at all', async () => {
    const { podId } = await pod();
    const photo = { type: 'image', source: 'pod_photo', x: 0, y: 0, w: 100, h: 100 };
    expect((await podBannerService.design({ pod: podId, size: 'SQUARE', design_json: layout([photo]) }, actor)).engine).toBe('CUSTOM');
    context.mockImplementationOnce(async (podDocId: string) => ({ data: { ...(await loadPodBannerData(podDocId)), photo_urls: [] }, link: LINK, cta: '' }));
    await expect(podBannerService.design({ pod: podId, size: 'SQUARE', design_json: layout([photo]) }, actor)).rejects.toThrow('design_json.layers.0.index: The pod has no photos.');
  });
});

describe('updating', () => {
  it('draws a template banner again at a new size, and an old default name follows the size', async () => {
    const { podId } = await pod();
    const made = await podBannerService.create({ pod: podId, size: 'PORTRAIT' }, actor);
    expect(made.name).toBe(defaultBannerName('Jam night', 'PORTRAIT'));
    const changed = await podBannerService.update(made.id, { size: 'SQUARE', style: 'CALM_WELLNESS' }, actor);
    expect(changed).toMatchObject({ id: made.id, name: 'Jam night · Square', size: 'SQUARE', width: 1080, height: 1080, template: { style: 'CALM_WELLNESS' } });
  });

  it('keeps a name the person typed when the new name is blank, and takes a new one when given', async () => {
    const { podId } = await pod();
    const made = await podBannerService.create({ pod: podId, size: 'PORTRAIT', name: 'Diwali feed post' }, actor);
    expect((await podBannerService.update(made.id, { size: 'LANDSCAPE', name: '' }, actor)).name).toBe('Diwali feed post');
    expect((await podBannerService.update(made.id, { size: 'LANDSCAPE', name: 'WhatsApp' }, actor)).name).toBe('WhatsApp');
  });

  it('refuses to change a template banner whose pod was hidden since', async () => {
    const { id, podId } = await pod();
    const made = await podBannerService.create({ pod: podId, size: 'SQUARE' }, actor);
    await PodModel.updateOne({ _id: id }, { $set: { is_hidden: true } });
    await expect(podBannerService.update(made.id, { size: 'SQUARE' }, actor)).rejects.toThrow('This pod is not published and public');
  });

  it('keeps each engine to its own update', async () => {
    const { podId } = await pod();
    const made = await podBannerService.create({ pod: podId, size: 'SQUARE' }, actor);
    const drawn = await podBannerService.design({ pod: podId, size: 'SQUARE', design_json: layout([text]) }, actor);
    await expect(podBannerService.updateDesign(made.id, layout([text]), actor)).rejects.toThrow('id: This banner is made from a template; change it with updatePodBanner.');
    await expect(podBannerService.update(drawn.id, { size: 'SQUARE' }, actor)).rejects.toThrow('id: This banner has a custom layout; change it with updatePodBannerDesign.');
  });

  it('reports a banner deleted while it was being drawn again as gone, without bringing it back', async () => {
    const { podId } = await pod();
    const made = await podBannerService.create({ pod: podId, size: 'SQUARE' }, actor);
    template.mockImplementationOnce(async () => {
      await PodBannerModel.deleteOne({ _id: made.id });
      return Buffer.from('jpeg');
    });
    await expect(podBannerService.update(made.id, { size: 'STORY' }, actor)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    expect(await PodBannerModel.countDocuments()).toBe(0);
  });

  it('replaces a custom layout, keeping its typed name and size', async () => {
    const { podId } = await pod();
    const drawn = await podBannerService.design({ pod: podId, size: 'STORY', name: 'Story v1', design_json: layout([text]) }, actor);
    const changed = await podBannerService.updateDesign(drawn.id, layout([{ ...text, text: 'Tonight' }]), actor);
    expect(changed).toMatchObject({ id: drawn.id, name: 'Story v1', size: 'STORY', height: 1920 });
    expect(JSON.parse(changed.design_json).layers[0].text).toBe('Tonight');
  });
});

describe('reading and deleting', () => {
  it('lists banners newest first, finds by pod title and filters by engine', async () => {
    const jam = await pod();
    const quiz = await pod({ pod_title: 'Quiz evening' });
    const first = await podBannerService.create({ pod: jam.podId, size: 'SQUARE' }, actor);
    const second = await podBannerService.design({ pod: quiz.podId, size: 'SQUARE', design_json: layout([text]) }, actor);
    await PodBannerModel.updateOne({ _id: first.id }, { $set: { created_at: new Date('2026-11-01T00:00:00Z') } }, { timestamps: false });
    expect((await podBannerService.table()).rows.map((row) => row.id)).toEqual([second.id, first.id]);
    expect((await podBannerService.table({ search: 'quiz' })).rows.map((row) => row.id)).toEqual([second.id]);
    expect((await podBannerService.table({ filters: [{ field: 'engine', op: 'eq', value: 'TEMPLATE' }] })).rows.map((row) => row.id)).toEqual([first.id]);
    expect(await podBannerService.get(first.id)).toMatchObject({ id: first.id, engine: 'TEMPLATE' });
  });

  it('deletes the record only once, and answers NOT_FOUND after', async () => {
    const { podId } = await pod();
    const made = await podBannerService.create({ pod: podId, size: 'SQUARE' }, actor);
    expect(await podBannerService.remove(made.id)).toBe(true);
    await expect(podBannerService.remove(made.id)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(podBannerService.get(made.id)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(podBannerService.remove('nope')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(podBannerService.updateDesign('nope', '{}', actor)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});

describe('podBannerTarget', () => {
  it('answers the words a banner may use about a pod, and refuses a hidden one', async () => {
    const { id, podId } = await pod({ pod_title: 'Sunday Pickleball' });
    const target = await podBannerService.target(`https://mweb.duncit.com/pod/${podId}`);
    expect(target).toMatchObject({ pod_id: id, title: 'Sunday Pickleball', photo_urls: [], venue_name: '', host_name: '', has_venue_logo: false, has_host_logo: false });
    expect(new Date(target.starts_at).getTime()).toBeGreaterThan(Date.now());
    expect(target.date).not.toBe('');
    expect(target.price).not.toBe('');
    const hidden = await pod({ is_hidden: true });
    await expect(podBannerService.target(hidden.podId)).rejects.toThrow('link: This pod is not published and public');
  });

  it('describes the canvas of a size', () => {
    expect(podBannerService.canvas('LANDSCAPE')).toMatchObject({ width: 1200, height: 628 });
  });
});
