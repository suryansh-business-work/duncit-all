import { makeCrmLeadStagesSchema, toSaveCrmLeadStagesInput } from '@duncit/forms/schemas';
import { crmBlankStage, type CrmStageDraft } from '@duncit/utils';
import { defineDemo } from '../../types';
import { crmFunnelT } from '../utils/crm-lead-funnel';

interface StagesMock {
  /** Stage names in funnel order. "Won" and "Lost" are the closed stages; every other name is open. */
  names: string[];
  /** Win chance of the first stage, 0–100. */
  first_probability: number;
  /** A removed stage whose leads must move, and the stage they move to (blank = not picked yet). */
  removed: string;
  move_to: string;
}

const outcomeOf = (name: string): CrmStageDraft['outcome'] => {
  if (name === 'Won') return 'WON';
  if (name === 'Lost') return 'LOST';
  return 'OPEN';
};

const schema = makeCrmLeadStagesSchema(crmFunnelT);

export const crmLeadStagesDemo = defineDemo<StagesMock>({
  id: 'crm-lead-stages',
  title: 'CRM Lead Stages — the rules a stage list is saved under',
  note:
    'The CRM portal and the CRM app check the list with this schema before the server checks it again. Put an open stage after Won: it is refused. Add a second "Won", or type "new" beside "New": the repeated name is marked. Set first_probability to 120, or leave move_to blank while removed is set: each has its own message. A valid list shows exactly what is sent to saveCrmLeadStages.',
  mock: { names: ['New', 'Contacted', 'Qualified', 'Won', 'Lost'], first_probability: 10, removed: 'Proposal', move_to: 'Qualified' },
  compute: (mock) => {
    const stages = mock.names.map((name, i) => ({
      ...crmBlankStage(outcomeOf(name)),
      name,
      probability: i === 0 && outcomeOf(name) === 'OPEN' ? mock.first_probability : crmBlankStage(outcomeOf(name)).probability,
    }));
    const reassign = mock.removed.trim() ? [{ from: mock.removed.trim(), to: mock.move_to.trim() }] : [];
    const result = schema.safeParse({ stages, reassign });
    if (!result.success) return { Valid: 'no', Problems: result.error.issues.map((issue) => `${issue.path.join('.') || 'stages'}: ${issue.message}`) };
    const input = toSaveCrmLeadStagesInput('HOST_LEAD', result.data);
    return { Valid: 'yes', Sent: input.stages.map((s) => s.probability === null ? `${s.name} · ${s.outcome}` : `${s.name} · ${s.outcome} · ${s.probability}%`), Moves: input.reassign.map((m) => `${m.from} → ${m.to}`) };
  },
});
