/**
 * Whether the hero photo's WebGL ripple should run on this device, and how
 * sharp. A phone or data saver gets a capped pixel ratio; someone who asked
 * for less motion, or a browser without WebGL, keeps the plain photo.
 */

export interface QualityInput {
  /** Viewport width in CSS pixels. */
  width: number;
  pixelRatio: number;
  reducedMotion: boolean;
  /** navigator.connection.saveData. */
  saveData: boolean;
}

export interface Quality {
  /** False: keep the plain <img>, start no WebGL at all. */
  enabled: boolean;
  pixelRatio: number;
}

/** Below this width the page lays out for a phone. */
export const PHONE_MAX_WIDTH = 767;

export function pickQuality(input: QualityInput): Quality {
  const modest = input.width <= PHONE_MAX_WIDTH || input.saveData;
  return {
    enabled: !input.reducedMotion,
    pixelRatio: Math.min(input.pixelRatio || 1, modest ? 1.5 : 2),
  };
}

/** WebGL can be switched off, blocked by policy or missing on old devices. */
export function canUseWebGL(doc: Document): boolean {
  try {
    const canvas = doc.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
