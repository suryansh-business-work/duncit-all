import { z } from 'zod';
import type { OpenWaCoverageFilter } from '@duncit/gql-types';
import { optionalText, orUndefined } from '../filters';
import type { Translate } from '../shared';

/** Every picker's "any" entry. */
export const ANY = '*';
export const CAPABILITY_STATUSES = ['IMPLEMENTED', 'EXISTING', 'EXCLUDED', 'UNASSESSED'] as const;
export const ACCESS_LEVELS = ['READ', 'WRITE', 'DESTRUCTIVE'] as const;

export function makeCoverageFilterSchema(t: Translate) {
  return z.object({
    status: z.enum([ANY, ...CAPABILITY_STATUSES]),
    access: z.enum([ANY, ...ACCESS_LEVELS]),
    area: z.string(),
    search: optionalText(t),
    gaps_only: z.boolean(),
  });
}

export type CoverageFilterValues = z.output<ReturnType<typeof makeCoverageFilterSchema>>;

export const COVERAGE_FILTER_DEFAULTS: CoverageFilterValues = { status: ANY, access: ANY, area: ANY, search: '', gaps_only: false };

const picked = (value: string): string | undefined => (value === ANY ? undefined : value);

/** What `openwaCoverage` is filtered by: "any" and an empty search are left out. */
export const toCoverageFilter = (values: CoverageFilterValues): OpenWaCoverageFilter => ({
  status: picked(values.status),
  access: picked(values.access),
  area: picked(values.area),
  search: orUndefined(values.search),
  gaps_only: values.gaps_only || undefined,
});
