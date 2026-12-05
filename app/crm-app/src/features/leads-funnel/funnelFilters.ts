import { format } from 'date-fns';
import { z } from 'zod';

import type { LeadKind } from '@/features/leads/leadKinds';
import type { CrmLeadFunnelInput, CrmLeadsDashboardInput } from '@/generated/graphql/graphql';
import type { Translate } from '@/i18n/fallback';

/** Every lead type folded into one funnel, or one type's. */
export const ALL_TYPES = 'ALL';
export type FunnelChoice = typeof ALL_TYPES | LeadKind;

/** The funnel's filters, as the portal page offers them. Blank means "any". */
export interface FunnelFilters {
  from: Date | null;
  to: Date | null;
  source: string;
  city: string;
  assigneeId: string;
  /** The picked person's name, only to show who is picked. */
  assigneeName: string;
  /** Leads Dashboard only (the funnel offers no priority filter, as on the portal). */
  priority: string;
}

export const NO_FILTERS: FunnelFilters = {
  from: null,
  to: null,
  source: '',
  city: '',
  assigneeId: '',
  assigneeName: '',
  priority: '',
};

/** The server reads created-from and created-to as whole days in the admin's time zone. */
const dayOf = (date: Date) => format(date, 'yyyy-MM-dd');
const day = (date: Date | null) => (date ? dayOf(date) : null);

/** The crmLeadFunnel / crmLeadFunnelInsights input for a type and its filters; blank filters are left out. */
export function toFunnelInput(choice: FunnelChoice, filters: FunnelFilters): CrmLeadFunnelInput {
  const city = filters.city.trim();
  return {
    entity_type: choice === ALL_TYPES ? null : choice,
    from: day(filters.from),
    to: day(filters.to),
    lead_source: filters.source || null,
    city: city || null,
    assigned_user_id: filters.assigneeId || null,
  };
}

/** The crmLeadsDashboard input: the funnel's, plus the picked priority. */
export function toDashboardInput(
  choice: FunnelChoice,
  filters: FunnelFilters,
): CrmLeadsDashboardInput {
  return { ...toFunnelInput(choice, filters), priority: filters.priority || null };
}

/** The filter sheet's rules: the start day on or before the end day (the portal's check). */
export const makeFunnelFiltersSchema = (t: Translate) =>
  z
    .object({
      from: z.date().nullable(),
      to: z.date().nullable(),
      source: z.string(),
      city: z.string().trim(),
      assigneeId: z.string(),
      assigneeName: z.string(),
      priority: z.string(),
    })
    .refine((values) => !values.from || !values.to || dayOf(values.from) <= dayOf(values.to), {
      path: ['to'],
      message: t('crmFunnel.funnel.filters.badRange'),
    });

/** How many filters are on, for the Filters button. */
export const activeFilterCount = (filters: FunnelFilters): number =>
  [
    filters.from,
    filters.to,
    filters.source,
    filters.city.trim(),
    filters.assigneeId,
    filters.priority,
  ].filter(Boolean).length;
