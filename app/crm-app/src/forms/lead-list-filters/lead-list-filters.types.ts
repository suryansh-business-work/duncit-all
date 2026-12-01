import { z } from 'zod';

import type { Translate } from '@/i18n/fallback';
import { EMPTY_LEAD_FILTERS, type LeadListFilters } from '@/features/leads-list/filterFields';
import type { LeadListSort } from '@/features/leads-list/listQuery';

/** The Lead Quality Score's scale, as the portal's Quality Score range filter takes it. */
export const SCORE_RANGE = { min: 0, max: 100 } as const;

/** A listing's filters and order, as the phone's Filters sheet edits them. */
export interface LeadListFilterValues extends LeadListFilters {
  sortField: string;
  sortDir: LeadListSort['dir'];
}

/** One column's filter (the shared `TableFilterDraft`). */
const draft = z.object({
  op: z.enum(['eq', 'ne', 'in', 'contains', 'gte', 'lte', 'between', 'is_true', 'is_false']),
  value: z.string(),
  valueTo: z.string(),
  from: z.date().nullable(),
  to: z.date().nullable(),
  bool: z.enum(['', 'true', 'false']),
  selected: z.array(z.string()),
});

/** Typed digits as a number; null while the box is empty, NaN when it is not one. */
const typed = (text: string): number | null => (text.trim() === '' ? null : Number(text));

interface NumberRule {
  allowed: (value: number) => boolean;
  message: string;
  order: string;
}

/** A number column: what is typed must be in range, and a range the right way round. */
const numberDraft = ({ allowed, message, order }: NumberRule) =>
  draft.superRefine((value, ctx) => {
    const ends: readonly ('value' | 'valueTo')[] =
      value.op === 'between' ? ['value', 'valueTo'] : ['value'];
    const bad = ends.filter((end) => {
      const number = typed(value[end]);
      return number !== null && !allowed(number);
    });
    for (const end of bad) ctx.addIssue({ code: 'custom', path: [end], message });
    if (bad.length > 0 || ends.length === 1) return;
    const [low, high] = [typed(value.value), typed(value.valueTo)];
    if (low !== null && high !== null && low > high)
      ctx.addIssue({ code: 'custom', path: ['valueTo'], message: order });
  });

const dateDraft = (order: string) =>
  draft.refine((value) => !value.from || !value.to || value.from <= value.to, {
    path: ['to'],
    message: order,
  });

/**
 * The Filters sheet's rules: a score from 0 to 100, a distance above 0 (both
 * take decimals), and every range the right way round — what the server's
 * table filters accept.
 */
export const makeLeadListFiltersSchema = (t: Translate) => {
  const order = t('crmApp.leadList.rangeOrder');
  return z.object({
    name: draft,
    distance: numberDraft({
      allowed: (km) => Number.isFinite(km) && km > 0,
      message: t('crmApp.leadList.distanceInvalid'),
      order,
    }),
    score: numberDraft({
      allowed: (score) => score >= SCORE_RANGE.min && score <= SCORE_RANGE.max,
      message: t('crmApp.leadList.scoreRange', { vars: SCORE_RANGE }),
      order,
    }),
    qualification: draft,
    verification: draft,
    platforms: draft,
    extra: draft,
    email: draft,
    city: draft,
    status: draft,
    priority: draft,
    superCategory: draft,
    assignee: draft,
    followUp: dateDraft(order),
    created: dateDraft(order),
    sortField: z.string().min(1),
    sortDir: z.enum(['asc', 'desc']),
  });
};

export const toFilterValues = (
  filters: LeadListFilters,
  sort: LeadListSort,
): LeadListFilterValues => ({
  ...filters,
  sortField: sort.field,
  sortDir: sort.dir,
});

/** The sheet's values back as the listing's filters and order. */
export function fromFilterValues(values: LeadListFilterValues): {
  filters: LeadListFilters;
  sort: LeadListSort;
} {
  const { sortField, sortDir, ...filters } = values;
  return {
    filters: { ...EMPTY_LEAD_FILTERS, ...filters },
    sort: { field: sortField, dir: sortDir },
  };
}
