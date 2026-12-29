import type { SelectOption } from './SelectSheet';

/** Whether a typed search finds this option by its name, value or trailing text. */
export const matchesOption = (option: SelectOption, query: string) => {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    option.label.toLowerCase().includes(q) ||
    option.value.toLowerCase().includes(q) ||
    (option.hint ?? '').toLowerCase().includes(q)
  );
};
