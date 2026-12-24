/**
 * Integrity flags are plain facts about how a video was watched, never a score.
 * Each has a line it must cross, and too little watching to judge is not judged.
 */
import { completionFlags, countFlags, personFlags, shareFlags, sumFacts, videoFlags, ZERO_FACTS, type FlagFacts } from '../../learningFlags';

const facts = (over: Partial<FlagFacts> = {}): FlagFacts => ({ ...ZERO_FACTS, duration_sec: 100, watch_seconds: 100, wall_seconds: 100, ...over });

describe('shareFlags', () => {
  it('flags skipped_ahead above a quarter of the video jumped over, not at it', () => {
    expect(shareFlags(facts({ skipped_sec: 26 }))).toEqual(['skipped_ahead']);
    expect(shareFlags(facts({ skipped_sec: 25 }))).toEqual([]);
    expect(shareFlags(facts({ duration_sec: 0, skipped_sec: 50 }))).toEqual([]);
  });

  it('flags sped_through above half of the played time faster than 2x', () => {
    expect(shareFlags(facts({ fast_seconds: 51 }))).toEqual(['sped_through']);
    expect(shareFlags(facts({ fast_seconds: 50 }))).toEqual([]);
  });

  it('flags mostly_hidden and mostly_muted above half of the clock time', () => {
    expect(shareFlags(facts({ hidden_seconds: 51 }))).toEqual(['mostly_hidden']);
    expect(shareFlags(facts({ muted_seconds: 51 }))).toEqual(['mostly_muted']);
    expect(shareFlags(facts({ hidden_seconds: 50, muted_seconds: 50 }))).toEqual([]);
  });

  it('does not judge a share of less than ten seconds', () => {
    expect(shareFlags(facts({ watch_seconds: 9, wall_seconds: 9, fast_seconds: 9, hidden_seconds: 9, muted_seconds: 9 }))).toEqual([]);
    expect(shareFlags(facts({ watch_seconds: 10, wall_seconds: 10, fast_seconds: 10, hidden_seconds: 10, muted_seconds: 10 }))).toEqual([
      'sped_through',
      'mostly_hidden',
      'mostly_muted',
    ]);
  });

  it('lists every flag earned, in the order of the contract', () => {
    const flags = shareFlags(facts({ skipped_sec: 80, fast_seconds: 90, hidden_seconds: 90, muted_seconds: 90 }));
    expect(flags).toEqual(['skipped_ahead', 'sped_through', 'mostly_hidden', 'mostly_muted']);
  });
});

describe('completionFlags', () => {
  const done = { completed_here: true, completed_manual: false, total_wall_seconds: 100, duration_sec: 100 };

  it('says nothing about a video not completed in the period', () => {
    expect(completionFlags({ ...done, completed_here: false, completed_manual: true, total_wall_seconds: 1 })).toEqual([]);
  });

  it('flags a tick by hand as manual_tick, whatever the time', () => {
    expect(completionFlags({ ...done, completed_manual: true })).toEqual(['manual_tick']);
    expect(completionFlags({ ...done, completed_manual: true, total_wall_seconds: 1 })).toEqual(['manual_tick']);
  });

  it('flags too_quick when it took less than 40 % of its length on the clock', () => {
    expect(completionFlags({ ...done, total_wall_seconds: 39 })).toEqual(['too_quick']);
    expect(completionFlags({ ...done, total_wall_seconds: 40 })).toEqual([]);
    expect(completionFlags({ ...done, duration_sec: 0, total_wall_seconds: 0 })).toEqual([]);
  });
});

describe('videoFlags', () => {
  it('puts the share flags before the completion flag', () => {
    const flags = videoFlags(facts({ skipped_sec: 80 }), { completed_here: true, completed_manual: true, total_wall_seconds: 5, duration_sec: 100 });
    expect(flags).toEqual(['skipped_ahead', 'manual_tick']);
  });

  it('is empty for a clean watch', () => {
    expect(videoFlags(facts(), { completed_here: true, completed_manual: false, total_wall_seconds: 120, duration_sec: 100 })).toEqual([]);
  });
});

describe('sumFacts', () => {
  it('adds every figure of the videos together', () => {
    const sum = sumFacts([
      facts({ skipped_sec: 10, fast_seconds: 5, hidden_seconds: 1, muted_seconds: 2 }),
      facts({ duration_sec: 50, watch_seconds: 40, wall_seconds: 45, skipped_sec: 20, fast_seconds: 6, hidden_seconds: 3, muted_seconds: 4 }),
    ]);
    expect(sum).toEqual({ duration_sec: 150, watch_seconds: 140, wall_seconds: 145, fast_seconds: 11, hidden_seconds: 4, muted_seconds: 6, skipped_sec: 30 });
  });

  it('is zero for nothing watched', () => {
    expect(sumFacts([])).toEqual(ZERO_FACTS);
  });
});

describe('countFlags', () => {
  it('counts the videos that earned each flag', () => {
    const counts = countFlags([['skipped_ahead', 'manual_tick'], ['skipped_ahead'], []]);
    expect(counts.get('skipped_ahead')).toBe(2);
    expect(counts.get('manual_tick')).toBe(1);
    expect(counts.has('too_quick')).toBe(false);
  });
});

describe('personFlags', () => {
  it('judges the shares over everything watched, so one skipped video among many is not a skipper', () => {
    const many = sumFacts([facts({ skipped_sec: 90 }), facts(), facts(), facts()]);
    expect(personFlags([['skipped_ahead'], [], [], []], many)).toEqual([]);
    const mostly = sumFacts([facts({ skipped_sec: 90 }), facts({ skipped_sec: 90 })]);
    expect(personFlags([['skipped_ahead'], ['skipped_ahead']], mostly)).toEqual(['skipped_ahead']);
  });

  it('adds manual_tick and too_quick when any video earned them, once each', () => {
    const flags = personFlags([['manual_tick'], ['manual_tick', 'too_quick'], []], facts());
    expect(flags).toEqual(['manual_tick', 'too_quick']);
  });

  it('is empty for a person with a clean record', () => {
    expect(personFlags([], ZERO_FACTS)).toEqual([]);
  });
});
