/**
 * The Web Audio graph behind one `<video>`: source → low cut → high cut →
 * five equaliser bands → compressor → mono → gain → speakers. Built once per
 * element (a media element may have only one MediaElementSource), after a
 * viewer's action — never on load — and then only retuned.
 */
import { EQ_BANDS_HZ, type GraphParams } from './learningAudio';

type AudioContextCtor = new () => AudioContext;

/** The browser's AudioContext, or null where there is none (old Safari prefixed it). */
export function audioContextCtor(scope: typeof globalThis = globalThis): AudioContextCtor | null {
  const withPrefix = scope as typeof globalThis & { webkitAudioContext?: AudioContextCtor };
  return scope.AudioContext ?? withPrefix.webkitAudioContext ?? null;
}

export interface AudioGraph {
  context: AudioContext;
  apply: (params: GraphParams) => void;
  /** A suspended context (autoplay rules) is resumed here; call it from play and from clicks. */
  resume: () => Promise<void>;
}

const graphs = new WeakMap<HTMLMediaElement, AudioGraph>();

/** The first band is a low shelf, the last a high shelf, the ones between peaks. */
const bandType = (index: number): BiquadFilterType => {
  if (index === 0) return 'lowshelf';
  return index === EQ_BANDS_HZ.length - 1 ? 'highshelf' : 'peaking';
};

const biquad = (context: AudioContext, type: BiquadFilterType, frequency: number): BiquadFilterNode => {
  const node = context.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  return node;
};

/** The element's graph, made on first use; null when the browser has no Web Audio. */
export function audioGraphFor(video: HTMLMediaElement, Context: AudioContextCtor | null = audioContextCtor()): AudioGraph | null {
  const existing = graphs.get(video);
  if (existing) return existing;
  if (!Context) return null;
  const context = new Context();
  const lowCut = biquad(context, 'highpass', 10);
  const highCut = biquad(context, 'lowpass', 22000);
  const bands = EQ_BANDS_HZ.map((hz, index) => {
    const node = biquad(context, bandType(index), hz);
    node.Q.value = 1;
    return node;
  });
  const compressor = context.createDynamicsCompressor();
  const mono = context.createGain();
  mono.channelCountMode = 'explicit';
  mono.channelInterpretation = 'speakers';
  const master = context.createGain();
  const chain: AudioNode[] = [context.createMediaElementSource(video), lowCut, highCut, ...bands, compressor, mono, master, context.destination];
  chain.forEach((node, index) => {
    const next = chain[index + 1];
    if (next) node.connect(next);
  });

  const graph: AudioGraph = {
    context,
    apply: (params) => {
      lowCut.frequency.value = params.lowCutHz;
      highCut.frequency.value = params.highCutHz;
      bands.forEach((node, index) => {
        node.gain.value = params.bands[index] ?? 0;
      });
      compressor.threshold.value = params.compressor.threshold;
      compressor.knee.value = params.compressor.knee;
      compressor.ratio.value = params.compressor.ratio;
      compressor.attack.value = params.compressor.attack;
      compressor.release.value = params.compressor.release;
      mono.channelCount = params.mono ? 1 : 2;
      master.gain.value = params.gain;
    },
    resume: async () => {
      if (context.state === 'suspended') await context.resume();
    },
  };
  graphs.set(video, graph);
  return graph;
}
