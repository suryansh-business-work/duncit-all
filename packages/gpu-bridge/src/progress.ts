import type { Graph } from './allowlist.js';
import type { SocketEvents } from './socket.js';

/** The phases the server has words for. */
export type Phase = 'WAITING_MEMORY' | 'QUEUED' | 'LOADING' | 'SAMPLING' | 'DECODING' | 'SAVING' | 'UPLOADING';

export interface Progress {
  phase: Phase;
  step: number;
  steps: number;
  queue_position: number;
  /** The newest frame; null until the first. */
  preview: Buffer | null;
}

const SAVING = new Set(['CreateVideo', 'SaveVideo', 'PreviewImage']);

/** The phase a node belongs to once the sampler has been reached; before it, everything is loading. */
function phaseAfterSampling(className: string): Phase | null {
  if (className.startsWith('VAEDecode')) return 'DECODING';
  return SAVING.has(className) ? 'SAVING' : null;
}

/** One run's progress, put together from where it is in ComfyUI and from its live messages. */
export class RunProgress implements SocketEvents {
  private current: Progress = { phase: 'QUEUED', step: 0, steps: 0, queue_position: 0, preview: null };
  private sampled = false;

  constructor(
    private readonly graph: Graph,
    private readonly samplerNode: string,
    private readonly tell: (progress: Progress) => void
  ) {}

  private set(change: Partial<Progress>): void {
    this.current = { ...this.current, ...change };
    this.tell(this.current);
  }

  phase(phase: Phase): void {
    this.set({ phase });
  }

  queued(position: number): void {
    this.set({ phase: 'QUEUED', queue_position: position });
  }

  /** It is rendering; the live messages say how far, when there are any. */
  running(): void {
    const started = this.current.phase !== 'QUEUED' && this.current.phase !== 'WAITING_MEMORY';
    this.set({ phase: started ? this.current.phase : 'LOADING', queue_position: 0 });
  }

  node = (nodeId: string): void => {
    if (nodeId === this.samplerNode) {
      this.sampled = true;
      this.set({ phase: 'SAMPLING', queue_position: 0 });
      return;
    }
    if (!this.sampled) {
      this.running();
      return;
    }
    const after = phaseAfterSampling(this.graph[nodeId]?.class_type ?? '');
    if (after) this.set({ phase: after });
  };

  step = (nodeId: string, value: number, max: number): void => {
    if (nodeId !== this.samplerNode) return;
    this.sampled = true;
    this.set({ phase: 'SAMPLING', step: value, steps: max, queue_position: 0 });
  };

  frame = (jpeg: Buffer): void => {
    this.set({ preview: jpeg });
  };
}
