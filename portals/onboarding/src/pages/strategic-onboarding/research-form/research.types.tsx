import { EMPTY_CATEGORY, type AdminCategoryValue } from '@duncit/category';
import { STRATEGIC_TYPES } from '@duncit/utils';
import type { StrategicResearchInput, StrategicType } from '@duncit/gql-types';

/** The server's own limits (strategic.config.ts), so the form refuses what it would refuse. */
export const RESEARCH_LIMITS = { radiusMin: 0.5, radiusMax: 50, keywords: 200, people: 100_000, price: 10_000_000, anchors: 10 } as const;
export const RADIUS_CHOICES = ['1', '3', '5', '10', '15', '25', '50'] as const;
export const CUSTOM_RADIUS = 'custom';
export const REPEAT_DAYS = ['7', '14', '30', '90'] as const;
export const NO_REPEAT = '0';

export const RESEARCH_SOURCES = ['onboarded', 'crm', 'new'] as const;
export type ResearchSource = (typeof RESEARCH_SOURCES)[number];

/** Numbers are kept as typed, so an empty box means "no limit" and never 0. */
export interface ResearchFormValues {
  radius: string;
  custom_radius: string;
  targets: StrategicType[];
  category: AdminCategoryValue;
  keywords: string;
  sources: ResearchSource[];
  min_quality_score: string;
  min_compatibility_score: string;
  min_capacity: string;
  max_capacity: string;
  max_price: string;
  require_contact: boolean;
  require_events: boolean;
  every_days: string;
}

export const emptyResearchForm = (): ResearchFormValues => ({
  radius: '5',
  custom_radius: '',
  targets: [...STRATEGIC_TYPES],
  category: EMPTY_CATEGORY,
  keywords: '',
  sources: [...RESEARCH_SOURCES],
  min_quality_score: '',
  min_compatibility_score: '',
  min_capacity: '',
  max_capacity: '',
  max_price: '',
  require_contact: false,
  require_events: false,
  every_days: NO_REPEAT,
});

const numberOrNull = (text: string): number | null => (text.trim() === '' ? null : Number(text));

/** The most exact category picked; none picked means any. */
const categoryIds = ({ sub_id, category_id, super_id }: AdminCategoryValue): string[] => [sub_id || category_id || super_id].filter(Boolean);

export const toResearchInput = (values: ResearchFormValues): StrategicResearchInput => ({
  radius_km: Number(values.radius === CUSTOM_RADIUS ? values.custom_radius : values.radius),
  targets: values.targets,
  category_ids: categoryIds(values.category),
  keywords: values.keywords.trim(),
  min_quality_score: numberOrNull(values.min_quality_score),
  min_compatibility_score: numberOrNull(values.min_compatibility_score),
  min_capacity: numberOrNull(values.min_capacity),
  max_capacity: numberOrNull(values.max_capacity),
  max_price: numberOrNull(values.max_price),
  require_contact: values.require_contact,
  require_events: values.require_events,
  include_onboarded: values.sources.includes('onboarded'),
  include_crm: values.sources.includes('crm'),
  include_new: values.sources.includes('new'),
});
