import type { ChipProps } from '@mui/material';
import type { Translate } from '@duncit/shell';
import {
  CRM_APPROVAL_OUTCOME_KEY,
  CRM_APPROVAL_OUTCOME_TONE,
  CRM_CANDIDATE_ORIGIN_KEY,
  CRM_CANDIDATE_STATUS_KEY,
  CRM_CANDIDATE_STATUS_TONE,
  CRM_DISCOVERY_STATUS_KEY,
  CRM_DISCOVERY_STATUS_TONE,
  CRM_SOURCE_KIND_KEY,
  crmLabelOf,
} from '@duncit/utils';

/**
 * Copy keys and chip colours for the Lead Research values the API returns:
 * a candidate's review status and origin, an approval's outcome, a source
 * page's kind and a discovery job's status. Literal keys, so the
 * localization gate sees each one. Shared by Lead Research and the Lead
 * Quality analytics page (research queue counts).
 * The copy keys and tones live in @duncit/utils (crm-lead-research, crm-quality-labels),
 * shared with the Duncit CRM app.
 */

type ChipColor = ChipProps['color'];

export const CANDIDATE_STATUS_KEY: Record<string, string> = { ...CRM_CANDIDATE_STATUS_KEY };

export const CANDIDATE_STATUS_COLOR: Record<string, ChipColor> = { ...CRM_CANDIDATE_STATUS_TONE };

export const CANDIDATE_ORIGIN_KEY: Record<string, string> = { ...CRM_CANDIDATE_ORIGIN_KEY };

export const OUTCOME_KEY: Record<string, string> = { ...CRM_APPROVAL_OUTCOME_KEY };

export const OUTCOME_COLOR: Record<string, ChipColor> = { ...CRM_APPROVAL_OUTCOME_TONE };

export const SOURCE_KIND_KEY: Record<string, string> = { ...CRM_SOURCE_KIND_KEY };

export const JOB_STATUS_KEY: Record<string, string> = { ...CRM_DISCOVERY_STATUS_KEY };

export const JOB_STATUS_COLOR: Record<string, ChipColor> = { ...CRM_DISCOVERY_STATUS_TONE };

/** A value's copy, or the raw value when the server sends one this build does not know yet. */
export const labelOf = (t: Translate, map: Record<string, string>, value: string | null | undefined): string => crmLabelOf(t, map, value);
