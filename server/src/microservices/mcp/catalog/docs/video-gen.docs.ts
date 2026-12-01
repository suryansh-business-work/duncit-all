import { PLAN_LIMITS } from '@modules/ai/videoGen/plan.sanitize';
import type { FieldDocs } from '../field-docs';

/** Marketing › Create › Video Generation: clips rendered on the person's own GPU, planned and edited here. */

const VIDEO = "The video's id, as marketing_video_gen_projects gives it.";
const CLIP = "The clip's id, as marketing_video_gen_jobs gives it.";
const SHARE = "The shared video's id, as marketing_video_gen_shares gives it.";
const MODEL = 'A model key of marketing_video_gen_setup. Use the one marked recommended that is installed, unless the user names another.';
const CTA_URL = 'Where the button goes: an https:// address the user gave.';

const briefArgs = (root: string) => ({
  [`${root}.name`]: { text: 'What to call the video.', maxLength: 80 },
  [`${root}.idea`]: { text: 'The idea, in the user’s own words.', minLength: 10, maxLength: 2000 },
  [`${root}.audience`]: { text: 'Who should watch it.', maxLength: 300 },
  [`${root}.platform`]: 'Where it will be posted.',
  [`${root}.aspect`]: 'PORTRAIT for Reels and Shorts, unless the user says otherwise.',
  [`${root}.length_s`]: { text: 'How long it runs, in seconds.', minimum: PLAN_LIMITS.minLengthS, maximum: PLAN_LIMITS.maxLengthS },
  [`${root}.tone`]: { text: 'The voice wanted.', maxLength: 120 },
  [`${root}.cta_label`]: { text: 'The words on the button.', maxLength: 60 },
  [`${root}.cta_url`]: CTA_URL,
});

const shareArgs = {
  'input.title': { text: 'The title on the watch page; the video’s name when left out.', maxLength: 100 },
  'input.description': { text: 'A line under the title.', maxLength: 500 },
  'input.cta_label': { text: 'The words on the watch page’s button.', maxLength: 60 },
  'input.cta_url': CTA_URL,
};

export const VIDEO_GEN_DOCS: FieldDocs = {
  'QUERY:videoGenSetup': {
    summary:
      'Marketing: whether the signed-in person can generate video right now, the computer it would run on, and each model with what is missing for it. Read it first. When ready is false, say which reason and stop: only the person can start ComfyUI and the bridge on their own computer.',
  },
  'QUERY:videoGenProject': { args: { id: VIDEO } },
  'QUERY:videoGenJobs': { args: { project_id: VIDEO } },
  'QUERY:videoGenJob': { args: { id: CLIP } },
  'QUERY:videoGenEstimate': {
    summary: 'Marketing: how each scene would be rendered and how long it should take on the paired computer. eta_ms is null until that computer has rendered with the model: say it is not known, never guess.',
    args: { project_id: VIDEO, quality: 'DRAFT to judge the idea, FINAL for the finished video.', profile_key: MODEL },
  },
  'QUERY:videoGenShares': { args: { project_id: VIDEO } },
  'MUTATION:createVideoGenProject': { args: { input: 'The brief. Every value comes from the user.', ...briefArgs('input') } },
  'MUTATION:updateVideoGenProject': { args: { id: VIDEO, input: 'The whole brief; read it first and change only what the user asked.', ...briefArgs('input') } },
  'MUTATION:deleteVideoGenProject': { args: { id: VIDEO } },
  'MUTATION:planVideoGen': {
    summary:
      "Marketing: Deep Think plans the video and marks the plan. Two AI calls on Duncit's own key, so only on a yes; a new plan replaces the earlier one and its picked clips. It answers at once: read marketing_video_gen_project until plan_status is READY or FAILED.",
    args: { id: VIDEO },
  },
  'MUTATION:saveVideoGenScenes': {
    args: {
      id: VIDEO,
      scenes: `All the scenes, at most ${PLAN_LIMITS.maxScenes}. One left out is removed.`,
      'scenes[].id': 'The scene’s id; a new id makes a new scene.',
      'scenes[].title': { text: 'A working title.', maxLength: 80 },
      'scenes[].visual_prompt': { text: 'One continuous shot, in English. Never ask for written words or logos.', maxLength: PLAN_LIMITS.prompt },
      'scenes[].negative_prompt': { text: 'What the shot must not show.', maxLength: PLAN_LIMITS.prompt },
      'scenes[].on_screen_text': { text: 'Words laid over it in the edit.', maxLength: PLAN_LIMITS.text },
      'scenes[].seconds': { text: 'How long the scene plays.', minimum: PLAN_LIMITS.minSceneS, maximum: PLAN_LIMITS.maxSceneS },
    },
  },
  'MUTATION:generateVideoGenClips': {
    summary:
      "Marketing: render clips on the person's own GPU. It can keep that computer busy for a long time, so say which scenes, which quality and the estimate, and only on a yes. Follow them with marketing_video_gen_jobs; a FAILED clip's error is reported, not retried without asking.",
    args: { id: VIDEO, scene_ids: 'Scene ids of the plan; left out, every scene.', quality: 'DRAFT first, FINAL once the user likes the drafts.', profile_key: MODEL },
  },
  'MUTATION:calibrateVideoGen': { args: { profile_key: MODEL } },
  'MUTATION:cancelVideoGenJob': { args: { id: CLIP } },
  'MUTATION:retryVideoGenJob': { args: { id: CLIP } },
  'MUTATION:pickVideoGenTake': { args: { id: VIDEO, scene_id: 'The scene.', job_id: 'A READY clip of that scene.' } },
  'MUTATION:buildVideoGenReel': {
    summary:
      'Marketing: lay the clips on a Reel Studio timeline with captions, logo, name strip and closing card. It replaces that reel’s scenes (the earlier version can be restored in Reel Studio), so only on a yes. Then export it with marketing_request_reel_export on reel_project_id.',
    args: { id: VIDEO },
  },
  'MUTATION:removeVideoGenDevice': { args: { id: 'A device id of marketing_video_gen_setup.' } },
  'MUTATION:updateVideoGenModel': {
    args: {
      key: 'A model key of marketing_video_gen_setup.',
      input: 'Only what to change.',
      'input.min_vram_mb': { text: 'GPU memory it asks for, in MB.', minimum: 1000, maximum: 200_000 },
      'input.min_ram_mb': { text: 'RAM it asks for, in MB.', minimum: 0, maximum: 1_000_000 },
      'input.notes': { text: 'A line shown with the model.', maxLength: 400 },
    },
  },
  'MUTATION:createVideoGenShare': {
    args: { project_id: VIDEO, export_id: 'A READY export of the video’s reel, as marketing_reel_exports gives it.', input: 'What the watch page says.', ...shareArgs },
  },
  'MUTATION:updateVideoGenShare': { args: { id: SHARE, input: 'What the watch page says.', ...shareArgs } },
  'MUTATION:setVideoGenShareVisibility': {
    summary:
      'Marketing: make a shared video PUBLIC (anyone with the link can watch) or PRIVATE. Public only on a yes. For anyone but a manager it waits in Approvals and stays private: awaiting_approval says so, and an agent never approves it.',
    args: { id: SHARE, visibility: 'What the user asked for.' },
  },
  'MUTATION:deleteVideoGenShare': { args: { id: SHARE } },
};
