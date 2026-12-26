import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { GraphQLError } from 'graphql';
import mongoose from 'mongoose';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { getUrlConfigs } from '@config/url-configs';
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { dispatchWorkflow, githubRepoConfig, listWorkflowRuns, requireGithubRepoConfig, type GithubRepoConfig, type WorkflowRun } from '@utils/github-actions';
import { sanitizeSpec, type ReelSpec } from './reel.edit';
import { ACTIVE_EXPORT_STATUSES, ReelExportModel, type IReelExport } from './reel.export.model';
import { deleteExportFile } from './reel.export.store';
import { completeUpload, prepareUpload, reelExportService, staleCloudFilters, toPubExport } from './reel.export.service';
import { badInput, load, str, toPub, type ReelActor } from './reel.shared';

/**
 * A reel rendered off the browser — what lets an MCP client (which has no
 * browser) export, and what the studio offers as "Render in the cloud".
 *
 * The render runs on a GitHub Actions runner (`.github/workflows/reel-render.yml`),
 * never on the VPS, which is also the production server. The runner bundles the
 * SAME composition the studio's player draws (`portals/marketing/.../composition`)
 * and renders it with Remotion's server renderer, so a cloud export and a browser
 * export of one reel are the same frames.
 *
 * The runner is handed one credential for one export: a random token, stored
 * here only as its sha256, good for a few hours and only while the export is
 * still going. With it the runner can read that reel's spec, report progress,
 * get an upload ticket for that file, and complete or fail that record — and
 * nothing else. It never gets a user session.
 *
 * A runner that cannot reach the server cannot report that it failed, so a
 * watchdog (`reconcileCloudRuns`) asks GitHub how each unfinished export's run
 * ended. A render lost to the network is dispatched once more.
 */

const WORKFLOW_FILE = 'reel-render.yml';
export const TOKEN_TTL_MS = 3 * 60 * 60_000;
/** The first dispatch and one more. */
const MAX_ATTEMPTS = 2;
const WATCHDOG_MS = 60_000;
/** The most unfinished exports one watchdog pass looks at. */
const WATCHDOG_BATCH = 50;
/** Room for GitHub's clock being behind this server's when runs are listed by date. */
const CLOCK_SKEW_MS = 5 * 60_000;

export interface ReelCloudExportInput {
  muted?: boolean | null;
  scale?: number | null;
}

const refuse = (code: string, message: string) => new GraphQLError(message, { extensions: { code } });
const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

/** The branch whose workflow and composition render: staging's server renders staging's code. */
const renderRef = (): string => (process.env.APP_ENV === 'staging' ? 'staging' : 'main');

/** A downloadable file name out of the reel's name. */
function fileNameOf(name: string): string {
  const words = name.toLowerCase().split(/[^\da-z]+/).filter(Boolean);
  return `${words.join('-') || 'reel'}.mp4`;
}

/** Every asset the edit draws or plays — the runner downloads these before the first frame. */
export function assetIdsInSpec(spec: ReelSpec): string[] {
  const ids = new Set<string>();
  for (const scene of spec.scenes) {
    if (scene.asset_id) ids.add(scene.asset_id);
    for (const overlay of scene.overlays ?? []) ids.add(overlay.asset_id);
  }
  if (spec.music?.asset_id) ids.add(spec.music.asset_id);
  if (spec.voiceover?.asset_id) ids.add(spec.voiceover.asset_id);
  if (spec.brand.watermark_asset_id) ids.add(spec.brand.watermark_asset_id);
  if (spec.end_card?.logo_asset_id) ids.add(spec.end_card.logo_asset_id);
  return [...ids];
}

/** The run's title, as `run-name` in the workflow builds it. */
const runTitle = (doc: IReelExport): string => `Reel Render ${String(doc._id)} attempt ${doc.dispatch_attempt}`;

const tokenFields = (token: string) => ({
  render_token_hash: sha256(token),
  render_token_expires_at: new Date(Date.now() + TOKEN_TTL_MS),
  dispatched_at: new Date(),
});

/** Hand one attempt to GitHub. */
async function dispatch(cfg: GithubRepoConfig, doc: IReelExport, token: string): Promise<void> {
  const { serverUrl } = await getUrlConfigs();
  await dispatchWorkflow(cfg, WORKFLOW_FILE, renderRef(), {
    export_id: String(doc._id),
    api_url: serverUrl.replace(/\/$/, ''),
    render_token: token,
    attempt: String(doc.dispatch_attempt),
  });
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : 'GitHub refused to start the render.');

/**
 * Queue a failed export once more, with a new token, so the lost run can no
 * longer report into it. False when it has had its second attempt, is no longer
 * going, or GitHub is not configured; the caller then closes it as FAILED.
 */
async function redispatch(doc: IReelExport): Promise<boolean> {
  const cfg = await githubRepoConfig();
  if (!cfg) return false;
  const token = randomBytes(32).toString('hex');
  // The claim is the update's own filter: two callers cannot both re-dispatch.
  const next = await ReelExportModel.findOneAndUpdate(
    { _id: doc._id, status: { $in: ACTIVE_EXPORT_STATUSES }, dispatch_attempt: { $not: { $gte: MAX_ATTEMPTS } } },
    { $set: { ...tokenFields(token), status: 'QUEUED', dispatch_attempt: MAX_ATTEMPTS, progress: 0, run_url: '', stored_name: '' } },
    { new: true }
  );
  if (!next) return false;
  if (doc.stored_name) await deleteExportFile(doc.stored_name);
  try {
    await dispatch(cfg, next, token);
  } catch (error) {
    await reelExportService.fail(String(next._id), `The render could not be started again: ${messageOf(error)}`);
    logs.server.warn('reel', 'cloudExportRedispatch', { export_id: String(next._id), msg: messageOf(error) });
    return true;
  }
  logs.server.info('reel', 'cloudExportRedispatched', { export_id: String(next._id) });
  return true;
}

const endedReason = (conclusion: string | null): string => {
  if (conclusion === 'success') return 'The render run finished without delivering the file. Open its GitHub Actions run, then export again.';
  if (conclusion === 'cancelled') return 'The render run was cancelled on GitHub. Export again.';
  return 'The render run failed. Open its GitHub Actions run to see why, then export again.';
};

/** A run has ended and its export is still unfinished: the runner's last word never arrived. */
async function closeEndedRun(doc: IReelExport, run: WorkflowRun): Promise<void> {
  if (run.conclusion === 'failure' && (await redispatch(doc))) return;
  await ReelExportModel.updateOne({ _id: doc._id, status: { $in: ACTIVE_EXPORT_STATUSES } }, { $set: { run_url: run.url } });
  await reelExportService.fail(String(doc._id), endedReason(run.conclusion));
  logs.server.warn('reel', 'cloudExportRunEnded', { export_id: String(doc._id), conclusion: run.conclusion, run_url: run.url });
}

/** Match every unfinished cloud export to its GitHub run and close the ones whose run has ended. */
export async function reconcileCloudRuns(): Promise<void> {
  const docs = await ReelExportModel.find({ engine: 'CLOUD', status: { $in: ACTIVE_EXPORT_STATUSES } })
    .sort({ created_at: 1 })
    .limit(WATCHDOG_BATCH);
  if (docs.length === 0) return;
  const cfg = await githubRepoConfig();
  if (!cfg) return;
  const oldest = Math.min(...docs.map((doc) => (doc.dispatched_at ?? doc.created_at).getTime()));
  const runs = await listWorkflowRuns(cfg, WORKFLOW_FILE, new Date(oldest - CLOCK_SKEW_MS));
  for (const doc of docs) {
    const run = runs.find((candidate) => candidate.title === runTitle(doc));
    if (run?.status === 'completed') await closeEndedRun(doc, run);
  }
}

export const startReelRenderWatchdog = (): (() => void) =>
  startClusterJob({
    component: 'reel',
    operation: 'renderWatchdog',
    firstDelayMs: WATCHDOG_MS,
    intervalMs: WATCHDOG_MS,
    run: reconcileCloudRuns,
  });

/**
 * Start a cloud render of a reel. The record is written BEFORE the dispatch, so
 * the run always has a row to report to; when GitHub refuses, the row is kept as
 * FAILED with GitHub's reason rather than vanishing.
 */
export async function requestCloudExport(projectId: string, input: ReelCloudExportInput | null | undefined, actor: ReelActor) {
  const project = await load(projectId);
  const spec = sanitizeSpec(project.spec, project.assets);
  if (spec.scenes.length === 0) throw badInput('Add at least one scene before exporting.');
  const scale = input?.scale ?? 1;
  if (!Number.isFinite(scale) || scale < 0.25 || scale > 2) throw badInput('The export size is out of range.');
  const busy = await ReelExportModel.exists({
    project_id: String(project._id),
    engine: 'CLOUD',
    status: { $in: ACTIVE_EXPORT_STATUSES },
    $nor: staleCloudFilters(Date.now()),
  });
  if (busy) throw refuse('CONFLICT', 'A cloud render of this reel is already running. Wait for it to finish.');
  const cfg = await requireGithubRepoConfig();
  const token = randomBytes(32).toString('hex');
  const doc = await ReelExportModel.create({
    project_id: String(project._id),
    project_name: project.name,
    engine: 'CLOUD',
    status: 'QUEUED',
    file_name: fileNameOf(project.name),
    container: 'mp4',
    mime_type: 'video/mp4',
    video_codec: 'h264',
    fps: spec.fps,
    width: Math.round(spec.width * scale),
    height: Math.round(spec.height * scale),
    scale,
    muted: Boolean(input?.muted),
    requested_by_user_id: actor.id,
    requested_by_email: actor.email,
    ...tokenFields(token),
  });
  try {
    await dispatch(cfg, doc, token);
  } catch (error) {
    const message = messageOf(error);
    doc.set({ status: 'FAILED', error: message.slice(0, 500), completed_at: new Date() });
    await doc.save();
    logs.server.warn('reel', 'cloudExportDispatch', { export_id: String(doc._id), msg: message });
    throw refuse('DISPATCH_FAILED', `The cloud render could not start: ${message}`);
  }
  logs.server.info('reel', 'cloudExportQueued', { export_id: String(doc._id), project_id: String(project._id), by: actor.email });
  return toPubExport(doc);
}

/* ------------------------------ the runner's side ------------------------------ */

/** The export a runner's token opens, or null: wrong id, wrong token, expired, or no longer going. */
export async function runnerExport(id: string, token: string): Promise<IReelExport | null> {
  if (!mongoose.isValidObjectId(id) || !token) return null;
  const doc = await ReelExportModel.findById(id).select('+render_token_hash');
  if (!doc || doc.engine !== 'CLOUD' || !doc.render_token_hash) return null;
  const expected = Buffer.from(doc.render_token_hash, 'hex');
  const given = Buffer.from(sha256(token), 'hex');
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (!doc.render_token_expires_at || doc.render_token_expires_at.getTime() < Date.now()) return null;
  return ACTIVE_EXPORT_STATUSES.includes(doc.status) ? doc : null;
}

/** What the runner renders: the reel as the studio reads it, the assets to fetch first, and the options. */
export async function runnerJob(doc: IReelExport) {
  const project = await toPub(await load(doc.project_id));
  if (doc.status === 'QUEUED') {
    doc.status = 'RENDERING';
    await doc.save();
  }
  const licenseKey = String((await getRuntimeEnvValue('REMOTION_LICENSE_KEY')) ?? '').trim();
  return {
    export_id: String(doc._id),
    file_name: doc.file_name,
    scale: doc.scale,
    muted: doc.muted,
    license_key: licenseKey,
    used_asset_ids: assetIdsInSpec(project.spec),
    project: { id: project.id, name: project.name, spec: project.spec, assets: project.assets },
  };
}

export interface RunnerProgress {
  progress?: unknown;
  run_url?: unknown;
  duration_ms?: unknown;
}

/**
 * The runner's heartbeat: how far it is, and its run link the first time. An
 * update even when nothing changed, because it is also the clock the staleness
 * check reads (`updated_at`) — a plain save with no change would not move it.
 */
export async function runnerProgress(doc: IReelExport, report: RunnerProgress): Promise<void> {
  const set: Record<string, number | string> = {};
  if (typeof report.progress === 'number' && Number.isFinite(report.progress)) set.progress = Math.min(1, Math.max(0, report.progress));
  if (typeof report.run_url === 'string' && report.run_url.startsWith('https://github.com/')) set.run_url = report.run_url.slice(0, 300);
  if (typeof report.duration_ms === 'number' && report.duration_ms > 0) set.duration_ms = Math.round(report.duration_ms);
  await ReelExportModel.updateOne({ _id: doc._id, status: { $in: ACTIVE_EXPORT_STATUSES } }, { $set: { ...set, updated_at: new Date() } });
}

export const runnerUpload = (doc: IReelExport, sizeBytes: number) => prepareUpload(doc, sizeBytes, doc.requested_by_user_id);

export async function runnerComplete(doc: IReelExport) {
  return toPubExport(await completeUpload(doc));
}

/**
 * The runner reports why it stopped; the record keeps the reason and loses any
 * part-file. A render lost to the network is queued once more instead.
 */
export async function runnerFail(doc: IReelExport, error: unknown, network = false): Promise<void> {
  if (network && (await redispatch(doc))) return;
  const reason = typeof error === 'string' ? str(error) : '';
  await reelExportService.fail(String(doc._id), reason || 'The cloud render failed.');
}
