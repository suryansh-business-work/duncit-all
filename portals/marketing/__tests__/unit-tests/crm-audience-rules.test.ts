import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { MAX_GROUPS, MAX_RULES, MAX_SEARCH, crmAudienceSchema, emptyCrmAudience, emptyGroup, emptyRule, problemText, ruleProblem, toDefinition, type CrmRuleValues } from '../../src/pages/crm-audience-page/crm-audience-form';
import { CRM_FIELDS, crmFieldMap, makeCrmField } from '../mocks';

/** What a filter still needs before it means something, and what the server is sent. */

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const fields = crmFieldMap([...CRM_FIELDS, makeCrmField({ key: 'follow_up', kind: 'FOLLOW_UP', ops: ['overdue', 'today', 'next_days', 'between', 'set', 'not_set'], options: [] })]);
const rule = (field: string, op: string, rest: Partial<CrmRuleValues> = {}): CrmRuleValues => ({ field, op, value: '', values: [], ...rest });
const problemOf = (one: CrmRuleValues) => ruleProblem(one, fields.get(one.field));

describe('ruleProblem', () => {
  it.each<[CrmRuleValues, string]>([
    [emptyRule(), 'field'],
    [rule('gone', 'in', { values: ['x'] }), 'field'],
    [rule('city', ''), 'op'],
    [rule('city', 'contains', { value: 'x' }), 'op'],
    [rule('city', 'in'), 'values'],
    [rule('city', 'not_in'), 'values'],
    [rule('area', 'contains', { value: '  ' }), 'text'],
    [rule('area', 'not_contains'), 'text'],
    [rule('quality_score', 'gte'), 'number'],
    [rule('quality_score', 'lte', { value: 'high' }), 'number'],
    [rule('quality_score', 'between', { values: ['1', ''] }), 'numbers'],
    [rule('quality_score', 'between', { values: ['9', '1'] }), 'numbers'],
    [rule('created_at', 'between', { values: ['2026-11-01'] }), 'dates'],
    [rule('created_at', 'between', { values: ['2026-11-02', '2026-11-01'] }), 'dates'],
    [rule('last_call', 'last_days'), 'days'],
    [rule('last_call', 'last_days', { value: '0' }), 'days'],
    [rule('last_call', 'not_last_days', { value: '1.5' }), 'days'],
    [rule('follow_up', 'next_days', { value: '3651' }), 'days'],
    [rule('near', 'near'), 'near'],
    [rule('near', 'near', { values: ['', '', '5'] }), 'near'],
    [rule('near', 'near', { values: ['Pune', '', ''] }), 'near'],
    [rule('near', 'near', { values: ['Pune', '', '0.4'] }), 'near'],
    [rule('near', 'near', { values: ['Pune', '', '50.5'] }), 'near'],
  ])('%j is not finished: %s', (one, problem) => {
    expect(problemOf(one)).toBe(problem);
  });

  it.each<[CrmRuleValues]>([
    [rule('has_email', 'is_true')],
    [rule('city', 'in', { values: ['Pune'] })],
    [rule('area', 'contains', { value: 'Baner' })],
    [rule('area', 'not_set')],
    [rule('quality_score', 'gte', { value: '0' })],
    [rule('quality_score', 'between', { values: ['5', '5'] })],
    [rule('created_at', 'between', { values: ['2026-11-01', '2026-11-01'] })],
    [rule('last_call', 'never')],
    [rule('last_call', 'last_days', { value: '3650' })],
    [rule('follow_up', 'next_days', { value: '1' })],
    [rule('follow_up', 'overdue')],
    [rule('near', 'near', { values: ['Pune', '', '0.5'] })],
    [rule('near', 'near', { values: ['Pune', 'Baner', '50'] })],
  ])('%j is', (one) => {
    expect(problemOf(one)).toBeNull();
  });

  it('says each problem in its own words', () => {
    const problems = ['field', 'op', 'values', 'text', 'number', 'numbers', 'dates', 'days', 'near'] as const;
    const said = problems.map((problem) => problemText(t, problem));
    expect(new Set(said).size).toBe(problems.length);
    expect(said[0]).toBe('Pick a filter');
    expect(said[8]).toBe('Pick a city and a distance from 0.5 to 50 km');
  });
});

describe('crmAudienceSchema', () => {
  const schema = crmAudienceSchema(t, fields);
  const issues = (values: unknown) => {
    const parsed = schema.safeParse(values);
    return parsed.success ? [] : parsed.error.issues.map((issue) => [issue.path.join('.'), issue.message]);
  };
  const group = (...rules: CrmRuleValues[]) => ({ match: 'ALL' as const, rules });

  it('accepts every lead of one type, which is what a new audience is', () => {
    expect(emptyCrmAudience()).toEqual({ lead_types: ['VENUE_LEAD'], search: '', match: 'ALL', groups: [] });
    expect(issues(emptyCrmAudience())).toEqual([]);
  });

  it('needs at least one lead type', () => {
    expect(issues({ ...emptyCrmAudience(), lead_types: [] })).toEqual([['lead_types', 'Pick at least one lead type']]);
  });

  it('takes a WhatsApp lead, and no type it does not know', () => {
    expect(issues({ ...emptyCrmAudience(), lead_types: ['WA_USER_LEAD'] })).toEqual([]);
    expect(issues({ ...emptyCrmAudience(), lead_types: ['GHOST_LEAD'] }).map(([path]) => path)).toEqual(['lead_types.0']);
  });

  it('limits the search to what the list can keep, the spaces around it aside', () => {
    const longest = 'x'.repeat(MAX_SEARCH);
    expect(issues({ ...emptyCrmAudience(), search: `  ${longest}  ` })).toEqual([]);
    expect(issues({ ...emptyCrmAudience(), search: `${longest}x` })).toEqual([['search', 'Keep the search under 200 characters']]);
  });

  it('names the filter that is not finished, and leaves the finished ones alone', () => {
    const values = { ...emptyCrmAudience(), groups: [group(rule('has_email', 'is_true')), group(rule('city', 'in', { values: ['Pune'] }), rule('area', 'contains'))] };
    expect(issues(values)).toEqual([['groups.1.rules.1.value', 'Type what to look for']]);
  });

  it('a new group is a filter waiting to be picked', () => {
    expect(issues({ ...emptyCrmAudience(), groups: [emptyGroup()] })).toEqual([['groups.0.rules.0.value', 'Pick a filter']]);
  });

  it('limits the filters in a group and the groups', () => {
    const fine = rule('has_email', 'is_true');
    const rules = (n: number) => Array.from({ length: n }, () => fine);
    expect(issues({ ...emptyCrmAudience(), groups: [group(...rules(MAX_RULES))] })).toEqual([]);
    expect(issues({ ...emptyCrmAudience(), groups: [group(...rules(MAX_RULES + 1))] })).toEqual([['groups.0.rules', 'Use at most 20 filters in a group']]);
    const groups = (n: number) => Array.from({ length: n }, () => group(fine));
    expect(issues({ ...emptyCrmAudience(), groups: groups(MAX_GROUPS) })).toEqual([]);
    expect(issues({ ...emptyCrmAudience(), groups: groups(MAX_GROUPS + 1) })).toEqual([['groups', 'Use at most 10 groups']]);
  });
});

describe('toDefinition', () => {
  it('is what the API takes: values trimmed, blanks as nothing, empty groups left out', () => {
    expect(
      toDefinition({
        lead_types: ['VENUE_LEAD', 'HOST_LEAD'],
        search: '  Baner cafe ',
        match: 'ANY',
        groups: [
          { match: 'ALL', rules: [] },
          { match: 'ANY', rules: [rule('area', 'contains', { value: ' Baner ' }), rule('city', 'in', { values: ['Pune'] })] },
        ],
      }),
    ).toEqual({
      lead_types: ['VENUE_LEAD', 'HOST_LEAD'],
      search: 'Baner cafe',
      match: 'ANY',
      groups: [
        {
          match: 'ANY',
          rules: [
            { field: 'area', op: 'contains', value: 'Baner', values: [] },
            { field: 'city', op: 'in', value: null, values: ['Pune'] },
          ],
        },
      ],
    });
  });
});
