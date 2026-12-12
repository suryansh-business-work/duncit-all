import { describe, expect, it, vi } from 'vitest';
import { JOB_DETAIL_QUERY, JOB_LIST_QUERY } from '../queries';
import { builtCopy, careersAnswer, fillSlot, type CareersContext } from '../route';
import { builtPage, copy, hr, job } from './fixtures';

interface Options {
  pages?: Record<string, string>;
  data?: unknown;
}

function context({ pages = { '/careers': builtPage(), '/careers/post': builtPage() }, data = null }: Options = {}) {
  const ask = vi.fn(async () => data);
  const built: CareersContext = {
    siteUrl: 'https://duncit.com',
    readPage: (urlPath) => pages[urlPath] ?? null,
    ask: ask as unknown as CareersContext['ask'],
    branding: async () => ({ name: 'Duncit', logoUrl: 'https://duncit.com/logo.png' }),
  };
  return { built, ask };
}

const detail = (over: Parameters<typeof job>[0] | null = {}) => ({
  publicJobPost: over === null ? null : job(over),
  publicJobPosts: [],
  publicCareerSettings: hr,
});

const html = async (path: string, built: CareersContext): Promise<string> => {
  const answer = await careersAnswer(path, built);
  if (typeof answer === 'string') throw new Error(answer);
  return answer.html;
};

describe('careers route', () => {
  it('is not interested in other addresses, and never serves the shell as a job', async () => {
    const { built, ask } = context();
    expect(await careersAnswer('/about', built)).toBe('NONE');
    expect(await careersAnswer('/careers/a/b', built)).toBe('NONE');
    expect(await careersAnswer('/careers/post/', built)).toBe('MISSING');
    expect(ask).not.toHaveBeenCalled();
  });

  it('fills the listing with the live jobs', async () => {
    const { built, ask } = context({ data: { publicJobPosts: [job()], publicCareerSettings: hr } });
    const out = await html('/careers/', built);
    expect(ask).toHaveBeenCalledWith(JOB_LIST_QUERY);
    expect(out).toContain('href="/careers/qa-tester"');
    expect(out).not.toContain('class="skeleton"');
  });

  it('serves the listing as built when the API, the copy or the page is missing', async () => {
    expect(await html('/careers', context().built)).toBe(builtPage());
    const noCopy = context({ pages: { '/careers': builtPage('{not json') } });
    expect(await html('/careers', noCopy.built)).toBe(builtPage('{not json'));
    expect(noCopy.ask).not.toHaveBeenCalled();
    expect(await careersAnswer('/careers', context({ pages: {} }).built)).toBe('NONE');
  });

  it('serves a job with its own title, card, canonical address and structured data', async () => {
    const { built, ask } = context({ data: detail() });
    const out = await html('/careers/qa-tester', built);
    expect(ask).toHaveBeenCalledWith(JOB_DETAIL_QUERY, { slug: 'qa-tester' });
    expect(out).toContain('<title>QA Tester — Careers | Duncit</title>');
    expect(out).toContain('<meta name="description" content="Break things before members do." />');
    expect(out).toContain('<link rel="canonical" href="https://duncit.com/careers/qa-tester" />');
    expect(out).toContain('<meta property="og:image" content="https://cdn.duncit.com/qa.png" />');
    expect(out).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(out).toMatch(/<script type="application\/ld\+json">[\s\S]*"@type":"JobPosting"[\s\S]*<\/script><\/head>/);
    expect(out).toContain('class="headline">QA Tester</h1>');
    expect(out).toContain('data-job-id="j1"');
  });

  it('lets the editor override the card, and wears the site logo without a picture', async () => {
    const { built } = context({ data: detail({ seo_title: 'Hiring a tester', seo_description: 'Join us.', image_url: '' }) });
    const out = await html('/careers/qa-tester', built);
    expect(out).toContain('<title>Hiring a tester | Duncit</title>');
    expect(out).toContain('content="Join us."');
    expect(out).toContain('<meta property="og:image" content="https://duncit.com/logo.png" />');
    expect(out).toContain('<meta name="twitter:card" content="summary" />');
  });

  it('keeps a closed job readable but out of search results', async () => {
    const { built } = context({ data: detail({ status: 'EXPIRED' }) });
    const out = await html('/careers/qa-tester', built);
    expect(out).toContain('<meta name="robots" content="noindex" />');
    expect(out).not.toContain('application/ld+json');
  });

  it('answers 404 for a job that is not there, or with no built shell', async () => {
    expect(await careersAnswer('/careers/nope', context({ data: detail(null) }).built)).toBe('MISSING');
    expect(await careersAnswer('/careers/qa-tester', context({ pages: {} }).built)).toBe('MISSING');
  });

  it('serves the shell as built when the job cannot be asked for', async () => {
    expect(await html('/careers/qa-tester', context().built)).toBe(builtPage());
    const noCopy = context({ pages: { '/careers/post': '<html></html>' } });
    expect(await html('/careers/qa-tester', noCopy.built)).toBe('<html></html>');
    expect(noCopy.ask).not.toHaveBeenCalled();
  });

  it('reads the embedded copy and leaves a page without a slot alone', () => {
    expect(builtCopy(builtPage())).toEqual(copy);
    expect(builtCopy('<p></p>')).toBeNull();
    expect(fillSlot('<p></p>', 'x')).toBe('<p></p>');
  });
});
