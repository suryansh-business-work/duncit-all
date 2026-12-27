import type { IStoreSettings } from './storeSettings.model';

/** The settings pages that may print the number in their text. */
const TEXTS = ['shipping_policy_html', 'returns_policy_html', 'terms_html', 'about_html'] as const;

type Contact = Pick<IStoreSettings, 'support_phone' | 'whatsapp_number' | (typeof TEXTS)[number]>;

/** The number however it was typed: with or without +91, spaces or dashes, and the "or WhatsApp" that led to it. */
function mentionOf(phone: string): RegExp | null {
  const digits = phone.replaceAll(/\D/g, '').slice(-10);
  if (digits.length < 10) return null;
  const spaced = [...digits].join(String.raw`[\s-]?`);
  return new RegExp(String.raw`(?:\s+or(?:\s+on)?\s+WhatsApp(?:\s+at)?|\s*·)?\s*(?:\+?91[\s-]?)?${spaced}`, 'gi');
}

/** Clears the store's phone and WhatsApp numbers, and takes them out of the policy pages: shoppers write or raise a ticket. */
export function withoutPhone(settings: Contact): Partial<Contact> {
  const mentions = [settings.support_phone, settings.whatsapp_number].map((phone) => mentionOf(phone ?? '')).filter((mention) => mention !== null);
  const texts = TEXTS.map((field) => [field, mentions.reduce((html, mention) => html.replaceAll(mention, ''), settings[field] ?? '')] as const);
  return { support_phone: '', whatsapp_number: '', ...Object.fromEntries(texts) };
}
