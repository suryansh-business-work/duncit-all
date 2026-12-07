import { logs } from '@observability/log';
import { AppBuildModel, type AppBuildApp, type AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import { configuredIdentifier, MOBILE_APP_IDS, otherApps } from '@modules/platform/appBuild/appRegistry';
import { StoreReleaseIssueModel } from '@modules/platform/appBuild/storeRelease.model';
import { IosSigningModel } from '@modules/platform/appBuild/iosSigning.model';
import { recordMobileAudit } from './mobileApp.audit';

/**
 * Which app each old record belongs to.
 *
 * Records from before the Duncit CRM app carry no `app`, and every reader
 * already takes "no app" to mean the member app — so nothing has to be migrated
 * for the split to be right. What this adds is proof: a dry run that says which
 * records can be shown to be the member app's, and an apply step that writes it
 * down for exactly those. A record whose identifier says otherwise is never
 * touched; it is listed for a person.
 */

const UNOWNED = { app: { $exists: false } };
const PLATFORMS: readonly AppBuildPlatform[] = ['ANDROID', 'IOS'];
const MAX_LISTED = 50;

export interface OwnershipRecord {
  id: string;
  label: string;
  reason: string;
}

export interface OwnershipReport {
  /** Builds with no app whose identifier is the member app's. */
  provable_builds: number;
  /** Builds with no app that cannot be shown to be anyone's, or that another app's identifier is on. */
  ambiguous_builds: number;
  /** Builds that name an app but carry another app's identifier. */
  mismatched_builds: number;
  unowned_issues: number;
  unowned_signing: number;
  /** The first of the ones a person has to look at. */
  needs_review: OwnershipRecord[];
}

type Identifiers = Record<AppBuildApp, string>;

async function identifiersOf(platform: AppBuildPlatform): Promise<Identifiers> {
  const [DUNCIT, CRM, VENUE] = await Promise.all([
    configuredIdentifier('DUNCIT', platform),
    configuredIdentifier('CRM', platform),
    configuredIdentifier('VENUE', platform),
  ]);
  return { DUNCIT, CRM, VENUE };
}

/** The builds of one platform that can be shown to be the member app's. Nothing, while its identifier is not set. */
const provableFilter = (platform: AppBuildPlatform, ids: Identifiers) => ({
  ...UNOWNED,
  platform,
  bundle_id: ids.DUNCIT || { $in: [] },
});

const ambiguousFilter = (platform: AppBuildPlatform, ids: Identifiers) => ({
  ...UNOWNED,
  platform,
  bundle_id: { $ne: ids.DUNCIT },
});

const mismatchFilter = (platform: AppBuildPlatform, ids: Identifiers) => ({
  platform,
  $or: [
    ...MOBILE_APP_IDS.flatMap((app) => otherApps(app).flatMap((other) => (ids[other] ? [{ app, bundle_id: ids[other] }] : []))),
    // Keeps the list non-empty, which $or requires, and matches nothing.
    { _id: { $in: [] } },
  ],
});

async function listed(filter: Record<string, unknown>, reason: string): Promise<OwnershipRecord[]> {
  const builds = await AppBuildModel.find(filter, { build_no: 1, version: 1, bundle_id: 1 }).sort({ created_at: -1 }).limit(MAX_LISTED).lean();
  return builds.map((b) => ({
    id: String(b._id),
    label: `${b.build_no} v${b.version} ${b.bundle_id || '—'}`,
    reason,
  }));
}

/** The dry run. Reads only. */
export async function mobileOwnershipReport(): Promise<OwnershipReport> {
  const report: OwnershipReport = {
    provable_builds: 0,
    ambiguous_builds: 0,
    mismatched_builds: 0,
    unowned_issues: await StoreReleaseIssueModel.countDocuments(UNOWNED),
    unowned_signing: await IosSigningModel.countDocuments(UNOWNED),
    needs_review: [],
  };
  for (const platform of PLATFORMS) {
    const ids = await identifiersOf(platform);
    const [provable, ambiguous, mismatched] = await Promise.all([
      AppBuildModel.countDocuments(provableFilter(platform, ids)),
      AppBuildModel.countDocuments(ambiguousFilter(platform, ids)),
      AppBuildModel.countDocuments(mismatchFilter(platform, ids)),
    ]);
    report.provable_builds += provable;
    report.ambiguous_builds += ambiguous;
    report.mismatched_builds += mismatched;
    report.needs_review.push(
      ...(await listed(mismatchFilter(platform, ids), 'OTHER_IDENTIFIER')),
      ...(await listed(ambiguousFilter(platform, ids), 'NO_IDENTIFIER'))
    );
  }
  report.needs_review = report.needs_review.slice(0, MAX_LISTED);
  return report;
}

/**
 * Write `app: DUNCIT` on every build that can be shown to be the member app's.
 * Running it again changes nothing; undoing it is unsetting the same field,
 * which every reader treats the same way. Ambiguous records are left alone.
 */
export async function applyMobileOwnership(by: string): Promise<OwnershipReport> {
  let updated = 0;
  for (const platform of PLATFORMS) {
    const ids = await identifiersOf(platform);
    const res = await AppBuildModel.updateMany(provableFilter(platform, ids), { $set: { app: 'DUNCIT' } });
    updated += res.modifiedCount;
  }
  logs.server.warn('mobileApp', 'ownershipApplied', { by, updated });
  await recordMobileAudit({ app: 'DUNCIT', action: 'OWNERSHIP_APPLIED', summary: `${updated} build(s)`, actor: by });
  return mobileOwnershipReport();
}
