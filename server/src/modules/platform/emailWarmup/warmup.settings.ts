import { randomInt } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { CLOCK_TIME, LIMITS, TAG_LENGTH, WARMUP_LANGUAGES } from './warmup.constants';
import { WarmupSettingsModel, type IWarmupSettings } from './warmup.model';

/** The warm-up settings record: one per install, created with the defaults on first read. */

const TAG_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Random letters and digits (no look-alikes) — what the pool searches its mailboxes for. */
export function newTag(): string {
  let tag = '';
  for (let i = 0; i < TAG_LENGTH; i += 1) tag += TAG_ALPHABET[randomInt(TAG_ALPHABET.length)];
  return tag;
}

export async function getSettings(): Promise<IWarmupSettings> {
  const doc = await WarmupSettingsModel.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { key: 'default', tag: newTag() } },
    { upsert: true, new: true }
  ).lean<IWarmupSettings>();
  return doc;
}

export interface SettingsInput {
  start_per_day: number;
  ramp_per_day: number;
  max_per_day: number;
  reply_rate: number;
  weekdays_only: boolean;
  window_start: string;
  window_end: string;
  timezone: string;
  label_name: string;
  languages: string[];
  pause_failure_rate: number;
}

const invalid = (field: string, message: string) =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });

function isTimezone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

const wholeIn = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;

/** Every rule the console's form applies, checked again here: a mutation can be sent by hand. */
export function validateSettings(input: SettingsInput): void {
  if (!wholeIn(input.start_per_day, 1, LIMITS.per_day_max)) throw invalid('start_per_day', `Start with 1 to ${LIMITS.per_day_max} emails a day.`);
  if (!wholeIn(input.ramp_per_day, 0, LIMITS.ramp_max)) throw invalid('ramp_per_day', `Add 0 to ${LIMITS.ramp_max} emails a day.`);
  if (!wholeIn(input.max_per_day, input.start_per_day, LIMITS.per_day_max)) {
    throw invalid('max_per_day', `The daily maximum must be between the starting number and ${LIMITS.per_day_max}.`);
  }
  if (!wholeIn(input.reply_rate, 0, LIMITS.reply_rate_max)) throw invalid('reply_rate', 'The reply rate is a percentage, 0 to 100.');
  if (!wholeIn(input.pause_failure_rate, 1, LIMITS.failure_rate_max)) {
    throw invalid('pause_failure_rate', `Pause between 1% and ${LIMITS.failure_rate_max}% failed sends.`);
  }
  if (!CLOCK_TIME.test(input.window_start)) throw invalid('window_start', 'Use a time like 09:00.');
  if (!CLOCK_TIME.test(input.window_end)) throw invalid('window_end', 'Use a time like 19:00.');
  if (input.window_end <= input.window_start) throw invalid('window_end', 'The window must end after it starts.');
  if (!isTimezone(input.timezone)) throw invalid('timezone', 'Pick a time zone from the list.');
  const label = input.label_name.trim();
  if (label.length < 2 || label.length > 40) throw invalid('label_name', 'The Gmail label needs 2 to 40 characters.');
  if (!input.languages.length || input.languages.some((l) => !(WARMUP_LANGUAGES as readonly string[]).includes(l))) {
    throw invalid('languages', 'Pick at least one language.');
  }
}

export async function updateSettings(input: SettingsInput, actorId: string): Promise<IWarmupSettings> {
  validateSettings(input);
  await getSettings();
  const doc = await WarmupSettingsModel.findOneAndUpdate(
    { key: 'default' },
    { $set: { ...input, label_name: input.label_name.trim(), updated_by: new Types.ObjectId(actorId) } },
    { new: true }
  ).lean<IWarmupSettings>();
  logs.server.info('email-warmup', 'settings-update', { by: actorId });
  return doc as IWarmupSettings;
}

/** A new tag for new mail. Mail already sent keeps its own tag and is still looked for. */
export async function regenerateTag(actorId: string): Promise<IWarmupSettings> {
  await getSettings();
  const doc = await WarmupSettingsModel.findOneAndUpdate(
    { key: 'default' },
    { $set: { tag: newTag(), updated_by: new Types.ObjectId(actorId) } },
    { new: true }
  ).lean<IWarmupSettings>();
  logs.server.info('email-warmup', 'tag-regenerate', { by: actorId });
  return doc as IWarmupSettings;
}
