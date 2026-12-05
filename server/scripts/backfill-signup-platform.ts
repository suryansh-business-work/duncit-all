/**
 * Fill `signup.platform` for accounts created before it was recorded, from
 * each account's earliest app session or sign-in (stored as INFERRED).
 *
 *   npm run backfill:signup-platform:dry     # report only
 *   npm run backfill:signup-platform         # write
 *
 * Optional: new accounts record it themselves. Until this runs, older accounts
 * show as UNKNOWN on Admin > User Management > Real-Time Dashboard.
 *
 * Idempotent: it only writes accounts that have no sign-up platform yet. The
 * logic lives in `user.signup.backfill.ts`, where it is tested.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectForMigration } from './lib/migration-db';
import { backfillSignupPlatforms } from '@modules/access/user/user.signup.backfill';

const DRY = process.argv.includes('--dry-run');

async function main() {
  await connectForMigration({ dry: DRY });
  const result = await backfillSignupPlatforms({ dryRun: DRY });

  console.log(`accounts with an earliest record: ${result.inferred}`);
  for (const [platform, count] of Object.entries(result.by_platform)) console.log(`  ${platform.padEnd(8)}: ${count}`);
  if (!DRY) console.log(`accounts updated                : ${result.written}`);
  console.log(`\n${DRY ? 'DRY RUN, nothing written.' : 'Done.'} Only signup.platform / signup.source are set, never overwritten.`);
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
