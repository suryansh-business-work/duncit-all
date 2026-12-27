import { Types } from 'mongoose';
import { storeLinkTargets } from '../../store.admin.links.service';
import { minutesToRead, storeAdminBlogService, storeBlogPost, storeBlogPosts } from '../../store.blog.service';
import { storeResolvers } from '../../store.resolver';
import { storeStorefrontService } from '../../store.storefront.service';

/** The pet store's own blog: what an operator may save, and which posts a reader finds. */

const save = (input: Record<string, unknown>, id?: string) => storeAdminBlogService.save(id, input);

describe('saving a post', () => {
  it('makes the address from the title, counts the reading time and numbers it last', async () => {
    const post = await save({ title: '  Winter coats: who needs one? ', topic: 'Care', content_html: `<p>${'word '.repeat(450)}</p>` });
    expect(post).toMatchObject({ title: 'Winter coats: who needs one?', slug: 'winter-coats-who-needs-one', minutes: 2, sort_order: 0, is_active: true });
    expect(Date.parse(post.published_at)).toBeLessThanOrEqual(Date.now());
    expect((await save({ title: 'Second' })).sort_order).toBe(1);
  });

  it('calls even an empty post a minute', () => {
    expect(minutesToRead('')).toBe(1);
  });

  it.each([
    [{ title: ' ' }, 'Give the post a title'],
    [{ title: 'x'.repeat(121) }, 'title is too long: 120 characters at most'],
    [{ title: '!!!' }, 'Enter a URL key'],
    [{ title: 'Ok', image_url: 'http://img.duncit.com/a.jpg' }, 'image_url must be an https:// address'],
    [{ title: 'Ok', published_at: 'someday' }, 'published_at is not a date'],
  ])('refuses %j', async (input, message) => {
    await expect(save(input)).rejects.toThrow(message);
    expect(await storeAdminBlogService.list()).toEqual([]);
  });

  it('refuses an address another post has, but lets a post keep its own', async () => {
    const { id } = await save({ title: 'Walks' });
    await expect(save({ title: 'Other', slug: 'walks' })).rejects.toThrow('The URL key "walks" is already used, choose another');
    expect(await save({ title: 'Better walks', slug: 'walks' }, id)).toMatchObject({ id, title: 'Better walks', slug: 'walks' });
    await expect(save({ title: 'Gone' }, new Types.ObjectId().toHexString())).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('reorders and deletes', async () => {
    const [a, b] = [await save({ title: 'A' }), await save({ title: 'B' })];
    await storeAdminBlogService.reorder([b.id, a.id]);
    expect((await storeAdminBlogService.list()).map((post) => post.title)).toEqual(['B', 'A']);
    await storeAdminBlogService.remove(b.id);
    expect((await storeAdminBlogService.list()).map((post) => post.title)).toEqual(['A']);
  });
});

describe('reading the blog', () => {
  beforeEach(async () => {
    await save({ title: 'Live' });
    await save({ title: 'Hidden', is_active: false });
    await save({ title: 'Tomorrow', published_at: new Date(Date.now() + 86_400_000).toISOString() });
  });

  it('lists and opens only posts that are on and whose day has come', async () => {
    expect((await storeBlogPosts()).map((post) => post.slug)).toEqual(['live']);
    expect(await storeBlogPost(' LIVE ')).toMatchObject({ title: 'Live' });
    expect(await storeBlogPost('hidden')).toBeNull();
    expect(await storeBlogPost('tomorrow')).toBeNull();
  });

  it('answers the storefront, never fewer than one or more than sixty', async () => {
    await save({ title: 'Newer' });
    expect(await storeResolvers.Query.storeBlogPosts(undefined, { limit: 0 })).toHaveLength(1);
    expect(await storeResolvers.Query.storeBlogPosts(undefined, {})).toHaveLength(2);
    expect(await storeResolvers.Query.storeBlogPost(undefined, { slug: 'newer' })).toMatchObject({ title: 'Newer' });
  });

  it('is in the sitemap and among the pages a tile can link to', async () => {
    expect(await storeStorefrontService.sitemap()).toContainEqual({ kind: 'BLOG', slug: 'live', updated_at: expect.any(String) });
    expect(await storeLinkTargets()).toContainEqual({ group: 'BLOG', label: 'Live', path: '/blog/live' });
  });
});
