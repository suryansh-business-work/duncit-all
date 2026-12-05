import { CRM_FUNNEL_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/i18n';
import { crmBlankStage, crmFunnelPercent, crmFunnelPhaseGroups, crmFunnelSteps, crmInsertOpenStage, crmMoveStage, crmStagesNeedingReassign, type CrmStageDraft } from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

/** The shipped English — what the CRM portal and app print before the server's copy arrives. */
export const { t: crmFunnelT } = createTranslator({ locale: 'en-IN', fallback: flattenCatalogue(CRM_FUNNEL_BUNDLE) });

interface FunnelMock {
  /** Leads that reached each stage, top first. */
  reached: number[];
  /** How many of the first stages are the Marketing half; the rest are Sales. */
  marketing_steps: number;
}

interface EditorMock {
  /** The saved stage names, open stages first, then Won and Lost. */
  saved: string[];
  /** Leads sitting in each saved stage, in the same order. */
  lead_counts: number[];
  /** Row to move one place up; -1 for none. */
  move_up: number;
  /** A new open stage to add; blank for none. */
  add: string;
  /** A saved stage to remove; blank for none. */
  remove: string;
}

const outcomeOf = (name: string): CrmStageDraft['outcome'] => {
  if (name === 'Won') return 'WON';
  if (name === 'Lost') return 'LOST';
  return 'OPEN';
};

export const crmLeadFunnelDemos: PackageDemo[] = [
  defineDemo<FunnelMock>({
    id: 'crm-lead-funnel',
    title: 'crm-lead-funnel — how wide each funnel step is drawn',
    note:
      'Each step is as wide as its share of the top, never wider than the step above and never under the narrowest a label fits. Raise a later count above an earlier one: it is drawn at the earlier width. Set every count to 0 for the even taper an empty funnel shows. The brackets are the Marketing and Sales halves.',
    mock: { reached: [120, 80, 45, 30, 12], marketing_steps: 2 },
    compute: (mock) => {
      const steps = crmFunnelSteps(mock.reached.map((reached, i) => ({ reached, phase: i < mock.marketing_steps ? 'MARKETING' : 'SALES' })));
      return {
        Steps: steps.map((step, i) => {
          const above = steps[i - 1];
          if (!above) return `${step.width}% wide · ${step.reached} reached`;
          const percent = crmFunnelPercent(step.reached / Math.max(above.reached, 1));
          return `${step.width}% wide · ${step.reached} reached · ${crmFunnelT('crmFunnel.funnel.step.conversion', { vars: { percent: percent ?? 0 } })}`;
        }),
        Halves: crmFunnelPhaseGroups(steps).map((group) => {
          const phase = crmFunnelT(`crmFunnel.phase.${group.phase}`);
          return `${phase}: steps ${group.from + 1}–${group.to + 1}`;
        }),
      };
    },
  }),
  defineDemo<EditorMock>({
    id: 'crm-lead-stages-editor',
    title: 'crm-lead-funnel — the Lead Stages editor’s list moves',
    note:
      'A new stage always lands after the last open stage, so Won and Lost stay at the end. Moving the top row up changes nothing. Remove a stage that still holds leads and it is listed under "Needs a new stage": the save asks where those leads go. Remove one with no leads and nothing is asked.',
    mock: { saved: ['New', 'Contacted', 'Qualified', 'Won', 'Lost'], lead_counts: [14, 9, 0, 5, 3], move_up: 2, add: 'Site visit', remove: 'Contacted' },
    compute: (mock) => {
      const saved = mock.saved.map((name, i) => ({ id: `s${i}`, name, lead_count: mock.lead_counts[i] ?? 0 }));
      let draft: CrmStageDraft[] = saved.map((s) => ({ ...crmBlankStage(outcomeOf(s.name)), id: s.id, name: s.name }));
      if (mock.move_up >= 0) draft = crmMoveStage(draft, mock.move_up, -1);
      if (mock.add.trim()) draft = crmInsertOpenStage(draft, { ...crmBlankStage(), name: mock.add.trim() });
      if (mock.remove.trim()) draft = draft.filter((s) => s.name !== mock.remove.trim());
      return {
        Stages: draft.map((s) => {
          const outcome = crmFunnelT(`crmFunnel.outcome.${s.outcome}`);
          return `${s.name} (${outcome})`;
        }),
        'Needs a new stage': crmStagesNeedingReassign(saved, draft).map((s) => `${s.name}: ${crmFunnelT('crmFunnel.common.leads', { count: s.lead_count })}`),
      };
    },
  }),
];
