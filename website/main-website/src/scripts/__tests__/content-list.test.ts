// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadContentList } from '../content-list';

const COPY = { empty: 'Nothing yet', error: 'Could not load', readMore: 'Read more' };

const item = {
  id: 'c1',
  title: 'First <meet-up>',
  slug: 'first-meet-up',
  summary: 'How it went.',
  body: '',
  category: 'Community',
  image_url: '',
  cta_label: 'Full story',
  cta_url: 'https://news.example/story',
  published_at: '2026-12-01T00:00:00.000Z',
};

const listFor = (variant: string) => {
  const root = document.createElement('div');
  Object.assign(root.dataset, { type: 'BLOG', variant, graphqlUrl: 'https://api.test/graphql', copy: JSON.stringify(COPY) });
  return root;
};

const answer = (payload: unknown) => vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => payload })));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('loadContentList', () => {
  it('draws blog cards that open the post, with the author text escaped', async () => {
    answer({ data: { publicWebsiteContent: [item] } });
    const root = listFor('cards');

    await loadContentList(root);

    expect(root.querySelector('h3')?.textContent).toBe('First <meet-up>');
    expect(root.querySelector('a')?.getAttribute('href')).toContain('first-meet-up');
    expect(root.textContent).toContain('Read more');
  });

  it('draws newsroom cards that link out to the story', async () => {
    answer({ data: { publicWebsiteContent: [item] } });
    const root = listFor('news');

    await loadContentList(root);

    expect(root.querySelector('a')?.getAttribute('href')).toBe('https://news.example/story');
    expect(root.textContent).toContain('Full story');
  });

  // Open roles have their own pages now; markup still naming that variant gets plain cards, not an Apply button.
  it('draws cards for a variant it no longer has', async () => {
    answer({ data: { publicWebsiteContent: [item] } });
    const root = listFor('jobs');

    await loadContentList(root);

    expect(root.querySelector('a')?.getAttribute('href')).toContain('first-meet-up');
    expect(root.querySelector('[data-apply-role]')).toBeNull();
  });

  it('says there is nothing when the list is empty', async () => {
    answer({ data: { publicWebsiteContent: [] } });
    const root = listFor('cards');

    await loadContentList(root);

    expect(root.textContent?.trim()).toBe('Nothing yet');
  });

  it('shows the friendly line and logs the reason when the API refuses', async () => {
    answer({ errors: [{ message: 'down' }] });
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const root = listFor('cards');

    await loadContentList(root);

    expect(root.textContent?.trim()).toBe('Could not load');
    expect(logged).toHaveBeenCalledWith('website content list failed', expect.objectContaining({ type: 'BLOG' }));
  });
});
