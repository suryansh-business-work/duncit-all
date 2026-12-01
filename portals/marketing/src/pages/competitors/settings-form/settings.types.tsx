import { z } from 'zod';
import { fallbackT, type Translate } from '@duncit/shell';
import { SETTING_LIMITS, WEIGHT_MAX } from '../limits';
import { DIMENSIONS, type Dimension, type NumberSetting, type Settings, type SwitchSetting, type WeightRow } from '../types';

/** A whole number as the text field holds it, read as a number on submit. */
const whole = (t: Translate, min: number, max: number) =>
  z
    .string()
    .trim()
    .refine((value) => value !== '' && Number.isInteger(Number(value)), t('marketing.competitors.form.wholeNumber'))
    .transform(Number)
    .pipe(z.number().min(min, t('marketing.competitors.form.atLeast', { vars: { min: String(min) } })).max(max, t('marketing.competitors.form.atMost', { vars: { max: String(max) } })));

/** Which settings one section of the page holds. */
export interface SectionKeys {
  switches: readonly SwitchSetting[];
  numbers: readonly NumberSetting[];
}

/** The fields of a section: switches as they are, numbers as they are typed. */
export interface SectionValues {
  switches: Partial<Record<SwitchSetting, boolean>>;
  numbers: Partial<Record<NumberSetting, string>>;
}

const pickFrom = <K extends string, V>(keys: readonly K[], value: (key: K) => V) => Object.fromEntries(keys.map((key) => [key, value(key)])) as Record<K, V>;

export const sectionSchema = (keys: SectionKeys, t: Translate = fallbackT) =>
  z.object({
    switches: z.object(pickFrom(keys.switches, () => z.boolean())),
    numbers: z.object(pickFrom(keys.numbers, (key) => whole(t, SETTING_LIMITS[key].min, SETTING_LIMITS[key].max))),
  });

export interface SectionOutput {
  switches: Partial<Record<SwitchSetting, boolean>>;
  numbers: Partial<Record<NumberSetting, number>>;
}

export const toSectionValues = (settings: Settings, keys: SectionKeys): SectionValues => ({
  switches: pickFrom(keys.switches, (key) => settings[key]),
  numbers: pickFrom(keys.numbers, (key) => String(settings[key])),
});

/** Only this section's settings are sent: the rest stay as they are. */
export const toSettingsInput = ({ switches, numbers }: SectionOutput) => ({ ...switches, ...numbers });

export type WeightValues = Record<Dimension, string>;

export const weightsSchema = (t: Translate = fallbackT) =>
  z
    .object(pickFrom(DIMENSIONS, () => whole(t, 0, WEIGHT_MAX)))
    .refine((weights) => Object.values(weights).some((weight) => weight > 0), { message: t('marketing.competitors.form.weightNeeded'), path: [DIMENSIONS[0]] });

export type WeightOutput = Record<Dimension, number>;

export const toWeightValues = (weights: readonly WeightRow[]): WeightValues => pickFrom(DIMENSIONS, (key) => String(weights.find((row) => row.key === key)?.weight ?? 0));

export const toWeightRows = (weights: WeightOutput): WeightRow[] => DIMENSIONS.map((key) => ({ key, weight: weights[key] }));

export interface SettingsFormProps {
  settings: Settings;
  keys: SectionKeys;
  /** Fields shown but not editable, and no Save: an editor's view. */
  readOnly: boolean;
  busy: boolean;
  onSubmit: (input: Record<string, unknown>) => Promise<boolean>;
}

export interface WeightsFormProps {
  weights: readonly WeightRow[];
  readOnly: boolean;
  busy: boolean;
  onSubmit: (weights: WeightRow[]) => Promise<boolean>;
}
