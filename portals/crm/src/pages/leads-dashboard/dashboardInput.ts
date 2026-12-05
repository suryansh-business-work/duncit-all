import type { CrmLeadsDashboardInput } from '@duncit/gql-types';
import type { Theme } from '@mui/material/styles';
import type { Translate } from '@duncit/shell';
import { crmLeadsDashSliceKey, type CrmLeadsDashWordedGroup } from '@duncit/utils';
import type { LeadFunnelFilterValues } from '../../forms/lead-funnel-filters';
import { toFunnelInput, type FunnelTab } from '../leads-funnel/funnelInput';

/** What crmLeadsDashboard is asked for: the funnel's filters, plus the priority when one is picked. */
export function toDashboardInput(filters: LeadFunnelFilterValues, tab: FunnelTab): CrmLeadsDashboardInput {
  const input: CrmLeadsDashboardInput = toFunnelInput(filters, tab);
  if (filters.priority) input.priority = filters.priority;
  return input;
}

/** A slice's words: the group's word for a worded key, "Not set" / "Others" for the reserved ones, else the value itself. */
export function sliceLabel(t: Translate, key: string, group?: CrmLeadsDashWordedGroup): string {
  const words = crmLeadsDashSliceKey(key, group);
  return words ? t(words) : key;
}

/** Each lead type's colour on the console palette, the same in every chart of the page. */
const TYPE_COLOUR: Readonly<Record<string, (theme: Theme) => string>> = {
  VENUE_LEAD: (theme) => theme.palette.primary.main,
  HOST_LEAD: (theme) => theme.palette.info.main,
  ECOMM_LEAD: (theme) => theme.palette.warning.main,
  CREATOR_LEAD: (theme) => theme.palette.secondary.main,
  COMMUNITY_LEAD: (theme) => theme.palette.error.main,
  WHATSAPP: (theme) => theme.palette.success.main,
};

/** A type a newer server sends that this build does not know is drawn in the muted text colour. */
export const typeColour = (theme: Theme, type: string): string => (TYPE_COLOUR[type] ?? ((t: Theme) => t.palette.text.secondary))(theme);
