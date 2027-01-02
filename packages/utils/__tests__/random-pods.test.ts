import { describe, expect, it } from 'vitest';
import { pickRandomPods, RANDOM_PODS_LIMIT } from '../src';

const pods = Array.from({ length: 25 }, (_, i) => ({ id: `pod-${i}` }));
const ids = (list: { id: string }[]) => list.map((pod) => pod.id);

describe('pickRandomPods', () => {
  it('hands back at most the limit, each pod once, all of them from the list', () => {
    const picked = pickRandomPods(pods, 0.42);
    expect(picked).toHaveLength(RANDOM_PODS_LIMIT);
    expect(new Set(ids(picked)).size).toBe(RANDOM_PODS_LIMIT);
    expect(picked.every((pod) => pods.includes(pod))).toBe(true);
    expect(pickRandomPods(pods, 0.42, 3)).toHaveLength(3);
    expect(pickRandomPods([], 0.42)).toEqual([]);
  });

  it('keeps one order for a seed, whatever order the pods arrive in', () => {
    const first = ids(pickRandomPods(pods, 0.42));
    expect(ids(pickRandomPods([...pods].reverse(), 0.42))).toEqual(first);
  });

  it('mixes differently for another seed, and leaves the input as it was', () => {
    const before = ids(pods);
    expect(ids(pickRandomPods(pods, 0.1))).not.toEqual(ids(pickRandomPods(pods, 0.9)));
    expect(ids(pods)).toEqual(before);
  });
});
