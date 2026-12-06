import { describe, expect, it } from 'vitest';
import { describeSlot, groupSlotsByDay } from '../slots';
import { SLOTS } from './fixtures';

describe('groupSlotsByDay', () => {
  it("groups slots by the visitor's day, labels them in their locale and marks days with nothing free", () => {
    const days = groupSlotsByDay(SLOTS, 'en-GB');

    // ICU builds differ in punctuation ("Mon 7 Jan" / "Mon, 7 Jan"), so the parts are checked, not the commas.
    expect(days.map((day) => [day.open, day.slots.length])).toEqual([
      [true, 2],
      [true, 1],
      [false, 1],
    ]);
    expect(days.map((day) => day.label)).toEqual([
      expect.stringMatching(/^Mon\W+7 Jan$/),
      expect.stringMatching(/^Tue\W+8 Jan$/),
      expect.stringMatching(/^Wed\W+9 Jan$/),
    ]);
    expect(days[0].slots.map((slot) => [slot.label, slot.available])).toEqual([
      ['06:00', true],
      ['06:30', false],
    ]);
    expect(days[0].key).toBe(new Date(SLOTS[0].start_at).toDateString());
  });

  it('returns no days for no slots', () => {
    expect(groupSlotsByDay([])).toEqual([]);
  });
});

describe('describeSlot', () => {
  it('spells out the full date and time for the confirmation', () => {
    expect(describeSlot('2030-01-07T06:00:00.000Z', 'en-GB')).toMatch(/^Monday\W+7 January 2030\W+(at\W+)?06:00$/);
  });
});
