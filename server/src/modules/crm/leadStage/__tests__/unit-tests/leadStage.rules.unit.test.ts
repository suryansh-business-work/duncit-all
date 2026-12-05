import { HOST_LEAD_STATUSES, VENUE_LEAD_STATUSES } from '@modules/crm/crm/crm.constants';
import { defaultStages } from '../../leadStage.defaults';
import { cleanStage, probabilityFor, stageKey, STAGE_LIMITS, validateStages, type StageDraft } from '../../leadStage.rules';

/**
 * The stage rules every save, MCP call and client form applies: a pipeline is
 * 2 to 20 stages, names are unique, open stages come first, exactly one is Won,
 * and each field stays within its limit.
 */

const open = (name: string, over: Partial<StageDraft> = {}): StageDraft => ({ name, tone: 'PRIMARY', phase: 'SALES', outcome: 'OPEN', probability: 40, target_days: 7, ...over });
const won: StageDraft = { name: 'Won', tone: 'SUCCESS', phase: 'SALES', outcome: 'WON' };
const lost: StageDraft = { name: 'Lost', tone: 'ERROR', phase: 'SALES', outcome: 'LOST' };
const codes = (stages: StageDraft[]) => validateStages(stages).map((issue) => [issue.code, issue.index]);

describe('stageKey', () => {
  it('treats case and spacing as the same name', () => {
    expect(stageKey('  Follow   UP ')).toBe('follow up');
    expect(stageKey('Follow up')).toBe(stageKey('follow  up'));
  });
});

describe('validateStages', () => {
  it('accepts open stages, then one Won, then Lost stages', () => {
    expect(validateStages([open('New'), open('Talking'), won, lost])).toEqual([]);
  });

  it('accepts exactly the smallest and the largest list', () => {
    expect(validateStages([open('New'), won])).toEqual([]);
    const most = Array.from({ length: STAGE_LIMITS.maxStages - 1 }, (_, i) => open(`Stage ${i}`));
    expect(validateStages([...most, won])).toEqual([]);
  });

  it('refuses a list shorter or longer than allowed', () => {
    expect(codes([open('New')])).toContainEqual(['TOO_FEW', null]);
    const many = Array.from({ length: STAGE_LIMITS.maxStages }, (_, i) => open(`Stage ${i}`));
    expect(codes([...many, won])).toEqual([['TOO_MANY', null]]);
  });

  it('needs an open stage and exactly one Won stage', () => {
    expect(codes([won, lost])).toEqual([['NO_OPEN', null]]);
    expect(codes([open('New'), lost])).toEqual([['WON_COUNT', null]]);
    expect(codes([open('New'), won, { ...won, name: 'Signed' }])).toEqual([['WON_COUNT', null]]);
  });

  it('refuses a Won or Lost stage before an open one', () => {
    expect(codes([open('New'), won, open('Late')])).toEqual([['CLOSED_BEFORE_OPEN', null]]);
    expect(codes([open('New'), lost, open('Late'), won])).toEqual([['CLOSED_BEFORE_OPEN', null]]);
  });

  it('names the stage that repeats a name, whatever its case or spacing', () => {
    const issues = validateStages([open('Follow up'), open(' follow  UP '), won]);
    expect(issues).toEqual([{ code: 'NAME_DUPLICATE', index: 1, message: 'Stage 2: "follow  UP" is already stage 1.' }]);
  });

  it('refuses a blank name once, without calling it a duplicate', () => {
    expect(codes([open('  '), open(''), won])).toEqual([
      ['NAME_REQUIRED', 0],
      ['NAME_REQUIRED', 1],
    ]);
  });

  it('holds every text field to its limit', () => {
    expect(validateStages([open('n'.repeat(STAGE_LIMITS.name), { description: 'd'.repeat(STAGE_LIMITS.description), exit_criteria: 'e'.repeat(STAGE_LIMITS.exitCriteria) }), won])).toEqual([]);
    expect(codes([open('n'.repeat(STAGE_LIMITS.name + 1)), won])).toEqual([['NAME_TOO_LONG', 0]]);
    expect(codes([open('New', { description: 'd'.repeat(STAGE_LIMITS.description + 1) }), won])).toEqual([['DESCRIPTION_TOO_LONG', 0]]);
    expect(codes([open('New', { exit_criteria: 'e'.repeat(STAGE_LIMITS.exitCriteria + 1) }), won])).toEqual([['EXIT_CRITERIA_TOO_LONG', 0]]);
  });

  it('refuses a colour, half or outcome it does not know', () => {
    expect(codes([open('New', { tone: 'PINK' }), won])).toEqual([['BAD_TONE', 0]]);
    expect(codes([open('New', { phase: 'SUPPORT' }), won])).toEqual([['BAD_PHASE', 0]]);
    expect(codes([open('New'), open('Odd', { outcome: 'PAUSED' }), won])).toEqual([['BAD_OUTCOME', 1]]);
  });

  it('holds an open stage’s win chance to a whole 0..100, and ignores it on closed stages', () => {
    expect(validateStages([open('A', { probability: 0 }), open('B', { probability: 100 }), open('C', { probability: null }), won])).toEqual([]);
    expect(codes([open('New', { probability: 101 }), won])).toEqual([['BAD_PROBABILITY', 0]]);
    expect(codes([open('New', { probability: 12.5 }), won])).toEqual([['BAD_PROBABILITY', 0]]);
    expect(validateStages([open('New'), { ...won, probability: 999 }])).toEqual([]);
  });

  it('holds days in stage to a whole 1..most allowed, or none', () => {
    expect(validateStages([open('A', { target_days: 1 }), open('B', { target_days: STAGE_LIMITS.maxTargetDays }), open('C', { target_days: null }), won])).toEqual([]);
    expect(codes([open('New', { target_days: 0 }), won])).toEqual([['BAD_TARGET_DAYS', 0]]);
    expect(codes([open('New', { target_days: STAGE_LIMITS.maxTargetDays + 1 }), won])).toEqual([['BAD_TARGET_DAYS', 0]]);
  });

  it('says which stage a field problem is on, counting from 1', () => {
    expect(validateStages([open('New'), open('', { tone: 'PRIMARY' }), won])[0].message).toBe('Stage 2: a name is required.');
  });
});

describe('probabilityFor', () => {
  it('is 100 for Won, 0 for Lost, and the stage’s own chance (0 when none) for an open stage', () => {
    expect(probabilityFor('WON', 10)).toBe(100);
    expect(probabilityFor('LOST', 90)).toBe(0);
    expect(probabilityFor('OPEN', 35)).toBe(35);
    expect(probabilityFor('OPEN', null)).toBe(0);
    expect(probabilityFor('OPEN', undefined)).toBe(0);
  });
});

describe('cleanStage', () => {
  it('trims the text and collapses spaces in the name of an open stage', () => {
    expect(cleanStage({ ...open('  Site   visit '), id: 'a1', description: ' Visit booked ', exit_criteria: ' Visited ' })).toEqual({
      id: 'a1',
      name: 'Site visit',
      description: 'Visit booked',
      exit_criteria: 'Visited',
      tone: 'PRIMARY',
      phase: 'SALES',
      outcome: 'OPEN',
      probability: 40,
      target_days: 7,
    });
  });

  it('puts a closed stage on the Sales half with no days limit and its fixed chance', () => {
    expect(cleanStage({ ...lost, phase: 'MARKETING', target_days: 5, probability: 30 })).toMatchObject({ id: null, phase: 'SALES', target_days: null, probability: 0, description: '', exit_criteria: '' });
  });

  it('keeps an open stage without days as no limit', () => {
    expect(cleanStage(open('New', { target_days: undefined, phase: 'MARKETING' }))).toMatchObject({ target_days: null, phase: 'MARKETING' });
  });
});

describe('defaultStages', () => {
  it('starts every lead type with exactly the statuses its leads already carry, in order', () => {
    expect(defaultStages('VENUE_LEAD').map((s) => s.name)).toEqual(VENUE_LEAD_STATUSES);
    for (const type of ['HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD'] as const) {
      expect(defaultStages(type).map((s) => s.name)).toEqual(HOST_LEAD_STATUSES);
    }
  });

  it('is a valid pipeline for every type, ending in Won then Lost', () => {
    for (const type of ['VENUE_LEAD', 'HOST_LEAD'] as const) {
      const stages = defaultStages(type);
      expect(validateStages(stages)).toEqual([]);
      expect(stages.slice(-2).map((s) => s.outcome)).toEqual(['WON', 'LOST']);
    }
  });

  it('hands out copies, so editing one never changes the next', () => {
    const first = defaultStages('HOST_LEAD');
    first[0].name = 'Changed';
    expect(defaultStages('HOST_LEAD')[0].name).toBe('New');
  });
});
