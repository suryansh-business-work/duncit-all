import { z } from 'zod';
import { MAX_REASON, MIN_REASON } from '../reason-form';

/** One setting in a group: a whole number, a decimal or a switch, with its bounds. */
export interface SettingSpec {
  name: string;
  /** Translated. */
  label: string;
  hint?: string;
  kind: 'int' | 'float' | 'boolean';
  min?: number;
  max?: number;
  step?: number;
}

export type SettingsValues = Record<string, number | boolean | string> & { reason: string };

export interface SettingsMessages {
  /** Takes {min} and {max} already filled in by the caller's translator. */
  range: (min: number, max: number) => string;
  whole: string;
  reasonRequired: string;
  reasonTooLong: string;
}

const numberRule = (spec: SettingSpec, messages: SettingsMessages) => {
  const min = spec.min ?? 0;
  const max = spec.max ?? Number.MAX_SAFE_INTEGER;
  let rule = z.number({ error: messages.range(min, max) }).min(min, messages.range(min, max)).max(max, messages.range(min, max));
  if (spec.kind === 'int') rule = rule.int(messages.whole);
  return rule;
};

/** A schema for a group of settings, each bounded the way the server bounds it, plus the reason the history keeps. */
export function settingsSchema(specs: readonly SettingSpec[], messages: SettingsMessages): z.ZodType<SettingsValues, SettingsValues> {
  const shape: Record<string, z.ZodType> = {
    reason: z.string().trim().min(MIN_REASON, messages.reasonRequired).max(MAX_REASON, messages.reasonTooLong),
  };
  for (const spec of specs) shape[spec.name] = spec.kind === 'boolean' ? z.boolean() : numberRule(spec, messages);
  // The shape is built from the specs at run time, so its static type is a plain record; the specs guarantee the values.
  return z.object(shape) as unknown as z.ZodType<SettingsValues, SettingsValues>;
}

/** The form's starting values: the current settings, and no reason yet. */
export function settingsDefaults(specs: readonly SettingSpec[], current: Readonly<Record<string, unknown>>): SettingsValues {
  const values: SettingsValues = { reason: '' };
  for (const spec of specs) {
    const value = current[spec.name];
    if (spec.kind === 'boolean') values[spec.name] = value === true;
    else values[spec.name] = typeof value === 'number' ? value : Number.NaN;
  }
  return values;
}

/** Only the settings that changed, so an untouched value is never re-sent. */
export function changedSettings(specs: readonly SettingSpec[], current: Readonly<Record<string, unknown>>, values: SettingsValues): Record<string, number | boolean> {
  const changed: Record<string, number | boolean> = {};
  for (const spec of specs) {
    const value = values[spec.name];
    if ((typeof value === 'number' || typeof value === 'boolean') && value !== current[spec.name]) changed[spec.name] = value;
  }
  return changed;
}
