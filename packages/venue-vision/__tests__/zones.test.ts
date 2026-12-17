import { describe, expect, it } from 'vitest';
import { createZonesState, DEFAULT_ZONE_CONFIG, stepZones } from '../src/zones';
import type { TableZone, ZonesState } from '../src/zones';
import type { Track, ZoneChange } from '../src/types';
import { personBox, track } from './helpers';

const config = { ...DEFAULT_ZONE_CONFIG, occupiedAfterMs: 10_000, vacantAfterMs: 30_000, graceMs: 2_000 };
const table = (tableId: string, x1: number, x2: number): TableZone => ({
  tableId,
  polygon: [
    { x: x1, y: 0.4 },
    { x: x2, y: 0.4 },
    { x: x2, y: 0.9 },
    { x: x1, y: 0.9 },
  ],
});
const t1 = table('T1', 0.05, 0.45);
const t2 = table('T2', 0.55, 0.95);
const guestAtT1 = track(1, personBox(0.25, 0.85));

/** One frame per second; `who(second)` says who is in view. */
function run(seconds: number, who: (s: number) => Track[], zones: TableZone[] = [t1, t2], start: ZonesState = createZonesState()) {
  let state = start;
  const changes: ZoneChange[] = [];
  for (let s = 0; s <= seconds; s++) {
    const step = stepZones(state, zones, who(s), s * 1000, config);
    state = step.state;
    changes.push(...step.changes);
  }
  return { state, changes };
}

describe('stepZones', () => {
  it('marks a table occupied only after occupiedAfterMs of continuous presence', () => {
    const early = run(9, () => [guestAtT1]);
    expect(early.changes).toEqual([]);
    expect(early.state.zones[0]).toMatchObject({ tableId: 'T1', occupied: false, people: 1, presentSince: 0 });
    expect(run(10, () => [guestAtT1]).changes).toEqual([{ tableId: 'T1', occupied: true, at: 10_000 }]);
  });

  it('marks it vacant only after vacantAfterMs with nobody there', () => {
    const { changes, state } = run(45, (s) => (s <= 12 ? [guestAtT1] : []));
    expect(changes).toEqual([
      { tableId: 'T1', occupied: true, at: 10_000 },
      { tableId: 'T1', occupied: false, at: 42_000 },
    ]);
    expect(state.zones[0]).toMatchObject({ occupied: false, people: 0, presentSince: null, lastPresentAt: 12_000 });
  });

  it('bridges a detection flicker shorter than graceMs', () => {
    // Missing at 4 s and 5 s (2 s gap ≤ grace): still continuous, occupied at 10 s.
    const flicker = run(10, (s) => (s === 4 || s === 5 ? [] : [guestAtT1]));
    expect(flicker.changes).toEqual([{ tableId: 'T1', occupied: true, at: 10_000 }]);
  });

  it('restarts the clock after an absence longer than graceMs', () => {
    // Missing 4–6 s (3 s): presence restarts at 7 s, so occupied at 17 s, not 10 s.
    const { changes } = run(17, (s) => (s >= 4 && s <= 6 ? [] : [guestAtT1]));
    expect(changes).toEqual([{ tableId: 'T1', occupied: true, at: 17_000 }]);
  });

  it('counts the people at each table and leaves an unvisited table alone', () => {
    const party = [guestAtT1, track(2, personBox(0.3, 0.8)), track(3, personBox(0.5, 0.2))];
    const { state, changes } = run(10, () => party);
    expect(state.zones.map((z) => [z.tableId, z.people, z.occupied])).toEqual([
      ['T1', 2, true],
      ['T2', 0, false],
    ]);
    expect(state.zones[1]).toMatchObject({ presentSince: null, lastPresentAt: null });
    expect(changes).toHaveLength(1);
  });

  it('follows the current layout: a new table starts vacant, a removed one is dropped', () => {
    const first = run(12, () => [guestAtT1], [t1]);
    const t3 = table('T3', 0.6, 0.9);
    const step = stepZones(first.state, [t3, t1], [guestAtT1], 13_000, config);
    expect(step.state.zones.map((z) => [z.tableId, z.occupied])).toEqual([
      ['T3', false],
      ['T1', true],
    ]);
    expect(stepZones(step.state, [t3], [], 14_000, config).state.zones.map((z) => z.tableId)).toEqual(['T3']);
  });

  it('uses the feet when configured, which an angled camera needs for a standing guest', () => {
    // Centre at y 0.35 is above the table polygon; the feet at 0.5 are on it.
    const standing = [track(1, personBox(0.25, 0.5))];
    expect(stepZones(createZonesState(), [t1], standing, 0, config).state.zones[0]?.people).toBe(0);
    expect(stepZones(createZonesState(), [t1], standing, 0, { ...config, anchor: 'feet' }).state.zones[0]?.people).toBe(1);
  });

  describe('per-person stay: passers-by never occupy a table', () => {
    /** Person `n` (track id 100 + n) walks through T1 from second 2n to 2n + 3, so the zone is never empty. */
    const passersBy = (s: number): Track[] => {
      const inside: Track[] = [];
      for (let n = 0; n <= s / 2; n++) {
        const dt = s - 2 * n;
        if (dt >= 0 && dt <= 3) inside.push(track(100 + n, personBox(0.1 + dt * 0.1, 0.85)));
      }
      return inside;
    };

    it('a stream of different people walking through for a minute never makes it occupied', () => {
      const { changes, state } = run(60, passersBy, [t1]);
      expect(changes).toEqual([]);
      expect(state.zones[0]).toMatchObject({ occupied: false, lastSettledAt: null, lastPresentAt: 60_000 });
      for (let s = 0; s <= 60; s++) expect(passersBy(s).length).toBeGreaterThan(0);
    });

    it('one person sitting among the passers-by does: after occupiedAfterMs of their own stay', () => {
      const sitterArrivesAt = 20;
      const { changes } = run(40, (s) => [...passersBy(s), ...(s >= sitterArrivesAt ? [guestAtT1] : [])], [t1]);
      expect(changes).toEqual([{ tableId: 'T1', occupied: true, at: 30_000 }]);
    });

    it('frees the table vacantAfterMs after the seated guest left, even with people still walking through', () => {
      const { changes, state } = run(50, (s) => [...passersBy(s), ...(s <= 12 ? [guestAtT1] : [])], [t1]);
      expect(changes).toEqual([
        { tableId: 'T1', occupied: true, at: 10_000 },
        { tableId: 'T1', occupied: false, at: 42_000 },
      ]);
      expect(state.zones[0]?.lastSettledAt).toBe(12_000);
      expect(state.zones[0]?.people).toBeGreaterThan(0);
    });

    it('keeps a seated guest occupied while their track restarts with a new id', () => {
      // Track 1 sits 0–15 s; the tracker loses them and they come back as track 2 at 18 s.
      const who = (s: number): Track[] => {
        if (s <= 15) return [guestAtT1];
        return s >= 18 ? [track(2, personBox(0.25, 0.85))] : [];
      };
      const { changes, state } = run(45, who, [t1]);
      expect(changes).toEqual([{ tableId: 'T1', occupied: true, at: 10_000 }]);
      expect(state.zones[0]).toMatchObject({ occupied: true, lastSettledAt: 45_000, presentSince: 18_000 });
    });

    it('records each stay: who is inside, since when, and drops them after graceMs away', () => {
      const step1 = stepZones(createZonesState(), [t1], [guestAtT1, track(7, personBox(0.3, 0.8))], 1000, config);
      expect(step1.state.zones[0]?.dwellers).toEqual([
        { trackId: 1, since: 1000, lastSeenAt: 1000 },
        { trackId: 7, since: 1000, lastSeenAt: 1000 },
      ]);
      const step2 = stepZones(step1.state, [t1], [guestAtT1], 2500, config);
      expect(step2.state.zones[0]?.dwellers).toEqual([
        { trackId: 1, since: 1000, lastSeenAt: 2500 },
        { trackId: 7, since: 1000, lastSeenAt: 1000 },
      ]);
      expect(step2.state.zones[0]?.people).toBe(1);
      const step3 = stepZones(step2.state, [t1], [guestAtT1], 3500, config);
      expect(step3.state.zones[0]?.dwellers.map((d) => d.trackId)).toEqual([1]);
    });
  });
});
