/**
 * When a lead's row on a CRM listing turns red: its Lead Quality Score is below
 * this. A missing phone never does it (phone is optional), and an unscored lead
 * is not red either — it has not been judged yet. Shared by the CRM portal's
 * lead tables and the Duncit CRM app's lead cards, so both mark the same leads.
 */
export const LOW_QUALITY_SCORE = 50;

export function isLowQualityLead(score: number | null | undefined): boolean {
  return typeof score === 'number' && Number.isFinite(score) && score < LOW_QUALITY_SCORE;
}
