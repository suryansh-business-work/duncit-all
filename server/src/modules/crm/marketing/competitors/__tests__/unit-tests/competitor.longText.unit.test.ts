import { accountLinks } from '../../competitor.links';
import { blocksOf, countIn, jsonLd, parseRobots, readableText, robotsAllow, robotsMatch } from '../../competitor.web';
import { followersIn, telegramPosts } from '../../readers/listing.reader';
import { withoutPeople } from '../../readers/own.reader';

/**
 * Text other people wrote may be very long, and written to be slow to read: a
 * page that takes seconds to go through would hold up everybody else's request.
 * The time allowed is far above what each takes, and far below what it would
 * take if its length counted twice.
 */
const LONG = 100_000;
const ALLOWED_MS = 1500;

function quick(work: () => unknown): void {
  const started = performance.now();
  work();
  expect(performance.now() - started).toBeLessThan(ALLOWED_MS);
}

describe('words, gone through quickly', () => {
  it.each([
    ['one long number', '9'.repeat(LONG)],
    ['spaces that never end a number', `1${' '.repeat(LONG)}`],
    ['numbers with nothing after them', '1 '.repeat(LONG / 2)],
    ['thousands that never end', '1,'.repeat(LONG / 2)],
    ['dots and dashes', '1.-('.repeat(LONG / 4)],
    ['numbers with a scale and no followers', '1 k '.repeat(LONG / 4)],
    ['an address that never ends', 'a'.repeat(LONG)],
    ['an address of many parts', `a@${'b.'.repeat(LONG / 2)}`],
    ['many at signs', '@'.repeat(LONG)],
  ])('%s', (_what, text) => {
    quick(() => withoutPeople(text));
    quick(() => countIn(text));
    quick(() => followersIn(text));
    quick(() => followersIn(`${text} followers`));
  });

  it('keeps nobody’s number in a long message, however far in it is', () => {
    const message = `${'see you there '.repeat(5000)}9876543210 ${'and there '.repeat(5000)}98765.43210`;
    expect(withoutPeople(message)).not.toMatch(/\d/);
  });
});

describe('a page, gone through quickly', () => {
  it.each([
    ['tags that never close', '<'.repeat(LONG)],
    ['scripts that never close', '<script>'.repeat(LONG / 8)],
    ['scripts whose end never closes', '<script></script'.repeat(LONG / 16)],
    ['an entity that never ends', `&${'a'.repeat(LONG)}`],
    ['nothing but spaces', ' '.repeat(LONG)],
    ['links that never close', 'href="https://x.com/a'.repeat(LONG / 21)],
    ['posts that say nothing', 'data-post="'.repeat(LONG / 11)],
    ['structured data nested without end', `<script type="application/ld+json">${'['.repeat(LONG)}${']'.repeat(LONG)}</script>`],
  ])('%s', (_what, html) => {
    quick(() => readableText(html, 1500));
    quick(() => blocksOf(html, 'script'));
    quick(() => jsonLd(html));
    quick(() => accountLinks(html, 'https://misfits.in/'));
    quick(() => telegramPosts(html));
  });
});

describe('robots.txt, gone through quickly', () => {
  it('a rule of many wildcards over a long path', () => {
    quick(() => robotsMatch(`${'/*a'.repeat(5000)}$`, `/${'a'.repeat(LONG)}`));
    quick(() => robotsMatch(`/${'*a'.repeat(5000)}b$`, `/${'a'.repeat(LONG)}`));
  });

  it('many agents and many rules', () => {
    const text = `${'User-agent: a\n'.repeat(1000)}${'Disallow: /x\n'.repeat(LONG / 13)}`;
    quick(() => robotsAllow(parseRobots(text), '/about'));
  });
});
