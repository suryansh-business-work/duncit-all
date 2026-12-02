import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApolloClient, ApolloLink, InMemoryCache, Observable, gql } from '@apollo/client';
import { apiTimingLink, onOperationTiming, type OperationTiming } from '../apiTiming';
import { boxOf, parentOf, pointOf } from '../pointer';
import { browserFamily } from '../gate';
import { arrivalOf } from '../useFormNavigationTracking';
import { scrollMicro } from '../useScrollVisibility';

const view = { innerWidth: 400, innerHeight: 800, scrollY: 1_600 } as unknown as Window & typeof globalThis;

describe('pointOf', () => {
  it('normalizes x across the viewport and y in viewport heights from the top of the page', () => {
    expect(pointOf(100, 400, view)).toEqual({ x: 0.25, y: 2.5, scroll_y: 1_600 });
  });

  it('clamps to the grid', () => {
    expect(pointOf(-10, -2_000, view)).toMatchObject({ x: 0, y: 0 });
    expect(pointOf(900, 100_000, view)).toMatchObject({ x: 1, y: 10 });
  });
});

describe('boxOf and parentOf', () => {
  it('normalizes a component box to the viewport, clamped', () => {
    const element = document.createElement('div');
    element.getBoundingClientRect = () => ({ left: 40, top: 80, width: 200, height: 1_600 }) as DOMRect;
    expect(boxOf(element, view)).toEqual({ component_x: 0.1, component_y: 0.1, component_w: 0.5, component_h: 1 });
  });

  it('finds the nearest tracked section above a component', () => {
    document.body.innerHTML = '<section data-track-id="rail-1"><div><button id="b">x</button></div></section><button id="c">y</button>';
    expect(parentOf(document.getElementById('b') as Element)).toBe('rail-1');
    expect(parentOf(document.getElementById('c') as Element)).toBeUndefined();
  });
});

describe('browserFamily', () => {
  it.each([
    ['Mozilla/5.0 Chrome/120 Safari/537 Edg/120', 'edge'],
    ['Mozilla/5.0 Chrome/120 OPR/100', 'opera'],
    ['Mozilla/5.0 SamsungBrowser/23 Chrome/115', 'samsung'],
    ['Mozilla/5.0 CriOS/120 Mobile Safari/604', 'chrome'],
    ['Mozilla/5.0 Chrome/120 Safari/537', 'chrome'],
    ['Mozilla/5.0 FxiOS/120 Safari/605', 'firefox'],
    ['Mozilla/5.0 Firefox/121', 'firefox'],
    ['Mozilla/5.0 Version/17 Safari/605', 'safari'],
    ['curl/8', 'other'],
  ])('reads %s as %s', (userAgent, family) => {
    expect(browserFamily(userAgent)).toBe(family);
  });
});

describe('arrivalOf', () => {
  it('reads the campaign a visit arrived by, short, and marks it a campaign', () => {
    expect(arrivalOf('?utm_source=ig&utm_medium=story&utm_campaign=diwali&campaign=c42', '')).toEqual({
      utm_source: 'ig', utm_medium: 'story', utm_campaign: 'diwali', campaign_id: 'c42', nav_source: 'campaign',
    });
    expect(arrivalOf(`?cid=${'x'.repeat(100)}`, '')?.campaign_id).toHaveLength(80);
  });

  it('calls a visit from another site a referral, and a plain or same-site visit nothing', () => {
    expect(arrivalOf('', 'https://www.google.com/search')).toEqual({ nav_source: 'referral' });
    expect(arrivalOf('', `${globalThis.location.origin}/pods`)).toBeNull();
    expect(arrivalOf('', '')).toBeNull();
    expect(arrivalOf('', 'not a url')).toBeNull();
  });
});

describe('scrollMicro', () => {
  it('keeps only the fields the server knows, without nulls', () => {
    expect(scrollMicro({ name: 'scroll_started', container: 'page', scroll_y: 10, scroll_depth: 20, max_scroll_depth: 20, scroll_velocity: null, scroll_direction: null })).toEqual({
      scroll_container: 'page', scroll_y: 10, scroll_depth: 20, max_scroll_depth: 20,
    });
    expect(scrollMicro({ name: 'scroll_ended', container: 'page', scroll_y: 10, scroll_depth: 20, max_scroll_depth: 30, scroll_velocity: 900, scroll_direction: 'up' })).toMatchObject({
      scroll_velocity: 900, scroll_direction: 'up',
    });
  });
});

describe('apiTimingLink', () => {
  const QUERY = gql`query PodList { pods { id } }`;
  const UNTIMED = gql`query ClickstreamClientConfig { clickstreamClientConfig(platform: "mweb") { version } }`;
  const timings: OperationTiming[] = [];

  beforeEach(() => {
    timings.length = 0;
    onOperationTiming((timing) => timings.push(timing));
  });
  afterEach(() => onOperationTiming(null));

  const run = async (query: typeof QUERY, terminal: ApolloLink) => {
    const client = new ApolloClient({ link: ApolloLink.from([apiTimingLink, terminal]), cache: new InMemoryCache() });
    await client.query({ query, fetchPolicy: 'no-cache' }).catch(() => undefined);
  };

  it('reports an answered operation by name, failed when it carries GraphQL errors', async () => {
    await run(QUERY, new ApolloLink(() => new Observable((observer) => { observer.next({ data: { pods: [] } }); observer.complete(); })));
    await run(QUERY, new ApolloLink(() => new Observable((observer) => { observer.next({ errors: [{ message: 'no' }] } as never); observer.complete(); })));
    expect(timings.map((timing) => [timing.operation, timing.failed, timing.network])).toEqual([['PodList', false, false], ['PodList', true, false]]);
    expect(timings[0].duration_ms).toBeGreaterThanOrEqual(0);
  });

  it('reports a request that never got an answer as a network failure', async () => {
    await run(QUERY, new ApolloLink(() => new Observable((observer) => observer.error(new Error('offline')))));
    expect(timings).toEqual([expect.objectContaining({ operation: 'PodList', failed: true, network: true })]);
  });

  it('never times its own reporting calls, and times nothing without a listener', async () => {
    await run(UNTIMED, new ApolloLink(() => new Observable((observer) => { observer.next({ data: { clickstreamClientConfig: { version: 1 } } }); observer.complete(); })));
    onOperationTiming(null);
    await run(QUERY, new ApolloLink(() => new Observable((observer) => { observer.next({ data: { pods: [] } }); observer.complete(); })));
    expect(timings).toEqual([]);
  });
});
