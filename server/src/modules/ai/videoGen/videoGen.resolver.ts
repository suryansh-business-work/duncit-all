import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { planBudget, workOf } from './budget';
import { activeDevice, deviceService, gateReasons, toPubDevice } from './device.service';
import { reportView, startView, type ViewReport } from './insights';
import { estimate, jobService } from './job.service';
import { allProfiles, loadProfile, profilesFor, updateProfile, type ProfileInput } from './profile.service';
import { loadVideo, projectService, type ProjectInput, type SceneInput } from './project.service';
import type { IVideoProject } from './project.model';
import { shareService, watchVideo, type ShareInput } from './share.service';
import type { ShareVisibility } from './share.model';
import { buildReel } from './toReel';
import { VIDEO_GEN_MANAGERS, VIDEO_GEN_ROLES, videoActor, type VideoActor } from './videoGen.shared';
import { EMPTY_COMFY, EMPTY_HARDWARE, MIN_BRIDGE_VERSION, type DeviceComfy, type VideoQuality } from './videoGen.types';

/**
 * Video Generation in the Marketing console. The gates are here, on the server:
 * a console that hid a button is not what stops a clip being queued without a
 * GPU to render it, or a video being made public without a manager.
 */

type Ctx = GraphQLContext;
type ById = { id: string };

function reader(ctx: Ctx): void {
  requireRole(ctx, VIDEO_GEN_ROLES);
}

async function setupOf(actor: VideoActor) {
  const [device, devices, profiles] = await Promise.all([activeDevice(actor.id), deviceService.list(actor), allProfiles()]);
  const pub = device ? toPubDevice(device) : null;
  const reasons = gateReasons(device);
  return {
    ready: reasons.length === 0,
    reasons,
    device: pub,
    devices,
    models: profilesFor(profiles, pub?.hardware ?? EMPTY_HARDWARE, pub?.comfy ?? EMPTY_COMFY),
    min_bridge_version: MIN_BRIDGE_VERSION,
  };
}

async function estimatesOf(args: { project_id: string; quality: VideoQuality; profile_key: string }, actor: VideoActor) {
  const [doc, profile, device] = await Promise.all([loadVideo(args.project_id), loadProfile(args.profile_key), activeDevice(actor.id)]);
  const scenes = (doc.toObject() as IVideoProject).plan?.scenes ?? [];
  return Promise.all(
    scenes.map(async (scene) => {
      const budget = planBudget({
        profile,
        hardware: device?.hardware ?? EMPTY_HARDWARE,
        aspect: doc.brief.aspect,
        quality: args.quality,
        seconds: scene.seconds,
      });
      const { width, height, frames, fps, steps, duration_ms, notes } = budget;
      const eta_ms = device ? await estimate(device, profile.key, workOf(budget)) : null;
      return { scene_id: scene.id, width, height, frames, fps, steps, duration_ms, eta_ms, notes };
    })
  );
}

/** A public field's caller has no session; its request says who may be counted. */
function requestOf(ctx: Ctx) {
  if (!ctx.req) throw new GraphQLError('This can only be sent by a watch page.', { extensions: { code: 'BAD_REQUEST' } });
  return ctx.req;
}

export const videoGenResolvers = {
  Query: {
    videoGenSetup: (_p: unknown, _a: unknown, ctx: Ctx) => setupOf(videoActor(ctx)),
    videoGenProjects: (_p: unknown, _a: unknown, ctx: Ctx) => {
      reader(ctx);
      return projectService.list();
    },
    videoGenProject: (_p: unknown, args: ById, ctx: Ctx) => {
      reader(ctx);
      return projectService.get(args.id);
    },
    videoGenJobs: (_p: unknown, args: { project_id: string }, ctx: Ctx) => {
      reader(ctx);
      return jobService.listForProject(args.project_id);
    },
    videoGenJob: (_p: unknown, args: ById, ctx: Ctx) => jobService.get(args.id, videoActor(ctx)),
    videoGenEstimate: (_p: unknown, args: { project_id: string; quality: VideoQuality; profile_key: string }, ctx: Ctx) =>
      estimatesOf(args, videoActor(ctx)),
    videoGenShares: (_p: unknown, args: { project_id: string }, ctx: Ctx) => {
      reader(ctx);
      return shareService.list(args.project_id);
    },
    watchVideo: (_p: unknown, args: { slug: string }) => watchVideo(args.slug),
  },
  Mutation: {
    startVideoGenPairing: (_p: unknown, _a: unknown, ctx: Ctx) => deviceService.startPairing(videoActor(ctx)),
    removeVideoGenDevice: (_p: unknown, args: ById, ctx: Ctx) => deviceService.revoke(args.id, videoActor(ctx)),
    createVideoGenProject: (_p: unknown, args: { input: ProjectInput }, ctx: Ctx) => projectService.create(args.input, videoActor(ctx)),
    updateVideoGenProject: (_p: unknown, args: ById & { input: ProjectInput }, ctx: Ctx) => projectService.update(args.id, args.input, videoActor(ctx)),
    deleteVideoGenProject: (_p: unknown, args: ById, ctx: Ctx) => {
      reader(ctx);
      return projectService.remove(args.id);
    },
    planVideoGen: (_p: unknown, args: ById, ctx: Ctx) => projectService.plan(args.id, videoActor(ctx)),
    saveVideoGenScenes: (_p: unknown, args: ById & { scenes: SceneInput[] }, ctx: Ctx) => projectService.saveScenes(args.id, args.scenes, videoActor(ctx)),
    generateVideoGenClips: (_p: unknown, args: ById & { scene_ids?: string[] | null; quality: VideoQuality; profile_key: string }, ctx: Ctx) =>
      projectService.generate(args.id, args, videoActor(ctx)),
    calibrateVideoGen: (_p: unknown, args: { profile_key: string }, ctx: Ctx) => projectService.calibrate(args.profile_key, videoActor(ctx)),
    cancelVideoGenJob: (_p: unknown, args: ById, ctx: Ctx) => jobService.cancel(args.id, videoActor(ctx)),
    retryVideoGenJob: (_p: unknown, args: ById, ctx: Ctx) => jobService.retry(args.id, videoActor(ctx)),
    pickVideoGenTake: (_p: unknown, args: ById & { scene_id: string; job_id: string }, ctx: Ctx) =>
      projectService.pickTake(args.id, args.scene_id, args.job_id, videoActor(ctx)),
    buildVideoGenReel: (_p: unknown, args: ById, ctx: Ctx) => buildReel(args.id, videoActor(ctx)),
    updateVideoGenModel: async (_p: unknown, args: { key: string; input: ProfileInput }, ctx: Ctx) => {
      requireRole(ctx, VIDEO_GEN_MANAGERS);
      const actor = videoActor(ctx);
      await updateProfile(args.key, args.input, actor);
      return setupOf(actor);
    },
    createVideoGenShare: (_p: unknown, args: { project_id: string; export_id: string; input: ShareInput }, ctx: Ctx) =>
      shareService.create(args.project_id, args.export_id, args.input, videoActor(ctx)),
    updateVideoGenShare: (_p: unknown, args: ById & { input: ShareInput }, ctx: Ctx) => {
      reader(ctx);
      return shareService.update(args.id, args.input);
    },
    setVideoGenShareVisibility: (_p: unknown, args: ById & { visibility: ShareVisibility }, ctx: Ctx) =>
      shareService.setVisibility(args.id, args.visibility, videoActor(ctx)),
    deleteVideoGenShare: (_p: unknown, args: ById, ctx: Ctx) => {
      reader(ctx);
      return shareService.remove(args.id);
    },
    startWatchVideo: (_p: unknown, args: { slug: string }, ctx: Ctx) => startView(args.slug, requestOf(ctx)),
    recordWatchVideo: (_p: unknown, args: { report: ViewReport }) => reportView(args.report),
  },
  VideoGenComfy: {
    connected: (comfy: DeviceComfy) => comfy.state === 'CONNECTED',
  },
};
