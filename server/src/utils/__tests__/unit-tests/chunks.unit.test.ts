import { chunks } from '../../chunks';

describe('chunks', () => {
  it('splits a list into parts of at most that many, in order', () => {
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunks([1, 2, 3, 4], 2)).toEqual([[1, 2], [3, 4]]);
  });

  it('keeps a short list whole, and has no parts of an empty one', () => {
    expect(chunks(['a'], 100)).toEqual([['a']]);
    expect(chunks([], 100)).toEqual([]);
  });
});
