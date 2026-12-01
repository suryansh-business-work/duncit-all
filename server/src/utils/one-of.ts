/** A check that a text is one of these values, as their own type. */
export function oneOf<T extends string>(values: readonly T[]): (value: string) => value is T {
  const known = new Set<string>(values);
  return (value): value is T => known.has(value);
}
