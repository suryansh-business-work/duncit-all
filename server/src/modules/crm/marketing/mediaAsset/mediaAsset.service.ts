import { Types, isValidObjectId } from 'mongoose';
import { auditActorName } from '@utils/audit-actor';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { MediaAssetModel, type MediaAssetDoc } from './mediaAsset.model';
import { parseAdd, parseUpdate } from './mediaAsset.input';
import { ingestImage } from './mediaAsset.ingest';
import { notFound } from './mediaAsset.errors';

/** What the resolvers call: the library's list, one image, and adding, changing and removing one. */
const TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['name', 'tags'],
  sortFields: { created_at: 'created_at', name: 'name', kind: 'kind', size_bytes: 'size_bytes' },
  filterFields: {
    kind: { type: 'enum' },
    source: { type: 'enum' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

/** Only images that were not removed are listed or offered for banners. */
const LIVE = { archived_at: null };

/** An image as the API answers it; one without its own preview shows the full image. */
export function pubAsset(doc: MediaAssetDoc) {
  return {
    id: String(doc._id),
    name: doc.name,
    kind: doc.kind,
    url: doc.url,
    thumbnail_url: doc.thumbnail_url || doc.url,
    mime: doc.mime,
    width: doc.width,
    height: doc.height,
    size_bytes: doc.size_bytes,
    tags: doc.tags,
    source: doc.source,
    source_url: doc.source_url,
    created_by_name: doc.created_by_name,
    created_at: doc.created_at.toISOString(),
    updated_at: doc.updated_at.toISOString(),
  };
}

const missing = () => notFound('That Media Library image does not exist or was removed.');

async function loadLive(id: string): Promise<MediaAssetDoc> {
  const doc = isValidObjectId(id) ? await MediaAssetModel.findOne({ _id: id, ...LIVE }).lean<MediaAssetDoc>() : null;
  if (!doc) throw missing();
  return doc;
}

/** The live library images among these ids — what a banner may still be made with. */
export function liveAssets(ids: readonly string[]): Promise<MediaAssetDoc[]> {
  const wanted = ids.filter((id) => isValidObjectId(id)).map((id) => new Types.ObjectId(id));
  if (wanted.length === 0) return Promise.resolve([]);
  return MediaAssetModel.find({ _id: { $in: wanted }, ...LIVE }).lean<MediaAssetDoc[]>().exec();
}

interface Actor {
  id: string;
}

export const mediaAssetService = {
  async table(query?: TableQueryInput | null) {
    const page = await runTableQuery<MediaAssetDoc>(MediaAssetModel, LIVE, query, TABLE_CONFIG);
    return { ...page, rows: page.docs.map(pubAsset) };
  },

  get: async (id: string) => pubAsset(await loadLive(id)),

  /** Checked first, then downloaded and measured; nothing is saved when any step refuses. */
  async add(input: unknown, actor: Actor) {
    const values = parseAdd(input);
    const ingested = await ingestImage(values.url, values);
    const doc = await MediaAssetModel.create({
      name: values.name,
      kind: values.kind,
      tags: values.tags,
      ...ingested,
      created_by: actor.id,
      created_by_name: await auditActorName(actor.id),
      updated_by: actor.id,
    });
    return pubAsset(doc.toObject<MediaAssetDoc>());
  },

  async update(id: string, input: unknown, actor: Actor) {
    const values = parseUpdate(input);
    if (!isValidObjectId(id)) throw missing();
    const doc = await MediaAssetModel.findOneAndUpdate({ _id: id, ...LIVE }, { $set: { ...values, updated_by: actor.id } }, { new: true }).lean<MediaAssetDoc>();
    if (!doc) throw missing();
    return pubAsset(doc);
  },

  /** Archived, never erased: banners made with it keep their picture. */
  async remove(id: string, actor: Actor) {
    if (!isValidObjectId(id)) throw missing();
    const result = await MediaAssetModel.updateOne({ _id: id, ...LIVE }, { $set: { archived_at: new Date(), archived_by: actor.id, updated_by: actor.id } });
    if (result.matchedCount === 0) throw missing();
    return true;
  },
};
