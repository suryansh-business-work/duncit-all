import { useEffect } from 'react';
import { gql, type TypedDocumentNode } from '@apollo/client';
import { useMutation } from '@apollo/client/react';
import type { MutationRecordAppEventsArgs } from '@duncit/gql-types';
import { screenNameFromPath, type ElementRef } from '@duncit/user-core';
import { fireAndForget, logs } from '@duncit/logs';
import { connectProductAnalytics, productTracker } from './productAnalytics';
import { refreshClickstreamConfig, stopClickstreamConfig } from './clickstream/gate';
import { CLICK_SELECTOR, useInteractionTracking } from './clickstream/useInteractionTracking';
import { useScrollVisibility } from './clickstream/useScrollVisibility';
import { useFormTracking, useNavigationTracking } from './clickstream/useFormNavigationTracking';
import { usePerformanceTracking, useScreenLoad } from './clickstream/usePerformanceTracking';
import { useSessionReplay } from './clickstream/useSessionReplay';

interface Args {
  /** The route with its query string. */
  path: string;
  superCategory: string;
}

const RECORD_APP_EVENTS: TypedDocumentNode<{ recordAppEvents: number }, MutationRecordAppEventsArgs> = gql`
  mutation RecordAppEvents($events: [AppEventInput!]!) {
    recordAppEvents(events: $events)
  }
`;

// What is tracked, and what is not:
//   - app_open once per tab, app_background / app_foreground as the tab hides and shows,
//   - one screen_view per route (ids in the path become `:id`),
//   - an element_click when a real control was pressed, an element_tap (position only) elsewhere,
//   - scroll, exposure, form metadata, performance and replay — each only while its runtime
//     switch is on (Analytics › Clickstream & Behaviour › Configuration), via the gate.
// Never a value typed into a field, a key press, or a DOM rescan on every mutation.
// Signed out too: a visitor is tracked by the device id, and only with analytics consent.

const textFor = (target: Element) => (target.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 240);

/** The control as the Analytics console names it: its test id, its accessible name, its kind. */
export function elementOf(control: Element): ElementRef {
  const text = textFor(control);
  const role = control.getAttribute('role');
  const tag = control.tagName.toLowerCase();
  return {
    id: control.getAttribute('data-testid') || control.getAttribute('data-track-id') || control.getAttribute('data-track-impression') || control.id || undefined,
    name: control.getAttribute('aria-label') || control.getAttribute('title') || text,
    type: role || (tag === 'a' ? 'link' : tag),
    text,
    href: control.closest('a')?.href,
  };
}

export function useClickstreamTracking({ path, superCategory }: Args) {
  const [record] = useMutation(RECORD_APP_EVENTS);
  const screen = screenNameFromPath(path.split('?')[0]);

  useEffect(() => {
    // keepalive: a batch sent as the tab closes still arrives.
    connectProductAnalytics((events) => record({ variables: { events }, context: { fetchOptions: { keepalive: true } } }));
    fireAndForget(productTracker().restore(), logs.mWeb, 'clickstream', 'restoreQueue');
    fireAndForget(refreshClickstreamConfig(), logs.mWeb, 'clickstream', 'config');
    return () => stopClickstreamConfig();
  }, [record]);

  // The tab opened, and every time it hides or shows again.
  useEffect(() => {
    const tracker = productTracker();
    tracker.open();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        tracker.background();
        return;
      }
      tracker.foreground();
      // Back in front: pick up a switch changed meanwhile (an emergency stop applies at once).
      fireAndForget(refreshClickstreamConfig(), logs.mWeb, 'clickstream', 'config');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      tracker.stop();
    };
  }, []);

  // One screen_view per route.
  useEffect(() => {
    const pathname = path.split('?')[0];
    productTracker().screen(screenNameFromPath(pathname), {
      path,
      title: document.title,
      superCategorySlug: superCategory || null,
    });
  }, [path, superCategory]);

  useInteractionTracking(elementOf);
  useScrollVisibility(path);
  useFormTracking(path);
  useNavigationTracking(screen);
  useScreenLoad(path);
  usePerformanceTracking();
  useSessionReplay(screen);
}

export { CLICK_SELECTOR };
