import { describe, expect, it } from 'vitest';
import { ATTENDEE_NAME_DISPLAYS, ATTENDEE_NAME_LABEL_KEY, attendeeNameDisplayOf } from '../src/attendee-name';

describe('attendee name display', () => {
  it('offers first name, full name and anonymous, each with its own label', () => {
    expect(ATTENDEE_NAME_DISPLAYS).toEqual(['FIRST_NAME', 'FULL_NAME', 'ANONYMOUS']);
    expect(new Set(Object.values(ATTENDEE_NAME_LABEL_KEY)).size).toBe(3);
  });

  it.each([
    ['FULL_NAME', 'FULL_NAME'],
    ['ANONYMOUS', 'ANONYMOUS'],
    [null, 'FIRST_NAME'],
    [undefined, 'FIRST_NAME'],
    ['EVERYTHING', 'FIRST_NAME'],
  ])('reads %p as %p', (stored, expected) => {
    expect(attendeeNameDisplayOf(stored)).toBe(expected);
  });
});
