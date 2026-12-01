/**
 * Runs `work` on each item one after another, in the items' order. For work
 * where the order shows (files in the order they were picked) or where running
 * side by side would crowd the phone's connection. A failed item stops the ones
 * after it, so a caller that must keep going catches inside `work`.
 */
export async function inSequence<T>(
  items: readonly T[],
  work: (item: T) => Promise<void>,
): Promise<void> {
  const runFrom = async (index: number): Promise<void> => {
    if (index === items.length) return;
    await work(items[index] as T);
    await runFrom(index + 1);
  };
  await runFrom(0);
}
