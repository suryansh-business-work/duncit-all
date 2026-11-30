import { isValidObjectId } from 'mongoose';
import { auditActorName } from '@utils/audit-actor';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { badField, notFound } from '../mediaAsset/mediaAsset.errors';
import { PodBannerModel, type PodBannerDoc } from './podBanner.model';
import { parseCreate, parseDesignInput, parseUpdate, type TemplateChoices, type TemplateValues } from './podBanner.input';
import { parseDesign } from './podBanner.design';
import { resolveBannerPod } from './podBanner.link';
import { designAssets, templateAssetIds, templateAssets } from './podBanner.assets';
import { bannerContext, drawCustom, drawTemplate, uploadBanner, type BannerContext } from './podBanner.render';
import { bannerCanvas, bannerTarget } from './podBanner.target';
import { pubBanner } from './podBanner.pub';
import { BANNER_LIMITS, POD_BANNER_DIMENSIONS, SIZE_LABELS, type PodBannerSize } from './podBanner.types';

/** What the resolvers call: the list, one banner, the pod lookup and canvas, and making, changing and deleting banners. */
const TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['name', 'pod_title', 'club_name'],
  sortFields: { created_at: 'created_at', name: 'name', pod_start: 'pod_start', size: 'size' },
  filterFields: {
    engine: { type: 'enum' },
    size: { type: 'enum' },
    pod_id: { type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

interface Actor {
  id: string;
}

const missing = () => notFound('That banner does not exist or was deleted.');

async function loadBanner(id: string): Promise<PodBannerDoc> {
  const doc = isValidObjectId(id) ? await PodBannerModel.findById(id).lean<PodBannerDoc>() : null;
  if (!doc) throw missing();
  return doc;
}

const clip = (text: string, max: number) => [...text].slice(0, max).join('');

/** The name a banner gets when nobody typed one: "<pod title> · <size>". */
export const defaultBannerName = (podTitle: string, size: PodBannerSize) => clip(`${podTitle} · ${SIZE_LABELS[size]}`, BANNER_LIMITS.name);

/**
 * The name to keep when a banner is drawn again with a blank name: one the
 * person typed stays; one that is only the old default ("Jam night · Portrait")
 * is dropped, so a new size or a renamed pod gets its own default.
 */
const typedName = (doc: Pick<PodBannerDoc, 'name' | 'pod_title' | 'size'>) => (doc.name === defaultBannerName(doc.pod_title, doc.size) ? '' : doc.name);

/** The fields a drawing refreshes: the pod as it is now, the size, the picture and the tracking link. */
function drawnFields(ctx: BannerContext, size: PodBannerSize, name: string, image_url: string) {
  const { data, link } = ctx;
  return {
    name: clip(name.trim(), BANNER_LIMITS.name) || defaultBannerName(data.title, size),
    pod_id: data.id,
    pod_title: data.title,
    pod_start: data.start,
    club_name: data.club_name,
    city_name: data.city_name,
    pod_url: data.url,
    size,
    ...POD_BANNER_DIMENSIONS[size],
    image_url,
    tracking_url: link.short_url,
    short_link_id: link.id,
  };
}

async function stamp(actor: Actor, creating: boolean) {
  const name = await auditActorName(actor.id);
  const updated = { updated_by: actor.id, updated_by_name: name };
  return creating ? { ...updated, created_by: actor.id, created_by_name: name } : updated;
}

async function drawTemplateBanner(podId: string, values: TemplateValues, actor: Actor) {
  const assets = await templateAssets(values.choices);
  const ctx = await bannerContext(podId, actor.id);
  const image = await uploadBanner(await drawTemplate(ctx, values.size, values.choices, assets), podId, values.size, 'TEMPLATE');
  const template: TemplateChoices = values.choices;
  return { ...drawnFields(ctx, values.size, values.name, image), engine: 'TEMPLATE', template, design: null, asset_ids: templateAssetIds(assets) };
}

async function drawCustomBanner(podId: string, size: PodBannerSize, name: string, json: string, actor: Actor) {
  const design = parseDesign(json, POD_BANNER_DIMENSIONS[size]);
  const ctx = await bannerContext(podId, actor.id);
  const assets = await designAssets(design, ctx.data);
  const image = await uploadBanner(await drawCustom(ctx, size, design, assets), podId, size, 'CUSTOM');
  return { ...drawnFields(ctx, size, name, image), engine: 'CUSTOM', template: null, design, asset_ids: [...assets.keys()] };
}

async function save(id: string, fields: Record<string, unknown>) {
  const doc = await PodBannerModel.findByIdAndUpdate(id, { $set: fields }, { new: true }).lean<PodBannerDoc>();
  if (!doc) throw missing();
  return pubBanner(doc);
}

export const podBannerService = {
  async table(query?: TableQueryInput | null) {
    const page = await runTableQuery<PodBannerDoc>(PodBannerModel, {}, query, TABLE_CONFIG);
    return { ...page, rows: page.docs.map(pubBanner) };
  },

  get: async (id: string) => pubBanner(await loadBanner(id)),
  target: (link: string) => bannerTarget(link),
  canvas: (size: PodBannerSize) => bannerCanvas(size),

  async create(input: unknown, actor: Actor) {
    const values = parseCreate(input);
    const podId = await resolveBannerPod(values.pod, 'pod');
    const fields = await drawTemplateBanner(podId, values, actor);
    const doc = await PodBannerModel.create({ ...fields, ...(await stamp(actor, true)) });
    return pubBanner(doc.toObject<PodBannerDoc>());
  },

  async design(input: unknown, actor: Actor) {
    const values = parseDesignInput(input);
    const podId = await resolveBannerPod(values.pod, 'pod');
    const fields = await drawCustomBanner(podId, values.size, values.name, values.design_json, actor);
    const doc = await PodBannerModel.create({ ...fields, ...(await stamp(actor, true)) });
    return pubBanner(doc.toObject<PodBannerDoc>());
  },

  /** A template banner drawn again with new choices, from the pod as it is now (still published and public). */
  async update(id: string, input: unknown, actor: Actor) {
    const doc = await loadBanner(id);
    if (doc.engine !== 'TEMPLATE') throw badField('id', 'This banner has a custom layout; change it with updatePodBannerDesign.');
    const values = parseUpdate(input);
    const podId = await resolveBannerPod(String(doc.pod_id), 'pod');
    // A blank name keeps one the person typed; an old default is replaced by the new one.
    const named = { ...values, name: values.name || typedName(doc) };
    return save(id, { ...(await drawTemplateBanner(podId, named, actor)), ...(await stamp(actor, false)) });
  },

  async updateDesign(id: string, json: string, actor: Actor) {
    const doc = await loadBanner(id);
    if (doc.engine !== 'CUSTOM') throw badField('id', 'This banner is made from a template; change it with updatePodBanner.');
    const podId = await resolveBannerPod(String(doc.pod_id), 'pod');
    return save(id, { ...(await drawCustomBanner(podId, doc.size, typedName(doc), json, actor)), ...(await stamp(actor, false)) });
  },

  /** The record goes; the picture stays on the CDN for any post already scheduled with it. */
  async remove(id: string) {
    if (!isValidObjectId(id)) throw missing();
    const result = await PodBannerModel.deleteOne({ _id: id });
    if (result.deletedCount === 0) throw missing();
    return true;
  },
};
