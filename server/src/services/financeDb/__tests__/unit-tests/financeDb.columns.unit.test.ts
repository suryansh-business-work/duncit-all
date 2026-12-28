import { Types } from 'mongoose';
import { readColumn, type ColumnKind } from '../../financeDb.columns';

const read = (kind: ColumnKind, value: unknown) => readColumn({ here: { it: { is: value } } }, [kind, 'here.it.is']);

it('leaves a missing value empty, whatever the column, and never calls it a problem', () => {
  for (const kind of ['id', 'text', 'paise', 'number', 'whole', 'time', 'flag', 'list', 'json'] as const) {
    expect(read(kind, null)).toEqual({ value: null });
    expect(readColumn({}, [kind, 'here.it.is'])).toEqual({ value: null });
  }
  for (const kind of ['id', 'text', 'time'] as const) expect(read(kind, '')).toEqual({ value: null });
});

it.each<[ColumnKind, unknown, unknown]>([
  ['id', new Types.ObjectId('64a000000000000000000001'), '64a000000000000000000001'],
  ['id', '64A000000000000000000001', '64a000000000000000000001'],
  ['text', 'Dog walk', 'Dog walk'],
  ['text', 42, '42'],
  ['paise', 1.15, 115],
  ['paise', 499.99, 49999],
  ['paise', '8', 800],
  ['paise', 0, 0],
  ['number', 7.25, 7.25],
  ['whole', 3, 3],
  ['time', new Date('2026-12-01T10:00:00Z'), '2026-12-01T10:00:00.000Z'],
  ['time', '2026-12-01T15:30:00+05:30', '2026-12-01T10:00:00.000Z'],
  ['flag', false, false],
  ['list', ['a', 5, ''], ['a', '5', '']],
  ['json', { pct: 5 }, { pct: 5 }],
])('reads %s from %p', (kind, value, expected) => {
  expect(read(kind, value)).toEqual({ value: expected });
});

it.each<[ColumnKind, unknown, string]>([
  ['id', 'guest', 'Expected a record id'],
  ['text', { first: 'A' }, 'Expected text'],
  ['paise', 'free', 'Expected a number'],
  ['paise', 1e15, 'Amount is too large'],
  ['number', true, 'Expected a number'],
  ['number', '', 'Expected a number'],
  ['whole', 1.5, 'Expected a whole number'],
  ['whole', 'x', 'Expected a number'],
  ['time', 'yesterday', 'Expected a date'],
  ['time', 1_700_000_000_000, 'Expected a date'],
  ['flag', 'yes', 'Expected yes or no'],
  ['list', 'one', 'Expected a list'],
])('says what is wrong with %s %p, and does not guess', (kind, value, problem) => {
  expect(read(kind, value)).toEqual({ value: null, problem });
});

it('keeps an amount with less than a paisa, rounded, and says so', () => {
  expect(read('paise', 10.128)).toEqual({ value: 1013, problem: 'Had less than a paisa, rounded' });
  expect(read('paise', 0.1 + 0.2)).toEqual({ value: 30 });
});

it('takes out the one character PostgreSQL cannot store, and says so', () => {
  expect(read('text', 'a\u0000b')).toEqual({ value: 'ab', problem: 'Had a character PostgreSQL cannot store' });
});
