import { Schema, model } from 'mongoose';
import { z } from 'zod';
import { DEFAULT_WEIGHTS, DIMENSIONS, type DimensionWeights } from './competitor.types';
import { checked } from './competitor.validate';

/**
 * Marketing › Competitors › Settings: how often the accounts are read, how much
 * of each, when the AI compares, whether the internet is searched by itself,
 * what each dimension counts for, and whether Intel gets the knowledge.
 */
export interface CompetitorSettings {
  sync_enabled: boolean;
  sync_every_hours: number;
  posts_per_source: number;
  pages_per_site: number;
  read_whatsapp: boolean;
  messages_per_group: number;
  auto_attach_links: boolean;
  retention_days: number;
  analysis_enabled: boolean;
  analysis_every_days: number;
  suggestions_per_analysis: number;
  discovery_enabled: boolean;
  discovery_every_days: number;
  candidates_per_search: number;
  intel_index: boolean;
  intel_own_knowledge: boolean;
  weights: DimensionWeights;
}

export const COMPETITOR_SETTING_LIMITS = {
  sync_every_hours: { min: 6, max: 168 },
  posts_per_source: { min: 5, max: 100 },
  pages_per_site: { min: 1, max: 30 },
  messages_per_group: { min: 20, max: 200 },
  retention_days: { min: 30, max: 730 },
  analysis_every_days: { min: 1, max: 30 },
  suggestions_per_analysis: { min: 3, max: 20 },
  discovery_every_days: { min: 7, max: 90 },
  candidates_per_search: { min: 5, max: 40 },
  weight: { min: 0, max: 100 },
} as const;

export const COMPETITOR_SETTING_DEFAULTS: Readonly<CompetitorSettings> = {
  sync_enabled: true,
  sync_every_hours: 24,
  posts_per_source: 25,
  pages_per_site: 8,
  read_whatsapp: true,
  messages_per_group: 100,
  auto_attach_links: true,
  retention_days: 180,
  analysis_enabled: true,
  analysis_every_days: 7,
  suggestions_per_analysis: 8,
  discovery_enabled: true,
  discovery_every_days: 14,
  candidates_per_search: 15,
  intel_index: true,
  intel_own_knowledge: true,
  weights: { ...DEFAULT_WEIGHTS },
};

const within = ({ min, max }: { min: number; max: number }) => z.number().int().min(min).max(max);
const L = COMPETITOR_SETTING_LIMITS;

/** Every weight, and at least one above zero: a score of nothing is not a score. */
export const WEIGHTS_SCHEMA = z
  .object(Object.fromEntries(DIMENSIONS.map((key) => [key, within(L.weight)])) as Record<(typeof DIMENSIONS)[number], z.ZodNumber>)
  .refine((weights) => Object.values(weights).some((weight) => weight > 0), 'At least one weight must be above 0.');

/** A save changes only the parts it is given. */
const PATCH = z.object({
  sync_enabled: z.boolean().optional(),
  sync_every_hours: within(L.sync_every_hours).optional(),
  posts_per_source: within(L.posts_per_source).optional(),
  pages_per_site: within(L.pages_per_site).optional(),
  read_whatsapp: z.boolean().optional(),
  messages_per_group: within(L.messages_per_group).optional(),
  auto_attach_links: z.boolean().optional(),
  retention_days: within(L.retention_days).optional(),
  analysis_enabled: z.boolean().optional(),
  analysis_every_days: within(L.analysis_every_days).optional(),
  suggestions_per_analysis: within(L.suggestions_per_analysis).optional(),
  discovery_enabled: z.boolean().optional(),
  discovery_every_days: within(L.discovery_every_days).optional(),
  candidates_per_search: within(L.candidates_per_search).optional(),
  intel_index: z.boolean().optional(),
  intel_own_knowledge: z.boolean().optional(),
  weights: WEIGHTS_SCHEMA.optional(),
});

const settingsSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    values: { type: Schema.Types.Mixed, default: {} },
    /** When the first business was made (competitor.first.ts); it is made once. */
    first_business_at: { type: Date },
    updated_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, minimize: false }
);
export const CompetitorSettingsModel = model('CompetitorSettings', settingsSchema, 'competitor_settings');

const definedOnly = (values: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined && value !== null));

export async function loadCompetitorSettings(): Promise<CompetitorSettings> {
  const doc = await CompetitorSettingsModel.findOne({ key: 'default' }).lean<{ values?: Record<string, unknown> }>();
  const stored = definedOnly(doc?.values ?? {});
  // A stored value the limits no longer allow falls back to its own default; the others stand.
  const kept = Object.entries(PATCH.shape).filter(([key, rule]) => Object.hasOwn(stored, key) && rule.safeParse(stored[key]).success);
  return { ...COMPETITOR_SETTING_DEFAULTS, ...Object.fromEntries(kept.map(([key]) => [key, stored[key]])) };
}

export async function saveCompetitorSettings(input: unknown, userId: string): Promise<CompetitorSettings> {
  const patch = definedOnly(await checked(PATCH, definedOnly((input ?? {}) as Record<string, unknown>)));
  const set = Object.fromEntries(Object.entries(patch).map(([key, value]) => [`values.${key}`, value]));
  await CompetitorSettingsModel.updateOne({ key: 'default' }, { $set: { ...set, updated_by: userId } }, { upsert: true });
  return loadCompetitorSettings();
}
