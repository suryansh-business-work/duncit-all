import type {
  VideoDevice,
  VideoInsights,
  VideoJob,
  VideoModel,
  VideoPlan,
  VideoProject,
  VideoScene,
  VideoSetup,
  VideoShare,
} from '../../src/pages/video-generation/queries';

/** Video Generation's fixtures: whole objects, so a test changes only what it is about. */

export const device = (over: Partial<VideoDevice> = {}): VideoDevice => ({
  id: 'd1',
  name: 'Studio PC',
  online: true,
  ready: true,
  reasons: [],
  tier: 'HIGH',
  bridge_version: '1.0.0',
  hardware: {
    gpu_name: 'NVIDIA GeForce RTX 5060 Ti',
    gpu_kind: 'cuda',
    vram_total_mb: 16_311,
    vram_free_mb: 13_806,
    driver: '610.88',
    cpu_name: 'Intel Core i9-14900K',
    cpu_cores: 24,
    ram_total_mb: 32_500,
    ram_free_mb: 9000,
    os: 'Windows 11',
  },
  comfy: { connected: true, url: 'http://127.0.0.1:8188', version: '0.42.1', queue_running: 0, queue_pending: 0 },
  last_seen_at: '2026-12-01T10:00:00Z',
  ...over,
});

export const model = (over: Partial<VideoModel> = {}): VideoModel => ({
  key: 'wan22-5b',
  label: 'Wan 2.2 TI2V 5B',
  enabled: true,
  audio: false,
  min_vram_mb: 11_600,
  max_clip_ms: 5042,
  download_gb: 18.15,
  files: [
    { folder: 'diffusion_models', name: 'wan2.2_ti2v_5B_fp16.safetensors', url: 'https://huggingface.co/wan', size_gb: 10, installed: true },
    { folder: 'vae', name: 'wan2.2_vae.safetensors', url: 'https://huggingface.co/vae', size_gb: 1.41, installed: true },
  ],
  missing_nodes: [],
  custom_nodes: '',
  licence: 'Apache 2.0',
  licence_url: 'https://huggingface.co/Wan-AI',
  notes: 'Best first choice.',
  fits: true,
  installed: true,
  recommended: true,
  ...over,
});

export const setup = (over: Partial<VideoSetup> = {}): VideoSetup => {
  const computer = device();
  return { ready: true, reasons: [], device: computer, devices: [computer], models: [model()], ...over };
};

export const lockedSetup = (over: Partial<VideoSetup> = {}): VideoSetup => setup({ ready: false, reasons: ['NO_DEVICE'], device: null, devices: [], ...over });

export const scene = (over: Partial<VideoScene> = {}): VideoScene => ({
  id: 's1',
  title: 'The wheel',
  visual_prompt: 'Hands shape clay on a wheel, slow push-in',
  negative_prompt: 'text',
  on_screen_text: 'Sundays',
  seconds: 4,
  ...over,
});

export const plan = (over: Partial<VideoPlan> = {}): VideoPlan => ({
  strategy: 'Loneliness after a move.',
  hook: 'New city. No people?',
  caption: 'Come make something.',
  hashtags: ['#duncit'],
  cta: 'Join a pod',
  pacing: 'FAST',
  music_mood: 'warm',
  scenes: [scene(), scene({ id: 's2', title: '', on_screen_text: '' })],
  ...over,
});

export const video = (over: Partial<VideoProject> = {}): VideoProject => ({
  id: 'v1',
  name: 'Pottery Sundays',
  idea: 'Sunday pottery pods for newcomers',
  audience: 'newcomers',
  platform: 'REELS',
  aspect: 'PORTRAIT',
  length_s: 12,
  tone: 'warm',
  cta_label: 'Join a pod',
  cta_url: 'https://duncit.com/pods',
  plan_status: 'READY',
  plan_error: '',
  plan: plan(),
  score: { total: 83, parts: [{ key: 'HOOK', score: 80, reason: 'clear' }, { key: 'NEW_PART', score: 40, reason: 'unknown to this build' }] },
  takes: [],
  reel_project_id: null,
  created_by: 'editor@duncit.com',
  updated_at: '2026-12-01T10:00:00Z',
  ...over,
});

export const job = (over: Partial<VideoJob> = {}): VideoJob => ({
  id: 'j1',
  scene_id: 's1',
  quality: 'DRAFT',
  profile_label: 'Wan 2.2 TI2V 5B',
  status: 'READY',
  phase: 'SAVING',
  step: 12,
  steps: 12,
  queue_position: 0,
  width: 480,
  height: 832,
  step_downs: 0,
  error_code: null,
  error: null,
  url: 'https://server.duncit.com/media/j1.mp4',
  duration_ms: 3875,
  render_ms: 245_000,
  gpu_name: 'RTX 5060 Ti',
  ...over,
});

export const insights = (over: Partial<VideoInsights> = {}): VideoInsights => ({
  views: 4,
  known_viewers: 1,
  link_clicks: 9,
  cta_clicks: 1,
  average_watch_ms: 4500,
  engagement_rate: 75,
  completion_rate: 25,
  retention: [50, 50, 25, 25],
  ...over,
});

export const share = (over: Partial<VideoShare> = {}): VideoShare => ({
  id: 'sh1',
  export_id: 'e1',
  title: 'Pottery Sundays',
  description: 'Come along',
  cta_label: 'Join a pod',
  cta_url: 'https://duncit.com/pods',
  visibility: 'PUBLIC',
  awaiting_approval: false,
  watch_url: 'https://duncit.com/watch/pottery-1',
  short_url: 'https://duncit.com/Ab3xY9Zq',
  short_link_id: 'sl1',
  download_url: 'https://server.duncit.com/app-builds/reel-exports/a.mp4',
  width: 1080,
  height: 1920,
  duration_ms: 15_000,
  size_bytes: 1024,
  insights: insights(),
  ...over,
});
