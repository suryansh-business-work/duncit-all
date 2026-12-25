/**
 * Pair the English and Hindi recordings of Learning videos (by the code in the
 * file name) and fill file sizes from what the upload recorded.
 *
 *   npm run backfill:learning-media:dry     # report only
 *   npm run backfill:learning-media         # write
 *
 * Idempotent: an existing pair_key or size is never replaced, and anything not
 * certain is listed, never written. The logic lives in
 * `learning.backfill.ts`, where it is tested.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectForMigration } from './lib/migration-db';
import { backfillLearningMedia } from '@modules/support/tutorial/learning.backfill';

const DRY = process.argv.includes('--dry-run');

async function main() {
  await connectForMigration({ dry: DRY });
  const result = await backfillLearningMedia({ dryRun: DRY });

  console.log(`pairs to make            : ${result.pairs.length}`);
  console.log(`pairs already made       : ${result.already_paired}`);
  console.log(`sizes to fill            : ${result.sizes.length}`);
  console.log(`recordings with no size  : ${result.no_size.length}`);
  console.log(`unsure (never written)   : ${result.unsure.length}`);
  for (const row of result.unsure) {
    console.log(`  ${row.id} [${row.portal ?? '-'} ${row.language} #${row.sort_order}] ${row.title} :: ${row.reason}; maybe ${row.suggestions.join(', ') || 'none'}`);
  }
  if (!DRY) console.log(`fields written           : ${result.written}`);
  console.log(`\n${DRY ? 'DRY RUN, nothing written.' : 'Done.'}`);
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
