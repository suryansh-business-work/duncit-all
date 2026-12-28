import { z } from 'zod';
import { makeRules } from '../../../lib/rules';
import type { Translate } from '../../../lib/translate';
import type { StoreFacet, StoreFacetSource } from '../../../queries/taxonomy';

export const FACET_SOURCES = ['OPTIONS', 'BREEDS', 'VARIANTS'] as const satisfies readonly StoreFacetSource[];

/** Mirrors the server's `StoreFacetInput` — a filter with typed options needs at least one; the others fill their own list. */
export const makeFacetSchema = (t: Translate) => {
  const rules = makeRules(t);
  return z.object({
    name: rules.requiredText(60),
    slug: rules.optionalText(80),
    is_active: z.boolean(),
    source: z.enum(FACET_SOURCES),
    blank_suits_all: z.boolean(),
    pet_type_ids: rules.ids(),
    options: z.array(z.object({ label: rules.requiredText(60), slug: rules.optionalText(80) })),
  }).refine((values) => values.source !== 'OPTIONS' || values.options.length > 0, { path: ['options'], message: t('ecommPortal.filters.optionsRequired') });
};

export type FacetValues = z.infer<ReturnType<typeof makeFacetSchema>>;

export const BLANK_FACET_OPTION = { label: '', slug: '' };

export const toFacetValues = (facet: StoreFacet | null): FacetValues => ({
  name: facet?.name ?? '',
  slug: facet?.slug ?? '',
  is_active: facet?.is_active ?? true,
  source: facet?.source ?? 'OPTIONS',
  blank_suits_all: facet?.blank_suits_all ?? false,
  pet_type_ids: facet?.pet_type_ids ?? [],
  options: facet?.options.map((option) => ({ label: option.label, slug: option.slug })) ?? [BLANK_FACET_OPTION],
});

/** What is sent: the typed options only while they are the filter's own. */
export const toFacetInput = (values: FacetValues): FacetValues => (values.source === 'OPTIONS' ? values : { ...values, options: [] });
