/** The Web Audio graph behind one <video>, run against a hand-written fake AudioContext. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EQ_BANDS_HZ, graphParams, DEFAULT_AUDIO, type GraphParams } from '../src/learning-player/learningAudio';
import { audioContextCtor, audioGraphFor, type AudioGraph } from '../src/learning-player/learningAudioGraph';

class FakeParam {
  value = 0;
}

class FakeNode {
  connections: FakeNode[] = [];
  connect(next: FakeNode): FakeNode {
    this.connections.push(next);
    return next;
  }
}

class FakeFilter extends FakeNode {
  type = '';
  frequency = new FakeParam();
  Q = new FakeParam();
  gain = new FakeParam();
}

class FakeCompressor extends FakeNode {
  threshold = new FakeParam();
  knee = new FakeParam();
  ratio = new FakeParam();
  attack = new FakeParam();
  release = new FakeParam();
}

class FakeGain extends FakeNode {
  channelCountMode = '';
  channelInterpretation = '';
  channelCount = 2;
  gain = new FakeParam();
}

class FakeAudioContext {
  static created: FakeAudioContext[] = [];
  state: 'suspended' | 'running' = 'suspended';
  destination = new FakeNode();
  filters: FakeFilter[] = [];
  compressors: FakeCompressor[] = [];
  gains: FakeGain[] = [];
  sources: { element: HTMLMediaElement; node: FakeNode }[] = [];
  resume = vi.fn(async () => {
    this.state = 'running';
  });

  constructor() {
    FakeAudioContext.created.push(this);
  }

  createBiquadFilter(): FakeFilter {
    const node = new FakeFilter();
    this.filters.push(node);
    return node;
  }

  createDynamicsCompressor(): FakeCompressor {
    const node = new FakeCompressor();
    this.compressors.push(node);
    return node;
  }

  createGain(): FakeGain {
    const node = new FakeGain();
    this.gains.push(node);
    return node;
  }

  createMediaElementSource(element: HTMLMediaElement): FakeNode {
    const node = new FakeNode();
    this.sources.push({ element, node });
    return node;
  }
}

/** The fake as the browser's constructor: the one cast the test needs. */
const FakeCtor = FakeAudioContext as unknown as new () => AudioContext;

const newVideo = () => document.createElement('video');

function graphOf(video: HTMLMediaElement): AudioGraph {
  const graph = audioGraphFor(video, FakeCtor);
  if (!graph) throw new Error('the fake context should have made a graph');
  return graph;
}

const tuned: GraphParams = {
  lowCutHz: 120,
  highCutHz: 8000,
  bands: [1, 2, 3, 4, 5],
  compressor: { threshold: -50, knee: 30, ratio: 12, attack: 0.003, release: 0.25 },
  mono: true,
  gain: 2.5,
};

beforeEach(() => {
  FakeAudioContext.created.length = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('audioContextCtor', () => {
  it('finds the standard constructor, then the prefixed one, else null', () => {
    const standard = { AudioContext: FakeCtor } as unknown as typeof globalThis;
    const prefixed = { webkitAudioContext: FakeCtor } as unknown as typeof globalThis;
    const both = { AudioContext: FakeCtor, webkitAudioContext: vi.fn() } as unknown as typeof globalThis;
    expect(audioContextCtor(standard)).toBe(FakeCtor);
    expect(audioContextCtor(prefixed)).toBe(FakeCtor);
    expect(audioContextCtor(both)).toBe(FakeCtor);
    expect(audioContextCtor({} as typeof globalThis)).toBeNull();
  });

  it('reads the real global when no scope is given', () => {
    vi.stubGlobal('AudioContext', FakeCtor);
    expect(audioContextCtor()).toBe(FakeCtor);
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);
    expect(audioContextCtor()).toBeNull();
  });
});

describe('audioGraphFor', () => {
  it('is null where the browser has no Web Audio', () => {
    expect(audioGraphFor(newVideo(), null)).toBeNull();
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);
    expect(audioGraphFor(newVideo())).toBeNull();
  });

  it('uses the browser constructor when none is passed', () => {
    vi.stubGlobal('AudioContext', FakeCtor);
    const video = newVideo();
    const graph = audioGraphFor(video);
    expect(graph?.context).toBe(FakeAudioContext.created[0]);
    expect(FakeAudioContext.created[0]?.sources[0]?.element).toBe(video);
  });

  it('wires source, low cut, high cut, five bands, compressor, mono and master to the speakers', () => {
    const video = newVideo();
    const graph = graphOf(video);
    const context = FakeAudioContext.created[0] as FakeAudioContext;
    const [lowCut, highCut, ...bands] = context.filters as [FakeFilter, FakeFilter, ...FakeFilter[]];
    const [compressor] = context.compressors as [FakeCompressor];
    const [mono, master] = context.gains as [FakeGain, FakeGain];
    const source = context.sources[0]?.node as FakeNode;

    expect(graph.context).toBe(context);
    expect(FakeAudioContext.created).toHaveLength(1);
    expect(context.sources).toHaveLength(1);
    expect(context.sources[0]?.element).toBe(video);

    const chain = [source, lowCut, highCut, ...bands, compressor, mono, master, context.destination];
    expect(chain).toHaveLength(12);
    chain.forEach((node, index) => {
      const next = chain[index + 1];
      // Each node feeds exactly the next one (same object, not a look-alike); the speakers feed nothing.
      expect(node.connections).toHaveLength(next ? 1 : 0);
      expect(node.connections[0]).toBe(next);
    });
  });

  it('makes the filters: high-pass low cut, low-pass high cut, shelves at the ends and peaks between', () => {
    graphOf(newVideo());
    const [lowCut, highCut, ...bands] = (FakeAudioContext.created[0] as FakeAudioContext).filters;
    expect([lowCut?.type, lowCut?.frequency.value]).toEqual(['highpass', 10]);
    expect([highCut?.type, highCut?.frequency.value]).toEqual(['lowpass', 22000]);
    expect(bands.map((band) => band.type)).toEqual(['lowshelf', 'peaking', 'peaking', 'peaking', 'highshelf']);
    expect(bands.map((band) => band.frequency.value)).toEqual([...EQ_BANDS_HZ]);
    expect(bands.map((band) => band.Q.value)).toEqual([1, 1, 1, 1, 1]);
  });

  it('makes the mono node explicit, read as speakers', () => {
    graphOf(newVideo());
    const [mono] = (FakeAudioContext.created[0] as FakeAudioContext).gains;
    expect(mono?.channelCountMode).toBe('explicit');
    expect(mono?.channelInterpretation).toBe('speakers');
  });

  it('gives one element one graph: a media element may have only one source', () => {
    const video = newVideo();
    const first = graphOf(video);
    expect(graphOf(video)).toBe(first);
    expect(audioGraphFor(video, null)).toBe(first);
    expect(FakeAudioContext.created).toHaveLength(1);
    expect(FakeAudioContext.created[0]?.sources).toHaveLength(1);
  });

  it('gives another element a graph of its own', () => {
    const first = graphOf(newVideo());
    const second = graphOf(newVideo());
    expect(second).not.toBe(first);
    expect(second.context).not.toBe(first.context);
    expect(FakeAudioContext.created).toHaveLength(2);
  });
});

describe('AudioGraph.apply', () => {
  it('sets every node from the params', () => {
    const graph = graphOf(newVideo());
    graph.apply(tuned);
    const context = FakeAudioContext.created[0] as FakeAudioContext;
    const [lowCut, highCut, ...bands] = context.filters;
    const [compressor] = context.compressors;
    const [mono, master] = context.gains;

    expect(lowCut?.frequency.value).toBe(120);
    expect(highCut?.frequency.value).toBe(8000);
    expect(bands.map((band) => band.gain.value)).toEqual([1, 2, 3, 4, 5]);
    expect(compressor?.threshold.value).toBe(-50);
    expect(compressor?.knee.value).toBe(30);
    expect(compressor?.ratio.value).toBe(12);
    expect(compressor?.attack.value).toBe(0.003);
    expect(compressor?.release.value).toBe(0.25);
    expect(mono?.channelCount).toBe(1);
    expect(master?.gain.value).toBe(2.5);
  });

  it('retunes in place: stereo again, bands missing from the params go flat', () => {
    const graph = graphOf(newVideo());
    graph.apply(tuned);
    graph.apply({ ...tuned, bands: [7], mono: false, gain: 1 });
    const context = FakeAudioContext.created[0] as FakeAudioContext;
    expect(context.filters.slice(2).map((band) => band.gain.value)).toEqual([7, 0, 0, 0, 0]);
    expect(context.gains[0]?.channelCount).toBe(2);
    expect(context.gains[1]?.gain.value).toBe(1);
    expect(FakeAudioContext.created).toHaveLength(1);
  });

  it('takes what graphParams makes from real settings', () => {
    const graph = graphOf(newVideo());
    graph.apply(graphParams({ ...DEFAULT_AUDIO, night: true, mono: true, lowCut: 80 }, 2));
    const context = FakeAudioContext.created[0] as FakeAudioContext;
    expect(context.filters[0]?.frequency.value).toBe(80);
    expect(context.compressors[0]?.ratio.value).toBe(12);
    expect(context.gains[0]?.channelCount).toBe(1);
    expect(context.gains[1]?.gain.value).toBe(2);
  });
});

describe('AudioGraph.resume', () => {
  it('resumes a suspended context (autoplay rules) and only then', async () => {
    const graph = graphOf(newVideo());
    const context = FakeAudioContext.created[0] as FakeAudioContext;
    expect(context.state).toBe('suspended');
    await expect(graph.resume()).resolves.toBeUndefined();
    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(context.state).toBe('running');
    await graph.resume();
    expect(context.resume).toHaveBeenCalledTimes(1);
  });

  it('leaves a running context alone', async () => {
    const graph = graphOf(newVideo());
    const context = FakeAudioContext.created[0] as FakeAudioContext;
    context.state = 'running';
    await graph.resume();
    expect(context.resume).not.toHaveBeenCalled();
  });
});
