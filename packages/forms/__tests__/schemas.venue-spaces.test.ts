/** One space of a venue: the rules, the mappers and the list helpers every surface shares. */
import { describe, expect, it } from 'vitest';
import {
  BLANK_VENUE_SPACE,
  makeVenueSpaceSchema,
  makeVenueTypeSchema,
  onlyDigits,
  spaceKindLabel,
  spaceSummary,
  spacesTotal,
  takenSpaceNames,
  toVenueSpaceInput,
  venueSpaceValues,
  venueSpacesOf,
  withSpace,
  withoutSpace,
  type VenueSpaceValues,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);

const limits = {
  space_kinds: ['TABLE', 'HALL', 'OTHER'],
  capacity_item_limit: 50,
  space_kind_other_max_length: 10,
  space_label_max_length: 30,
  space_capacity_max: 1000,
  table_label_max_length: 20,
  table_seats_max: 50,
};
const space = (over: Partial<VenueSpaceValues> = {}): VenueSpaceValues => ({ ...BLANK_VENUE_SPACE, kind: 'HALL', label: 'Banquet', capacity: '40', ...over });

/** Each refused field with its words. */
const refusals = (values: VenueSpaceValues, taken: string[] = []) =>
  (makeVenueSpaceSchema(t, limits, new Set(taken)).safeParse(values).error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]);

describe('the rules of one space', () => {
  it('takes a hall, a table and an Other with its words', () => {
    expect(refusals(space())).toEqual([]);
    expect(refusals(space({ kind: 'TABLE', label: 'Table number 5', capacity: '50' }))).toEqual([]);
    expect(refusals(space({ kind: 'OTHER', kind_other: 'Pool side' }))).toEqual([]);
  });

  it('asks for everything a blank one is missing', () => {
    expect(refusals({ ...BLANK_VENUE_SPACE })).toEqual([
      ['kind', 'partners.venueSpaces.kindRequired'],
      ['label', 'partners.venueSpaces.nameRequired'],
      ['capacity', 'partners.venueSpaces.peopleRequired'],
    ]);
    expect(refusals({ ...BLANK_VENUE_SPACE, kind: 'TABLE', capacity: '2' })).toEqual([['label', 'partners.venueSpaces.nameRequired']]);
  });

  it.each(['12a', '1e2', '-4', '2.5'])('takes numbers only, not %s', (capacity) => {
    expect(refusals(space({ capacity }))).toEqual([['capacity', 'partners.venueSpaces.peopleNumbersOnly']]);
  });

  it('keeps the number inside what a space, or a table, can hold', () => {
    expect(refusals(space({ capacity: '0' }))).toEqual([['capacity', 'partners.venueSpaces.peopleMin']]);
    expect(refusals(space({ capacity: '1001' }))).toEqual([['capacity', 'partners.venueSpaces.peopleMax:{"max":1000}']]);
    expect(refusals(space({ kind: 'TABLE', label: 'T1', capacity: '51' }))).toEqual([['capacity', 'partners.venueSpaces.peopleMax:{"max":50}']]);
  });

  it('asks what an Other space is, in few words', () => {
    expect(refusals(space({ kind: 'OTHER', kind_other: ' ' }))).toEqual([['kind_other', 'partners.venueSpaces.otherRequired']]);
    expect(refusals(space({ kind: 'OTHER', kind_other: 'x'.repeat(11) }))).toEqual([['kind_other', 'partners.venueSpaces.tooLong:{"max":10}']]);
  });

  it('holds a table name to the floor plan rules, and a hall name only to its length', () => {
    expect(refusals(space({ kind: 'TABLE', label: 'x'.repeat(21), capacity: '2' }))).toEqual([['label', 'partners.venueSpaces.tooLong:{"max":20}']]);
    expect(refusals(space({ kind: 'TABLE', label: 'Table no. 5', capacity: '2' }))).toEqual([['label', 'partners.venueSpaces.tableNameLetters']]);
    expect(refusals(space({ label: 'Hall no. 5' }))).toEqual([]);
    expect(refusals(space({ label: 'x'.repeat(31) }))).toEqual([['label', 'partners.venueSpaces.tooLong:{"max":30}']]);
  });

  it('refuses a name another space has, whatever the case', () => {
    expect(refusals(space({ label: ' BANQUET ' }), ['banquet'])).toEqual([['label', 'partners.venueSpaces.nameTaken']]);
  });

  it('asks for a venue type', () => {
    expect(makeVenueTypeSchema(t).safeParse({ venue_type: ' ' }).error?.issues[0].message).toBe('partners.venueSetup.venueTypeRequired');
    expect(makeVenueTypeSchema(t).safeParse({ venue_type: 'Cafe' }).success).toBe(true);
  });
});

describe('to and from the server', () => {
  it('reads a stored space, and one saved before it had a kind', () => {
    const stored = { label: 'T1', capacity: 4, kind: 'TABLE', kind_other: '', photo_url: 'https://x.test/a.jpg', ai_enabled: false, table_id: 'abc' };
    expect(venueSpaceValues(stored)).toEqual({ ...stored, capacity: '4' });
    expect(venueSpacesOf({ capacity_items: [{ label: 'Hall', capacity: 40 }] })).toEqual([{ ...BLANK_VENUE_SPACE, label: 'Hall', capacity: '40' }]);
    expect(venueSpacesOf({})).toEqual([]);
  });

  it('sends the AI switch only for a table and the words only for Other', () => {
    expect(toVenueSpaceInput(space({ label: ' T1 ', kind: 'TABLE', kind_other: 'left over', table_id: 'abc' }))).toEqual({
      label: 'T1',
      capacity: 40,
      kind: 'TABLE',
      kind_other: '',
      photo_url: '',
      ai_enabled: true,
      table_id: 'abc',
    });
    expect(toVenueSpaceInput(space({ kind: 'OTHER', kind_other: ' Pool side ' }))).toMatchObject({ kind_other: 'Pool side', ai_enabled: false });
    expect(toVenueSpaceInput(space({ kind: '', capacity: '' }))).toMatchObject({ kind: null, capacity: 0 });
  });
});

describe('the list', () => {
  const list = [space(), space({ label: 'T1', kind: 'TABLE', capacity: '4' })];

  it('adds up the people and names what each space is', () => {
    expect(spacesTotal([...list, { capacity: '' }])).toBe(44);
    expect(spaceKindLabel(t, list[1])).toBe('partners.venueSpaces.kinds.TABLE');
    expect(spaceKindLabel(t, { kind: 'OTHER', kind_other: 'Pool side' })).toBe('Pool side');
    expect(spaceKindLabel(t, { kind: '', kind_other: '' })).toBe('');
  });

  it('adds, replaces and removes one space, and knows the other names', () => {
    const deck = space({ label: 'Deck' });
    expect(withSpace(list, null, deck)).toEqual([...list, deck]);
    expect(withSpace(list, 0, deck)).toEqual([deck, list[1]]);
    expect(withoutSpace(list, 0)).toEqual([list[1]]);
    expect([...takenSpaceNames(list, null)]).toEqual(['banquet', 't1']);
    expect([...takenSpaceNames(list, 1)]).toEqual(['banquet']);
  });
});

describe('a space in one line', () => {
  it('joins what it is and how many people, and drops the kind it was never given', () => {
    expect(spaceSummary(t, space({ capacity: '4' }))).toBe('partners.venueSpaces.kinds.HALL · partners.venueSpaces.people:{"count":4}');
    expect(spaceSummary(t, space({ kind: 'OTHER', kind_other: 'Pool side', capacity: '1' }))).toBe('Pool side · partners.venueSpaces.peopleOne');
    expect(spaceSummary(t, space({ kind: '' }))).toBe('partners.venueSpaces.people:{"count":40}');
  });

  it('keeps only the numbers of what is typed for people', () => {
    expect(onlyDigits('4 to 6')).toBe('46');
    expect(onlyDigits('six')).toBe('');
  });
});
