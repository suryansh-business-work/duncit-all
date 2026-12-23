import { Schema, model, type Types } from 'mongoose';
import { DEFAULT_BOT_NAMES, NOTETAKER_SOURCES, type NotetakerSource } from './notetaker.constants';

export interface NotetakerSourceSetting {
  source: NotetakerSource;
  enabled: boolean;
  bot_name: string;
}

export interface NotetakerSettingsValues {
  enabled: boolean;
  sources: NotetakerSourceSetting[];
  max_concurrent: number;
  max_minutes: number;
  segment_seconds: number;
  alone_minutes: number;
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
 * gone as soon as it is transcribed. Every value is editable in Tech › Notetaker.
 */
export const NOTETAKER_DEFAULTS: NotetakerSettingsValues = {
  enabled: false,
  sources: NOTETAKER_SOURCES.map((source) => ({ source, enabled: true, bot_name: DEFAULT_BOT_NAMES[source] })),
  max_concurrent: 1,
  max_minutes: 120,
  segment_seconds: 300,
  alone_minutes: 5,
  audio_retention_hours: 0,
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
}

const settingsSchema = new Schema<NotetakerSettingsDoc>(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    values: { type: Schema.Types.Mixed, default: {} },
    updated_by: { type: String, default: '' },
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
