import type { VideoProfileFields } from './profile.model';
import type { ModelFolder, RenderParams, WorkflowFamily } from './videoGen.types';

/**
 * A clip as ComfyUI's API reads it: node id → class and inputs, an input being
 * a value or `[node, output]`. One builder per model family, so a graph is
 * typed and tested code rather than a JSON file with holes in it.
 *
 * The bridge keeps its own list of the node classes used here and refuses any
 * other, so a job can never make the paired computer run something else.
 */

export interface ComfyNode {
  class_type: string;
  inputs: Record<string, unknown>;
}
export type ComfyGraph = Record<string, ComfyNode>;

type Profile = Pick<VideoProfileFields, 'family' | 'files'>;
type Builder = (profile: Profile, params: RenderParams, prefix: string) => ComfyGraph;

/** The node that samples: what the progress bar counts. */
export const SAMPLER_NODE = 'sampler';
/** The node whose output file is the clip. */
export const OUTPUT_NODE = 'save';

const TILES = { tile_size: 512, overlap: 64, temporal_size: 32, temporal_overlap: 8 } as const;

const node = (class_type: string, inputs: Record<string, unknown>): ComfyNode => ({ class_type, inputs });
const size = (params: RenderParams) => ({ width: params.width, height: params.height, length: params.frames });

function fileIn(profile: Profile, folder: ModelFolder, index = 0): string {
  const file = profile.files.filter((item) => item.folder === folder)[index];
  if (!file) throw new Error(`The model profile names no ${folder} file.`);
  return file.name;
}

const unet = (profile: Profile): ComfyNode => node('UNETLoader', { unet_name: fileIn(profile, 'diffusion_models'), weight_dtype: 'default' });
const unetGguf = (profile: Profile): ComfyNode => node('UnetLoaderGGUF', { unet_name: fileIn(profile, 'diffusion_models') });
const textEncoder = (profile: Profile, type: string): ComfyNode => node('CLIPLoader', { clip_name: fileIn(profile, 'text_encoders'), type, device: 'default' });
const vae = (profile: Profile, index = 0): ComfyNode => node('VAELoader', { vae_name: fileIn(profile, 'vae', index) });

const decode = (params: RenderParams, vaeInput: unknown): ComfyNode =>
  params.tiled
    ? node('VAEDecodeTiled', { samples: [SAMPLER_NODE, 0], vae: vaeInput, ...TILES })
    : node('VAEDecode', { samples: [SAMPLER_NODE, 0], vae: vaeInput });

/** Frames to a file named after the job, so a result can never be taken for another's. */
const saved = (params: RenderParams, prefix: string, audio: Record<string, unknown> = {}): ComfyGraph => ({
  video: node('CreateVideo', { images: ['decode', 0], fps: params.fps, ...audio }),
  [OUTPUT_NODE]: node('SaveVideo', { video: ['video', 0], filename_prefix: prefix, format: 'auto', 'format.codec': 'auto' }),
});

const prompts = (params: RenderParams): ComfyGraph => ({
  positive: node('CLIPTextEncode', { text: params.prompt, clip: ['clip', 0] }),
  negative: node('CLIPTextEncode', { text: params.negative, clip: ['clip', 0] }),
});

/** Wan 2.1 and 2.2 differ only in how the model is loaded and the latent they start from. */
function wan(profile: Profile, params: RenderParams, prefix: string, parts: { model: ComfyNode; latent: ComfyNode }): ComfyGraph {
  return {
    ...parts,
    shift: node('ModelSamplingSD3', { model: ['model', 0], shift: params.shift }),
    clip: textEncoder(profile, 'wan'),
    vae: vae(profile),
    ...prompts(params),
    [SAMPLER_NODE]: node('KSampler', {
      model: ['shift', 0],
      seed: params.seed,
      steps: params.steps,
      cfg: params.cfg,
      sampler_name: 'uni_pc',
      scheduler: 'simple',
      positive: ['positive', 0],
      negative: ['negative', 0],
      latent_image: ['latent', 0],
      denoise: 1,
    }),
    decode: decode(params, ['vae', 0]),
    ...saved(params, prefix),
  };
}

const wan21Latent = (params: RenderParams): ComfyNode => node('EmptyHunyuanLatentVideo', { ...size(params), batch_size: 1 });
const wan22Latent = (params: RenderParams): ComfyNode => node('Wan22ImageToVideoLatent', { vae: ['vae', 0], ...size(params), batch_size: 1 });

function ltxv(profile: Profile, params: RenderParams, prefix: string): ComfyGraph {
  return {
    model: node('CheckpointLoaderSimple', { ckpt_name: fileIn(profile, 'checkpoints') }),
    clip: textEncoder(profile, 'ltxv'),
    ...prompts(params),
    conditioning: node('LTXVConditioning', { positive: ['positive', 0], negative: ['negative', 0], frame_rate: params.fps }),
    latent: node('EmptyLTXVLatentVideo', { ...size(params), batch_size: 1 }),
    sigmas: node('LTXVScheduler', { steps: params.steps, max_shift: 2.05, base_shift: 0.95, stretch: true, terminal: 0.1, latent: ['latent', 0] }),
    method: node('KSamplerSelect', { sampler_name: 'euler' }),
    [SAMPLER_NODE]: node('SamplerCustom', {
      model: ['model', 0],
      add_noise: true,
      noise_seed: params.seed,
      cfg: params.cfg,
      positive: ['conditioning', 0],
      negative: ['conditioning', 1],
      sampler: ['method', 0],
      sigmas: ['sigmas', 0],
      latent_image: ['latent', 0],
    }),
    decode: decode(params, ['model', 2]),
    ...saved(params, prefix),
  };
}

function minimaxH3(profile: Profile, params: RenderParams, prefix: string): ComfyGraph {
  return {
    model: unet(profile),
    lora: node('LoraLoaderModelOnly', { model: ['model', 0], lora_name: fileIn(profile, 'loras'), strength_model: 1 }),
    clip: textEncoder(profile, 'minimax'),
    vae: vae(profile),
    audioVae: vae(profile, 1),
    latent: node('MiniMaxH3ImageToVideo', { clip: ['clip', 0], vae: ['vae', 0], prompt: params.prompt, ...size(params) }),
    noise: node('RandomNoise', { noise_seed: params.seed }),
    method: node('KSamplerSelect', { sampler_name: 'res_multistep' }),
    sigmas: node('BasicScheduler', { model: ['lora', 0], scheduler: 'simple', steps: params.steps, denoise: 1 }),
    guider: node('BasicGuider', { model: ['lora', 0], conditioning: ['latent', 0] }),
    [SAMPLER_NODE]: node('SamplerCustomAdvanced', {
      noise: ['noise', 0],
      guider: ['guider', 0],
      sampler: ['method', 0],
      sigmas: ['sigmas', 0],
      latent_image: ['latent', 1],
    }),
    decode: decode(params, ['vae', 0]),
    sound: node('VAEDecodeAudio', { samples: [SAMPLER_NODE, 0], vae: ['audioVae', 0] }),
    ...saved(params, prefix, { audio: ['sound', 0] }),
  };
}

const BUILDERS: Record<WorkflowFamily, Builder> = {
  WAN21_T2V: (profile, params, prefix) => wan(profile, params, prefix, { model: unet(profile), latent: wan21Latent(params) }),
  WAN21_T2V_GGUF: (profile, params, prefix) => wan(profile, params, prefix, { model: unetGguf(profile), latent: wan21Latent(params) }),
  WAN22_TI2V: (profile, params, prefix) => wan(profile, params, prefix, { model: unet(profile), latent: wan22Latent(params) }),
  LTXV: ltxv,
  MINIMAX_H3: minimaxH3,
};

/** The graph that renders one clip with this model. */
export const buildWorkflow: Builder = (profile, params, prefix) => BUILDERS[profile.family](profile, params, prefix);

const SAMPLE: RenderParams = { width: 64, height: 64, frames: 5, fps: 24, steps: 1, cfg: 1, shift: 1, seed: 1, prompt: '', negative: '', tiled: false };

/** The node classes a profile's clips need, the tiled decode a full card falls back to included. */
export function nodesOf(profile: Profile): string[] {
  const used = Object.values(buildWorkflow(profile, SAMPLE, 'x')).map((item) => item.class_type);
  return [...new Set([...used, 'VAEDecodeTiled'])];
}
