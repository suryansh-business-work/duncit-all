import { MIN_WORDS, captionSimilarity, captionWords, mediaFingerprint } from '../../social.publishGuard.text';

const CAPTION = 'Join our Sunday dog walk at Cubbon Park with fresh coffee after';

describe('mediaFingerprint', () => {
  it('is empty without media, and ignores blank addresses', () => {
    expect(mediaFingerprint([])).toBe('');
    expect(mediaFingerprint([{ url: '  ' }])).toBe('');
  });

  it('is the same for one file whatever size the CDN is asked for, its capitals or the order of a carousel', () => {
    const one = mediaFingerprint([{ url: 'https://ik.imagekit.io/duncit/A.jpg?tr=w-400' }, { url: 'https://ik.imagekit.io/duncit/b.jpg' }]);
    const other = mediaFingerprint([{ url: ' https://ik.imagekit.io/duncit/b.jpg#top' }, { url: 'https://ik.imagekit.io/duncit/a.JPG' }]);
    expect(one).toBe('https://ik.imagekit.io/duncit/a.jpg|https://ik.imagekit.io/duncit/b.jpg');
    expect(other).toBe(one);
  });

  it('counts a piece given twice once, and tells different files apart', () => {
    expect(mediaFingerprint([{ url: 'https://cdn/x.jpg' }, { url: 'https://cdn/x.jpg' }])).toBe('https://cdn/x.jpg');
    expect(mediaFingerprint([{ url: 'https://cdn/x.jpg' }])).not.toBe(mediaFingerprint([{ url: 'https://cdn/y.jpg' }]));
  });
});

describe('captionWords', () => {
  it('drops links, signs and capitals, and keeps letters of any script and numbers', () => {
    expect(captionWords('Book now: https://duncit.com/p/1?x=2 #DogLife @duncit — ₹499!')).toEqual(['book', 'now', 'doglife', 'duncit', '499']);
    expect(captionWords('नमस्ते दोस्तों, मिलते हैं')).toEqual(['नमस्ते', 'दोस्तों', 'मिलते', 'हैं']);
    expect(captionWords('   ')).toEqual([]);
  });
});

describe('captionSimilarity', () => {
  it('is 1 for the same caption, even with another link, other capitals or other signs', () => {
    expect(captionSimilarity(`${CAPTION} https://duncit.com/a`, `${CAPTION.toUpperCase()}!!! https://duncit.com/b`)).toBe(1);
  });

  it('is 0 for captions with no word pair in common', () => {
    expect(captionSimilarity(CAPTION, 'Cats nap all afternoon while the rain keeps falling outside')).toBe(0);
  });

  it('is the share of word pairs the two have in common', () => {
    // 11 pairs each, 10 shared: 10 / (11 + 11 - 10).
    expect(captionSimilarity(CAPTION, CAPTION.replace('after', 'later'))).toBeCloseTo(10 / 12);
  });

  it('counts word order: the same words reordered are not the same caption', () => {
    const shuffled = 'after coffee fresh with Park Cubbon at walk dog Sunday our Join';
    expect(captionSimilarity(CAPTION, shuffled)).toBe(0);
  });

  it(`is 0 when either caption has fewer than ${MIN_WORDS} words`, () => {
    const short = 'See you there this Sunday';
    expect(captionWords(short)).toHaveLength(MIN_WORDS - 1);
    expect(captionSimilarity(short, short)).toBe(0);
    expect(captionSimilarity(CAPTION, short)).toBe(0);
    expect(captionSimilarity(`${short} folks`, `${short} folks`)).toBe(1);
  });
});
