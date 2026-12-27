import { Schema, model, type Types } from 'mongoose';

/**
 * A post on the pet store's own blog: ecomm.duncit.com/blog/<slug>. Written in
 * the Ecomm portal; the marketing website's blog is another collection that
 * neither reads nor writes these.
 */
export interface IStoreBlogPost {
  _id: Types.ObjectId;
  title: string;
  slug: string;
  /** What it is about, as a chip: Food, Grooming, Walks. */
  topic: string;
  excerpt: string;
  content_html: string;
  image_url: string;
  dark_image_url: string;
  image_alt: string;
  is_active: boolean;
  sort_order: number;
  published_at: Date;
  seo_title: string;
  seo_description: string;
  created_at: Date;
  updated_at: Date;
}

const text = (maxlength: number) => ({ type: String, default: '', trim: true, maxlength });

const storeBlogSchema = new Schema<IStoreBlogPost>(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 120 },
    topic: text(40),
    excerpt: text(240),
    content_html: { type: String, default: '', maxlength: 100000 },
    image_url: text(1000),
    dark_image_url: text(1000),
    image_alt: text(160),
    is_active: { type: Boolean, default: true },
    sort_order: { type: Number, default: 0 },
    published_at: { type: Date, default: () => new Date() },
    seo_title: text(160),
    seo_description: text(320),
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'store_blog_posts' }
);

// The storefront reads the live ones, in the operator's order.
storeBlogSchema.index({ is_active: 1, sort_order: 1 });

export const StoreBlogModel = model<IStoreBlogPost>('StoreBlogPost', storeBlogSchema);
