// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';

import { blogPost } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp } from '../../../__tests__/support/store-app';

setUpStoreApp();

const fail = (message: string) => () => {
  throw new Error(message);
};

describe('/blog', () => {
  it('lists each post with its cover, topic, reading time and a link', async () => {
    await openStore('/blog', { EcommStoreBlogPosts: { storeBlogPosts: [blogPost('walks', { minutes: 1 }), blogPost('food', { topic: '' })] } });
    expect(await screen.findByRole('heading', { level: 1, name: 'Pet care blog' })).toBeTruthy();
    const [walks, food] = screen.getAllByRole('article');
    expect(within(walks).getByRole('link', { name: 'Post walks' }).getAttribute('href')).toBe('/blog/walks');
    expect(within(walks).getByRole('img', { name: 'A dog eating' })).toBeTruthy();
    expect(within(walks).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Food', '1 min read', '20 Dec 2026']);
    expect(within(food).getAllByRole('listitem')).toHaveLength(2);
  });

  it('says when there is nothing yet, and why when it cannot load', async () => {
    const { unmount } = await openStore('/blog', { EcommStoreBlogPosts: { storeBlogPosts: [] } });
    expect(await screen.findByText('No posts yet')).toBeTruthy();
    unmount();
    await openStore('/blog', { EcommStoreBlogPosts: fail('The blog is resting') });
    expect((await screen.findByRole('alert')).textContent).toContain('The blog is resting');
  });
});

describe('/blog/:slug', () => {
  const full = (over = {}) => ({ ...blogPost('walks', over), content_html: '<h2>Get the fit right</h2><p>Two fingers.</p>', seo_title: 'Walks, sorted', seo_description: '' });

  it('shows the whole post under its title, then up to three others', async () => {
    const others = ['walks', 'a', 'b', 'c'].map((slug) => blogPost(slug));
    const { asked } = await openStore('/blog/walks', { EcommStoreBlogPost: { storeBlogPost: full(), storeBlogPosts: others } });
    expect(await screen.findByRole('heading', { level: 1, name: 'Post walks' })).toBeTruthy();
    expect(asked('EcommStoreBlogPost')).toEqual([{ slug: 'walks' }]);
    expect(screen.getByRole('heading', { level: 2, name: 'Get the fit right' })).toBeTruthy();
    expect(document.title).toContain('Walks, sorted');
    const next = screen.getByRole('region', { name: 'Read next' });
    expect(within(next).getAllByRole('article')).toHaveLength(3);
    expect(within(next).queryByText('Post walks')).toBeNull();
  });

  it('stands alone without a cover, a summary or another post', async () => {
    await openStore('/blog/walks', { EcommStoreBlogPost: { storeBlogPost: full({ image_url: '', excerpt: '' }), storeBlogPosts: [] } });
    await screen.findByRole('heading', { level: 1, name: 'Post walks' });
    expect(screen.queryByRole('region', { name: 'Read next' })).toBeNull();
    expect(within(screen.getByRole('article')).queryByRole('img')).toBeNull();
  });

  it('says a post is not there, and why when it cannot load', async () => {
    const { unmount } = await openStore('/blog/gone', { EcommStoreBlogPost: { storeBlogPost: null, storeBlogPosts: [] } });
    expect(await screen.findByText('Page not found')).toBeTruthy();
    unmount();
    await openStore('/blog/walks', { EcommStoreBlogPost: fail('Try later') });
    expect((await screen.findByRole('alert')).textContent).toContain('Try later');
  });
});
