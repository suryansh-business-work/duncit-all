import { oneOf } from '../../one-of';

describe('oneOf', () => {
  const isFruit = oneOf(['APPLE', 'PEAR'] as const);

  it('knows each of the values, exactly as written', () => {
    expect(['APPLE', 'PEAR', 'apple', 'PLUM', ''].map((text) => isFruit(text))).toEqual([true, true, false, false, false]);
  });

  it('narrows a text to one of them', () => {
    const picked = ['PLUM', 'PEAR'].filter((text): text is 'APPLE' | 'PEAR' => isFruit(text));
    expect(picked).toEqual(['PEAR']);
  });
});
