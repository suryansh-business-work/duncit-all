import { Types } from 'mongoose';
import { plainFilter } from '../../crmAudience.plain';
import type { FieldDef } from '../../crmAudience.fields';
import { NONE_OPTION, type CrmAudienceRule, type FieldKind } from '../../crmAudience.types';

/**
 * What each comparison means in Mongo, for a field that is one stored path.
 * The clock is held at 30 Nov 2026, 15:30 in India (the app's default zone), so
 * every "last N days" and every calendar day is an exact instant.
 */
const NOW = new Date('2026-11-30T10:00:00.000Z');

beforeAll(() => jest.useFakeTimers({ now: NOW }));
afterAll(() => jest.useRealTimers());

const field = (kind: FieldKind, over: Partial<FieldDef> = {}): FieldDef => ({ key: 'f', group: 'PIPELINE', kind, path: 'stored.path', ...over });
const ask = (kind: FieldKind, op: string, rest: Partial<CrmAudienceRule> = {}, over: Partial<FieldDef> = {}) =>
  plainFilter(field(kind, over), { field: 'f', op, ...rest });

const PATH = 'stored.path';
const FILLED = { $nin: ['', null] };

describe('a stored comparison with nothing to compare with', () => {
  it.each<[FieldKind, string]>([
    ['TEXT', 'contains'],
    ['TEXT', 'not_contains'],
    ['DATE', 'between'],
    ['FOLLOW_UP', 'between'],
  ])('%s %s matches nobody rather than everybody', (kind, op) => {
    expect(ask(kind, op)).toEqual({ _id: { $in: [] } });
  });

  it('one end of a range is not a range', () => {
    expect(ask('DATE', 'between', { values: ['2026-11-01'] })).toEqual({ _id: { $in: [] } });
  });
});

describe('ENUM', () => {
  it('in / not_in compare against every picked value', () => {
    expect(ask('ENUM', 'in', { values: ['New', 'Won'] })).toEqual({ [PATH]: { $in: ['New', 'Won'] } });
    expect(ask('ENUM', 'not_in', { values: ['New'] })).toEqual({ $nor: [{ [PATH]: { $in: ['New'] } }] });
  });

  it('"nothing set" alone means blank or missing, and its opposite means filled in', () => {
    expect(ask('ENUM', 'in', { values: [NONE_OPTION] })).toEqual({ [PATH]: { $in: ['', null] } });
    expect(ask('ENUM', 'not_in', { values: [NONE_OPTION] })).toEqual({ $nor: [{ [PATH]: { $in: ['', null] } }] });
  });

  it('"nothing set" beside real values is either of the two, never both', () => {
    expect(ask('ENUM', 'in', { values: ['staff-1', NONE_OPTION] })).toEqual({
      $or: [{ [PATH]: { $in: ['staff-1'] } }, { [PATH]: { $in: ['', null] } }],
    });
  });

  it('asked for nothing matches nobody, and its opposite everybody', () => {
    expect(ask('ENUM', 'in')).toEqual({ _id: { $in: [] } });
    expect(ask('ENUM', 'not_in')).toEqual({ $nor: [{ _id: { $in: [] } }] });
  });

  it('casts ids to ObjectIds for a field that stores them, leaving "nothing set" alone', () => {
    const id = new Types.ObjectId();
    const filter = ask('ENUM', 'in', { values: [id.toHexString(), NONE_OPTION] }, { objectId: true });
    expect(filter).toEqual({ $or: [{ [PATH]: { $in: [id] } }, { [PATH]: { $in: ['', null] } }] });
    const [first] = (filter.$or as Record<string, { $in: unknown[] }>[])[0][PATH].$in;
    expect(first).toBeInstanceOf(Types.ObjectId);
  });

  it('nothing stored counts as the value the field starts on, and as no other', () => {
    const started = { blank: 'NEW' };
    expect(ask('ENUM', 'in', { values: ['NEW', 'WON'] }, started)).toEqual({ [PATH]: { $in: ['NEW', 'WON', '', null] } });
    expect(ask('ENUM', 'not_in', { values: ['NEW'] }, started)).toEqual({ $nor: [{ [PATH]: { $in: ['NEW', '', null] } }] });
    expect(ask('ENUM', 'in', { values: ['WON'] }, started)).toEqual({ [PATH]: { $in: ['WON'] } });
  });

  it('reads a field with no path of its own by its key', () => {
    expect(plainFilter({ key: 'priority', group: 'PIPELINE', kind: 'ENUM' }, { field: 'priority', op: 'in', values: ['High'] })).toEqual({
      priority: { $in: ['High'] },
    });
  });
});

describe('TEXT', () => {
  it('contains / not_contains ignore case and take the text literally', () => {
    const found = ask('TEXT', 'contains', { value: 'Baner (West)' })[PATH] as RegExp;
    expect(found.flags).toBe('i');
    expect(found.test('12, BANER (west), Pune')).toBe(true);
    expect(found.test('Baner West')).toBe(false);

    const none = ask('TEXT', 'not_contains', { value: 'a.c' }) as { $nor: Record<string, RegExp>[] };
    expect(none.$nor[0][PATH].test('xA.Cx')).toBe(true);
    // The dot is a dot, not "any character".
    expect(none.$nor[0][PATH].test('abc')).toBe(false);
  });

  it('set / not_set ask whether anything is stored', () => {
    expect(ask('TEXT', 'set')).toEqual({ [PATH]: FILLED });
    expect(ask('TEXT', 'not_set')).toEqual({ $nor: [{ [PATH]: FILLED }] });
  });
});

describe('NUMBER', () => {
  it.each([
    ['gte', { value: '50' }, { $gte: 50 }],
    ['lte', { value: '2.5' }, { $lte: 2.5 }],
    ['between', { values: ['0', '100'] }, { $gte: 0, $lte: 100 }],
    ['between', { values: ['-5', '-5'] }, { $gte: -5, $lte: -5 }],
  ])('%s %p is inclusive at both ends', (op, rest, bounds) => {
    expect(ask('NUMBER', op, rest)).toEqual({ [PATH]: bounds });
  });

  it('set / not_set ask whether anything is stored', () => {
    expect(ask('NUMBER', 'set')).toEqual({ [PATH]: FILLED });
    expect(ask('NUMBER', 'not_set')).toEqual({ $nor: [{ [PATH]: FILLED }] });
  });

  it.each([
    ['gte', { value: '0' }, { $gte: 0 }, true],
    ['lte', { value: '5' }, { $lte: 5 }, true],
    ['between', { values: ['0', '5'] }, { $gte: 0, $lte: 5 }, true],
    ['gte', { value: '1' }, { $gte: 1 }, false],
    ['lte', { value: '-1' }, { $lte: -1 }, false],
    ['between', { values: ['1', '5'] }, { $gte: 1, $lte: 5 }, false],
  ])('nothing stored counts as none: %s %p takes it in: %p', (op, rest, bounds, takesBlank) => {
    const held = { [PATH]: bounds };
    expect(ask('NUMBER', op, rest, { blank: 0 })).toEqual(takesBlank ? { $or: [held, { [PATH]: null }] } : held);
  });

  it('a custom number is read as a number however the form stored it', () => {
    const custom = { key: 'custom:seats', path: 'dynamic_values.seats' };
    const asNumber = { $convert: { input: '$dynamic_values.seats', to: 'double', onError: null, onNull: null } };
    expect(ask('NUMBER', 'gte', { value: '10' }, custom)).toEqual({ $expr: { $and: [{ $ne: [asNumber, null] }, { $gte: [asNumber, 10] }] } });
    expect(ask('NUMBER', 'lte', { value: '20' }, custom)).toEqual({ $expr: { $and: [{ $ne: [asNumber, null] }, { $lte: [asNumber, 20] }] } });
    expect(ask('NUMBER', 'between', { values: ['10', '20'] }, custom)).toEqual({
      $expr: { $and: [{ $ne: [asNumber, null] }, { $gte: [asNumber, 10] }, { $lte: [asNumber, 20] }] },
    });
    // Whether it is there at all needs no conversion.
    expect(ask('NUMBER', 'set', {}, custom)).toEqual({ 'dynamic_values.seats': FILLED });
  });
});

describe('DATE', () => {
  it('between runs from the first moment of one day to the last of the other, on the admin’s clock', () => {
    expect(ask('DATE', 'between', { values: ['2026-11-01', '2026-11-30'] })).toEqual({
      [PATH]: { $gte: new Date('2026-10-31T18:30:00.000Z'), $lte: new Date('2026-11-30T18:29:59.999Z') },
    });
  });

  it('a single day is that whole day, and a full timestamp counts as its day', () => {
    const day = { $gte: new Date('2026-11-04T18:30:00.000Z'), $lte: new Date('2026-11-05T18:29:59.999Z') };
    expect(ask('DATE', 'between', { values: ['2026-11-05', '2026-11-05'] })).toEqual({ [PATH]: day });
    expect(ask('DATE', 'between', { values: ['2026-11-05T23:00:00.000Z', '2026-11-05T01:00:00.000Z'] })).toEqual({ [PATH]: day });
  });

  it('last_days counts back from now; not_last_days keeps what it leaves out, undated included', () => {
    const from = new Date('2026-11-23T10:00:00.000Z');
    expect(ask('DATE', 'last_days', { value: '7' })).toEqual({ [PATH]: { $gte: from } });
    expect(ask('DATE', 'not_last_days', { value: '7' })).toEqual({ $nor: [{ [PATH]: { $gte: from } }] });
  });

  it('set / not_set ask whether there is a date', () => {
    expect(ask('DATE', 'set')).toEqual({ [PATH]: { $ne: null } });
    expect(ask('DATE', 'not_set')).toEqual({ [PATH]: null });
  });
});

describe('FOLLOW_UP', () => {
  const TODAY = new Date('2026-11-29T18:30:00.000Z');
  const TOMORROW = new Date('2026-11-30T18:30:00.000Z');

  it('overdue is before today and never a lead with no follow-up', () => {
    expect(ask('FOLLOW_UP', 'overdue')).toEqual({ [PATH]: { $ne: null, $lt: TODAY } });
  });

  it('today is today on the admin’s clock', () => {
    expect(ask('FOLLOW_UP', 'today')).toEqual({ [PATH]: { $gte: TODAY, $lt: TOMORROW } });
  });

  it('next_days is today and that many days after it', () => {
    expect(ask('FOLLOW_UP', 'next_days', { value: '1' })).toEqual({ [PATH]: { $gte: TODAY, $lt: new Date('2026-12-01T18:30:00.000Z') } });
    expect(ask('FOLLOW_UP', 'next_days', { value: '7' })).toEqual({ [PATH]: { $gte: TODAY, $lt: new Date('2026-12-07T18:30:00.000Z') } });
  });

  it('turns over at midnight in India, not in UTC', () => {
    jest.setSystemTime(new Date('2026-11-30T18:30:00.000Z'));
    try {
      expect(ask('FOLLOW_UP', 'overdue')).toEqual({ [PATH]: { $ne: null, $lt: TOMORROW } });
    } finally {
      jest.setSystemTime(NOW);
    }
  });

  it('between, set and not_set read as they do on a date', () => {
    expect(ask('FOLLOW_UP', 'between', { values: ['2026-12-01', '2026-12-02'] })).toEqual({
      [PATH]: { $gte: new Date('2026-11-30T18:30:00.000Z'), $lte: new Date('2026-12-02T18:29:59.999Z') },
    });
    expect(ask('FOLLOW_UP', 'set')).toEqual({ [PATH]: { $ne: null } });
    expect(ask('FOLLOW_UP', 'not_set')).toEqual({ [PATH]: null });
  });
});

describe('BOOLEAN', () => {
  it('yes is a stored true; no is false, or never answered', () => {
    expect(ask('BOOLEAN', 'is_true')).toEqual({ [PATH]: true });
    expect(ask('BOOLEAN', 'is_false')).toEqual({ [PATH]: { $ne: true } });
  });
});
