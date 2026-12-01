/** A list's items with the place each one holds and a key made of it: a parsed body never reorders. */
export const keyed = <T>(items: readonly T[]): { key: string; place: number; item: T }[] =>
  items.map((item, place) => ({ key: `at-${place}`, place, item }));
