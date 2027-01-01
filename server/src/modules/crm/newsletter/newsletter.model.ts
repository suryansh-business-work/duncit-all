import { Schema, model, type Document } from 'mongoose';

export type NewsletterSource = 'WEBSITE_FOOTER' | 'WEBSITE_PAGE' | 'MWEB' | 'ECOMM_STORE' | 'ADMIN' | 'OTHER';

export interface INewsletterSubscriber extends Document {
  email: string;
  source: NewsletterSource;
  unsubscribed_at: Date | null;
  /** What the ticked box beside the form said, with its fingerprint and when it was ticked. Null when the form had none. */
  consent: { wording: string; wording_version: string; at: Date } | null;
  created_at: Date;
  updated_at: Date;
}

const schema = new Schema<INewsletterSubscriber>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    source: {
      type: String,
      enum: ['WEBSITE_FOOTER', 'WEBSITE_PAGE', 'MWEB', 'ECOMM_STORE', 'ADMIN', 'OTHER'],
      default: 'WEBSITE_FOOTER',
    },
    unsubscribed_at: { type: Date, default: null },
    consent: {
      type: new Schema({ wording: String, wording_version: String, at: Date }, { _id: false }),
      default: null,
    },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const NewsletterSubscriberModel = model<INewsletterSubscriber>(
  'NewsletterSubscriber',
  schema
);
