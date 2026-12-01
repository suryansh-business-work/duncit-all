/**
 * Runs `work` on each item one after another, in the items' order, and
 * resolves to the results in that order. For work whose order matters, such
 * as one person's messages stored oldest first or the events of one webhook,
 * where running them side by side would race. Independent work belongs in
 * `Promise.all` instead.
 *
 * A failed item rejects the whole run and stops the items after it, so callers
 * that must keep going catch inside `work`.
 */
export async function inSequence<T, R>(items: readonly T[], work: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  const runFrom = async (index: number): Promise<void> => {
    if (index === items.length) return;
    results.push(await work(items[index], index));
    await runFrom(index + 1);
  };
  await runFrom(0);
  return results;
}

/**
 * The same, for work that may have to stop: each item's work answers whether to
 * carry on, and the items after the first "no" are left alone. Resolves to
 * whether every item was reached.
 */
export async function inSequenceWhile<T>(items: readonly T[], work: (item: T, index: number) => Promise<boolean>): Promise<boolean> {
  const runFrom = async (index: number): Promise<boolean> => {
    if (index === items.length) return true;
    return (await work(items[index], index)) && runFrom(index + 1);
  };
  return runFrom(0);
}
