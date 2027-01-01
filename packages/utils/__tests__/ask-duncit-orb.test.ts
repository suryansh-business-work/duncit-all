import { describe, expect, it } from 'vitest';
import {
  ASK_ORB_MOTION,
  askOrbAnswerState,
  askOrbChannels,
  askOrbDocument,
  askOrbStateScript,
  askOrbVoiceState,
} from '../src';

const COLORS = { primary: '#693bba', brand: '#f82c2e', info: '#1d4ed8' };

describe('askOrbVoiceState', () => {
  it('ripples while listening, thinks while the words are read, rests otherwise', () => {
    expect(askOrbVoiceState('LISTENING')).toBe('listen');
    expect(askOrbVoiceState('READING')).toBe('think');
    expect(askOrbVoiceState('IDLE')).toBe('idle');
  });
});

describe('askOrbAnswerState', () => {
  const rest = { streaming: false, hasText: true, runningStep: false, speaking: false };

  it('thinks before the first word and while a step runs, writes as words arrive', () => {
    expect(askOrbAnswerState({ ...rest, streaming: true, hasText: false })).toBe('think');
    expect(askOrbAnswerState({ ...rest, streaming: true, runningStep: true })).toBe('think');
    expect(askOrbAnswerState({ ...rest, streaming: true })).toBe('write');
  });

  it('ripples while read aloud and is nothing at all at rest', () => {
    expect(askOrbAnswerState({ ...rest, speaking: true })).toBe('listen');
    expect(askOrbAnswerState(rest)).toBeNull();
  });
});

describe('askOrbChannels', () => {
  it('reads long and short hex as 0–1 channels', () => {
    expect(askOrbChannels('#ff0000')).toEqual([1, 0, 0]);
    expect(askOrbChannels('#0F0')).toEqual([0, 1, 0]);
  });

  it('reads anything else as mid grey', () => {
    expect(askOrbChannels('rgba(1,2,3,1)')).toEqual([0.5, 0.5, 0.5]);
  });
});

describe('askOrbStateScript', () => {
  it('asks the loaded page for the state, and does nothing before it is ready', () => {
    const seen: string[] = [];
    const run = (win: object) => new Function('window', askOrbStateScript('write'))(win);
    run({ setOrbState: (state: string) => seen.push(state) });
    run({});
    expect(seen).toEqual(['write']);
  });
});

/** The page's own script, run against a canvas that records what it is told to draw. */
function boot(options: { state?: 'idle' | 'think'; still?: boolean; reduced?: boolean; gl?: boolean; links?: boolean; halo?: boolean }) {
  const html = askOrbDocument({ colors: COLORS, state: options.state ?? 'idle', still: options.still, halo: options.halo });
  const script = html.slice(html.indexOf('<script>') + 8, html.indexOf('</script>'));
  const uniforms: Record<string, number[]> = {};
  const frames: ((ms: number) => void)[] = [];
  let draws = 0;
  const gl = new Proxy(
    {
      getProgramParameter: () => options.links ?? true,
      getUniformLocation: (_program: unknown, name: string) => name,
      uniform1f: (name: string, value: number) => (uniforms[name] = [value]),
      uniform2f: (name: string, x: number, y: number) => (uniforms[name] = [x, y]),
      uniform3fv: (name: string, value: number[]) => (uniforms[name] = value),
      drawArrays: () => (draws += 1),
    },
    { get: (target, key) => (key in target ? target[key as keyof typeof target] : () => ({})) },
  );
  const canvas = { clientWidth: 100, width: 0, height: 0, className: '', getContext: () => (options.gl === false ? null : gl) };
  let onMessage: (event: object) => void = () => undefined;
  const parent = {};
  const win: Record<string, unknown> & { setOrbState?: (state: string) => void } = {
    devicePixelRatio: 2,
    parent,
    matchMedia: () => ({ matches: options.reduced ?? false }),
    requestAnimationFrame: (frame: (ms: number) => void) => frames.push(frame),
    addEventListener: (_type: string, listener: (event: object) => void) => (onMessage = listener),
  };
  new Function('window', 'document', script)(win, { getElementById: () => canvas });
  let clock = 0;
  const play = (count: number) => {
    for (let i = 0; i < count; i += 1) {
      clock += 50;
      frames.shift()?.(clock);
    }
  };
  return { html, uniforms, frames, canvas, win, parent, play, send: (event: object) => onMessage(event), draws: () => draws };
}

describe('askOrbDocument', () => {
  it('draws in the theme colours at twice the frame for a sharp screen', () => {
    const orb = boot({});
    orb.play(1);
    expect(orb.canvas.width).toBe(200);
    expect(orb.uniforms.cA).toEqual(askOrbChannels(COLORS.primary));
    expect(orb.uniforms.cB).toEqual(askOrbChannels(COLORS.brand));
    expect(orb.uniforms.cC).toEqual(askOrbChannels(COLORS.info));
    expect(orb.uniforms.zoom).toEqual([1.38]);
    expect(orb.uniforms.glow).toEqual([1]);
    expect(orb.uniforms.core?.[0]).toBeCloseTo(ASK_ORB_MOTION.idle.core);
  });

  it('fills a small frame with the sphere and no glow', () => {
    const orb = boot({ halo: false });
    expect(orb.uniforms.zoom).toEqual([1.04]);
    expect(orb.uniforms.glow).toEqual([0]);
  });

  it('eases into a new state sent by its parent, and ignores anyone else', () => {
    const orb = boot({});
    orb.send({ source: {}, data: { askOrb: 'write' } });
    orb.play(40);
    expect(orb.uniforms.core?.[0]).toBeCloseTo(ASK_ORB_MOTION.idle.core, 2);
    orb.send({ source: orb.parent, data: { askOrb: 'write' } });
    orb.play(1);
    const early = orb.uniforms.core?.[0] ?? 0;
    expect(early).toBeGreaterThan(ASK_ORB_MOTION.idle.core);
    expect(early).toBeLessThan(ASK_ORB_MOTION.write.core);
  });

  it('ignores a state it does not know', () => {
    const orb = boot({ state: 'think' });
    orb.win.setOrbState?.('dance');
    orb.play(1);
    expect(orb.uniforms.core?.[0]).toBeCloseTo(ASK_ORB_MOTION.think.core);
  });

  it.each([['asked to be still', { still: true }], ['reduced motion', { reduced: true }]])(
    'holds a settled frame when %s, and settles again on a new state',
    (_name, options) => {
      const orb = boot(options);
      expect(orb.frames).toHaveLength(0);
      const first = orb.draws();
      orb.win.setOrbState?.('think');
      expect(orb.draws()).toBeGreaterThan(first);
      expect(orb.frames).toHaveLength(0);
      expect(orb.uniforms.core?.[0]).toBeCloseTo(ASK_ORB_MOTION.think.core, 3);
    },
  );

  it.each([['no WebGL', { gl: false }], ['a shader that will not link', { links: false }]])(
    'falls back to a plain sphere with %s',
    (_name, options) => {
      const orb = boot(options);
      expect(orb.canvas.className).toBe('flat');
      expect(orb.draws()).toBe(0);
      expect(orb.html).toContain('background:rgb(105,59,186)');
    },
  );
});
