import { z } from 'zod';
import { validate } from '@utils/validate';
import { LANGUAGES, NOTETAKER_SOURCES, type NotetakerSource } from './notetaker.constants';
import { NOTETAKER_DEFAULTS, NotetakerSettingsModel, type NotetakerSettingsValues } from './notetakerSettings.model';

const int = (min: number, max: number) => z.number().int().min(min).max(max);

export const settingsInput = z.object({
  enabled: z.boolean(),
  sources: z
    .array(z.object({ source: z.enum(NOTETAKER_SOURCES), enabled: z.boolean(), bot_name: z.string().trim().min(1).max(60) }))
    .refine((rows) => new Set(rows.map((row) => row.source)).size === rows.length, 'Each console may appear once.'),
  max_concurrent: int(1, 4),
  max_minutes: int(5, 240),
  segment_seconds: int(60, 900),
  alone_minutes: int(1, 60),
  audio_retention_hours: int(0, 168),
  transcript_retention_days: int(0, 3650),
  pause_cpu_percent: int(50, 99),
  pause_memory_percent: int(50, 99),
  min_free_disk_gb: int(5, 500),
  max_queue: int(1, 200),
  default_language: z.enum(LANGUAGES),
  consent_message: z.string().trim().min(1).max(500),
});

/** Stored values over the defaults; a console missing from the stored list keeps its default row. */
function merged(stored: Partial<NotetakerSettingsValues> | undefined): NotetakerSettingsValues {
  const values = { ...NOTETAKER_DEFAULTS, ...stored };
  const sources = NOTETAKER_DEFAULTS.sources.map((fallback) => values.sources.find((row) => row.source === fallback.source) ?? fallback);
  return { ...values, sources };
}

export const notetakerSettingsService = {
  async get(): Promise<NotetakerSettingsValues & { updated_at: Date | null }> {
    const doc = await NotetakerSettingsModel.findOne({ key: 'default' }).lean();
    return { ...merged(doc?.values), updated_at: doc?.updated_at ?? null };
  },

  async update(raw: unknown, by: string) {
    const values = await validate(settingsInput, raw);
    await NotetakerSettingsModel.updateOne({ key: 'default' }, { $set: { values, updated_by: by } }, { upsert: true });
    return this.get();
  },

  /** The console's row: whether it is on, and the bot's name in it. */
  async source(source: NotetakerSource) {
    const settings = await this.get();
    // merged() keeps every console, in NOTETAKER_SOURCES order.
    const row = settings.sources[NOTETAKER_SOURCES.indexOf(source)];
    return { settings, row, on: settings.enabled && row.enabled };
  },
};
