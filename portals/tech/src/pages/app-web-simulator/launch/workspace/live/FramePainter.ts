import { logs } from '@duncit/logs';

/**
 * Draws the newest frame and only the newest. While one is being decoded, the
 * ones that arrive replace each other, so a slow computer falls behind by one
 * frame and never by a queue of them.
 */
export class FramePainter {
  private next: ArrayBuffer | null = null;
  private drawing = false;
  private readonly canvas: () => HTMLCanvasElement | null;
  private readonly onDrawn: () => void;

  constructor(canvas: () => HTMLCanvasElement | null, onDrawn: () => void) {
    this.canvas = canvas;
    this.onDrawn = onDrawn;
  }

  async push(frame: ArrayBuffer): Promise<void> {
    this.next = frame;
    if (this.drawing) return;
    this.drawing = true;
    while (this.next) {
      const current: ArrayBuffer = this.next;
      this.next = null;
      await this.draw(current);
    }
    this.drawing = false;
  }

  private async draw(frame: ArrayBuffer): Promise<void> {
    try {
      const bitmap = await createImageBitmap(new Blob([frame], { type: 'image/jpeg' }));
      const canvas = this.canvas();
      if (canvas) {
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
        this.onDrawn();
      }
      bitmap.close();
    } catch (error) {
      // One damaged frame is one missed frame; the next one replaces it.
      logs.portal.tech.debug('SimulatorWorkspace', 'frame', { error });
    }
  }
}
