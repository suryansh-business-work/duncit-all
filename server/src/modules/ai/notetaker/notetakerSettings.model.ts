import { Schema, model, type Types } from 'mongoose';
import {
  DEFAULT_BOT_NAMES,
  MOM_SECTIONS,
  NOTETAKER_SOURCES,
  type DeliveryChannel,
  type DeliveryContent,
  type DeliverySchedule,
  type DeliveryTrigger,
  type MomSection,
  type NotetakerSource,
  NOTES_LANGUAGES,
} from './notetaker.constants';

export type NotesLanguage = (typeof NOTES_LANGUAGES)[number];

/** One standing instruction: send this much of a meeting's notes to these people, on this channel, at this moment. */
export interface NotetakerDeliveryRule {
  id: string;
  label: string;
  enabled: boolean;
  channel: DeliveryChannel;
  content: DeliveryContent;
  /** Email addresses, Slack channels (id or #name) or WhatsApp numbers (country code, digits only), by channel. */
  targets: string[];
  /** Email only: the person who owns the meeting is a recipient too. */
  include_owner: boolean;
  trigger: DeliveryTrigger;
  schedule: DeliverySchedule;
  delay_minutes: number;
  /** HH:mm in the app's time zone, for schedule AT_TIME. */
  at_time: string;
  /** WhatsApp only: the approved template (campaign) from the Communications portal. */
  whatsapp_campaign: string;
}

export interface NotetakerSourceSetting {
  source: NotetakerSource;
  enabled: boolean;
  bot_name: string;
  /** What this console's meetings are spoken in; blank follows the engine default. */
  language: string;
  notes_language: NotesLanguage;
  /** What the bot says in the call's chat; blank follows the engine message. */
  consent_message: string;
  /** The sections its minutes of meeting hold. */
  mom_sections: MomSection[];
  deliveries: NotetakerDeliveryRule[];
}

export interface NotetakerSettingsValues {
  enabled: boolean;
  sources: NotetakerSourceSetting[];
  max_concurrent: number;
  max_minutes: number;
  segment_seconds: number;
  alone_minutes: number;
  /** How long, from the meeting time, the bot waits for a first person. */
  no_show_minutes: number;
  /** How long, from the meeting time, the bot waits to be let in. */
  admission_minutes: number;
  /** Leave after this much silence; 0 turns the rule off. */
  silence_minutes: number;
  silence_warning_minutes: number;
  silence_message: string;
  /** Who hears that the sign-in is gone; blank means every Super Admin. */
  alert_email: string;
  audio_retention_hours: number;
  transcript_retention_days: number;
  pause_cpu_percent: number;
  pause_memory_percent: number;
  min_free_disk_gb: number;
  max_queue: number;
  default_language: string;
  consent_message: string;
}

/**
 * Off until Tech turns it on; one meeting at a time on the shared VPS; audio
 * kept 30 days. Every value is editable in Tech › Notetaker.
 */
export const NOTETAKER_DEFAULTS: NotetakerSettingsValues = {
  enabled: false,
  sources: NOTETAKER_SOURCES.map((source) => ({
    source,
    enabled: true,
    bot_name: DEFAULT_BOT_NAMES[source],
    language: '',
    notes_language: 'same',
    consent_message: '',
    mom_sections: [...MOM_SECTIONS],
    deliveries: [],
  })),
  max_concurrent: 1,
  max_minutes: 120,
  segment_seconds: 300,
  alone_minutes: 3,
  no_show_minutes: 15,
  admission_minutes: 15,
  silence_minutes: 15,
  silence_warning_minutes: 1,
  silence_message: 'Nobody has spoken for a while, so the note taker will leave in a minute. Say something to keep it in the call.',
  alert_email: '',
  audio_retention_hours: 720,
  transcript_retention_days: 180,
  pause_cpu_percent: 85,
  pause_memory_percent: 90,
  min_free_disk_gb: 20,
  max_queue: 20,
  default_language: 'mixed',
  consent_message:
    'Hi everyone, this is the Duncit note taker. This meeting is being recorded and transcribed so the team can keep notes. Please tell the host if you do not agree.',
};

export interface NotetakerSettingsDoc {
  key: string;
  values: Partial<NotetakerSettingsValues>;
  updated_by: string;
  updated_at: Date;
  /** The sign-in alert was sent; cleared once signed in again. */
  login_alerted_at: Date | null;
}

const settingsSchema = new Schema<NotetakerSettingsDoc>(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    values: { type: Schema.Types.Mixed, default: {} },
    updated_by: { type: String, default: '' },
    login_alerted_at: { type: Date, default: null },
  },
  { collection: 'notetaker_settings', minimize: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const NotetakerSettingsModel = model<NotetakerSettingsDoc>('NotetakerSettings', settingsSchema);

/** A person's Google Calendar, read so the bot can go to their Meet meetings on its own. */
export interface NotetakerCalendarFields {
  user_id: Types.ObjectId;
  email: string;
  /** Sealed (social.tokens sealToken); never returned. */
  refresh_token: string;
  /** The consoles whose bot joins this person's calendar meetings on its own. */
  auto_join_sources: NotetakerSource[];
  last_synced_at: Date | null;
  last_error: string;
}

const calendarSchema = new Schema<NotetakerCalendarFields>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    email: { type: String, default: '' },
    refresh_token: { type: String, required: true },
    auto_join_sources: { type: [String], enum: NOTETAKER_SOURCES, default: [] },
    last_synced_at: { type: Date, default: null },
    last_error: { type: String, default: '' },
  },
  { collection: 'notetaker_calendars', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const NotetakerCalendarModel = model<NotetakerCalendarFields>('NotetakerCalendar', calendarSchema);
