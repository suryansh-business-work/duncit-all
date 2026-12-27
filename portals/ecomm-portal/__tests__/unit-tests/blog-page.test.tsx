import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import BlogPage from '../../src/pages/blog/BlogPage';
import { makeBlogSchema, toBlogValues } from '../../src/pages/blog/blog-form';
import { renderConsole } from './harness';

vi.mock('@duncit/rich-text', () => ({
  DuncitRichTextInput: ({ value, onChange, ariaLabel }: { value: string; onChange: (html: string) => void; ariaLabel: string }) => <textarea aria-label={ariaLabel} value={value} onChange={(event) => onChange(event.target.value)} />,
}));

const post = (over = {}) => ({
  id: 'p1', title: 'Better walks', slug: 'better-walks', topic: 'Walks', excerpt: 'Short.', content_html: '<p>Hi</p>', image_url: '', dark_image_url: '', image_alt: '', minutes: 1,
  is_active: true, sort_order: 0, published_at: '2026-12-20T10:00:00.000Z', updated_at: '2026-12-20T10:00:00.000Z', seo_title: '', seo_description: '', __typename: 'StoreBlogPost', ...over,
});
const open = (rows: unknown[]) => renderConsole(<BlogPage />, { StoreAdminBlogPosts: { storeAdminBlogPosts: rows }, StoreSaveBlogPost: { storeSaveBlogPost: post() } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));

describe('the store blog', () => {
  it('lists each post with its address and topic', async () => {
    open([post(), post({ id: 'p2', title: 'Draft', slug: 'draft', topic: '', is_active: false })]);
    const [first, second] = await screen.findAllByRole('listitem');
    expect(within(first).getByText('/better-walks')).toBeTruthy();
    expect(within(first).getByText('Walks')).toBeTruthy();
    expect(within(second).getByText('shell.common.inactive')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'ecommPortal.common.opensInNewTab' }).getAttribute('href')).toMatch(/\/blog$/);
  });

  it('writes a new post, dated now, and will not without a title', async () => {
    const { asked } = open([]);
    fireEvent.click(await screen.findByRole('button', { name: 'ecommPortal.blog.add' }));
    save();
    expect(await screen.findByText('ecommPortal.form.required')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/shell\.common\.title/), { target: { value: 'Winter coats' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'ecommPortal.blog.content' }), { target: { value: '<p>Warm</p>' } });
    save();
    await waitFor(() => expect(asked('StoreSaveBlogPost')).toHaveLength(1));
    expect(asked('StoreSaveBlogPost')[0]).toMatchObject({ id: null, input: { title: 'Winter coats', content_html: '<p>Warm</p>', is_active: true, published_at: expect.stringMatching(/^20\d\d-/) } });
  });

  it('edits a post with what it already holds', async () => {
    open([post()]);
    fireEvent.click(await screen.findByRole('button', { name: 'shell.a11y.editNamed' }));
    expect((screen.getByLabelText(/shell\.common\.title/) as HTMLInputElement).value).toBe('Better walks');
    expect(screen.getByText('ecommPortal.blog.editTitle')).toBeTruthy();
  });

  it('refuses a cover that is not a secure address', () => {
    const schema = makeBlogSchema((key) => key);
    expect(schema.safeParse({ ...toBlogValues(null), title: 'T', image_url: 'ftp://x' }).success).toBe(false);
    expect(schema.safeParse({ ...toBlogValues(null), title: 'T', image_url: 'https://img.test/a.webp' }).success).toBe(true);
  });
});
