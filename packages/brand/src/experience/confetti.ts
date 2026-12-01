import { OCCASION_SHAPE_PATHS, cycleColor, occasionRandom, type MarkOp } from '@duncit/utils';

/** How long one burst lasts. */
export const CONFETTI_SECONDS = 4;
/** The last part of it, in which the pieces fade. */
const FADE_SECONDS = 1.2;
/** How fast a thrown piece slows down, and how fast it then falls, in px. */
const DRAG = 2.2;
const FALL = 170;

/** One piece's fixed traits; where it is at any time follows from these. */
export interface ConfettiPiece {
  /** Px per second as it is thrown. */
  vx: number;
  vy: number;
  size: number;
  spin: number;
  flutter: number;
  tilt: number;
  color: string;
}

/** A burst, scattered the same way every time. */
export function throwConfetti(count: number, colors: readonly string[], seed = 7): ConfettiPiece[] {
  const random = occasionRandom(seed);
  return Array.from({ length: count }, (_, at) => {
    const angle = random() * Math.PI * 2;
    const speed = 260 + random() * 900;
    return {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 320,
      size: 9 + random() * 9,
      spin: (random() - 0.5) * 8,
      flutter: 4 + random() * 6,
      tilt: angle,
      color: cycleColor(colors, at),
    };
  });
}

/** Every piece at `t` seconds: flung out from the upper middle, slowed by the air, tumbling down and fading. */
export function confettiOps(pieces: readonly ConfettiPiece[], t: number, width: number, height: number): MarkOp[] {
  const flung = (1 - Math.exp(-DRAG * t)) / DRAG;
  const alpha = Math.min(1, Math.max(0, (CONFETTI_SECONDS - t) / FADE_SECONDS));
  return pieces.map((piece) => ({
    op: 'mark',
    d: OCCASION_SHAPE_PATHS.CONFETTI,
    x: width / 2 + piece.vx * flung,
    y: height * 0.35 + piece.vy * flung + FALL * t,
    ox: 12,
    oy: 12,
    rotate: piece.tilt + piece.spin * t,
    scale: piece.size / 24,
    flip: 0.2 + 0.8 * Math.abs(Math.cos(piece.flutter * t)),
    fill: piece.color,
    stroke: '',
    stroke_width: 0,
    alpha,
  }));
}
