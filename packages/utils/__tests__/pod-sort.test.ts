import { describe, expect, it } from 'vitest';
import { comparePods, type PodSortBy } from '../src/pod-sort';

const PODS = [
  { id: 'mid', pod_date_time: '2026-05-02T10:00:00Z', pod_amount: 100 },
  { id: 'late', pod_date_time: '2026-05-03T10:00:00Z', pod_amount: '50' },
  { id: 'open', pod_date_time: null, pod_amount: null },
];
const order = (sort: PodSortBy) => [...PODS].sort((a, b) => comparePods(a, b, sort)).map((p) => p.id);

describe('comparePods', () => {
  it('orders by start date either way, an open date counting as the oldest', () => {
    expect(order('DATE_ASC')).toEqual(['open', 'mid', 'late']);
    expect(order('DATE_DESC')).toEqual(['late', 'mid', 'open']);
  });

  it('orders by price either way, a missing price counting as free', () => {
    expect(order('PRICE_ASC')).toEqual(['open', 'late', 'mid']);
    expect(order('PRICE_DESC')).toEqual(['mid', 'late', 'open']);
  });
});
