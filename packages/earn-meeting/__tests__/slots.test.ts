import { describe, expect, it } from 'vitest';
import { describeSlot, groupSlotsByDay, isSlotFree, visibleDay } from '../src/slots';
import { SLOTS } from '../src/testing';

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

describe('isSlotFree', () => {
  const days = groupSlotsByDay(SLOTS, 'en-GB');
  const free = SLOTS.find((slot) => slot.available);
  const taken = SLOTS.find((slot) => !slot.available);

  it('is true only for a listed slot that is still available', () => {
    expect(free && isSlotFree(days, free.start_at)).toBe(true);
    expect(taken && isSlotFree(days, taken.start_at)).toBe(false);
    expect(isSlotFree(days, '1999-01-01T00:00:00.000Z')).toBe(false);
    expect(isSlotFree([], free?.start_at ?? '')).toBe(false);
  });
});

describe('visibleDay', () => {
  const days = groupSlotsByDay(SLOTS, 'en-GB');

  it('shows the chosen day, else the first day with something free, else nothing', () => {
    expect(visibleDay(days, days[2].key)).toBe(days[2]);
    expect(visibleDay(days, 'no-such-day')).toBe(days.find((day) => day.open));
    expect(visibleDay(days.filter((day) => !day.open), 'no-such-day')).toBeNull();
    expect(visibleDay([], '')).toBeNull();
  });
});
