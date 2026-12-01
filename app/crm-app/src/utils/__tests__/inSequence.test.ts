import { inSequence } from '../inSequence';

describe('inSequence', () => {
  it('starts an item only once the one before it is done', async () => {
    const steps: string[] = [];
    await inSequence(['a', 'b', 'c'], async (name) => {
      steps.push(`${name} starts`);
      await Promise.resolve();
      steps.push(`${name} ends`);
    });
    expect(steps).toEqual(['a starts', 'a ends', 'b starts', 'b ends', 'c starts', 'c ends']);
  });

  it('does nothing when there is nothing to do', async () => {
    const work = jest.fn(async () => undefined);
    await inSequence([], work);
    expect(work).not.toHaveBeenCalled();
  });

  it('runs an item that is undefined too', async () => {
    const work = jest.fn(async () => undefined);
    await inSequence([undefined, 1], work);
    expect(work.mock.calls).toEqual([[undefined], [1]]);
  });

  it('stops at the item that fails, and says why', async () => {
    const done: number[] = [];
    const run = inSequence([1, 2, 3], async (item) => {
      if (item === 2) throw new Error('No network');
      done.push(item);
    });
    await expect(run).rejects.toThrow('No network');
    expect(done).toEqual([1]);
  });
});
