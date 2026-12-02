import { useEffect } from 'react';
import { createScrollTracker, createVisibilityTracker, CLICKSTREAM_EVENTS, type ClickstreamMicro, type ScrollEvent } from '@duncit/user-core';
import { productTracker } from '../productAnalytics';
import { clickstreamGate } from './gate';
import { boxOf, parentOf } from './pointer';

/**
 * Scroll and exposure on the page, per route. Scroll: the page's start, end
 * (depth, maximum, speed, direction) and the first sight of every
 * [data-track-section]. Exposure: every element marked [data-track-id] (or the
 * older [data-track-impression]) is presented when it renders, gets an
 * impression at half in view, viewed after a second there, and hidden with its
 * exposure time — via IntersectionObserver, so nothing runs per scroll frame.
 * Each part runs only while its switch is on.
 */

const TRACKED = '[data-track-id], [data-track-impression]';
const SECTION = '[data-track-section]';
const SCROLL_THROTTLE_MS = 120;
const RESCAN_MS = 1_500;

const idOf = (node: Element) => node.getAttribute('data-track-id') || node.getAttribute('data-track-impression') || '';

function entityOf(node: Element) {
  const type = node.getAttribute('data-entity-type');
  const id = node.getAttribute('data-entity-id');
  const position = node.getAttribute('data-list-position');
  return {
    ...(type ? { entity_type: type } : {}),
    ...(id ? { entity_id: id } : {}),
    ...(position && !Number.isNaN(Number(position)) ? { list_position: Number(position) } : {}),
  };
}

/** Only the fields AppEventInput knows (GraphQL refuses any other), nulls left out. */
export function scrollMicro(event: ScrollEvent): ClickstreamMicro {
  return {
    scroll_container: event.container,
    scroll_y: event.scroll_y,
    scroll_depth: event.scroll_depth,
    max_scroll_depth: event.max_scroll_depth,
    ...(event.scroll_velocity === null ? {} : { scroll_velocity: event.scroll_velocity }),
    ...(event.scroll_direction === null ? {} : { scroll_direction: event.scroll_direction }),
  };
}

function useScroll(path: string) {
  useEffect(() => {
    if (!clickstreamGate.feature('scroll')) return undefined;
    const tracker = createScrollTracker({
      container: 'page',
      emit: (event) => productTracker().track(event.name, { micro: scrollMicro(event), properties: event.section ? { section: event.section } : undefined }),
    });
    let last = 0;
    const onScroll = () => {
      const at = Date.now();
      if (at - last < SCROLL_THROTTLE_MS) return;
      last = at;
      tracker.position(globalThis.window.scrollY, globalThis.window.innerHeight, document.documentElement.scrollHeight);
    };
    globalThis.window.addEventListener('scroll', onScroll, { passive: true });
    const sections = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
      entries.filter((entry) => entry.isIntersecting).forEach((entry) => tracker.section(entry.target.getAttribute('data-track-section') ?? ''));
    });
    document.querySelectorAll(SECTION).forEach((node) => sections?.observe(node));
    return () => {
      globalThis.window.removeEventListener('scroll', onScroll);
      sections?.disconnect();
      tracker.stop();
    };
  }, [path]);
}

function useExposure(path: string) {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const nodes = new Map<string, Element>();
    const visibility = createVisibilityTracker({
      emit: ({ name, id, visibility_pct, exposure_ms }) => {
        const node = nodes.get(id);
        const micro = { visibility_pct, ...(node ? { ...boxOf(node), ...entityOf(node), parent_component_id: parentOf(node) } : {}) };
        productTracker().track(name, { element: { id, type: node?.tagName.toLowerCase() }, micro, durationMs: exposure_ms });
      },
    });
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => visibility.update(idOf(entry.target), Math.round(entry.intersectionRatio * 100))),
      { threshold: [0, 0.5, 1] }
    );
    const scan = () => {
      document.querySelectorAll(TRACKED).forEach((node) => {
        const id = idOf(node);
        if (!id || nodes.has(id)) return;
        nodes.set(id, node);
        observer.observe(node);
        productTracker().track(CLICKSTREAM_EVENTS.presented, { element: { id }, micro: entityOf(node) });
      });
    };
    scan();
    // Lists that load later get their rows observed too, without a rescan per mutation.
    const timer = globalThis.setInterval(scan, RESCAN_MS);
    return () => {
      globalThis.clearInterval(timer);
      observer.disconnect();
      visibility.hideAll();
    };
  }, [path]);
}

export function useScrollVisibility(path: string) {
  useScroll(path);
  useExposure(path);
}
