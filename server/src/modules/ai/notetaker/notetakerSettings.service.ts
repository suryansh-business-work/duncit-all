import { z } from 'zod';
import { validate } from '@utils/validate';
import { LANGUAGES, MOM_SECTIONS, NOTES_LANGUAGES, NOTETAKER_SOURCES, type NotetakerSource } from './notetaker.constants';
import { deliveryRulesInput, whatsappNumber } from './notetaker.delivery.rules';
import { NOTETAKER_DEFAULTS, NotetakerSettingsModel, type NotetakerSettingsValues, type NotetakerSourceSetting } from './notetakerSettings.model';

const int = (min: number, max: number) => z.number().int().min(min).max(max);

export const settingsInput = z.object({
  enabled: z.boolean(),
  sources: z
    .array(
      z.object({
        source: z.enum(NOTETAKER_SOURCES),
        enabled: z.boolean(),
        bot_name: z.string().trim().min(1).max(60),
        // The deeper settings are optional: a client that does not send them leaves what is saved as it is.
        language: z.union([z.literal(''), z.enum(LANGUAGES)]).optional(),
        notes_language: z.enum(NOTES_LANGUAGES).optional(),
        consent_message: z.string().trim().max(500).optional(),
        mom_sections: z
          .array(z.enum(MOM_SECTIONS))
          .min(1, 'Keep at least one section in the minutes of meeting.')
          .refine((rows) => new Set(rows).size === rows.length, 'Each section may appear once.')
          .optional(),
        deliveries: deliveryRulesInput.optional(),
      })
    )
    .refine((rows) => new Set(rows.map((row) => row.source)).size === rows.length, 'Each console may appear once.'),
  max_concurrent: int(1, 4),
  max_minutes: int(5, 240),
  segment_seconds: int(60, 900),
  alone_minutes: int(1, 60),
  // Optional for the same reason as the console rows' deeper settings.
  no_show_minutes: int(1, 60).optional(),
  admission_minutes: int(1, 30).optional(),
  silence_minutes: int(0, 120).optional(),
  silence_warning_minutes: int(0, 10).optional(),
  silence_message: z.string().trim().max(500).optional(),
  alert_email: z.union([z.literal(''), z.email('Enter an email address, or leave it empty.')]).optional(),
  audio_retention_hours: int(0, 2160),
  transcript_retention_days: int(0, 3650),
  pause_cpu_percent: int(50, 99),
  pause_memory_percent: int(50, 99),
  min_free_disk_gb: int(5, 500),
  max_queue: int(1, 200),
  default_language: z.enum(LANGUAGES),
  consent_message: z.string().trim().min(1).max(500),
});

/** Stored values over the defaults; a console missing from the stored list keeps its default row, and a row saved before the deeper settings existed keeps their defaults. */
function merged(stored: Partial<NotetakerSettingsValues> | undefined): NotetakerSettingsValues {
  const values = { ...NOTETAKER_DEFAULTS, ...stored };
  const sources = NOTETAKER_DEFAULTS.sources.map((fallback) => ({ ...fallback, ...values.sources.find((row) => row.source === fallback.source) }));
  return { ...values, sources };
}

const sent = <T extends object>(values: T): Partial<T> => Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as Partial<T>;

/** A saved row: what was sent over what is already saved for that console, WhatsApp numbers kept as digits. */
function savedRow(input: z.infer<typeof settingsInput>['sources'][number], current: NotetakerSourceSetting): NotetakerSourceSetting {
  const row: NotetakerSourceSetting = { ...current, ...sent(input) };
  return { ...row, deliveries: row.deliveries.map((rule) => ({ ...rule, targets: rule.channel === 'WHATSAPP' ? rule.targets.map(whatsappNumber) : rule.targets })) };
}

export const notetakerSettingsService = {
  async get(): Promise<NotetakerSettingsValues & { updated_at: Date | null }> {
    const doc = await NotetakerSettingsModel.findOne({ key: 'default' }).lean();
    return { ...merged(doc?.values), updated_at: doc?.updated_at ?? null };
  },

  async update(raw: unknown, by: string) {
    const input = await validate(settingsInput, raw);
    const { updated_at: _updatedAt, ...current } = await this.get();
    const sources = input.sources.map((row) => savedRow(row, current.sources[NOTETAKER_SOURCES.indexOf(row.source)]));
    const values = { ...current, ...sent(input), sources };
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
