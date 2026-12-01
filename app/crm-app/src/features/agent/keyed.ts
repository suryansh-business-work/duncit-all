/**
 * Each item with a key made of its own text: the second of two alike gets a
 * number, so the parts of an answer (which carry no id) keep their place.
 */
export function keyed<T>(
  items: readonly T[],
  textOf: (item: T) => string,
): { key: string; item: T }[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const text = textOf(item);
    const count = (seen.get(text) ?? 0) + 1;
    seen.set(text, count);
    return { key: `${text}#${count}`, item };
  });
}
