/** What of a MongoDB filter can be said in SQL. That it means the same is proven against both databases, in the list test. */
import { Schema } from 'mongoose';
import { escapedSearchRegex } from '@utils/table-query';
import { Where } from '../../financeDb.where';

const ID = '6b33d1e25422fedcff4d5d93';
const schema = new Schema({ payment_id: String, sources: [String], note: String, lines: [{ brand: String, parts: [{ name: String }] }] });
const where = () => new Where({ payment_id: ['id', 'payment_id'], reported_by: ['list', 'sources'] }, schema);

it('takes an id for an id also where MongoDB keeps it as text', () => {
  const one = where();
  expect([one.say({ payment_id: ID.toUpperCase() }), one.values]).toEqual(['t."payment_id" = $1::text', [ID]]);
  expect(where().say({ payment_id: 'PAY-1' })).toBeNull();
  expect(where().say({ payment_id: 7 })).toBeNull();
});

it('compares a text of the original only with texts', () => {
  const one = where();
  expect(one.say({ note: { $gte: 'b' } })).toBe(`(json_typeof(s.doc #> '{note}') = 'string' AND (s.doc #>> '{note}') COLLATE "C" >= $1::text)`);
  expect(one.values).toEqual(['b']);
  expect(where().say({ note: { $gte: 5 } })).toBeNull();
});

it('looks for no words in a list of words', () => {
  expect(where().say({ sources: /web/i })).toBeNull();
  expect(where().order({ sources: 1 })).toBeNull();
});

it('looks for words in the entries of a list, but not in a list inside them, and never orders by them', () => {
  const one = where();
  expect(one.say({ 'lines.brand': /web/i })).toMatch(/^EXISTS \(SELECT FROM json_array_elements/);
  expect(one.values).toEqual(['web']);
  expect(where().say({ 'lines.parts.name': 'a' })).toBeNull();
  expect(where().order({ 'lines.brand': 1 })).toBeNull();
});

it('takes a search as words, also with signs a pattern would read, and refuses every other pattern', () => {
  const one = where();
  expect(one.say({ note: escapedSearchRegex('a.b (c)/d') })).toContain('strpos');
  expect(one.values).toEqual(['a.b (c)/d']);
  expect([/^web/i, /web/, /a|b/i].map((pattern) => where().say({ note: pattern }))).toEqual([null, null, null]);
});

it('finds no words in an id, and nothing about a field nobody described', () => {
  expect(where().say({ payment_id: /web/i })).toBe('false');
  expect(where().say({ unknown: 'a' })).toBeNull();
});

it('says everything when nothing is asked', () => {
  expect([where().say({}), where().order({ _id: -1 })]).toEqual(['true', `(s.doc #>> '{_id,$oid}') DESC NULLS LAST`]);
});

it('does not take a mistake of the program for a question it cannot answer', () => {
  const broken = { path: () => { throw new Error('broken'); } };
  expect(() => new Where({}, broken as never).say({ note: 'a' })).toThrow('broken');
});
