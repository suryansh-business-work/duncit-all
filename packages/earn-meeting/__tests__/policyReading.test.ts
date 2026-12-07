import { describe, expect, it } from 'vitest';
import { acceptPolicies, activeSectionId, denyPolicies, END_TOLERANCE_PX, isReadToEnd, policiesInView } from '../src/policy-reading';

const POLICIES = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

describe('policiesInView', () => {
  it('shows every policy, in the server order, for Accept all', () => {
    expect(policiesInView({ kind: 'all' }, POLICIES).map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });

  it('shows only the opened policy, and nothing for an id the list does not hold', () => {
    expect(policiesInView({ kind: 'one', id: 'b' }, POLICIES)).toEqual([{ id: 'b' }]);
    expect(policiesInView({ kind: 'one', id: 'gone' }, POLICIES)).toEqual([]);
  });
});

describe('isReadToEnd', () => {
  it('is false while text is left below the box', () => {
    expect(isReadToEnd({ scrollTop: 0, clientHeight: 400, scrollHeight: 1000 })).toBe(false);
    expect(isReadToEnd({ scrollTop: 600 - END_TOLERANCE_PX - 1, clientHeight: 400, scrollHeight: 1000 })).toBe(false);
  });

  it('is true at the bottom, within the sub-pixel tolerance', () => {
    expect(isReadToEnd({ scrollTop: 600, clientHeight: 400, scrollHeight: 1000 })).toBe(true);
    expect(isReadToEnd({ scrollTop: 600 - END_TOLERANCE_PX, clientHeight: 400, scrollHeight: 1000 })).toBe(true);
  });

  it('is true at once when the text is shorter than the box', () => {
    expect(isReadToEnd({ scrollTop: 0, clientHeight: 400, scrollHeight: 300 })).toBe(true);
  });
});

describe('activeSectionId', () => {
  const sections = [
    { id: 'a', top: 0 },
    { id: 'b', top: 500 },
    { id: 'c', top: 900 },
  ];
  const box = (scrollTop: number) => ({ scrollTop, clientHeight: 400, scrollHeight: 1600 });

  it('has nothing to mark without sections', () => {
    expect(activeSectionId([], box(0))).toBeNull();
  });

  it('marks the last section whose top has passed the reading line', () => {
    expect(activeSectionId(sections, box(0))).toBe('a');
    expect(activeSectionId(sections, box(499))).toBe('a');
    expect(activeSectionId(sections, box(460), 40)).toBe('b');
    expect(activeSectionId(sections, box(950))).toBe('c');
  });

  it('marks the last section at the very end, even when it never reaches the line', () => {
    const short = [...sections, { id: 'd', top: 1500 }];
    expect(activeSectionId(short, box(1200))).toBe('d');
  });
});

describe('accept and deny', () => {
  it('accept adds what was read without losing or repeating anything', () => {
    expect(acceptPolicies(['a'], ['b', 'a'])).toEqual(['a', 'b']);
    expect(acceptPolicies([], [])).toEqual([]);
  });

  it('deny takes only what was read out of the accepted set', () => {
    expect(denyPolicies(['a', 'b', 'c'], ['b'])).toEqual(['a', 'c']);
    expect(denyPolicies(['a'], ['z'])).toEqual(['a']);
  });
});
