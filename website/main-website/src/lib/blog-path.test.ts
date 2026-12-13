import { describe, expect, it } from 'vitest';
import { BLOG_POST_SHELL, blogPostPath, blogSlugFrom, blogSlugFromPath, isBlogPostShell } from './blog-path';

describe('blogPostPath', () => {
  it('puts the slug under /blog, encoded', () => {
    expect(blogPostPath('first-post')).toBe('/blog/first-post');
    expect(blogPostPath('a b/c')).toBe('/blog/a%20b%2Fc');
  });
});

describe('isBlogPostShell', () => {
  it('is true for the shell with or without a trailing slash', () => {
    expect(isBlogPostShell(BLOG_POST_SHELL)).toBe(true);
    expect(isBlogPostShell('/blog/post/')).toBe(true);
  });

  it('is false for a post or the blog index', () => {
    expect(isBlogPostShell('/blog/first-post')).toBe(false);
    expect(isBlogPostShell('/blog')).toBe(false);
  });
});

describe('blogSlugFromPath', () => {
  it('reads the slug from /blog/<slug>, trailing slash allowed', () => {
    expect(blogSlugFromPath('/blog/first-post')).toBe('first-post');
    expect(blogSlugFromPath('/blog/first-post/')).toBe('first-post');
  });

  it('decodes an encoded slug', () => {
    expect(blogSlugFromPath('/blog/a%20b')).toBe('a b');
  });

  it('is empty for the shell, deeper paths and other pages', () => {
    expect(blogSlugFromPath('/blog/post')).toBe('');
    expect(blogSlugFromPath('/blog/a/b')).toBe('');
    expect(blogSlugFromPath('/careers')).toBe('');
  });

  it('is empty when the slug is not valid percent-encoding', () => {
    expect(blogSlugFromPath('/blog/%E0%A4%A')).toBe('');
  });
});

describe('blogSlugFrom', () => {
  it('prefers the address over the old ?slug= query', () => {
    expect(blogSlugFrom('/blog/new-way', '?slug=old-way')).toBe('new-way');
  });

  it('falls back to the old ?slug= query on the shell', () => {
    expect(blogSlugFrom('/blog/post', '?slug=old-way')).toBe('old-way');
  });

  it('is empty when neither names a post', () => {
    expect(blogSlugFrom('/blog/post', '')).toBe('');
  });
});
