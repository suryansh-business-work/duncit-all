import type { WxSection, WxValues } from './types';

/** Reading a component's values, whatever the server sent for them. */

export const text = (values: WxValues, key: string): string => {
  const value = values[key];
  return typeof value === 'string' ? value.trim() : '';
};

export const flag = (values: WxValues, key: string): boolean => values[key] === true;

export function texts(values: WxValues, key: string): string[] {
  const value: unknown = values[key];
  return Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : [];
}

const isSection = (value: unknown): value is WxSection => typeof value === 'object' && value !== null && 'heading' in value;

export function sections(values: WxValues): WxSection[] {
  const value: unknown = values.sections;
  return Array.isArray(value) ? value.filter(isSection) : [];
}

/** One of the known words, else the one a component starts with (the first). */
export function choice<T extends string>(values: WxValues, key: string, options: readonly [T, ...T[]]): T {
  const value = values[key];
  return options.find((option) => option === value) ?? options[0];
}
