import { z } from 'zod';
import { GOOGLE_MEET_URL } from '@duncit/regex';

import {
  NOTETAKER_DELIVERY_LIMITS,
  NOTETAKER_MOM_SECTIONS,
  NOTETAKER_NOTES_LANGUAGES,
  makeNotetakerDeliveryRuleSchema,
  toDeliveryRuleValues,
  type NotetakerDeliveryRuleValues,
  type NotetakerStoredDeliveryRule,
} from './notetaker-deliveries';
import type { Translate } from './translate';

/**
 * Duncit Meeting Notetaker: the rules of its three forms — sending the bot to a
 * Google Meet, editing the notes it wrote, and the Tech console's engine
 * settings. The AI, CRM, Onboarding and Employee consoles and the Tech console
 * all render them from @duncit/notetaker. The bounds below are the server's own
 * (`notetakerSettings.service.ts` `settingsInput`, `notetaker.constants.ts`),
 * kept here so the form refuses what the API would.
 */

/** mixed = the language of each phrase is detected, auto = one language for the whole recording, the rest are one spoken language. */
export const NOTETAKER_LANGUAGES = [
  'auto', 'mixed', 'hi', 'en', 'ta', 'te', 'bn', 'mr', 'gu', 'kn', 'ml', 'pa', 'ur',
  // Every other language Whisper writes down.
  'af', 'am', 'ar', 'as', 'az', 'ba', 'be', 'bg', 'bo', 'br', 'bs', 'ca', 'cs', 'cy', 'da', 'de', 'el', 'es', 'et', 'eu', 'fa', 'fi', 'fo', 'fr', 'gl', 'ha', 'haw', 'he', 'hr', 'ht', 'hu', 'hy', 'id', 'is', 'it', 'ja', 'jw', 'ka', 'kk', 'km', 'ko', 'la', 'lb', 'ln', 'lo', 'lt', 'lv', 'mg', 'mi', 'mk', 'mn', 'ms', 'mt', 'my', 'ne', 'nl', 'nn', 'no', 'oc', 'pl', 'ps', 'pt', 'ro', 'ru', 'sa', 'sd', 'si', 'sk', 'sl', 'sn', 'so', 'sq', 'sr', 'su', 'sv', 'sw', 'tg', 'th', 'tk', 'tl', 'tr', 'tt', 'uk', 'uz', 'vi', 'yi', 'yo', 'yue', 'zh',
] as const;
export type NotetakerLanguage = (typeof NOTETAKER_LANGUAGES)[number];

export const NOTETAKER_SOURCE_KEYS = ['AI', 'CRM', 'ONBOARDING', 'EMPLOYEE'] as const;
export type NotetakerSourceKey = (typeof NOTETAKER_SOURCE_KEYS)[number];

export const NOTETAKER_LIMITS = {
  titleMax: 200,
  summaryMax: 10000,
  itemMax: 1000,
  ownerMax: 120,
  dueMax: 120,
  botNameMax: 60,
  consentMessageMax: 500,
} as const;

/** [min, max] of every number on the Tech settings form. */
export const NOTETAKER_SETTINGS_BOUNDS = {
  max_concurrent: [1, 4],
  max_minutes: [5, 240],
  segment_seconds: [60, 900],
  alone_minutes: [1, 60],
  no_show_minutes: [1, 60],
  admission_minutes: [1, 30],
  silence_minutes: [0, 120],
  silence_warning_minutes: [0, 10],
  audio_retention_hours: [0, 2160],
  transcript_retention_days: [0, 3650],
  pause_cpu_percent: [50, 99],
  pause_memory_percent: [50, 99],
  min_free_disk_gb: [5, 500],
  max_queue: [1, 200],
} as const;
export type NotetakerSettingsNumberField = keyof typeof NOTETAKER_SETTINGS_BOUNDS;

const required = (t: Translate) => t('notetaker.validation.required');
const tooLong = (t: Translate, max: number) => t('notetaker.validation.tooLong', { vars: { max } });
const text = (t: Translate, max: number) => z.string().trim().max(max, tooLong(t, max));

// ── Schedule ───────────────────────────────────────────────────────────────

/** now = the bot joins at once; later = at `scheduled_at`. */
export const NOTETAKER_WHEN = ['now', 'later'] as const;

/**
 * Send the bot to a Google Meet, now or at a time. The consent box must be
 * ticked: the person confirms everyone in the meeting is told it is recorded.
 * `now` is the caller's clock, so "in the past" is judged by the same clock the
 * picker shows.
 */
export function makeNotetakerScheduleSchema(t: Translate, now: () => Date = () => new Date()) {
  return z
    .object({
      title: z.string().trim().min(1, required(t)).max(NOTETAKER_LIMITS.titleMax, tooLong(t, NOTETAKER_LIMITS.titleMax)),
      meeting_url: z.string().trim().regex(GOOGLE_MEET_URL, t('notetaker.validation.meetUrl')),
      when: z.enum(NOTETAKER_WHEN),
      // A half-typed picker hands over an Invalid Date, which z.date() refuses with this message.
      scheduled_at: z.date({ error: t('notetaker.validation.when') }).nullable(),
      auto_join: z.boolean(),
      /** '' = the default the Tech console set. */
      language: z.enum(['', ...NOTETAKER_LANGUAGES]),
      consent_confirmed: z.boolean().refine((value) => value, t('notetaker.validation.consent')),
    })
    .superRefine((data, ctx) => {
      if (data.when !== 'later') return;
      const at = data.scheduled_at;
      if (!at) {
        ctx.addIssue({ code: 'custom', path: ['scheduled_at'], message: t('notetaker.validation.when') });
      } else if (at.getTime() <= now().getTime()) {
        ctx.addIssue({ code: 'custom', path: ['scheduled_at'], message: t('notetaker.validation.future') });
      }
    });
}

export type NotetakerScheduleValues = z.infer<ReturnType<typeof makeNotetakerScheduleSchema>>;

export const notetakerScheduleDefaults: NotetakerScheduleValues = {
  title: '',
  meeting_url: '',
  when: 'now',
  scheduled_at: null,
  auto_join: true,
  language: '',
  consent_confirmed: false,
};

/** What a meeting is about, when a host page sends the bot about one record. */
export interface NotetakerScheduleLink {
  kind: 'CRM_LEAD' | 'ONBOARDING_MEETING';
  entity_type: string;
  entity_id: string;
}

/** The `NotetakerScheduleInput` the API takes, from the form's values. */
export function toNotetakerScheduleInput(values: NotetakerScheduleValues, source: NotetakerSourceKey, link?: NotetakerScheduleLink | null) {
  return {
    source,
    title: values.title.trim(),
    meeting_url: values.meeting_url.trim(),
    scheduled_at: values.when === 'later' && values.scheduled_at ? values.scheduled_at.toISOString() : null,
    auto_join: values.auto_join,
    language: values.language || null,
    link_kind: link?.kind ?? null,
    link_entity_type: link ? link.entity_type : null,
    link_entity_id: link?.entity_id ?? null,
    consent_confirmed: values.consent_confirmed,
  };
}

// ── Notes ──────────────────────────────────────────────────────────────────

/** The lists of the notes, in the order the Summary tab shows them. */
export const NOTETAKER_NOTE_LISTS = ['decisions', 'blockers', 'requirements', 'objections', 'commitments', 'follow_ups', 'completed_work', 'outputs'] as const;
export type NotetakerNoteList = (typeof NOTETAKER_NOTE_LISTS)[number];

export interface NotetakerActionItemShape {
  text: string;
  owner: string;
  due: string;
  done: boolean;
}

/** The notes as the API sends and takes them. */
export type NotetakerNotesShape = { summary: string; action_items: NotetakerActionItemShape[] } & Record<NotetakerNoteList, string[]>;

export function makeNotetakerNotesSchema(t: Translate) {
  const line = z.object({ value: text(t, NOTETAKER_LIMITS.itemMax) });
  const lists = Object.fromEntries(NOTETAKER_NOTE_LISTS.map((list) => [list, z.array(line)])) as Record<NotetakerNoteList, z.ZodArray<typeof line>>;
  return z.object({
    summary: text(t, NOTETAKER_LIMITS.summaryMax),
    ...lists,
    action_items: z.array(
      z.object({
        text: z.string().trim().min(1, required(t)).max(NOTETAKER_LIMITS.itemMax, tooLong(t, NOTETAKER_LIMITS.itemMax)),
        owner: text(t, NOTETAKER_LIMITS.ownerMax),
        due: text(t, NOTETAKER_LIMITS.dueMax),
        done: z.boolean(),
      }),
    ),
  });
}

export type NotetakerNotesValues = z.infer<ReturnType<typeof makeNotetakerNotesSchema>>;

const EMPTY_NOTES: NotetakerNotesShape = {
  summary: '',
  action_items: [],
  ...(Object.fromEntries(NOTETAKER_NOTE_LISTS.map((list) => [list, []])) as unknown as Record<NotetakerNoteList, string[]>),
};

/** The form's values for stored notes (none yet = every box empty). Lists become rows, as a field array needs. */
export function toNotetakerNotesValues(notes: NotetakerNotesShape | null | undefined): NotetakerNotesValues {
  const source = notes ?? EMPTY_NOTES;
  const lists = Object.fromEntries(NOTETAKER_NOTE_LISTS.map((list) => [list, source[list].map((value) => ({ value }))])) as Record<NotetakerNoteList, { value: string }[]>;
  return {
    summary: source.summary,
    ...lists,
    action_items: source.action_items.map(({ text: itemText, owner, due, done }) => ({ text: itemText, owner, due, done })),
  };
}

/** The `NotetakerNotesInput` the API takes. A row left empty is dropped, not saved as a blank line. */
export function toNotetakerNotesInput(values: NotetakerNotesValues): NotetakerNotesShape {
  const lists = Object.fromEntries(
    NOTETAKER_NOTE_LISTS.map((list) => [list, values[list].map((row) => row.value.trim()).filter((value) => value !== '')]),
  ) as Record<NotetakerNoteList, string[]>;
  return {
    summary: values.summary.trim(),
    ...lists,
    action_items: values.action_items.map((item) => ({ text: item.text.trim(), owner: item.owner.trim(), due: item.due.trim(), done: item.done })),
  };
}

// ── Tech settings ──────────────────────────────────────────────────────────

export function makeNotetakerSettingsSchema(t: Translate) {
  const bounded = ([min, max]: readonly [number, number]) =>
    z.coerce
      .number({ error: t('notetaker.validation.number', { vars: { min, max } }) })
      .int(t('notetaker.validation.number', { vars: { min, max } }))
      .min(min, t('notetaker.validation.number', { vars: { min, max } }))
      .max(max, t('notetaker.validation.number', { vars: { min, max } }));
  const numbers = Object.fromEntries(Object.entries(NOTETAKER_SETTINGS_BOUNDS).map(([field, range]) => [field, bounded(range)])) as Record<
    NotetakerSettingsNumberField,
    ReturnType<typeof bounded>
  >;
  const deliveryRule = makeNotetakerDeliveryRuleSchema(t);
  return z.object({
    enabled: z.boolean(),
    sources: z.array(
      z.object({
        source: z.enum(NOTETAKER_SOURCE_KEYS),
        enabled: z.boolean(),
        bot_name: z.string().trim().min(1, required(t)).max(NOTETAKER_LIMITS.botNameMax, tooLong(t, NOTETAKER_LIMITS.botNameMax)),
        /** '' = follow the engine's default language. */
        language: z.enum(['', ...NOTETAKER_LANGUAGES]),
        notes_language: z.enum(NOTETAKER_NOTES_LANGUAGES),
        /** '' = follow the engine's chat line. */
        consent_message: text(t, NOTETAKER_LIMITS.consentMessageMax),
        mom_sections: z.array(z.enum(NOTETAKER_MOM_SECTIONS)).min(1, t('notetaker.validation.sections')),
        deliveries: z.array(deliveryRule).max(NOTETAKER_DELIVERY_LIMITS.rulesMax, t('notetaker.validation.rules.tooMany', { vars: { max: NOTETAKER_DELIVERY_LIMITS.rulesMax } })),
      }),
    ),
    ...numbers,
    default_language: z.enum(NOTETAKER_LANGUAGES),
    consent_message: z.string().trim().min(1, required(t)).max(NOTETAKER_LIMITS.consentMessageMax, tooLong(t, NOTETAKER_LIMITS.consentMessageMax)),
    silence_message: text(t, NOTETAKER_LIMITS.consentMessageMax),
    /** '' = every Super Admin is told. */
    alert_email: z.union([z.literal(''), z.email(t('notetaker.validation.email'))]),
  });
}

/** What the form holds: numbers as the boxes typed them. */
export type NotetakerSettingsValues = z.input<ReturnType<typeof makeNotetakerSettingsSchema>>;
/** What it gives back: numbers as numbers — exactly `NotetakerSettingsInput`. */
export type NotetakerSettingsOutput = z.output<ReturnType<typeof makeNotetakerSettingsSchema>>;

/** The settings as the API returns them (`NotetakerSettings`). */
export type NotetakerStoredSettings = Record<NotetakerSettingsNumberField, number> & {
  enabled: boolean;
  sources: ReadonlyArray<{
    source: NotetakerSourceKey;
    enabled: boolean;
    bot_name: string;
    language: string;
    notes_language: string;
    consent_message: string;
    mom_sections: readonly string[];
    deliveries: readonly NotetakerStoredDeliveryRule[];
  }>;
  default_language: string;
  consent_message: string;
  silence_message: string;
  alert_email: string;
};

const isLanguage = (value: string): value is NotetakerLanguage => (NOTETAKER_LANGUAGES as readonly string[]).includes(value);
const isNotesLanguage = (value: string): value is (typeof NOTETAKER_NOTES_LANGUAGES)[number] => (NOTETAKER_NOTES_LANGUAGES as readonly string[]).includes(value);
const isSection = (value: string): value is (typeof NOTETAKER_MOM_SECTIONS)[number] => (NOTETAKER_MOM_SECTIONS as readonly string[]).includes(value);

/** The stored settings the form opens on. A language the form does not offer opens as auto. */
export function toNotetakerSettingsValues(settings: NotetakerStoredSettings): NotetakerSettingsValues {
  const numbers = Object.fromEntries(Object.keys(NOTETAKER_SETTINGS_BOUNDS).map((field) => [field, settings[field as NotetakerSettingsNumberField]])) as Record<
    NotetakerSettingsNumberField,
    number
  >;
  return {
    enabled: settings.enabled,
    sources: settings.sources.map((row) => ({
      source: row.source,
      enabled: row.enabled,
      bot_name: row.bot_name,
      language: isLanguage(row.language) ? row.language : '',
      notes_language: isNotesLanguage(row.notes_language) ? row.notes_language : 'same',
      consent_message: row.consent_message,
      mom_sections: row.mom_sections.filter(isSection),
      deliveries: row.deliveries.map(toDeliveryRuleValues),
    })),
    ...numbers,
    default_language: isLanguage(settings.default_language) ? settings.default_language : 'auto',
    consent_message: settings.consent_message,
    silence_message: settings.silence_message,
    alert_email: settings.alert_email,
  };
}
