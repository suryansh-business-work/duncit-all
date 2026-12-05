import { averageIconColor } from './iconContrast';

/** The bitmap the image is scaled to before its pixels are read; plenty for an average. */
const SAMPLE_SIZE = 64;

/**
 * Loads an icon image and returns the average colour of what the tile shows of
 * it (see `averageIconColor`), or null when the image is fully transparent.
 * Rejects when the image cannot load or its host refuses cross-origin reads
 * (the canvas is then "tainted" and `getImageData` throws).
 */
export function readIconColor(url: string): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = SAMPLE_SIZE;
        canvas.height = SAMPLE_SIZE;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('canvas-2d-unavailable');
        context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        resolve(averageIconColor(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data, SAMPLE_SIZE));
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    };
    image.onerror = () => reject(new Error(`Could not load the icon image ${url}`));
    image.src = url;
  });
}
