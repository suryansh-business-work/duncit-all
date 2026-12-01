import { asText, isEmpty, isEmptyResult, readPath, referencesIn, renderString, renderText, renderValue, ruleHolds, ruleRows, rulesHold } from '../../graph/values';

jest.mock('@utils/app-time', () => ({ appDateTime: (date: Date) => `at ${date.toISOString()}` }));

const vars = { input: { city: 'Lucknow', n: 3 }, steps: { find: { items: [{ name: 'A', score: 10 }, { name: 'B', score: 5 }], none: [] } }, vars: {}, item: 'x' };

describe('references', () => {
  it('reads a path through lists, and nothing that is not its own', () => {
    expect(readPath(vars, 'steps.find.items.1.name')).toBe('B');
    expect(readPath(vars, 'steps.find.gone.name')).toBeUndefined();
    expect(readPath(vars, 'input.constructor')).toBeUndefined();
    expect(readPath('text', 'length')).toBeUndefined();
  });

  it('keeps the type of a lone reference and makes text of one in a sentence', () => {
    expect(renderText('{{ steps.find.items }}', vars)).toBe(vars.steps.find.items);
    expect(renderText('{{input.n}}', vars)).toBe(3);
    expect(renderText('In {{input.city}}: {{steps.find.items.0}}, {{input.gone}}', vars)).toBe('In Lucknow: {"name":"A","score":10}, ');
    expect(renderValue({ a: ['{{input.n}}', 1], b: null }, vars)).toEqual({ a: [3, 1], b: null });
    expect(renderString(undefined, vars)).toBe('');
  });

  it('applies pipes in order, and leaves a value alone at one it does not know', () => {
    expect(renderText('{{steps.find.items | count}}', vars)).toBe(2);
    expect(renderText('{{input | count}}', vars)).toBe(2);
    expect(renderText('{{input.city | count}}', vars)).toBe(7);
    expect(renderText('{{steps.find.items | first | json}}', vars)).toBe('{"name":"A","score":10}');
    expect(renderText('{{steps.find.items | last}}', vars)).toEqual({ name: 'B', score: 5 });
    expect(renderText('{{input.gone | default: Delhi | upper}}', vars)).toBe('DELHI');
    expect(renderText('{{input.city | default: Delhi | lower | trim}}', vars)).toBe('lucknow');
    expect(renderText('{{input.gone | join}}', vars)).toBe('');
    expect(renderText('{{input.city | join: -}}', vars)).toBe('Lucknow');
    expect(renderText('{{input.n | sum}}', vars)).toBe(3);
    expect(renderText('{{input.city | shout}}', vars)).toBe('Lucknow');
    expect(renderText('{{input.gone | first}}', vars)).toBeUndefined();
    expect(renderText('{{input.gone | json}}', vars)).toBe('null');
    expect(renderText('{{input.city | date}}', vars)).toBe('Lucknow');
    expect(renderText('{{vars | date}}', { vars: '2026-12-01T00:00:00Z' })).toBe('at 2026-12-01T00:00:00.000Z');
  });

  it('lists what a value refers to', () => {
    expect(referencesIn({ a: '{{input.city | upper}} and {{steps.find}}', b: ['{{item}}'], c: 4 })).toEqual(['input.city', 'steps.find', 'item']);
  });
});

describe('emptiness', () => {
  it('knows nothing from something', () => {
    for (const empty of [null, undefined, '', '  ', [], {}]) expect(isEmpty(empty)).toBe(true);
    for (const full of [0, false, 'a', [0], { a: 1 }]) expect(isEmpty(full)).toBe(false);
  });

  it('counts a table page with no rows as no result', () => {
    expect(isEmptyResult({ rows: [], total: 0, page: 1 })).toBe(true);
    expect(isEmptyResult({ rows: [1], total: 1 })).toBe(false);
    expect(asText(false)).toBe('false');
    expect(asText(null)).toBe('');
  });
});

describe('rules', () => {
  const holds = (left: string, operator: string, right = '') => ruleHolds({ left, operator, right }, vars);

  it('compares numbers as numbers and dates as moments', () => {
    expect(holds('{{input.n}}', 'gt', '2')).toBe(true);
    expect(holds('10', 'gt', '9')).toBe(true);
    expect(holds('3', 'gte', '3')).toBe(true);
    expect(holds('3', 'lt', '3')).toBe(false);
    expect(holds('2026-01-01', 'lte', '2026-02-01')).toBe(true);
    expect(holds('', 'lt', '1')).toBe(false);
  });

  it('compares text without its case, and knows empty, true and false', () => {
    expect(holds('{{input.city}}', 'equals', 'lucknow')).toBe(true);
    expect(holds('{{input.city}}', 'not_equals', 'delhi')).toBe(true);
    expect(holds('{{input.city}}', 'contains', 'know')).toBe(true);
    expect(holds('{{input.city}}', 'not_contains', 'x')).toBe(true);
    expect(holds('{{input.city}}', 'starts_with', 'luck')).toBe(true);
    expect(holds('{{input.city}}', 'matches', '^luck')).toBe(true);
    expect(holds('{{steps.find.none}}', 'is_empty')).toBe(true);
    expect(holds('{{steps.find.items}}', 'not_empty')).toBe(true);
    expect(holds('TRUE', 'is_true')).toBe(true);
    expect(holds('{{input.gone}}', 'is_true')).toBe(false);
    expect(holds('false', 'is_false')).toBe(true);
    expect(holds('x', 'unknown')).toBe(false);
  });

  it('holds when all, or any, of its rows do', () => {
    const rows = ruleRows([{ left: '1', operator: 'equals', right: '1' }, { left: '1', operator: 'equals', right: '2' }, null]);
    expect(rows).toHaveLength(2);
    expect(rulesHold(rows, 'all', vars)).toBe(false);
    expect(rulesHold(rows, 'any', vars)).toBe(true);
    expect(ruleRows('nope')).toEqual([]);
  });
});
