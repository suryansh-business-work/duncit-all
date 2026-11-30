/** The links in what a person typed: where each ends, and swapping them without touching the rest. */
import { linksIn, swapLinks } from '../../campaignText';

describe('linksIn', () => {
  it.each([
    ['Book here: https://duncit.com/pods.', ['https://duncit.com/pods']],
    ['(see https://duncit.com/pods)', ['https://duncit.com/pods']],
    ['Really? https://duncit.com/pods?!', ['https://duncit.com/pods']],
    ['https://duncit.com/a, https://duncit.com/b; and https://duncit.com/a', ['https://duncit.com/a', 'https://duncit.com/b']],
    // A bracket the address opened is its own.
    ['https://en.wikipedia.org/wiki/Pune_(city)', ['https://en.wikipedia.org/wiki/Pune_(city)']],
    ['(https://en.wikipedia.org/wiki/Pune_(city))', ['https://en.wikipedia.org/wiki/Pune_(city)']],
    ['[https://duncit.com/x] {https://duncit.com/y}', ['https://duncit.com/x', 'https://duncit.com/y']],
    // A handle may end in an underscore.
    ['https://instagram.com/duncit_', ['https://instagram.com/duncit_']],
    ['HTTP://DUNCIT.COM/a…', ['HTTP://DUNCIT.COM/a']],
    ['"https://duncit.com/q?x=1&y=2#top"', ['https://duncit.com/q?x=1&y=2#top']],
    ['duncit.com/pods is not typed as a link', []],
    ['https://', []],
    ['https://.', []],
    ['https://[', []],
    ['', []],
  ])('%j', (text, expected) => expect(linksIn(text)).toEqual(expected));
});

describe('swapLinks', () => {
  it('swaps each address and leaves everything round it as it was typed', () => {
    const text = 'Dogs!\n\nBook: https://duncit.com/pods, or (https://duncit.com/clubs).\n#dogs';
    expect(swapLinks(text, (address) => `<${address}>`)).toBe('Dogs!\n\nBook: <https://duncit.com/pods>, or (<https://duncit.com/clubs>).\n#dogs');
  });

  it('never mistakes one address for the start of another', () => {
    const own = new Map([
      ['https://duncit.com/a', 'https://duncit.com/Short001'],
      ['https://duncit.com/ab', 'https://duncit.com/Short002'],
    ]);
    expect(swapLinks('https://duncit.com/ab https://duncit.com/a', (address) => own.get(address) ?? address)).toBe('https://duncit.com/Short002 https://duncit.com/Short001');
  });
});
