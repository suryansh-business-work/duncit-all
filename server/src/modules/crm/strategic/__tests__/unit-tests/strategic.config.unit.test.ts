import {
  JOB_PHASES,
  LEAD_TYPE_OF,
  LOCATION_PRECISIONS,
  SCHEDULE_DAYS,
  STRATEGIC_LIMITS,
  STRATEGIC_READ,
  STRATEGIC_RW,
  STRATEGIC_TYPES,
  TYPE_OF_LEAD,
} from '../../strategic.constants';
import { checkedConfig, checkedScheduleDays, notFound } from '../../strategic.config';

/** What a research may be asked for: the one check the form, the MCP tools and a schedule share. */

const CATEGORY = '64b7f0c2a1e4c9d3f0a1b2c3';
const codeOf = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return { code: (error as { extensions?: { code?: string } }).extensions?.code, message: (error as Error).message };
  }
  return null;
};

describe('the shared vocabulary', () => {
  it('maps every strategic type to one lead kind and back', () => {
    for (const type of STRATEGIC_TYPES) expect(TYPE_OF_LEAD[LEAD_TYPE_OF[type]]).toBe(type);
    expect(Object.keys(TYPE_OF_LEAD)).toHaveLength(STRATEGIC_TYPES.length);
  });

  it('has no city-level precision, starts by locating and ends done', () => {
    expect(LOCATION_PRECISIONS).not.toContain('CITY');
    expect([JOB_PHASES[0], JOB_PHASES.at(-1)]).toEqual(['LOCATE', 'DONE']);
  });

  it('lets a city admin read but not write', () => {
    expect(STRATEGIC_READ).toEqual([...STRATEGIC_RW, 'CITY_ADMIN']);
    expect(STRATEGIC_RW).not.toContain('CITY_ADMIN');
  });
});

describe('checkedConfig', () => {
  it('fills in a 5 km search of everything when only the targets are given', () => {
    expect(checkedConfig({ targets: ['VENUE'] })).toEqual({
      radius_km: 5,
      targets: ['VENUE'],
      category_ids: [],
      keywords: '',
      require_contact: false,
      require_events: false,
      include_crm: true,
      include_new: true,
      include_onboarded: true,
    });
  });

  it('puts the targets in one order and drops repeats', () => {
    expect(checkedConfig({ targets: ['COMMUNITY', 'HOST', 'COMMUNITY'] }).targets).toEqual(['HOST', 'COMMUNITY']);
  });

  it('keeps every filter it was given, with the keywords trimmed', () => {
    const asked = {
      radius_km: 0.5,
      targets: ['HOST'],
      category_ids: [CATEGORY],
      min_quality_score: 0,
      min_compatibility_score: 100,
      min_capacity: 10,
      max_capacity: 10,
      max_price: 0,
      include_new: false,
    };
    expect(checkedConfig({ ...asked, keywords: '  pottery ' })).toMatchObject({ ...asked, keywords: 'pottery' });
  });

  it.each([
    ['a radius under 0.5 km', { radius_km: STRATEGIC_LIMITS.radiusKm.min - 0.1 }, 'radius_km'],
    ['a radius over 50 km', { radius_km: STRATEGIC_LIMITS.radiusKm.max + 1 }, 'radius_km'],
    ['no target', { targets: [] }, 'pick at least one of hosts, venues or communities'],
    ['an unknown target', { targets: ['SELLER'] }, 'targets.0'],
    ['a category that is not an id', { category_ids: ['pottery'] }, 'must be a Duncit id'],
    ['a score over 100', { min_quality_score: 101 }, 'min_quality_score'],
    ['half a person', { min_capacity: 1.5 }, 'min_capacity'],
    ['a negative price', { max_price: -1 }, 'max_price'],
    ['nothing to show', { include_crm: false, include_new: false, include_onboarded: false }, 'pick at least one of CRM leads'],
    ['a largest capacity under the smallest', { min_capacity: 50, max_capacity: 20 }, 'the largest capacity cannot be smaller'],
    ['a field the form does not have', { only_entity_id: 'x' }, 'only_entity_id'],
  ])('refuses %s as bad input, naming the problem', (_case, change, message) => {
    const refused = codeOf(() => checkedConfig({ targets: ['HOST'], ...change }));
    expect(refused?.code).toBe('BAD_USER_INPUT');
    expect(refused?.message).toContain(message);
  });

  it('accepts one end of the capacity range alone', () => {
    expect(checkedConfig({ targets: ['VENUE'], max_capacity: 20 }).max_capacity).toBe(20);
    expect(checkedConfig({ targets: ['VENUE'], min_capacity: 20 }).min_capacity).toBe(20);
  });
});

describe('checkedScheduleDays', () => {
  it.each(SCHEDULE_DAYS.map((days) => [days]))('repeats every %i days', (days) => {
    expect(checkedScheduleDays(days)).toBe(days);
  });

  it('refuses any other gap and lists the ones there are', () => {
    expect(codeOf(() => checkedScheduleDays(1))).toEqual({ code: 'BAD_USER_INPUT', message: 'Research can repeat every 7, 14, 30, 90 days.' });
  });
});

it('notFound names what is missing', () => {
  expect(notFound('CRM lead')).toMatchObject({ message: 'CRM lead not found', extensions: { code: 'NOT_FOUND' } });
});
