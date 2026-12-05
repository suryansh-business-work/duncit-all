import { afterEach, describe, expect, it } from 'vitest';
import { createTheme } from '@mui/material/styles';
import { chartSeriesColor } from '@duncit/ui';
import { boundsOf, cityCircles, LONE_SPAN_DEG, MAX_RADIUS_M, MIN_RADIUS_M } from '../cityCircles';
import { count, growthColor, growthText } from '../format';
import { platformColor } from '../labels';
import { forgetPass, readPass, refusalOf, savePass } from '../shared/linkPass';
import { dashboardFixture } from './fixtures';

describe('format', () => {
  it('writes counts with grouping and a missing one as a dash', () => {
    expect(count(123456)).toBe('1,23,456');
    expect(count(null)).toBe('—');
  });

  it('signs growth so a fall never reads as a rise, and colours it', () => {
    expect(growthText(12.5)).toBe('+12.5%');
    expect(growthText(-4)).toBe('-4%');
    expect(growthText(0)).toBe('0%');
    expect(growthText(null)).toBe('—');
    expect(growthColor(3)).toBe('success.main');
    expect(growthColor(-3)).toBe('error.main');
    expect(growthColor(0)).toBeUndefined();
    expect(growthColor(null)).toBeUndefined();
  });
});

describe('platformColor', () => {
  it('gives the member platforms the three series colours and the rest the quiet ink', () => {
    const theme = createTheme();
    expect(platformColor(theme, 'ANDROID')).toBe(chartSeriesColor(theme, 0));
    expect(platformColor(theme, 'IOS')).toBe(chartSeriesColor(theme, 1));
    expect(platformColor(theme, 'MWEB')).toBe(chartSeriesColor(theme, 2));
    expect(platformColor(theme, 'OTHER')).toBe(theme.palette.text.secondary);
    expect(platformColor(theme, 'UNKNOWN')).toBe(theme.palette.divider);
  });
});

describe('cityCircles and boundsOf', () => {
  const [lucknow] = dashboardFixture().locations;

  it('draws only cities with coordinates and members, the largest at the largest radius', () => {
    const pune = { ...lucknow, location_id: 'pune', lat: 18.5, lng: 73.8, total: 225 };
    const empty = { ...lucknow, location_id: 'empty', total: 0 };
    const circles = cityCircles([...dashboardFixture().locations, pune, empty]);
    expect(circles.map((circle) => circle.key)).toEqual([lucknow.location_id, 'pune']);
    expect(circles[0].radius).toBe(MAX_RADIUS_M);
    // A quarter of the members is half the radius span.
    expect(circles[1].radius).toBe(MIN_RADIUS_M + (MAX_RADIUS_M - MIN_RADIUS_M) / 2);
  });

  it('names a city without an id by its name and state', () => {
    expect(cityCircles([{ ...lucknow, location_id: null }])[0].key).toBe('Lucknow-Uttar Pradesh');
  });

  it('boxes every circle, with room around a lone city', () => {
    const lone = cityCircles([lucknow]);
    expect(boundsOf(lone)).toEqual({ north: 26.85 + LONE_SPAN_DEG, south: 26.85 - LONE_SPAN_DEG, east: 80.95 + LONE_SPAN_DEG, west: 80.95 - LONE_SPAN_DEG });
    const two = cityCircles([lucknow, { ...lucknow, location_id: 'pune', lat: 18.5, lng: 73.8 }]);
    expect(boundsOf(two)).toEqual({ north: 26.85, south: 18.5, east: 80.95, west: 73.8 });
  });
});

describe('linkPass', () => {
  afterEach(() => localStorage.clear());
  const NOW = Date.parse('2026-12-05T08:00:00.000Z');

  it('keeps a pass per link until it expires', () => {
    savePass('t1', 'pass-1', '2026-12-06T08:00:00.000Z');
    expect(readPass('t1', NOW)).toBe('pass-1');
    expect(readPass('t2', NOW)).toBeNull();
    expect(readPass('t1', Date.parse('2026-12-06T08:00:00.000Z'))).toBeNull();
    expect(localStorage.getItem('live_dashboard_pass:t1')).toBeNull();
  });

  it('forgets a damaged or forgotten pass', () => {
    localStorage.setItem('live_dashboard_pass:t1', '{not json');
    expect(readPass('t1', NOW)).toBeNull();
    localStorage.setItem('live_dashboard_pass:t1', JSON.stringify({ pass: 1 }));
    expect(readPass('t1', NOW)).toBeNull();
    savePass('t1', 'pass-1', '2026-12-06T08:00:00.000Z');
    forgetPass('t1');
    expect(readPass('t1', NOW)).toBeNull();
  });

  it('reads the server’s refusal code from a GraphQL error, and nothing from anything else', () => {
    expect(refusalOf({ graphQLErrors: [{ message: 'x', extensions: { code: 'LINK_EXPIRED' } }] })).toBe('LINK_EXPIRED');
    expect(refusalOf(new Error('network'))).toBeNull();
    expect(refusalOf(null)).toBeNull();
  });
});
