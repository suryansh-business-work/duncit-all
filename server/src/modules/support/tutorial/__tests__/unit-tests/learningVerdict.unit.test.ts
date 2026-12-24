/**
 * The one sentence a manager reads first: facts only, never a score.
 */
import { learningVerdict, type VerdictFacts } from '../../learningVerdict';
import type { LearningFlag } from '../../learning.constants';

const verdict = (over: Partial<VerdictFacts> = {}, flags: [LearningFlag, number][] = []) =>
  learningVerdict({ from: '2026-12-22', to: '2026-12-24', days: 3, active_days: 3, videos_watched: 6, videos_total: 52, flag_counts: new Map(flags), ...over });

describe('learningVerdict', () => {
  it('says what was watched over how many days, and that nothing was skipped or sped', () => {
    expect(verdict()).toBe('Watched 6 of 52 videos over 3 of 3 days, no skipping or speeding.');
  });

  it('names a single day and a single video in the singular', () => {
    expect(verdict({ from: '2026-12-23', to: '2026-12-23', days: 1, active_days: 1, videos_watched: 1, videos_total: 1 })).toBe(
      'Watched 1 of 1 video over 1 of 1 day, no skipping or speeding.'
    );
  });

  it('lists what was found, in the order of the flags', () => {
    expect(
      verdict({}, [
        ['sped_through', 9],
        ['skipped_ahead', 6],
        ['manual_tick', 1],
      ])
    ).toBe('Watched 6 of 52 videos over 3 of 3 days; skipped ahead in 6 videos, watched faster than 2x in 9 videos, ticked 1 video as done by hand.');
  });

  it('words each of the six flags', () => {
    expect(
      verdict({}, [
        ['skipped_ahead', 1],
        ['sped_through', 1],
        ['mostly_hidden', 2],
        ['mostly_muted', 3],
        ['manual_tick', 1],
        ['too_quick', 2],
      ])
    ).toBe(
      'Watched 6 of 52 videos over 3 of 3 days; skipped ahead in 1 video, watched faster than 2x in 1 video, kept the tab hidden for most of 2 videos, kept the sound off for most of 3 videos, ticked 1 video as done by hand, finished 2 videos in far less time than they last.'
    );
  });

  it('ignores a flag counted zero times', () => {
    expect(verdict({}, [['skipped_ahead', 0]])).toBe('Watched 6 of 52 videos over 3 of 3 days, no skipping or speeding.');
  });

  it('says plainly when there was no learning, for one day and for a period', () => {
    expect(verdict({ from: '2026-12-23', to: '2026-12-23', days: 1, active_days: 0, videos_watched: 0 })).toBe('No learning activity on 2026-12-23.');
    expect(verdict({ active_days: 0, videos_watched: 0 })).toBe('No learning activity from 2026-12-22 to 2026-12-24.');
  });
});
