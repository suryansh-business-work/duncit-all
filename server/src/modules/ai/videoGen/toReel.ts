import { ReelProjectModel, type IReelProject, type ReelAsset, type ReelMessage } from '@modules/ai/reel/reel.model';
import { REEL_LIMITS, sanitizeSpec, type ReelEndCard, type ReelLowerThird, type ReelScene, type ReelSpec, type ReelText } from '@modules/ai/reel/reel.edit';
import { MAX_ASSETS, shortId } from '@modules/ai/reel/reel.shared';
import { reelService } from '@modules/ai/reel/reel.service';
import { settingsService } from '@modules/platform/settings/settings.service';
import { isTrustedMediaUrl } from '@utils/url';
import type { IVideoJob } from './job.model';
import type { Pacing, VideoScene } from './plan.sanitize';
import { VideoProjectModel, type IVideoProject, type VideoBrief } from './project.model';
import { clipsFor, loadVideo, toPubProject } from './project.service';
import { badInput, type VideoActor } from './videoGen.shared';

/**
 * Finished clips laid on a Reel Studio timeline: one scene a clip, the planned
 * words over it, the brand's logo arriving, a name strip and a closing card.
 * It is an ordinary reel from then on — edited, exported and posted there —
 * and it is written as a restorable version, so doing this again after editing
 * by hand can be undone.
 */

const LOGO_ID = 'brand-logo';
const MAX_MESSAGES = 200;
const END_CARD_MS = 3000;
const LOWER_THIRD_MS = 3000;
const WHITE = '#FFFFFF';
const MESSAGE = 'Built from the generated clips.';

type Clip = { scene: VideoScene; job: IVideoJob };
type Branding = { app_name: string; website_header_logo_url: string };

const ENTRANCE: Record<Pacing, ReelText['animation']> = { FAST: 'POP', MEDIUM: 'SLIDE_UP', SLOW: 'FADE' };
const ARRIVAL: Record<Pacing, ReelScene['transition']> = { FAST: 'NONE', MEDIUM: 'FADE', SLOW: 'FADE' };

function clipAsset({ scene, job }: Clip): ReelAsset {
  return {
    id: shortId(),
    kind: 'VIDEO',
    source: 'GENERATED',
    name: scene.title || 'Generated clip',
    mime_type: 'video/mp4',
    drive_file_id: '',
    url: job.result?.url ?? '',
    duration_ms: job.result?.duration_ms ?? 0,
    width: job.params.width,
    height: job.params.height,
    size_bytes: job.result?.size_bytes ?? 0,
    licence: job.profile_label,
    attribution: '',
    provider_id: String(job._id),
    added_at: new Date(),
  };
}

function logoAsset(url: string): ReelAsset {
  const blank = { mime_type: '', drive_file_id: '', duration_ms: 0, width: 0, height: 0, size_bytes: 0, licence: '', attribution: '' };
  return { ...blank, id: shortId(), kind: 'IMAGE', source: 'UPLOAD', name: 'Brand logo', url, provider_id: LOGO_ID, added_at: new Date() };
}

/** The reel's assets with every clip in it once, and the brand's logo when there is one the studio may read. */
function withClips(doc: IReelProject, clips: readonly Clip[], branding: Branding): { added: ReelAsset[]; byJob: Map<string, string>; logoId: string } {
  const have = new Map(doc.assets.filter((asset) => asset.provider_id).map((asset) => [asset.provider_id, asset.id]));
  const added = clips.filter(({ job }) => !have.has(String(job._id))).map(clipAsset);
  for (const asset of added) have.set(asset.provider_id, asset.id);
  const logoUrl = branding.website_header_logo_url;
  if (!have.has(LOGO_ID) && logoUrl && isTrustedMediaUrl(logoUrl)) {
    const logo = logoAsset(logoUrl);
    added.push(logo);
    have.set(LOGO_ID, logo.id);
  }
  if (doc.assets.length + added.length > MAX_ASSETS) throw badInput(`A reel holds at most ${MAX_ASSETS} clips and pictures. Remove some in Reel Studio first.`);
  return { added, byJob: have, logoId: have.get(LOGO_ID) ?? '' };
}

const words = (value: string, style: ReelText['style'], position: ReelText['position'], animation: ReelText['animation']): ReelText => ({
  id: shortId(),
  text: value,
  style,
  position,
  animation,
  start_ms: 0,
  duration_ms: 0,
  color: WHITE,
  background: '',
});

function sceneOf({ scene, job }: Clip, index: number, assetId: string, plan: { hook: string; pacing: Pacing }): Partial<ReelScene> {
  const opening = index === 0 && plan.hook;
  const texts = [
    ...(opening ? [words(plan.hook, 'TITLE', 'TOP', ENTRANCE[plan.pacing])] : []),
    ...(scene.on_screen_text && scene.on_screen_text !== plan.hook ? [words(scene.on_screen_text, 'CAPTION', 'BOTTOM', ENTRANCE[plan.pacing])] : []),
  ];
  const clipMs = job.result?.duration_ms ?? 0;
  return {
    id: shortId(),
    asset_id: assetId,
    duration_ms: Math.max(REEL_LIMITS.minSceneMs, Math.min(clipMs, Math.round(scene.seconds * 1000)) || clipMs),
    // A model with sound made it for this shot; a silent one has nothing to play.
    volume: 1,
    fit: 'COVER',
    motion: 'NONE',
    transition: index === 0 ? 'NONE' : ARRIVAL[plan.pacing],
    texts,
    overlays: [],
  };
}

/** `duncit.com/pods` out of `https://www.duncit.com/pods?x=1`: an address as it is read aloud. */
export function readableLink(value: string): string {
  if (!value) return '';
  try {
    const url = new URL(value);
    const path = url.pathname === '/' ? '' : url.pathname;
    return `${url.hostname.replace(/^www\./, '')}${path}`;
  } catch {
    return '';
  }
}

function endCardOf(brief: VideoBrief, plan: { cta: string; hook: string }, logoId: string): ReelEndCard {
  return {
    headline: plan.hook,
    button_label: brief.cta_label || plan.cta,
    link_text: readableLink(brief.cta_url),
    duration_ms: END_CARD_MS,
    background: '#000000',
    color: WHITE,
    logo_asset_id: logoId,
    logo_animation: 'POP',
  };
}

const lowerThirdOf = (branding: Branding, brief: VideoBrief, scenes: readonly Partial<ReelScene>[]): ReelLowerThird[] =>
  scenes.length < 2
    ? []
    : [
        {
          id: shortId(),
          title: branding.app_name,
          subtitle: readableLink(brief.cta_url),
          side: 'LEFT',
          start_ms: scenes[0].duration_ms ?? 0,
          duration_ms: LOWER_THIRD_MS,
        },
      ];

/** The reel this video is edited in: its own, or a new one when it has none (or it was deleted). */
async function reelOf(doc: IVideoProject, actor: VideoActor): Promise<IReelProject> {
  const existing = doc.reel_project_id ? await ReelProjectModel.findById(doc.reel_project_id) : null;
  if (existing) return existing;
  const created = await reelService.create({ name: doc.name }, actor);
  await VideoProjectModel.updateOne({ _id: doc._id }, { $set: { reel_project_id: created.id } });
  return ReelProjectModel.findById(created.id).orFail();
}

export async function buildReel(projectId: string, actor: VideoActor) {
  const doc = await loadVideo(projectId);
  const plan = (doc.toObject() as IVideoProject).plan;
  if (!plan) throw badInput('Run Deep Think first: there is no plan to edit from.');
  const clips = await clipsFor(doc);
  if (clips.length === 0) throw badInput('Generate at least one clip first.');
  const [reel, branding] = await Promise.all([reelOf(doc, actor), settingsService.getBranding() as Promise<Branding>]);
  const { added, byJob, logoId } = withClips(reel, clips, branding);
  const assets = [...reel.assets, ...added];
  const current = sanitizeSpec(reel.spec, assets);
  const scenes = clips.map((clip, index) => sceneOf(clip, index, byJob.get(String(clip.job._id)) ?? '', plan));
  const spec: ReelSpec = sanitizeSpec(
    {
      ...current,
      aspect: doc.brief.aspect,
      scenes,
      captions: { style: 'HIGHLIGHT' },
      brand: { ...current.brand, watermark_asset_id: current.brand.watermark_asset_id || logoId, watermark_animation: 'FADE' },
      lower_thirds: lowerThirdOf(branding, doc.brief, scenes),
      end_card: endCardOf(doc.brief, plan, logoId),
    },
    assets
  );
  const message: ReelMessage = { id: shortId(), role: 'ASSISTANT', text: MESSAGE, asset_ids: added.map((asset) => asset.id), spec, failed: false, at: new Date() };
  // One update, like a chat reply: whoever has the studio open may have edited meanwhile.
  await ReelProjectModel.updateOne(
    { _id: reel._id },
    {
      $set: { spec, updated_by: actor.email },
      $push: { assets: { $each: added }, messages: { $each: [message], $slice: -MAX_MESSAGES } },
    }
  );
  return toPubProject(await loadVideo(projectId));
}
