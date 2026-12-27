import type { GraphQLContext } from '@context';
import { CouponModel, type ICoupon } from '@modules/finance/coupon/coupon.model';
import { isEmailAddress } from '@utils/email';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { liveCouponFilter } from './store.coupons.service';
import { badInput, iso, scalarText, toObjectId } from './store.shared';
import {
  MAX_POPUP_DELAY,
  MIN_POPUP_DELAY,
  StoreOfferContactModel,
  StoreOfferPopupModel,
  type IStoreConsent,
  type IStoreOfferContact,
  type IStoreOfferPopup,
} from './storeOffer.model';

type Doc = Record<string, unknown>;

const KEY = { singleton_key: 'popup' } as const;
const INDIAN_MOBILE = /^[6-9]\d{9}$/;

const readPopup = () => StoreOfferPopupModel.findOneAndUpdate(KEY, { $setOnInsert: KEY }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean<IStoreOfferPopup>().orFail();

const couponByCode = (code: string) => CouponModel.findOne({ code, ...liveCouponFilter() }).lean<ICoupon>();

const wordsOf = (popup: IStoreOfferPopup) => ({
  body: popup.body,
  gift_label: popup.gift_label,
  whatsapp_text: popup.whatsapp_text,
  email_text: popup.email_text,
  delay_seconds: popup.delay_seconds,
});

/** The popup as the storefront shows it, or null while it is off or its code cannot be used. */
export async function storeOfferPopup() {
  const popup = await readPopup();
  const coupon = popup.enabled ? await couponByCode(popup.coupon_code) : null;
  if (!coupon) return null;
  return { ...wordsOf(popup), discount_pct: coupon.discount_pct, new_customers_only: coupon.new_customers_only === true, min_order_amount: coupon.min_order_amount };
}

function contactOf(raw: string) {
  const value = raw.trim().toLowerCase();
  if (isEmailAddress(value)) return { contact: value, email: value, phone: '' };
  const digits = value.replaceAll(/[\s()+-]/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '');
  if (INDIAN_MOBILE.test(digits)) return { contact: digits, email: '', phone: digits };
  return badInput('Enter a 10-digit mobile number or an email address');
}

/** A yes counts only for a channel the contact can receive, and keeps the words it was given to. */
const consentTo = (agreed: unknown, reachable: string, text: string, at: Date): IStoreConsent | null => (agreed === true && reachable ? { text, at } : null);

/**
 * Hands over the first-order code. The code never depends on saying yes to
 * offers. Asking again with the same contact updates what they agreed to.
 */
export async function claimStoreOffer(ctx: GraphQLContext, input: Doc) {
  const popup = await readPopup();
  const coupon = popup.enabled ? await couponByCode(popup.coupon_code) : null;
  if (!coupon) return badInput('This offer has ended');
  const name = scalarText(input.name).trim().slice(0, 80);
  if (!name) badInput('Enter your name');
  const who = contactOf(scalarText(input.contact));
  const now = new Date();
  await StoreOfferContactModel.updateOne(
    { contact: who.contact },
    {
      $set: {
        ...who,
        name,
        whatsapp: consentTo(input.whatsapp_ok, who.phone, popup.whatsapp_text, now),
        email_offers: consentTo(input.email_ok, who.email, popup.email_text, now),
        coupon_code: coupon.code,
        user_id: toObjectId(ctx.user?.id),
      },
    },
    { upsert: true, runValidators: true }
  );
  return { code: coupon.code, discount_pct: coupon.discount_pct, gift_label: popup.gift_label, gift_url: popup.gift_url };
}

const CONTACT_TABLE: TableEntityConfig = {
  searchFields: ['name', 'contact'],
  sortFields: { name: 'name', contact: 'contact', created_at: 'created_at' },
  filterFields: { created_at: { type: 'date' }, coupon_code: { type: 'string' } },
  defaultSort: { created_at: -1, _id: -1 },
};

/** Which contacts to list: everyone, or only those who said yes on a channel. */
const AGREED: Record<string, Doc> = { WHATSAPP: { whatsapp: { $ne: null } }, EMAIL: { email_offers: { $ne: null } } };

const contactOut = (c: IStoreOfferContact) => ({
  id: String(c._id),
  name: c.name,
  email: c.email,
  phone: c.phone,
  whatsapp_agreed_at: iso(c.whatsapp?.at),
  whatsapp_text: c.whatsapp?.text ?? '',
  email_agreed_at: iso(c.email_offers?.at),
  email_text: c.email_offers?.text ?? '',
  coupon_code: c.coupon_code,
  created_at: c.created_at.toISOString(),
});

function text(input: Doc, field: string, max: number, needed = ''): string {
  const value = scalarText(input[field]).trim();
  if (value.length > max) badInput(`${field} is too long: ${max} characters at most`);
  if (needed && !value) badInput(needed);
  return value;
}

export const storeAdminOfferService = {
  popup: readPopup,

  /** Save the whole popup. It can only be switched on with a store code that works today. */
  async savePopup(input: Doc) {
    const enabled = input.enabled === true;
    const coupon_code = text(input, 'coupon_code', 30).toUpperCase();
    if (enabled && !(await couponByCode(coupon_code))) badInput('Choose a store coupon that works today');
    const delay = Number(input.delay_seconds);
    if (!Number.isInteger(delay) || delay < MIN_POPUP_DELAY || delay > MAX_POPUP_DELAY) badInput(`Show the popup after ${MIN_POPUP_DELAY} to ${MAX_POPUP_DELAY} seconds`);
    const gift_url = text(input, 'gift_url', 1000);
    if (gift_url && !gift_url.startsWith('https://')) badInput('gift_url must be an https:// address');
    const fields = {
      enabled,
      coupon_code,
      delay_seconds: delay,
      body: text(input, 'body', 160),
      gift_label: text(input, 'gift_label', 80),
      gift_url,
      whatsapp_text: text(input, 'whatsapp_text', 160, 'Write what the WhatsApp box says'),
      email_text: text(input, 'email_text', 160, 'Write what the email box says'),
    };
    await readPopup();
    return StoreOfferPopupModel.findOneAndUpdate(KEY, { $set: fields }, { new: true, runValidators: true }).lean<IStoreOfferPopup>().orFail();
  },

  async contactsTable(query?: TableQueryInput | null, agreed?: string | null) {
    const { docs, total, page, page_size } = await runTableQuery<IStoreOfferContact>(StoreOfferContactModel, AGREED[agreed ?? ''] ?? {}, query, CONTACT_TABLE);
    return { rows: docs.map(contactOut), total, page, page_size };
  },

  /** Forget a contact, for someone who asks to be removed. */
  async removeContact(id: string) {
    await StoreOfferContactModel.deleteOne({ _id: toObjectId(id) });
    return true;
  },
};
