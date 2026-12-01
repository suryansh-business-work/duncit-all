import { z } from 'zod';
import { SPEECH_LIMITS, SPEECH_PROVIDERS } from '../speech.constants';

/** The form rules of Speech Intelligence › Settings. The consoles' form repeats them; this copy decides. */

const languageCode = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z]{2,3}$/, 'Use a language code such as hi or en');

const criterionSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[a-z][a-z_]*$/, 'Use lower-case letters and underscores'),
  label: z.string().trim().min(1, 'Name the criterion').max(80),
  guidance: z.string().trim().min(1, 'Say what to look for').max(400),
  weight: z.number().int().min(0).max(100),
  needs_speakers: z.boolean(),
});

const totalWeight = (rows: { weight: number }[]) => rows.reduce((sum, row) => sum + row.weight, 0);

export const criteriaSchema = z
  .array(criterionSchema)
  .min(1, 'Keep at least one criterion')
  .max(20)
  .refine((rows) => totalWeight(rows) === 100, { error: 'The weights must add up to 100' })
  .refine((rows) => new Set(rows.map((row) => row.key)).size === rows.length, { error: 'Each criterion needs its own key' });

export const speechSettingsSchema = z.object({
  provider_priority: z
    .array(z.enum(SPEECH_PROVIDERS))
    .length(SPEECH_PROVIDERS.length, 'List every provider once')
    .refine((rows) => new Set(rows).size === rows.length, { error: 'List every provider once' }),
  vocabulary: z.string().trim().max(SPEECH_LIMITS.maxPromptChars),
  candidate_languages: z.array(languageCode).max(20),
  transcript_retention_days: z.number().int().min(0).max(3650),
  job_retention_days: z.number().int().min(0).max(3650),
  redact_sensitive: z.boolean(),
  engine: z.object({
    beam_size: z.number().int().min(1).max(10),
    chunk_minutes: z.number().int().min(1).max(30),
    denoise: z.boolean(),
    cpu_pause_percent: z.number().int().min(20).max(100),
    memory_pause_percent: z.number().int().min(20).max(100),
    idle_unload_minutes: z.number().int().min(0).max(1440),
  }),
  criteria: criteriaSchema,
});

export const integrationSettingsSchema = z.object({
  enabled: z.boolean(),
  provider: z.enum([...SPEECH_PROVIDERS, 'AUTO']),
  allow_external: z.boolean(),
  analyze: z.boolean(),
});
