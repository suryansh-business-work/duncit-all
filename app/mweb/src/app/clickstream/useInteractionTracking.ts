import { useEffect } from 'react';
import { CLICKSTREAM_EVENTS, createFrustrationDetector, type ElementRef } from '@duncit/user-core';
import { productTracker } from '../productAnalytics';
import { clickstreamGate } from './gate';
import { boxOf, parentOf, pointOf } from './pointer';

/**
 * Presses, everywhere on the page, as the heatmaps need them: an
 * `element_click` (with where it landed and the control's box) when a real
 * control was pressed, an `element_tap` (where only) when the press landed
 * elsewhere — never both, so a heatmap counts each press once. Rage and
 * repeated clicks come from the shared detector; a dead click is a press on a
 * control that changed nothing on the page within a second.
 */

export const CLICK_SELECTOR = 'a, button, [role="button"], [role="tab"], [role="menuitem"], [role="link"], [data-track-id]';
const DEAD_AFTER_MS = 1_000;

/** Watches for any change on the page or in the address for a second; calls back when there was none. */
export function watchForNoChange(onNothing: () => void, onDone: () => void = () => undefined, wait = DEAD_AFTER_MS): () => void {
  const href = globalThis.location.href;
  let changed = false;
  const observer = new MutationObserver(() => {
    changed = true;
  });
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  const timer = globalThis.setTimeout(() => {
    observer.disconnect();
    if (!changed && globalThis.location.href === href) onNothing();
    onDone();
  }, wait);
  return () => {
    globalThis.clearTimeout(timer);
    observer.disconnect();
  };
}

export function useInteractionTracking(elementOf: (control: Element) => ElementRef) {
  useEffect(() => {
    const frustration = createFrustrationDetector();
    const pending = new Set<() => void>();
    const onClick = (event: MouseEvent) => {
      const tracker = productTracker();
      const target = event.target instanceof Element ? event.target : null;
      const control = target?.closest(CLICK_SELECTOR) ?? null;
      const point = clickstreamGate.feature('heatmap_collection') ? pointOf(event.clientX, event.clientY) : {};
      const element = control ? elementOf(control) : null;
      if (control && element) {
        tracker.click(element, { micro: { ...point, ...boxOf(control), parent_component_id: parentOf(control) } });
        if (clickstreamGate.feature('dead_click')) {
          const stop = watchForNoChange(
            () => tracker.track(CLICKSTREAM_EVENTS.deadClick, { element, micro: point }),
            () => pending.delete(stop)
          );
          pending.add(stop);
        }
      } else if ('x' in point) {
        tracker.track(CLICKSTREAM_EVENTS.tap, { micro: point });
      }
      // The gate drops the signal when its switch (Rage / Dead Click Detection) is off.
      const signal = frustration.press(point.x ?? null, point.y ?? null, element?.id ?? '');
      if (signal) tracker.track(signal, { micro: point });
    };
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      pending.forEach((stop) => stop());
    };
  }, [elementOf]);
}
