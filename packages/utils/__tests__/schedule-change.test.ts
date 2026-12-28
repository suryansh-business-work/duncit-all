import { describe, expect, it } from 'vitest';
import { ANSWER_SCHEDULE_CHANGE_SDL, MY_SCHEDULE_CHANGE_SDL } from '../src/schedule-change';

const selection = (sdl: string) => /\)\s*\{\s*(id[^}]*)\}/.exec(sdl)?.[1].trim().split(/\s+/);

describe('schedule change documents', () => {
  it('reads the choice and its answer with the same fields, so one can stand in for the other', () => {
    expect(selection(MY_SCHEDULE_CHANGE_SDL)).toEqual([
      'id',
      'pod_id',
      'previous_date_time',
      'previous_venue_name',
      'new_date_time',
      'new_venue_name',
      'decision',
      'refund_amount',
      'currency_symbol',
    ]);
    expect(selection(ANSWER_SCHEDULE_CHANGE_SDL)).toEqual(selection(MY_SCHEDULE_CHANGE_SDL));
  });

  it('answers the change that was shown, not whichever is latest', () => {
    expect(ANSWER_SCHEDULE_CHANGE_SDL).toContain('change_id: $changeId');
  });
});
