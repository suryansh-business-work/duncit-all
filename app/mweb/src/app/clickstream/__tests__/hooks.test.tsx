import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApolloClient, ApolloLink, InMemoryCache, Observable, gql } from '@apollo/client';
import { productTracker } from '../../productAnalytics';
import { elementOf } from '../../useClickstreamTracking';
import { apiTimingLink } from '../apiTiming';
import { clickstreamGate } from '../gate';
import { useInteractionTracking } from '../useInteractionTracking';
import { useFormTracking, useNavigationTracking } from '../useFormNavigationTracking';
import { reportRenderError, usePerformanceTracking, useScreenLoad } from '../usePerformanceTracking';
import { useScrollVisibility } from '../useScrollVisibility';
import { configWith } from './config.fixture';

type IOEntry = { target: Element; isIntersecting: boolean; intersectionRatio: number };
const observers: ((entries: IOEntry[]) => void)[] = [];
class MockIntersectionObserver {
  constructor(cb: (entries: IOEntry[]) => void) {
    observers.push(cb);
  }
  observe = vi.fn();
  disconnect = vi.fn();
  unobserve = vi.fn();
  takeRecords = () => [];
}

let track: ReturnType<typeof vi.spyOn>;
let click: ReturnType<typeof vi.spyOn>;
const names = () => track.mock.calls.map(([name]) => name);

beforeEach(() => {
  observers.length = 0;
  document.body.innerHTML = '';
  (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = MockIntersectionObserver;
  const tracker = productTracker();
  track = vi.spyOn(tracker, 'track').mockImplementation(() => undefined);
  click = vi.spyOn(tracker, 'click').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('useInteractionTracking', () => {
  it('sends a click on a control with where it landed, and a tap elsewhere, never both', () => {
    clickstreamGate.set(configWith(['heatmap_collection', 'click_touch']));
    document.body.innerHTML = '<button data-testid="book">Book</button><p id="plain">text</p>';
    renderHook(() => useInteractionTracking(elementOf));
    act(() => {
      document.querySelector('button')?.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 10, clientY: 20 }));
      document.getElementById('plain')?.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 300, clientY: 20 }));
    });
    expect(click).toHaveBeenCalledWith(expect.objectContaining({ id: 'book' }), expect.objectContaining({ micro: expect.objectContaining({ x: expect.any(Number), y: expect.any(Number), component_w: expect.any(Number) }) }));
    expect(names()).toEqual(['element_tap']);
  });

  it('sends no position while heatmap collection is off', () => {
    clickstreamGate.set(configWith(['click_touch']));
    document.body.innerHTML = '<p id="plain">text</p>';
    renderHook(() => useInteractionTracking(elementOf));
    act(() => document.getElementById('plain')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(names()).toEqual([]);
  });

  it('calls a press that changed nothing for a second a dead click', () => {
    vi.useFakeTimers();
    clickstreamGate.set(configWith(['heatmap_collection', 'dead_click']));
    document.body.innerHTML = '<button data-testid="noop">x</button><button data-testid="opens">y</button>';
    renderHook(() => useInteractionTracking(elementOf));
    act(() => document.querySelector('[data-testid="noop"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    act(() => vi.advanceTimersByTime(1_000));
    expect(names()).toContain('dead_click');
  });

  it('calls three quick presses on one spot a rage click', () => {
    clickstreamGate.set(configWith(['heatmap_collection', 'rage_click']));
    document.body.innerHTML = '<p id="spot">x</p>';
    renderHook(() => useInteractionTracking(elementOf));
    act(() => {
      for (let index = 0; index < 3; index += 1) document.getElementById('spot')?.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 50, clientY: 50 }));
    });
    expect(names()).toContain('rage_click');
  });
});

describe('useScrollVisibility', () => {
  it('sends a scroll start and end, and the first sight of a marked section', () => {
    vi.useFakeTimers();
    clickstreamGate.set(configWith(['scroll']));
    document.body.innerHTML = '<section data-track-section="reviews"></section>';
    renderHook(() => useScrollVisibility('/pods/:id'));
    act(() => {
      Object.defineProperty(globalThis.window, 'scrollY', { value: 900, configurable: true });
      globalThis.window.dispatchEvent(new Event('scroll'));
      vi.advanceTimersByTime(300);
    });
    act(() => observers[0]?.([{ target: document.querySelector('section') as Element, isIntersecting: true, intersectionRatio: 1 }]));
    expect(names()).toEqual(expect.arrayContaining(['scroll_started', 'scroll_ended', 'section_reached']));
  });

  it('presents a marked element, then impression, and hidden with its exposure', () => {
    clickstreamGate.set(configWith([]));
    document.body.innerHTML = '<article data-track-id="pod-1" data-entity-type="pod" data-entity-id="p1" data-list-position="2"></article>';
    renderHook(() => useScrollVisibility('/home'));
    const card = document.querySelector('article') as Element;
    const exposure = observers.at(-1);
    act(() => exposure?.([{ target: card, isIntersecting: true, intersectionRatio: 1 }]));
    act(() => exposure?.([{ target: card, isIntersecting: false, intersectionRatio: 0 }]));
    expect(names()).toEqual(['element_presented', 'element_impression', 'element_hidden']);
    expect(track.mock.calls[0][1]).toMatchObject({ micro: { entity_type: 'pod', entity_id: 'p1', list_position: 2 } });
    expect(track.mock.calls[2][1]).toMatchObject({ durationMs: expect.any(Number) });
  });
});

describe('useFormTracking', () => {
  it('sends form metadata, never values, and an abandoned form on leaving', () => {
    clickstreamGate.set(configWith(['form_metadata']));
    document.body.innerHTML = '<form data-testid="profile"><input name="city" value="Lucknow"/></form>';
    const view = renderHook(() => useFormTracking('/profile'));
    const input = document.querySelector('input') as HTMLInputElement;
    act(() => {
      input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      for (let index = 0; index < 3; index += 1) input.dispatchEvent(new Event('invalid', { bubbles: false }));
    });
    view.unmount();
    expect(names()).toEqual(['form_started', 'field_focused', 'field_blurred', 'validation_failed', 'validation_failed', 'validation_failed', 'repeated_validation_failure', 'form_abandoned']);
    expect(JSON.stringify(track.mock.calls)).not.toContain('Lucknow');
    expect(track.mock.calls[2][1]).toMatchObject({ properties: { filled: true } });
  });

  it('counts a submitted form as submitted, not abandoned, and does nothing while the switch is off', () => {
    clickstreamGate.set(configWith(['form_metadata']));
    document.body.innerHTML = '<form name="search"><input id="q"/></form>';
    const view = renderHook(() => useFormTracking('/search'));
    act(() => {
      document.querySelector('input')?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      document.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true }));
    });
    view.unmount();
    expect(names()).toEqual(['form_started', 'field_focused', 'form_submitted']);
    track.mockClear();
    clickstreamGate.set(configWith([]));
    renderHook(() => useFormTracking('/search'));
    act(() => document.querySelector('input')?.dispatchEvent(new FocusEvent('focusin', { bubbles: true })));
    expect(names()).toEqual([]);
  });
});

describe('useNavigationTracking', () => {
  it('reports back presses, many of them as excessive, and going round in circles', () => {
    clickstreamGate.set(configWith([]));
    const view = renderHook(({ screen }) => useNavigationTracking(screen), { initialProps: { screen: 'A' } });
    act(() => {
      for (let index = 0; index < 4; index += 1) globalThis.window.dispatchEvent(new PopStateEvent('popstate'));
    });
    view.rerender({ screen: 'B' });
    view.rerender({ screen: 'A' });
    view.rerender({ screen: 'B' });
    expect(names().filter((name) => name === 'back_pressed')).toHaveLength(4);
    expect(names()).toContain('excessive_back');
    expect(names()).toContain('repeated_navigation');
  });

  it('reports the campaign a visit arrived by', () => {
    globalThis.history.pushState({}, '', '/pods?utm_source=ig&utm_campaign=diwali');
    renderHook(() => useNavigationTracking('/pods'));
    expect(names()).toEqual(['deep_link_opened', 'campaign_opened']);
    globalThis.history.pushState({}, '', '/');
  });
});

describe('performance', () => {
  const QUERY = gql`query PodList { pods { id } }`;
  const answer = () => new ApolloLink(() => new Observable((observer) => { observer.next({ data: { pods: [] } }); observer.complete(); }));
  const fail = () => new ApolloLink(() => new Observable((observer) => observer.error(new Error('offline'))));
  const run = (terminal: ApolloLink) =>
    new ApolloClient({ link: ApolloLink.from([apiTimingLink, terminal]), cache: new InMemoryCache() }).query({ query: QUERY, fetchPolicy: 'no-cache' }).catch(() => undefined);

  it('reports slow calls, a sample of all calls, and requests that got no answer', async () => {
    clickstreamGate.set(configWith(['performance'], { slow_api_ms: 0 }));
    renderHook(() => usePerformanceTracking());
    for (let index = 0; index < 19; index += 1) await run(answer());
    await run(fail());
    expect(names().filter((name) => name === 'api_slow')).toHaveLength(20);
    expect(names().filter((name) => name === 'api_latency')).toHaveLength(1);
    expect(names()).toContain('network_failure');
  });

  it('times the screen until it is usable, and reports a render error by its name only', async () => {
    renderHook(() => useScreenLoad('/home'));
    await vi.waitFor(() => expect(names()).toContain('screen_load'));
    reportRenderError(new TypeError('secret detail'));
    reportRenderError('not an error');
    const errors = track.mock.calls.filter(([name]) => name === 'render_error').map(([, context]) => context);
    expect(errors).toEqual([expect.objectContaining({ micro: expect.objectContaining({ error_code: 'TypeError' }) }), expect.objectContaining({ micro: expect.objectContaining({ error_code: 'Error' }) })]);
    expect(JSON.stringify(errors)).not.toContain('secret detail');
  });
});
