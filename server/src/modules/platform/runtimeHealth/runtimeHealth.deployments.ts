import { SERVER_ENV } from '@observability/log';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { RuntimeDeploymentModel, type IRuntimeDeployment } from './runtimeDeployment.model';
import type { DeploymentReport } from './runtimeHealth.validation';

/**
 * The deployment ledger's reads and its one write. The environment is always
 * this server's own — a report cannot file itself under another one.
 */

export interface RuntimeDeploymentView {
  id: string;
  environment: string;
  release: string;
  services: string[];
  status: string;
  smokePassed: boolean | null;
  smokeSummary: string | null;
  rolledBack: boolean;
  startedAt: string;
  finishedAt: string | null;
  runUrl: string | null;
}

export function toDeploymentView(doc: IRuntimeDeployment): RuntimeDeploymentView {
  return {
    id: String(doc._id),
    environment: doc.environment,
    release: doc.release,
    services: [...doc.services],
    status: doc.status,
    smokePassed: doc.smoke_passed ?? null,
    smokeSummary: doc.smoke_summary ?? null,
    rolledBack: doc.rolled_back,
    startedAt: doc.started_at.toISOString(),
    finishedAt: doc.finished_at ? doc.finished_at.toISOString() : null,
    runUrl: doc.run_url ?? null,
  };
}

/** What a report changes. STARTED reopens the row (a re-run); any other status closes it. */
function updateFor(report: DeploymentReport, now: Date) {
  const started = report.status === 'STARTED';
  return {
    $set: {
      release: report.release,
      services: [...new Set(report.services)],
      status: report.status,
      rolled_back: report.status === 'ROLLED_BACK' || report.rolled_back === true,
      finished_at: started ? null : now,
      smoke_passed: report.smoke_passed ?? null,
      smoke_summary: report.smoke_summary ?? null,
      ...(report.run_url ? { run_url: report.run_url } : {}),
      ...(report.notes === undefined ? {} : { notes: report.notes }),
    },
    $setOnInsert: { started_at: now },
  };
}

function upsertOnce(report: DeploymentReport, now: Date): Promise<IRuntimeDeployment> {
  return RuntimeDeploymentModel.findOneAndUpdate(
    { environment: SERVER_ENV, run_id: report.run_id },
    updateFor(report, now),
    { upsert: true, new: true, runValidators: true },
  ).exec();
}

/**
 * Record one report, idempotently. Two reports racing for a new run can both
 * try the insert; the loser hits the unique index and simply updates the row
 * the winner made.
 */
export async function recordDeployment(report: DeploymentReport): Promise<RuntimeDeploymentView> {
  const now = new Date();
  try {
    return toDeploymentView(await upsertOnce(report, now));
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    return toDeploymentView(await upsertOnce(report, now));
  }
}

/**
 * The newest run here in the deploy workflow's own snake_case shape — what the
 * production promotion gate reads from GET /runtime-health/deployments/latest.
 */
export interface DeploymentRecord {
  run_id: string;
  release: string;
  services: string[];
  status: string;
  smoke_passed: boolean | null;
  smoke_summary: string | null;
  rolled_back: boolean;
  run_url: string | null;
  started_at: string;
  finished_at: string | null;
}

export async function latestDeployment(): Promise<DeploymentRecord | null> {
  const doc = await RuntimeDeploymentModel.findOne({ environment: SERVER_ENV }).sort({ started_at: -1 });
  if (!doc) return null;
  return {
    run_id: doc.run_id,
    release: doc.release,
    services: [...doc.services],
    status: doc.status,
    smoke_passed: doc.smoke_passed ?? null,
    smoke_summary: doc.smoke_summary ?? null,
    rolled_back: doc.rolled_back,
    run_url: doc.run_url ?? null,
    started_at: doc.started_at.toISOString(),
    finished_at: doc.finished_at ? doc.finished_at.toISOString() : null,
  };
}

export async function recentDeployments(limit = 20): Promise<RuntimeDeploymentView[]> {
  const docs = await RuntimeDeploymentModel.find({ environment: SERVER_ENV }).sort({ started_at: -1 }).limit(limit);
  return docs.map(toDeploymentView);
}
