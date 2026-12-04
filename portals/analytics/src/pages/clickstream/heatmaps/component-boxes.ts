import type { ClickstreamComponentBox } from '@duncit/gql-types';

export type BoxMetric = 'exposure' | 'attention' | 'ignored';

export interface PlacedBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 0 to 1 against the strongest box on the screen. */
  strength: number;
}

const valueOf = (box: ClickstreamComponentBox, metric: BoxMetric) => {
  if (metric === 'exposure') return box.exposure_ms;
  if (metric === 'attention') return box.attention;
  return box.ignored ? 1 : 0;
};

/**
 * The boxes that have a position, scaled into a canvas of `width` and
 * coloured by one metric. Positions arrive in the device's own units, so the
 * screen's extent is read from the boxes themselves.
 */
export function placeBoxes(boxes: readonly ClickstreamComponentBox[], metric: BoxMetric, width: number): { boxes: PlacedBox[]; height: number } {
  const placed = boxes.filter((box) => box.x != null && box.y != null && box.w != null && box.h != null && (box.w ?? 0) > 0 && (box.h ?? 0) > 0);
  if (placed.length === 0) return { boxes: [], height: 0 };
  const right = Math.max(...placed.map((box) => (box.x ?? 0) + (box.w ?? 0)));
  const bottom = Math.max(...placed.map((box) => (box.y ?? 0) + (box.h ?? 0)));
  const scale = right > 0 ? width / right : 1;
  const top = Math.max(...placed.map((box) => valueOf(box, metric)));
  return {
    height: Math.round(bottom * scale),
    boxes: placed.map((box) => ({
      id: box.component_id,
      x: (box.x ?? 0) * scale,
      y: (box.y ?? 0) * scale,
      w: (box.w ?? 0) * scale,
      h: (box.h ?? 0) * scale,
      strength: top > 0 ? valueOf(box, metric) / top : 0,
    })),
  };
}
