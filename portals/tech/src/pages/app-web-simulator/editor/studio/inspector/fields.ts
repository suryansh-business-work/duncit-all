import { z } from 'zod';
import { isHexColor } from '@duncit/regex';
import type { Translate } from '@duncit/table';
import type { KeyMap } from '../../../shared/labels';

/** One setting of a thing on the timeline: how it is shown, checked, read from the thing and written back. */

export type FieldValue = string | number | boolean;

/** Names the fields of one form, so a form's values need no type of their own. */
export type FieldValues = Record<string, FieldValue>;

interface Range {
  min: number;
  max: number;
  step: number;
}

type Control = { kind: 'number'; range: Range } | { kind: 'select'; options: KeyMap } | { kind: 'words'; max: number; rows: number } | { kind: 'color' } | { kind: 'switch' };

export interface Field<I> {
  name: string;
  /** A translation key. */
  label: string;
  /** A translation key for what the setting does, where its label does not say. */
  hint?: string;
  control: Control;
  schema: (t: Translate) => z.ZodType;
  read: (item: I) => FieldValue;
  write: (value: FieldValue, item: I) => Partial<I>;
}

export const hinted = <I>(field: Field<I>, hint: string): Field<I> => ({ ...field, hint });

/** An emptied number field is not a zero. */
const typed = (value: unknown): unknown => (value === '' ? undefined : Number(value));

interface NumberOptions<I> {
  range: Range;
  read: (item: I) => number;
  write: (value: number, item: I) => Partial<I>;
}

export function numberField<I>(name: string, label: string, { range, read, write }: NumberOptions<I>): Field<I> {
  return {
    name,
    label,
    control: { kind: 'number', range },
    schema: (t) => {
      const message = t('simulatorEditor.form.range', { vars: { min: range.min, max: range.max } });
      return z.preprocess(typed, z.number({ error: message }).min(range.min, message).max(range.max, message));
    },
    read,
    write: (value, item) => write(Number(value), item),
  };
}

/** A time, written in seconds and kept in milliseconds. */
export function secondsField<I>(name: string, label: string, { minMs, maxMs, read, write }: { minMs: number; maxMs: number } & Omit<NumberOptions<I>, 'range'>): Field<I> {
  return numberField<I>(name, label, {
    range: { min: minMs / 1000, max: maxMs / 1000, step: 0.1 },
    read: (item) => read(item) / 1000,
    write: (value, item) => write(Math.round(value * 1000), item),
  });
}

/** A share of a whole, written in percent and kept from 0 to 1. */
export function percentField<I>(name: string, label: string, { min = 0, max = 100, read, write }: { min?: number; max?: number } & Omit<NumberOptions<I>, 'range'>): Field<I> {
  return numberField<I>(name, label, {
    range: { min, max, step: 1 },
    read: (item) => Math.round(read(item) * 100),
    write: (value, item) => write(value / 100, item),
  });
}

interface TextOptions<I> {
  read: (item: I) => string;
  write: (value: string, item: I) => Partial<I>;
}

export function selectField<I>(name: string, label: string, options: KeyMap, { read, write }: TextOptions<I>): Field<I> {
  return { name, label, control: { kind: 'select', options }, schema: () => z.enum(Object.keys(options)), read, write: (value, item) => write(String(value), item) };
}

/** Words; `required` refuses none at all. */
export function wordsField<I>(name: string, label: string, { max, rows = 1, required = false, read, write }: { max: number; rows?: number; required?: boolean } & TextOptions<I>): Field<I> {
  return {
    name,
    label,
    control: { kind: 'words', max, rows },
    schema: (t) =>
      z
        .string()
        .trim()
        .min(required ? 1 : 0, t('simulatorEditor.form.required'))
        .max(max, t('simulatorEditor.form.tooLong', { vars: { max } })),
    read,
    write: (value, item) => write(String(value), item),
  };
}

export function colorField<I>(name: string, label: string, { read, write }: TextOptions<I>): Field<I> {
  return {
    name,
    label,
    control: { kind: 'color' },
    schema: (t) => z.string().refine((value) => value.length === 7 && isHexColor(value), t('simulatorEditor.form.color')),
    read,
    write: (value, item) => write(String(value), item),
  };
}

export function switchField<I>(name: string, label: string, { read, write }: { read: (item: I) => boolean; write: (value: boolean, item: I) => Partial<I> }): Field<I> {
  return { name, label, control: { kind: 'switch' }, schema: () => z.boolean(), read, write: (value, item) => write(Boolean(value), item) };
}

export const schemaOf = <I>(fields: readonly Field<I>[], t: Translate) => z.object(Object.fromEntries(fields.map((field) => [field.name, field.schema(t)])));

export const valuesOf = <I>(fields: readonly Field<I>[], item: I): FieldValues => Object.fromEntries(fields.map((field) => [field.name, field.read(item)]));

/** Only what the form now says differently from the thing itself, so a rounded number is never written back by another field. */
export function patchOf<I>(fields: readonly Field<I>[], item: I, values: FieldValues): Partial<I> | null {
  const changed = fields.filter((field) => values[field.name] !== field.read(item));
  if (changed.length === 0) return null;
  return changed.reduce<Partial<I>>((patch, field) => ({ ...patch, ...field.write(values[field.name], { ...item, ...patch }) }), {});
}
