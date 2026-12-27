import { Schema, model, type Types } from 'mongoose';

/**
 * The one popup the store shows: a first-order code for a name and a contact.
 * One document, edited from the Ecomm portal. What it says is off by comes from
 * the coupon itself, so the words and the discount cannot disagree.
 */
export interface IStoreOfferPopup {
  singleton_key: string;
  enabled: boolean;
  coupon_code: string;
  /** Seconds on the store before it shows. */
  delay_seconds: number;
  /** A line under the title. */
  body: string;
  /** A small thank-you that comes with the code: its name, and the https file it opens. */
  gift_label: string;
  gift_url: string;
  /** The words beside each permission box, kept with every yes. */
  whatsapp_text: string;
  email_text: string;
}

export const MIN_POPUP_DELAY = 20;
export const MAX_POPUP_DELAY = 600;

const text = (maxlength: number) => ({ type: String, default: '', trim: true, maxlength });

const offerPopupSchema = new Schema<IStoreOfferPopup>(
  {
    singleton_key: { type: String, default: 'popup', unique: true },
    enabled: { type: Boolean, default: false },
    coupon_code: { ...text(30), uppercase: true },
    delay_seconds: { type: Number, default: 60, min: MIN_POPUP_DELAY, max: MAX_POPUP_DELAY },
    body: text(160),
    gift_label: text(80),
    gift_url: text(1000),
    whatsapp_text: { ...text(160), default: 'Send me offers on WhatsApp' },
    email_text: { ...text(160), default: 'Send me offers by email' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'store_offer_popup' }
);

export const StoreOfferPopupModel = model<IStoreOfferPopup>('StoreOfferPopup', offerPopupSchema);

/** What a person agreed to for one channel: the words they saw, and when. Null means no. */
export interface IStoreConsent {
  text: string;
  at: Date;
}

/** Someone who asked for the popup's code. `whatsapp` / `email_offers` are their own yes, never assumed. */
export interface IStoreOfferContact {
  _id: Types.ObjectId;
  /** The email address or the 10-digit mobile number, whichever they gave. */
  contact: string;
  name: string;
  email: string;
  phone: string;
  whatsapp: IStoreConsent | null;
  email_offers: IStoreConsent | null;
  coupon_code: string;
  user_id: Types.ObjectId | null;
  created_at: Date;
  updated_at: Date;
}

const consentSchema = new Schema<IStoreConsent>({ text: { type: String, required: true }, at: { type: Date, required: true } }, { _id: false });

const offerContactSchema = new Schema<IStoreOfferContact>(
  {
    contact: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 254 },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, default: '', trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, default: '', trim: true, maxlength: 10 },
    whatsapp: { type: consentSchema, default: null },
    email_offers: { type: consentSchema, default: null },
    coupon_code: { type: String, default: '' },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'store_offer_contacts' }
);
offerContactSchema.index({ created_at: -1 });

export const StoreOfferContactModel = model<IStoreOfferContact>('StoreOfferContact', offerContactSchema);
