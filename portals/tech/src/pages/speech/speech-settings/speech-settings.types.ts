import { z } from 'zod';
import type { SettingsView } from '../queries';
import type { Translate } from '../shared';

/** The same rules the server holds (speechSettings.schema.ts). */
export const RANGES = {
  beam_size: [1, 10],
  chunk_minutes: [1, 30],
  idle_unload_minutes: [0, 1440],
  cpu_pause_percent: [20, 100],
  memory_pause_percent: [20, 100],
  transcript_retention_days: [0, 3650],
  job_retention_days: [0, 3650],
} as const;
const MAX_VOCABULARY = 500;

function whole(t: Translate, [min, max]: readonly [number, number]) {
  const message = t('speech.settings.whole', { vars: { min, max } });
  return z.coerce.number({ error: message }).int(message).min(min, message).max(max, message);
}

/** "hi, en" as codes; what is not two or three letters is refused as a whole. */
export const codesOf = (text: string): string[] =>
  text
    .split(',')
    .map((code) => code.trim().toLowerCase())
    .filter(Boolean);

const isCode = (code: string) => code.length >= 2 && code.length <= 3 && [...code].every((ch) => ch >= 'a' && ch <= 'z');

export function makeSpeechSettingsSchema(t: Translate) {
  return z.object({
    beam_size: whole(t, RANGES.beam_size),
    chunk_minutes: whole(t, RANGES.chunk_minutes),
    idle_unload_minutes: whole(t, RANGES.idle_unload_minutes),
    cpu_pause_percent: whole(t, RANGES.cpu_pause_percent),
    memory_pause_percent: whole(t, RANGES.memory_pause_percent),
    transcript_retention_days: whole(t, RANGES.transcript_retention_days),
    job_retention_days: whole(t, RANGES.job_retention_days),
    denoise: z.boolean(),
    redact_sensitive: z.boolean(),
    vocabulary: z.string().trim().max(MAX_VOCABULARY, t('speech.settings.textLimit', { vars: { max: MAX_VOCABULARY } })),
    languages: z.string().refine((text) => codesOf(text).every(isCode), { error: t('speech.settings.codes') }),
    weights: z
      .array(whole(t, [0, 100]))
      .refine((rows) => rows.reduce((sum, weight) => sum + weight, 0) === 100, { error: t('speech.settings.criteriaTotal', { vars: { total: '' } }) }),
  });
}

export type SpeechSettingsValues = z.output<ReturnType<typeof makeSpeechSettingsSchema>>;

export const valuesOf = (settings: SettingsView): SpeechSettingsValues => ({
  beam_size: settings.engine.beam_size,
  chunk_minutes: settings.engine.chunk_minutes,
  idle_unload_minutes: settings.engine.idle_unload_minutes,
  cpu_pause_percent: settings.engine.cpu_pause_percent,
  memory_pause_percent: settings.engine.memory_pause_percent,
  denoise: settings.engine.denoise,
  transcript_retention_days: settings.transcript_retention_days,
  job_retention_days: settings.job_retention_days,
  redact_sensitive: settings.redact_sensitive,
  vocabulary: settings.vocabulary,
  languages: settings.candidate_languages.join(', '),
  weights: settings.criteria.map((row) => row.weight),
});

/** What is sent: the form's values over everything the form does not show. */
export const inputOf = (settings: SettingsView, values: SpeechSettingsValues) => ({
  provider_priority: settings.provider_priority,
  vocabulary: values.vocabulary,
  candidate_languages: codesOf(values.languages),
  transcript_retention_days: values.transcript_retention_days,
  job_retention_days: values.job_retention_days,
  redact_sensitive: values.redact_sensitive,
  engine: {
    beam_size: values.beam_size,
    chunk_minutes: values.chunk_minutes,
    denoise: values.denoise,
    cpu_pause_percent: values.cpu_pause_percent,
    memory_pause_percent: values.memory_pause_percent,
    idle_unload_minutes: values.idle_unload_minutes,
  },
  criteria: settings.criteria.map(({ key, label, guidance, needs_speakers }, index) => ({ key, label, guidance, needs_speakers, weight: values.weights[index] })),
});
