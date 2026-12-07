import { z } from 'zod';

import type { CrmAppLeadStatusQuery } from '@/generated/graphql/graphql';
import type { Translate } from '@/i18n/fallback';
import { NOTE_BODY_MAX } from '../note';

export type LeadStatusState = CrmAppLeadStatusQuery['crmLeadStatus'];

/**
 * What the post-call screen saves: the lead's stage (left as it is when the
 * stages could not be read) and an optional note — the same limit as Add note.
 */
export const makePostCallSchema = (t: Translate) =>
  z.object({
    lead_status: z.string(),
    note: z
      .string()
      .trim()
      .max(NOTE_BODY_MAX, t('crmApp.note.tooLong', { vars: { max: NOTE_BODY_MAX } })),
  });

export type PostCallValues = z.infer<ReturnType<typeof makePostCallSchema>>;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The stage a finished call suggests. A lead still in its first stage (New) has
 * now been contacted, so the next open stage is picked; a lead further along
 * keeps its own stage, so a call never moves it back.
 */
export function statusAfterCall(state: LeadStatusState): string {
  const { stages } = state;
  const current = stages.find((stage) => same(stage.name, state.lead_status));
  if (current && current !== stages[0]) return current.name;
  const next = stages.find((stage, index) => index > 0 && stage.outcome === 'OPEN');
  return (next ?? stages[0])?.name ?? '';
}
