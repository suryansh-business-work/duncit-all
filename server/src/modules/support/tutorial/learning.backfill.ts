import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { TutorialModel } from './tutorial.model';
import { planBackfill, storedLink, type BackfillPlan, type BackfillRow } from './learning.backfill.plan';

/**
 * Pairs the English and Hindi recordings and fills the file sizes of videos
 * stored before either was recorded. Safe to run again: each write is guarded by
 * the field still being empty.
 */

async function readRows(): Promise<BackfillRow[]> {
  const docs = await TutorialModel.find({})
    .select('title portal playlist sort_order language pair_key size_bytes video_url thumbnail_url')
    .lean();
  return docs.map((doc) => ({
    id: String(doc._id),
    title: doc.title,
    portal: doc.portal || null,
    playlist: doc.playlist || null,
    sort_order: doc.sort_order ?? 0,
    language: doc.language,
    pair_key: doc.pair_key || null,
    size_bytes: doc.size_bytes ?? 0,
    video_url: doc.video_url,
    thumbnail_url: doc.thumbnail_url ?? '',
  }));
}

/** Stored link -> the size the upload recorded. */
async function uploadSizes(rows: readonly BackfillRow[]): Promise<Map<string, number>> {
  const links = rows.filter((row) => !row.size_bytes).map((row) => storedLink(row.video_url));
  const files = await MediaFileModel.find({ url: { $in: links } }).select('url size_bytes').lean();
  return new Map(files.map((file) => [file.url, file.size_bytes]));
}

async function write(plan: BackfillPlan): Promise<number> {
  const pairs = plan.pairs.flatMap((pair) =>
    pair.ids.map((_id) => ({ updateOne: { filter: { _id, pair_key: { $in: [null, ''] } }, update: { $set: { pair_key: pair.code } } } }))
  );
  const sizes = plan.sizes.map(({ id, size_bytes }) => ({
    updateOne: { filter: { _id: id, size_bytes: { $in: [null, 0] } }, update: { $set: { size_bytes } } },
  }));
  const changes = [...pairs, ...sizes];
  if (changes.length === 0) return 0;
  const result = await TutorialModel.bulkWrite(changes);
  return result.modifiedCount;
}

export async function backfillLearningMedia({ dryRun }: { dryRun: boolean }): Promise<BackfillPlan & { written: number }> {
  const rows = await readRows();
  const plan = planBackfill(rows, await uploadSizes(rows));
  return { ...plan, written: dryRun ? 0 : await write(plan) };
}
