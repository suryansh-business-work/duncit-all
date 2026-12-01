/** The sound of one live test, as the models take it: 16 kHz, mono, 16-bit. */

export const SAMPLE_RATE = 16_000;
/** A test ends by itself after this long. */
export const LIMIT_SECONDS = 300;

/** A block of microphone sound at any rate, at 16 kHz. Averaging what falls into one sample keeps the hiss out. */
export function toPcm16k(block: Float32Array, rate: number): Int16Array {
  const ratio = rate / SAMPLE_RATE;
  const out = new Int16Array(Math.round(block.length / ratio));
  return out.map((_zero, index) => {
    const start = Math.min(block.length - 1, Math.floor(index * ratio));
    const part = block.subarray(start, Math.max(start + 1, Math.floor((index + 1) * ratio)));
    const mean = part.reduce((sum, value) => sum + value, 0) / part.length;
    return Math.round(Math.max(-1, Math.min(1, mean)) * 32_767);
  });
}

/** How loud a block is, 0 to 100. Speech sits low on a plain scale, so it is lifted. */
export function loudness(block: Float32Array): number {
  const power = block.reduce((sum, value) => sum + value * value, 0) / Math.max(1, block.length);
  return Math.min(100, Math.round(Math.sqrt(power) * 400));
}

/** What has been said so far. Kept in the page only, and gone with it. */
export class Recording {
  private readonly samples: Int16Array;
  private used = 0;
  private finished = false;

  constructor(limitSeconds = LIMIT_SECONDS) {
    this.samples = new Int16Array(limitSeconds * SAMPLE_RATE);
  }

  get length(): number {
    return this.used;
  }

  get seconds(): number {
    return this.used / SAMPLE_RATE;
  }

  get full(): boolean {
    return this.used === this.samples.length;
  }

  /** Nothing more will be said. */
  get ended(): boolean {
    return this.finished;
  }

  add(block: Int16Array): void {
    if (this.finished) return;
    const part = block.subarray(0, this.samples.length - this.used);
    this.samples.set(part, this.used);
    this.used += part.length;
  }

  end(): void {
    this.finished = true;
  }

  slice(from: number, to: number): Int16Array<ArrayBuffer> {
    return new Int16Array(this.samples.subarray(from, to));
  }
}
