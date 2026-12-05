import { z } from 'zod';
import type { Translate } from '@duncit/shell';

/**
 * CRM › Leads › CRM Leads Funnel and Leads Dashboard › Filters: the
 * created-date window, lead source, city, assignee and (on the dashboard)
 * priority. A half-typed date is refused, and the window must
 * not end before it starts.
 */
export const leadFunnelFiltersSchema = (t: Translate) => {
  const day = z.date({ message: t('crmFunnel.portal.filters.badDate') }).nullable();
  return z
    .object({
      from: day,
      to: day,
      lead_source: z.string(),
      city: z.string(),
      assigned_user_id: z.string(),
      priority: z.string(),
    })
    .superRefine((values, ctx) => {
      if (values.from && values.to && values.from.getTime() > values.to.getTime()) {
        ctx.addIssue({ code: 'custom', path: ['to'], message: t('crmFunnel.funnel.filters.badRange') });
      }
    });
};

export type LeadFunnelFilterValues = z.infer<ReturnType<typeof leadFunnelFiltersSchema>>;

/** No filter: every lead of the chosen type(s). */
export const EMPTY_FUNNEL_FILTERS: LeadFunnelFilterValues = { from: null, to: null, lead_source: '', city: '', assigned_user_id: '', priority: '' };
