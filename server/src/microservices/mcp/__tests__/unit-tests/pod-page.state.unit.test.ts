import fs from 'node:fs';
import path from 'node:path';
import {
  podPageBookingOpen,
  podPageChat,
  podPagePhase,
  podPageRent,
  podPageRentNote,
  podPageShop,
  podPageStats,
  POD_PAGE_TEXT,
  type PodPagePod,
  type PodPageRentals,
} from '../../tools/pods/pod-page.state';

/*
  What a pod's page says, live and once it is over — the rules mWeb and the app
  hold in @duncit/utils, restated for an agent.
*/

const NOW = Date.parse('2026-11-30T12:00:00.000Z');
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

const pod = (over: Partial<PodPagePod> = {}): PodPagePod => ({
  id: 'p1',
  pod_id: 'sunday-run',
  club_slug: 'runners',
  pod_title: 'Sunday run',
  pod_type: 'PAID',
  pod_amount: 300,
  pod_date_time: at(-180),
  pod_end_date_time: at(-60),
  completed_at: null,
  no_of_spots: 15,
  seats_taken: 1,
  products_enabled: true,
  product_requests: [{ product_id: 'mug', product_name: 'Mug', unit_cost: 100, available_count: 5 }],
  ...over,
});

const rentals = (over: Partial<PodPageRentals> = {}): PodPageRentals => ({
  open: true,
  closed_reason: null,
  hours: 2,
  currency_symbol: 'Rs',
  items: [{ id: 'r1', name: 'Racket', unit: 'HOUR', rate: 50, deposit: 200, available: 6, per_guest_limit: 2 }],
  ...over,
});

describe('podPagePhase', () => {
  it.each([
    ['before its start', { pod_date_time: at(1), pod_end_date_time: at(60) }, 'UPCOMING'],
    ['at its start', { pod_date_time: at(0), pod_end_date_time: at(60) }, 'ONGOING'],
    ['at its very end', { pod_date_time: at(-60), pod_end_date_time: at(0) }, 'ONGOING'],
    ['just past its end', { pod_date_time: at(-60), pod_end_date_time: new Date(NOW - 1).toISOString() }, 'PREVIOUS'],
    ['with no end, inside four hours of its start', { pod_date_time: at(-239), pod_end_date_time: null }, 'ONGOING'],
    ['with no end, past four hours of its start', { pod_date_time: at(-241), pod_end_date_time: null }, 'PREVIOUS'],
    ['with no usable start', { pod_date_time: 'soon', pod_end_date_time: at(-60) }, 'UPCOMING'],
  ])('a pod %s is placed on the clock', (_case, dates, phase) => {
    expect(podPagePhase(dates, NOW)).toBe(phase);
  });
});

describe('podPageBookingOpen', () => {
  it('stays open on a pod that has started, and closes at its end', () => {
    expect(podPageBookingOpen(pod({ pod_date_time: at(-60), pod_end_date_time: at(60) }), NOW)).toBe(true);
    expect(podPageBookingOpen(pod(), NOW)).toBe(false);
  });

  it('closes early when the pod was already settled', () => {
    expect(podPageBookingOpen(pod({ pod_end_date_time: at(60), completed_at: at(-1) }), NOW)).toBe(false);
  });
});

describe('podPageStats', () => {
  it('a live pod: who is in and what is left', () => {
    expect(podPageStats(pod(), false)).toEqual({ people_in: 1, spots_left: 14 });
    expect(podPageStats(pod({ seats_taken: 16 }), false)).toEqual({ people_in: 16, spots_left: 0 });
  });

  it('a live pod with no limit has no number of spots left', () => {
    expect(podPageStats(pod({ no_of_spots: 0 }), false)).toEqual({ people_in: 1, spots_left: null });
  });

  it('a pod that is over: one stat, out of joined plus spots left', () => {
    expect(podPageStats(pod(), true)).toEqual({ joined: 1, capacity: 15, text: 'Joined — 1 of 15' });
    expect(podPageStats(pod({ seats_taken: 0 }), true)).toEqual({ joined: 0, capacity: 15, text: 'Joined — 0 of 15' });
  });

  it('an overbooked pod is out of everyone who joined, and one with no limit out of nothing', () => {
    expect(podPageStats(pod({ seats_taken: 16 }), true)).toEqual({ joined: 16, capacity: 16, text: 'Joined — 16 of 16' });
    expect(podPageStats(pod({ no_of_spots: 0 }), true)).toEqual({ joined: 1, capacity: null, text: 'Joined — 1' });
  });

  it('never says attended', () => {
    expect(JSON.stringify(podPageStats(pod(), true))).not.toMatch(/attend/i);
  });
});

describe('podPageShop', () => {
  it('a live shop sells, with its price and stock', () => {
    expect(podPageShop(pod(), false, true)).toEqual({
      heading: 'Pod Shop',
      open: true,
      products: [{ product_id: 'mug', name: 'Mug', price: 100, available: 5 }],
    });
  });

  it('a shop its owner closed is listed but not open', () => {
    expect(podPageShop(pod({ products_enabled: false }), false, true)).toMatchObject({ heading: 'Pod Shop', open: false });
  });

  it('once the pod is over it is what was on offer: the price, no stock, never open', () => {
    expect(podPageShop(pod(), true, true)).toEqual({
      heading: 'What was on offer',
      open: false,
      products: [{ product_id: 'mug', name: 'Mug', price: 100 }],
    });
  });

  it('is nothing with no named product, or with the products feature off', () => {
    const unnamed = { product_id: 'x', product_name: '', unit_cost: 10, available_count: 1 };
    expect(podPageShop(pod({ product_requests: [] }), false, true)).toBeNull();
    expect(podPageShop(pod({ product_requests: [unnamed] }), false, true)).toBeNull();
    expect(podPageShop(pod(), false, false)).toBeNull();
  });
});

describe('podPageRentNote', () => {
  it('says nothing while renting is open', () => {
    expect(podPageRentNote({ open: true, closed_reason: null }, 2, false)).toBeNull();
  });

  it.each([
    [2, false, 'Renting closed 2 hours before the pod starts'],
    [0, false, 'Renting closes when the pod starts'],
    [2, true, 'Renting closed 2 hours before the pod starts'],
    [0, true, 'Renting closes when the pod starts'],
  ])('a cut-off of %i hours (over: %s) reads as it is', (hours, isExpired, note) => {
    expect(podPageRentNote({ open: false, closed_reason: 'CUTOFF' }, hours, isExpired)).toBe(note);
  });

  it('switched off reads as not available now, which says nothing about a pod that is over', () => {
    expect(podPageRentNote({ open: false, closed_reason: 'DISABLED' }, 2, false)).toBe('Renting is not available right now');
    expect(podPageRentNote({ open: false, closed_reason: 'DISABLED' }, 2, true)).toBeNull();
  });
});

describe('podPageRent', () => {
  it('a live pod: rate, stock, deposit and limit', () => {
    expect(podPageRent(rentals(), 2, false)).toEqual({
      heading: 'Pod Rent',
      open: true,
      note: null,
      pod_hours: 2,
      items: [{ item_id: 'r1', name: 'Racket', rate: 50, unit: 'HOUR', available: 6, deposit: 200, per_guest_limit: 2 }],
    });
  });

  it('once the pod is over: name and rate only, and never open', () => {
    expect(podPageRent(rentals({ open: false, closed_reason: 'CUTOFF' }), 0, true)).toEqual({
      heading: 'What was on offer',
      open: false,
      note: 'Renting closes when the pod starts',
      items: [{ item_id: 'r1', name: 'Racket', rate: 50, unit: 'HOUR' }],
    });
    expect(podPageRent(rentals(), 0, true)).toMatchObject({ open: false });
  });

  it('is nothing when the pod rents nothing', () => {
    expect(podPageRent(rentals({ open: false, closed_reason: 'NO_VENUE', items: [] }), 2, false)).toBeNull();
  });
});

describe('podPageChat', () => {
  const chat = (over = {}) => ({ total_count: 3, is_member: false, closed: false, ...over });

  it('a member opens the chat, also once the pod is over', () => {
    expect(podPageChat(chat({ is_member: true }), false)).toEqual({ action: 'OPEN', note: null, messages: 3, closed: false });
    expect(podPageChat(chat({ is_member: true, closed: true }), true)).toEqual({ action: 'OPEN', note: null, messages: 3, closed: true });
  });

  it('a visitor books a spot first while there is one to book', () => {
    expect(podPageChat(chat(), false)).toEqual({ action: 'BOOK_POD', note: 'Book a spot to join the pod chat.', messages: 3, closed: false });
  });

  it('a visitor of a pod that is over is told the chat closed', () => {
    expect(podPageChat(chat({ closed: true }), true)).toEqual({ action: 'POD_ENDED', note: 'Chat closed when the pod ended', messages: 3, closed: true });
  });
});

describe('the words', () => {
  const REPO_ROOT = path.resolve(__dirname, '../../../../../..');
  const bundle = (name: string) => fs.readFileSync(path.join(REPO_ROOT, 'packages/i18n/src/bundles', name), 'utf8');

  it.each([
    ['mweb.ts', 'title', POD_PAGE_TEXT.shop],
    ['mweb.ts', 'joinedStat', POD_PAGE_TEXT.joinedStat],
    ['mweb.ts', 'joinedOfCapacity', POD_PAGE_TEXT.joinedOfCapacity],
    ['mweb.ts', 'whatWasOnOffer', POD_PAGE_TEXT.whatWasOnOffer],
    ['mweb.ts', 'podChatLocked', POD_PAGE_TEXT.podChatLocked],
    ['mweb.ts', 'podChatEnded', POD_PAGE_TEXT.podChatEnded],
    ['venue-rentals.ts', 'rentTab', POD_PAGE_TEXT.rent],
    ['venue-rentals.ts', 'closedCutoff', POD_PAGE_TEXT.closedCutoff],
    ['venue-rentals.ts', 'closedAtStart', POD_PAGE_TEXT.closedAtStart],
    ['venue-rentals.ts', 'closedDisabled', POD_PAGE_TEXT.closedDisabled],
  ])('%s %s is what the apps show', (file, key, text) => {
    expect(bundle(file)).toContain(`${key}: '${text}',`);
  });
});
