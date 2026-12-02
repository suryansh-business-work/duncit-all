import type { ClickstreamMicro } from '@duncit/user-core';

/**
 * Where on the page something happened, in the clickstream's normalized grid:
 * `x` 0–1 across the viewport, `y` in viewport heights from the top of the page
 * (so a long page keeps its shape on every screen size), and the component's
 * box the same way. Rounded to 4 places: finer adds nothing to a heatmap.
 */

const round = (value: number) => Math.round(value * 10_000) / 10_000;
const MAX_SCREENS = 10;

export function pointOf(clientX: number, clientY: number, view = globalThis.window): Pick<ClickstreamMicro, 'x' | 'y' | 'scroll_y'> {
  const width = Math.max(1, view.innerWidth);
  const height = Math.max(1, view.innerHeight);
  return {
    x: round(Math.min(1, Math.max(0, clientX / width))),
    y: round(Math.min(MAX_SCREENS, Math.max(0, (view.scrollY + clientY) / height))),
    scroll_y: Math.round(view.scrollY),
  };
}

export function boxOf(element: Element, view = globalThis.window): Pick<ClickstreamMicro, 'component_x' | 'component_y' | 'component_w' | 'component_h'> {
  const rect = element.getBoundingClientRect();
  const width = Math.max(1, view.innerWidth);
  const height = Math.max(1, view.innerHeight);
  return {
    component_x: round(Math.min(1, Math.max(0, rect.left / width))),
    component_y: round(Math.min(1, Math.max(0, rect.top / height))),
    component_w: round(Math.min(1, Math.max(0, rect.width / width))),
    component_h: round(Math.min(1, Math.max(0, rect.height / height))),
  };
}

/** The tracked section a component sits in, for "parent component" — the nearest [data-track-id] above it. */
export function parentOf(element: Element): string | undefined {
  return element.parentElement?.closest('[data-track-id]')?.getAttribute('data-track-id') ?? undefined;
}
