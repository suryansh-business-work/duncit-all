import type { CSSProperties } from 'react';

/**
 * How things look IN the video. These are the finished file's own pixels, so
 * they are not the portal's theme: a viewer sees the same title whatever mode
 * the person editing it was in. Sizes are shares of the shorter side.
 */

export const FONT_FAMILY = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const INK = '#FFFFFF';
export const SHADE = 'rgba(0, 0, 0, 0.72)';
export const LEGIBLE_SHADOW = '0 2px 12px rgba(0, 0, 0, 0.75)';
export const LIFT_SHADOW = '0 24px 70px rgba(0, 0, 0, 0.45)';
export const BEZEL = '#0B0B0E';
export const CHROME = '#E7E8EC';

const HEX = /^#[0-9a-f]{6}$/i;

/** Black or white, whichever reads on a colour. */
export function inkOn(hex: string): string {
  if (!HEX.test(hex)) return INK;
  const channel = (at: number): number => Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5) > 0.55 ? '#000000' : INK;
}

/** A size in the video's pixels: `share` thousandths of its shorter side. */
export const unit = (video: { width: number; height: number }, share: number): number => (Math.min(video.width, video.height) * share) / 1000;

export const PLACE: Readonly<Record<'TOP' | 'CENTER' | 'BOTTOM', CSSProperties>> = {
  TOP: { justifyContent: 'flex-start', paddingTop: '9%' },
  CENTER: { justifyContent: 'center' },
  BOTTOM: { justifyContent: 'flex-end', paddingBottom: '14%' },
};
