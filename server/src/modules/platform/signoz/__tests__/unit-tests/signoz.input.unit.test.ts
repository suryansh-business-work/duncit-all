import { GraphQLError } from 'graphql';
import { parseFilter, parseLogsInput } from '../../signoz.input';
import { SIGNOZ_LIMITS } from '../../signoz.limits';

const NOW = Date.parse('2026-12-02T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

/** The refusal a call throws, with its field-level messages. */
function refusal(run: () => unknown): { message: string; code: unknown; fields: Record<string, string> } {
  try {
    run();
  } catch (err) {
    expect(err).toBeInstanceOf(GraphQLError);
    const e = err as GraphQLError;
    return { message: e.message, code: e.extensions.code, fields: e.extensions.fields as Record<string, string> };
  }
  throw new Error('expected a refusal');
}

describe('parseFilter', () => {
  it('covers the last day when no range is given', () => {
    expect(parseFilter(undefined, NOW)).toEqual({
      fromMs: NOW - DAY,
      toMs: NOW,
      surface: undefined,
      level: undefined,
      environment: undefined,
      search: undefined,
      page: undefined,
      component: undefined,
      userId: undefined,
    });
  });

  it('counts a missing from back one day from the given to', () => {
    const to = '2026-12-01T00:00:00Z';
    expect(parseFilter({ to }, NOW)).toMatchObject({ fromMs: Date.parse(to) - DAY, toMs: Date.parse(to) });
  });

  it('maps every filter, trimming text and the environment to its attribute value', () => {
    const filter = parseFilter(
      {
        surface: ' crm ',
        level: 'ERROR',
        environment: 'STAGING',
        search: ' timeout ',
        page: 'Leads',
        component: 'Table',
        user_id: 'u1',
        from: '2026-12-02T10:00:00+05:30',
        to: '2026-12-02T11:00:00Z',
      },
      NOW,
    );
    expect(filter).toEqual({
      fromMs: Date.parse('2026-12-02T04:30:00Z'),
      toMs: Date.parse('2026-12-02T11:00:00Z'),
      surface: 'crm',
      level: 'ERROR',
      environment: 'staging',
      search: 'timeout',
      page: 'Leads',
      component: 'Table',
      userId: 'u1',
    });
  });

  it.each([
    ['PRODUCTION', 'production'],
    ['LOCALHOST', 'localhost'],
  ] as const)('maps %s to %s', (environment, value) => {
    expect(parseFilter({ environment }, NOW).environment).toBe(value);
  });

  it('treats a blank text filter as no filter', () => {
    expect(parseFilter({ surface: '   ', search: '', page: null }, NOW)).toMatchObject({ surface: undefined, search: undefined, page: undefined });
  });

  it('refuses a date that is not ISO 8601, naming the field', () => {
    const r = refusal(() => parseFilter({ from: 'yesterday' }, NOW));
    expect(r.code).toBe('BAD_USER_INPUT');
    expect(r.fields).toEqual({ from: 'from must be an ISO 8601 date-time' });
  });

  it('refuses an end in the future but allows a clock a few minutes ahead', () => {
    expect(refusal(() => parseFilter({ to: new Date(NOW + 60 * 60 * 1000).toISOString() }, NOW)).fields).toEqual({ to: 'to is in the future' });
    expect(parseFilter({ to: new Date(NOW + 5 * 60 * 1000).toISOString() }, NOW).toMs).toBe(NOW + 5 * 60 * 1000);
  });

  it('refuses a range that ends before it starts', () => {
    const r = refusal(() => parseFilter({ from: '2026-12-02T10:00:00Z', to: '2026-12-02T10:00:00Z' }, NOW));
    expect(r.message).toBe('from must be before to');
  });

  it('allows exactly the longest range and refuses a longer one', () => {
    const to = new Date(NOW).toISOString();
    const longest = new Date(NOW - SIGNOZ_LIMITS.maxRangeDays * DAY).toISOString();
    expect(parseFilter({ from: longest, to }, NOW).fromMs).toBe(NOW - SIGNOZ_LIMITS.maxRangeDays * DAY);
    const tooLong = new Date(NOW - SIGNOZ_LIMITS.maxRangeDays * DAY - 1000).toISOString();
    expect(refusal(() => parseFilter({ from: tooLong, to }, NOW)).fields).toEqual({ from: 'The range can span at most 31 days' });
  });

  it('refuses text longer than its limit', () => {
    const r = refusal(() => parseFilter({ search: 'x'.repeat(SIGNOZ_LIMITS.textChars + 1) }, NOW));
    expect(r.fields).toEqual({ search: `At most ${SIGNOZ_LIMITS.textChars} characters` });
    expect(parseFilter({ search: 'x'.repeat(SIGNOZ_LIMITS.textChars) }, NOW).search).toHaveLength(SIGNOZ_LIMITS.textChars);
  });

  it('refuses a level it does not know', () => {
    expect(Object.keys(refusal(() => parseFilter({ level: 'INFO' as 'ERROR' }, NOW)).fields)).toEqual(['level']);
  });
});

describe('parseLogsInput', () => {
  it('defaults to the first page of 50', () => {
    const { limit, offset, filter } = parseLogsInput(null, NOW);
    expect({ limit, offset }).toEqual({ limit: SIGNOZ_LIMITS.defaultLimit, offset: 0 });
    expect(filter.toMs).toBe(NOW);
  });

  it('keeps a limit and offset inside the bounds', () => {
    expect(parseLogsInput({ limit: 200, offset: 10_000, surface: 'mWeb' }, NOW)).toMatchObject({
      limit: 200,
      offset: 10_000,
      filter: { surface: 'mWeb' },
    });
  });

  it.each([
    [{ limit: 0 }, 'limit'],
    [{ limit: 201 }, 'limit'],
    [{ limit: 2.5 }, 'limit'],
    [{ offset: -1 }, 'offset'],
    [{ offset: 10_001 }, 'offset'],
  ])('refuses %p', (input, field) => {
    expect(Object.keys(refusal(() => parseLogsInput(input, NOW)).fields)).toEqual([field]);
  });

  it('applies the same range checks as the summary', () => {
    expect(refusal(() => parseLogsInput({ from: '2026-12-02T11:00:00Z', to: '2026-12-02T10:00:00Z' }, NOW)).fields).toEqual({
      from: 'from must be before to',
    });
  });
});
