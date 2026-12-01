import { etaMs, framesFor, planBudget, stepDown, workOf } from '../../budget';
import { gateReasons, isOnline, readComfy, readHardware } from '../../device.service';
import type { IVideoDevice } from '../../device.model';
import { fitScenes, sanitizePlan, sanitizeScenes, DEFAULT_NEGATIVE } from '../../plan.sanitize';
import type { IVideoProfile, VideoProfileFields } from '../../profile.model';
import { SHIPPED_PROFILES } from '../../profile.seed';
import { missingFiles, missingNodes, profilesFor } from '../../profile.service';
import { REVIEW_PARTS, readReview, renderableMark, scorePlan } from '../../score';
import { readableLink } from '../../toReel';
import { tierOf, versionAtLeast } from '../../videoGen.shared';
import { DEVICE_ONLINE_MS, EMPTY_COMFY, EMPTY_HARDWARE, type RenderParams } from '../../videoGen.types';
import { buildWorkflow, nodesOf } from '../../workflow.build';

const profile = (key: string): VideoProfileFields => {
  const found = SHIPPED_PROFILES.find((item) => item.key === key);
  if (!found) throw new Error(`no profile ${key}`);
  return found;
};
const WAN22 = profile('wan22-5b');
const WAN21 = profile('wan21-1.3b');

const PARAMS: RenderParams = {
  width: 704, height: 1280, frames: 121, fps: 24, steps: 20, cfg: 5, shift: 8, seed: 7, prompt: 'a cup', negative: 'text', tiled: false,
};

describe('how long a clip can be', () => {
  it.each(SHIPPED_PROFILES.map((item) => [item.key, item] as const))('%s: every length follows the model’s own frame rule and stays inside it', (_key, item) => {
    for (const seconds of [0, 0.4, 1.5, 2, 3.3, 4.9, 5, 8, 60]) {
      const frames = framesFor(seconds, item);
      expect((frames - item.frame_offset) % item.frame_step).toBe(0);
      expect(frames).toBeLessThanOrEqual(item.max_frames);
      expect(frames).toBeGreaterThan(item.frame_offset);
    }
  });

  it('never makes a clip longer than was asked for', () => {
    expect(framesFor(2, WAN22)).toBe(45);
    expect(45 / 24).toBeLessThanOrEqual(2);
  });
});

describe('the plan for one clip on one computer', () => {
  const on = (vram_total_mb: number, ram_total_mb = 32_000) => ({ vram_total_mb, ram_total_mb });

  it('decodes in tiles on a card with little to spare, and not on one with room', () => {
    const small = planBudget({ profile: WAN22, hardware: on(12_200), aspect: 'PORTRAIT', quality: 'FINAL', seconds: 4 });
    const roomy = planBudget({ profile: WAN22, hardware: on(16_311), aspect: 'PORTRAIT', quality: 'FINAL', seconds: 4 });
    expect(small).toMatchObject({ tiled: true, notes: ['TILED_DECODE'], tier: 'HIGH' });
    expect(roomy).toMatchObject({ tiled: false, notes: [], width: 704, height: 1280, steps: 20, fps: 24 });
  });

  it('says when the model cannot make a clip that long, and when the computer is short of RAM', () => {
    const plan = planBudget({ profile: WAN21, hardware: on(8188, 8000), aspect: 'LANDSCAPE', quality: 'DRAFT', seconds: 9 });
    expect(plan.notes).toEqual(['CLIP_SHORTENED', 'LOW_RAM', 'TILED_DECODE']);
    expect(plan).toMatchObject({ width: 576, height: 320, frames: 81, duration_ms: 5063, tier: 'MEDIUM' });
  });

  it('does not call RAM low on a computer that has not said how much it has', () => {
    expect(planBudget({ profile: WAN22, hardware: on(16_311, 0), aspect: 'SQUARE', quality: 'DRAFT', seconds: 3 }).notes).toEqual([]);
  });
});

describe('after the card ran out of memory', () => {
  it('gives up the decode first, then length, then size, and then stops asking', () => {
    const asked: RenderParams[] = [];
    let next: RenderParams | null = PARAMS;
    while (next) {
      asked.push(next);
      next = stepDown(next, WAN22, 'PORTRAIT');
      if (asked.length > 12) throw new Error('it never stops');
    }
    expect(asked[1]).toEqual({ ...PARAMS, tiled: true });
    expect(asked[2].frames).toBeLessThan(121);
    expect(asked.at(-1)).toMatchObject({ width: 480, height: 832 });
    for (const [index, params] of asked.entries()) {
      if (index > 1) expect(workOf(params)).toBeLessThan(workOf(asked[index - 1]));
      expect((params.frames - 1) % 4).toBe(0);
    }
  });
});

describe('the time estimate', () => {
  it('is the middle of what this computer measured, and nothing before it has', () => {
    expect(etaMs([{ work: 1, ms: 100 }, { work: 2, ms: 1000 }, { work: 1, ms: 300 }], 10)).toBe(3000);
    expect(etaMs([], 10)).toBeNull();
    expect(etaMs([{ work: 0, ms: 100 }, { work: 1, ms: 0 }], 10)).toBeNull();
  });
});

describe('the gate', () => {
  const NOW = Date.parse('2026-12-01T10:00:00Z');
  const device = (over: Partial<Pick<IVideoDevice, 'last_seen_at' | 'bridge_version' | 'hardware' | 'comfy'>> = {}) =>
    ({
      last_seen_at: new Date(NOW - 1000),
      bridge_version: '1.0.0',
      hardware: { ...EMPTY_HARDWARE, gpu_kind: 'cuda', vram_total_mb: 16_311 },
      comfy: { ...EMPTY_COMFY, state: 'CONNECTED' },
      ...over,
    }) as IVideoDevice;

  it('opens for a computer with a GPU and ComfyUI running', () => {
    expect(gateReasons(device(), NOW)).toEqual([]);
  });

  it.each([
    ['no computer', null, 'NO_DEVICE'],
    ['a bridge that has gone quiet', device({ last_seen_at: new Date(NOW - DEVICE_ONLINE_MS - 1) }), 'BRIDGE_OFFLINE'],
    ['a bridge never heard from', device({ last_seen_at: null }), 'BRIDGE_OFFLINE'],
    ['an old bridge', device({ bridge_version: '0.9.9' }), 'BRIDGE_OUTDATED'],
    ['a bridge that says no version', device({ bridge_version: '' }), 'BRIDGE_OUTDATED'],
    ['ComfyUI not running', device({ comfy: EMPTY_COMFY }), 'COMFY_NOT_DETECTED'],
    ['a processor only', device({ hardware: { ...EMPTY_HARDWARE, gpu_kind: 'cpu', vram_total_mb: 32_000 } }), 'NO_COMPATIBLE_GPU'],
    ['an Apple GPU', device({ hardware: { ...EMPTY_HARDWARE, gpu_kind: 'mps', vram_total_mb: 32_000 } }), 'NO_COMPATIBLE_GPU'],
    ['a 6 GB card', device({ hardware: { ...EMPTY_HARDWARE, gpu_kind: 'cuda', vram_total_mb: 6144 } }), 'LOW_VRAM'],
  ] as const)('stays shut for %s', (_name, value, reason) => {
    expect(gateReasons(value, NOW)).toEqual([reason]);
  });

  it('counts an 8 GB card as one, as its driver reports it', () => {
    expect(gateReasons(device({ hardware: { ...EMPTY_HARDWARE, gpu_kind: 'cuda', vram_total_mb: 8188 } }), NOW)).toEqual([]);
  });

  it('is online up to the limit and not past it', () => {
    expect(isOnline({ last_seen_at: new Date(NOW - DEVICE_ONLINE_MS) }, NOW)).toBe(true);
    expect(isOnline({ last_seen_at: new Date(NOW - DEVICE_ONLINE_MS - 1) }, NOW)).toBe(false);
  });
});

describe('what a bridge reports', () => {
  it('is read field by field, and nothing else gets in', () => {
    const read = readHardware({ gpu_name: ' RTX  5060 Ti ', gpu_kind: 'CUDA', vram_total_mb: 16_310.6, ram_total_mb: -5, cpu_cores: '24', is_admin: true });
    expect(read).toEqual({ ...EMPTY_HARDWARE, gpu_name: 'RTX 5060 Ti', gpu_kind: 'cuda', vram_total_mb: 16_311 });
    expect(readHardware(null)).toEqual(EMPTY_HARDWARE);
  });

  it('keeps nothing of a ComfyUI that is not there', () => {
    expect(readComfy({ state: 'MAYBE', url: 'http://127.0.0.1:8188', models: ['vae/x'] })).toEqual({ ...EMPTY_COMFY, url: 'http://127.0.0.1:8188' });
  });

  it('keeps only names, and not endlessly many', () => {
    const read = readComfy({ state: 'CONNECTED', version: '0.42.1', models: [...Array.from({ length: 2500 }, (_unused, index) => `vae/${index}`), 7], nodes: 'KSampler' });
    expect(read.models).toHaveLength(2000);
    expect(read.nodes).toEqual([]);
  });
});

describe('versions and tiers', () => {
  it.each([
    ['1.0.0', '1.0.0', true],
    ['1.10.0', '1.9.3', true],
    ['2.0.0', '1.9.9', true],
    ['1.0.0', '1.0.1', false],
    ['1.0', '1.0.0', false],
    ['one', '1.0.0', false],
  ])('%s against %s is %s', (version, floor, expected) => {
    expect(versionAtLeast(version, floor)).toBe(expected);
  });

  it('puts 6, 8, 12 and 16 GB cards where they belong', () => {
    expect([6144, 8188, 12_282, 16_311].map(tierOf)).toEqual(['LOW', 'MEDIUM', 'HIGH', 'HIGH']);
  });
});

describe('the models on one computer', () => {
  const rows = SHIPPED_PROFILES as unknown as IVideoProfile[];
  const listed = (vram: number, models: string[] = [], nodes: string[] = []) =>
    profilesFor(rows, { ...EMPTY_HARDWARE, vram_total_mb: vram }, { ...EMPTY_COMFY, models, nodes });

  it('recommends the best one the card holds, whether or not it is there yet', () => {
    expect(listed(16_311).find((item) => item.recommended)?.key).toBe('wan22-5b');
    expect(listed(8188).find((item) => item.recommended)?.key).toBe('wan21-1.3b');
    expect(listed(4096).some((item) => item.recommended)).toBe(false);
  });

  it('says exactly what is missing', () => {
    const have = WAN22.files.filter((file) => file.folder !== 'vae').map((file) => `${file.folder}/${file.name}`);
    expect(missingFiles(WAN22, { models: have }).map((file) => file.name)).toEqual(['wan2.2_vae.safetensors']);
    expect(missingNodes(WAN22, { nodes: nodesOf(WAN22).filter((name) => name !== 'KSampler') })).toEqual(['KSampler']);
    const all = listed(16_311, WAN22.files.map((file) => `${file.folder}/${file.name}`), nodesOf(WAN22)).find((item) => item.key === 'wan22-5b');
    expect(all).toMatchObject({ installed: true, missing_nodes: [], download_gb: 18.15, max_clip_ms: 5042 });
  });

  it('does not take a file of the same name in another folder for the one it needs', () => {
    expect(missingFiles(WAN22, { models: ['checkpoints/wan2.2_vae.safetensors'] }).map((file) => file.folder)).toContain('vae');
  });

  it('never recommends a model whose licence limits where a post may be seen', () => {
    expect(profile('minimax-h3').enabled).toBe(false);
  });
});

describe('the graph sent to ComfyUI', () => {
  it.each(SHIPPED_PROFILES.map((item) => [item.key, item] as const))('%s: every link leads to a node of the graph, and one file is saved, under the job’s name', (_key, item) => {
    const graph = buildWorkflow(item, PARAMS, 'duncit/run-1');
    for (const [id, node] of Object.entries(graph)) {
      for (const value of Object.values(node.inputs)) {
        if (Array.isArray(value)) expect([id, Object.hasOwn(graph, String(value[0]))]).toEqual([id, true]);
      }
    }
    const saves = Object.values(graph).filter((node) => node.class_type === 'SaveVideo');
    expect(saves.map((node) => node.inputs.filename_prefix)).toEqual(['duncit/run-1']);
    expect(JSON.stringify(graph)).toContain('a cup');
  });

  it('is decoded in tiles only when the plan says so', () => {
    const classes = (tiled: boolean) => Object.values(buildWorkflow(WAN22, { ...PARAMS, tiled }, 'x')).map((node) => node.class_type);
    expect(classes(false)).not.toContain('VAEDecodeTiled');
    expect(classes(true)).toContain('VAEDecodeTiled');
  });

  it('carries the sound of a model that makes it', () => {
    expect(buildWorkflow(profile('minimax-h3'), PARAMS, 'x').video.inputs.audio).toEqual(['sound', 0]);
    expect(buildWorkflow(WAN22, PARAMS, 'x').video.inputs.audio).toBeUndefined();
  });

  it('refuses a profile that names no file it needs', () => {
    expect(() => buildWorkflow({ family: 'LTXV', files: [] }, PARAMS, 'x')).toThrow('names no checkpoints file');
  });
});

describe('a plan', () => {
  const scene = (over: object = {}) => ({ id: 's1', visual_prompt: 'A slow push-in on a cup', seconds: 4, ...over });

  it('is nothing without a scene to draw', () => {
    expect(sanitizePlan({ hook: 'Hi', scenes: [{ title: 'no prompt' }] }, 20)).toBeNull();
    expect(sanitizePlan('not a plan', 20)).toBeNull();
  });

  it('adds up to the video asked for, each scene kept to what a clip can be', () => {
    const plan = sanitizePlan({ scenes: [scene(), scene({ id: 's2' }), scene({ id: 's3' })] }, 18);
    expect(plan?.scenes.map((item) => item.seconds)).toEqual([6, 6, 6]);
    expect(fitScenes(sanitizeScenes([scene()]), 90).map((item) => item.seconds)).toEqual([8]);
    expect(fitScenes(sanitizeScenes([scene(), scene(), scene(), scene()]), 6).map((item) => item.seconds)).toEqual([2, 2, 2, 2]);
    expect(fitScenes([], 20)).toEqual([]);
  });

  it('never has two scenes of one id, and fills in what no clip should show', () => {
    const scenes = sanitizeScenes([scene(), scene()]);
    expect(new Set(scenes.map((item) => item.id)).size).toBe(2);
    expect(scenes[0]).toMatchObject({ id: 's1', negative_prompt: DEFAULT_NEGATIVE, on_screen_text: '', title: '' });
  });

  it('cleans hashtags, in any script, and reads the pace', () => {
    const plan = sanitizePlan({ scenes: [scene()], hashtags: ['#Pottery', 'pottery class', 'लखनऊ', 'लखनऊ', 7, ''], pacing: 'fast' }, 6);
    expect(plan?.hashtags).toEqual(['#Pottery', '#potteryclass', '#लखनऊ']);
    expect(plan?.pacing).toBe('FAST');
    expect(sanitizePlan({ scenes: [scene()], pacing: 'warp' }, 6)?.pacing).toBe('MEDIUM');
  });

  it('keeps at most twelve scenes', () => {
    expect(sanitizeScenes(Array.from({ length: 30 }, (_unused, index) => scene({ id: `s${index}` })))).toHaveLength(12);
  });
});

describe('the prompt score', () => {
  const marks = (score: number) => ({ marks: Object.fromEntries(REVIEW_PARTS.map((key) => [key, { score, reason: 'because' }])) });
  const GOOD = 'A young woman in a linen apron shapes wet clay on a spinning wheel by a window, warm morning light, 35mm lens, slow push-in';
  const planOf = (...prompts: string[]) => ({ scenes: sanitizeScenes(prompts.map((visual_prompt, index) => ({ id: `s${index}`, visual_prompt, seconds: 3 }))) });

  it('is nothing unless the reviewer marked every part', () => {
    expect(readReview(marks(80))).toHaveLength(5);
    expect(readReview({ marks: { HOOK: { score: 90 } } })).toBeNull();
    expect(readReview({ marks: { ...marks(80).marks, CTA: { score: 'high' } } })).toBeNull();
    expect(readReview(null)).toBeNull();
  });

  it('keeps a mark between 0 and 100', () => {
    expect(readReview(marks(400))?.every((part) => part.score === 100)).toBe(true);
    expect(readReview(marks(-3))?.every((part) => part.score === 0)).toBe(true);
  });

  it('marks down scenes the model cannot draw, and says which way', () => {
    expect(renderableMark(planOf(GOOD))).toEqual({ key: 'RENDERABLE', score: 100, reason: 'Every scene is a clear, drawable shot.' });
    const poor = renderableMark(planOf(GOOD, 'A logo'));
    expect(poor.score).toBe(50);
    expect(poor.reason).toContain('1 of 2 prompts are too short');
    expect(poor.reason).toContain('written words');
    expect(renderableMark({ scenes: [] }).score).toBe(0);
  });

  it('weighs the parts into one mark', () => {
    const review = readReview(marks(80));
    if (!review) throw new Error('no review');
    expect(scorePlan(planOf(GOOD), review)).toMatchObject({ total: 83 });
    expect(scorePlan(planOf('A logo'), review).total).toBe(68);
  });
});

describe('an address as it is read aloud', () => {
  it.each([
    ['https://www.duncit.com/pods?x=1', 'duncit.com/pods'],
    ['https://duncit.com/', 'duncit.com'],
    ['', ''],
    ['not a link', ''],
  ])('%s is %s', (url, expected) => {
    expect(readableLink(url)).toBe(expected);
  });
});
