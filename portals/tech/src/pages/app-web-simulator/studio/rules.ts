import { z } from 'zod';

/** A number field holds text; this says whether it is the text of a number in a range. */
function isNumberBetween(text: string, min: number, max: number, whole: boolean): boolean {
  const value = Number(text);
  return text.trim() !== '' && value >= min && value <= max && (!whole || Number.isInteger(value));
}

export const wholeNumber = (min: number, max: number, message: string) =>
  z.string().refine((text) => isNumberBetween(text, min, max, true), message);

/** The number a checked field holds; null when it was left empty. */
export const numberOrNull = (text: string): number | null => (text.trim() === '' ? null : Number(text));

/** The text a number field shows for a saved number. */
export const numberText = (value: number | null | undefined): string => (typeof value === 'number' ? String(value) : '');

/** Whether an optional number field may be sent: empty, or a number in the range. */
export const isOptionalNumber = (text: string, min: number, max: number, whole: boolean): boolean =>
  text.trim() === '' || isNumberBetween(text, min, max, whole);
