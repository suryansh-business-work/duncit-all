import { describe, expect, it } from 'vitest';
import { GraphQLError } from 'graphql';
import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { crmBlankStage } from '@duncit/utils';
import { readStageFailure } from '@/forms/lead-stages';
import { draftsFromSaved, draftsFromSuggestion, reassignRows } from '@/forms/lead-stages/lead-stages.convert';
import { englishT } from '../helpers/englishT';
import { savedStages } from './fixtures';

const refused = (message: string, extensions: Record<string, unknown>) =>
  new CombinedGraphQLErrors({ errors: [new GraphQLError(message, { extensions })] });

describe('readStageFailure', () => {
  it('puts field issues on their stage and everything else above the list, with the limits in the copy', () => {
    const t = englishT();
    const failure = readStageFailure(
      refused('Invalid stages', {
        reason: 'INVALID_STAGES',
        issues: [
          { code: 'NAME_TOO_LONG', index: 2, message: 'too long' },
          { code: 'BAD_TARGET_DAYS', index: 0, message: 'bad days' },
          { code: 'NAME_REQUIRED', message: 'no index, so not on a field' },
          { code: 'TOO_FEW', index: null, message: 'too few' },
          { code: 'BRAND_NEW_RULE', index: 1, message: 'Stage 2 breaks a new rule.' },
          { code: 42, message: 'not an issue' },
          'not an issue either',
        ],
      }),
      t,
    );
    expect(failure.fieldIssues).toEqual([
      { index: 2, field: 'name', message: 'Use 40 characters or fewer.' },
      { index: 0, field: 'target_days', message: 'Enter a whole number of days from 1 to 365, or leave it blank.' },
    ]);
    expect(failure.messages).toEqual(['Give the stage a name.', 'A pipeline needs at least 2 stages.', 'Stage 2 breaks a new rule.']);
  });

  it('names the reason when there are no issues, and falls back to the server’s message', () => {
    const t = englishT();
    expect(readStageFailure(refused('x', { reason: 'TOO_MANY_LEADS' }), t).messages).toEqual([
      'This save would move too many leads at once. Move some leads from the lead lists first.',
    ]);
    expect(readStageFailure(refused('Stage UNKNOWN_ID is not in this pipeline.', { reason: 'UNKNOWN_STAGE_ID' }), t)).toEqual({
      fieldIssues: [],
      messages: ['Stage UNKNOWN_ID is not in this pipeline.'],
    });
    expect(readStageFailure(refused('Not allowed.', { issues: 'not a list' }), t).messages).toEqual(['Not allowed.']);
  });

  it('reads a failure that never reached the server', () => {
    expect(readStageFailure(new Error('Failed to fetch'), englishT())).toEqual({
      fieldIssues: [],
      messages: ['Unable to connect to server. Please check your internet connection and try again.'],
    });
  });
});

describe('lead-stages conversions', () => {
  it('turns the saved pipeline into editor rows without lead counts, blanking win chance on closed stages', () => {
    const rows = draftsFromSaved(savedStages());
    expect(rows[0]).toEqual({ id: 's-new', name: 'New', description: '', exit_criteria: '', tone: 'PRIMARY', phase: 'MARKETING', outcome: 'OPEN', probability: 10, target_days: 3 });
    expect(rows[3]).toMatchObject({ outcome: 'WON', probability: null, target_days: null });
    expect(rows[3]).not.toHaveProperty('lead_count');
  });

  it('keeps a suggested stage’s id, starts a new one without, and drops win chance on closed stages', () => {
    const [kept, created] = draftsFromSuggestion([
      { id: 's-new', name: 'New', description: '', exit_criteria: '', tone: 'INFO', phase: 'MARKETING', outcome: 'OPEN', probability: 15, target_days: 2 },
      { name: 'Lost', description: '', exit_criteria: '', tone: 'ERROR', phase: 'SALES', outcome: 'LOST', probability: 20 },
    ]);
    expect(kept).toMatchObject({ id: 's-new', probability: 15, target_days: 2 });
    expect(created).toMatchObject({ id: null, outcome: 'LOST', probability: null, target_days: null });
  });

  it('asks once per removed stage with leads, keeping a pick only while that stage still exists', () => {
    const needing = [
      { id: 's-proposal', name: 'Proposal', lead_count: 4 },
      { id: 's-lost', name: 'Not interested', lead_count: 1 },
      { id: 's-old', name: 'Old', lead_count: 2 },
    ];
    const values = {
      stages: [{ ...crmBlankStage(), name: ' Contacted ' }, { ...crmBlankStage('WON'), name: 'Won' }],
      reassign: [
        { from: 'Proposal', to: 'Contacted' },
        { from: 'Not interested', to: 'Gone' },
      ],
    };
    expect(reassignRows(needing, values)).toEqual([
      { from: 'Proposal', to: 'Contacted' },
      { from: 'Not interested', to: '' },
      { from: 'Old', to: '' },
    ]);
  });
});
