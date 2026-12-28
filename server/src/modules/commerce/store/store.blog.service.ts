import { badInput, notFound, scalarText, slugify, toObjectId, toObjectIds } from './store.shared';
import { StoreBlogModel, type IStoreBlogPost } from './storeBlog.model';

type Doc = Record<string, unknown>;

const ORDER = { sort_order: 1, published_at: -1 } as const;
const HTTPS = 'https://';
const MAX_LISTED = 60;
const WORDS_A_MINUTE = 200;

/** How long the post takes to read, from its words; never under a minute. */
export const minutesToRead = (html: string): number =>
  Math.max(1, Math.round(html.replaceAll(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length / WORDS_A_MINUTE));

const postOut = ({ _id, published_at, updated_at, created_at: _created, ...post }: IStoreBlogPost) => ({
  ...post,
  id: String(_id),
  minutes: minutesToRead(post.content_html),
  published_at: published_at.toISOString(),
  updated_at: updated_at.toISOString(),
});

function words(input: Doc, field: string, max: number): string {
  const value = scalarText(input[field]).trim();
  if (value.length > max) badInput(`${field} is too long: ${max} characters at most`);
  return value;
}

function picture(input: Doc, field: string): string {
  const url = words(input, field, 1000);
  if (url && !url.startsWith(HTTPS)) badInput(`${field} must be an https:// address`);
  return url;
}

function publishedAt(input: Doc): Date {
  const date = input.published_at ? new Date(scalarText(input.published_at)) : new Date();
  if (Number.isNaN(date.getTime())) badInput('published_at is not a date');
  return date;
}

/** Live: switched on, and its date has come. */
const live = () => ({ is_active: true, published_at: { $lte: new Date() } });

/** The live posts, in the operator's order. */
export async function storeBlogPosts(limit = MAX_LISTED) {
  const rows = await StoreBlogModel.find(live()).sort(ORDER).limit(limit).lean<IStoreBlogPost[]>();
  return rows.map(postOut);
}

export async function storeBlogPost(slug: string) {
  const post = await StoreBlogModel.findOne({ ...live(), slug: scalarText(slug).toLowerCase().trim() }).lean<IStoreBlogPost>();
  return post ? postOut(post) : null;
}

export const storeAdminBlogService = {
  async list() {
    const rows = await StoreBlogModel.find({}).sort(ORDER).lean<IStoreBlogPost[]>();
    return rows.map(postOut);
  },

  /** Create (no id) or save the whole post. */
  async save(id: string | null | undefined, input: Doc) {
    const title = words(input, 'title', 120);
    if (!title) badInput('Give the post a title');
    const _id = toObjectId(id);
    const slug = slugify(scalarText(input.slug) || title);
    if (!slug) badInput('Enter a URL key');
    if (await StoreBlogModel.exists({ slug, _id: { $ne: _id } })) badInput(`The URL key "${slug}" is already used, choose another`);
    const fields = {
      title,
      slug,
      topic: words(input, 'topic', 40),
      excerpt: words(input, 'excerpt', 240),
      content_html: words(input, 'content_html', 100000),
      image_url: picture(input, 'image_url'),
      dark_image_url: picture(input, 'dark_image_url'),
      image_alt: words(input, 'image_alt', 160),
      is_active: input.is_active !== false,
      published_at: publishedAt(input),
      seo_title: words(input, 'seo_title', 160),
      seo_description: words(input, 'seo_description', 320),
    };
    if (!id) {
      const created = await StoreBlogModel.create({ ...fields, sort_order: await StoreBlogModel.countDocuments() });
      return postOut(created.toObject());
    }
    const saved = await StoreBlogModel.findByIdAndUpdate(_id, { $set: fields }, { new: true, runValidators: true }).lean<IStoreBlogPost>();
    return saved ? postOut(saved) : notFound('That post no longer exists');
  },

  async remove(id: string) {
    await StoreBlogModel.deleteOne({ _id: toObjectId(id) });
    return true;
  },

  async reorder(ids: string[]) {
    await Promise.all(toObjectIds(ids).map((_id, index) => StoreBlogModel.updateOne({ _id }, { $set: { sort_order: index } })));
    return true;
  },
};
