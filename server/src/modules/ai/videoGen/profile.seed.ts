import { VideoProfileModel, type FrameSizes, type ProfileFile, type VideoProfileFields } from './profile.model';

/**
 * The models this ships knowing about. File names and sizes are the publishers'
 * own (Comfy-Org, Lightricks and city96 on Hugging Face); limits follow each
 * model's published frame rule and the sizes it was trained on.
 */

const HF = 'https://huggingface.co';
const WAN21 = `${HF}/Comfy-Org/Wan_2.1_ComfyUI_repackaged/resolve/main/split_files`;
const WAN22 = `${HF}/Comfy-Org/Wan_2.2_ComfyUI_Repackaged/resolve/main/split_files`;

const UMT5: ProfileFile = {
  folder: 'text_encoders',
  name: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors',
  url: `${WAN21}/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors`,
  size_gb: 6.74,
};
const WAN21_VAE: ProfileFile = { folder: 'vae', name: 'wan_2.1_vae.safetensors', url: `${WAN21}/vae/wan_2.1_vae.safetensors`, size_gb: 0.25 };

const WAN_SMALL: FrameSizes = {
  PORTRAIT: { DRAFT: [320, 576], FINAL: [480, 832] },
  SQUARE: { DRAFT: [448, 448], FINAL: [624, 624] },
  LANDSCAPE: { DRAFT: [576, 320], FINAL: [832, 480] },
};

const APACHE = 'Apache 2.0 — commercial use allowed';

export const SHIPPED_PROFILES: readonly VideoProfileFields[] = [
  {
    key: 'wan22-5b',
    label: 'Wan 2.2 TI2V 5B',
    family: 'WAN22_TI2V',
    enabled: true,
    rank: 10,
    min_vram_mb: 11_600,
    min_ram_mb: 16_000,
    audio: false,
    fps: 24,
    frame_step: 4,
    frame_offset: 1,
    max_frames: 121,
    steps: { DRAFT: 12, FINAL: 20 },
    cfg: 5,
    shift: 8,
    sizes: {
      PORTRAIT: { DRAFT: [480, 832], FINAL: [704, 1280] },
      SQUARE: { DRAFT: [608, 608], FINAL: [960, 960] },
      LANDSCAPE: { DRAFT: [832, 480], FINAL: [1280, 704] },
    },
    files: [
      { folder: 'diffusion_models', name: 'wan2.2_ti2v_5B_fp16.safetensors', url: `${WAN22}/diffusion_models/wan2.2_ti2v_5B_fp16.safetensors`, size_gb: 10 },
      UMT5,
      { folder: 'vae', name: 'wan2.2_vae.safetensors', url: `${WAN22}/vae/wan2.2_vae.safetensors`, size_gb: 1.41 },
    ],
    custom_nodes: '',
    licence: APACHE,
    licence_url: `${HF}/Wan-AI/Wan2.2-TI2V-5B`,
    notes: 'Best first choice for 12 GB and 16 GB cards.',
  },
  {
    key: 'wan21-1.3b',
    label: 'Wan 2.1 T2V 1.3B',
    family: 'WAN21_T2V',
    enabled: true,
    rank: 20,
    min_vram_mb: 7600,
    min_ram_mb: 12_000,
    audio: false,
    fps: 16,
    frame_step: 4,
    frame_offset: 1,
    max_frames: 81,
    steps: { DRAFT: 15, FINAL: 30 },
    cfg: 6,
    shift: 8,
    sizes: WAN_SMALL,
    files: [
      { folder: 'diffusion_models', name: 'wan2.1_t2v_1.3B_fp16.safetensors', url: `${WAN21}/diffusion_models/wan2.1_t2v_1.3B_fp16.safetensors`, size_gb: 2.84 },
      UMT5,
      WAN21_VAE,
    ],
    custom_nodes: '',
    licence: APACHE,
    licence_url: `${HF}/Wan-AI/Wan2.1-T2V-1.3B`,
    notes: 'The safe choice for 8 GB cards: 480p and light on memory.',
  },
  {
    key: 'ltxv-2b',
    label: 'LTX-Video 2B distilled (FP8)',
    family: 'LTXV',
    enabled: true,
    rank: 30,
    min_vram_mb: 7600,
    min_ram_mb: 16_000,
    audio: false,
    fps: 24,
    frame_step: 8,
    frame_offset: 1,
    max_frames: 121,
    steps: { DRAFT: 8, FINAL: 8 },
    cfg: 1,
    shift: 0,
    sizes: {
      PORTRAIT: { DRAFT: [384, 672], FINAL: [576, 1024] },
      SQUARE: { DRAFT: [512, 512], FINAL: [768, 768] },
      LANDSCAPE: { DRAFT: [672, 384], FINAL: [1024, 576] },
    },
    files: [
      {
        folder: 'checkpoints',
        name: 'ltxv-2b-0.9.8-distilled-fp8.safetensors',
        url: `${HF}/Lightricks/LTX-Video/resolve/main/ltxv-2b-0.9.8-distilled-fp8.safetensors`,
        size_gb: 4.46,
      },
      {
        folder: 'text_encoders',
        name: 't5xxl_fp8_e4m3fn_scaled.safetensors',
        url: `${HF}/comfyanonymous/flux_text_encoders/resolve/main/t5xxl_fp8_e4m3fn_scaled.safetensors`,
        size_gb: 5.16,
      },
    ],
    custom_nodes: '',
    licence: 'LTX-Video licence — read it before commercial use',
    licence_url: `${HF}/Lightricks/LTX-Video`,
    notes: 'The fastest small model: 8 steps a clip.',
  },
  {
    key: 'wan21-14b-gguf',
    label: 'Wan 2.1 T2V 14B (GGUF Q4)',
    family: 'WAN21_T2V_GGUF',
    enabled: true,
    rank: 40,
    min_vram_mb: 11_600,
    min_ram_mb: 24_000,
    audio: false,
    fps: 16,
    frame_step: 4,
    frame_offset: 1,
    max_frames: 81,
    steps: { DRAFT: 12, FINAL: 25 },
    cfg: 6,
    shift: 8,
    sizes: WAN_SMALL,
    files: [
      {
        folder: 'diffusion_models',
        name: 'wan2.1-t2v-14b-Q4_K_M.gguf',
        url: `${HF}/city96/Wan2.1-T2V-14B-gguf/resolve/main/wan2.1-t2v-14b-Q4_K_M.gguf`,
        size_gb: 10.12,
      },
      UMT5,
      WAN21_VAE,
    ],
    custom_nodes: 'ComfyUI-GGUF',
    licence: APACHE,
    licence_url: `${HF}/city96/Wan2.1-T2V-14B-gguf`,
    notes: 'More detail than 1.3B, much slower. Needs the ComfyUI-GGUF node pack.',
  },
  {
    key: 'minimax-h3',
    label: 'MiniMax H3 (INT8, 8 steps)',
    family: 'MINIMAX_H3',
    enabled: false,
    rank: 50,
    min_vram_mb: 15_600,
    min_ram_mb: 30_000,
    audio: true,
    fps: 24,
    frame_step: 17,
    frame_offset: 5,
    max_frames: 124,
    steps: { DRAFT: 8, FINAL: 8 },
    cfg: 1,
    shift: 0,
    sizes: {
      PORTRAIT: { DRAFT: [480, 832], FINAL: [640, 1152] },
      SQUARE: { DRAFT: [640, 640], FINAL: [832, 832] },
      LANDSCAPE: { DRAFT: [832, 480], FINAL: [1152, 640] },
    },
    files: [
      { folder: 'diffusion_models', name: 'minimax_h3_fl2va_pruned_int8_convrot.safetensors', url: '', size_gb: 20.97 },
      { folder: 'loras', name: 'minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors', url: '', size_gb: 1.96 },
      { folder: 'text_encoders', name: 'qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors', url: '', size_gb: 15.69 },
      { folder: 'vae', name: 'minimax_h3_video_vae_int8_convrot.safetensors', url: '', size_gb: 2.81 },
      { folder: 'vae', name: 'minimax_h3_audio_vae_fp32.safetensors', url: '', size_gb: 0.61 },
    ],
    custom_nodes: '',
    licence: 'MiniMax H3 Community licence: output may not be used in the US, EU, UK or South Korea, and public posts need an AI label',
    licence_url: `${HF}/MiniMaxAI/MiniMax-H3`,
    notes: 'Video with sound. Off until a manager turns it on: the licence limits where a post may be seen, and it fills a 16 GB card and most of 32 GB of RAM.',
  },
];

/** Create the shipped profiles a database does not have yet; one an operator edited is never touched. */
export async function seedVideoProfiles(): Promise<void> {
  await VideoProfileModel.bulkWrite(
    SHIPPED_PROFILES.map((profile) => ({
      updateOne: { filter: { key: profile.key }, update: { $setOnInsert: { ...profile, updated_by: '' } }, upsert: true },
    })),
    { ordered: false }
  );
}
