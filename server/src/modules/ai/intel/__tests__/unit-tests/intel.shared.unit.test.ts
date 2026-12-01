/**
 * The built-in sources another module keeps in the shared index: each registers
 * once how it indexes itself, and a rebuild starts them all.
 */
import { logs } from '@observability/log';
import { forgetSharedIndexes, rebuildSharedIndexes, registerSharedIndex } from '../../index/intel.shared';

const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
/** Lets what was started and not waited for settle. */
const settled = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => forgetSharedIndexes());
afterAll(() => forgetSharedIndexes());

it('starts every registered source, and answers how many', () => {
  const first = jest.fn(async () => 3);
  const second = jest.fn(async () => 0);
  registerSharedIndex(first);
  registerSharedIndex(second);
  expect(rebuildSharedIndexes()).toBe(2);
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(1);
});

it('starts a source once, however often it registered', () => {
  const source = jest.fn(async () => 1);
  registerSharedIndex(source);
  registerSharedIndex(source);
  expect(rebuildSharedIndexes()).toBe(1);
  expect(source).toHaveBeenCalledTimes(1);
});

it('starts nothing when nothing registered', () => {
  expect(rebuildSharedIndexes()).toBe(0);
});

it('does not wait for a source, and one that fails is logged while the others go on', async () => {
  let finish: (count: number) => void = () => undefined;
  const slow = jest.fn(() => new Promise<number>((resolve) => (finish = resolve)));
  const broken = jest.fn(async () => {
    throw new Error('Qdrant is down');
  });
  registerSharedIndex(broken);
  registerSharedIndex(slow);
  expect(rebuildSharedIndexes()).toBe(2);
  expect(slow).toHaveBeenCalledTimes(1);
  await settled();
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn).toHaveBeenCalledWith('intel', 'rebuild.shared', { error: expect.objectContaining({ message: 'Qdrant is down' }) });
  finish(1);
});
