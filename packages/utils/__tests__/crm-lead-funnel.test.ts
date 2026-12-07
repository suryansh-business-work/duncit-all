/**
 * The framework-free half of CRM › Leads › CRM Leads Funnel and Lead Stages,
 * shared by the CRM portal and the Duncit CRM app: how the funnel is drawn and
 * how the stage editor changes a list.
 */
import { describe, expect, it } from 'vitest';

import {
  CRM_FUNNEL_MIN_WIDTH,
  CRM_STAGE_ISSUE_KEYS,
  crmBlankStage,
  crmEarlierStatuses,
  crmFunnelPercent,
  crmFunnelPhaseGroups,
  crmFunnelSteps,
  crmFunnelWidths,
  crmInsertOpenStage,
  crmMoveStage,
  crmStagesNeedingReassign,
  crmStagesToDrafts,
  type CrmStageDraft,
} from '../src/crm-lead-funnel';

const step = (reached: number, phase = 'SALES') => ({ reached, phase });

describe('crmFunnelWidths', () => {
  it('draws each step in proportion to the leads that reached it, the top at full width', () => {
    expect(crmFunnelWidths([step(100), step(50), step(0)])).toEqual([100, 67, CRM_FUNNEL_MIN_WIDTH]);
  });

  it('never draws a step wider than the one above it', () => {
    expect(crmFunnelWidths([step(10), step(4), step(8)])).toEqual([100, 60, 60]);
  });

  it('never draws a step narrower than its label needs', () => {
    expect(crmFunnelWidths([step(1000), step(1)])).toEqual([100, CRM_FUNNEL_MIN_WIDTH]);
  });

  it('draws an even taper when no lead has arrived yet', () => {
    expect(crmFunnelWidths([step(0), step(0), step(0)])).toEqual([100, 67, CRM_FUNNEL_MIN_WIDTH]);
    expect(crmFunnelWidths([step(0)])).toEqual([100]);
    expect(crmFunnelWidths([])).toEqual([]);
  });

  it('reads a negative count as none', () => {
    expect(crmFunnelWidths([step(10), step(-3)])).toEqual([100, CRM_FUNNEL_MIN_WIDTH]);
  });
});

describe('crmFunnelSteps', () => {
  it('hands back every step as given, with its width attached', () => {
    const stages = [{ id: 'a', reached: 100, phase: 'MARKETING' }, { id: 'b', reached: 50, phase: 'SALES' }];
    expect(crmFunnelSteps(stages)).toEqual([{ ...stages[0], width: 100 }, { ...stages[1], width: 67 }]);
    expect(stages[0]).not.toHaveProperty('width');
  });

  it('attaches the even taper when no lead has arrived yet', () => {
    expect(crmFunnelSteps([{ id: 'a', reached: 0, phase: 'SALES' }, { id: 'b', reached: 0, phase: 'SALES' }]).map((s) => [s.id, s.width])).toEqual([['a', 100], ['b', CRM_FUNNEL_MIN_WIDTH]]);
  });
});

describe('crmFunnelPhaseGroups', () => {
  it('brackets each run of steps on the same half', () => {
    expect(crmFunnelPhaseGroups([step(1, 'MARKETING'), step(1, 'MARKETING'), step(1, 'SALES'), step(1, 'SALES'), step(1, 'SALES')])).toEqual([
      { phase: 'MARKETING', from: 0, to: 1 },
      { phase: 'SALES', from: 2, to: 4 },
    ]);
  });

  it('opens a new bracket when a half comes back after the other', () => {
    expect(crmFunnelPhaseGroups([step(1, 'MARKETING'), step(1, 'SALES'), step(1, 'MARKETING')]).map((g) => g.phase)).toEqual(['MARKETING', 'SALES', 'MARKETING']);
    expect(crmFunnelPhaseGroups([])).toEqual([]);
  });
});

describe('crmFunnelPercent', () => {
  it('shows a rate as a whole percentage, or nothing when there was nothing to divide', () => {
    expect(crmFunnelPercent(0.456)).toBe(46);
    expect(crmFunnelPercent(0)).toBe(0);
    expect(crmFunnelPercent(1)).toBe(100);
    expect(crmFunnelPercent(null)).toBeNull();
    expect(crmFunnelPercent(undefined)).toBeNull();
    expect(crmFunnelPercent(Number.NaN)).toBeNull();
  });
});

describe('crmBlankStage', () => {
  it('starts an open stage at an even chance and a week, coloured with the brand', () => {
    expect(crmBlankStage()).toEqual({ id: null, name: '', description: '', exit_criteria: '', tone: 'PRIMARY', phase: 'SALES', outcome: 'OPEN', probability: 50, target_days: 7 });
  });

  it('starts Won green and Lost red, with no chance or days of their own', () => {
    expect(crmBlankStage('WON')).toMatchObject({ tone: 'SUCCESS', outcome: 'WON', probability: null, target_days: null });
    expect(crmBlankStage('LOST')).toMatchObject({ tone: 'ERROR', outcome: 'LOST', probability: null, target_days: null });
  });
});

describe('crmInsertOpenStage', () => {
  const list = [{ outcome: 'OPEN', name: 'New' }, { outcome: 'OPEN', name: 'Talking' }, { outcome: 'WON', name: 'Won' }, { outcome: 'LOST', name: 'Lost' }];

  it('adds a new open stage after the last open one, so Won and Lost stay at the end', () => {
    expect(crmInsertOpenStage(list, { outcome: 'OPEN', name: 'Visit' }).map((s) => s.name)).toEqual(['New', 'Talking', 'Visit', 'Won', 'Lost']);
  });

  it('adds it first when there is no open stage yet', () => {
    expect(crmInsertOpenStage([{ outcome: 'WON', name: 'Won' }], { outcome: 'OPEN', name: 'New' }).map((s) => s.name)).toEqual(['New', 'Won']);
  });

  it('leaves the list it was given as it was', () => {
    crmInsertOpenStage(list, { outcome: 'OPEN', name: 'Visit' });
    expect(list).toHaveLength(4);
  });
});

describe('crmMoveStage', () => {
  const list = ['a', 'b', 'c'];

  it('moves a stage one place up or down', () => {
    expect(crmMoveStage(list, 1, -1)).toEqual(['b', 'a', 'c']);
    expect(crmMoveStage(list, 1, 1)).toEqual(['a', 'c', 'b']);
    expect(list).toEqual(['a', 'b', 'c']);
  });

  it('leaves the order alone at either end, or for a place that is not in the list', () => {
    expect(crmMoveStage(list, 0, -1)).toEqual(list);
    expect(crmMoveStage(list, 2, 1)).toEqual(list);
    expect(crmMoveStage(list, -1, 1)).toEqual(list);
    expect(crmMoveStage(list, 3, -1)).toEqual(list);
    expect(crmMoveStage(list, 0, -1)).not.toBe(list);
  });
});

describe('crmStagesNeedingReassign', () => {
  const saved = [
    { id: 's1', name: 'New', lead_count: 4 },
    { id: 's2', name: 'Follow up', lead_count: 2 },
    { id: 's3', name: 'Cold', lead_count: 0 },
    { id: 's4', name: 'Lost', lead_count: 1 },
  ];

  it('lists the removed stages that still hold leads', () => {
    const draft = [{ id: 's1', name: 'New' }];
    expect(crmStagesNeedingReassign(saved, draft).map((s) => s.name)).toEqual(['Follow up', 'Lost']);
  });

  it('does not list a stage kept under a new name, or one added back under its own name in any case', () => {
    const draft = [
      { id: 's1', name: 'Fresh' },
      { id: null, name: ' follow  UP ' },
      { id: null, name: 'Lost' },
    ];
    expect(crmStagesNeedingReassign(saved, draft)).toEqual([]);
  });

  it('ignores a blank row in the draft', () => {
    expect(crmStagesNeedingReassign(saved, [{ id: null, name: '  ' }]).map((s) => s.id)).toEqual(['s1', 's2', 's4']);
  });
});

describe('crmEarlierStatuses', () => {
  const statuses = ['New', 'Contacted', 'Follow-up', 'Won', 'Lost'];

  it('lists every stage before the saved one, so a lead never moves back', () => {
    expect(crmEarlierStatuses(statuses, 'Follow-up')).toEqual(['New', 'Contacted']);
  });

  it('matches the saved status in any case and spacing, as the server does', () => {
    expect(crmEarlierStatuses(statuses, '  follow-UP ')).toEqual(['New', 'Contacted']);
  });

  it('blocks nothing at the first stage, for a new lead, or for a status that left the list', () => {
    expect(crmEarlierStatuses(statuses, 'New')).toEqual([]);
    expect(crmEarlierStatuses(statuses, '')).toEqual([]);
    expect(crmEarlierStatuses(statuses, null)).toEqual([]);
    expect(crmEarlierStatuses(statuses, undefined)).toEqual([]);
    expect(crmEarlierStatuses(statuses, 'Archived')).toEqual([]);
  });

  it('leaves Lost open from Won: it sits after it', () => {
    expect(crmEarlierStatuses(statuses, 'Lost')).toEqual(['New', 'Contacted', 'Follow-up', 'Won']);
  });
});

describe('CRM_STAGE_ISSUE_KEYS', () => {
  it('words every issue the server refuses a save with under the funnel’s own keys', () => {
    expect(Object.keys(CRM_STAGE_ISSUE_KEYS).sort()).toEqual(
      [
        'TOO_FEW', 'TOO_MANY', 'NAME_REQUIRED', 'NAME_TOO_LONG', 'NAME_DUPLICATE', 'DESCRIPTION_TOO_LONG', 'EXIT_CRITERIA_TOO_LONG',
        'BAD_PROBABILITY', 'BAD_TARGET_DAYS', 'NO_OPEN', 'WON_COUNT', 'CLOSED_BEFORE_OPEN', 'STAGE_HAS_LEADS', 'TOO_MANY_LEADS',
      ].sort()
    );
    expect(Object.values(CRM_STAGE_ISSUE_KEYS).every((key) => key.startsWith('crmFunnel.stages.validation.'))).toBe(true);
  });
});

describe('crmStagesToDrafts', () => {
  it('turns saved stages into editor rows, dropping counts and a closed stage’s chance', () => {
    const saved = [
      { ...crmBlankStage(), id: 's1', name: 'New', probability: 10, lead_count: 3 },
      { ...crmBlankStage('WON'), id: 's2', name: 'Won', probability: 100 },
    ] as (CrmStageDraft & { id: string; lead_count?: number })[];
    expect(crmStagesToDrafts(saved)).toEqual([
      { id: 's1', name: 'New', description: '', exit_criteria: '', tone: 'PRIMARY', phase: 'SALES', outcome: 'OPEN', probability: 10, target_days: 7 },
      { id: 's2', name: 'Won', description: '', exit_criteria: '', tone: 'SUCCESS', phase: 'SALES', outcome: 'WON', probability: null, target_days: null },
    ]);
  });
});
