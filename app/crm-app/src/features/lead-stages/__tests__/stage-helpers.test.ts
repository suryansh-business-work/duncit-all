import { crmBlankStage } from '@duncit/utils';

import { fallbackT } from '@/i18n/fallback';
import { ApiError } from '@/utils/errors';
import { reassignPlan, suggestionToDrafts } from '../stageDrafts';
import { stageSaveProblems } from '../stageErrors';

/** Lead Stages' pure pieces: a refused save in words, what a save must say about removed stages, AI rows. */

const refusal = (extensions: Record<string, unknown>) =>
  new ApiError('Server said no', 400, { code: 'BAD_USER_INPUT', ...extensions });

describe('stageSaveProblems', () => {
  it('words each issue by its code with the limit it names, and the stage it is about', () => {
    const problems = stageSaveProblems(
      refusal({
        reason: 'INVALID_STAGES',
        issues: [
          { code: 'NAME_TOO_LONG', index: 1, message: 'name too long' },
          { code: 'TOO_FEW', message: 'too few' },
          { code: 'BAD_TARGET_DAYS', index: 0, message: 'days' },
        ],
      }),
      fallbackT,
    );
    expect(problems).toEqual([
      { stage: 2, message: 'Use 40 characters or fewer.' },
      { stage: null, message: 'A pipeline needs at least 2 stages.' },
      { stage: 1, message: 'Enter a whole number of days from 1 to 365, or leave it blank.' },
    ]);
  });

  it('shows an issue code the app has no words for as the server worded it, and skips empty ones', () => {
    const problems = stageSaveProblems(
      refusal({
        reason: 'INVALID_STAGES',
        issues: [
          { code: 'NEW_RULE', index: 2, message: 'Stage 3 breaks a new rule' },
          null,
          { code: 7 },
        ],
      }),
      fallbackT,
    );
    expect(problems).toEqual([{ stage: 3, message: 'Stage 3 breaks a new rule' }]);
  });

  it('words a known reason without issues (removed stages with leads, too many leads)', () => {
    expect(stageSaveProblems(refusal({ reason: 'STAGE_HAS_LEADS' }), fallbackT)).toEqual([
      { stage: null, message: 'Some removed stages still have leads. Pick where they go.' },
    ]);
    expect(stageSaveProblems(refusal({ reason: 'TOO_MANY_LEADS' }), fallbackT)[0]?.message).toBe(
      'This save would move too many leads at once. Move some leads from the lead lists first.',
    );
  });

  it('falls back to the server’s message for an unknown reason, and to the generic one without any', () => {
    expect(stageSaveProblems(refusal({ reason: 'UNKNOWN_STAGE_ID' }), fallbackT)).toEqual([
      { stage: null, message: 'Server said no' },
    ]);
    expect(stageSaveProblems('offline', fallbackT)).toEqual([
      { stage: null, message: 'The stages could not be saved.' },
    ]);
  });
});

const saved = [
  { id: 'a', name: 'New', lead_count: 4 },
  { id: 'b', name: 'Visit', lead_count: 2 },
  { id: 'c', name: 'Dormant', lead_count: 0 },
].map((s) => ({
  ...crmBlankStage(),
  ...s,
  description: '',
  exit_criteria: '',
  probability: 10,
}));
const draft = (ids: (string | null)[], names: string[]) =>
  ids.map((id, i) => ({ ...crmBlankStage(), id, name: names[i] ?? '' }));

describe('reassignPlan', () => {
  it('needs nothing when every stage that holds leads is kept', () => {
    const plan = reassignPlan(saved, { stages: draft(['a', 'b'], ['New', 'Visit']), reassign: [] });
    expect(plan).toEqual({ needed: [], covered: true, reassign: [] });
  });

  it('lists a removed stage with leads, not one without, and is not covered until it has a move', () => {
    const plan = reassignPlan(saved, { stages: draft(['a'], ['New']), reassign: [] });
    expect(plan.needed.map((s) => s.name)).toEqual(['Visit']);
    expect(plan.covered).toBe(false);
  });

  it('is covered by a move for the removed stage, and drops moves for stages no longer removed', () => {
    const plan = reassignPlan(saved, {
      stages: draft(['a'], ['New']),
      reassign: [
        { from: 'Visit', to: 'New' },
        { from: 'Old', to: 'New' },
      ],
    });
    expect(plan.covered).toBe(true);
    expect(plan.reassign).toEqual([{ from: 'Visit', to: 'New' }]);
  });

  it('keeps the leads of a stage re-added under the same name', () => {
    const plan = reassignPlan(saved, {
      stages: draft(['a', null], ['New', ' visit ']),
      reassign: [],
    });
    expect(plan.needed).toEqual([]);
  });
});

describe('suggestionToDrafts', () => {
  it('keeps the id of a stage the AI kept, null for a new one, and no win chance on a closed stage', () => {
    const stage = (id: string | null, outcome: 'OPEN' | 'WON', probability: number) => ({
      id,
      name: outcome === 'OPEN' ? 'Demo' : 'Won',
      description: 'd',
      exit_criteria: 'e',
      tone: 'INFO' as const,
      phase: 'SALES' as const,
      outcome,
      probability,
      target_days: outcome === 'OPEN' ? 5 : null,
    });
    expect(suggestionToDrafts([stage(null, 'OPEN', 40), stage('w', 'WON', 100)])).toEqual([
      { ...stage(null, 'OPEN', 40) },
      { ...stage('w', 'WON', 100), probability: null },
    ]);
  });
});
