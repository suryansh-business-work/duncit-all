/**
 * Frustration signals worked out on the device, where the timing is exact:
 * rage clicks (three or more presses on one spot within a second), repeated
 * clicks (the same control again and again within a few seconds), repeated
 * navigation (going back and forth between the same two screens), excessive
 * back presses, and the same field failing validation again and again. Each
 * method answers the signal to send, or null. Pure apart from the clock.
 */

export type FrustrationSignal = 'rage_click' | 'repeated_click' | 'repeated_navigation' | 'excessive_back' | 'repeated_validation_failure';

export interface FrustrationOptions {
  now?: () => number;
  rageWindowMs?: number;
  rageCount?: number;
  /** Normalized distance (0–1 of the viewport) within which presses count as one spot. */
  rageRadius?: number;
  repeatWindowMs?: number;
  repeatCount?: number;
  backWindowMs?: number;
  backCount?: number;
  validationCount?: number;
}

interface Press {
  at: number;
  x: number | null;
  y: number | null;
  component: string;
}

const near = (a: Press, b: Press, radius: number) =>
  a.x !== null && a.y !== null && b.x !== null && b.y !== null && Math.hypot(a.x - b.x, a.y - b.y) <= radius;

export function createFrustrationDetector(options: FrustrationOptions = {}) {
  const now = options.now ?? Date.now;
  const rageWindow = options.rageWindowMs ?? 1_000;
  const rageCount = options.rageCount ?? 3;
  const rageRadius = options.rageRadius ?? 0.05;
  const repeatWindow = options.repeatWindowMs ?? 4_000;
  const repeatCount = options.repeatCount ?? 4;
  const backWindow = options.backWindowMs ?? 10_000;
  const backCount = options.backCount ?? 4;
  const validationCount = options.validationCount ?? 3;
  let presses: Press[] = [];
  let screens: string[] = [];
  let backs: number[] = [];
  const failures = new Map<string, number>();

  return {
    /** A press at a normalized point, on a component when known. Rage wins over repeated. */
    press(x: number | null, y: number | null, component = ''): FrustrationSignal | null {
      const at = now();
      const press = { at, x, y, component };
      presses = [...presses.filter((item) => at - item.at <= repeatWindow), press];
      const rage = presses.filter((item) => at - item.at <= rageWindow && near(item, press, rageRadius));
      if (rage.length >= rageCount) {
        presses = presses.filter((item) => !rage.includes(item));
        return 'rage_click';
      }
      const same = component ? presses.filter((item) => item.component === component) : [];
      if (same.length >= repeatCount) {
        presses = presses.filter((item) => item.component !== component);
        return 'repeated_click';
      }
      return null;
    },

    /** A screen opened: A → B → A → B within the last four screens is going round in circles. */
    screen(name: string): FrustrationSignal | null {
      screens = [...screens, name].slice(-4);
      const [a, b, c, d] = screens;
      if (screens.length === 4 && a === c && b === d && a !== b) {
        screens = [name];
        return 'repeated_navigation';
      }
      return null;
    },

    back(): FrustrationSignal | null {
      const at = now();
      backs = [...backs.filter((time) => at - time <= backWindow), at];
      if (backs.length >= backCount) {
        backs = [];
        return 'excessive_back';
      }
      return null;
    },

    /** A field failed validation; the third failure of the same field in a form says so. */
    validationFailed(field: string): FrustrationSignal | null {
      const count = (failures.get(field) ?? 0) + 1;
      failures.set(field, count);
      if (count === validationCount) return 'repeated_validation_failure';
      return null;
    },

    /** The form was submitted or left: its fields start over. */
    resetForm(): void {
      failures.clear();
    },
  };
}

export type FrustrationDetector = ReturnType<typeof createFrustrationDetector>;
