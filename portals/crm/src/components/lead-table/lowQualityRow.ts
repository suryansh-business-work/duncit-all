import { alpha, type Theme } from '@mui/material/styles';
import { isLowQualityLead } from '@duncit/forms/schemas';
import type { CrmLeadRowBase } from './leadColumns';

/**
 * The Leads listing's red row: a lead whose Lead Quality Score is below 50.
 * A missing phone (optional) or a lead not scored yet stays plain; the score
 * shown in the Quality Score column is the cue in words.
 */
export const lowQualityRowStyle = (theme: Theme) => (row: Pick<CrmLeadRowBase, 'quality'>) =>
  isLowQualityLead(row.quality?.score)
    ? { backgroundColor: alpha(theme.palette.error.main, 0.12), boxShadow: `inset 4px 0 0 ${theme.palette.error.main}` }
    : undefined;
