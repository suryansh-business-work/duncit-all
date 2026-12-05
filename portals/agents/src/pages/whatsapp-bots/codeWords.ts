import type { DuncitColumnOption, Translate } from '@duncit/table';

/** A server code (a status, a type, a reason) → the key of its words. */
export type CodeKeys = Readonly<Record<string, string>>;

/** Every code as a filter option, with its words. */
export const optionsOf = (keys: CodeKeys, t: Translate): DuncitColumnOption[] => Object.entries(keys).map(([value, key]) => ({ value, label: t(key) }));

/** A code's words; a code the server adds later (or free text) shows as itself. */
export const wordsOf = (keys: CodeKeys, code: string, t: Translate): string => (keys[code] ? t(keys[code]) : code);

/** An option's label by its value; a value no option has shows as itself. */
export const labelOf = (options: readonly DuncitColumnOption[], value: string): string => options.find((option) => option.value === value)?.label ?? value;
