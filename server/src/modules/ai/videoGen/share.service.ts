import { randomBytes } from 'node:crypto';
import { getUrlConfigs } from '@config/url-configs';
import { ReelExportModel, type IReelExport } from '@modules/ai/reel/reel.export.model';
import { exportFileUrl } from '@modules/ai/reel/reel.export.store';
import { shortLinkService } from '@modules/crm/marketing/shortLink.service';
import { addRunDecisionListener, continueRun, startRun, userActor } from '@modules/crm/marketing/runs/marketingRun.service';
import type { MarketingRunDecision, MarketingRunDoc } from '@modules/crm/marketing/runs/marketingRun.model';
import { signedLink } from '@utils/signed-link';
import { trimTrailingSlash } from '@utils/url';
import { insightsOf } from './insights';
import { VideoShareModel, VideoViewModel, type IVideoShare, type ShareVisibility } from './share.model';
import { loadVideo } from './project.service';
import { badInput, conflict, isId, iso, line, notFound, type VideoActor } from './videoGen.shared';

/** Sharing a finished video: its watch page, who may open it, and the manager's yes it waits for. */

export interface ShareInput {
  title?: string | null;
  description?: string | null;
  cta_label?: string | null;
  cta_url?: string | null;
}

/** How long a watch page's video link works; every request with it still checks the share. */
export const WATCH_LINK_MS = 10 * 60_000;
export const watchLink = signedLink('video-gen-watch', WATCH_LINK_MS);

const newSlug = (title: string): string => {
  const words = title.toLowerCase().split(/[^a-z\d]+/).filter(Boolean).slice(0, 6).join('-').slice(0, 48);
  return `${words || 'video'}-${randomBytes(4).toString('hex')}`;
};

async function loadShare(id: string): Promise<IVideoShare> {
  const doc = isId(id) ? await VideoShareModel.findById(id) : null;
  if (!doc) throw notFound('That shared video no longer exists.');
  return doc;
}

/** A finished export of this video's own reel; nothing else can be shared from here. */
async function exportOf(reelProjectId: string, exportId: string): Promise<IReelExport> {
  const doc = isId(exportId) ? await ReelExportModel.findOne({ _id: exportId, project_id: reelProjectId }) : null;
  if (!doc) throw badInput('Pick one of this video’s exports.');
  if (doc.status !== 'READY' || !doc.stored_name) throw badInput('That export is not finished yet.');
  if (!doc.mime_type.startsWith('video/')) throw badInput('Only a video export can be shared.');
  return doc;
}

function fields(input: ShareInput, fallbackTitle: string) {
  const title = line(input.title, 100) || fallbackTitle;
  const cta_url = line(input.cta_url, 500);
  if (cta_url && !cta_url.startsWith('https://')) throw badInput('The button’s link must start with https://.');
  return { title, description: line(input.description, 500), cta_label: line(input.cta_label, 60), cta_url };
}

export const watchUrl = async (slug: string): Promise<string> => `${trimTrailingSlash((await getUrlConfigs()).websiteUrl)}/watch/${slug}`;

/** A share as staff read it: its links, whether it waits on a manager, and how it is doing. */
export async function toPubShare(doc: IVideoShare) {
  const id = String(doc._id);
  const [watch_url, link, file] = await Promise.all([watchUrl(doc.slug), shortLinkService.existingShare('VIDEO', id), ReelExportModel.findById(doc.export_id)]);
  return {
    id,
    project_id: doc.project_id,
    export_id: doc.export_id,
    slug: doc.slug,
    title: doc.title,
    description: doc.description,
    cta_label: doc.cta_label,
    cta_url: doc.cta_url,
    visibility: doc.visibility,
    awaiting_approval: doc.approval_run_id !== '',
    watch_url,
    short_url: link?.url ?? null,
    short_link_id: link?.id ?? null,
    download_url: file?.stored_name ? await exportFileUrl(file.stored_name) : null,
    width: file?.width ?? 0,
    height: file?.height ?? 0,
    duration_ms: file?.duration_ms ?? 0,
    size_bytes: file?.size_bytes ?? 0,
    insights: await insightsOf(id, file?.duration_ms ?? 0, link?.id ?? null),
    created_by: doc.created_by,
    created_at: iso(doc.created_at),
    published_at: iso(doc.published_at),
  };
}

/** Make it public: the page opens, and its short link is minted the first time. */
async function publish(doc: IVideoShare, userId: string): Promise<void> {
  await VideoShareModel.updateOne({ _id: doc._id }, { $set: { visibility: 'PUBLIC', approval_run_id: '', published_at: doc.published_at ?? new Date() } });
  await shortLinkService.share('VIDEO', String(doc._id), userId);
}

/** Ask a manager. The run shows in Approvals with the video's name and link; until then it stays private. */
async function askToPublish(doc: IVideoShare, actor: VideoActor): Promise<void> {
  if (doc.approval_run_id) throw conflict('This video is already waiting for a manager’s approval.');
  const runId = await startRun({
    workflow: 'REEL',
    name: `Make a video public: ${doc.title}`,
    trigger: 'USER',
    actor: await userActor(actor),
    links: { reel_id: doc.reel_project_id },
    approval_required: true,
  });
  await VideoShareModel.updateOne({ _id: doc._id, approval_run_id: '' }, { $set: { approval_run_id: runId } });
}

/** A manager decided. Acts only on a share that still waits on this very run. */
export async function onShareDecision(run: MarketingRunDoc, decision: MarketingRunDecision): Promise<void> {
  const doc = await VideoShareModel.findOne({ approval_run_id: String(run._id) });
  if (!doc) return;
  if (decision !== 'APPROVED') {
    await VideoShareModel.updateOne({ _id: doc._id }, { $set: { approval_run_id: '' } });
    return;
  }
  await continueRun(String(run._id), (ctx) => ctx.step('publish', 'Made public', () => publish(doc, doc.created_by_id)));
}

// REEL runs are Reel Studio's too; this listener acts only on the ones a share waits on.
addRunDecisionListener('REEL', onShareDecision);

export const shareService = {
  async list(projectId: string) {
    const docs = await VideoShareModel.find({ project_id: projectId }).sort({ created_at: -1 }).limit(50);
    return Promise.all(docs.map(toPubShare));
  },

  async create(projectId: string, exportId: string, input: ShareInput, actor: VideoActor) {
    const project = await loadVideo(projectId);
    if (!project.reel_project_id) throw badInput('Build the edit and export it before sharing.');
    await exportOf(project.reel_project_id, exportId);
    const defaults = { ...input, cta_label: input.cta_label ?? project.brief.cta_label, cta_url: input.cta_url ?? project.brief.cta_url };
    const doc = await VideoShareModel.create({
      ...fields(defaults, project.name),
      project_id: projectId,
      reel_project_id: project.reel_project_id,
      export_id: exportId,
      slug: newSlug(project.name),
      created_by_id: actor.id,
      created_by: actor.email,
    });
    return toPubShare(doc);
  },

  async update(id: string, input: ShareInput) {
    const doc = await loadShare(id);
    doc.set(fields(input, doc.title));
    await doc.save();
    return toPubShare(doc);
  },

  /** Private at once, whoever asks. Public at once for a manager, after a manager's yes for anyone else. */
  async setVisibility(id: string, visibility: ShareVisibility, actor: VideoActor) {
    const doc = await loadShare(id);
    if (visibility === 'PRIVATE') await VideoShareModel.updateOne({ _id: doc._id }, { $set: { visibility: 'PRIVATE', approval_run_id: '' } });
    else if (doc.visibility === 'PUBLIC') return toPubShare(doc);
    else if (actor.manager) await publish(doc, actor.id);
    else await askToPublish(doc, actor);
    return toPubShare(await loadShare(id));
  },

  async remove(id: string) {
    const doc = await loadShare(id);
    await VideoViewModel.deleteMany({ share_id: id });
    await VideoShareModel.deleteOne({ _id: doc._id });
    return true;
  },
};

/** The public share behind a slug, with its finished file; null when there is none to show. */
export async function publicShare(slug: string): Promise<{ share: IVideoShare; file: IReelExport } | null> {
  const share = await VideoShareModel.findOne({ slug: line(slug, 80), visibility: 'PUBLIC' });
  const file = share ? await ReelExportModel.findOne({ _id: share.export_id, status: 'READY' }) : null;
  return share && file?.stored_name ? { share, file } : null;
}

/** What the watch page is told. */
export async function watchVideo(slug: string) {
  const found = await publicShare(slug);
  if (!found) return null;
  const { share, file } = found;
  const { serverUrl } = await getUrlConfigs();
  return {
    slug: share.slug,
    title: share.title,
    description: share.description,
    cta_label: share.cta_label,
    cta_url: share.cta_url,
    media_url: `${trimTrailingSlash(serverUrl)}/video-gen/watch/${watchLink.sign(String(share._id))}`,
    mime_type: file.mime_type,
    width: file.width,
    height: file.height,
    duration_ms: file.duration_ms,
    published_at: iso(share.published_at),
  };
}
