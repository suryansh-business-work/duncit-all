import { VideoJobModel, type IVideoJob } from './job.model';
import { jobService, type ClipRequest } from './job.service';
import { planStatusOf, startPlan } from './plan.ai';
import { PLAN_LIMITS, fitScenes, sanitizeScenes, type VideoScene } from './plan.sanitize';
import { VideoProjectModel, type IVideoProject, type VideoBrief } from './project.model';
import { badInput, isId, iso, line, notFound, type VideoActor } from './videoGen.shared';
import { OPEN_JOB_STATUSES, VIDEO_ASPECTS, VIDEO_PLATFORMS, type VideoQuality } from './videoGen.types';

/** Videos: the brief, its plan, the takes that were picked. */

export interface ProjectInput extends Partial<VideoBrief> {
  name: string;
  idea: string;
}

export interface SceneInput {
  id: string;
  title?: string | null;
  visual_prompt: string;
  negative_prompt?: string | null;
  on_screen_text?: string | null;
  seconds: number;
}

const MAX_LISTED = 300;
/** The colour card a calibration clip is made of: no scene of the marketer's is spent on it. */
const CALIBRATION_PROMPT =
  'A ceramic cup of steaming tea on a wooden table by a window, soft morning light, shallow depth of field, slow push-in, photorealistic, vertical framing';

export async function loadVideo(id: string): Promise<IVideoProject> {
  const doc = isId(id) ? await VideoProjectModel.findById(id) : null;
  if (!doc) throw notFound('That video no longer exists.');
  return doc;
}

function ctaUrl(value: string): string {
  if (!value) return '';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw badInput('The call-to-action link is not a web address.');
  }
  if (url.protocol !== 'https:') throw badInput('The call-to-action link must start with https://.');
  return url.toString();
}

function briefOf(input: ProjectInput): VideoBrief {
  const idea = typeof input.idea === 'string' ? input.idea.trim() : '';
  if (idea.length < 10) throw badInput('Describe the idea in at least 10 characters.');
  if (idea.length > 2000) throw badInput('An idea is at most 2,000 characters.');
  const platform = VIDEO_PLATFORMS.find((item) => item === input.platform);
  const aspect = VIDEO_ASPECTS.find((item) => item === input.aspect);
  if (!platform || !aspect) throw badInput('Pick where the video will be posted and its shape.');
  const length = input.length_s ?? Number.NaN;
  if (!Number.isFinite(length) || length < PLAN_LIMITS.minLengthS || length > PLAN_LIMITS.maxLengthS) {
    throw badInput(`A video runs ${PLAN_LIMITS.minLengthS} to ${PLAN_LIMITS.maxLengthS} seconds.`);
  }
  return {
    idea,
    audience: line(input.audience, 300),
    platform,
    aspect,
    length_s: Math.round(length),
    tone: line(input.tone, 120),
    cta_label: line(input.cta_label, 60),
    cta_url: ctaUrl(line(input.cta_url, 500)),
  };
}

function nameOf(input: ProjectInput): string {
  const name = line(input.name, 200);
  if (!name) throw badInput('Give the video a name.');
  if (name.length > 80) throw badInput('A video name is at most 80 characters.');
  return name;
}

/** A video as the page reads it: its picked takes by scene, and whether each scene has a clip. */
export function toPubProject(doc: IVideoProject) {
  const plain = doc.toObject() as IVideoProject;
  return {
    id: String(doc._id),
    name: doc.name,
    ...plain.brief,
    ...planStatusOf(doc),
    plan: plain.plan,
    score: plain.score,
    takes: plain.takes.map((take) => ({ scene_id: take.scene_id, job_id: take.job_id })),
    reel_project_id: doc.reel_project_id || null,
    created_by: doc.created_by,
    created_at: iso(doc.created_at),
    updated_at: iso(doc.updated_at),
  };
}

function scenesOf(doc: IVideoProject): VideoScene[] {
  const scenes = (doc.toObject() as IVideoProject).plan?.scenes ?? [];
  if (scenes.length === 0) throw badInput('Run Deep Think first: there is no scene to generate.');
  return scenes;
}

const request = (doc: IVideoProject, scene: VideoScene, quality: VideoQuality): ClipRequest => ({
  kind: 'CLIP',
  project_id: String(doc._id),
  scene_id: scene.id,
  aspect: doc.brief.aspect,
  quality,
  seconds: scene.seconds,
  prompt: scene.visual_prompt,
  negative: scene.negative_prompt,
});

/** Clips of a scene that finished, newest first. */
const finished = (projectId: string, sceneId: string): Promise<IVideoJob | null> =>
  VideoJobModel.findOne({ project_id: projectId, scene_id: sceneId, status: 'READY' }).sort({ finished_at: -1 }).exec();

export const projectService = {
  async list() {
    const docs = await VideoProjectModel.find().sort({ updated_at: -1 }).limit(MAX_LISTED);
    return docs.map(toPubProject);
  },

  get: async (id: string) => toPubProject(await loadVideo(id)),

  async create(input: ProjectInput, actor: VideoActor) {
    const doc = await VideoProjectModel.create({
      name: nameOf(input),
      brief: briefOf(input),
      created_by_id: actor.id,
      created_by: actor.email,
      updated_by: actor.email,
    });
    return toPubProject(doc);
  },

  async update(id: string, input: ProjectInput, actor: VideoActor) {
    const doc = await loadVideo(id);
    doc.set({ name: nameOf(input), brief: briefOf(input), updated_by: actor.email });
    await doc.save();
    return toPubProject(doc);
  },

  /** The video and its clips' records go; the clips' files are the retention sweep's, and its reel stays in Reel Studio. */
  async remove(id: string) {
    const doc = await loadVideo(id);
    await VideoJobModel.updateMany(
      { project_id: id, status: { $in: OPEN_JOB_STATUSES } },
      { $set: { cancel_requested: true } }
    );
    await VideoJobModel.updateMany({ project_id: id, status: 'QUEUED' }, { $set: { status: 'CANCELLED', finished_at: new Date() } });
    await VideoProjectModel.deleteOne({ _id: doc._id });
    return true;
  },

  async plan(id: string, actor: VideoActor) {
    return toPubProject(await startPlan(await loadVideo(id), actor));
  },

  /** A person's edit of the scenes. The video keeps its length; a scene's picked take stays picked. */
  async saveScenes(id: string, input: readonly SceneInput[], actor: VideoActor) {
    const doc = await loadVideo(id);
    const current = (doc.toObject() as IVideoProject).plan;
    if (!current) throw badInput('Run Deep Think first: there is no plan to change.');
    const scenes = fitScenes(sanitizeScenes(input), doc.brief.length_s);
    if (scenes.length === 0) throw badInput('Keep at least one scene.');
    const kept = new Set(scenes.map((scene) => scene.id));
    doc.set({ plan: { ...current, scenes }, takes: doc.takes.filter((take) => kept.has(take.scene_id)), updated_by: actor.email });
    doc.markModified('plan');
    await doc.save();
    return toPubProject(doc);
  },

  /** Render clips: the scenes named, or every scene that has no clip yet. */
  async generate(id: string, input: { scene_ids?: string[] | null; quality: VideoQuality; profile_key: string }, actor: VideoActor) {
    const doc = await loadVideo(id);
    const scenes = scenesOf(doc);
    const wanted = input.scene_ids?.length ? scenes.filter((scene) => input.scene_ids?.includes(scene.id)) : scenes;
    const open = await VideoJobModel.find({ project_id: id, quality: input.quality, status: { $in: OPEN_JOB_STATUSES } }).select('scene_id');
    const rendering = new Set(open.map((job) => job.scene_id));
    const todo = wanted.filter((scene) => !rendering.has(scene.id));
    if (todo.length === 0) throw badInput('Those scenes are already being generated.');
    const jobs = await jobService.enqueue(todo.map((scene) => request(doc, scene, input.quality)), input.profile_key, actor);
    await VideoProjectModel.updateOne({ _id: doc._id }, { $set: { profile_key: input.profile_key, updated_by: actor.email } });
    return jobs;
  },

  /** A short clip that measures this computer, so the page can say how long the rest will take. */
  async calibrate(profileKey: string, actor: VideoActor) {
    const [job] = await jobService.enqueue(
      [{ kind: 'CALIBRATION', project_id: '', scene_id: '', aspect: 'PORTRAIT', quality: 'DRAFT', seconds: 2, prompt: CALIBRATION_PROMPT, negative: '' }],
      profileKey,
      actor
    );
    return job;
  },

  /** Use this clip for its scene. */
  async pickTake(id: string, sceneId: string, jobId: string, actor: VideoActor) {
    const doc = await loadVideo(id);
    const job = isId(jobId) ? await VideoJobModel.findOne({ _id: jobId, project_id: id, scene_id: sceneId, status: 'READY' }) : null;
    if (!job) throw badInput('That clip is not a finished clip of this scene.');
    doc.set({ takes: [...doc.takes.filter((take) => take.scene_id !== sceneId), { scene_id: sceneId, job_id: jobId }], updated_by: actor.email });
    await doc.save();
    return toPubProject(doc);
  },
};

/** The clip each scene goes into the edit with: the picked one, else the newest that finished. */
export async function clipsFor(doc: IVideoProject): Promise<{ scene: VideoScene; job: IVideoJob }[]> {
  const id = String(doc._id);
  const picked = new Map(doc.takes.map((take) => [take.scene_id, take.job_id]));
  const found = await Promise.all(
    scenesOf(doc).map(async (scene) => {
      const chosen = picked.get(scene.id);
      const job = (chosen ? await VideoJobModel.findOne({ _id: chosen, status: 'READY' }) : null) ?? (await finished(id, scene.id));
      return job ? [{ scene, job }] : [];
    })
  );
  return found.flat();
}
