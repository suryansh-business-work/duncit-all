import { blocksOf, countIn, isScale, jsonLd, ratingOf, readableText } from '../../competitor.web';

/** What is read out of a page: its blocks, its words, its structured data, its rating and its counts. */

const inner = (html: string, tag: string) => blocksOf(html, tag).map((block) => block.inner);
const ld = (body: string) => `<script type="application/ld+json">${body}</script>`;

describe('the blocks of a page', () => {
  it('are each tag with its head, what is inside and where it stands', () => {
    const html = 'a<script type="x">one</script>b<SCRIPT>two</SCRIPT >c';
    const blocks = blocksOf(html, 'script');
    expect(blocks.map(({ head, inner: text }) => [head, text])).toEqual([
      ['<script type="x"', 'one'],
      ['<SCRIPT', 'two'],
    ]);
    expect(blocks.map(({ from, to }) => html.slice(from, to))).toEqual(['<script type="x">one</script>', '<SCRIPT>two</SCRIPT >']);
  });

  it('stop at one that is never closed, keeping those before it', () => {
    expect(inner('<style>a</style><style>never closed', 'style')).toEqual(['a']);
    expect(inner('<style', 'style')).toEqual([]);
    expect(inner('<style>a</style', 'style')).toEqual(['a']);
  });

  it('end at the first closing tag when one is nested in another', () => {
    expect(inner('<svg>a<svg>b</svg>c</svg>', 'svg')).toEqual(['a<svg>b']);
  });

  it('are none when the tag is not there', () => {
    expect(inner('<p>words</p>', 'script')).toEqual([]);
  });
});

describe('the words a reader sees', () => {
  it('are the page without scripts, styles, drawings or markup, single-spaced', () => {
    const html = `<html><head><style>p{color:red}</style><script>var a = "<p>no</p>";</script></head>
      <body><noscript>turn on js</noscript><svg><text>logo</text></svg><template>later</template>
      <h1>Board   games</h1>\n<p>every <b>Sunday</b></p></body></html>`;
    expect(readableText(html, 200)).toBe('Board games every Sunday');
  });

  it('have their entities read as characters', () => {
    expect(readableText('<p>Tom &amp; Jerry&#39;s &lt;3 &nbsp;&unknown;</p>', 100)).toBe("Tom & Jerry's <3 &unknown;");
  });

  it('are cut at the limit', () => {
    expect(readableText('<p>abcdefghij</p>', 4)).toBe('abcd');
  });

  it('keep what stands before a script that is never closed', () => {
    expect(readableText('<p>Before</p><script>var a = 1;', 100)).toContain('Before');
  });
});

describe('structured data', () => {
  it('is every object of every block, lists and graphs included', () => {
    const html = [
      ld('{"@type":"Organization","name":"Misfits"}'),
      ld('[{"@type":"Product"},{"@type":"Offer"}]'),
      ld('{"@context":"x","@graph":[{"@type":"WebSite"},{"@type":"Event"}]}'),
      '<script>{"@type":"NotData"}</script>',
    ].join('');
    expect(jsonLd(html).map((node) => node['@type'])).toEqual(['Organization', 'Product', 'Offer', undefined, 'WebSite', 'Event']);
  });

  it('leaves out a block that is not valid JSON and keeps the others', () => {
    expect(jsonLd(ld('{broken') + ld('{"name":"kept"}'))).toEqual([{ name: 'kept' }]);
    expect(jsonLd(ld('"words"') + ld('null') + ld('7'))).toEqual([]);
  });

  it('is none on a page that publishes none', () => {
    expect(jsonLd('<p>hello</p>')).toEqual([]);
  });
});

describe('the rating a page publishes', () => {
  const rated = (aggregateRating: unknown) => ratingOf([{ name: 'first' }, { aggregateRating }]);

  it('is out of five, with how many rated', () => {
    expect(rated({ ratingValue: 4.4, ratingCount: 1200 })).toEqual({ rating: 4.4, rating_count: 1200 });
    expect(rated({ ratingValue: '4.25', reviewCount: '1,204' })).toEqual({ rating: 4.25, rating_count: 1204 });
  });

  it('is scaled when the best is not five', () => {
    expect(rated({ ratingValue: 8, bestRating: 10, ratingCount: 3 })).toEqual({ rating: 4, rating_count: 3 });
    expect(rated({ ratingValue: '87', bestRating: '100' })).toEqual({ rating: 4.35, rating_count: null });
  });

  it('is unknown, not 0, when the best is nonsense or nothing is published', () => {
    expect(rated({ ratingValue: 4, bestRating: 0, ratingCount: 9 })).toEqual({ rating: null, rating_count: 9 });
    expect(rated({ ratingValue: 'good' })).toEqual({ rating: null, rating_count: null });
    expect(rated({ ratingValue: '  ' })).toEqual({ rating: null, rating_count: null });
    expect(rated(undefined)).toEqual({ rating: null, rating_count: null });
    expect(ratingOf([])).toEqual({ rating: null, rating_count: null });
  });

  it('reads a decimal comma as one', () => {
    expect(rated({ ratingValue: '4,5', ratingCount: 12 })).toEqual({ rating: 4.5, rating_count: 12 });
    expect(rated({ ratingValue: '8,6', bestRating: '10,0' })).toEqual({ rating: 4.3, rating_count: null });
  });

  it('is unknown above the best it can be or below zero, while how many rated still stands', () => {
    expect(rated({ ratingValue: 8, ratingCount: 40 })).toEqual({ rating: null, rating_count: 40 });
    expect(rated({ ratingValue: 11, bestRating: 10, reviewCount: 3 })).toEqual({ rating: null, rating_count: 3 });
    expect(rated({ ratingValue: -1, ratingCount: 2 })).toEqual({ rating: null, rating_count: 2 });
    expect(rated({ ratingValue: 5, ratingCount: 2 })).toEqual({ rating: 5, rating_count: 2 });
  });

  it('is a real zero when the page says zero', () => {
    expect(rated({ ratingValue: 0, ratingCount: 0 })).toEqual({ rating: 0, rating_count: 0 });
  });

  it('is the first one that can be read', () => {
    expect(ratingOf([{ aggregateRating: { ratingValue: 'none yet' } }, { aggregateRating: { ratingValue: 3 } }, { aggregateRating: { ratingValue: 5 } }]).rating).toBe(3);
  });
});

describe('a count in words', () => {
  it.each([
    ['1.2K', 1200],
    ['12.4k followers', 12_400],
    ['1,204 ratings', 1204],
    ['1,20,000', 120_000],
    ['3.1 million', 3_100_000],
    ['2 lakh people', 200_000],
    ['2 lakhs', 200_000],
    ['1.5 crore', 15_000_000],
    ['7 thousand', 7000],
    ['1B+', 1_000_000_000],
    ['2 billion', 2_000_000_000],
    ['2 crores', 20_000_000],
    ['1.2 Cr', 12_000_000],
    ['3 Crore members', 30_000_000],
    ['4.5 LAKHS', 450_000],
    ['5 members', 5],
    ['3 kids', 3],
    ['12 subscribers', 12],
    ['0', 0],
    ['about 42.', 42],
  ])('%s', (text, count) => {
    expect(countIn(text)).toBe(count);
  });

  it('is unknown when no number is there', () => {
    expect(countIn('')).toBeNull();
    expect(countIn('many followers')).toBeNull();
  });

  it.each(['12km', '5th floor', '12.4Kfollowers', '3x'])('is unknown in "%s", a number of something else', (text) => {
    expect(countIn(text)).toBeNull();
  });

  it.each(['k', 'M', 'Cr', 'crores', 'Lakhs', 'BILLION'])('%s multiplies', (word) => {
    expect(isScale(word)).toBe(true);
  });

  it.each(['new', 'kids', 'members', '', 'constructor', '__proto__'])('"%s" does not', (word) => {
    expect(isScale(word)).toBe(false);
  });
});
