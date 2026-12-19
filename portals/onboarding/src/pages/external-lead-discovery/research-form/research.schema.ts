import { z } from 'zod';
import type { AdminCategoryValue } from '@duncit/category';
import type { StrategicT } from '@duncit/strategic-network';
import { STRATEGIC_TYPES } from '@duncit/utils';
import { CUSTOM_RADIUS, RESEARCH_LIMITS as LIMITS, RESEARCH_SOURCES } from './research.types';

interface Bounds {
  min: number;
  max: number;
  whole?: boolean;
}

const within = (text: string, { min, max, whole }: Bounds) => {
  const value = Number(text);
  return text.trim() !== '' && value >= min && value <= max && (!whole || Number.isInteger(value));
};

/** A number typed into a box that may also be left empty. */
const optionalNumber = (bounds: Bounds, message: string) => z.string().refine((text) => text.trim() === '' || within(text, bounds), message);

/** The server's rules (strategic.config.ts), worded from the active catalogue. */
export const buildResearchSchema = (t: StrategicT) => {
  const score = optionalNumber({ min: 0, max: 100 }, t('strategic.research.scoreRange'));
  const people = optionalNumber({ min: 1, max: LIMITS.people, whole: true }, t('strategic.research.wholeNumber'));
  return z
    .object({
      radius: z.string(),
      custom_radius: z.string(),
      targets: z.array(z.enum(STRATEGIC_TYPES)).min(1, t('strategic.research.lookRequired')),
      category: z.custom<AdminCategoryValue>(),
      keywords: z.string().refine((text) => text.trim().length <= LIMITS.keywords, t('strategic.research.keywordsLong', { vars: { max: LIMITS.keywords } })),
      sources: z.array(z.enum(RESEARCH_SOURCES)).min(1, t('strategic.research.sourcesRequired')),
      min_quality_score: score,
      min_compatibility_score: score,
      min_capacity: people,
      max_capacity: people,
      max_price: optionalNumber({ min: 0, max: LIMITS.price }, t('strategic.research.priceRange')),
      require_contact: z.boolean(),
      require_events: z.boolean(),
      every_days: z.string(),
    })
    .refine((values) => values.radius !== CUSTOM_RADIUS || within(values.custom_radius, { min: LIMITS.radiusMin, max: LIMITS.radiusMax }), {
      path: ['custom_radius'],
      message: t('strategic.research.radiusRange', { vars: { min: LIMITS.radiusMin, max: LIMITS.radiusMax } }),
    })
    .refine((values) => values.min_capacity.trim() === '' || values.max_capacity.trim() === '' || Number(values.min_capacity) <= Number(values.max_capacity), {
      path: ['max_capacity'],
      message: t('strategic.research.capacityOrder'),
    });
};
