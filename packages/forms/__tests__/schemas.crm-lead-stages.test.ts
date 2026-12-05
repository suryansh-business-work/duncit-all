/**
 * CRM › Leads › Settings › Lead Stages — the schema the CRM portal and the
 * Duncit CRM app share, holding the same rules the server's save applies.
 * Every assertion is on a KEY, never a sentence.
 */
import { describe, expect, it } from 'vitest';
import { CRM_STAGE_LIMITS, crmBlankStage, type CrmStageDraft } from '@duncit/utils';

import { crmLeadStagesDefaults, makeCrmLeadStagesSchema, makeCrmStageGoalSchema, toSaveCrmLeadStagesInput } from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = makeCrmLeadStagesSchema(t);

const open = (name: string, over: Partial<CrmStageDraft> = {}): CrmStageDraft => ({ ...crmBlankStage(), name, ...over });
const won = (over: Partial<CrmStageDraft> = {}): CrmStageDraft => ({ ...crmBlankStage('WON'), name: 'Won', ...over });
const lost = (name = 'Lost'): CrmStageDraft => ({ ...crmBlankStage('LOST'), name });

const issuesFor = (stages: CrmStageDraft[], reassign: { from: string; to: string }[] = []) => {
  const result = schema.safeParse({ stages, reassign });
  return result.success ? [] : result.error.issues.map((issue) => [issue.path.join('.'), issue.message]);
};

describe('makeCrmLeadStagesSchema', () => {
  it('accepts open stages, then one Won, then Lost stages, and trims the text', () => {
    const values = schema.parse({ stages: [open('  New  ', { description: ' Fresh ' }), won(), lost()], reassign: [] });
    expect(values.stages[0]).toMatchObject({ name: 'New', description: 'Fresh' });
  });

  it('starts from the saved list with no moves', () => {
    expect(crmLeadStagesDefaults([open('New'), won()])).toEqual({ stages: [open('New'), won()], reassign: [] });
  });

  it('needs between the fewest and the most stages allowed', () => {
    expect(issuesFor([won()])).toContainEqual(['stages', `crmFunnel.stages.validation.tooFew:{"min":${CRM_STAGE_LIMITS.minStages}}`]);
    const many = Array.from({ length: CRM_STAGE_LIMITS.maxStages }, (_, i) => open(`Stage ${i}`));
    expect(issuesFor([...many, won()])).toEqual([['stages', `crmFunnel.stages.validation.tooMany:{"max":${CRM_STAGE_LIMITS.maxStages}}`]]);
    expect(issuesFor([...many.slice(1), won()])).toEqual([]);
  });

  it('needs an open stage and exactly one Won stage', () => {
    expect(issuesFor([won(), lost()])).toEqual([['stages', 'crmFunnel.stages.validation.noOpen']]);
    expect(issuesFor([open('New'), lost()])).toEqual([['stages', 'crmFunnel.stages.validation.wonCount']]);
    expect(issuesFor([open('New'), won(), won({ name: 'Signed' })])).toEqual([['stages', 'crmFunnel.stages.validation.wonCount']]);
  });

  it('keeps Won and Lost after every open stage', () => {
    expect(issuesFor([open('New'), won(), open('Late')])).toEqual([['stages', 'crmFunnel.stages.validation.closedBeforeOpen']]);
  });

  it('marks the row that repeats a name, whatever its case or spacing, and leaves blank rows to the name rule', () => {
    expect(issuesFor([open('Follow up'), open(' follow  UP '), won()])).toEqual([['stages.1.name', 'crmFunnel.stages.validation.nameDuplicate']]);
    expect(issuesFor([open('  '), open(''), won()])).toEqual([
      ['stages.0.name', 'crmFunnel.stages.validation.nameRequired'],
      ['stages.1.name', 'crmFunnel.stages.validation.nameRequired'],
    ]);
  });

  it('holds every text field to the server’s limit', () => {
    expect(issuesFor([open('n'.repeat(CRM_STAGE_LIMITS.name), { description: 'd'.repeat(CRM_STAGE_LIMITS.description), exit_criteria: 'e'.repeat(CRM_STAGE_LIMITS.exitCriteria) }), won()])).toEqual([]);
    expect(issuesFor([open('n'.repeat(CRM_STAGE_LIMITS.name + 1)), won()])).toEqual([['stages.0.name', `crmFunnel.stages.validation.nameTooLong:{"max":${CRM_STAGE_LIMITS.name}}`]]);
    expect(issuesFor([open('New', { description: 'd'.repeat(CRM_STAGE_LIMITS.description + 1) }), won()])[0][0]).toBe('stages.0.description');
    expect(issuesFor([open('New', { exit_criteria: 'e'.repeat(CRM_STAGE_LIMITS.exitCriteria + 1) }), won()])[0][0]).toBe('stages.0.exit_criteria');
  });

  it('takes a whole win chance from 0 to 100, or none', () => {
    expect(issuesFor([open('A', { probability: 0 }), open('B', { probability: 100 }), open('C', { probability: null }), won()])).toEqual([]);
    for (const probability of [-1, 101, 12.5]) {
      expect(issuesFor([open('New', { probability }), won()])).toEqual([['stages.0.probability', 'crmFunnel.stages.validation.probability']]);
    }
  });

  it('takes whole days from 1 to the most allowed, or none', () => {
    expect(issuesFor([open('A', { target_days: 1 }), open('B', { target_days: CRM_STAGE_LIMITS.maxTargetDays }), open('C', { target_days: null }), won()])).toEqual([]);
    for (const target_days of [0, CRM_STAGE_LIMITS.maxTargetDays + 1, 2.5]) {
      expect(issuesFor([open('New', { target_days }), won()])).toEqual([['stages.0.target_days', `crmFunnel.stages.validation.targetDays:{"max":${CRM_STAGE_LIMITS.maxTargetDays}}`]]);
    }
  });

  it('refuses a colour, half or outcome it does not know', () => {
    expect(issuesFor([open('New', { tone: 'PINK' as CrmStageDraft['tone'] }), won()]).map(([path]) => path)).toEqual(['stages.0.tone']);
  });

  it('needs a stage picked for the leads of every removed stage', () => {
    expect(issuesFor([open('New'), won()], [{ from: 'Qualified', to: '' }])).toEqual([['reassign.0.to', 'crmFunnel.stages.validation.reassignRequired']]);
    expect(issuesFor([open('New'), won()], [{ from: 'Qualified', to: 'New' }])).toEqual([]);
  });
});

describe('toSaveCrmLeadStagesInput', () => {
  it('sends the list as the server takes it: trimmed, ids kept, closed stages without chance, days or a Marketing half', () => {
    const values = schema.parse({
      stages: [open(' New ', { id: 's1', phase: 'MARKETING', probability: 10, target_days: 2 }), won({ id: 's2', phase: 'MARKETING', probability: 90, target_days: 4 }), lost()],
      reassign: [{ from: 'Cold', to: 'New' }, { from: 'Old', to: 'Lost' }],
    });
    expect(toSaveCrmLeadStagesInput('HOST_LEAD', values)).toEqual({
      entity_type: 'HOST_LEAD',
      stages: [
        { id: 's1', name: 'New', description: '', exit_criteria: '', tone: 'PRIMARY', phase: 'MARKETING', outcome: 'OPEN', probability: 10, target_days: 2 },
        { id: 's2', name: 'Won', description: '', exit_criteria: '', tone: 'SUCCESS', phase: 'SALES', outcome: 'WON', probability: null, target_days: null },
        { id: undefined, name: 'Lost', description: '', exit_criteria: '', tone: 'ERROR', phase: 'SALES', outcome: 'LOST', probability: null, target_days: null },
      ],
      reassign: [{ from: 'Cold', to: 'New' }, { from: 'Old', to: 'Lost' }],
    });
  });

  it('leaves out a move with no stage picked', () => {
    expect(toSaveCrmLeadStagesInput('VENUE_LEAD', { stages: [], reassign: [{ from: 'Cold', to: '' }] }).reassign).toEqual([]);
  });
});

describe('makeCrmStageGoalSchema', () => {
  const goal = makeCrmStageGoalSchema(t);

  it('takes an optional goal, trimmed, up to the server’s length', () => {
    expect(goal.parse({ goal: '  add a site visit  ' })).toEqual({ goal: 'add a site visit' });
    expect(goal.parse({ goal: '' })).toEqual({ goal: '' });
    expect(goal.safeParse({ goal: 'g'.repeat(CRM_STAGE_LIMITS.goal) }).success).toBe(true);
    const tooLong = goal.safeParse({ goal: 'g'.repeat(CRM_STAGE_LIMITS.goal + 1) });
    expect(tooLong.success ? [] : tooLong.error.issues.map((i) => i.message)).toEqual([`crmFunnel.stages.validation.goalTooLong:{"max":${CRM_STAGE_LIMITS.goal}}`]);
  });
});
