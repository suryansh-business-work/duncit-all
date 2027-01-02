import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  hasHiddenQuickError,
  hostRequestWords,
  hostRequestPrefill,
  hostRequestRows,
  hostRequestTone,
  quickStartValues,
  windowToKeep,
  type HostVenueRequestRow,
  type HostVenueRequestUpdate,
} from '../src/host-venue-requests';
import { watchVenueRequests, type WaitingRow } from '../src/venue-request-toast';

const update = (over: Partial<HostVenueRequestUpdate> = {}): HostVenueRequestUpdate => ({
  kind: 'REJECTED',
  pod_id: 'pod-1',
  pod_title: 'Rooftop Jam',
  pod_type: 'PAID',
  no_of_spots: 20,
  venue_id: 'v1',
  venue_name: 'Sky Deck',
  start_at: '2027-01-05T12:30:00.000Z',
  end_at: '2027-01-05T14:30:00.000Z',
  happened_at: '2027-01-02T00:00:00.000Z',
  ...over,
});

afterEach(() => vi.useRealTimers());

describe('host venue request rows and wording', () => {
  it('keys each row by its pod, keeping the rest', () => {
    expect(hostRequestRows([update()])).toEqual([{ ...update(), slot_id: 'pod-1' }]);
    expect(hostRequestRows([])).toEqual([]);
  });

  it('reads a turned-down counter as a rejection', () => {
    expect(hostRequestTone('COUNTERED')).toBe('countered');
    expect(hostRequestTone('EXPIRED')).toBe('expired');
    expect(hostRequestTone('REJECTED')).toBe('rejected');
    expect(hostRequestTone('HOST_REJECTED')).toBe('rejected');
  });

  it('is watched with its own waiting rule: every row stays, the soonest deadline first', async () => {
    vi.useFakeTimers();
    const onRows = vi.fn<(rows: WaitingRow<HostVenueRequestRow>[]) => void>();
    const watch = watchVenueRequests<HostVenueRequestRow>({
      load: async () =>
        hostRequestRows([update(), update({ pod_id: 'pod-2', kind: 'COUNTERED', auto_cancel_in_seconds: 60 })]),
      waiting: (rows) => rows,
      onRows,
      onError: vi.fn(),
      isVisible: () => true,
    });

    await watch.refresh();

    expect(onRows.mock.lastCall?.[0].map((row) => row.slot_id)).toEqual(['pod-2', 'pod-1']);
    watch.stop();
  });
});

describe('hostRequestPrefill', () => {
  it('starts a new request from the last terms and the window asked for', () => {
    const terms = { model: 'PER_GUEST', rate: 500, pets: false, offerings: ['Projector'], note: '', space_label: '' };
    expect(hostRequestPrefill(update({ terms }))).toEqual({
      ...terms,
      start_at: '2027-01-05T12:30:00.000Z',
      end_at: '2027-01-05T14:30:00.000Z',
    });
  });

  it('has nothing to start from without terms', () => {
    expect(hostRequestPrefill(update({ terms: null }))).toBeUndefined();
    expect(hostRequestPrefill(null)).toBeUndefined();
    expect(hostRequestPrefill(undefined)).toBeUndefined();
  });
});

describe('windowToKeep', () => {
  const previous = { start: '2027-01-05T12:30:00.000Z', end: '2027-01-05T14:30:00.000Z' };
  // The same instants as the calendar writes them.
  const tile = '2027-01-05T18:00:00+05:30';
  const end = '2027-01-05T20:00:00+05:30';
  const picks = { tiles: [{ start_at: tile }], endsFor: () => ['2027-01-05T19:00:00+05:30', end] };

  it('picks the same window when the new venue is free for it', () => {
    expect(windowToKeep(picks, previous, '')).toEqual({ start: tile, end });
  });

  it('picks nothing without a last window or once a start is chosen', () => {
    expect(windowToKeep(picks, null, '')).toBeNull();
    expect(windowToKeep(picks, undefined, '')).toBeNull();
    expect(windowToKeep(picks, previous, tile)).toBeNull();
  });

  it('picks nothing when the venue is not free at that start or up to that end', () => {
    expect(windowToKeep({ ...picks, tiles: [] }, previous, '')).toBeNull();
    expect(windowToKeep({ ...picks, endsFor: () => [] }, previous, '')).toBeNull();
  });
});

describe('the fast mode', () => {
  it('opens the rest of the form only for an error it does not show', () => {
    expect(hasHiddenQuickError({})).toBe(false);
    expect(hasHiddenQuickError({ venue_id: 'required', venue_offer_rate: 'required' })).toBe(false);
    expect(hasHiddenQuickError({ venue_id: 'required', pod_title: 'required' })).toBe(true);
  });

  it('starts with the last values and no venue or time picked', () => {
    const values = { venue_id: 'v1', offer_start: 's', offer_end: 'e', space_label: 'Hall', pax: 20 };
    expect(quickStartValues(values)).toEqual({ venue_id: '', offer_start: '', offer_end: '', space_label: '', pax: 20 });
    expect(values.venue_id).toBe('v1');
  });
});

describe('hostRequestWords', () => {
  const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
    [key.replace(/^mweb\.host(RequestToast|Venue)\./, ''), ...Object.values(options?.vars ?? {})].join(' ');
  const row = (over: Partial<HostVenueRequestUpdate> = {}): WaitingRow<HostVenueRequestRow> => {
    const [first] = hostRequestRows([update(over)]);
    return { ...(first as HostVenueRequestRow), cancels_at: null };
  };

  it('says nothing when there is no update', () => {
    expect(hostRequestWords([], t)).toBeNull();
  });

  it('words a single counter offer and names the pod and venue on its row', () => {
    const countered = row({ kind: 'COUNTERED' });
    const words = hostRequestWords([countered], t);
    expect(words?.key).toBe('countered');
    expect(words?.title).toBe('titleCountered');
    expect(words?.look).toMatchObject({ action: 'actionCountered', caption: 'captionCountered' });
    expect(words?.look.openLabel(countered)).toBe('open Rooftop Jam Sky Deck');
    expect(words?.look.rowNote(countered)).toBe('tagCountered · Rooftop Jam');
  });

  it('counts several updates and follows the most urgent one', () => {
    const words = hostRequestWords([row({ kind: 'EXPIRED' }), row()], t);
    expect(words?.key).toBe('expired');
    expect(words?.title).toBe('titleMany 2');
  });

  it("asks a host to fix a rejected external venue rather than choose another partner's", () => {
    const words = hostRequestWords([row({ own_venue: true })], t);
    expect(words?.title).toBe('rejectedTitle');
    expect(words?.look).toMatchObject({ action: 'toastAction', caption: 'rejectedCaption' });
  });
});
