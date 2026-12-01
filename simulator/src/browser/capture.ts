import type { Page } from 'playwright-core';

/**
 * The live picture of one session: the newest frame, and everybody who wants
 * each one (the recorder, the people watching).
 *
 * While the privacy guard has not answered for the page on screen the capture
 * is HELD — new frames are thrown away, so neither a recording nor a viewer can
 * receive one. `lastChangeAt` is what a recording's idle time is measured from.
 */

export interface CaptureSize {
  width: number;
  height: number;
}

type FrameListener = (frame: Buffer) => void;

const QUALITY = 86;
const FPS = 30;

export class FrameCapture {
  latest: Buffer | null = null;
  lastChangeAt = 0;
  frames = 0;
  private held = false;
  private page: Page | null = null;
  private readonly listeners = new Set<FrameListener>();

  async attach(page: Page, size: CaptureSize): Promise<void> {
    await this.detach();
    this.page = page;
    await page.screencast.start({ size, quality: QUALITY, fps: FPS, onFrame: ({ data }) => this.push(data) });
  }

  async detach(): Promise<void> {
    const page = this.page;
    this.page = null;
    if (page && !page.isClosed()) await page.screencast.stop().catch(() => undefined);
  }

  hold(held: boolean): void {
    this.held = held;
  }

  get isHeld(): boolean {
    return this.held;
  }

  subscribe(listener: FrameListener): () => void {
    this.listeners.add(listener);
    if (this.latest) listener(this.latest);
    return () => {
      this.listeners.delete(listener);
    };
  }

  get viewers(): number {
    return this.listeners.size;
  }

  private push(frame: Buffer): void {
    if (this.held) return;
    this.latest = frame;
    this.lastChangeAt = Date.now();
    this.frames += 1;
    for (const listener of this.listeners) listener(frame);
  }
}
